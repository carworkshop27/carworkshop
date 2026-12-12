import { requireWorkshopAdminOrManager } from "../../../lib/workshopAuth";

// CW_SECURE_PURCHASE_ACCESS_V1

async function requirePurchaseAccess(request) {
  const auth = await requireWorkshopAdminOrManager();

  if (!auth.authorized) {
    return Response.json(
      { error: auth.error || "Access denied." },
      { status: auth.status || 403 }
    );
  }

  if (
    request &&
    request.headers.get("origin") !==
      new URL(request.url).origin
  ) {
    return Response.json(
      { error: "Invalid request origin." },
      { status: 403 }
    );
  }

  return null;
}

import { supabaseAdmin } from "../../../lib/supabaseAdmin";
import { enforceManagerApiAccess } from "../../../lib/managerApiGuard";
import { supabaseServer } from "../../../lib/supabaseServer";

export async function GET() {
  const accessDenied = await requirePurchaseAccess(null);
  if (accessDenied) return accessDenied;

  const managerAccessDenied = await enforceManagerApiAccess(
    "/api/purchases",
    "GET"
  );

  if (managerAccessDenied) return managerAccessDenied;

  try {
    const { data, error } = await supabaseServer
      .from("purchases")
      .select(
        `
        *,
        purchase_items (*)
        `,
      )
      .order("purchase_date", { ascending: false })
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Purchases GET error:", error);

      return Response.json(
        {
          error: "Failed to fetch purchases",
          details: error.message,
        },
        { status: 500 },
      );
    }

    return Response.json(data);
  } catch (error) {
    console.error("Purchases GET request error:", error);

    return Response.json(
      {
        error: "Failed to fetch purchases",
      },
      { status: 500 },
    );
  }
}

 // CW_PURCHASE_CREDIT_PERIOD_API_V1

function readCreditPeriod(formData, paymentMethod) {
  if (paymentMethod !== "Credit") return null;

  const value = String(
    formData.get("creditPeriodDays") || ""
  ).trim();

  if (!["15", "30", "45", "60", "75", "90"].includes(value)) {
    return undefined;
  }

  return Number(value);
}

