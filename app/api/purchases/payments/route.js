import "server-only";

import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { enforceManagerApiAccess } from "../../../../lib/managerApiGuard";
import { requireWorkshopAdmin } from "../../../../lib/workshopAuth";

export const dynamic = "force-dynamic";

// CW_SUPPLIER_PAYMENT_API_V1

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function authorize(method) {
  const denied = await enforceManagerApiAccess(
    "/api/purchases",
    method
  );

  if (denied) return denied;

  const auth = await requireWorkshopAdmin();

  if (!auth.authorized) {
    return Response.json(
      { error: auth.error || "Access denied" },
      { status: auth.status || 403 }
    );
  }

  return null;
}

export async function GET(request) {
  const denied = await authorize("GET");
  if (denied) return denied;

  const purchaseId = new URL(request.url)
    .searchParams.get("purchaseId");

  if (!UUID.test(purchaseId || "")) {
    return Response.json(
      { error: "Invalid purchase ID" },
      { status: 400 }
    );
  }

  const { data: purchase, error: purchaseError } =
    await supabaseAdmin
      .from("purchases")
      .select("id,supplier_id,supplier,purchase_no,grand_total,payment_status")
      .eq("id", purchaseId)
      .maybeSingle();

  if (purchaseError || !purchase) {
    return Response.json(
      { error: "Purchase could not be loaded" },
      { status: purchaseError ? 500 : 404 }
    );
  }

  const transactions = [];
  const pageSize = 500;

  for (let offset = 0; ; offset += pageSize) {
    const { data: rows, error } =
      await supabaseAdmin
        .from("supplier_ledger")
        .select("*")
        .eq("purchase_id", purchaseId)
        .order("transaction_date", { ascending: true })
        .order("created_at", { ascending: true })
        .order("id")
        .range(offset, offset + pageSize - 1);

    if (error) {
      return Response.json(
        { error: "Unable to load supplier payments" },
        { status: 500 }
      );
    }

    transactions.push(...(rows || []));

    if (!rows || rows.length < pageSize) break;
  }

  // CW_ADJUSTED_SUPPLIER_PAYMENTS_API_V1

  const payments = transactions || [];

  const { data: balance, error: balanceError } =
    await supabaseAdmin
      .from("cw_purchase_invoice_adjusted_balances")
      .select("*")
      .eq("purchase_id", purchaseId)
      .maybeSingle();

  if (balanceError || !balance) {
    return Response.json(
      { error: "Unable to load adjusted financial balance" },
      { status: 500 }
    );
  }

  // Check legacy credit entries separately.
  // Issued credit notes are already included in the view.

  const { count: legacyCount, error: legacyError } =
    await supabaseAdmin
      .from("supplier_ledger")
      .select("id", { count: "exact", head: true })
      .eq("purchase_id", purchaseId)
      .in("transaction_type", [
        "PURCHASE_CREDIT_NOTE",
        "CREDIT_NOTE_REVERSAL"
      ]);

  if (legacyError) {
    return Response.json(
      { error: "Unable to verify legacy credit entries" },
      { status: 500 }
    );
  }

  const historicalReconciliationRequired =
    balance.adjusted_payment_status ===
      "RECONCILIATION_REQUIRED";

  const creditNoteReconciliationRequired =
    Number(legacyCount || 0) > 0;

  const financialBalanceBlocked =
    [
      "SUPPLIER_MAPPING_REQUIRED",
      "RECONCILIATION_REQUIRED",
      "BALANCE_ERROR"
    ].includes(balance.adjusted_payment_status) ||
    creditNoteReconciliationRequired;

  return Response.json({
    purchase,
    transactions: payments,

    paidAmount: balance.net_paid,
    originalInvoiceTotal: balance.invoice_total,
    creditedTotal: balance.credited_total,
    creditNoteCount: balance.credit_note_count,
    adjustedInvoiceTotal: balance.adjusted_invoice_total,

    supplierCreditBalance: financialBalanceBlocked
      ? null
      : balance.supplier_credit_balance,

    adjustedPaymentStatus:
      balance.adjusted_payment_status,

    outstanding: financialBalanceBlocked
      ? null
      : balance.adjusted_outstanding_balance,

    historicalReconciliationRequired,
    creditNoteReconciliationRequired,
    financialBalanceBlocked

  }, {
    headers: { "Cache-Control": "no-store" }
  });
}


export async function POST(request) {
  const denied = await authorize("POST");
  if (denied) return denied;

  if (
    request.headers.get("origin") !==
    new URL(request.url).origin
  ) {
    return Response.json(
      { error: "Invalid request origin" },
      { status: 403 }
    );
  }

  try {
    const body = await request.json();

    if (body.action === "payment") {
      const purchaseId = String(body.purchaseId || "");
      const amount = Number(body.amount);
      const paymentDate = String(body.paymentDate || "");
      const paymentMethod = String(body.paymentMethod || "");
      const reference = String(body.reference || "").trim();

      if (
        !UUID.test(purchaseId) ||
        !Number.isFinite(amount) ||
        amount <= 0 ||
        amount > 999999999999 ||
        !/^\d{4}-\d{2}-\d{2}$/.test(paymentDate) ||
        !["Cash", "Bank Transfer", "Card"].includes(paymentMethod) ||
        !reference ||
        reference.length > 200
      ) {
        return Response.json(
          { error: "Invalid payment information" },
          { status: 400 }
        );
      }

      const { data, error } = await supabaseAdmin.rpc(
        "cw_post_supplier_payment",
        {
          p_purchase_id: purchaseId,
          p_amount: amount,
          p_payment_date: paymentDate,
          p_payment_method: paymentMethod,
          p_reference: reference
        }
      );

      if (error) {
        console.error("Supplier payment:", error);

        return Response.json(
          { error: error.code === "P0001"
              ? error.message
              : "Unable to record supplier payment" },
          { status: 400 }
        );
      }

      return Response.json({
        success: true,
        paymentId: data
      }, { status: 201 });
    }

    if (body.action === "reverse") {
      const paymentId = String(body.paymentId || "");
      const reversalDate = String(body.reversalDate || "");
      const reason = String(body.reason || "").trim();

      if (
        !UUID.test(paymentId) ||
        !/^\d{4}-\d{2}-\d{2}$/.test(reversalDate) ||
        !reason ||
        reason.length > 500
      ) {
        return Response.json(
          { error: "Invalid reversal information" },
          { status: 400 }
        );
      }

      const { data, error } = await supabaseAdmin.rpc(
        "cw_reverse_supplier_payment",
        {
          p_payment_id: paymentId,
          p_reversal_date: reversalDate,
          p_reason: reason
        }
      );

      if (error) {
        console.error("Supplier payment reversal:", error);

        return Response.json(
          { error: error.code === "P0001"
              ? error.message
              : "Unable to reverse payment" },
          { status: 400 }
        );
      }

      return Response.json({
        success: true,
        reversalId: data
      }, { status: 201 });
    }

    return Response.json(
      { error: "Invalid payment action" },
      { status: 400 }
    );

  } catch (error) {
    console.error("Supplier payment API:", error);

    return Response.json(
      { error: "Unable to process payment request" },
      { status: 500 }
    );
  }
}