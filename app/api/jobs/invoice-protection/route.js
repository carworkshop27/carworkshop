import { enforceManagerApiAccess } from "../../../../lib/managerApiGuard";
import "server-only";

import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { requireWorkshopManagerAccess } from "../../../../lib/workshopAuth";

export const dynamic = "force-dynamic";

// WORKSHOP_JOB_INVOICE_PROTECTION_API_V1

export async function POST(request) {
  const managerAccessDenied = await enforceManagerApiAccess(
    "/api/jobs/invoice-protection",
    "POST"
  );

  if (managerAccessDenied) return managerAccessDenied;

  try {
    const auth = await requireWorkshopManagerAccess();

    if (!auth.authorized) {
      return Response.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    if (
      request.headers.get("origin") !==
      new URL(request.url).origin
    ) {
      return Response.json(
        { error: "Invalid request origin" },
        { status: 403 }
      );
    }

    const body = await request.json().catch(() => null);
    const jobId = body?.jobId;

    if (
      typeof jobId !== "string" ||
      !jobId.trim() ||
      jobId.length > 100
    ) {
      return Response.json(
        { error: "Invalid Job Card number" },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseAdmin.rpc(
      "cw_issue_job_invoice",
      { p_job_id: jobId }
    );

    if (error) {
      console.error("Invoice protection failed:", error.message);

      return Response.json(
        { error: "Unable to issue Job Card invoice." },
        { status: error.code === "P0001" ? 409 : 500 }
      );
    }

    // CW_CENTRAL_JOB_INVOICE_API_V1
    if (
      !data ||
      !data.invoice_number ||
      !data.issued_at ||
      !data.zatca_qr_payload ||
      data.source_type !== "JOB_CARD" ||
      data.source_id !== jobId ||
      data.record_classification !== "CENTRAL_ISSUED"
    ) {
      return Response.json(
        { error: "Invalid official invoice response." },
        { status: 500 }
      );
    }

    return Response.json(
      {
        success: true,
        jobId,
        invoiceGeneratedAt: data.issued_at,
        invoiceNumber: data.invoice_number,
        invoice: data,
      },
      {
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch (error) {
    console.error("Invoice protection API:", error);

    return Response.json(
      { error: "Invoice protection failed." },
      { status: 500 }
    );
  }
}


// CW_OFFICIAL_JOB_INVOICE_RETRIEVAL_V1

export async function GET(request) {
  const managerAccessDenied = await enforceManagerApiAccess(
    "/api/jobs/invoice-protection",
    "GET"
  );

  if (managerAccessDenied) return managerAccessDenied;

  try {
    const auth = await requireWorkshopManagerAccess();

    if (!auth.authorized) {
      return Response.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const jobId = String(
      new URL(request.url).searchParams.get("jobId") || ""
    ).trim();

    if (!jobId || jobId.length > 100) {
      return Response.json(
        { error: "Invalid Job Card number." },
        { status: 400 }
      );
    }

    const { data, error } = await supabaseAdmin
      .from("cw_invoice_register")
      .select("*")
      .eq("source_type", "JOB_CARD")
      .eq("source_id", jobId)
      .eq("record_classification", "CENTRAL_ISSUED")
      .maybeSingle();

    if (error) {
      console.error(
        "Official invoice retrieval:",
        error.message
      );

      return Response.json(
        { error: "Unable to retrieve official invoice." },
        { status: 500 }
      );
    }

    return Response.json(
      {
        success: true,
        issued: Boolean(data),
        invoice: data || null,
      },
      {
        headers: { "Cache-Control": "no-store" },
      }
    );

  } catch (error) {
    console.error("Official invoice retrieval:", error);

    return Response.json(
      { error: "Unable to retrieve official invoice." },
      { status: 500 }
    );
  }
}
