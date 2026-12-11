// CW_ZATCA_CONFIGURATION_API_V1

import "server-only";

import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabaseAdmin";
import { requireWorkshopAdmin } from "@/lib/workshopAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function respond(data, status = 200) {
    return NextResponse.json(data, {
        status,
        headers: {
            "Cache-Control": "no-store"
        }
    });
}

function cleanText(value, maxLength) {
    if (value === null || value === undefined) {
        return null;
    }

    if (typeof value !== "string") {
        throw new Error("Invalid text value.");
    }

    const result = value.trim();

    if (result.length > maxLength) {
        throw new Error(
            `Text exceeds ${maxLength} characters.`
        );
    }

    return result || null;
}

export async function GET() {
    try {
        const auth = await requireWorkshopAdmin();

        if (!auth.authorized) {
            return respond(
                { error: "Administrator access required." },
                403
            );
        }

        const { data, error } = await supabaseAdmin
            .from("cw_zatca_configuration")
            .select("*")
            .eq("configuration_id", 1)
            .single();

        if (error) {
            console.error("ZATCA configuration GET:", error);

            return respond(
                { error: "Unable to load configuration." },
                500
            );
        }

        return respond(data);

    } catch (error) {
        console.error("ZATCA configuration GET:", error);

        return respond(
            { error: "Unable to load configuration." },
            500
        );
    }
}

export async function PATCH(request) {
    try {
        const auth = await requireWorkshopAdmin();

        if (!auth.authorized || !auth.user?.id) {
            return respond(
                { error: "Administrator access required." },
                403
            );
        }

        const origin = request.headers.get("origin");

        if (!origin || origin !== new URL(request.url).origin) {
            return respond(
                { error: "Invalid request origin." },
                403
            );
        }

        let body;

        try {
            body = await request.json();

            if (
                !body ||
                typeof body !== "object" ||
                Array.isArray(body)
            ) {
                throw new Error("Invalid request.");
            }

        } catch {
            return respond(
                { error: "Invalid request body." },
                400
            );
        }

        const allowedFields = new Set([
            "sellerNameAr",
            "sellerNameEn",
            "commercialRegistrationNumber",
            "buildingNumber",
            "streetName",
            "districtName",
            "cityName",
            "postalCode",
            "additionalNumber",
            "configurationNotes",
            "expectedUpdatedAt"
        ]);

        if (
            Object.keys(body).some(
                key => !allowedFields.has(key)
            )
        ) {
            return respond(
                { error: "Protected or unsupported field." },
                400
            );
        }

        if (
            [...allowedFields].some(
                key => !Object.prototype.hasOwnProperty.call(
                    body, key
                )
            )
        ) {
            return respond(
                { error: "Complete configuration is required." },
                400
            );
        }

        let parameters;

        try {
            const sellerNameAr = cleanText(
                body.sellerNameAr, 200
            );

            if (!sellerNameAr || sellerNameAr.length < 2) {
                throw new Error(
                    "Arabic seller name is required."
                );
            }

            if (
                typeof body.expectedUpdatedAt !== "string" ||
                !Number.isFinite(
                    Date.parse(body.expectedUpdatedAt)
                )
            ) {
                throw new Error(
                    "Configuration version is required."
                );
            }

            parameters = {
                p_seller_name_ar: sellerNameAr,

                p_seller_name_en: cleanText(
                    body.sellerNameEn, 200
                ),

                p_commercial_registration_number: cleanText(
                    body.commercialRegistrationNumber, 50
                ),

                p_building_number: cleanText(
                    body.buildingNumber, 4
                ),

                p_street_name: cleanText(
                    body.streetName, 200
                ),

                p_district_name: cleanText(
                    body.districtName, 200
                ),

                p_city_name: cleanText(
                    body.cityName, 200
                ),

                p_postal_code: cleanText(
                    body.postalCode, 5
                ),

                p_additional_number: cleanText(
                    body.additionalNumber, 4
                ),

                p_configuration_notes: cleanText(
                    body.configurationNotes, 2000
                ),

                p_updated_by: auth.user.id,

                p_expected_updated_at: body.expectedUpdatedAt
            };

        } catch (error) {
            return respond(
                { error: error.message },
                400
            );
        }

        const { data, error } = await supabaseAdmin.rpc(
            "cw_update_zatca_seller_configuration",
            parameters
        );

        if (error) {
            console.error("ZATCA configuration PATCH:", error);

            if (error.code === "P0001") {
                return respond(
                    { error: error.message },
                    409
                );
            }

            return respond(
                { error: "Unable to update configuration." },
                500
            );
        }

        return respond({
            success: true,
            configuration: data,
            message: "Seller configuration updated successfully."
        });

    } catch (error) {
        console.error("ZATCA configuration PATCH:", error);

        return respond(
            { error: "Unable to update configuration." },
            500
        );
    }
}