"use client";

import React, { useEffect, useState } from "react";
import SalesVatReport from "./SalesVatReport";
import { BarChart3, ArrowLeft } from "lucide-react";
import OfficialJobInvoice from "../invoices/OfficialJobInvoice";
import StandaloneSalesInvoice from "./StandaloneSalesInvoice";
import QuotationRecords from "./QuotationRecords";
import QuotationInvoice from "./QuotationInvoice";
import {
  Search,
  RefreshCw,
  Eye,
  ChevronLeft,
  ChevronRight,
  FileText,
  AlertTriangle,
} from "lucide-react";

// CW_CENTRAL_INVOICE_REGISTER_UI_V1

const SOURCE_LABELS = {
  PROFESSIONAL: "Professional Sales",
  WORKSHOP: "Workshop Sales",
  PARTNER_WORKSHOP: "Partner Workshop",
  QUOTATION: "Quotation Invoice",
  JOB_CARD: "Job Card Invoice",
};

const CLASS_LABELS = {
  HISTORICAL: "Historical",
  LEGACY_ISSUED: "Legacy Issued",
  CENTRAL_ISSUED: "Central Issued",
};

const EMPTY_FILTERS = {
  search: "",
  sourceType: "",
  classification: "",
  dateFrom: "",
  dateTo: "",
};

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 outline-none focus:border-blue-500";

