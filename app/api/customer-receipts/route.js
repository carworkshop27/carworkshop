import "server-only";

import { supabaseAdmin } from "../../../lib/supabaseAdmin";
import { requireWorkshopAdmin } from "../../../lib/workshopAuth";

export const dynamic = "force-dynamic";

// CW_CUSTOMER_RECEIPT_API_V1
// CW_ADJUSTED_CUSTOMER_RECEIPTS_API_V1

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const json = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" }
  });

const validDate = value => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;

  const date = new Date(`${value}T00:00:00Z`);

  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
};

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

    const invoiceId = params.get("invoiceId") || "";
    const customerId = params.get("customerId") || "";

    // CW_WALK_IN_RECEIPTS_API_V1

    const walkInCustomerId =
      params.get("walkInCustomerId") || "";

    const customerScope =
      params.get("customerScope") || "";

    const walkInMasterId =
      "bec958fc-7dd7-4204-b187-d59ac9fca6e5";

    if (
      walkInCustomerId &&
      !UUID.test(walkInCustomerId)
    ) {
      return json({
        error: "Invalid Walk-in customer ID"
      }, 400);
    }

    if (
      customerScope &&
      !["INDIVIDUAL", "HISTORICAL", "REGISTERED"]
        .includes(customerScope)
    ) {
      return json({
        error: "Invalid customer scope"
      }, 400);
    }

    if (
      walkInCustomerId &&
      (
        (customerId && customerId !== walkInMasterId) ||
        (customerScope && customerScope !== "INDIVIDUAL")
      )
    ) {
      return json({
        error: "Invalid Walk-in customer selection"
      }, 400);
    }

    if (
      (invoiceId && !UUID.test(invoiceId)) ||
      (customerId && !UUID.test(customerId))
    ) {
      return json({ error: "Invalid record ID" }, 400);
    }

    if (!invoiceId) {
      const invoices = await readAll(() => {
        let query = supabaseAdmin
          .from("cw_customer_receipt_invoice_details")
          .select("*");

        if (customerId) {
          query = query.eq("customer_id", customerId);
        }

        if (walkInCustomerId) {
          query = query
            .eq("customer_id", walkInMasterId)
            .eq("walk_in_customer_id", walkInCustomerId);
        }

        if (customerScope) {
          query = query.eq("customer_scope", customerScope);
        }

        return query
          .order("invoice_date", { ascending: false })
          .order("invoice_register_id");
      });

      return json({ invoices });
    }

    const { data: invoice, error: invoiceError } =
      await supabaseAdmin
        .from("cw_customer_receipt_invoice_details")
        .select("*")
        .eq("invoice_register_id", invoiceId)
        .maybeSingle();

    if (invoiceError) {
      throw new Error(invoiceError.message);
    }

    if (!invoice) {
      return json({ error: "Invoice not found" }, 404);
    }

    if (
      (customerId &&
        invoice.customer_id !== customerId) ||
      (walkInCustomerId &&
        invoice.walk_in_customer_id !== walkInCustomerId) ||
      (customerScope &&
        invoice.customer_scope !== customerScope)
    ) {
      return json({
        error: "Invoice does not match selected customer"
      }, 404);
    }

    const transactions = await readAll(() =>
      supabaseAdmin
        .from("cw_customer_invoice_receipts")
        .select("*")
        .eq("invoice_register_id", invoiceId)
        .order("transaction_date")
        .order("created_at")
        .order("id")
    );

    return json({
      invoice,
      transactions
    });

  } catch (error) {
    console.error("Customer receipt lookup:", error);

    return json({
      error: "Unable to load customer receipts"
    }, 500);
  }
}

