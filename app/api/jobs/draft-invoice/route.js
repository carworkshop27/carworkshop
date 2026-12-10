import "server-only";
import { supabaseAdmin } from "../../../../lib/supabaseAdmin";
import { enforceManagerApiAccess } from "../../../../lib/managerApiGuard";
import { requireWorkshopManagerAccess } from "../../../../lib/workshopAuth";

export const dynamic = "force-dynamic";

// CW_WORKSHOP_DRAFT_INVOICE_API_V1

function reply(data, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store" }
  });
}

export async function GET(request) {
  try {
    const denied = await enforceManagerApiAccess(
      "/api/jobs/draft-invoice", "GET"
    );

    if (denied) return denied;

    const auth = await requireWorkshopManagerAccess();

    if (!auth.authorized) {
      return reply(
        { error: auth.error },
        auth.status || 403
      );
    }

    const jobId = String(
      new URL(request.url).searchParams.get("jobId") || ""
    ).trim();

    if (jobId.length > 100) {
      return reply({ error: "Invalid Job Card ID." }, 400);
    }

    if (jobId) {
      const { data, error } = await supabaseAdmin
        .from("cw_workshop_invoice_drafts")
        .select("*")
        .eq("job_id", jobId)
        .maybeSingle();

      if (error) throw error;

      return reply({
        success: true,
        draft: data || null
      });
    }

    const drafts = [];
    const pageSize = 500;

    for (let offset = 0; ; offset += pageSize) {
      const { data, error } = await supabaseAdmin
        .from("cw_workshop_invoice_drafts")
        .select("*")
        .order("created_at", { ascending: false })
        .order("job_id", { ascending: false })
        .range(offset, offset + pageSize - 1);

      if (error) throw error;

      drafts.push(...(data || []));

      if (!data || data.length < pageSize) break;
    }

    return reply({ success: true, drafts });

  } catch (error) {
    console.error("Workshop draft invoice:", error);

    return reply({
      error: "Unable to load workshop draft invoice."
    }, 500);
  }
}
