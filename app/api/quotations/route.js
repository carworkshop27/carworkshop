import { enforceManagerApiAccess } from "../../../lib/managerApiGuard";
import { NextResponse } from "next/server";
import { requireWorkshopQuotationAccess } from "../../../lib/workshopAuth";
import { supabaseServer } from "../../../lib/supabaseServer";
import { supabaseAdmin } from "../../../lib/supabaseAdmin";

const VAT_RATE = 15;

// CW_QUOTATION_CRM_CUSTOMER_LINK_V1
async function validateQuotationCustomer(body) {
  const customerId = String(body.customerId || "").trim();

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(customerId)) {
    return {
      error: "Please select a registered customer.",
      status: 400,
    };
  }

  const { data, error } = await supabaseServer
    .from("crm_customers")
    .select("id, first_name, last_name, is_walk_in")
    .eq("id", customerId)
    .maybeSingle();

  if (error) {
    console.error("Quotation customer validation failed:", error);
    return {
      error: "Unable to validate the selected customer.",
      status: 500,
    };
  }

  if (!data) {
    return {
      error: "Selected customer does not exist in CRM.",
      status: 400,
    };
  }

  const registeredName = [data.first_name, data.last_name]
    .filter(Boolean)
    .join(" ")
    .trim();

  if (String(body.customerName || "").trim() !== registeredName) {
    return {
      error: "Customer name does not match the selected CRM customer. Please select the customer again.",
      status: 400,
    };
  }

  // CW_WALK_IN_QUOTATION_CUSTOMER_V1
  return {
    customerId: data.id,
    isWalkIn: data.is_walk_in === true,
  };
}

// CW_WALK_IN_QUOTATION_IDENTITY_V1
async function resolveQuotationWalkIn(customerValidation, contactNumber) {
  if (!customerValidation.isWalkIn) {
    return {
      walkInCustomerId: null,
      contactNumber,
    };
  }

  const { data: mobile, error: mobileError } =
    await supabaseAdmin.rpc("cw_normalize_walk_in_mobile", {
      p_mobile: contactNumber,
    });

  if (mobileError || !mobile) {
    return {
      error: "A valid Saudi mobile number is required for Walk-in Customer.",
      status: 400,
    };
  }

  const { data: walkInCustomerId, error: resolveError } =
    await supabaseAdmin.rpc("cw_resolve_walk_in_customer", {
      p_mobile: mobile,
    });

  if (resolveError || !walkInCustomerId) {
    return {
      error: "Unable to resolve Walk-in customer identity.",
      status: 400,
    };
  }

  return {
    walkInCustomerId,
    contactNumber: mobile,
  };
}

const roundMoney = (value) => Number(Number(value || 0).toFixed(2));

