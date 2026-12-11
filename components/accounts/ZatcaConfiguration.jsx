"use client";

// CW_ZATCA_CONFIGURATION_UI_V1

import { useEffect, useState } from "react";

const fields = [
    ["sellerNameAr", "seller_name_ar", "Seller Name (Arabic)", 200],
    ["sellerNameEn", "seller_name_en", "Seller Name (English)", 200],
    ["commercialRegistrationNumber", "commercial_registration_number", "Commercial Registration Number", 50],
    ["buildingNumber", "building_number", "Building Number", 4],
    ["streetName", "street_name", "Street Name", 200],
    ["districtName", "district_name", "District", 200],
    ["cityName", "city_name", "City", 200],
    ["postalCode", "postal_code", "Postal Code", 5],
    ["additionalNumber", "additional_number", "Additional Number", 4]
];

function createForm(configuration) {
    const form = {};

    for (const [key, column] of fields) {
        form[key] = configuration[column] ?? "";
    }

    form.configurationNotes =
        configuration.configuration_notes ?? "";

    form.expectedUpdatedAt =
        configuration.updated_at;

    return form;
}

async function readResponse(response) {
    const data = await response.json();

    if (!response.ok) {
        throw new Error(
            data.error || "Configuration request failed."
        );
    }

    return data;
}

