"use client";

import React from "react";
import QRCode from "react-qr-code";
import { Printer } from "lucide-react";

// CW_OFFICIAL_JOB_INVOICE_V1

export default function OfficialJobInvoice({
  invoice,
  isTaxInvoice = false,
}) {
  if (
    !invoice ||
    invoice.source_type !== "JOB_CARD" ||
    invoice.record_classification !== "CENTRAL_ISSUED" ||
    !invoice.invoice_number ||
    !invoice.zatca_qr_payload
  ) {
    return null;
  }

  const snapshot = invoice.invoice_snapshot || {};
  const job = snapshot.job || {};

  const amount = (value) =>
    Number(value).toLocaleString("en-SA", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const issuedAt = new Date(invoice.issued_at)
    .toLocaleString("en-GB", {
      timeZone: "Asia/Riyadh",
    });

  const row = (label, value) => (
    <div className="flex justify-between gap-4 border-b py-2">
      <span>{label}</span>
      <strong>{value || "-"}</strong>
    </div>
  );

  return (
    <div className="invoice-print-area bg-white text-slate-900">
      <style>{`
        @page {
          size: A4 portrait;
          margin: 10mm;
        }
        @media print {
          body * {
            visibility: hidden;
          }
          .invoice-print-area,
          .invoice-print-area * {
            visibility: visible;
          }
          .invoice-print-area {
            position: absolute;
            left: 0;
            top: 0;
            width: 100%;
          }
          .invoice-no-print,
          .invoice-no-print * {
            display: none !important;
          }
        }
      `}</style>

      <div className="mx-auto max-w-[210mm] p-6">

        <div className="invoice-no-print mb-4 flex justify-end">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2 text-white"
          >
            <Printer size={18} />
            Print Official Invoice
          </button>
        </div>

        <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-slate-800 pb-5">

          <div>
            <img
              src="/images/garage-logo.png"
              alt="Garage Talaa AlFakhir"
              className="mb-3 h-20 w-48 object-contain"
            />

            <h2 className="text-xl font-bold">
              Garage Talaa AlFakhir
            </h2>

            <div dir="rtl">
              {snapshot.seller_name}
            </div>

            <p>
              VAT: {snapshot.seller_vat_number}
            </p>
          </div>

          <div className="text-right">
            <h1 className="text-2xl font-bold">
              {isTaxInvoice ? "Tax Invoice" : "Invoice"}
            </h1>

            <div className="text-lg" dir="rtl">
              {isTaxInvoice
                ? "\u0641\u0627\u062a\u0648\u0631\u0629 \u0636\u0631\u064a\u0628\u064a\u0629"
                : "\u0641\u0627\u062a\u0648\u0631\u0629"}
            </div>

            <div className="mt-3 text-xl font-bold">
              {invoice.invoice_number}
            </div>

            <div>{issuedAt}</div>
          </div>

        </header>

        <section className="my-5 grid gap-5 sm:grid-cols-2">

          <div>
            <h3 className="mb-2 font-bold">
              Customer Information
            </h3>

            {row("Customer", invoice.customer_name)}
            {row("Phone", job.phone)}
            {row("VAT Number", invoice.customer_vat_number)}
          </div>

          <div>
            <h3 className="mb-2 font-bold">
              Vehicle Information
            </h3>

            {row("Job Card", invoice.job_id)}
            {row("Make", job.make)}
            {row("Model", job.model)}
            {row("Plate Number", job.plate)}
          </div>

        </section>

        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-slate-100">
              <th className="border p-3 text-left">
                Description
              </th>
              <th className="border p-3">Qty</th>
              <th className="border p-3 text-right">
                Amount (SAR)
              </th>
            </tr>
          </thead>

          <tbody>
            <tr>
              <td className="border p-3">
                Workshop services - {invoice.job_id}
              </td>
              <td className="border p-3 text-center">
                1
              </td>
              <td className="border p-3 text-right">
                {amount(invoice.taxable_amount)}
              </td>
            </tr>
          </tbody>
        </table>

        <section className="mt-6 flex flex-wrap items-start justify-between gap-6">

          <div className="bg-white p-3">
            <QRCode
              value={invoice.zatca_qr_payload}
              size={130}
            />
          </div>

          <div className="w-full max-w-sm">

            {row(
              "Taxable Amount (SAR)",
              amount(invoice.taxable_amount)
            )}

            {row(
              `VAT (${invoice.vat_rate}%)`,
              amount(invoice.vat_amount)
            )}

            <div className="mt-2 flex justify-between bg-slate-900 p-4 font-bold text-white">
              <span>Total (SAR)</span>
              <span>{amount(invoice.total_amount)}</span>
            </div>

          </div>

        </section>

        <footer className="mt-8 border-t pt-3 text-center text-xs text-slate-500">
          Official system-generated invoice
        </footer>

      </div>
    </div>
  );
}