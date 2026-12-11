import "server-only";
import { NextResponse } from "next/server";
import { createHash, randomUUID } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireWorkshopAdmin } from "@/lib/workshopAuth";

// CW_CREDIT_NOTE_DOCUMENT_API_V1

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BUCKET = "credit-note-documents";
const MAX_SIZE = 10 * 1024 * 1024;

const ALLOWED_TYPES = {
    "application/pdf": "pdf",
    "application/xml": "xml",
    "text/xml": "xml",
    "image/jpeg": "jpg",
    "image/png": "png",
};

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

function sha256(buffer) {
    return createHash("sha256")
        .update(buffer)
        .digest("hex");
}

function validSignature(buffer, type) {
    if (type === "application/pdf") {
        return buffer.subarray(0, 5)
            .toString("ascii") === "%PDF-";
    }

    if (type === "image/jpeg") {
        return buffer.length >= 3 &&
            buffer[0] === 0xff &&
            buffer[1] === 0xd8 &&
            buffer[2] === 0xff;
    }

    if (type === "image/png") {
        return buffer.subarray(0, 8)
            .equals(
                Buffer.from([
                    137, 80, 78, 71,
                    13, 10, 26, 10,
                ])
            );
    }

    if (
        type === "application/xml" ||
        type === "text/xml"
    ) {
        const text = buffer
            .toString("utf8")
            .replace(/^\uFEFF/, "")
            .trim();

        return text.startsWith("<") &&
            text.endsWith(">") &&
            !/<!DOCTYPE|<!ENTITY/i.test(text) &&
            !text.includes("\u0000");
    }

    return false;
}

async function getNote(id) {
    const { data, error } = await supabaseAdmin
        .from("cw_credit_notes")
        .select("*")
        .eq("id", id)
        .maybeSingle();

    if (error) throw error;

    return data;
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

        const contentLength = Number(
            request.headers.get("content-length") || 0
        );

        if (contentLength > MAX_SIZE + 65536) {
            return response({
                error: "Document exceeds upload limit",
            }, 413);
        }

        const form = await request.formData();

        const id = form.get("creditNoteId");
        const file = form.get("file");

        if (!validId(id)) {
            return response({
                error: "Invalid credit note ID",
            }, 400);
        }

        if (
            !file ||
            typeof file.arrayBuffer !== "function"
        ) {
            return response({
                error: "Document file is required",
            }, 400);
        }

        if (
            file.size <= 0 ||
            file.size > MAX_SIZE
        ) {
            return response({
                error: "Document must not exceed 10 MB",
            }, 400);
        }

        const extension = ALLOWED_TYPES[file.type];

        if (!extension) {
            return response({
                error: "Unsupported document format",
            }, 400);
        }

        const note = await getNote(id);

        if (!note) {
            return response({
                error: "Credit note not found",
            }, 404);
        }

        if (note.status !== "DRAFT") {
            return response({
                error: "Only draft documents can be uploaded",
            }, 409);
        }

        const buffer = Buffer.from(
            await file.arrayBuffer()
        );

        if (!validSignature(buffer, file.type)) {
            return response({
                error: "Document content does not match its file type",
            }, 400);
        }

        const hash = sha256(buffer);

        const path =
            `credit-notes/${id}/${randomUUID()}.${extension}`;

        const { error: uploadError } =
            await supabaseAdmin.storage
                .from(BUCKET)
                .upload(path, buffer, {
                    contentType: file.type,
                    upsert: false,
                    cacheControl: "0",
                });

        if (uploadError) throw uploadError;

        // Read the stored document back and verify its hash.

        const {
            data: storedFile,
            error: downloadError,
        } = await supabaseAdmin.storage
            .from(BUCKET)
            .download(path);

        if (downloadError || !storedFile) {
            await supabaseAdmin.storage
                .from(BUCKET)
                .remove([path]);

            throw new Error(
                "Unable to verify stored document"
            );
        }

        const storedBuffer = Buffer.from(
            await storedFile.arrayBuffer()
        );

        if (sha256(storedBuffer) !== hash) {
            await supabaseAdmin.storage
                .from(BUCKET)
                .remove([path]);

            throw new Error(
                "Stored document integrity check failed"
            );
        }

        return response({
            success: true,
            creditNoteId: id,
            documentFilePath: path,
            documentSha256: hash,
            documentName: file.name,
            documentSize: file.size,
            documentType: file.type,
            verificationStatus: "INTEGRITY_VERIFIED",
            officialDocumentVerified: false,
        }, 201);

    } catch (error) {
        console.error(
            "Credit note document upload:",
            error
        );

        return response({
            error: "Unable to upload credit note document",
        }, 500);
    }
}