export default function ZatcaConfiguration() {

    const [configuration, setConfiguration] = useState(null);
    const [form, setForm] = useState(null);
    const [busy, setBusy] = useState(true);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    async function loadConfiguration() {
        setBusy(true);
        setError("");
        setMessage("");

        try {
            const response = await fetch(
                "/api/zatca-configuration",
                { cache: "no-store" }
            );

            const data = await readResponse(response);

            setConfiguration(data);
            setForm(createForm(data));

        } catch (err) {
            setError(err.message);

        } finally {
            setBusy(false);
        }
    }

    useEffect(() => {
        loadConfiguration();
    }, []);

    function updateField(key, value) {
        setForm(previous => ({
            ...previous,
            [key]: value
        }));

        setMessage("");
    }

    async function saveConfiguration(event) {
        event.preventDefault();

        if (busy || !form) return;

        setBusy(true);
        setError("");
        setMessage("");

        try {
            const response = await fetch(
                "/api/zatca-configuration",
                {
                    method: "PATCH",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(form)
                }
            );

            const result = await readResponse(response);

            const updated = Array.isArray(result.configuration)
                ? result.configuration[0]
                : result.configuration;

            if (!updated?.updated_at) {
                throw new Error(
                    "Update response could not be verified. Refresh configuration."
                );
            }

            setConfiguration(updated);
            setForm(createForm(updated));

            setMessage(
                "Seller configuration saved successfully."
            );

        } catch (err) {
            setError(err.message);

        } finally {
            setBusy(false);
        }
    }

    const inputClass =
        "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 disabled:bg-gray-100";

    const issuanceEnabled =
        configuration?.sales_credit_note_issuance_enabled === true;

    return (
        <div className="space-y-5">

            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-xl font-bold">
                        ZATCA Configuration
                    </h2>

                    <p className="text-sm text-gray-500">
                        E-Invoicing and Credit Note Configuration
                    </p>
                </div>

                <button
                    type="button"
                    disabled={busy}
                    onClick={loadConfiguration}
                    className="rounded-lg border px-4 py-2 text-sm disabled:opacity-50"
                >
                    Refresh
                </button>
            </div>

            {error && (
                <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    {error}
                </div>
            )}

            {message && (
                <div role="status" className="rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700">
                    {message}
                </div>
            )}

            {!configuration && busy && (
                <p className="text-sm text-gray-500">
                    Loading configuration...
                </p>
            )}

            {configuration && form && (
                <>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">

                        {[
                            [
                                "Compliance Mode",
                                configuration.compliance_mode
                            ],
                            [
                                "Compliance Confirmed",
                                configuration.compliance_confirmed
                                    ? "YES"
                                    : "NO"
                            ],
                            [
                                "Phase 2 Integration",
                                configuration.phase2_integration_ready
                                    ? "READY"
                                    : "NOT READY"
                            ],
                            [
                                "Sales Credit Note Issuance",
                                issuanceEnabled
                                    ? "ENABLED"
                                    : "DISABLED"
                            ]
                        ].map(([label, value]) => (
                            <div
                                key={label}
                                className="rounded-xl border bg-white p-4 text-gray-900"
                            >
                                <div className="text-xs text-gray-500">
                                    {label}
                                </div>

                                <div className="mt-2 font-bold">
                                    {value}
                                </div>
                            </div>
                        ))}

                    </div>

                    {!configuration.compliance_confirmed && (
                        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">

                            <div className="font-semibold">
                                ZATCA compliance status is unconfirmed.
                            </div>

                            <p className="mt-1">
                                Official sales credit-note issuance
                                remains disabled until the applicable
                                compliance requirements are confirmed
                                and implemented.
                            </p>

                        </div>
                    )}

                    <form
                        onSubmit={saveConfiguration}
                        className="space-y-5 rounded-xl border bg-white p-5 text-gray-900"
                    >

                        <h3 className="font-bold">
                            Registered Seller Information
                        </h3>

                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">

                            <label className="space-y-1">
                                <span className="text-sm font-medium">
                                    VAT Registration Number
                                </span>

                                <input
                                    value={configuration.seller_vat_number}
                                    readOnly
                                    className={inputClass + " bg-gray-100"}
                                />

                                <span className="text-xs text-gray-500">
                                    Protected registration number
                                </span>
                            </label>

                            {fields.map(([key, column, label, maxLength]) => (
                                <label
                                    key={key}
                                    className="space-y-1"
                                >
                                    <span className="text-sm font-medium">
                                        {label}
                                        {key === "sellerNameAr" ? " *" : ""}
                                    </span>

                                    <input
                                        type="text"
                                        value={form[key]}
                                        maxLength={maxLength}
                                        required={key === "sellerNameAr"}
                                        dir={key === "sellerNameAr" ? "rtl" : "auto"}
                                        disabled={busy || issuanceEnabled}
                                        inputMode={
                                            ["buildingNumber", "postalCode", "additionalNumber"].includes(key)
                                                ? "numeric"
                                                : "text"
                                        }
                                        onChange={event =>
                                            updateField(
                                                key,
                                                event.target.value
                                            )
                                        }
                                        className={inputClass}
                                    />
                                </label>
                            ))}

                            <label className="space-y-1">
                                <span className="text-sm font-medium">
                                    Country
                                </span>

                                <input
                                    value="Saudi Arabia (SA)"
                                    readOnly
                                    className={inputClass + " bg-gray-100"}
                                />
                            </label>

                        </div>

                        <label className="block space-y-1">
                            <span className="text-sm font-medium">
                                Configuration Notes
                            </span>

                            <textarea
                                rows={4}
                                maxLength={2000}
                                value={form.configurationNotes}
                                disabled={busy || issuanceEnabled}
                                onChange={event =>
                                    updateField(
                                        "configurationNotes",
                                        event.target.value
                                    )
                                }
                                className={inputClass}
                            />
                        </label>

                        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">

                            <span className="text-xs text-gray-500">
                                Last updated: {
                                    new Date(
                                        configuration.updated_at
                                    ).toLocaleString("en-GB", {
                                        timeZone: "Asia/Riyadh"
                                    })
                                }
                            </span>

                            <button
                                type="submit"
                                disabled={busy || issuanceEnabled}
                                className="rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
                            >
                                {busy
                                    ? "Please wait..."
                                    : "Save Configuration"}
                            </button>

                        </div>

                    </form>

                    <div className="rounded-xl border p-4">

                        <h3 className="font-semibold">
                            Protected Compliance Settings
                        </h3>

                        <div className="mt-3 grid grid-cols-1 gap-3 text-sm md:grid-cols-2">

                            <div>
                                Phase 2 Environment:
                                {" "}
                                <strong>
                                    {configuration.phase2_environment}
                                </strong>
                            </div>

                            <div>
                                Confirmation Reference:
                                {" "}
                                <strong>
                                    {configuration.compliance_confirmation_reference || "Not confirmed"}
                                </strong>
                            </div>

                        </div>

                        <p className="mt-3 text-xs text-gray-500">
                            Compliance activation and Fatoora integration
                            are protected and cannot be changed from
                            this seller information form.
                        </p>

                    </div>
                </>
            )}
        </div>
    );
}