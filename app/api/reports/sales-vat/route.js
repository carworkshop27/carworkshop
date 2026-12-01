import "server-only";

import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { requireWorkshopSuperUser } from "../../../../lib/workshopAuth";


export const dynamic = "force-dynamic";

// CW_SALES_VAT_REPORT_API_V1

const SOURCE_TYPES = [
  "JOB_CARD",
  "QUOTATION",
  "PROFESSIONAL",
  "WORKSHOP",
  "PARTNER_WORKSHOP",
];

const GROUP_TYPES = [
  "MONTH",
  "QUARTER",
  "YEAR",
];

function validDate(value) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(value + "T00:00:00Z");

  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

function json(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store, private",
    },
  });
}

export async function GET(request) {
  try {
    // 1. Authentication and authorization.

    // CW_SALES_VAT_SINGLE_AUTH_V2
    const auth = await requireWorkshopSuperUser();

    if (!auth.authorized) {
      return json(
        { error: auth.error },
        auth.status
      );
    }

    if (auth.user?.role !== "Super User") {
      return json(
        { error: "Super User access required." },
        403
      );
    }

    // 2. Read reporting parameters.

    const params = new URL(request.url).searchParams;

    const dateFrom = params.get("dateFrom") || "";
    const dateTo = params.get("dateTo") || "";

    const groupBy = (
      params.get("groupBy") || "MONTH"
    ).toUpperCase();

    const sourceType = (
      params.get("sourceType") || ""
    ).toUpperCase();

    // 3. Validate date range.

    if (
      !validDate(dateFrom) ||
      !validDate(dateTo) ||
      dateFrom > dateTo
    ) {
      return json(
        { error: "Invalid reporting date range." },
        400
      );
    }

    const rangeDays =
      (
        Date.parse(dateTo + "T00:00:00Z") -
        Date.parse(dateFrom + "T00:00:00Z")
      ) / 86400000;

    if (rangeDays > 3660) {
      return json(
        { error: "Reporting range cannot exceed ten years." },
        400
      );
    }

    // 4. Validate report grouping.

    if (!GROUP_TYPES.includes(groupBy)) {
      return json(
        { error: "Invalid report grouping." },
        400
      );
    }

    if (
      sourceType &&
      !SOURCE_TYPES.includes(sourceType)
    ) {
      return json(
        { error: "Invalid invoice source type." },
        400
      );
    }

    // 5. Execute the centralized reporting function.

    const { data, error } = await supabaseAdmin.rpc(
      "cw_sales_vat_report",
      {
        p_date_from: dateFrom,
        p_date_to: dateTo,
        p_group_by: groupBy,
        p_source_type: sourceType || null,
      }
    );

    if (error) {
      console.error(
        "Sales VAT reporting error:",
        error
      );

      return json(
        { error: "Unable to generate sales and VAT report." },
        500
      );
    }

    // 6. Validate reporting response.

    if (
      !data?.totals ||
      !Array.isArray(data.by_period) ||
      !Array.isArray(data.by_source)
    ) {
      return json(
        { error: "Invalid reporting response." },
        500
      );
    }

    const warnings = [];

    if (
      Number(data.totals.incomplete_financial_count) > 0
    ) {
      warnings.push(
        "Some issued invoices have incomplete financial information. Totals require review."
      );
    }

    // 7. Return read-only financial report.

    return json({
      success: true,
      report: data,
      warnings,
      generatedAt: new Date().toISOString(),
    });

  } catch (error) {
    console.error(
      "Sales VAT report API error:",
      error
    );

    return json(
      { error: "Unable to load sales and VAT report." },
      500
    );
  }
}