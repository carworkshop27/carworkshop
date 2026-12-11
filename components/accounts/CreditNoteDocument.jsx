"use client";

import { useState } from "react";

// CW_CREDIT_NOTE_DOCUMENT_UI_V1

const inputClass =
    "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm";

const buttonClass =
    "rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50";

const endpoint = "/api/credit-notes/document";

async function readResponse(response) {
    const data = await response.json();

    if (!response.ok) {
        throw new Error(
            data.error || "Document operation failed"
        );
    }

    return data;
}

export default function CreditNoteDocument({
    note,
    onChanged,
}) {
    const [file, setFile] = useState(null);
    const [uploaded, setUploaded] = useState(null);

    const [documentNumber, setDocumentNumber] =
        useState(
            note.external_document_number ||
            note.supplier_credit_note_reference ||
            ""
        );

    const [verificationNotes, setVerificationNotes] =
        useState(note.document_verification_notes || "");

    const [confirmed, setConfirmed] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [message, setMessage] = useState("");

    const isDraft = note.status === "DRAFT";

    // CW_PURCHASE_CREDIT_POSTING_UI_V1

    const [postingConfirmed, setPostingConfirmed] =
        useState(false);

    const [postingCompleted, setPostingCompleted] =
        useState(false);

    const canPost =
        isDraft &&
        note.credit_note_type === "PURCHASE" &&
        Boolean(note.document_verified_at) &&
        Boolean(note.document_file_path) &&
        Boolean(note.document_sha256) &&
        Number(note.total_amount) > 0 &&
        !postingCompleted;

    async function postPurchaseCreditNote() {
        if (
            !canPost ||
            !postingConfirmed ||
            busy
        ) return;

        setBusy(true);
        setError("");
        setMessage("");

        try {
            const response = await fetch(
                "/api/credit-notes/post",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                    },
                    body: JSON.stringify({
                        creditNoteId: note.id,
                        expectedUpdatedAt: note.updated_at,
                        confirmed: true,
                    }),
                }
            );

            const result = await readResponse(response);

            setPostingCompleted(true);
            setPostingConfirmed(false);

            setMessage(
                result.message ||
                "Purchase credit note posted successfully."
            );

            if (onChanged) {
                try {
                    await onChanged();
                } catch {
                    setError(
                        "Posting completed, but refresh failed. Reopen the credit note."
                    );
                }
            }

        } catch (err) {
            setPostingConfirmed(false);
            setError(err.message);

            if (onChanged) {
                try {
                    await onChanged();
                } catch {
                    // Refresh manually before retrying.
                }
            }

        } finally {
            setBusy(false);
        }
    }

    async function uploadDocument() {
        if (!file || busy) return;

        setError("");
        setMessage("");
        setUploaded(null);
        setConfirmed(false);

        if (file.size > 4 * 1024 * 1024) {
            setError("Maximum document size is 4 MB.");
            return;
        }

        setBusy(true);

        try {
            const form = new FormData();

            form.append("creditNoteId", note.id);
            form.append("file", file);

            const response = await fetch(endpoint, {
                method: "POST",
                body: form,
            });

            const data = await readResponse(response);

            setUploaded({
                ...data,
                expectedUpdatedAt: note.updated_at,
            });

            setMessage(
                "Document uploaded. File integrity verified."
            );

        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    }

    async function verifyDocument() {
        if (!uploaded || !confirmed || busy) return;

        if (uploaded.expectedUpdatedAt !== note.updated_at) {
            setError(
                "Credit note changed. Upload and review the document again."
            );
            return;
        }

        setBusy(true);
        setError("");
        setMessage("");

        try {
            const response = await fetch(endpoint, {
                method: "PATCH",

                headers: {
                    "Content-Type": "application/json",
                },

                body: JSON.stringify({
                    creditNoteId: note.id,

                    documentNumber:
                        documentNumber.trim(),

                    documentDate:
                        note.credit_note_date,

                    documentFilePath:
                        uploaded.documentFilePath,

                    documentSha256:
                        uploaded.documentSha256,

                    verificationNotes:
                        verificationNotes.trim(),

                    confirmed: true,

                    expectedUpdatedAt:
                        uploaded.expectedUpdatedAt,
                }),
            });

            await readResponse(response);

            setUploaded(null);
            setFile(null);
            setConfirmed(false);

            setMessage(
                "Administrator document review recorded."
            );

            if (onChanged) {
                try {
                    await onChanged();
                } catch {
                    setError(
                        "Review saved, but refresh failed. Reopen the credit note."
                    );
                }
            }

        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    }

    return (
        <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-5">

            <div>
                <h3 className="font-semibold text-gray-900">
                    Credit Note Supporting Document
                </h3>

                <p className="text-sm text-gray-500">
                    Official document attachment and administrator review
                </p>
            </div>

            {note.document_verified_at ? (
                <div className="space-y-2 rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-900">

                    <p className="font-semibold">
                        Administrator Review Recorded
                    </p>

                    <p>
                        Document Number:{" "}
                        {note.external_document_number}
                    </p>

                    <p>
                        Document Date:{" "}
                        {note.external_document_date}
                    </p>

                    <p>
                        Reviewed:{" "}
                        {new Date(
                            note.document_verified_at
                        ).toLocaleString("en-SA", {
                            timeZone: "Asia/Riyadh",
                        })}
                    </p>

                    <p>
                        Notes:{" "}
                        {note.document_verification_notes}
                    </p>

                    <a
                        href={`${endpoint}?id=${encodeURIComponent(note.id)}`}
                        className="inline-block font-semibold text-blue-700 underline"
                    >
                        Download Registered Document
                    </a>
                </div>
            ) : (
                <div className="rounded-lg bg-gray-100 p-3 text-sm text-gray-600">
                    No administrator-reviewed document registered.
                </div>
            )}

            {error && (
                <div
                    role="alert"
                    className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
                >
                    {error}
                </div>
            )}

            {message && (
                <div
                    role="status"
                    className="rounded-lg bg-green-50 p-3 text-sm text-green-700"
                >
                    {message}
                </div>
            )}

            {isDraft && (
                <>
                    <label className="block text-sm font-medium">
                        Select Supporting Document

                        <input
                            type="file"
                            accept=".pdf,.xml,.jpg,.jpeg,.png,application/pdf,application/xml,text/xml,image/jpeg,image/png"
                            disabled={busy}
                            className={inputClass}
                            onChange={(event) => {
                                setFile(
                                    event.target.files?.[0] || null
                                );

                                setUploaded(null);
                                setConfirmed(false);
                                setError("");
                                setMessage("");
                            }}
                        />
                    </label>

                    <p className="text-xs text-gray-500">
                        PDF, XML, JPG or PNG. Maximum 4 MB.
                    </p>

                    <button
                        type="button"
                        className={buttonClass}
                        disabled={
                            busy ||
                            !file ||
                            Number(note.total_amount) <= 0
                        }
                        onClick={uploadDocument}
                    >
                        {busy ? "Processing..." : "Upload Document"}
                    </button>

                    {uploaded && (
                        <div className="space-y-4 rounded-lg border bg-gray-50 p-4">

                            <div className="text-sm">
                                <p className="font-semibold">
                                    Uploaded Document
                                </p>

                                <p className="break-all">
                                    {uploaded.documentName}
                                </p>

                                <p>
                                    Size:{" "}
                                    {(uploaded.documentSize / 1024)
                                        .toFixed(1)} KB
                                </p>

                                <p className="mt-2 text-xs text-gray-500">
                                    SHA-256
                                </p>

                                <p className="break-all font-mono text-xs">
                                    {uploaded.documentSha256}
                                </p>
                            </div>

                            <label className="block text-sm font-medium">
                                Official Document Number

                                <input
                                    className={inputClass}
                                    maxLength={200}
                                    disabled={busy}
                                    value={documentNumber}
                                    onChange={(event) => {
                                        setDocumentNumber(
                                            event.target.value
                                        );
                                        setConfirmed(false);
                                    }}
                                />
                            </label>

                            <label className="block text-sm font-medium">
                                Official Document Date

                                <input
                                    type="date"
                                    readOnly
                                    className={inputClass}
                                    value={note.credit_note_date}
                                />
                            </label>

                            <div className="grid grid-cols-3 gap-3 rounded-lg bg-white p-3 text-sm">

                                <div>
                                    <p className="text-gray-500">
                                        Taxable
                                    </p>
                                    <strong>
                                        SAR {Number(
                                            note.taxable_amount
                                        ).toFixed(2)}
                                    </strong>
                                </div>

                                <div>
                                    <p className="text-gray-500">
                                        VAT
                                    </p>
                                    <strong>
                                        SAR {Number(
                                            note.vat_amount
                                        ).toFixed(2)}
                                    </strong>
                                </div>

                                <div>
                                    <p className="text-gray-500">
                                        Total
                                    </p>
                                    <strong>
                                        SAR {Number(
                                            note.total_amount
                                        ).toFixed(2)}
                                    </strong>
                                </div>

                            </div>

                            <label className="block text-sm font-medium">
                                Verification Notes

                                <textarea
                                    rows={3}
                                    maxLength={2000}
                                    disabled={busy}
                                    className={inputClass}
                                    value={verificationNotes}
                                    onChange={(event) => {
                                        setVerificationNotes(
                                            event.target.value
                                        );
                                        setConfirmed(false);
                                    }}
                                />
                            </label>

                            <label className="flex items-start gap-3 rounded-lg border bg-white p-3 text-sm">

                                <input
                                    type="checkbox"
                                    className="mt-1"
                                    disabled={busy}
                                    checked={confirmed}
                                    onChange={(event) =>
                                        setConfirmed(
                                            event.target.checked
                                        )
                                    }
                                />

                                <span>
                                    I have reviewed the original document,
                                    business partner, invoice reference,
                                    document number, date, quantities,
                                    taxable amount, VAT and total amount,
                                    and confirm that they match this
                                    credit note.
                                </span>

                            </label>

                            <button
                                type="button"
                                className={buttonClass}
                                disabled={
                                    busy ||
                                    !confirmed ||
                                    !documentNumber.trim() ||
                                    verificationNotes.trim().length < 5
                                }
                                onClick={verifyDocument}
                            >
                                Confirm Document Review
                            </button>
                        </div>
                    )}
                </>
            )}

            {canPost && (
                <div className="space-y-4 rounded-xl border border-gray-300 bg-gray-50 p-4">

                    <h3 className="font-semibold text-gray-900">
                        Final Purchase Credit Note Posting
                    </h3>

                    <div className="rounded-lg bg-white p-4">

                        <p className="text-sm text-gray-500">
                            Total Supplier Credit
                        </p>

                        <p className="text-2xl font-bold text-gray-900">
                            SAR {Number(
                                note.total_amount
                            ).toFixed(2)}
                        </p>

                        <p className="mt-2 text-sm text-gray-600">
                            Supplier Credit Reference:{" "}
                            {note.external_document_number}
                        </p>

                    </div>

                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">

                        Posting will permanently record this credit
                        note and automatically adjust the supplier
                        ledger, payable balance and purchase payment
                        status.

                        No automatic refund, account settlement or
                        receivable offset will be performed.

                    </div>

                    <label className="flex items-start gap-3 rounded-lg border bg-white p-3 text-sm">

                        <input
                            type="checkbox"
                            className="mt-1"
                            disabled={busy}
                            checked={postingConfirmed}
                            onChange={(event) =>
                                setPostingConfirmed(
                                    event.target.checked
                                )
                            }
                        />

                        <span>
                            I authorize the permanent financial
                            posting of this reviewed supplier
                            credit note.
                        </span>

                    </label>

                    <button
                        type="button"
                        disabled={
                            busy ||
                            !postingConfirmed ||
                            postingCompleted
                        }
                        className="rounded-lg bg-green-700 px-5 py-3 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-50"
                        onClick={postPurchaseCreditNote}
                    >
                        {busy
                            ? "Processing..."
                            : "Confirm and Post Purchase Credit Note"}
                    </button>

                </div>
            )}

            {note.status === "ISSUED" && (
                <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-900">

                    <p className="font-semibold">
                        Financial Posting Completed
                    </p>

                    <p>
                        Credit Note: {note.credit_note_number}
                    </p>

                    <p>
                        Posted Amount: SAR{" "}
                        {Number(note.total_amount).toFixed(2)}
                    </p>

                    <p>
                        This financial record is permanently locked.
                    </p>

                </div>
            )}

            {note.credit_note_type === "SALES" && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">

                    Sales credit note issuance remains disabled
                    pending applicable ZATCA integration.

                </div>
            )}

            <p className="text-xs text-gray-500">
                Document integrity and administrator review do not
                independently establish tax compliance.
            </p>

        </section>
    );
}