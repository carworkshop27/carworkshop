import { enforceManagerApiAccess } from "../../../lib/managerApiGuard";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { supabaseAdmin } from "../../../lib/supabaseAdmin";
import { calculateInvoiceTotals } from "../../../lib/zatca/invoiceTotals.mjs";
import { ZATCA_SELLER } from "../../../lib/zatca/sellerConfig.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function authenticate() {
  const cookieStore = await cookies();
  const token = cookieStore.get("workshop_access_token")?.value;

  if (!token) return { error: "Unauthorized", status: 401 };

  const { data, error } = await supabaseAdmin.auth.getUser(token);

  if (error || !data?.user?.id) {
    return { error: "Unauthorized", status: 401 };
  }

  const { data: profile, error: profileError } = await supabaseAdmin
    .from("workshop_users")
    .select("id, role, is_active")
    .eq("id", data.user.id)
    .maybeSingle();

  if (profileError) {
    return { error: "Authorization unavailable", status: 503 };
  }

  if (!profile?.is_active) {
    return { error: "Unauthorized", status: 401 };
  }

  return { user: profile };
}

const respond = (message, status) =>
  NextResponse.json({ error: message }, { status });

/* CW_AUTO_CUSTOMER_REGISTRATION_V2
   Match by customer name AND mobile.
   Different names may share the same mobile.
   Never overwrite an existing customer.
*/
function normalizePhone(value) {
  let digits = String(value ?? "").replace(/\D/g, "");

  if (/^009665\d{8}$/.test(digits)) digits = digits.slice(5);
  else if (/^9665\d{8}$/.test(digits)) digits = digits.slice(3);
  else if (/^05\d{8}$/.test(digits)) digits = digits.slice(1);

  return digits;
}

function normalizeName(value) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase();
}

// CW_WALK_IN_STANDALONE_RESOLVER_V1
async function resolveStandaloneWalkIn(body) {
  const customerId = String(body.customer_id ?? "").trim();

  if (!customerId) {
    return { isWalkIn: false };
  }

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(customerId)) {
    return { error: "Invalid customer ID.", status: 400 };
  }

  const { data: customer, error: customerError } = await supabaseAdmin
    .from("crm_customers")
    .select("id, first_name, last_name, is_walk_in")
    .eq("id", customerId)
    .maybeSingle();

  if (customerError) {
    return { error: "Customer verification failed.", status: 500 };
  }

  if (!customer) {
    return { error: "Selected customer was not found.", status: 400 };
  }

  if (!customer.is_walk_in) {
    return { isWalkIn: false };
  }

  if (String(body.customer_vat ?? "").trim()) {
    return { error: "Walk-in customer VAT must be empty.", status: 400 };
  }

  const phone = String(body.customer_phone ?? "").trim();

  if (!phone || phone.length > 30) {
    return { error: "A valid Walk-in mobile number is required.", status: 400 };
  }

  const { data: mobile, error: mobileError } = await supabaseAdmin.rpc(
    "cw_normalize_walk_in_mobile",
    { p_mobile: phone }
  );

  if (mobileError || !mobile) {
    return { error: "A valid Saudi mobile number is required.", status: 400 };
  }

  const { data: identity, error: identityError } = await supabaseAdmin.rpc(
    "cw_resolve_walk_in_customer",
    { p_mobile: mobile }
  );

  if (identityError || !identity) {
    return { error: "Unable to resolve individual Walk-in customer.", status: 400 };
  }

  return {
    isWalkIn: true,
    customerId: customer.id,
    walkInCustomerId: identity,
    customerName: [customer.first_name, customer.last_name]
      .filter(Boolean)
      .join(" "),
    mobile,
  };
}

