import "server-only";

import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireWorkshopAdmin } from "@/lib/workshopAuth";

// CW_NATIVE_SALES_CREDIT_NOTE_API_V1

export const dynamic = "force-dynamic";

function response(data, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

export async function GET() {
  try {
    const auth = await requireWorkshopAdmin();

    if (!auth.authorized) {
      return response({ error: "Access denied." }, 403);
    }

    const { data, error } = await supabaseAdmin
      .from("cw_zatca_configuration")
      .select(`
        compliance_mode,
        compliance_confirmed,
        phase2_environment,
        phase2_integration_ready,
        sales_credit_note_issuance_enabled
      `)
      .eq("configuration_id", 1)
      .single();

    if (error || !data) {
      return response({
        error: "Unable to retrieve compliance configuration.",
      }, 500);
    }

    return response({
      configuration: data,
      issuanceAvailable: false,
      reason:
        "Official sales credit note issuance is not activated.",
    });

  } catch (error) {
    console.error("Credit note issuance status:", error);

    return response({
      error: "Unable to retrieve issuance status.",
    }, 500);
  }
}

export async function POST(request) {
  try {
    const auth = await requireWorkshopAdmin();

    if (!auth.authorized) {
      return response({ error: "Access denied." }, 403);
    }

    const origin = request.headers.get("origin");

    if (!origin || origin !== new URL(request.url).origin) {
      return response({
        error: "Invalid request origin.",
      }, 403);
    }

    const body = await request.json().catch(() => null);

    if (!body || typeof body !== "object") {
      return response({
        error: "Invalid request body.",
      }, 400);
    }

    const {
      creditNoteId,
      expectedUpdatedAt,
      confirmed,
    } = body;

    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (
      typeof creditNoteId !== "string" ||
      !uuidPattern.test(creditNoteId)
    ) {
      return response({
        error: "Invalid credit note ID.",
      }, 400);
    }

    if (
      typeof expectedUpdatedAt !== "string" ||
      !Number.isFinite(Date.parse(expectedUpdatedAt))
    ) {
      return response({
        error: "Invalid credit note version.",
      }, 400);
    }

    if (confirmed !== true) {
      return response({
        error: "Explicit issuance confirmation is required.",
      }, 400);
    }

    const { data: note, error } = await supabaseAdmin
      .from("cw_credit_notes")
      .select("id,credit_note_type,status,updated_at")
      .eq("id", creditNoteId)
      .maybeSingle();

    if (error) {
      return response({
        error: "Unable to retrieve credit note.",
      }, 500);
    }

    if (!note) {
      return response({
        error: "Credit note not found.",
      }, 404);
    }

    if (
      note.credit_note_type !== "SALES" ||
      note.status !== "DRAFT"
    ) {
      return response({
        error: "Only draft sales credit notes are eligible.",
      }, 409);
    }

    if (note.updated_at !== expectedUpdatedAt) {
      return response({
        error: "Credit note has changed. Refresh and try again.",
      }, 409);
    }

    // Mandatory application-level issuance protection.
    // Do not remove until compliance and database
    // issuance integration are fully approved.

    return response({
      error:
        "Official sales credit note issuance is currently disabled.",
      code: "ZATCA_ISSUANCE_LOCKED",
      issuanceAvailable: false,
    }, 423);

  } catch (error) {
    console.error("Credit note issuance:", error);

    return response({
      error: "Unable to process issuance request.",
    }, 500);
  }
}