export async function POST(request) {
  const accessDenied = await requirePurchaseAccess(request);
  if (accessDenied) return accessDenied;

  const managerAccessDenied = await enforceManagerApiAccess(
    "/api/purchases",
    "POST"
  );

  if (managerAccessDenied) return managerAccessDenied;

  let uploadedInvoicePath = null;

  try {
    const formData = await request.formData();

    const purchaseNo = formData.get("purchaseNo");
    const purchaseDate = formData.get("purchaseDate");
    // CW_PURCHASE_PARTNER_V1
    const supplierId = String(formData.get("supplierId") || "").trim();

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(supplierId)) {
      return Response.json(
        { error: "Please select a valid business partner." },
        { status: 400 }
      );
    }

    const { data: partner, error: partnerError } = await supabaseServer
      .from("crm_customers")
      .select("id,first_name,last_name,customer_vat")
      .eq("id", supplierId)
      .single();

    if (partnerError || !partner) {
      return Response.json(
        { error: "Business partner could not be loaded." },
        { status: 400 }
      );
    }

    const supplier = [partner.first_name, partner.last_name]
      .filter(Boolean).join(" ");
    const supplierInvoiceNo = formData.get("supplierInvoiceNo");
    const paymentMethod = formData.get("paymentMethod");

    const creditPeriodDays = readCreditPeriod(
      formData,
      paymentMethod
    );

    if (creditPeriodDays === undefined) {
      return Response.json(
        { error: "Please select a valid credit period." },
        { status: 400 }
      );
    }

    const paymentStatus = formData.get("paymentStatus");
    const vatRegistrationNumber = partner.customer_vat || null;
    const itemsJson = formData.get("items");
    const subtotal = formData.get("subtotal");
    const additionalDiscount = Number(
      formData.get("additionalDiscount") || 0
    );
    const vatAmount = formData.get("vatAmount");
    const grandTotal = formData.get("grandTotal");

    const invoiceFile = formData.get("invoiceFile");

    if (!purchaseNo || !purchaseDate || !supplier) {
      return Response.json(
        {
          error: "Purchase number, purchase date, and supplier are required",
        },
        { status: 400 },
      );
    }

    if (
      !Number.isFinite(additionalDiscount) ||
      additionalDiscount < 0
    ) {
      return Response.json(
        { error: "Invalid additional discount" },
        { status: 400 }
      );
    }

    let items;

    try {
      items = JSON.parse(itemsJson || "[]");
    } catch {
      return Response.json(
        {
          error: "Invalid purchase items data",
        },
        { status: 400 },
      );
    }

    if (!Array.isArray(items) || items.length === 0) {
      return Response.json(
        {
          error: "At least one purchase item is required",
        },
        { status: 400 },
      );
    }

    const roundMoney = (value) =>
      Math.round((value + Number.EPSILON) * 100) / 100;

    const validItems = items.every((item) => {
      const quantity = Number(item.quantity);
      const unitPrice = Number(item.unitPrice);
      const discount = Number(item.discount || 0);
      const net = Number(item.total ?? item.lineTotal);

      return (
        Number.isFinite(quantity) &&
        quantity > 0 &&
        Number.isFinite(unitPrice) &&
        unitPrice >= 0 &&
        Number.isFinite(discount) &&
        discount >= 0 &&
        Number.isFinite(net) &&
        net >= 0 &&
        Math.abs(
          roundMoney(
            Math.max(quantity * unitPrice - discount, 0)
          ) - net
        ) < 0.011
      );
    });

    if (!validItems) {
      return Response.json(
        { error: "Invalid purchase item amounts" },
        { status: 400 }
      );
    }

    const itemsSubtotal = roundMoney(
      items.reduce(
        (sum, item) =>
          sum + Number(item.total ?? item.lineTotal),
        0
      )
    );

    const expectedSubtotal = roundMoney(
      itemsSubtotal - additionalDiscount
    );

    const expectedVat =
      additionalDiscount === 0
        ? roundMoney(
            items.reduce(
              (sum, item) =>
                sum +
                roundMoney(
                  Number(item.total ?? item.lineTotal) * 0.15
                ),
              0
            )
          )
        : roundMoney(expectedSubtotal * 0.15);

    const expectedGrandTotal = roundMoney(
      expectedSubtotal + expectedVat
    );

    const sameMoney = (actual, expected) =>
      Number.isFinite(Number(actual)) &&
      Math.abs(Number(actual) - expected) < 0.005;

    if (
      additionalDiscount > itemsSubtotal ||
      !sameMoney(subtotal, expectedSubtotal) ||
      !(additionalDiscount === 0
        ? Number.isFinite(Number(vatAmount)) &&
          Math.abs(Number(vatAmount) - expectedVat) <=
            items.length * 0.010001
        : sameMoney(vatAmount, expectedVat)) ||
      !sameMoney(
        grandTotal,
        roundMoney(expectedSubtotal + Number(vatAmount))
      )
    ) {
      return Response.json(
        { error: "Purchase totals do not reconcile" },
        { status: 400 }
      );
    }


    /*
     * Upload supplier invoice to private Supabase Storage bucket.
     */
    if (invoiceFile && invoiceFile.size > 0) {
      const allowedTypes = ["application/pdf", "image/jpeg", "image/png"];

      if (!allowedTypes.includes(invoiceFile.type)) {
        return Response.json(
          {
            error: "Only PDF, JPG, and PNG invoice files are allowed",
          },
          { status: 400 },
        );
      }

      const maxFileSize = 50 * 1024 * 1024;

      if (invoiceFile.size > maxFileSize) {
        return Response.json(
          {
            error: "Invoice file must be 50 MB or smaller",
          },
          { status: 400 },
        );
      }

      const originalName = invoiceFile.name || "invoice";
      const safeName = originalName
        .replace(/[^a-zA-Z0-9._-]/g, "_")
        .replace(/_+/g, "_");

      const filePath = `purchases/${purchaseNo}-${Date.now()}-${safeName}`;

      const fileBuffer = await invoiceFile.arrayBuffer();

      const { error: uploadError } = await supabaseServer.storage
        .from("purchase-invoices")
        .upload(filePath, fileBuffer, {
          contentType: invoiceFile.type,
          upsert: false,
        });

      if (uploadError) {
        console.error("Purchase invoice upload error:", uploadError);

        return Response.json(
          {
            error: "Failed to upload purchase invoice",
            details: uploadError.message,
          },
          { status: 500 },
        );
      }

      uploadedInvoicePath = filePath;
    }

    /*
     * Create the purchase record.
     */
    // CW_ATOMIC_PURCHASE_API_V1

    if (paymentStatus !== "Unpaid") {
      if (uploadedInvoicePath) {
        await supabaseServer.storage
          .from("purchase-invoices")
          .remove([uploadedInvoicePath]);
      }

      return Response.json(
        { error: "Save as Unpaid before recording actual payments." },
        { status: 400 }
      );
    }

    const purchaseHeader = {
      purchase_no: purchaseNo,
      purchase_date: purchaseDate,
      supplier_id: supplierId,
      supplier,
      supplier_invoice_no: supplierInvoiceNo || null,
      payment_method: paymentMethod || "Credit",
      credit_period_days: creditPeriodDays,
      payment_status: "Unpaid",
      vat_registration_number: vatRegistrationNumber || null,
      subtotal: Number(subtotal) || 0,
      additional_discount: additionalDiscount,
      vat_amount: Number(vatAmount) || 0,
      grand_total: Number(grandTotal) || 0,
      invoice_file_name: invoiceFile?.name || null,
      invoice_file_path: uploadedInvoicePath,
    };

    const purchaseItems = items.map(item => ({
      item_name: String(item.item || item.itemName || "").trim(),
      description: String(item.description ?? "").trim() || null,
      quantity: Number(item.quantity),
      unit_price: Number(item.unitPrice),
      discount: Number(item.discount) || 0,
      line_total: Number(item.total ?? item.lineTotal),
    }));

    const {
      data: purchaseId,
      error: purchaseError
    } = await supabaseAdmin.rpc("cw_create_linked_purchase",
      {
        p_header: purchaseHeader,
        p_items: purchaseItems,
      }
    );

    if (purchaseError) {
      console.error("Atomic purchase creation failed:", purchaseError);

      if (uploadedInvoicePath) {
        await supabaseServer.storage
          .from("purchase-invoices")
          .remove([uploadedInvoicePath]);
      }

      return Response.json(
        {
          error: "Failed to create purchase",
          details: purchaseError.message,
        },
        { status: 400 }
      );
    }

    // Database transaction committed.
    // Prevent attachment cleanup after successful creation.

    uploadedInvoicePath = null;

    return Response.json(
      {
        id: purchaseId,
        success: true,
      },
      { status: 201 }
    );

  } catch (error) {
    console.error("Purchases POST request error:", error);

    if (uploadedInvoicePath) {
      await supabaseServer.storage
        .from("purchase-invoices")
        .remove([uploadedInvoicePath]);
    }

    return Response.json(
      {
        error: "Failed to create purchase",
        details: error.message,
      },
      { status: 500 },
    );
  }
}