async function registerInvoiceCustomer(invoice) {
  const fullName = String(invoice.customer_name || "").trim();
  const phone = normalizePhone(invoice.customer_phone);

  if (!fullName) {
    return {
      status: "skipped",
      message: "Customer name is missing.",
    };
  }

  if (!phone) {
    return {
      status: "skipped",
      message: "Invoice saved, but customer registration requires a mobile number.",
    };
  }

  try {
    // Check all CRM records, including previously saved phone formats.
    // Pagination prevents the 1,000-row default limit from hiding customers.
    let existingCustomer = null;

    for (let offset = 0; ; offset += 500) {
      const { data, error } = await supabaseAdmin
        .from("crm_customers")
        .select("id, first_name, last_name, phone")
        .eq("is_walk_in", false)
        .order("id", { ascending: true })
        .range(offset, offset + 499);

      if (error) throw error;

      const rows = data || [];

      existingCustomer = rows.find((customer) => {
        const storedName = normalizeName(
          [customer.first_name, customer.last_name]
            .filter(Boolean)
            .join(" ")
        );

        return (
          storedName === normalizeName(fullName) &&
          normalizePhone(customer.phone) === phone
        );
      });

      if (existingCustomer || rows.length < 500) break;
    }

    if (existingCustomer) {
      return {
        status: "existing",
        customerId: existingCustomer.id,
        message: "Existing customer found. No information overwritten.",
      };
    }

    const nameParts = fullName.split(/\s+/);
    const firstName = nameParts.shift();
    const lastName = nameParts.join(" ") || null;

    const { data: created, error: insertError } = await supabaseAdmin
      .from("crm_customers")
      .insert({
        first_name: firstName,
        last_name: lastName,
        phone,
        address: String(invoice.customer_address || "").trim() || null,
        customer_vat: invoice.customer_vat || null,
      })
      .select("id")
      .single();

    if (insertError) throw insertError;

    return {
      status: "registered",
      customerId: created.id,
      message: "Customer registered successfully.",
    };
  } catch (error) {
    console.error("Customer registration failed:", error);

    return {
      status: "failed",
      message: "Invoice saved, but customer registration failed.",
    };
  }
}
export async function GET() {
  const managerAccessDenied = await enforceManagerApiAccess(
    "/api/standalone-sales-invoices",
    "GET"
  );

  if (managerAccessDenied) return managerAccessDenied;

  try {
    const auth = await authenticate();

    if (auth.error) return respond(auth.error, auth.status);

    const { data, error } = await supabaseAdmin
      .from("standalone_sales_invoices")
      .select("*")

      .order("created_at", { ascending: false })
      .limit(500);

    if (error) throw error;

    return NextResponse.json(
      { success: true, invoices: data || [] },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error("Standalone invoice GET:", error);
    return respond("Failed to load sales invoices.", 500);
  }
}

export async function POST(request) {
  const managerAccessDenied = await enforceManagerApiAccess(
    "/api/standalone-sales-invoices",
    "POST"
  );

  if (managerAccessDenied) return managerAccessDenied;

  try {
    const auth = await authenticate();

    if (auth.error) return respond(auth.error, auth.status);

    const body = await request.json();

    // CW_INVOICE_CUSTOMER_VAT_V1
    const customerVat = String(body.customer_vat ?? "").trim();

    if (customerVat && !/^[0-9]{15}$/.test(customerVat)) {
      return respond(
        "Customer VAT number must contain exactly 15 digits.",
        400
      );
    }

    if (!["professional", "workshop", "partner-workshop"].includes(body.template_type)) {
      return respond("Invalid invoice template.", 400);
    }

    if (!String(body.customer_name || "").trim()) {
      return respond("Customer name is required.", 400);
    }

    if (!Array.isArray(body.items) || !body.items.length) {
      return respond("At least one item is required.", 400);
    }

    const items = body.items.map((item) => ({
      category:
        ["workshop", "partner-workshop"].includes(body.template_type) && item.category === "labor"
          ? "labor"
          : ["workshop", "partner-workshop"].includes(body.template_type)
            ? "part"
            : "item",
      description: String(item.description || "").trim(),
      quantity: Number(item.quantity),
      unitPrice: Number(item.unitPrice),
      discount: Number(item.discount || 0),
    }));

    if (
      items.some(
        (item) =>
          !item.description ||
          !Number.isFinite(item.quantity) ||
          item.quantity <= 0 ||
          !Number.isFinite(item.unitPrice) ||
          item.unitPrice < 0 ||
          !Number.isFinite(item.discount) ||
          item.discount < 0 ||
          item.discount > item.quantity * item.unitPrice
      )
    ) {
      return respond("Invalid invoice items or amounts.", 400);
    }

    let totals;
    try {
      totals = calculateInvoiceTotals(items, Number(body.discount || 0), ZATCA_SELLER.vatRate);
    } catch (error) {
      return respond(error.message || "Invalid invoice totals.", 400);
    }
    const { subtotal, discount } = totals;

    const date = String(body.invoice_date || "");

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number.isNaN(Date.parse(`${date}T00:00:00Z`))
    ) {
      return respond("Invalid invoice date.", 400);
    }

    if (date < ZATCA_SELLER.vatEffectiveDate) {
      return respond("New VAT invoice date cannot precede VAT registration effective date.", 400);
    }

    const clean = (value) =>
      String(value ?? "").trim().slice(0, 1000);

    // CW_WALK_IN_STANDALONE_CREATE_V1
    const walkIn = await resolveStandaloneWalkIn(body);

    if (walkIn.error) {
      return respond(walkIn.error, walkIn.status);
    }

    const record = {
      invoice_no: "",
      ...(walkIn.isWalkIn
        ? {
            customer_id: walkIn.customerId,
            walk_in_customer_id: walkIn.walkInCustomerId,
          }
        : {}),
      template_type: body.template_type,
      invoice_date: date,
      company_name: clean(body.company_name),
      company_name_ar: clean(body.company_name_ar),
      company_phone: clean(body.company_phone),
      company_address: clean(body.company_address),
      customer_name: walkIn.isWalkIn ? walkIn.customerName : clean(body.customer_name),
      customer_name_ar: clean(body.customer_name_ar),
      customer_phone: walkIn.isWalkIn ? walkIn.mobile : clean(body.customer_phone),
      customer_address: clean(body.customer_address),
      ...(Object.prototype.hasOwnProperty.call(body, "customer_vat")
        ? { customer_vat: customerVat || null }
        : {}),
      vehicle_make: clean(body.vehicle_make),
      vehicle_model: clean(body.vehicle_model),
      plate_number: clean(body.plate_number),
      chassis_number: clean(body.chassis_number),
      mileage: clean(body.mileage),
      items,
      subtotal,
      discount: totals.discount,
      taxable_amount: totals.taxableAmount,
      vat_rate: totals.vatRate,
      vat_amount: totals.vatAmount,
      total_amount: totals.totalAmount,
      currency: "SAR",
      notes: clean(body.notes),
      status: "draft",
    };

    const { data, error } = await supabaseAdmin
      .from("standalone_sales_invoices")
      .insert({
        ...record,
        job_id: null,
        job_relationship: "INDEPENDENT",
      })
      .select("*")
      .single();

    if (error) throw error;

    const customerRegistration = walkIn.isWalkIn
      ? {
          status: "existing",
          customerId: walkIn.customerId,
          walkInCustomerId: walkIn.walkInCustomerId,
          message: "Individual Walk-in customer linked successfully.",
        }
      : await registerInvoiceCustomer(data);

    return NextResponse.json(
      { success: true, invoice: data, customerRegistration },
      { status: 201 }
    );
  } catch (error) {
    console.error("Standalone invoice POST:", error);
    return respond("Failed to save sales invoice.", 500);
  }
}

