"use client";

import { useState } from "react";
import { QRCodeSVG } from "qrcode.react";

// CW_BILINGUAL_CREDIT_NOTE_PREVIEW_V1

function money(value) {
    return Number(value ?? 0).toLocaleString("en-SA", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });
}

function Label({ en, ar }) {
    return (
        <div className="cn-label">
            <span>{en}</span>
            <span lang="ar" dir="rtl">{ar}</span>
        </div>
    );
}

function Field({ en, ar, value }) {
    return (
        <div className="cn-field">
            <Label en={en} ar={ar} />
            <strong dir="auto">{value || "—"}</strong>
        </div>
    );
}

export default function CreditNotePreview({ note, disabled }) {
    const [preview, setPreview] = useState(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    async function openPreview() {
        if (busy || disabled) return;

        setBusy(true);
        setError("");
        setPreview(null);

        try {
            const response = await fetch(
                `/api/credit-notes/preview?id=${encodeURIComponent(note.id)}`,
                { cache: "no-store" }
            );

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.error || "Unable to prepare preview."
                );
            }

            if (
                !data.snapshot ||
                !["DRAFT", "ISSUED"].includes(data.status)
            ) {
                throw new Error("Invalid document preview.");
            }

            if (
                data.status === "DRAFT" &&
                data.snapshot.draft_updated_at !== note.updated_at
            ) {
                throw new Error(
                    "Credit note has changed. Reopen the record."
                );
            }

            setPreview(data);

        } catch (err) {
            setError(err.message);
        } finally {
            setBusy(false);
        }
    }

    if (
        note.credit_note_type !== "SALES" ||
        note.status === "CANCELLED"
    ) return null;

    const s = preview?.snapshot;
    const seller = s?.seller || {};
    const customer = s?.customer || {};
    const original = s?.original_invoice || {};
    const totals = s?.financial_totals || {};
    const items = s?.items || [];

    const isIssued = preview?.status === "ISSUED";

    const address = [
        seller.building_number,
        seller.street_name,
        seller.district_name,
        seller.city_name,
        seller.postal_code,
        seller.additional_number,
        seller.country_code,
    ].filter(Boolean).join(", ");

    return (
        <section className="space-y-3 rounded-xl border bg-white p-4">

            <div className="flex flex-wrap items-center justify-between gap-3">

                <div>
                    <h3 className="font-semibold">
                        Sales Credit Note Document
                    </h3>
                    <p className="text-sm text-gray-500">
                        Bilingual A4 document and PDF preview
                    </p>
                </div>

                <button
                    type="button"
                    disabled={
                        busy ||
                        disabled ||
                        Number(note.total_amount) <= 0
                    }
                    onClick={openPreview}
                    className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                    {busy ? "Preparing..." : "Preview / PDF"}
                </button>

            </div>

            {error && (
                <p role="alert" className="text-sm text-red-700">
                    {error}
                </p>
            )}

            {note.status === "DRAFT" && (
                <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                    Draft preview only. Official issuance is disabled.
                </p>
            )}

            {preview && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Credit note document preview"
                    className="cn-overlay"
                >
                    <div className="cn-toolbar">

                        <strong>Credit Note Preview</strong>

                        <div className="flex gap-2">

                            <button
                                type="button"
                                onClick={() => window.print()}
                                className="rounded-lg bg-blue-600 px-4 py-2 text-sm text-white"
                            >
                                Print / Save as PDF
                            </button>

                            <button
                                type="button"
                                onClick={() => setPreview(null)}
                                className="rounded-lg border bg-white px-4 py-2 text-sm"
                            >
                                Close
                            </button>

                        </div>
                    </div>

                    <article id="cw-credit-note-print" className="cn-paper">

                        {!isIssued && (
                            <div className="cn-watermark">
                                DRAFT
                                <div lang="ar" dir="rtl">مسودة</div>
                            </div>
                        )}

                        <header className="cn-header">

                            <h1 lang="ar" dir="rtl">
                                {seller.name_ar}
                            </h1>

                            {seller.name_en && (
                                <h2>{seller.name_en}</h2>
                            )}

                            <p>
                                VAT Registration No. / الرقم الضريبي
                            </p>

                            <strong>{seller.vat_number}</strong>

                            {address && (
                                <p dir="auto">{address}</p>
                            )}

                        </header>

                        <div className="cn-title">

                            <h2 lang="ar" dir="rtl">
                                إشعار دائن
                            </h2>

                            <h2>SALES CREDIT NOTE</h2>

                            {!isIssued && (
                                <strong className="cn-draft-warning">
                                    DRAFT — NOT A TAX DOCUMENT
                                    <br />
                                    مسودة — ليست وثيقة ضريبية
                                </strong>
                            )}

                        </div>

                        <div className="cn-grid">

                            <Field
                                en={isIssued ? "Credit Note No." : "Draft Reference"}
                                ar={isIssued ? "رقم الإشعار الدائن" : "رقم المسودة"}
                                value={
                                    isIssued
                                        ? preview.officialNumber
                                        : s.draft_reference
                                }
                            />

                            <Field
                                en="Credit Note Date"
                                ar="تاريخ الإشعار الدائن"
                                value={s.credit_note_date}
                            />

                            <Field
                                en="Original Invoice No."
                                ar="رقم الفاتورة الأصلية"
                                value={original.invoice_number}
                            />

                            <Field
                                en="Original Invoice Date"
                                ar="تاريخ الفاتورة الأصلية"
                                value={original.invoice_date}
                            />

                            <Field
                                en="Customer Name"
                                ar="اسم العميل"
                                value={customer.customer_name}
                            />

                            <Field
                                en="Customer VAT Number"
                                ar="الرقم الضريبي للعميل"
                                value={customer.vat_number}
                            />

                            <Field
                                en="Seller Commercial Registration"
                                ar="السجل التجاري للبائع"
                                value={seller.commercial_registration_number}
                            />

                            <Field
                                en="Currency"
                                ar="العملة"
                                value="SAR"
                            />

                        </div>

                        <div className="cn-reason">

                            <Label
                                en="Reason for Credit Note"
                                ar="سبب إصدار الإشعار الدائن"
                            />

                            <p dir="auto">{s.credit_note_reason}</p>

                        </div>

                        <table className="cn-items">

                            <thead>
                                <tr>
                                    {[
                                        ["#", "م"],
                                        ["Description", "الوصف"],
                                        ["Qty", "الكمية"],
                                        ["Unit Price", "سعر الوحدة"],
                                        ["Discount", "الخصم"],
                                        ["Taxable", "المبلغ الخاضع"],
                                        ["VAT %", "نسبة الضريبة"],
                                        ["VAT", "الضريبة"],
                                        ["Total", "الإجمالي"],
                                    ].map(([en, ar]) => (
                                        <th key={en}>
                                            {en}
                                            <div lang="ar" dir="rtl">
                                                {ar}
                                            </div>
                                        </th>
                                    ))}
                                </tr>
                            </thead>

                            <tbody>
                                {items.map((item, index) => (
                                    <tr key={item.item_id || index}>
                                        <td>{index + 1}</td>
                                        <td dir="auto">{item.description}</td>
                                        <td>{item.quantity}</td>
                                        <td>{item.unit_price}</td>
                                        <td>{money(item.discount_amount)}</td>
                                        <td>{money(item.taxable_amount)}</td>
                                        <td>{item.vat_rate}%</td>
                                        <td>{money(item.vat_amount)}</td>
                                        <td>{money(item.total_amount)}</td>
                                    </tr>
                                ))}
                            </tbody>

                        </table>

                        <div className="cn-summary">

                            <div>
                                {isIssued && preview.qrPayload && (
                                    <QRCodeSVG
                                        value={preview.qrPayload}
                                        size={112}
                                        level="M"
                                    />
                                )}
                            </div>

                            <div className="cn-totals">

                                <div>
                                    <Label
                                        en="Total Excluding VAT"
                                        ar="الإجمالي قبل الضريبة"
                                    />
                                    <strong>
                                        {money(totals.taxable_amount)} SAR
                                    </strong>
                                </div>

                                <div>
                                    <Label
                                        en="Total VAT"
                                        ar="إجمالي ضريبة القيمة المضافة"
                                    />
                                    <strong>
                                        {money(totals.vat_amount)} SAR
                                    </strong>
                                </div>

                                <div className="cn-grand-total">
                                    <Label
                                        en="Total Credit Including VAT"
                                        ar="إجمالي الإشعار شامل الضريبة"
                                    />
                                    <strong>
                                        {money(totals.total_amount)} SAR
                                    </strong>
                                </div>

                            </div>
                        </div>

                        <footer className="cn-footer">

                            {!isIssued ? (
                                <>
                                    <p>
                                        Draft preview only. No financial posting
                                        or official issuance has occurred.
                                    </p>
                                    <p lang="ar" dir="rtl">
                                        مسودة للمعاينة فقط، لم يتم الإصدار الرسمي أو الترحيل المالي.
                                    </p>
                                </>
                            ) : (
                                <>
                                    <p>Issued Credit Note</p>
                                    <p lang="ar" dir="rtl">إشعار دائن صادر</p>
                                </>
                            )}

                        </footer>

                    </article>
                </div>
            )}

            <style jsx global>{`
                .cn-overlay {
                    position: fixed;
                    inset: 0;
                    z-index: 9999;
                    overflow: auto;
                    background: #e5e7eb;
                    color: #111827;
                }

                .cn-toolbar {
                    position: sticky;
                    top: 0;
                    z-index: 2;
                    display: flex;
                    justify-content: space-between;
                    align-items: center;
                    gap: 12px;
                    padding: 14px 24px;
                    background: white;
                    border-bottom: 1px solid #ddd;
                }

                .cn-paper {
                    position: relative;
                    isolation: isolate;
                    box-sizing: border-box;
                    width: 210mm;
                    max-width: 100%;
                    min-height: 297mm;
                    margin: 20px auto;
                    padding: 12mm;
                    background: white;
                    color: #111827;
                    font-family: Arial, Tahoma, sans-serif;
                    font-size: 11px;
                    overflow-wrap: anywhere;
                    box-shadow: 0 4px 20px #0002;
                }

                .cn-watermark {
                    position: absolute;
                    top: 40%;
                    left: 50%;
                    transform: translate(-50%, -50%) rotate(-35deg);
                    color: #b91c1c;
                    opacity: 0.10;
                    font-size: 72px;
                    font-weight: bold;
                    text-align: center;
                    pointer-events: none;
                    z-index: -1;
                }

                .cn-header {
                    text-align: center;
                    padding-bottom: 16px;
                    border-bottom: 3px solid #1e3a5f;
                }

                .cn-header h1 {
                    font-size: 25px;
                    font-weight: bold;
                }

                .cn-header h2 {
                    font-size: 18px;
                    font-weight: bold;
                }

                .cn-header p {
                    margin-top: 5px;
                }

                .cn-title {
                    text-align: center;
                    padding: 18px 0;
                    color: #1e3a5f;
                }

                .cn-title h2 {
                    font-size: 21px;
                    font-weight: bold;
                }

                .cn-draft-warning {
                    display: block;
                    color: #b91c1c;
                    font-size: 12px;
                    margin-top: 8px;
                }

                .cn-grid {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    border: 1px solid #cbd5e1;
                }

                .cn-field {
                    padding: 10px;
                    border: 1px solid #e2e8f0;
                }

                .cn-label {
                    display: flex;
                    justify-content: space-between;
                    gap: 8px;
                    font-size: 10px;
                    color: #475569;
                }

                .cn-field strong {
                    display: block;
                    margin-top: 5px;
                    font-size: 12px;
                }

                .cn-reason {
                    margin: 14px 0;
                    padding: 10px;
                    border: 1px solid #cbd5e1;
                    white-space: pre-wrap;
                }

                .cn-reason p {
                    margin-top: 7px;
                }

                .cn-items {
                    width: 100%;
                    border-collapse: collapse;
                    font-size: 10px;
                }

                .cn-items th {
                    background: #1e3a5f;
                    color: white;
                    padding: 7px 4px;
                    text-align: center;
                    border: 1px solid #cbd5e1;
                }

                .cn-items td {
                    border: 1px solid #cbd5e1;
                    padding: 8px 4px;
                    text-align: center;
                }

                .cn-items td:nth-child(2) {
                    text-align: start;
                }

                .cn-items tr {
                    break-inside: avoid;
                }

                .cn-summary {
                    display: grid;
                    grid-template-columns: 1fr 1.6fr;
                    gap: 15px;
                    margin-top: 20px;
                    align-items: center;
                    break-inside: avoid;
                }

                .cn-totals {
                    border: 1px solid #cbd5e1;
                }

                .cn-totals > div {
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    gap: 12px;
                    padding: 10px;
                    border-bottom: 1px solid #cbd5e1;
                }

                .cn-totals .cn-label {
                    flex-direction: column;
                }

                .cn-grand-total {
                    background: #1e3a5f;
                    color: white;
                    font-size: 13px;
                }

                .cn-grand-total .cn-label {
                    color: white;
                }

                .cn-footer {
                    margin-top: 25px;
                    border-top: 1px solid #cbd5e1;
                    padding-top: 12px;
                    text-align: center;
                    color: #64748b;
                    break-inside: avoid;
                }

                @media print {
                    @page {
                        size: A4 portrait;
                        margin: 10mm;
                    }

                    body:has(#cw-credit-note-print) * {
                        visibility: hidden;
                    }

                    #cw-credit-note-print,
                    #cw-credit-note-print * {
                        visibility: visible !important;
                    }

                    body:has(#cw-credit-note-print) .cn-overlay {
                        position: absolute !important;
                        inset: 0 !important;
                        overflow: visible !important;
                        background: white !important;
                    }

                    .cn-toolbar {
                        display: none !important;
                    }

                    #cw-credit-note-print {
                        width: 100% !important;
                        max-width: none !important;
                        min-height: 0 !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        box-shadow: none !important;
                        print-color-adjust: exact;
                        -webkit-print-color-adjust: exact;
                    }

                    .cn-items thead {
                        display: table-header-group;
                    }
                }
            `}</style>

        </section>
    );
}