export async function GET(request) {
    try {
        const auth = await requireWorkshopAdmin();

        if (!auth.authorized) {
            return response({
                error: "Administrator access required",
            }, 403);
        }

        const params =
            new URL(request.url).searchParams;

        const id = params.get("id");

        if (!validId(id)) {
            return response({
                error: "Invalid credit note ID",
            }, 400);
        }

        const note = await getNote(id);

        if (!note) {
            return response({
                error: "Credit note not found",
            }, 404);
        }

        const path = note.document_file_path;

        if (
            !path ||
            !path.startsWith(`credit-notes/${id}/`) ||
            !note.document_sha256
        ) {
            return response({
                error: "No registered document available",
            }, 404);
        }

        const { data, error } =
            await supabaseAdmin.storage
                .from(BUCKET)
                .download(path);

        if (error || !data) {
            return response({
                error: "Document unavailable",
            }, 404);
        }

        const buffer = Buffer.from(
            await data.arrayBuffer()
        );

        if (sha256(buffer) !== note.document_sha256) {
            return response({
                error: "Document integrity check failed",
            }, 409);
        }

        const extension = path.split(".").pop();

        const safeExtension =
            ["pdf", "xml", "jpg", "png"]
                .includes(extension)
                ? extension
                : "bin";

        return new NextResponse(buffer, {
            status: 200,
            headers: {
                "Content-Type":
                    "application/octet-stream",

                "Content-Disposition":
                    `attachment; filename="credit-note-${id}.${safeExtension}"`,

                "Cache-Control":
                    "private, no-store",

                "X-Content-Type-Options":
                    "nosniff",
            },
        });

    } catch (error) {
        console.error(
            "Credit note document download:",
            error
        );

        return response({
            error: "Unable to retrieve document",
        }, 500);
    }
}

// CW_DOCUMENT_VERIFICATION_V1

export async function PATCH(request) {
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
            documentNumber,
            documentDate,
            documentFilePath,
            documentSha256,
            verificationNotes,
            confirmed,
            expectedUpdatedAt,
        } = body || {};

        if (!validId(creditNoteId)) {
            return response({
                error: "Invalid credit note ID",
            }, 400);
        }

        if (
            confirmed !== true ||
            typeof documentNumber !== "string" ||
            documentNumber.trim().length < 1 ||
            documentNumber.trim().length > 200 ||
            typeof verificationNotes !== "string" ||
            verificationNotes.trim().length < 5 ||
            verificationNotes.trim().length > 2000
        ) {
            return response({
                error: "Document details and administrator confirmation are required",
            }, 400);
        }

        if (
            typeof documentDate !== "string" ||
            !/^\d{4}-\d{2}-\d{2}$/.test(documentDate)
        ) {
            return response({
                error: "Invalid document date",
            }, 400);
        }

        if (
            typeof documentFilePath !== "string" ||
            !documentFilePath.startsWith(
                `credit-notes/${creditNoteId}/`
            ) ||
            documentFilePath.includes("..") ||
            !/^[0-9a-f-]{36}\.(pdf|xml|jpg|png)$/i.test(
                documentFilePath.split("/").pop()
            ) ||
            documentFilePath.split("/").length !== 3 ||
            typeof documentSha256 !== "string" ||
            !/^[0-9a-f]{64}$/.test(documentSha256)
        ) {
            return response({
                error: "Invalid uploaded document information",
            }, 400);
        }

        const note = await getNote(creditNoteId);

        if (!note) {
            return response({
                error: "Credit note not found",
            }, 404);
        }

        if (note.status !== "DRAFT") {
            return response({
                error: "Only draft credit notes can be verified",
            }, 409);
        }

        if (
            !expectedUpdatedAt ||
            note.updated_at !== expectedUpdatedAt
        ) {
            return response({
                error: "Credit note changed. Refresh and review again.",
            }, 409);
        }

        if (documentDate !== note.credit_note_date) {
            return response({
                error: "Document date must match credit note date",
            }, 400);
        }

        const { data: storedFile, error: storageError } =
            await supabaseAdmin.storage
                .from(BUCKET)
                .download(documentFilePath);

        if (storageError || !storedFile) {
            return response({
                error: "Uploaded document not found",
            }, 404);
        }

        if (
            storedFile.size <= 0 ||
            storedFile.size > MAX_SIZE
        ) {
            return response({
                error: "Invalid stored document size",
            }, 400);
        }

        const buffer = Buffer.from(
            await storedFile.arrayBuffer()
        );

        if (sha256(buffer) !== documentSha256) {
            return response({
                error: "Document integrity verification failed",
            }, 409);
        }

        const { data, error } =
            await supabaseAdmin.rpc(
                "cw_verify_credit_note_document_locked",
                {
                    p_credit_note_id: creditNoteId,
                    p_document_number: documentNumber.trim(),
                    p_document_date: documentDate,
                    p_document_file_path: documentFilePath,
                    p_document_sha256: documentSha256,
                    p_verification_notes:
                        verificationNotes.trim(),
                    p_verified_by: auth.user.id,
                    p_expected_updated_at: expectedUpdatedAt,
                }
            );

        if (error) throw error;

        return response({
            success: true,
            id: data,
            documentIntegrityVerified: true,
            administratorReviewed: true,
            zatcaComplianceVerified: false,
            financialPostingEnabled: false,
            message: "Document review recorded. Credit note remains a draft.",
        });

    } catch (error) {
        console.error(
            "Credit note document verification:",
            error
        );

        return response({
            error: error?.code === "P0001"
                ? error.message
                : "Unable to verify credit note document",
        }, error?.code === "P0001" ? 400 : 500);
    }
}