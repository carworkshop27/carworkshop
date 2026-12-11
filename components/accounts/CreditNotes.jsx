"use client";

import { useEffect, useState } from "react";
import CreditNoteDocument from "./CreditNoteDocument";
import CreditNotePreview from "./CreditNotePreview";

// CW_CREDIT_NOTE_UI_V1

const inputClass =
    "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900";

const buttonClass =
    "rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50";

const secondaryClass =
    "rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50";

const dangerClass =
    "rounded-lg border border-red-300 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-50";

function money(value) {
    return Number(value || 0).toLocaleString("en-SA", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

function today() {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Riyadh",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(new Date());
}

async function api(params = {}, body = null) {
    const query = new URLSearchParams(params);

    const result = await fetch(
        `/api/credit-notes?${query.toString()}`,
        body
            ? {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify(body),
            }
            : {
                cache: "no-store",
            }
    );

    const data = await result.json();

    if (!result.ok) {
        throw new Error(
            data.error || "Credit note operation failed"
        );
    }

    return data;
}

export default function CreditNotes() {
    const [type, setType] = useState("SALES");
    const [notes, setNotes] = useState([]);
    const [sources, setSources] = useState([]);
    const [sourceItems, setSourceItems] = useState([]);
    const [sourceId, setSourceId] = useState("");
    const [detail, setDetail] = useState(null);

    const [date, setDate] = useState(today);
    const [reason, setReason] = useState("");
    const [supplierReference, setSupplierReference] =
        useState("");

    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] =
        useState("ALL");

    const [quantities, setQuantities] = useState({});
    const [cancelReason, setCancelReason] = useState("");
    const [showCancel, setShowCancel] = useState(false);

    const [loading, setLoading] = useState(true);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    const note = detail?.note;
    const items = detail?.items || [];
    const isDraft = note?.status === "DRAFT";

    function sourceKey(row) {
        return type === "SALES"
            ? row.invoice_register_id
            : row.purchase_id;
    }

    function sourceNumber(row) {
        return type === "SALES"
            ? row.invoice_number
            : row.purchase_no;
    }

    function partnerName(row) {
        return type === "SALES"
            ? row.customer_name
            : row.supplier;
    }

    async function refreshNotes() {
        const data = await api({
            action: "list",
            type,
        });

        setNotes(data);
    }

    useEffect(() => {
        let active = true;

        setLoading(true);
        setError("");
        setMessage("");
        setNotes([]);
        setSources([]);
        setDetail(null);
        setSourceId("");
        setSourceItems([]);
        setQuantities({});
        setShowCancel(false);

        Promise.all([
            api({
                action: "list",
                type,
            }),
            api({
                action: "sources",
                type,
            }),
        ])
            .then(([noteRows, sourceRows]) => {
                if (!active) return;

                setNotes(noteRows);
                setSources(sourceRows);
            })
            .catch((err) => {
                if (active) setError(err.message);
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [type]);

    async function loadDetail(id) {
        const data = await api({
            action: "detail",
            id,
        });

        const originalId =
            data.note.credit_note_type === "SALES"
                ? data.note.invoice_register_id
                : data.note.purchase_id;

        const originalItems = await api({
            action: "source-items",
            type: data.note.credit_note_type,
            id: originalId,
        });

        setDetail(data);
        setSourceId(originalId);
        setSourceItems(originalItems);
        setShowCancel(false);
        setCancelReason("");

        const nextQuantities = {};

        for (const item of data.items || []) {
            nextQuantities[item.original_line_reference] =
                String(item.quantity);
        }

        setQuantities(nextQuantities);
    }

    async function run(operation) {
        if (busy) return;

        setBusy(true);
        setError("");
        setMessage("");

        try {
            await operation();
        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    }

    function newDraft() {
        setDetail(null);
        setSourceId("");
        setSourceItems([]);
        setQuantities({});
        setReason("");
        setSupplierReference("");
        setDate(today());
        setError("");
        setMessage("");
        setShowCancel(false);
    }

    function createDraft(event) {
        event.preventDefault();

        run(async () => {
            const result = await api({}, {
                action: "create",
                type,
                sourceId,
                date,
                reason,
                supplierReference,
            });

            setMessage(
                "Draft created successfully. Reference: " +
                result.id
            );

            await loadDetail(result.id);
            await refreshNotes();
        });
    }

    function saveItem(reference) {
        run(async () => {
            await api({}, {
                action: "save-item",
                creditNoteId: note.id,
                originalLineReference: reference,
                quantity: quantities[reference],
            });

            setMessage("Credit note item saved.");

            await loadDetail(note.id);
            await refreshNotes();
        });
    }

    function removeItem(itemId) {
        run(async () => {
            await api({}, {
                action: "remove-item",
                creditNoteId: note.id,
                itemId,
            });

            setMessage("Item removed.");

            await loadDetail(note.id);
            await refreshNotes();
        });
    }

    function validateDraft() {
        run(async () => {
            await api({}, {
                action: "validate",
                creditNoteId: note.id,
            });

            setMessage(
                "Financial validation passed. " +
                "Credit note remains a draft."
            );
        });
    }

    function cancelDraft() {
        if (cancelReason.trim().length < 5) {
            setError("Enter a cancellation reason.");
            return;
        }

        run(async () => {
            await api({}, {
                action: "cancel",
                creditNoteId: note.id,
                reason: cancelReason,
            });

            setMessage("Draft cancelled successfully.");

            await loadDetail(note.id);
            await refreshNotes();
        });
    }

    const filteredNotes = notes.filter((row) => {
        const matchesStatus =
            statusFilter === "ALL" ||
            row.status === statusFilter;

        const term = search.trim().toLowerCase();

        const matchesSearch = [
            row.credit_note_number,
            row.credit_note_reason,
            row.supplier_credit_note_reference,
            row.external_document_number,
            row.status,
        ].some((value) =>
            String(value || "")
                .toLowerCase()
                .includes(term)
        );

        return matchesStatus && matchesSearch;
    });

    const selectedSource = sources.find(
        (row) => sourceKey(row) === sourceId
    );

    const locked = busy || loading;

    return (
        <div className="space-y-5 text-gray-900">

            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 className="text-xl font-bold">
                        Credit Notes
                    </h2>
                    <p className="text-sm text-gray-500">
                        Sales returns and supplier credits
                        {" / "}
                        الإشعارات الدائنة
                    </p>
                </div>

                <button
                    type="button"
                    className={buttonClass}
                    disabled={locked}
                    onClick={newDraft}
                >
                    + New Credit Note
                </button>
            </div>

            <div className="flex flex-wrap gap-2">
                {[
                    ["SALES", "Sales Credit Notes"],
                    ["PURCHASE", "Purchase Credit Notes"],
                ].map(([value, label]) => (
                    <button
                        key={value}
                        type="button"
                        disabled={busy}
                        className={
                            type === value
                                ? buttonClass
                                : secondaryClass
                        }
                        onClick={() => setType(value)}
                    >
                        {label}
                    </button>
                ))}
            </div>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {[
                    ["Total Notes", notes.length],
                    [
                        "Drafts",
                        notes.filter(
                            (row) => row.status === "DRAFT"
                        ).length,
                    ],
                    [
                        "Issued",
                        notes.filter(
                            (row) => row.status === "ISSUED"
                        ).length,
                    ],
                    [
                        "Issued Value (SAR)",
                        money(
                            notes
                                .filter(
                                    (row) =>
                                        row.status === "ISSUED"
                                )
                                .reduce(
                                    (sum, row) =>
                                        sum +
                                        Number(row.total_amount || 0),
                                    0
                                )
                        ),
                    ],
                ].map(([label, value]) => (
                    <div
                        key={label}
                        className="rounded-xl border bg-white p-4"
                    >
                        <p className="text-xs text-gray-500">
                            {label}
                        </p>
                        <p className="mt-2 text-xl font-bold">
                            {value}
                        </p>
                    </div>
                ))}
            </div>

            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                Draft mode: credit notes do not affect financial
                balances until official document verification
                and controlled issuance are enabled.
            </div>

            {error && (
                <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
                    {error}
                </div>
            )}

            {message && (
                <div role="status" className="rounded-lg bg-green-50 p-3 text-sm text-green-700">
                    {message}
                </div>
            )}

            {loading && (
                <p className="text-sm text-gray-500">
                    Loading credit notes...
                </p>
            )}

            <div className="rounded-xl border bg-white p-4">

                <h3 className="mb-4 font-semibold">
                    Credit Note Records
                </h3>

                <div className="mb-4 grid gap-3 md:grid-cols-2">
                    <input
                        className={inputClass}
                        placeholder="Search credit notes..."
                        value={search}
                        onChange={(event) =>
                            setSearch(event.target.value)
                        }
                    />

                    <select
                        className={inputClass}
                        value={statusFilter}
                        onChange={(event) =>
                            setStatusFilter(event.target.value)
                        }
                    >
                        <option value="ALL">All Statuses</option>
                        <option value="DRAFT">Draft</option>
                        <option value="ISSUED">Issued</option>
                        <option value="CANCELLED">Cancelled</option>
                    </select>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full whitespace-nowrap text-left text-sm">
                        <thead className="bg-gray-100">
                            <tr>
                                {[
                                    "Credit Note No.",
                                    "Date",
                                    "Reason",
                                    "Status",
                                    "Total (SAR)",
                                    "Action",
                                ].map((label) => (
                                    <th key={label} className="p-3">
                                        {label}
                                    </th>
                                ))}
                            </tr>
                        </thead>

                        <tbody>
                            {filteredNotes.map((row) => (
                                <tr
                                    key={row.id}
                                    className="border-b"
                                >
                                    <td className="p-3 font-medium">
                                        {row.credit_note_number}
                                    </td>
                                    <td className="p-3">
                                        {row.credit_note_date}
                                    </td>
                                    <td className="max-w-xs truncate p-3">
                                        {row.credit_note_reason}
                                    </td>
                                    <td className="p-3">
                                        {row.status}
                                    </td>
                                    <td className="p-3 font-semibold">
                                        {money(row.total_amount)}
                                    </td>
                                    <td className="p-3">
                                        <button
                                            type="button"
                                            className={secondaryClass}
                                            disabled={locked}
                                            onClick={() =>
                                                run(() =>
                                                    loadDetail(row.id)
                                                )
                                            }
                                        >
                                            Open
                                        </button>
                                    </td>
                                </tr>
                            ))}

                            {!filteredNotes.length && (
                                <tr>
                                    <td
                                        colSpan={6}
                                        className="p-6 text-center text-gray-500"
                                    >
                                        No credit notes found.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {!note ? (
                <form
                    onSubmit={createDraft}
                    className="space-y-4 rounded-xl border bg-white p-5"
                >
                    <h3 className="font-semibold">
                        Create {type === "SALES"
                            ? "Sales"
                            : "Purchase"} Credit Note
                    </h3>

                    <label className="block text-sm font-medium">
                        Original Invoice

                        <select
                            required
                            disabled={locked}
                            className={inputClass}
                            value={sourceId}
                            onChange={(event) =>
                                setSourceId(event.target.value)
                            }
                        >
                            <option value="">
                                Select original invoice
                            </option>

                            {sources.map((row) => (
                                <option
                                    key={sourceKey(row)}
                                    value={sourceKey(row)}
                                >
                                    {sourceNumber(row)}
                                    {" | "}
                                    {partnerName(row) || "Unknown partner"}
                                    {" | SAR "}
                                    {money(row.invoice_total)}
                                </option>
                            ))}
                        </select>
                    </label>

                    {selectedSource && (
                        <div className="grid gap-3 rounded-lg bg-gray-50 p-3 md:grid-cols-3">
                            <div>
                                <p className="text-xs text-gray-500">
                                    Original Total
                                </p>
                                <strong>
                                    SAR {money(selectedSource.invoice_total)}
                                </strong>
                            </div>

                            <div>
                                <p className="text-xs text-gray-500">
                                    Previously Credited
                                </p>
                                <strong>
                                    SAR {money(selectedSource.credited_total)}
                                </strong>
                            </div>

                            <div>
                                <p className="text-xs text-gray-500">
                                    Adjusted Invoice Total
                                </p>
                                <strong>
                                    SAR {money(selectedSource.adjusted_invoice_total)}
                                </strong>
                            </div>
                        </div>
                    )}

                    <label className="block text-sm font-medium">
                        Credit Note Date

                        <input
                            required
                            type="date"
                            max={today()}
                            className={inputClass}
                            value={date}
                            onChange={(event) =>
                                setDate(event.target.value)
                            }
                        />
                    </label>

                    {type === "PURCHASE" && (
                        <label className="block text-sm font-medium">
                            Supplier Credit Note Reference

                            <input
                                required
                                maxLength={200}
                                className={inputClass}
                                value={supplierReference}
                                onChange={(event) =>
                                    setSupplierReference(
                                        event.target.value
                                    )
                                }
                            />
                        </label>
                    )}

                    <label className="block text-sm font-medium">
                        Reason for Credit Note

                        <textarea
                            required
                            minLength={5}
                            maxLength={2000}
                            rows={3}
                            className={inputClass}
                            value={reason}
                            onChange={(event) =>
                                setReason(event.target.value)
                            }
                        />
                    </label>

                    <button
                        type="submit"
                        className={buttonClass}
                        disabled={locked || !sourceId}
                    >
                        {busy ? "Processing..." : "Create Draft"}
                    </button>
                </form>
            ) : (
                <div className="space-y-5 rounded-xl border bg-white p-5">

                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h3 className="text-lg font-bold">
                                {note.credit_note_number}
                            </h3>
                            <p className="text-sm text-gray-500">
                                {note.credit_note_date}
                                {" | "}
                                {note.status}
                            </p>
                        </div>

                        <button
                            type="button"
                            className={secondaryClass}
                            disabled={busy}
                            onClick={newDraft}
                        >
                            Close
                        </button>
                    </div>

                    <div className="rounded-lg bg-gray-50 p-3 text-sm">
                        <p>
                            <strong>Original Invoice: </strong>
                            {selectedSource
                                ? sourceNumber(selectedSource)
                                : sourceId}
                        </p>
                        <p>
                            <strong>Business Partner: </strong>
                            {selectedSource
                                ? partnerName(selectedSource)
                                : note.partner_id}
                        </p>
                        <p>
                            <strong>Reason: </strong>
                            {note.credit_note_reason}
                        </p>
                    </div>

                    {isDraft && (
                        <div>
                            <h4 className="mb-3 font-semibold">
                                Original Invoice Items
                            </h4>

                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-gray-100">
                                        <tr>
                                            {[
                                                "Description",
                                                "Original Qty",
                                                "Unit Price",
                                                "Original Total",
                                                "Credit Qty",
                                                "Action",
                                            ].map((label) => (
                                                <th key={label} className="p-3">
                                                    {label}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>

                                    <tbody>
                                        {sourceItems.map((row) => {
                                            const ref =
                                                row.original_line_reference;

                                            return (
                                                <tr
                                                    key={ref}
                                                    className="border-b"
                                                >
                                                    <td className="p-3">
                                                        {row.item_description}
                                                    </td>
                                                    <td className="p-3">
                                                        {row.original_quantity}
                                                    </td>
                                                    <td className="p-3">
                                                        {money(row.original_unit_price)}
                                                    </td>
                                                    <td className="p-3">
                                                        {money(row.original_total_amount)}
                                                    </td>
                                                    <td className="p-3">
                                                        <input
                                                            type="number"
                                                            min="0.0001"
                                                            step="0.0001"
                                                            max={row.original_quantity}
                                                            disabled={busy}
                                                            className={`${inputClass} min-w-24`}
                                                            value={quantities[ref] ?? ""}
                                                            onChange={(event) =>
                                                                setQuantities((previous) => ({
                                                                    ...previous,
                                                                    [ref]: event.target.value,
                                                                }))
                                                            }
                                                        />
                                                    </td>
                                                    <td className="p-3">
                                                        <button
                                                            type="button"
                                                            className={buttonClass}
                                                            disabled={
                                                                busy ||
                                                                Number(quantities[ref]) <= 0 ||
                                                                !quantities[ref]
                                                            }
                                                            onClick={() =>
                                                                saveItem(ref)
                                                            }
                                                        >
                                                            Save Item
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            {!sourceItems.length && (
                                <p className="p-3 text-sm text-red-700">
                                    No verified original invoice items available.
                                </p>
                            )}
                        </div>
                    )}

                    <div>
                        <h4 className="mb-3 font-semibold">
                            Credit Note Items
                        </h4>

                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm">
                                <thead className="bg-gray-100">
                                    <tr>
                                        {[
                                            "Description",
                                            "Qty",
                                            "Unit Price",
                                            "Discount",
                                            "Taxable",
                                            "VAT",
                                            "Total",
                                            ...(isDraft ? ["Action"] : []),
                                        ].map((label) => (
                                            <th key={label} className="p-3">
                                                {label}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>

                                <tbody>
                                    {items.map((item) => (
                                        <tr
                                            key={item.id}
                                            className="border-b"
                                        >
                                            <td className="p-3">
                                                {item.item_description}
                                            </td>
                                            <td className="p-3">
                                                {item.quantity}
                                            </td>
                                            <td className="p-3">
                                                {money(item.unit_price)}
                                            </td>
                                            <td className="p-3">
                                                {money(item.discount_amount)}
                                            </td>
                                            <td className="p-3">
                                                {money(item.taxable_amount)}
                                            </td>
                                            <td className="p-3">
                                                {money(item.vat_amount)}
                                            </td>
                                            <td className="p-3 font-semibold">
                                                {money(item.total_amount)}
                                            </td>

                                            {isDraft && (
                                                <td className="p-3">
                                                    <button
                                                        type="button"
                                                        className={dangerClass}
                                                        disabled={busy}
                                                        onClick={() =>
                                                            removeItem(item.id)
                                                        }
                                                    >
                                                        Remove
                                                    </button>
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        {!items.length && (
                            <p className="p-4 text-center text-sm text-gray-500">
                                No credit note items added.
                            </p>
                        )}
                    </div>

                    <div className="ml-auto max-w-md space-y-3 rounded-xl bg-gray-50 p-4">
                        <div className="flex justify-between">
                            <span>Taxable Amount</span>
                            <strong>
                                SAR {money(note.taxable_amount)}
                            </strong>
                        </div>

                        <div className="flex justify-between">
                            <span>VAT Amount</span>
                            <strong>
                                SAR {money(note.vat_amount)}
                            </strong>
                        </div>

                        <div className="flex justify-between border-t pt-3 text-lg font-bold">
                            <span>Total Credit</span>
                            <span>
                                SAR {money(note.total_amount)}
                            </span>
                        </div>
                    </div>

                    {isDraft && (
                        <div className="flex flex-wrap gap-3">
                            <button
                                type="button"
                                className={buttonClass}
                                disabled={busy || !items.length}
                                onClick={validateDraft}
                            >
                                Validate Credit Note
                            </button>

                            <button
                                type="button"
                                className={dangerClass}
                                disabled={busy}
                                onClick={() =>
                                    setShowCancel(!showCancel)
                                }
                            >
                                Cancel Draft
                            </button>
                        </div>
                    )}


                    {/* CW_CREDIT_NOTE_PREVIEW_PANEL_V1 */}
                    <CreditNotePreview
                        key={`${note.id}:${note.updated_at}`}
                        note={note}
                        disabled={busy}
                    />

                    {/* CW_CREDIT_NOTE_DOCUMENT_PANEL_V1 */}
                    <CreditNoteDocument
                        key={`${note.id}:${note.updated_at}`}
                        note={note}
                        onChanged={async () => {
                            await loadDetail(note.id);
                            await refreshNotes();
                        }}
                    />
{isDraft && showCancel && (
                        <div className="space-y-3 rounded-lg border border-red-200 bg-red-50 p-4">
                            <label className="block text-sm font-medium">
                                Cancellation Reason

                                <textarea
                                    rows={3}
                                    maxLength={2000}
                                    className={inputClass}
                                    value={cancelReason}
                                    onChange={(event) =>
                                        setCancelReason(event.target.value)
                                    }
                                />
                            </label>

                            <button
                                type="button"
                                className={dangerClass}
                                disabled={
                                    busy ||
                                    cancelReason.trim().length < 5
                                }
                                onClick={cancelDraft}
                            >
                                Confirm Cancellation
                            </button>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}