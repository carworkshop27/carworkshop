import "server-only";
import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireWorkshopAdmin } from "@/lib/workshopAuth";

// CW_PURCHASE_CREDIT_POSTING_API_V1

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function response(data, status = 200) {
    return NextResponse.json(data, {
        status,
        headers: {
            "Cache-Control": "no-store",
        },
    });
}

function validId(value) {
    return typeof value === "string" &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export async function POST(request) {
    try {
        const auth = await requireWorkshopAdmin();

        if (!auth.authorized || !auth.user?.id) {
            return response({
                error: "Administrator access required",
            }, 403);
        }

        if (
            request.headers.get("origin") !==
            new URL(request.url).origin
        ) {
            return response({
                error: "Invalid request origin",
            }, 403);
        }

        let body;

        try {
            body = await request.json();
        } catch {
            return response({
                error: "Invalid JSON request",
            }, 400);
        }

        const {
            creditNoteId,
            expectedUpdatedAt,
            confirmed,
        } = body || {};

        if (
            !validId(creditNoteId) ||
            typeof expectedUpdatedAt !== "string" ||
            !Number.isFinite(Date.parse(expectedUpdatedAt)) ||
            confirmed !== true
        ) {
            return response({
                error: "Credit note ID, revision and posting confirmation are required",
            }, 400);
        }

        const { data: note, error: noteError } =
            await supabaseAdmin
                .from("cw_credit_notes")
                .select("*")
                .eq("id", creditNoteId)
                .maybeSingle();

        if (noteError) throw noteError;

        if (!note) {
            return response({
                error: "Credit note not found",
            }, 404);
        }

        if (note.credit_note_type !== "PURCHASE") {
            return response({
                error: "Sales credit note posting is not yet enabled",
            }, 403);
        }

        if (note.status !== "DRAFT") {
            return response({
                error: "Credit note is no longer a draft. Refresh its current status.",
            }, 409);
        }

        if (note.updated_at !== expectedUpdatedAt) {
            return response({
                error: "Credit note changed. Refresh and review again.",
            }, 409);
        }

        if (
            !note.document_verified_at ||
            !note.document_verified_by ||
            !note.external_document_number ||
            !note.document_file_path ||
            !note.document_sha256 ||
            note.external_document_date !== note.credit_note_date ||
            Number(note.total_amount) <= 0
        ) {
            return response({
                error: "Reviewed supplier document and valid financial totals are required",
            }, 400);
        }

        const path = note.document_file_path;

        if (
            !path.startsWith(
                `credit-notes/${creditNoteId}/`
            ) ||
            path.includes("..") ||
            path.split("/").length !== 3 ||
            !/^[0-9a-f-]{36}\.(pdf|xml|jpg|png)$/i.test(
                path.split("/").pop()
            )
        ) {
            return response({
                error: "Invalid registered document path",
            }, 400);
        }

        // Recheck the actual stored document.

        const {
            data: document,
            error: documentError,
        } = await supabaseAdmin.storage
            .from("credit-note-documents")
            .download(path);

        if (documentError || !document) {
            return response({
                error: "Registered supplier document is unavailable",
            }, 409);
        }

        if (
            document.size <= 0 ||
            document.size > 10 * 1024 * 1024
        ) {
            return response({
                error: "Invalid registered document size",
            }, 409);
        }

        const buffer = Buffer.from(
            await document.arrayBuffer()
        );

        const actualHash = createHash("sha256")
            .update(buffer)
            .digest("hex");

        if (actualHash !== note.document_sha256) {
            return response({
                error: "Document integrity verification failed. Posting blocked.",
            }, 409);
        }

        // PostgreSQL performs the final locked financial validation.

        const { data, error } =
            await supabaseAdmin.rpc(
                "cw_post_purchase_credit_note",
                {
                    p_credit_note_id: creditNoteId,
                    p_issued_by: auth.user.id,
                    p_expected_updated_at: expectedUpdatedAt,
                }
            );

        if (error) throw error;

        return response({
            success: true,
            id: data,
            status: "ISSUED",
            documentIntegrityVerified: true,
            financialPostingCompleted: true,
            message: "Purchase credit note posted successfully. Supplier balances updated.",
        }, 201);

    } catch (error) {
        console.error(
            "Purchase credit note posting:",
            error
        );

        const businessError =
            error?.code === "P0001" ||
            error?.code === "23505";

        return response({
            error: error?.code === "23505"
                ? "Duplicate supplier credit document"
                : businessError
                    ? error.message
                    : "Posting result could not be confirmed. Refresh the credit note before retrying.",
        }, businessError ? 409 : 500);
    }
}