export async function PUT(request) {
  const managerAccessDenied = await enforceManagerApiAccess(
    "/api/standalone-sales-invoices",
    "PUT"
  );

  if (managerAccessDenied) return managerAccessDenied;

  try {
    const auth = await authenticate();
    if (auth.error) return respond(auth.error, auth.status);

    const body = await request.json();

    // CW_INVOICE_CUSTOMER_VAT_V1
    const customerVat = String(body.customer_vat ?? "").trim();

    if (customerVat && !/^[0-9]{15}$/.test(customerVat)) {
      return respond(
        "Customer VAT number must contain exactly 15 digits.",
        400
      );
    }

    if (
      typeof body.id !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(body.id)
    ) {
      return respond("Invalid invoice ID.", 400);
    }

    const { data: existing, error: findError } = await supabaseAdmin
      .from("standalone_sales_invoices")
      .select("id, invoice_no, template_type, status, issued_at, vat_amount, customer_id, walk_in_customer_id, customer_phone")
      .eq("id", body.id)
      .maybeSingle();

    if (findError) throw findError;
    if (!existing) return respond("Invoice not found.", 404);

    if (existing.status === "issued" || existing.issued_at) {
      return respond("Issued invoices cannot be edited.", 409);
    }

    // Historical classification is based on the immutable registry, never on nullable VAT fields.
    const { data: historical, error: historicalError } = await supabaseAdmin
      .from("cw_zatca_historical_invoices")
      .select("invoice_id")
      .eq("invoice_id", existing.id)
      .maybeSingle();

    if (historicalError) throw historicalError;

    if (historical) {
      return respond(
        "Historical invoices are protected and cannot be edited.",
        409
      );
    }

    if (existing.status !== "draft") {
      return respond("Only draft invoices can be edited.", 409);
    }

    if (!historical && existing.vat_amount === null) {
      return respond("VAT draft data is incomplete. Editing is blocked.", 409);
    }

    if (body.template_type !== existing.template_type) {
      return respond("Invoice template cannot be changed.", 400);
    }

    if (!String(body.customer_name || "").trim()) {
      return respond("Customer name is required.", 400);
    }

    if (!Array.isArray(body.items) || !body.items.length) {
      return respond("At least one item is required.", 400);
    }

    const items = body.items.map((item) => ({
      category:
        ["workshop", "partner-workshop"].includes(existing.template_type) && item.category === "labor"
          ? "labor"
          : ["workshop", "partner-workshop"].includes(existing.template_type)
            ? "part"
            : "item",
      description: String(item.description || "").trim(),
      quantity: Number(item.quantity),
      unitPrice: Number(item.unitPrice),
      discount: Number(item.discount || 0),
    }));

    if (
      items.some(
        (item) =>
          !item.description ||
          !Number.isFinite(item.quantity) ||
          item.quantity <= 0 ||
          !Number.isFinite(item.unitPrice) ||
          item.unitPrice < 0 ||
          !Number.isFinite(item.discount) ||
          item.discount < 0 ||
          item.discount > item.quantity * item.unitPrice
      )
    ) {
      return respond("Invalid invoice items or amounts.", 400);
    }

    let totals;
    try {
      totals = calculateInvoiceTotals(items, Number(body.discount || 0), ZATCA_SELLER.vatRate);
    } catch (error) {
      return respond(error.message || "Invalid invoice totals.", 400);
    }
    const { subtotal, discount } = totals;

    const date = String(body.invoice_date || "");

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      Number.isNaN(Date.parse(`${date}T00:00:00Z`))
    ) {
      return respond("Invalid invoice date.", 400);
    }

    const clean = (value) =>
      String(value ?? "").trim().slice(0, 1000);

    // CW_WALK_IN_STANDALONE_UPDATE_V1
    const walkInMasterId = "bec958fc-7dd7-4204-b187-d59ac9fca6e5";

    const requestedCustomerId = String(
      body.customer_id ?? existing.customer_id ?? ""
    ).trim();

    if (
      existing.customer_id === walkInMasterId &&
      !existing.walk_in_customer_id
    ) {
      return respond(
        "Historical unallocated Walk-in invoices are protected.",
        409
      );
    }

    if (existing.walk_in_customer_id) {
      if (requestedCustomerId !== existing.customer_id) {
        return respond(
          "Walk-in customer reassignment is not permitted.",
          409
        );
      }

      const { data: mobile, error: mobileError } =
        await supabaseAdmin.rpc(
          "cw_normalize_walk_in_mobile",
          { p_mobile: String(body.customer_phone ?? "").trim() }
        );

      if (mobileError || mobile !== existing.customer_phone) {
        return respond(
          "The individual Walk-in mobile number cannot be changed.",
          409
        );
      }
    }

    if (
      !existing.walk_in_customer_id &&
      requestedCustomerId === walkInMasterId
    ) {
      return respond(
        "Create a new Walk-in invoice instead of converting an existing draft.",
        409
      );
    }

    const walkIn = await resolveStandaloneWalkIn({
      ...body,
      customer_id: requestedCustomerId,
    });

    if (walkIn.error) {
      return respond(walkIn.error, walkIn.status);
    }

    if (
      existing.walk_in_customer_id &&
      walkIn.walkInCustomerId !== existing.walk_in_customer_id
    ) {
      return respond("Walk-in customer identity mismatch.", 409);
    }

    const changes = {
      invoice_date: date,
      company_name: clean(body.company_name),
      company_name_ar: clean(body.company_name_ar),
      company_phone: clean(body.company_phone),
      company_address: clean(body.company_address),
      customer_name: walkIn.isWalkIn ? walkIn.customerName : clean(body.customer_name),
      customer_name_ar: clean(body.customer_name_ar),
      customer_phone: walkIn.isWalkIn ? walkIn.mobile : clean(body.customer_phone),
      customer_address: clean(body.customer_address),
      ...(Object.prototype.hasOwnProperty.call(body, "customer_vat")
        ? { customer_vat: customerVat || null }
        : {}),
      vehicle_make: clean(body.vehicle_make),
      vehicle_model: clean(body.vehicle_model),
      plate_number: clean(body.plate_number),
      chassis_number: clean(body.chassis_number),
      mileage: clean(body.mileage),
      items,
      subtotal,
      discount: totals.discount,
      ...(historical
        ? { total_amount: totals.taxableAmount }
        : {
            taxable_amount: totals.taxableAmount,
            vat_rate: totals.vatRate,
            vat_amount: totals.vatAmount,
            total_amount: totals.totalAmount,
          }),
      notes: clean(body.notes),
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabaseAdmin
      .from("standalone_sales_invoices")
      .update(changes)
      .eq("id", existing.id)
      .eq("status", "draft")
      .is("issued_at", null)
      .select("*")
      .maybeSingle();

    if (error) throw error;
    if (!data) return respond("Invoice is no longer an editable draft.", 409);

    const customerRegistration = walkIn.isWalkIn
      ? {
          status: "existing",
          customerId: walkIn.customerId,
          walkInCustomerId: walkIn.walkInCustomerId,
          message: "Individual Walk-in customer preserved.",
        }
      : await registerInvoiceCustomer(data);

    return NextResponse.json({
      success: true,
      invoice: data,
      customerRegistration,
    });
  } catch (error) {
    console.error("Standalone invoice PUT:", error);
    return respond("Failed to update sales invoice.", 500);
  }
}