export async function GET() {
  const managerAccessDenied = await enforceManagerApiAccess(
    "/api/quotations",
    "GET"
  );

  if (managerAccessDenied) return managerAccessDenied;

  try {
    const { data: quotations, error: quotationsError } = await supabaseServer
      .from("quotations")
      .select("*")
      .order("created_at", { ascending: false });

    if (quotationsError) {
      console.error("Quotations GET error:", quotationsError);

      return NextResponse.json(
        {
          error: "Failed to fetch quotations.",
          details: quotationsError.message,
        },
        { status: 500 },
      );
    }

    if (!quotations || quotations.length === 0) {
      return NextResponse.json([]);
    }

    const quotationIds = quotations.map((quotation) => quotation.id);

    const { data: items, error: itemsError } = await supabaseServer
      .from("quotation_items")
      .select("*")
      .in("quotation_id", quotationIds)
      .order("created_at", { ascending: true });

    if (itemsError) {
      console.error("Quotation items GET error:", itemsError);

      return NextResponse.json(
        {
          error: "Failed to fetch quotation items.",
          details: itemsError.message,
        },
        { status: 500 },
      );
    }

    const { data: terms, error: termsError } = await supabaseServer
      .from("quotation_terms")
      .select("*")
      .in("quotation_id", quotationIds)
      .order("line_number", { ascending: true });

    if (termsError) {
      console.error("Quotation terms GET error:", termsError);

      return NextResponse.json(
        {
          error: "Failed to fetch quotation terms.",
          details: termsError.message,
        },
        { status: 500 },
      );
    }

    const itemsByQuotation = new Map();
    const termsByQuotation = new Map();

    for (const item of items || []) {
      if (!itemsByQuotation.has(item.quotation_id)) {
        itemsByQuotation.set(item.quotation_id, []);
      }

      itemsByQuotation.get(item.quotation_id).push(item);
    }

    for (const term of terms || []) {
      if (!termsByQuotation.has(term.quotation_id)) {
        termsByQuotation.set(term.quotation_id, []);
      }

      termsByQuotation.get(term.quotation_id).push(term);
    }

    const result = quotations.map((quotation) => ({
      ...quotation,
      items: itemsByQuotation.get(quotation.id) || [],
      terms: termsByQuotation.get(quotation.id) || [],
    }));

    return NextResponse.json(result);
  } catch (error) {
    console.error("Quotations GET request error:", error);

    return NextResponse.json(
      {
        error: "Failed to fetch quotations.",
        details: error.message,
      },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  const managerAccessDenied = await enforceManagerApiAccess(
    "/api/quotations",
    "POST"
  );

  if (managerAccessDenied) return managerAccessDenied;

  let createdQuotationId = null;

  try {
    const authorization = await requireWorkshopQuotationAccess("POST");

    if (!authorization.authorized) {
      return NextResponse.json(
        { error: authorization.error },
        { status: authorization.status }
      );
    }

    const body = await request.json();

    const customerValidation = await validateQuotationCustomer(body);

    if (customerValidation.error) {
      return NextResponse.json(
        { error: customerValidation.error },
        { status: customerValidation.status }
      );
    }

    const customerId = customerValidation.customerId;

    const customerName = String(body.customerName || "").trim();

    const address = String(body.address || "").trim();

    const contactNumber = String(body.contactNumber || "").trim();

    const walkInIdentity = await resolveQuotationWalkIn(
      customerValidation,
      contactNumber
    );

    if (walkInIdentity.error) {
      return NextResponse.json(
        { error: walkInIdentity.error },
        { status: walkInIdentity.status }
      );
    }

    const email = String(body.email || "").trim();
    const customerVat = String(body.customerVat || "").trim();

    const items = Array.isArray(body.items) ? body.items : [];

    const terms = Array.isArray(body.terms) ? body.terms : [];

    if (!contactNumber) {
      return Response.json(
        { error: "Contact Number is required." },
        { status: 400 },
      );
    }

    if (!customerName) {
      return NextResponse.json(
        {
          error: "Customer / Company is required.",
        },
        { status: 400 },
      );
    }

    if (items.length === 0) {
      return NextResponse.json(
        {
          error: "At least one quotation item is required.",
        },
        { status: 400 },
      );
    }

    /*
     * Clean and calculate quotation items.
     *
     * Amount = Quantity Ã— Unit Price
     * VAT = Amount Ã— 15%
     * Total = Amount + VAT
     */
    const cleanedItems = items.map((item, index) => {
      const serialNumber = String(item.serialNumber ?? index + 1).trim();

      const description = String(item.description || "").trim();

      const quantity = Number(item.quantity || 0);

      const unitPrice = Number(item.unitPrice || 0);

      if (!description) {
        throw new Error(`Description is required for item ${index + 1}.`);
      }

      if (!Number.isFinite(quantity) || quantity <= 0) {
        throw new Error(
          `Quantity must be greater than zero for item ${index + 1}.`,
        );
      }

      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        throw new Error(
          `Unit Price must be a valid positive number for item ${index + 1}.`,
        );
      }

      const amount = roundMoney(quantity * unitPrice);

      const discountPercent = Number(item.discountPercent || 0);
      if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
        throw new Error("Discount must be between 0 and 100 percent.");
      }
      const discountAmount = roundMoney(amount * discountPercent / 100);
      const vatAmount = roundMoney((amount - discountAmount) * (VAT_RATE / 100));

      const total = roundMoney(amount - discountAmount + vatAmount);

      return {
        serial_number: serialNumber,
        description,
        quantity,
        unit_price: roundMoney(unitPrice),
        amount,
                discount_percent: discountPercent,
        discount_amount: discountAmount,
        vat_rate: VAT_RATE,
        vat_amount: vatAmount,
        total,
      };
    });

    /*
     * Terms and Conditions.
     *
     * The first line is always controlled by
     * the server and cannot be changed or deleted.
     */
    const additionalDiscount = Number(body.additionalDiscount ?? 0);
    const beforeAdditionalDiscount = roundMoney(
      cleanedItems.reduce((sum, item) => sum + item.total, 0)
    );

    if (!Number.isFinite(additionalDiscount) ||
        additionalDiscount < 0 ||
        additionalDiscount > beforeAdditionalDiscount) {
      throw new Error("Additional discount must be between 0 and the quotation total.");
    }

    const cleanedTerms = [
      {
        line_number: 1,
        term_text: "Bank Information - IBAN - Talaa Fahir",
        is_hardcoded: true,
      },
      ...terms
        .map((term) => String(term || "").trim())
        .filter(Boolean)
        .map((term, index) => ({
          line_number: index + 2,
          term_text: term,
          is_hardcoded: false,
        })),
    ];

    /*
     * Generate the quotation number inside
     * PostgreSQL.
     *
     * Example:
     * 0001.09.2026
     */
    const { data: quotationNumber, error: quotationNumberError } =
      await supabaseServer.rpc("generate_quotation_no");

    if (quotationNumberError) {
      console.error("Quotation number generation error:", quotationNumberError);

      return NextResponse.json(
        {
          error: "Failed to generate quotation number.",
          details: quotationNumberError.message,
        },
        { status: 500 },
      );
    }

    /*
     * Create the main quotation.
     */
    const { data: quotationData, error: quotationError } = await supabaseServer
      .from("quotations")
      .insert({
        quotation_no: quotationNumber,
        customer_id: customerId,
        walk_in_customer_id: walkInIdentity.walkInCustomerId,
        customer_name: customerName,
        address,
        contact_number: walkInIdentity.contactNumber,
        email,
        customer_vat: customerVat || null,
        additional_discount: additionalDiscount,
      })
      .select()
      .single();

    if (quotationError) {
      console.error("Quotation POST error:", quotationError);

      return NextResponse.json(
        {
          error: "Failed to create quotation.",
          details: quotationError.message,
        },
        { status: 500 },
      );
    }

    createdQuotationId = quotationData.id;

    /*
     * Create quotation items.
     */
    const quotationItems = cleanedItems.map((item) => ({
      quotation_id: quotationData.id,
      serial_number: item.serial_number,
      description: item.description,
      quantity: item.quantity,
      unit_price: item.unit_price,
      amount: item.amount,
            discount_percent: item.discount_percent,
      discount_amount: item.discount_amount,
      vat_rate: item.vat_rate,
      vat_amount: item.vat_amount,
      total: item.total,
    }));

    const { data: itemsData, error: itemsError } = await supabaseServer
      .from("quotation_items")
      .insert(quotationItems)
      .select();

    if (itemsError) {
      console.error("Quotation items POST error:", itemsError);

      await supabaseServer
        .from("quotations")
        .delete()
        .eq("id", quotationData.id);

      createdQuotationId = null;

      return NextResponse.json(
        {
          error: "Failed to create quotation items.",
          details: itemsError.message,
        },
        { status: 500 },
      );
    }

    /*
     * Create Terms and Conditions.
     */
    const quotationTerms = cleanedTerms.map((term) => ({
      quotation_id: quotationData.id,
      line_number: term.line_number,
      term_text: term.term_text,
      is_hardcoded: term.is_hardcoded,
    }));

    const { data: termsData, error: termsError } = await supabaseServer
      .from("quotation_terms")
      .insert(quotationTerms)
      .select();

    if (termsError) {
      console.error("Quotation terms POST error:", termsError);

      await supabaseServer
        .from("quotations")
        .delete()
        .eq("id", quotationData.id);

      createdQuotationId = null;

      return NextResponse.json(
        {
          error: "Failed to create quotation terms.",
          details: termsError.message,
        },
        { status: 500 },
      );
    }

    /*
     * Return the complete quotation.
     */
    return NextResponse.json(
      {
        ...quotationData,
        items: itemsData || [],
        terms: termsData || [],
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Quotations POST request error:", error);

    /*
     * Clean up the quotation if something
     * failed after it was created.
     */
    if (createdQuotationId) {
      await supabaseServer
        .from("quotations")
        .delete()
        .eq("id", createdQuotationId);
    }

    return NextResponse.json(
      {
        error: error.message || "Failed to create quotation.",
      },
      { status: 400 },
    );
  }
}

export async function PUT(request) {
  const managerAccessDenied = await enforceManagerApiAccess(
    "/api/quotations",
    "PUT"
  );

  if (managerAccessDenied) return managerAccessDenied;

  try {

    const authorization = await requireWorkshopQuotationAccess("PUT");

    if (!authorization.authorized) {
      return NextResponse.json(
        { error: authorization.error },
        { status: authorization.status }
      );
    }
    const body = await request.json();

    const customerValidation = await validateQuotationCustomer(body);

    if (customerValidation.error) {
      return NextResponse.json(
        { error: customerValidation.error },
        { status: customerValidation.status }
      );
    }

    const customerId = customerValidation.customerId;

    const quotationId = String(body.id || "").trim();

    // CW_QUOTATION_UPDATE_INVOICE_PROTECTION_V1

    if (!quotationId) {
      return NextResponse.json(
        { error: "Quotation ID is required." },
        { status: 400 }
      );
    }

    // CW_WALK_IN_QUOTATION_EDIT_PROTECTION_V1

    const { data: currentQuotation, error: lookupError } =
      await supabaseAdmin
        .from("quotations")
        .select("id, customer_id, walk_in_customer_id, contact_number")
        .eq("id", quotationId)
        .maybeSingle();

    if (lookupError) {
      return NextResponse.json(
        { error: "Unable to verify existing quotation." },
        { status: 500 }
      );
    }

    if (!currentQuotation) {
      return NextResponse.json(
        { error: "Quotation not found." },
        { status: 404 }
      );
    }

    const walkInMasterId =
      "bec958fc-7dd7-4204-b187-d59ac9fca6e5";

    if (currentQuotation.customer_id === walkInMasterId) {
      if (!currentQuotation.walk_in_customer_id) {
        return NextResponse.json(
          {
            error: "Historical unallocated Walk-in quotation is protected."
          },
          { status: 409 }
        );
      }

      if (!customerValidation.isWalkIn) {
        return NextResponse.json(
          {
            error: "Walk-in customer conversion is not permitted."
          },
          { status: 409 }
        );
      }

      const { data: normalizedMobile, error: mobileError } =
        await supabaseAdmin.rpc("cw_normalize_walk_in_mobile", {
          p_mobile: String(body.contactNumber || "").trim(),
        });

      if (mobileError || !normalizedMobile) {
        return NextResponse.json(
          { error: "A valid Saudi mobile number is required." },
          { status: 400 }
        );
      }

      if (normalizedMobile !== currentQuotation.contact_number) {
        return NextResponse.json(
          {
            error: "The individual Walk-in customer cannot be reassigned."
          },
          { status: 409 }
        );
      }
    }

    for (const table of ["invoices", "tax_invoices"]) {
      const { data: linkedInvoice, error: checkError } =
        await supabaseServer
          .from(table)
          .select("id")
          .eq("quotation_id", quotationId)
          .limit(1)
          .maybeSingle();

      if (checkError) {
        return NextResponse.json(
          { error: "Unable to verify quotation invoice status." },
          { status: 500 }
        );
      }

      if (linkedInvoice) {
        return NextResponse.json(
          {
            error: "This quotation cannot be modified because an invoice has already been generated."
          },
          { status: 409 }
        );
      }
    }

    const customerName = String(body.customerName || "").trim();
    const address = String(body.address || "").trim();
    const contactNumber = String(body.contactNumber || "").trim();

    const walkInIdentity = await resolveQuotationWalkIn(
      customerValidation,
      contactNumber
    );

    if (walkInIdentity.error) {
      return NextResponse.json(
        { error: walkInIdentity.error },
        { status: walkInIdentity.status }
      );
    }
    const email = String(body.email || "").trim();
    const customerVat = String(body.customerVat || "").trim();
    const items = Array.isArray(body.items) ? body.items : [];
    const terms = Array.isArray(body.terms) ? body.terms : [];

    if (!quotationId) {
      return NextResponse.json(
        { error: "Quotation ID is required." },
        { status: 400 },
      );
    }

    if (!contactNumber) {
      return Response.json(
        { error: "Contact Number is required." },
        { status: 400 },
      );
    }

    if (!customerName) {
      return NextResponse.json(
        { error: "Customer / Company is required." },
        { status: 400 },
      );
    }

    if (items.length === 0) {
      return NextResponse.json(
        { error: "At least one quotation item is required." },
        { status: 400 },
      );
    }

    const cleanedItems = items.map((item, index) => {
      const serialNumber = String(item.serialNumber ?? index + 1).trim();

      const description = String(item.description || "").trim();
      const quantity = Number(item.quantity || 0);
      const unitPrice = Number(item.unitPrice || 0);

      if (!description) {
        throw new Error(`Description is required for item ${index + 1}.`);
      }

      if (!Number.isFinite(quantity) || quantity <= 0) {
        throw new Error(
          `Quantity must be greater than zero for item ${index + 1}.`,
        );
      }

      if (!Number.isFinite(unitPrice) || unitPrice < 0) {
        throw new Error(
          `Unit Price must be a valid number for item ${index + 1}.`,
        );
      }

      const amount = roundMoney(quantity * unitPrice);
      const discountPercent = Number(item.discountPercent ?? item.discount_percent ?? 0);

      if (!Number.isFinite(discountPercent) || discountPercent < 0 || discountPercent > 100) {
        throw new Error("Discount must be between 0 and 100 percent.");
      }

      const discountAmount = roundMoney(amount * discountPercent / 100);
      const vatAmount = roundMoney((amount - discountAmount) * (VAT_RATE / 100));
      const total = roundMoney(amount - discountAmount + vatAmount);

      return {
        serial_number: serialNumber,
        description,
        quantity,
        unit_price: roundMoney(unitPrice),
        amount,
        discount_percent: discountPercent,
        discount_amount: discountAmount,
        vat_rate: VAT_RATE,
        vat_amount: vatAmount,
        total,
      };
    });

    const additionalDiscount = Number(body.additionalDiscount ?? 0);
    const beforeAdditionalDiscount = roundMoney(
      cleanedItems.reduce((sum, item) => sum + item.total, 0)
    );

    if (!Number.isFinite(additionalDiscount) ||
        additionalDiscount < 0 ||
        additionalDiscount > beforeAdditionalDiscount) {
      throw new Error("Additional discount must be between 0 and the quotation total.");
    }

    const cleanedTerms = [
      {
        line_number: 1,
        term_text: "Bank Information - IBAN - Talaa Fahir",
        is_hardcoded: true,
      },
      ...terms
        .map((term) => String(term || "").trim())
        .filter(Boolean)
        .map((term, index) => ({
          line_number: index + 2,
          term_text: term,
          is_hardcoded: false,
        })),
    ];

    const { data: quotationData, error: quotationError } = await supabaseServer
      .from("quotations")
      .update({
        customer_id: customerId,
        walk_in_customer_id: walkInIdentity.walkInCustomerId,
        customer_name: customerName,
        address,
        contact_number: walkInIdentity.contactNumber,
        email,
        customer_vat: customerVat || null,
        additional_discount: additionalDiscount,
      })
      .eq("id", quotationId)
      .select()
      .single();

    if (quotationError) {
      console.error("Quotation PUT error:", quotationError);

      return NextResponse.json(
        {
          error: "Failed to update quotation.",
          details: quotationError.message,
        },
        { status: 500 },
      );
    }

    const { error: deleteItemsError } = await supabaseServer
      .from("quotation_items")
      .delete()
      .eq("quotation_id", quotationId);

    if (deleteItemsError) {
      console.error("Quotation items DELETE error:", deleteItemsError);

      return NextResponse.json(
        {
          error: "Failed to replace quotation items.",
          details: deleteItemsError.message,
        },
        { status: 500 },
      );
    }

    const quotationItems = cleanedItems.map((item) => ({
      quotation_id: quotationId,
      serial_number: item.serial_number,
      description: item.description,
      quantity: item.quantity,
      unit_price: item.unit_price,
      amount: item.amount,
      discount_percent: item.discount_percent,
      discount_amount: item.discount_amount,
      vat_rate: item.vat_rate,
      vat_amount: item.vat_amount,
      total: item.total,
    }));

    const { data: itemsData, error: itemsError } = await supabaseServer
      .from("quotation_items")
      .insert(quotationItems)
      .select();

    if (itemsError) {
      console.error("Quotation items PUT error:", itemsError);

      return NextResponse.json(
        {
          error: "Failed to update quotation items.",
          details: itemsError.message,
        },
        { status: 500 },
      );
    }

    const { error: deleteTermsError } = await supabaseServer
      .from("quotation_terms")
      .delete()
      .eq("quotation_id", quotationId);

    if (deleteTermsError) {
      console.error("Quotation terms DELETE error:", deleteTermsError);

      return NextResponse.json(
        {
          error: "Failed to replace quotation terms.",
          details: deleteTermsError.message,
        },
        { status: 500 },
      );
    }

    const { data: termsData, error: termsError } = await supabaseServer
      .from("quotation_terms")
      .insert(
        cleanedTerms.map((term) => ({
          quotation_id: quotationId,
          line_number: term.line_number,
          term_text: term.term_text,
          is_hardcoded: term.is_hardcoded,
        })),
      )
      .select();

    if (termsError) {
      console.error("Quotation terms PUT error:", termsError);

      return NextResponse.json(
        {
          error: "Failed to update quotation terms.",
          details: termsError.message,
        },
        { status: 500 },
      );
    }

    return NextResponse.json(
      {
        ...quotationData,
        items: itemsData || [],
        terms: termsData || [],
      },
      { status: 200 },
    );
  } catch (error) {
    console.error("Quotations PUT request error:", error);

    return NextResponse.json(
      {
        error: error.message || "Failed to update quotation.",
      },
      { status: 400 },
    );
  }
}

export async function DELETE(request) {
  const managerAccessDenied = await enforceManagerApiAccess(
    "/api/quotations",
    "DELETE"
  );

  if (managerAccessDenied) return managerAccessDenied;

  try {

    const authorization = await requireWorkshopQuotationAccess("DELETE");

    if (!authorization.authorized) {
      return NextResponse.json(
        { error: authorization.error },
        { status: authorization.status }
      );
    }
    const { searchParams } = new URL(request.url);
    const quotationId = String(searchParams.get("id") || "").trim();

    if (!quotationId) {
      return NextResponse.json(
        { error: "Quotation ID is required." },
        { status: 400 },
      );
    }

    // A quotation must never be deleted after an invoice exists.
    const { data: existingInvoice, error: invoiceCheckError } =
      await supabaseServer
        .from("invoices")
        .select("id, invoice_no")
        .eq("quotation_id", quotationId)
        .limit(1)
        .maybeSingle();

    if (invoiceCheckError) {
      console.error("Quotation DELETE invoice check error:", invoiceCheckError);

      return NextResponse.json(
        { error: "Failed to verify invoice status." },
        { status: 500 },
      );
    }

    if (existingInvoice) {
      return NextResponse.json(
        {
          error:
            "This quotation cannot be deleted because an invoice has already been generated.",
        },
        { status: 409 },
      );
    }

    // A quotation must never be deleted after a tax invoice exists.
    const { data: existingTaxInvoice, error: taxInvoiceCheckError } =
      await supabaseServer
        .from("tax_invoices")
        .select("id, tax_invoice_no")
        .eq("quotation_id", quotationId)
        .limit(1)
        .maybeSingle();

    if (taxInvoiceCheckError) {
      console.error(
        "Quotation DELETE tax invoice check error:",
        taxInvoiceCheckError,
      );

      return NextResponse.json(
        { error: "Failed to verify tax invoice status." },
        { status: 500 },
      );
    }

    if (existingTaxInvoice) {
      return NextResponse.json(
        {
          error:
            "This quotation cannot be deleted because a tax invoice has already been generated.",
        },
        { status: 409 },
      );
    }

    // Delete child records first.
    const { error: itemsDeleteError } = await supabaseServer
      .from("quotation_items")
      .delete()
      .eq("quotation_id", quotationId);

    if (itemsDeleteError) {
      console.error("Quotation DELETE items error:", itemsDeleteError);

      return NextResponse.json(
        { error: "Failed to delete quotation items." },
        { status: 500 },
      );
    }

    const { error: termsDeleteError } = await supabaseServer
      .from("quotation_terms")
      .delete()
      .eq("quotation_id", quotationId);

    if (termsDeleteError) {
      console.error("Quotation DELETE terms error:", termsDeleteError);

      return NextResponse.json(
        { error: "Failed to delete quotation terms." },
        { status: 500 },
      );
    }

    const { data: deletedQuotation, error: quotationDeleteError } =
      await supabaseServer
        .from("quotations")
        .delete()
        .eq("id", quotationId)
        .select("id, quotation_no")
        .maybeSingle();

    if (quotationDeleteError) {
      console.error("Quotation DELETE error:", quotationDeleteError);

      return NextResponse.json(
        {
          error: "Failed to delete quotation.",
          details: quotationDeleteError.message,
        },
        { status: 500 },
      );
    }

    if (!deletedQuotation) {
      return NextResponse.json(
        { error: "Quotation not found." },
        { status: 404 },
      );
    }

    return NextResponse.json({
      success: true,
      message: "Quotation deleted successfully.",
      quotation: deletedQuotation,
    });
  } catch (error) {
    console.error("Quotation DELETE request error:", error);

    return NextResponse.json(
      { error: error.message || "Failed to delete quotation." },
      { status: 500 },
    );
  }
}
