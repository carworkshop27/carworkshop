import { enforceManagerApiAccess } from "../../../lib/managerApiGuard";
import "server-only";

import { supabaseAdmin } from "../../../lib/supabaseAdmin";
import {
  requireWorkshopManagerAccess
} from "../../../lib/workshopAuth";

export const dynamic = "force-dynamic";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PAGE_SIZE = 500;

function reply(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store"
    }
  });
}

function validDate(value) {
  if (!value) return true;

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(value + "T00:00:00Z");

  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function toCents(value) {
  const cents = Math.round(Number(value ?? 0) * 100);

  if (!Number.isSafeInteger(cents)) {
    throw new Error("Invalid financial amount.");
  }

  return cents;
}

function addCents(a, b) {
  const result = a + b;

  if (!Number.isSafeInteger(result)) {
    throw new Error("Financial amount exceeds safe range.");
  }

  return result;
}

function money(cents) {
  return cents / 100;
}

async function loadCustomers() {
  const customers = [];

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await supabaseAdmin
      .from("customer_statement_balances")
      .select("*")
      .order("customer_name", { ascending: true })
      .order("customer_id", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) throw error;

    customers.push(...(data || []));

    if (!data || data.length < PAGE_SIZE) break;
  }

  return customers;
}

// CW_WALK_IN_STATEMENT_CUSTOMERS_V1

async function loadWalkInStatementCustomers(masterId) {
  const profiles = [];

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await supabaseAdmin
      .from("cw_walk_in_customers")
      .select("id, customer_id, walk_in_number, mobile_number, is_active")
      .eq("customer_id", masterId)
      .order("walk_in_number", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) throw error;

    profiles.push(...(data || []));

    if (!data || data.length < PAGE_SIZE) break;
  }

  const groups = [
    {
      scope: "CONSOLIDATED",
      name: "All Walk-in Customers"
    },
    {
      scope: "ALLOCATED",
      name: "Individual Walk-in Customers - Combined"
    },
    {
      scope: "HISTORICAL",
      name: "Historical Walk-in - Unallocated"
    }
  ].map((group) => ({
    selection_id: `WALK_IN:${group.scope}`,
    customer_id: masterId,
    customer_number: "CUS-10019",
    customer_name: group.name,
    phone: null,
    statement_scope: group.scope,
    walk_in_customer_id: null,
    is_walk_in: true
  }));

  const individuals = profiles.map((profile) => ({
    selection_id: `WALK_IN:${profile.id}`,
    customer_id: masterId,
    customer_number: profile.walk_in_number,
    customer_name: "Walk-in Customer",
    phone: profile.mobile_number,
    statement_scope: "INDIVIDUAL",
    walk_in_customer_id: profile.id,
    is_walk_in: true,
    is_active: profile.is_active
  }));

  return [...groups, ...individuals];
}

async function loadTransactions(customerId, scope, walkInCustomerId) {
  const transactions = [];

  for (let offset = 0; ; offset += PAGE_SIZE) {
    let query = supabaseAdmin
      .from("customer_statement_transactions")
      .select(`
        id,
        customer_id,
        walk_in_customer_id,
        job_id,
        transaction_date,
        transaction_type,
        description,
        debit,
        credit,
        reference_no,
        created_at
      `)
      .eq("customer_id", customerId);

    if (scope === "INDIVIDUAL") {
      query = query.eq(
        "walk_in_customer_id",
        walkInCustomerId
      );
    } else if (scope === "HISTORICAL") {
      query = query.is("walk_in_customer_id", null);
    } else if (scope === "ALLOCATED") {
      query = query.not("walk_in_customer_id", "is", null);
    }

    const { data, error } = await query
      .order("transaction_date", { ascending: true })
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) throw error;

    transactions.push(...(data || []));

    if (!data || data.length < PAGE_SIZE) break;
  }

  return transactions;
}