export async function POST(request) {
  const auth = await requireWorkshopAdmin();

  if (!auth.authorized) {
    return json(
      { error: auth.error || "Access denied" },
      auth.status || 403
    );
  }

  if (
    request.headers.get("origin") !==
    new URL(request.url).origin
  ) {
    return json({ error: "Invalid request origin" }, 403);
  }

  if (!UUID.test(auth.user?.id || "")) {
    return json({
      error: "Authenticated user ID unavailable"
    }, 403);
  }

  let body;

  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request body" }, 400);
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json({ error: "Invalid request body" }, 400);
  }

  // CW_CUSTOMER_RECEIPT_WRITE_API_V1

  const userId = auth.user.id;

  const validReceipt = receipt => {
    if (!receipt || typeof receipt !== "object") {
      return false;
    }

    const amount = String(receipt.amount ?? "");
    const reference = String(receipt.reference || "").trim();

    return /^\d{1,12}(\.\d{1,2})?$/.test(amount) &&
      Number(amount) > 0 &&
      Number(amount) <= 999999999999.99 &&
      validDate(String(receipt.paymentDate || "")) &&
      ["Cash", "Bank Transfer", "Card", "Online"]
        .includes(receipt.paymentMethod) &&
      reference.length >= 1 &&
      reference.length <= 200;
  };

  const normalizeReceipt = receipt => ({
    amount: String(receipt.amount),
    paymentDate: String(receipt.paymentDate),
    paymentMethod: receipt.paymentMethod,
    reference: String(receipt.reference).trim()
  });

  try {
    let functionName;
    let args;

    if (body.action === "reconcile") {
      const invoiceId = String(body.invoiceId || "");
      const notes = String(body.notes || "").trim();
      const receipts = body.receipts;

      if (
        !UUID.test(invoiceId) ||
        notes.length < 10 ||
        notes.length > 2000 ||
        !Array.isArray(receipts) ||
        receipts.length > 500 ||
        !receipts.every(validReceipt) ||
        body.confirmed !== true
      ) {
        return json({
          error: "Invalid reconciliation information or confirmation missing"
        }, 400);
      }

      functionName = "cw_reconcile_customer_invoice";

      args = {
        p_invoice_register_id: invoiceId,
        p_notes: notes,
        p_receipts: receipts.map(normalizeReceipt),
        p_verified_by: userId
      };

    } else if (body.action === "payment") {
      const invoiceId = String(body.invoiceId || "");

      if (!UUID.test(invoiceId) || !validReceipt(body)) {
        return json({
          error: "Invalid customer receipt information"
        }, 400);
      }

      const receipt = normalizeReceipt(body);

      functionName = "cw_post_customer_invoice_receipt";

      args = {
        p_invoice_register_id: invoiceId,
        p_amount: receipt.amount,
        p_payment_date: receipt.paymentDate,
        p_payment_method: receipt.paymentMethod,
        p_reference: receipt.reference,
        p_created_by: userId
      };

    } else if (body.action === "reverse") {
      const receiptId = String(body.receiptId || "");
      const reversalDate = String(body.reversalDate || "");
      const reason = String(body.reason || "").trim();

      if (
        !UUID.test(receiptId) ||
        !validDate(reversalDate) ||
        !reason ||
        reason.length > 500
      ) {
        return json({
          error: "Invalid receipt reversal information"
        }, 400);
      }

      functionName = "cw_reverse_customer_invoice_receipt";

      args = {
        p_receipt_id: receiptId,
        p_reversal_date: reversalDate,
        p_reason: reason,
        p_created_by: userId
      };

    } else {
      return json({
        error: "Invalid customer receipt action"
      }, 400);
    }

    const { data, error } = await supabaseAdmin.rpc(
      functionName,
      args
    );

    if (error) {
      console.error("Customer receipt operation:", error);

      return json({
        error: error.code === "P0001"
          ? error.message
          : error.code === "23505"
            ? "Transaction already recorded"
            : "Unable to complete customer receipt operation"
      }, error.code === "23505" ? 409 :
         error.code === "P0001" ? 400 : 500);
    }

    return json({
      success: true,
      action: body.action,
      id: data
    }, 201);

  } catch (error) {
    console.error("Customer receipt API:", error);

    return json({
      error: "Unable to process customer receipt operation"
    }, 500);
  }
}