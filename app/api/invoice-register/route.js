import "server-only";
import { supabaseAdmin } from "../../../lib/supabaseAdmin";
import { requireWorkshopManagerAccess } from "../../../lib/workshopAuth";
import { enforceManagerApiAccess } from "../../../lib/managerApiGuard";

export const dynamic = "force-dynamic";

// CW_CENTRAL_INVOICE_REGISTER_API_V1

const SOURCE_TYPES = [
  "PROFESSIONAL",
  "WORKSHOP",
  "PARTNER_WORKSHOP",
  "QUOTATION",
  "JOB_CARD",
];

const CLASSIFICATIONS = [
  "HISTORICAL",
  "LEGACY_ISSUED",
  "CENTRAL_ISSUED",
];

function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(value + "T00:00:00Z");

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

export async function GET(request) {
  const denied = await enforceManagerApiAccess(
    "/api/invoice-register",
    "GET"
  );

  if (denied) return denied;

  try {
    const auth = await requireWorkshopManagerAccess();

    if (!auth.authorized) {
      return Response.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    // CW_REGISTER_SUPER_USER_ACCESS_V1
    if (auth.user?.role !== "Super User") {
      return Response.json(
        { error: "Super User access required." },
        { status: 403 }
      );
    }

    const params = new URL(request.url).searchParams;

    // CW_INVOICE_REGISTER_DETAIL_V1

    if (params.has("id")) {
      const invoiceId = (params.get("id") || "").trim();

      if (
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          invoiceId
        )
      ) {
        return Response.json(
          { error: "Invalid invoice identifier." },
          { status: 400 }
        );
      }

      const {
        data: invoice,
        error: invoiceError,
      } = await supabaseAdmin
        .from("cw_invoice_register")
        .select("*")
        .eq("id", invoiceId)
        .maybeSingle();

      if (invoiceError) {
        console.error(
          "Invoice register detail:",
          invoiceError.message
        );

        return Response.json(
          { error: "Unable to retrieve invoice." },
          { status: 500 }
        );
      }

      if (!invoice) {
        return Response.json(
          { error: "Invoice not found." },
          { status: 404 }
        );
      }

      // CW_LEGACY_CORRECTED_CUSTOMER_VAT_V1
      let correctedCustomerVat = null;

      if (
        invoice.record_classification === "LEGACY_ISSUED" &&
        invoice.source_type === "QUOTATION" &&
        !String(invoice.customer_vat_number || "").trim() &&
        invoice.original_tax_invoice_number
      ) {
        const { data: sourceTax, error: sourceError } =
          await supabaseAdmin
            .from("tax_invoices")
            .select("customer_vat_number")
            .eq(
              "tax_invoice_no",
              invoice.original_tax_invoice_number
            )
            .maybeSingle();

        if (sourceError) {
          console.error(
            "Legacy invoice VAT lookup:",
            sourceError.message
          );

          return Response.json(
            { error: "Unable to verify corrected customer VAT." },
            { status: 500 }
          );
        }

        const sourceVat = String(
          sourceTax?.customer_vat_number || ""
        ).trim();

        if (/^3[0-9]{13}3$/.test(sourceVat)) {
          correctedCustomerVat = sourceVat;
        }
      }

      return Response.json(
        {
          success: true,
          invoice: {
            ...invoice,
            corrected_customer_vat_number: correctedCustomerVat,
          },
          isHistorical:
            invoice.record_classification === "HISTORICAL",
          isIssued:
            invoice.record_classification === "LEGACY_ISSUED" ||
            invoice.record_classification === "CENTRAL_ISSUED",
          hasStoredQr:
            Boolean(invoice.zatca_qr_payload),
        },
        {
          headers: {
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const sourceType = params.get("sourceType") || "";
    const classification = params.get("classification") || "";
    // CW_OFFICIAL_REGISTER_SCOPE_V1
    const historicalArchive = classification === "HISTORICAL";

    const registerTable = historicalArchive
      ? "cw_historical_invoice_archive"
      : "cw_official_invoice_register";
    const dateFrom = params.get("dateFrom") || "";
    const dateTo = params.get("dateTo") || "";
    const search = (params.get("search") || "").trim();

    const page = Number(params.get("page") || 1);
    const pageSize = Number(params.get("pageSize") || 50);

    if (
      !Number.isSafeInteger(page) ||
      page < 1 ||
      page > 100000 ||
      !Number.isSafeInteger(pageSize) ||
      pageSize < 1 ||
      pageSize > 200
    ) {
      return Response.json(
        { error: "Invalid pagination." },
        { status: 400 }
      );
    }

    if (
      (sourceType && !SOURCE_TYPES.includes(sourceType)) ||
      (classification && !CLASSIFICATIONS.includes(classification)) ||
      (dateFrom && !validDate(dateFrom)) ||
      (dateTo && !validDate(dateTo)) ||
      (dateFrom && dateTo && dateFrom > dateTo) ||
      search.length > 100
    ) {
      return Response.json(
        { error: "Invalid invoice filters." },
        { status: 400 }
      );
    }

    let query = supabaseAdmin
      .from(registerTable)
      .select(
        `
          id,
          invoice_number,
          sequence_number,
          source_type,
          source_id,
          original_invoice_number,
          original_tax_invoice_number,
          quotation_id,
          job_id,
          customer_id,
          customer_name,
          customer_vat_number,
          invoice_date,
          issued_at,
          currency,
          taxable_amount,
          vat_rate,
          vat_amount,
          total_amount,
          record_classification
        `,
        { count: "exact" }
      );

    if (sourceType) {
      query = query.eq("source_type", sourceType);
    }

    if (classification) {
      query = query.eq(
        "record_classification",
        classification
      );
    }

    if (dateFrom) {
      query = query.gte("invoice_date", dateFrom);
    }

    if (dateTo) {
      query = query.lte("invoice_date", dateTo);
    }

    let safeSearch = "";

    if (search) {
      safeSearch = search
        .replace(/[(),.*%_\\"]/g, " ")
        .trim();

      if (!safeSearch) {
        return Response.json(
          { error: "Invalid search value." },
          { status: 400 }
        );
      }

      query = query.or(
        [
          `invoice_number.ilike.%${safeSearch}%`,
          `original_invoice_number.ilike.%${safeSearch}%`,
          `original_tax_invoice_number.ilike.%${safeSearch}%`,
          `customer_name.ilike.%${safeSearch}%`,
          `customer_vat_number.ilike.%${safeSearch}%`,
          `job_id.ilike.%${safeSearch}%`,
        ].join(",")
      );
    }

    const start = (page - 1) * pageSize;

    const { data, error, count } = await query
      .order("invoice_date", { ascending: false })
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(start, start + pageSize - 1);

    if (error) {
      console.error("Invoice register:", error.message);

      return Response.json(
        { error: "Unable to retrieve invoice register." },
        { status: 500 }
      );
    }

    // CW_INVOICE_REGISTER_SUMMARY_V1

    const {
      data: financialSummary,
      error: summaryError,
    } = await supabaseAdmin.rpc(
      "cw_invoice_register_summary",
      {
        p_source_type: sourceType || null,
        p_classification: classification || null,
        p_date_from: dateFrom || null,
        p_date_to: dateTo || null,
        p_search: safeSearch || null,
      }
    );

    if (summaryError || !financialSummary?.totals) {
      console.error(
        "Invoice register financial summary:",
        summaryError?.message || "Missing summary data"
      );

      return Response.json(
        { error: "Unable to calculate financial summary." },
        { status: 500 }
      );
    }

    return Response.json(
      {
        success: true,
        summary: financialSummary,
        invoices: data || [],
        totalRecords: count || 0,
        page,
        pageSize,
        totalPages: Math.ceil((count || 0) / pageSize),
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );

  } catch (error) {
    console.error("Invoice register:", error);

    return Response.json(
      { error: "Unable to retrieve invoice register." },
      { status: 500 }
    );
  }
}