export async function GET(request) {
  const managerAccessDenied = await enforceManagerApiAccess(
    "/api/customer-statement",
    "GET"
  );

  if (managerAccessDenied) return managerAccessDenied;

  try {
    const auth = await requireWorkshopManagerAccess();

    if (!auth.authorized) {
      return reply(
        { error: auth.error },
        auth.status
      );
    }

    const url = new URL(request.url);

    const customerId =
      url.searchParams.get("customerId") || "";

    // CW_WALK_IN_STATEMENT_API_V1

    const walkInMasterId =
      "bec958fc-7dd7-4204-b187-d59ac9fca6e5";

    const scope =
      url.searchParams.get("scope") || "DEFAULT";

    const walkInCustomerId =
      url.searchParams.get("walkInCustomerId") || "";

    const allowedScopes = [
      "DEFAULT",
      "INDIVIDUAL",
      "CONSOLIDATED",
      "ALLOCATED",
      "HISTORICAL"
    ];

    if (!allowedScopes.includes(scope)) {
      return reply({ error: "Invalid statement scope." }, 400);
    }

    if (scope !== "DEFAULT" && customerId !== walkInMasterId) {
      return reply({ error: "Invalid Walk-in master customer." }, 400);
    }

    if (
      scope === "INDIVIDUAL" &&
      !UUID_PATTERN.test(walkInCustomerId)
    ) {
      return reply({ error: "Invalid Walk-in customer ID." }, 400);
    }

    if (scope !== "INDIVIDUAL" && walkInCustomerId) {
      return reply({ error: "Unexpected Walk-in customer ID." }, 400);
    }

    const dateFrom =
      url.searchParams.get("dateFrom") || "";

    const dateTo =
      url.searchParams.get("dateTo") || "";

    if (!customerId) {
      const customers = await loadCustomers();

      if (url.searchParams.get("includeWalkIn") !== "true") {
        return reply({
          success: true,
          customers
        });
      }

      const registeredCustomers = customers
        .filter((row) => row.customer_id !== walkInMasterId)
        .map((row) => ({
          ...row,
          selection_id: row.customer_id,
          statement_scope: "DEFAULT",
          walk_in_customer_id: null,
          is_walk_in: false
        }));

      const walkInCustomers =
        await loadWalkInStatementCustomers(walkInMasterId);

      return reply({
        success: true,
        customers: [
          ...registeredCustomers,
          ...walkInCustomers
        ]
      });
    }

    if (!UUID_PATTERN.test(customerId)) {
      return reply(
        { error: "Invalid customer ID." },
        400
      );
    }

    if (!validDate(dateFrom) || !validDate(dateTo)) {
      return reply(
        { error: "Invalid statement date." },
        400
      );
    }

    if (dateFrom && dateTo && dateFrom > dateTo) {
      return reply(
        { error: "Date From cannot exceed Date To." },
        400
      );
    }

    let { data: customer, error: customerError } =
      await supabaseAdmin
        .from("customer_statement_balances")
        .select("*")
        .eq("customer_id", customerId)
        .maybeSingle();

    if (customerError) throw customerError;

    if (!customer) {
      return reply(
        { error: "Customer not found." },
        404
      );
    }

    if (scope === "INDIVIDUAL") {
      const { data: individual, error: individualError } =
        await supabaseAdmin
          .from("cw_walk_in_statement_balances")
          .select("*")
          .eq("customer_id", customerId)
          .eq("walk_in_customer_id", walkInCustomerId)
          .maybeSingle();

      if (individualError) throw individualError;

      if (!individual) {
        return reply(
          { error: "Individual Walk-in customer not found." },
          404
        );
      }

      customer = {
        ...customer,
        ...individual,
        customer_name: "Walk-in Customer - " + individual.walk_in_number,
        customer_number: individual.walk_in_number,
        phone: individual.mobile_number,
        email: null,
        registration_date: null,
        statement_scope: scope
      };

    } else if (scope !== "DEFAULT") {

      const { data: group, error: groupError } =
        await supabaseAdmin
          .from("cw_walk_in_statement_summary")
          .select("*")
          .eq("customer_id", customerId)
          .eq("statement_scope", scope)
          .maybeSingle();

      if (groupError) throw groupError;

      if (!group) {
        return reply(
          { error: "Walk-in statement scope not found." },
          404
        );
      }

      customer = {
        ...customer,
        ...group,
        customer_name: group.statement_name,
        phone: null,
        email: null,
        statement_scope: scope
      };
    }

    const allTransactions =
      await loadTransactions(
        customerId,
        scope,
        walkInCustomerId
      );

    let openingBalance = 0;
    let periodDebit = 0;
    let periodCredit = 0;
    let lifetimeDebit = 0;
    let lifetimeCredit = 0;
    let runningBalance = 0;

    const transactions = [];

    for (const row of allTransactions) {
      const debit = toCents(row.debit);
      const credit = toCents(row.credit);

      const net = addCents(debit, -credit);

      lifetimeDebit = addCents(lifetimeDebit, debit);
      lifetimeCredit = addCents(lifetimeCredit, credit);

      if (dateFrom && row.transaction_date < dateFrom) {
        openingBalance = addCents(openingBalance, net);
        runningBalance = addCents(runningBalance, net);
        continue;
      }

      if (dateTo && row.transaction_date > dateTo) {
        continue;
      }

      periodDebit = addCents(periodDebit, debit);
      periodCredit = addCents(periodCredit, credit);
      runningBalance = addCents(runningBalance, net);

      transactions.push({
        ...row,
        debit: money(debit),
        credit: money(credit),
        running_balance: money(runningBalance)
      });
    }

    const closingBalance = addCents(
      addCents(openingBalance, periodDebit),
      -periodCredit
    );

    return reply({
      success: true,

      customer,

      filters: {
        dateFrom: dateFrom || null,
        dateTo: dateTo || null
      },

      summary: {
        opening_balance: money(openingBalance),
        period_debit: money(periodDebit),
        period_credit: money(periodCredit),
        closing_balance: money(closingBalance),

        total_debit: money(lifetimeDebit),
        total_credit: money(lifetimeCredit),

        outstanding_balance: money(
          addCents(lifetimeDebit, -lifetimeCredit)
        ),

        total_invoices: Number(customer.total_invoices || 0), total_job_cards: Number(
          customer.total_job_cards || 0
        ),

        transaction_count: transactions.length
      },

      transactions
    });

  } catch (error) {
    console.error(
      "Customer Statement GET:",
      error?.message
    );

    return reply(
      { error: "Unable to load Customer Statement." },
      500
    );
  }
}
