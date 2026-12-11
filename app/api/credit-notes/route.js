import "server-only";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireWorkshopAdmin } from "@/lib/workshopAuth";

// CW_CREDIT_NOTE_API_V1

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

function validDate(value) {
    if (
        typeof value !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value)
    ) return false;

    const date = new Date(value + "T00:00:00Z");

    return !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value;
}

function cleanText(value, max = 2000) {
    return typeof value === "string"
        ? value.trim().slice(0, max)
        : "";
}

async function rpc(name, args) {
    const { data, error } = await supabaseAdmin.rpc(
        name,
        args
    );

    if (error) throw error;

    return data;
}

async function readAll(queryFactory) {
    const rows = [];
    const size = 500;

    for (let offset = 0; ; offset += size) {
        const { data, error } = await queryFactory()
            .range(offset, offset + size - 1);

        if (error) throw error;

        rows.push(...(data || []));

        if (!data || data.length < size) break;
    }

    return rows;
}

export async function GET(request) {
    try {
        const auth = await requireWorkshopAdmin();

        if (!auth.authorized) {
            return response({
                error: "Administrator access required",
            }, 403);
        }

        const params = new URL(request.url).searchParams;

        const action = params.get("action") || "list";
        const type = params.get("type");
        const id = params.get("id");

        if (type && !["SALES", "PURCHASE"].includes(type)) {
            return response({
                error: "Invalid credit note type",
            }, 400);
        }

        // List existing credit notes.

        if (action === "list") {
            const notes = await readAll(() => {
                let query = supabaseAdmin
                    .from("cw_credit_notes")
                    .select("*")
                    .order("created_at", {
                        ascending: false,
                    })
                    .order("id");

                if (type) {
                    query = query.eq(
                        "credit_note_type",
                        type
                    );
                }

                return query;
            });

            return response(notes);
        }

        // Retrieve one credit note and its items.

        if (action === "detail") {
            if (!validId(id)) {
                return response({
                    error: "Invalid credit note ID",
                }, 400);
            }

            const { data: note, error } =
                await supabaseAdmin
                    .from("cw_credit_notes")
                    .select("*")
                    .eq("id", id)
                    .maybeSingle();

            if (error) throw error;

            if (!note) {
                return response({
                    error: "Credit note not found",
                }, 404);
            }

            const items = await readAll(() =>
                supabaseAdmin
                    .from("cw_credit_note_items")
                    .select("*")
                    .eq("credit_note_id", id)
                    .order("original_line_reference")
            );

            return response({
                note,
                items,
            });
        }

        // Retrieve original invoices.

        if (action === "sources") {
            if (!type) {
                return response({
                    error: "Credit note type is required",
                }, 400);
            }

            const table = type === "SALES"
                ? "cw_sales_invoice_adjusted_balances"
                : "cw_purchase_invoice_adjusted_balances";

            const key = type === "SALES"
                ? "invoice_register_id"
                : "purchase_id";

            const sources = await readAll(() =>
                supabaseAdmin
                    .from(table)
                    .select("*")
                    .order(key)
            );

            return response(sources);
        }

        // Retrieve verified original invoice items.

        if (action === "source-items") {
            if (!validId(id) || !type) {
                return response({
                    error: "Invoice ID and type are required",
                }, 400);
            }

            const table = type === "SALES"
                ? "cw_credit_note_all_verified_sales_items"
                : "cw_credit_note_verified_purchase_items";

            const key = type === "SALES"
                ? "invoice_register_id"
                : "purchase_id";

            const items = await readAll(() =>
                supabaseAdmin
                    .from(table)
                    .select("*")
                    .eq(key, id)
                    .order("original_line_reference")
            );

            return response(items);
        }

        return response({
            error: "Invalid action",
        }, 400);

    } catch (error) {
        console.error("Credit Note GET:", error);

        return response({
            error: "Unable to retrieve credit note information",
        }, 500);
    }
}

