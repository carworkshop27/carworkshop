import "server-only";

import { supabaseAdmin } from "../../../lib/supabaseAdmin";
import { requireWorkshopAdmin } from "../../../lib/workshopAuth";

export const dynamic = "force-dynamic";

// CW_BUSINESS_PARTNER_STATEMENT_API_V1

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const cents = value => {
  const amount = Math.round(Number(value || 0) * 100);

  if (!Number.isSafeInteger(amount)) {
    throw new Error("Invalid financial amount");
  }

  return amount;
};

const money = value => value / 100;

const position = value =>
  value > 0 ? "DR" : value < 0 ? "CR" : "BALANCED";

const validDate = value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(`${value}T00:00:00Z`);

  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
};

const json = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });

async function readAll(buildQuery) {
  const rows = [];
  const pageSize = 500;

  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await buildQuery()
      .range(offset, offset + pageSize - 1);

    if (error) throw new Error(error.message);

    rows.push(...(data || []));

    if (!data || data.length < pageSize) break;
  }

  return rows;
}

export async function GET(request) {
  const auth = await requireWorkshopAdmin();

  if (!auth.authorized) {
    return json(
      { error: auth.error || "Access denied" },
      auth.status || 403
    );
  }

  try {
    const params = new URL(request.url).searchParams;

    const partnerId = params.get("partnerId") || "";

    // CW_PARTNER_WALK_IN_API_V1
    const walkInCustomerId = params.get("walkInCustomerId") || "";

    if (walkInCustomerId && (!partnerId || !UUID.test(walkInCustomerId))) {
      return json({ error: "Invalid Walk-in identity" }, 400);
    }
    const mode = params.get("mode") || "COMBINED";
    const dateFrom = params.get("dateFrom") || "";
    const dateTo = params.get("dateTo") || "";

    // Return the complete partner master for selection.

    if (!partnerId) {
      const partners = await readAll(() =>
        supabaseAdmin
          .from("cw_business_partner_balances")
          .select("*")
          .order("partner_name")
          .order("partner_id")
      );

      const walkInMasters = await readAll(() =>
        supabaseAdmin
          .from("crm_customers")
          .select("id")
          .eq("is_walk_in", true)
          .order("id")
      );

      const masterIds = new Set(walkInMasters.map(row => row.id));

      const walkInProfiles = await readAll(() =>
        supabaseAdmin
          .from("cw_walk_in_customers")
          .select("id,customer_id,walk_in_number,mobile_number,is_active")
          .order("mobile_number")
          .order("id")
      );

      return json({
        partners: partners.map(row => ({
          ...row,
          is_walk_in: masterIds.has(row.partner_id)
        })),
        walkInProfiles
      });
    }

    if (!UUID.test(partnerId)) {
      return json({ error: "Invalid business partner ID" }, 400);
    }

    if (!["COMBINED", "SALES", "PURCHASE"].includes(mode)) {
      return json({ error: "Invalid statement mode" }, 400);
    }

    if (
      (dateFrom && !validDate(dateFrom)) ||
      (dateTo && !validDate(dateTo)) ||
      (dateFrom && dateTo && dateFrom > dateTo)
    ) {
      return json({ error: "Invalid statement date range" }, 400);
    }

    const { data: partner, error: partnerError } =
      await supabaseAdmin
        .from("crm_customers")
        .select(
          "id,customer_number,first_name,last_name,phone,email,address,city,country,customer_vat,is_customer,is_supplier,is_walk_in"
        )
        .eq("id", partnerId)
        .maybeSingle();

    if (partnerError) throw new Error(partnerError.message);

    if (!partner) {
      return json({ error: "Business partner not found" }, 404);
    }

    let walkInProfile = null;

    if (walkInCustomerId) {
      if (!partner.is_walk_in) {
        return json({
          error: "Mobile filtering is only available for Walk-in Customer"
        }, 400);
      }

      const { data: profile, error: profileError } =
        await supabaseAdmin
          .from("cw_walk_in_customers")
          .select("id,customer_id,walk_in_number,mobile_number")
          .eq("id", walkInCustomerId)
          .eq("customer_id", partnerId)
          .maybeSingle();

      if (profileError) throw new Error(profileError.message);

      if (!profile) {
        return json({ error: "Walk-in mobile number not found" }, 404);
      }

      walkInProfile = profile;
    }

    // Include earlier transactions to calculate opening balances.
    // Include both categories to preserve separate AR/AP totals.

    const allTransactions = await readAll(() => {
      let query = supabaseAdmin
        .from("cw_business_partner_transactions")
        .select("*")
        .eq("partner_id", partnerId);

      if (walkInProfile) {
        query = query.eq("walk_in_customer_id", walkInProfile.id);
      }

      if (dateTo) {
        query = query.lte("transaction_date", dateTo);
      }

      return query
        .order("transaction_date", { ascending: true })
        .order("created_at", { ascending: true })
        .order("transaction_category", { ascending: true })
        .order("id", { ascending: true });
    });

    let salesBalance = 0;
    let supplierBalance = 0;

    let openingBalance = 0;
    let runningBalance = 0;

    let periodDebit = 0;
    let periodCredit = 0;

    const transactions = [];

    for (const row of allTransactions) {
      const debit = cents(row.debit);
      const credit = cents(row.credit);
      const movement = debit - credit;

      // Maintain separate customer and supplier balances.

      if (row.transaction_category === "SALES") {
        salesBalance += movement;
      }

      if (row.transaction_category === "PURCHASE") {
        supplierBalance -= movement;
      }

      // Apply the selected statement category.

      if (
        mode !== "COMBINED" &&
        row.transaction_category !== mode
      ) {
        continue;
      }

      // Earlier transactions contribute to opening balance.

      if (dateFrom && row.transaction_date < dateFrom) {
        openingBalance += movement;
        runningBalance += movement;
        continue;
      }

      periodDebit += debit;
      periodCredit += credit;
      runningBalance += movement;

      transactions.push({
        ...row,
        debit: money(debit),
        credit: money(credit),
        running_balance: money(runningBalance),
        balance_type: position(runningBalance),
      });
    }

    const netPosition = salesBalance - supplierBalance;

    return json({
      partner: {
        ...partner,
        phone: partner.is_walk_in
          ? (walkInProfile?.mobile_number || "")
          : partner.phone,
        walk_in_customer_id: walkInProfile?.id || null,
        walk_in_mobile: walkInProfile?.mobile_number || null,
        partner_name: [
          partner.first_name,
          partner.last_name
        ].filter(Boolean).join(" "),
      },

      filters: {
        walkInCustomerId,
        mode,
        dateFrom,
        dateTo,
      },

      summary: {
        opening_balance: money(openingBalance),
        opening_balance_type: position(openingBalance),

        total_debit: money(periodDebit),
        total_credit: money(periodCredit),

        closing_balance: money(runningBalance),
        closing_balance_type: position(runningBalance),

        customer_balance: money(salesBalance),
        supplier_balance: money(supplierBalance),

        accounts_receivable: money(
          Math.max(salesBalance, 0)
        ),

        accounts_payable: money(
          Math.max(supplierBalance, 0)
        ),

        customer_advance: money(
          Math.max(-salesBalance, 0)
        ),

        supplier_advance: money(
          Math.max(-supplierBalance, 0)
        ),

        net_financial_position: money(netPosition),
        net_position_type: position(netPosition),

        transaction_count: transactions.length,
      },

      transactions,
    });

  } catch (error) {
    console.error("Business Partner Statement:", error);

    return json(
      { error: "Unable to load business partner statement" },
      500
    );
  }
}