function money(value) {
  if (value === null || value === undefined) {
    return "Unknown";
  }

  return Number(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function SummaryCard({ label, value, currency = false }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="text-sm font-medium text-slate-500">
        {label}
      </div>

      <div className="mt-2 text-2xl font-bold text-slate-900">
        {value}
      </div>

      {currency && (
        <div className="mt-1 text-xs text-slate-500">
          SAR
        </div>
      )}
    </div>
  );
}

function CentralInvoiceRegisterContent() {
  // CW_OFFICIAL_REGISTER_TABS_V1
  const [registerScope, setRegisterScope] = useState("official");
  const [draftFilters, setDraftFilters] = useState({
    ...EMPTY_FILTERS,
  });

  const [filters, setFilters] = useState({
    ...EMPTY_FILTERS,
  });

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [refreshKey, setRefreshKey] = useState(0);

  const [invoices, setInvoices] = useState([]);
  const [summary, setSummary] = useState(null);
  const [totalRecords, setTotalRecords] = useState(0);
  const [totalPages, setTotalPages] = useState(0);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [reprintMode, setReprintMode] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadRegister() {
      setLoading(true);
      setError("");

      try {
        const params = new URLSearchParams({
          page: String(page),
          pageSize: String(pageSize),
        });

        const scopedFilters = {
          ...filters,
          classification:
            registerScope === "historical"
              ? "HISTORICAL"
              : filters.classification === "HISTORICAL"
                ? ""
                : filters.classification,
        };

        Object.entries(scopedFilters).forEach(([key, value]) => {
          if (value) params.set(key, value);
        });

        const response = await fetch(
          `/api/invoice-register?${params.toString()}`,
          {
            credentials: "same-origin",
            cache: "no-store",
            signal: controller.signal,
          }
        );

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(
            result.error || "Unable to load invoice register."
          );
        }

        if (controller.signal.aborted) return;

        setInvoices(result.invoices || []);
        setSummary(result.summary || null);
        setTotalRecords(result.totalRecords || 0);
        setTotalPages(result.totalPages || 0);

      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message);
          setInvoices([]);
          setSummary(null);
          setTotalRecords(0);
          setTotalPages(0);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadRegister();

    return () => controller.abort();

  }, [filters, page, pageSize, refreshKey, registerScope]);

  function switchRegisterScope(scope) {
    if (scope === registerScope) return;

    const nextFilters = {
      ...EMPTY_FILTERS,
      classification: scope === "historical" ? "HISTORICAL" : "",
    };

    setRegisterScope(scope);
    setDraftFilters(nextFilters);
    setFilters(nextFilters);
    setPage(1);
    setInvoices([]);
    setSummary(null);
    setTotalRecords(0);
    setTotalPages(0);
    setSelectedInvoice(null);
    setReprintMode(null);
    setDetailError("");
    setError("");
    setLoading(true);
  }

  function updateFilter(name, value) {
    if (
      name === "classification" &&
      (
        registerScope === "historical" ||
        value === "HISTORICAL"
      )
    ) return;
    setDraftFilters((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  function applyFilters(event) {
    event.preventDefault();
    setPage(1);
    setFilters({ ...draftFilters });
  }

  function resetFilters() {
    setDraftFilters({
      ...EMPTY_FILTERS,
      classification:
        registerScope === "historical" ? "HISTORICAL" : "",
    });
    setFilters({
      ...EMPTY_FILTERS,
      classification:
        registerScope === "historical" ? "HISTORICAL" : "",
    });
    setPage(1);
  }

  async function openInvoice(id) {
    setDetailLoading(true);
    setDetailError("");
    setSelectedInvoice(null);

    try {
      const response = await fetch(
        `/api/invoice-register?id=${encodeURIComponent(id)}`,
        {
          credentials: "same-origin",
          cache: "no-store",
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success || !result.invoice) {
        throw new Error(
          result.error || "Unable to retrieve invoice."
        );
      }

      setSelectedInvoice(result.invoice);

    } catch (err) {
      setDetailError(err.message);
    } finally {
      setDetailLoading(false);
    }
  }

  // CW_REGISTER_JOB_REPRINT_V1
  const totals = summary?.totals;

  // CW_REGISTER_NORMAL_QUOTATION_REPRINT_V1
  if (
    reprintMode === "quotation-normal" &&
    selectedInvoice?.source_type === "QUOTATION"
  ) {
    const snapshot = selectedInvoice.invoice_snapshot || {};
    const legacy =
      selectedInvoice.record_classification === "LEGACY_ISSUED";

    const original = legacy
      ? snapshot.normal_invoice
      : {
          ...snapshot,
          invoice_no: selectedInvoice.invoice_number,
          quotation_id: selectedInvoice.quotation_id,
          invoice_date: selectedInvoice.issued_at,
          zatca_issued_at: selectedInvoice.issued_at,
          taxable_amount: selectedInvoice.taxable_amount,
          vat_amount: selectedInvoice.vat_amount,
          total_amount: selectedInvoice.total_amount,
          zatca_qr_payload: selectedInvoice.zatca_qr_payload,
        };

    if (
      !["CENTRAL_ISSUED", "LEGACY_ISSUED"].includes(
        selectedInvoice.record_classification
      ) ||
      !original?.invoice_no ||
      !original?.zatca_qr_payload ||
      !Array.isArray(original.items)
    ) {
      return (
        <div className="rounded-xl border bg-white p-6">
          <p className="font-semibold text-red-700">
            Original normal invoice snapshot is incomplete.
            Reprinting has been blocked.
          </p>

          <button
            type="button"
            onClick={() => setReprintMode(null)}
            className="mt-4 rounded-lg border px-4 py-2"
          >
            Back to Register
          </button>
        </div>
      );
    }

    const storedQuotation = {
      ...snapshot.quotation,
      ...original,
      id: selectedInvoice.quotation_id,
      quotation_no: original.quotation_no,
      customer_name: original.customer_name,
      address: original.address,
      contact_number: original.contact_number,
      email: original.email,
      items: original.items,
      terms: original.terms || snapshot.quotation?.terms || [],
    };

    return (
      <QuotationInvoice
        key={selectedInvoice.id}
        quotation={storedQuotation}
        registerInvoice={{
          ...original,
          customer_vat_number:
            selectedInvoice.corrected_customer_vat_number ||
            original.customer_vat_number ||
            selectedInvoice.customer_vat_number ||
            null,
        }}
        setActiveScreen={() => setReprintMode(null)}
        backScreen="central-invoice-register"
        backLabel="Back to Register"
      />
    );
  }

  // CW_REGISTER_QUOTATION_REPRINT_V1
  const quotationSnapshot = selectedInvoice?.invoice_snapshot;

  const canReprintQuotation = Boolean(
    selectedInvoice?.source_type === "QUOTATION" &&
    ["CENTRAL_ISSUED", "LEGACY_ISSUED"].includes(
      selectedInvoice.record_classification
    ) &&
    quotationSnapshot &&
    selectedInvoice.invoice_number &&
    selectedInvoice.issued_at &&
    selectedInvoice.zatca_qr_payload
  );

  if (
    reprintMode === "quotation-tax" &&
    canReprintQuotation
  ) {
    const isLegacy =
      selectedInvoice.record_classification === "LEGACY_ISSUED";

    const originalTaxInvoice = isLegacy
      ? {
          ...quotationSnapshot.tax_invoice,
          customer_vat_number:
            selectedInvoice.corrected_customer_vat_number ||
            quotationSnapshot.tax_invoice?.customer_vat_number,
        }
      : {
          ...quotationSnapshot,
          tax_invoice_no: selectedInvoice.invoice_number,
          quotation_id: selectedInvoice.quotation_id,
          issue_date: selectedInvoice.issued_at,
          zatca_issued_at: selectedInvoice.issued_at,
          customer_name: selectedInvoice.customer_name,
          customer_vat_number: selectedInvoice.customer_vat_number,
          taxable_amount: selectedInvoice.taxable_amount,
          vat_rate: selectedInvoice.vat_rate,
          vat_amount: selectedInvoice.vat_amount,
          total_amount: selectedInvoice.total_amount,
          zatca_qr_payload: selectedInvoice.zatca_qr_payload,
        };

    if (
      !originalTaxInvoice?.tax_invoice_no ||
      !originalTaxInvoice?.zatca_qr_payload ||
      !Array.isArray(originalTaxInvoice.items)
    ) {
      return (
        <div className="rounded-xl border bg-white p-6">
          <p className="font-semibold text-red-700">
            Original invoice snapshot is incomplete.
            Reprinting has been blocked.
          </p>

          <button
            type="button"
            onClick={() => setReprintMode(null)}
            className="mt-4 rounded-lg border px-4 py-2"
          >
            Back to Register
          </button>
        </div>
      );
    }

    return (
      <QuotationRecords
        key={selectedInvoice.id}
        registerInvoice={originalTaxInvoice}
        onCloseRegisterInvoice={() => setReprintMode(null)}
        setActiveScreen={() => setReprintMode(null)}
        onOpenQuotation={() => {}}
        currentUser={null}
      />
    );
  }

  // CW_REGISTER_STANDALONE_REPRINT_V2
  const standaloneTemplates = {
    PROFESSIONAL: "professional",
    WORKSHOP: "workshop",
    PARTNER_WORKSHOP: "partner-workshop",
  };

  const canReprintStandalone = Boolean(
    selectedInvoice &&
    standaloneTemplates[selectedInvoice.source_type] &&
    ["CENTRAL_ISSUED", "LEGACY_ISSUED"].includes(
      selectedInvoice.record_classification
    ) &&
    selectedInvoice.invoice_number &&
    selectedInvoice.issued_at &&
    selectedInvoice.zatca_qr_payload &&
    selectedInvoice.invoice_snapshot &&
    Array.isArray(selectedInvoice.invoice_snapshot.items)
  );

  if (reprintMode === "standalone" && canReprintStandalone) {
    const originalInvoice = {
      ...selectedInvoice.invoice_snapshot,
      id: selectedInvoice.source_id,
      invoice_no: selectedInvoice.invoice_number,
      customer_vat: selectedInvoice.customer_vat_number,
      taxable_amount: selectedInvoice.taxable_amount,
      vat_rate: selectedInvoice.vat_rate,
      vat_amount: selectedInvoice.vat_amount,
      total_amount: selectedInvoice.total_amount,
      issued_at: selectedInvoice.issued_at,
      zatca_qr_payload: selectedInvoice.zatca_qr_payload,
      status: "issued",
    };

    return (
      <div className="min-h-screen bg-slate-100">
        <div className="flex items-center justify-between border-b bg-white p-4 print:hidden">
          <div>
            <h2 className="font-bold">
              Original Invoice - Read Only
            </h2>
            <p className="text-sm text-slate-500">
              {selectedInvoice.invoice_number}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setReprintMode(null)}
            className="rounded-lg border px-4 py-2 font-semibold"
          >
            Back to Register
          </button>
        </div>

        <div
          className="cw-register-readonly"
          onBeforeInputCapture={(event) => {
            event.preventDefault();
            event.stopPropagation();
          }}
          onChangeCapture={(event) => {
            event.stopPropagation();
          }}
          onKeyDownCapture={(event) => {
            if (
              event.target.matches?.(
                "input, textarea, select, [contenteditable]"
              )
            ) {
              event.preventDefault();
              event.stopPropagation();
            }
          }}
          onClickCapture={(event) => {
            const target = event.target.closest?.(
              "button, input, select, textarea, [contenteditable], a"
            );

            if (!target) return;

            const label = (target.textContent || "").trim();

            if (
              target.tagName === "BUTTON" &&
              /^(Print|Back)/i.test(label)
            ) {
              return;
            }

            event.preventDefault();
            event.stopPropagation();
          }}
        >
          <StandaloneSalesInvoice
            key={selectedInvoice.id}
            template={standaloneTemplates[selectedInvoice.source_type]}
            initialInvoice={originalInvoice}
            backScreen="central-invoice-register"
            setActiveScreen={() => setReprintMode(null)}
          />
        </div>
      </div>
    );
  }

  if (
    reprintMode &&
    selectedInvoice?.source_type === "JOB_CARD" &&
    selectedInvoice?.record_classification === "CENTRAL_ISSUED" &&
    selectedInvoice?.invoice_number &&
    selectedInvoice?.issued_at &&
    selectedInvoice?.zatca_qr_payload
  ) {
    return (
      <div className="min-h-screen bg-slate-100 p-4">
        <div className="mx-auto mb-4 flex max-w-5xl items-center justify-between rounded-xl border bg-white p-4 print:hidden">
          <div>
            <h2 className="text-lg font-bold">
              Original Invoice - Read Only
            </h2>
            <p className="text-sm text-slate-500">
              {selectedInvoice.invoice_number}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setReprintMode(null)}
            className="rounded-lg border px-4 py-2 font-semibold"
          >
            Back to Register
          </button>
        </div>

        <OfficialJobInvoice
          invoice={selectedInvoice}
          isTaxInvoice={reprintMode === "tax"}
        />
      </div>
    );
  }

  return (
    <>
      <div className="border-b bg-white px-4 py-4 print:hidden">
        <div className="flex flex-wrap gap-3" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={registerScope === "official"}
            onClick={() => switchRegisterScope("official")}
            className={`rounded-lg px-5 py-3 text-sm font-semibold ${
              registerScope === "official"
                ? "bg-slate-900 text-white"
                : "border bg-white text-slate-700"
            }`}
          >
            Official Invoice Register
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={registerScope === "historical"}
            onClick={() => switchRegisterScope("historical")}
            className={`rounded-lg px-5 py-3 text-sm font-semibold ${
              registerScope === "historical"
                ? "bg-slate-900 text-white"
                : "border bg-white text-slate-700"
            }`}
          >
            Historical Archive
          </button>
        </div>

        <p className="mt-3 text-sm text-slate-500">
          {registerScope === "official"
            ? "Officially issued invoices only. Drafts are excluded."
            : "Preserved historical records. Issuance and VAT remain unconfirmed."}
        </p>
      </div>

    <div className="min-h-screen bg-slate-50 p-3 md:p-6">

      {/* Header */}

      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">

        <div className="flex items-center gap-3">

          <div className="rounded-xl bg-blue-600 p-3 text-white">
            <FileText size={26} />
          </div>

          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              Central Invoice Register
            </h1>

            <p className="text-sm text-slate-500">
              Unified invoice records and financial overview
            </p>
          </div>

        </div>

        <button
          type="button"
          disabled={loading}
          onClick={() => setRefreshKey((value) => value + 1)}
          className="flex items-center gap-2 rounded-lg border bg-white px-4 py-2 text-sm disabled:opacity-50"
        >
          <RefreshCw size={16} />
          Refresh
        </button>

      </div>

      {/* Financial summary */}

      <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">

        <SummaryCard
          label="Total Invoices"
          value={loading ? "..." : totals?.total_invoices ?? "-"}
        />

        <SummaryCard
          label="Total Invoice Value"
          value={loading ? "..." : totals ? money(totals.total_amount) : "-"}
          currency
        />

        <SummaryCard
          label="Known Taxable Amount"
          value={loading ? "..." : totals ? money(totals.known_taxable_amount) : "-"}
          currency
        />

        <SummaryCard
          label="Recorded VAT"
          value={loading ? "..." : totals ? money(totals.known_vat_amount) : "-"}
          currency
        />

      </div>

      {!loading && totals?.unknown_vat_invoices > 0 && (
        <div className="mb-5 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">

          <AlertTriangle size={20} className="shrink-0" />

          <div>
            <div className="font-semibold">
              Historical VAT Information Unavailable
            </div>

            <div>
              {totals.unknown_vat_invoices} invoices with a
              total value of SAR{" "}
              {money(totals.unknown_vat_invoice_value)}.
              These amounts are not classified as zero-rated sales.
            </div>
          </div>

        </div>
      )}

      {/* Filters */}

      <form
        onSubmit={applyFilters}
        className="mb-5 rounded-xl border bg-white p-4 shadow-sm"
      >

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">

          <label className="text-sm font-medium text-slate-600">
            Search

            <input
              className={inputClass + " mt-1"}
              placeholder="Invoice, customer, VAT..."
              maxLength={100}
              value={draftFilters.search}
              onChange={(e) => updateFilter("search", e.target.value)}
            />
          </label>

          <label className="text-sm font-medium text-slate-600">
            Invoice Type

            <select
              className={inputClass + " mt-1"}
              value={draftFilters.sourceType}
              onChange={(e) => updateFilter("sourceType", e.target.value)}
            >
              <option value="">All Types</option>

              {Object.entries(SOURCE_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}

            </select>
          </label>

          <label className="text-sm font-medium text-slate-600">
            Classification

            <select
              className={inputClass + " mt-1"}
              value={draftFilters.classification}
              onChange={(e) => updateFilter("classification", e.target.value)}
            >
              <option value="">All Classifications</option>

              {Object.entries(CLASS_LABELS)
                    .filter(([key]) =>
                      registerScope === "historical"
                        ? key === "HISTORICAL"
                        : key !== "HISTORICAL"
                    )
                    .map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}

            </select>
          </label>

          <label className="text-sm font-medium text-slate-600">
            Date From

            <input
              type="date"
              className={inputClass + " mt-1"}
              value={draftFilters.dateFrom}
              max={draftFilters.dateTo || undefined}
              onChange={(e) => updateFilter("dateFrom", e.target.value)}
            />
          </label>

          <label className="text-sm font-medium text-slate-600">
            Date To

            <input
              type="date"
              className={inputClass + " mt-1"}
              value={draftFilters.dateTo}
              min={draftFilters.dateFrom || undefined}
              onChange={(e) => updateFilter("dateTo", e.target.value)}
            />
          </label>

        </div>

        <div className="mt-4 flex flex-wrap gap-2">

          <button
            type="submit"
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2 text-sm font-medium text-white"
          >
            <Search size={16} />
            Apply Filters
          </button>

          <button
            type="button"
            onClick={resetFilters}
            className="rounded-lg border px-5 py-2 text-sm"
          >
            Reset
          </button>

        </div>

      </form>

      {/* Invoice records */}

      <div className="overflow-hidden rounded-xl border bg-white shadow-sm">

        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-4">

          <h2 className="font-semibold text-slate-800">
            Invoice Records ({totalRecords})
          </h2>

          <select
            aria-label="Records per page"
            className="rounded-lg border px-3 py-2 text-sm"
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
          >
            {[25, 50, 100, 200].map((size) => (
              <option key={size} value={size}>
                {size} per page
              </option>
            ))}
          </select>

        </div>

        {error && (
          <div className="p-5 text-center text-red-700">
            {error}
          </div>
        )}

        {loading && (
          <div className="p-10 text-center text-slate-500">
            Loading invoice records...
          </div>
        )}

        {!loading && !error && invoices.length === 0 && (
          <div className="p-10 text-center text-slate-500">
            No matching invoices found.
          </div>
        )}

        {!loading && !error && invoices.length > 0 && (
          <div className="overflow-x-auto">

            <table className="w-full min-w-[1100px] text-sm">

              <thead className="bg-slate-100 text-slate-700">

                <tr>
                  {[
                    "Invoice Number",
                    "Date",
                    "Invoice Type",
                    "Customer",
                    "Classification",
                    "Taxable (SAR)",
                    "VAT (SAR)",
                    "Total (SAR)",
                    "Action",
                  ].map((heading) => (
                    <th
                      key={heading}
                      className="whitespace-nowrap px-4 py-3 text-left font-semibold"
                    >
                      {heading}
                    </th>
                  ))}
                </tr>

              </thead>

              <tbody>

                {invoices.map((invoice) => (
                  <tr
                    key={invoice.id}
                    className="border-t hover:bg-blue-50"
                  >

                    <td className="whitespace-nowrap px-4 py-3 font-semibold text-blue-700">
                      {invoice.invoice_number}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3">
                      {invoice.invoice_date}
                    </td>

                    <td className="px-4 py-3">
                      {SOURCE_LABELS[invoice.source_type] || invoice.source_type}
                    </td>

                    <td className="px-4 py-3">
                      {invoice.customer_name || "-"}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3">
                      <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700">
                        {CLASS_LABELS[invoice.record_classification] || invoice.record_classification}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                      {money(invoice.taxable_amount)}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                      {money(invoice.vat_amount)}
                    </td>

                    <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums">
                      {money(invoice.total_amount)}
                    </td>

                    <td className="px-4 py-3">
                      <button
                        type="button"
                        disabled={detailLoading}
                        onClick={() => openInvoice(invoice.id)}
                        className="flex items-center gap-1 rounded-lg border border-blue-200 px-3 py-1.5 text-blue-700 disabled:opacity-50"
                      >
                        <Eye size={15} />
                        View
                      </button>
                    </td>

                  </tr>
                ))}

              </tbody>

            </table>

          </div>
        )}

        {/* Pagination */}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t p-4 text-sm">

          <div className="text-slate-600">
            Page {totalPages ? page : 0} of {totalPages}
          </div>

          <div className="flex gap-2">

            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((value) => value - 1)}
              className="flex items-center gap-1 rounded-lg border px-3 py-2 disabled:opacity-40"
            >
              <ChevronLeft size={16} />
              Previous
            </button>

            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((value) => value + 1)}
              className="flex items-center gap-1 rounded-lg border px-3 py-2 disabled:opacity-40"
            >
              Next
              <ChevronRight size={16} />
            </button>

          </div>

        </div>

      </div>

      {/* Read-only invoice detail */}

      {(detailLoading || detailError || selectedInvoice) && (

        <div
          role="dialog"
          aria-modal="true"
          aria-label="Invoice Details"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >

          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white p-6 shadow-xl">

            <div className="mb-5 flex items-center justify-between">

              <h2 className="text-xl font-bold">
                Invoice Details
              </h2>

              <button
                type="button"
                disabled={detailLoading}
                onClick={() => {
                  setSelectedInvoice(null);
                  setDetailError("");
                }}
                className="rounded-lg border px-4 py-2 text-sm disabled:opacity-50"
              >
                Close
              </button>

            </div>

            {detailLoading && <p>Loading invoice...</p>}

            {detailError && (
              <p className="text-red-700">{detailError}</p>
            )}

            {selectedInvoice?.source_type === "JOB_CARD" &&
             selectedInvoice?.record_classification === "CENTRAL_ISSUED" &&
             selectedInvoice?.invoice_number &&
             selectedInvoice?.issued_at &&
             selectedInvoice?.zatca_qr_payload && (
              <div className="mb-4 flex flex-wrap gap-3 print:hidden">

                <button
                  type="button"
                  onClick={() => setReprintMode("invoice")}
                  className="rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white"
                >
                  View Original Invoice
                </button>

                <button
                  type="button"
                  onClick={() => setReprintMode("tax")}
                  className="rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white"
                >
                  View Original Tax Invoice
                </button>

              </div>
            )}

            {canReprintStandalone && (
              <div className="mb-4 print:hidden">
                <button
                  type="button"
                  onClick={() => setReprintMode("standalone")}
                  className="rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white"
                >
                  View Original Invoice
                </button>
              </div>
            )}

            {canReprintQuotation && (
              <div className="mb-4 print:hidden">
                <button
                  type="button"
                  onClick={() => setReprintMode("quotation-normal")}
                  className="rounded-lg bg-blue-700 px-4 py-2 font-semibold text-white"
                >
                  View Original Invoice
                </button>
              </div>
            )}

            {canReprintQuotation && (
              <div className="mb-4 print:hidden">
                <button
                  type="button"
                  onClick={() => setReprintMode("quotation-tax")}
                  className="rounded-lg bg-emerald-700 px-4 py-2 font-semibold text-white"
                >
                  View Original Tax Invoice
                </button>
              </div>
            )}

            {selectedInvoice && (

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">

                {[
                  ["Invoice Number", selectedInvoice.invoice_number],
                  ["Invoice Date", selectedInvoice.invoice_date],
                  ["Invoice Type", SOURCE_LABELS[selectedInvoice.source_type]],
                  ["Classification", CLASS_LABELS[selectedInvoice.record_classification]],
                  ["Customer", selectedInvoice.customer_name],
                  ["Customer VAT", selectedInvoice.corrected_customer_vat_number || selectedInvoice.customer_vat_number],
                  ["Original Invoice", selectedInvoice.original_invoice_number],
                  ["Original Tax Invoice", selectedInvoice.original_tax_invoice_number],
                  ["Taxable Amount", money(selectedInvoice.taxable_amount)],
                  ["VAT Amount", money(selectedInvoice.vat_amount)],
                  ["Total Amount", money(selectedInvoice.total_amount)],
                  ["Stored QR", selectedInvoice.zatca_qr_payload ? "Available" : "Unavailable"],
                ].map(([label, value]) => (

                  <div key={label} className="rounded-lg border p-3">

                    <div className="text-xs text-slate-500">
                      {label}
                    </div>

                    <div className="mt-1 break-words font-semibold">
                      {value ?? "-"}
                    </div>

                  </div>

                ))}

              </div>

            )}

          </div>

        </div>

      )}

    </div>
  
    </>
  );
}

export default function CentralInvoiceRegister() {
  // CW_SALES_VAT_REPORT_NAV_V1

  const [showVatReport, setShowVatReport] = useState(false);

  if (showVatReport) {
    return (
      <>
        <div className="border-b bg-white p-4 print:hidden">
          <button
            type="button"
            onClick={() => setShowVatReport(false)}
            className="flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100"
          >
            <ArrowLeft size={16} />
            Back to Central Invoice Register
          </button>
        </div>

        <SalesVatReport />
      </>
    );
  }
  return (
    <>
      <div className="flex justify-end border-b bg-white px-4 py-3 print:hidden">
        <button
          type="button"
          onClick={() => setShowVatReport(true)}
          className="flex items-center gap-2 rounded-lg bg-teal-700 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-800"
        >
          <BarChart3 size={18} />
          Sales &amp; VAT Report
        </button>
      </div>

      <CentralInvoiceRegisterContent />
    </>
  );
}