export async function POST(request) {
    try {
        const auth = await requireWorkshopAdmin();

        if (!auth.authorized || !auth.user?.id) {
            return response({
                error: "Administrator access required",
            }, 403);
        }

        const origin = request.headers.get("origin");

        if (
            origin !== new URL(request.url).origin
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

        if (!body || typeof body !== "object") {
            return response({
                error: "Invalid request",
            }, 400);
        }

        const action = body.action;
        const actor = auth.user.id;

        // Create credit note draft.

        if (action === "create") {
            const type = body.type;
            const sourceId = body.sourceId;
            const date = body.date;
            const reason = cleanText(body.reason);
            const supplierReference =
                cleanText(body.supplierReference, 200);

            if (
                !["SALES", "PURCHASE"].includes(type) ||
                !validId(sourceId) ||
                !validDate(date) ||
                reason.length < 5 ||
                (
                    type === "PURCHASE" &&
                    !supplierReference
                )
            ) {
                return response({
                    error: "Invalid credit note details",
                }, 400);
            }

            const id = await rpc(
                "cw_create_credit_note_draft",
                {
                    p_credit_note_type: type,
                    p_original_invoice_id: sourceId,
                    p_credit_note_date: date,
                    p_reason: reason,
                    p_supplier_reference:
                        supplierReference || null,
                    p_created_by: actor,
                }
            );

            return response({
                success: true,
                id,
            }, 201);
        }

        const id = body.creditNoteId;

        if (!validId(id)) {
            return response({
                error: "Invalid credit note ID",
            }, 400);
        }

        // Add or replace a draft item.

        if (action === "save-item") {
            const reference = cleanText(
                body.originalLineReference,
                200
            );

            const quantity = String(
                body.quantity ?? ""
            );

            if (
                !reference ||
                !/^\d{1,10}(\.\d{1,4})?$/.test(quantity) ||
                Number(quantity) <= 0 ||
                Number(quantity) >= 10000000000
            ) {
                return response({
                    error: "Invalid item or quantity",
                }, 400);
            }

            const item = await rpc(
                "cw_save_credit_note_item",
                {
                    p_credit_note_id: id,
                    p_original_line_reference: reference,
                    p_quantity: quantity,
                    p_updated_by: actor,
                }
            );

            return response({
                success: true,
                item,
            });
        }

        // Remove draft item.

        if (action === "remove-item") {
            if (!validId(body.itemId)) {
                return response({
                    error: "Invalid item ID",
                }, 400);
            }

            await rpc(
                "cw_remove_credit_note_item",
                {
                    p_credit_note_id: id,
                    p_item_id: body.itemId,
                    p_updated_by: actor,
                }
            );

            return response({
                success: true,
                id,
            });
        }

        // Cancel draft.

        if (action === "cancel") {
            const reason = cleanText(body.reason);

            if (reason.length < 5) {
                return response({
                    error: "Cancellation reason is required",
                }, 400);
            }

            await rpc(
                "cw_cancel_credit_note_draft",
                {
                    p_credit_note_id: id,
                    p_reason: reason,
                    p_cancelled_by: actor,
                }
            );

            return response({
                success: true,
                id,
            });
        }

        // Perform final financial validation.

        if (action === "validate") {
            await rpc(
                "cw_validate_credit_note_final",
                {
                    p_credit_note_id: id,
                    p_validated_by: actor,
                }
            );

            return response({
                success: true,
                id,
                message: "Financial validation passed",
            });
        }

        // Official document verification and issuance
        // remain disabled until compliance integration.

        return response({
            error: "Unsupported or disabled action",
        }, 400);

    } catch (error) {
        console.error("Credit Note POST:", error);

        return response({
            error: error?.code === "P0001"
                ? error.message
                : "Unable to complete credit note operation",
        }, error?.code === "P0001" ? 400 : 500);
    }
}