// PURCHASE_EDIT_API_V1

export async function PUT(request) {
  const accessDenied = await requirePurchaseAccess(request);
  if (accessDenied) return accessDenied;

  try {
    const denied = await enforceManagerApiAccess(
      "/api/purchases",
      "PUT"
    );

    if (denied) return denied;

    const formData = await request.formData();

    const read = (name) =>
      String(formData.get(name) ?? "").trim();

    const purchaseId = read("purchaseId");

    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(purchaseId)) {
      return Response.json(
        { error: "Invalid purchase ID." },
        { status: 400 }
      );
    }

    const supplier = read("supplier");
    const purchaseDate = read("purchaseDate");
    const paymentMethod = read("paymentMethod");

    const creditPeriodDays = readCreditPeriod(
      formData,
      paymentMethod
    );

    if (creditPeriodDays === undefined) {
      return Response.json(
        { error: "Please select a valid credit period." },
        { status: 400 }
      );
    }

    const paymentStatus = read("paymentStatus");

    if (!supplier || !purchaseDate || !paymentMethod) {
      return Response.json(
        { error: "Required purchase information is missing." },
        { status: 400 }
      );
    }

    if (paymentStatus !== "Unpaid") {
      return Response.json(
        { error: "Invalid payment status." },
        { status: 400 }
      );
    }

    let rawItems;

    try {
      rawItems = JSON.parse(read("items"));
    } catch {
      return Response.json(
        { error: "Invalid purchase items." },
        { status: 400 }
      );
    }

    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return Response.json(
        { error: "At least one purchase item is required." },
        { status: 400 }
      );
    }

    const items = rawItems.map((item) => ({
      item_name: String(item.item || "").trim(),
      description: String(item.description ?? "").trim() || null,
      quantity: Number(item.quantity),
      unit_price: Number(item.unitPrice),
      discount: Number(item.discount || 0),
      line_total: Number(item.total),
    }));

    const invalidItem = items.some((item) =>
      !item.item_name ||
      !Number.isFinite(item.quantity) ||
      item.quantity <= 0 ||
      !Number.isFinite(item.unit_price) ||
      item.unit_price < 0 ||
      !Number.isFinite(item.discount) ||
      item.discount < 0 ||
      !Number.isFinite(item.line_total) ||
      item.line_total < 0
    );

    if (invalidItem) {
      return Response.json(
        { error: "Invalid purchase item amounts." },
        { status: 400 }
      );
    }

    const header = {
      purchase_date: purchaseDate,
      supplier,
      supplier_invoice_no: read("supplierInvoiceNo") || null,
      payment_method: paymentMethod,
      credit_period_days: creditPeriodDays,
      payment_status: paymentStatus,
      vat_registration_number:
        read("vatRegistrationNumber") || null,
      subtotal: Number(read("subtotal")),
      additional_discount:
        Number(read("additionalDiscount") || 0),
      vat_amount: Number(read("vatAmount")),
      grand_total: Number(read("grandTotal")),
    };

    const amounts = [
      header.subtotal,
      header.additional_discount,
      header.vat_amount,
      header.grand_total,
    ];

    if (amounts.some((value) =>
      !Number.isFinite(value) || value < 0
    )) {
      return Response.json(
        { error: "Invalid purchase summary amounts." },
        { status: 400 }
      );
    }

    const invoiceFile = formData.get("invoiceFile");

    if (invoiceFile && invoiceFile.size > 0) {
      return Response.json(
        { error: "Invoice replacement is not supported during editing." },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseServer.rpc(
      "update_unpaid_purchase",
      {
        p_purchase_id: purchaseId,
        p_header: header,
        p_items: items,
      }
    );

    if (error) {
      console.error("Purchase update error:", error);

      const message = error.message || "Purchase update failed.";

      if (message.includes("Only unpaid purchases")) {
        return Response.json(
          { error: message },
          { status: 409 }
        );
      }

      if (message.includes("Purchase not found")) {
        return Response.json(
          { error: message },
          { status: 404 }
        );
      }

      if (error.code === "P0001") {
        return Response.json(
          { error: message },
          { status: 400 }
        );
      }

      return Response.json(
        { error: "Purchase update failed. No changes were saved." },
        { status: 500 }
      );
    }

    return Response.json({
      success: true,
      id: data,
      message: "Purchase updated successfully.",
    });

  } catch (error) {
    console.error("Purchase PUT error:", error);

    return Response.json(
      { error: "Failed to update purchase." },
      { status: 500 }
    );
  }
}
