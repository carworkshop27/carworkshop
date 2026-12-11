import "server-only";

import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireWorkshopAdmin } from "@/lib/workshopAuth";

// CW_CREDIT_NOTE_PREVIEW_API_V1

export const dynamic = "force-dynamic";

function response(data, status = 200) {
    return NextResponse.json(data, {
        status,
        headers: {
            "Cache-Control": "no-store",
        },
    });
}

export async function GET(request) {
    try {
        const auth = await requireWorkshopAdmin();

        if (!auth.authorized || !auth.user?.id) {
            return response({
                error: "Administrator access required.",
            }, 403);
        }

        const id = new URL(request.url)
            .searchParams.get("id");

        if (
            !id ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
        ) {
            return response({
                error: "Invalid credit note ID.",
            }, 400);
        }

        const { data: note, error: noteError } =
            await supabaseAdmin
                .from("cw_credit_notes")
                .select("id,credit_note_type,status,updated_at")
                .eq("id", id)
                .maybeSingle();

        if (noteError) throw noteError;

        if (!note) {
            return response({
                error: "Credit note not found.",
            }, 404);
        }

        if (note.credit_note_type !== "SALES") {
            return response({
                error: "Native preview supports sales credit notes only.",
            }, 400);
        }

        if (note.status === "CANCELLED") {
            return response({
                error: "Cancelled credit notes cannot be printed.",
            }, 409);
        }

        // Issued documents must use their immutable snapshot.

        if (note.status === "ISSUED") {
            const { data, error } = await supabaseAdmin
                .from("cw_sales_credit_note_register")
                .select(`
                    official_credit_note_number,
                    document_type,
                    document_snapshot,
                    zatca_qr_payload,
                    issued_at
                `)
                .eq("credit_note_id", id)
                .maybeSingle();

            if (error) throw error;

            if (!data) {
                return response({
                    error: "Official document snapshot not found.",
                }, 409);
            }

            return response({
                status: "ISSUED",
                snapshot: data.document_snapshot,
                officialNumber:
                    data.official_credit_note_number,
                documentType: data.document_type,
                issuedAt: data.issued_at,
                qrPayload: data.zatca_qr_payload,
            });
        }

        if (note.status !== "DRAFT") {
            return response({
                error: "Unsupported credit note status.",
            }, 409);
        }

        // Draft preview: no official numbering or QR.

        const { data: snapshot, error } =
            await supabaseAdmin.rpc(
                "cw_build_sales_credit_note_snapshot",
                {
                    p_credit_note_id: id,
                    p_prepared_by: auth.user.id,
                }
            );

        if (error) throw error;

        if (!snapshot ||
            snapshot.document_status !== "DRAFT"
        ) {
            return response({
                error: "Invalid draft document snapshot.",
            }, 409);
        }

        return response({
            status: "DRAFT",
            snapshot,
            officialNumber: null,
            documentType: null,
            issuedAt: null,
            qrPayload: null,
        });

    } catch (error) {
        console.error("Credit note preview:", error);

        return response({
            error: error?.code === "P0001"
                ? error.message
                : "Unable to prepare credit note preview.",
        }, error?.code === "P0001" ? 400 : 500);
    }
}