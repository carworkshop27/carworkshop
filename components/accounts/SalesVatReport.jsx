"use client";

import React, { useEffect, useState } from "react";
import * as XLSX from "xlsx";
import { FileDown } from "lucide-react";
import {
  BarChart3,
  Search,
  RefreshCw,
  Printer,
  AlertTriangle,
} from "lucide-react";

// CW_SALES_VAT_REPORT_UI_V1

const SOURCE_TYPES = {
  JOB_CARD: "Job Card Invoice",
  QUOTATION: "Quotation Invoice",
  PROFESSIONAL: "Professional Sales Invoice",
  WORKSHOP: "Workshop Sales Invoice",
  PARTNER_WORKSHOP: "Partner Workshop Sales Invoice",
};

const MONTHS = [
  "January", "February", "March",
  "April", "May", "June",
  "July", "August", "September",
  "October", "November", "December",
];

function money(value) {
  if (value === null || value === undefined) {
    return "Unknown";
  }

  return Number(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function dateString(year, month, day) {
  return (
    String(year).padStart(4, "0") + "-" +
    String(month).padStart(2, "0") + "-" +
    String(day).padStart(2, "0")
  );
}

function lastDay(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function currentPeriod() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "numeric",
  }).formatToParts(new Date());

  const year = Number(
    parts.find((p) => p.type === "year").value
  );

  const month = Number(
    parts.find((p) => p.type === "month").value
  );

  return {
    year,
    month,
    quarter: Math.ceil(month / 3),
  };
}

function makeFilters() {
  const current = currentPeriod();

  return {
    mode: "QUARTER",
    year: current.year,
    month: current.month,
    quarter: current.quarter,
    groupBy: "MONTH",
    sourceType: "",
    dateFrom: dateString(current.year, 1, 1),
    dateTo: dateString(current.year, 12, 31),
  };
}

function resolveFilters(filters) {
  const year = Number(filters.year);
  let dateFrom = filters.dateFrom;
  let dateTo = filters.dateTo;

  if (filters.mode === "MONTH") {
    const month = Number(filters.month);

    dateFrom = dateString(year, month, 1);
    dateTo = dateString(
      year,
      month,
      lastDay(year, month)
    );
  }

  if (filters.mode === "QUARTER") {
    const first = (Number(filters.quarter) - 1) * 3 + 1;
    const last = first + 2;

    dateFrom = dateString(year, first, 1);
    dateTo = dateString(
      year,
      last,
      lastDay(year, last)
    );
  }

  if (filters.mode === "YEAR") {
    dateFrom = dateString(year, 1, 1);
    dateTo = dateString(year, 12, 31);
  }

  return {
    dateFrom,
    dateTo,
    groupBy: filters.groupBy,
    sourceType: filters.sourceType,
  };
}

const fieldClass =
  "w-full rounded-lg border border-slate-300 bg-white " +
  "px-3 py-2 text-sm text-slate-800";

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-slate-600">
        {label}
      </span>
      {children}
    </label>
  );
}

function SummaryCard({ label, value, currency }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="text-xs font-semibold text-slate-500">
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

function FinancialTable({
  title,
  rows,
  labelKey,
  labelHeading,
  totals,
}) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
      <h2 className="border-b p-4 text-base font-bold text-slate-900">
        {title}
      </h2>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[650px] text-sm">
          <thead className="bg-slate-100 text-slate-700">
            <tr>
              <th className="p-3 text-left">{labelHeading}</th>
              <th className="p-3 text-right">Invoices</th>
              <th className="p-3 text-right">Taxable (SAR)</th>
              <th className="p-3 text-right">VAT (SAR)</th>
              <th className="p-3 text-right">Total (SAR)</th>
            </tr>
          </thead>

          <tbody>
            {rows.map((row) => (
              <tr
                key={row[labelKey]}
                className="border-b border-slate-100"
              >
                <td className="p-3 font-medium">
                  {row[labelKey]}
                </td>

                <td className="p-3 text-right">
                  {row.invoice_count}
                </td>

                <td className="p-3 text-right">
                  {money(row.taxable_amount)}
                </td>

                <td className="p-3 text-right">
                  {money(row.vat_amount)}
                </td>

                <td className="p-3 text-right font-semibold">
                  {money(row.total_amount)}
                </td>
              </tr>
            ))}
          </tbody>

          <tfoot className="bg-slate-100 font-bold">
            <tr>
              <td className="p-3">Total</td>
              <td className="p-3 text-right">
                {totals.invoice_count}
              </td>
              <td className="p-3 text-right">
                {money(totals.taxable_amount)}
              </td>
              <td className="p-3 text-right">
                {money(totals.vat_amount)}
              </td>
              <td className="p-3 text-right">
                {money(totals.total_amount)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}

export default function SalesVatReport() {
  const [filters, setFilters] = useState(makeFilters);

  const [applied, setApplied] = useState(
    () => resolveFilters(makeFilters())
  );

  const [refreshKey, setRefreshKey] = useState(0);
  const [report, setReport] = useState(null);
  const [warnings, setWarnings] = useState([]);
  const [generatedAt, setGeneratedAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const yearNow = currentPeriod().year;

  const years = Array.from(
    { length: 16 },
    (_, i) => yearNow + 1 - i
  );

  function updateFilter(key, value) {
    setFilters((previous) => ({
      ...previous,
      [key]: value,
    }));
  }

  function applyFilters(event) {
    event.preventDefault();

    setReport(null);
    setLoading(true);
    setApplied(resolveFilters(filters));
  }

  function resetFilters() {
    const defaults = makeFilters();

    setFilters(defaults);
    setReport(null);
    setLoading(true);
    setApplied(resolveFilters(defaults));
  }

  useEffect(() => {
    const controller = new AbortController();

    async function loadReport() {
      setLoading(true);
      setError("");
      setReport(null);
      setWarnings([]);

      try {
        const params = new URLSearchParams();

        Object.entries(applied).forEach(([key, value]) => {
          if (value) params.set(key, value);
        });

        const response = await fetch(
          "/api/reports/sales-vat?" + params.toString(),
          {
            credentials: "same-origin",
            cache: "no-store",
            signal: controller.signal,
          }
        );

        const result = await response.json();

        if (!response.ok || !result.success || !result.report) {
          throw new Error(
            result.error || "Unable to load report."
          );
        }

        if (!controller.signal.aborted) {
          setReport(result.report);
          setWarnings(result.warnings || []);
          setGeneratedAt(result.generatedAt || "");
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message || "Report loading failed.");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadReport();

    return () => controller.abort();
  }, [applied, refreshKey]);

  const totals = report?.totals;

  // CW_SALES_VAT_EXCEL_EXPORT_V1

  function exportExcel() {
    if (!report || !totals || loading) return;

    try {
      const workbook = XLSX.utils.book_new();

      function numeric(value) {
        if (value === null || value === undefined) {
          return null;
        }

        const number = Number(value);
        return Number.isFinite(number) ? number : null;
      }

      function addSheet(name, rows, widths, moneyColumns = []) {
        const sheet = XLSX.utils.aoa_to_sheet(rows);

        sheet["!cols"] = widths.map((width) => ({
          wch: width,
        }));

        for (let row = 1; row < rows.length; row++) {
          for (const column of moneyColumns) {
            const address = XLSX.utils.encode_cell({
              r: row,
              c: column,
            });

            if (sheet[address]?.t === "n") {
              sheet[address].z = "#,##0.00";
            }
          }
        }

        XLSX.utils.book_append_sheet(
          workbook,
          sheet,
          name
        );
      }

      // Sheet 1: Financial summary.

      addSheet(
        "Summary",
        [
          ["Garage Talaa AlFakhir"],
          ["Sales and Output VAT Report"],
          ["Reporting From", report.date_from],
          ["Reporting To", report.date_to],
          ["Currency", "SAR"],
          [
            "Invoice Type",
            SOURCE_TYPES[report.source_type] || "All Types",
          ],
          [],
          ["Description", "Value"],
          ["Issued Invoices", numeric(totals.invoice_count)],
          ["Taxable Sales", numeric(totals.taxable_amount)],
          ["Output VAT", numeric(totals.vat_amount)],
          ["Gross Sales", numeric(totals.total_amount)],
          [],
          ["Legacy Issued Invoices", numeric(totals.legacy_invoice_count)],
          ["Centrally Issued Invoices", numeric(totals.central_invoice_count)],
          ["Incomplete Financial Records", numeric(totals.incomplete_financial_count)],
        ],
        [38, 35]
      );

      const summarySheet = workbook.Sheets["Summary"];

      ["B10", "B11", "B12"].forEach((address) => {
        if (summarySheet[address]?.t === "n") {
          summarySheet[address].z = "#,##0.00";
        }
      });

      // Sheet 2: Monthly / quarterly / annual breakdown.

      addSheet(
        "Period Breakdown",
        [
          [
            "Period",
            "Covered From",
            "Covered To",
            "Invoices",
            "Taxable SAR",
            "VAT SAR",
            "Total SAR",
          ],

          ...report.by_period.map((row) => [
            row.period_label,
            row.covered_from,
            row.covered_to,
            numeric(row.invoice_count),
            numeric(row.taxable_amount),
            numeric(row.vat_amount),
            numeric(row.total_amount),
          ]),

          [
            "TOTAL",
            "",
            "",
            numeric(totals.invoice_count),
            numeric(totals.taxable_amount),
            numeric(totals.vat_amount),
            numeric(totals.total_amount),
          ],
        ],
        [18, 18, 18, 14, 20, 20, 20],
        [4, 5, 6]
      );

      // Sheet 3: All five invoice sources.

      addSheet(
        "Invoice Types",
        [
          [
            "Invoice Type",
            "Invoices",
            "Taxable SAR",
            "VAT SAR",
            "Total SAR",
          ],

          ...report.by_source.map((row) => [
            row.source_label,
            numeric(row.invoice_count),
            numeric(row.taxable_amount),
            numeric(row.vat_amount),
            numeric(row.total_amount),
          ]),

          [
            "TOTAL",
            numeric(totals.invoice_count),
            numeric(totals.taxable_amount),
            numeric(totals.vat_amount),
            numeric(totals.total_amount),
          ],
        ],
        [38, 14, 20, 20, 20],
        [2, 3, 4]
      );

      // Sheet 4: Reporting information and limitations.

      addSheet(
        "Report Information",
        [
          ["Property", "Details"],
          ["Company", "Garage Talaa AlFakhir"],
          ["Report", "Sales and Output VAT"],
          ["Currency", "SAR"],
          ["Date From", report.date_from],
          ["Date To", report.date_to],
          ["Grouping", report.group_by],
          ["Generated At UTC", generatedAt],
          ["Data Source", "Central Official Invoice Register"],
          ["Draft Invoices", "Excluded"],
          ["Unconfirmed Historical Records", "Excluded"],
          ["Duplicate Tax Invoice Counting", "Excluded"],
          ["Purchase VAT", "Not included"],
          ["Deductible Input VAT", "Not included"],
          ["Report Limitation", "Not a complete VAT return"],
          [
            "Incomplete Financial Records",
            numeric(totals.incomplete_financial_count),
          ],
          ...warnings.map((warning) => [
            "Warning",
            warning,
          ]),
        ],
        [38, 95]
      );

      const filename =
        "Garage-Sales-VAT-" +
        report.date_from +
        "-to-" +
        report.date_to +
        "-" +
        (report.source_type || "ALL") +
        ".xlsx";

      XLSX.writeFile(workbook, filename);

    } catch (err) {
      console.error("Sales VAT Excel export error:", err);
      window.alert("Unable to export the Excel report.");
    }
  }

  const maxAmount = Math.max(
    1,
    ...(report?.by_period || []).map(
      (row) => Number(row.total_amount) || 0
    )
  );

  return (
    <div className="cw-sales-vat-report min-h-screen space-y-5 bg-slate-50 p-4 md:p-6">

      <style>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 10mm;
          }

          body * {
            visibility: hidden;
          }

          .cw-sales-vat-report,
          .cw-sales-vat-report * {
            visibility: visible;
          }

          .cw-sales-vat-report {
            position: absolute;
            top: 0;
            left: 0;
            width: 100%;
            min-height: 0;
            padding: 0;
            background: white;
          }

          .cw-sales-vat-report .print-hide {
            display: none !important;
          }

          .cw-sales-vat-report section {
            break-inside: avoid;
          }

          .cw-sales-vat-report table {
            min-width: 0 !important;
          }

          .cw-sales-vat-report .overflow-x-auto {
            overflow: visible !important;
          }
        }
      `}</style>

      {/* REPORT HEADER */}

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-teal-700 p-3 text-white print-hide">
            <BarChart3 size={24} />
          </div>

          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Sales &amp; VAT Report
            </h1>

            <p className="text-xs text-slate-500">
              Officially issued invoices only
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 print-hide">

          <button
            type="button"
            disabled={!report || loading}
            onClick={exportExcel}
            className="flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          >
            <FileDown size={15} />
            Export Excel
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={() => setRefreshKey((n) => n + 1)}
            className="flex items-center gap-2 rounded-lg border bg-white px-4 py-2 text-sm font-semibold disabled:opacity-50"
          >
            <RefreshCw size={15} />
            Refresh
          </button>

          <button
            type="button"
            disabled={!report || loading}
            onClick={() => window.print()}
            className="flex items-center gap-2 rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            <Printer size={15} />
            Print / PDF
          </button>
        </div>
      </div>

      {/* REPORT FILTERS */}

      <form
        onSubmit={applyFilters}
        className="print-hide space-y-4 rounded-xl border bg-white p-4 shadow-sm"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">

          <Field label="Report Period">
            <select
              className={fieldClass}
              value={filters.mode}
              onChange={(e) => updateFilter("mode", e.target.value)}
            >
              <option value="MONTH">Monthly</option>
              <option value="QUARTER">Quarterly</option>
              <option value="YEAR">Annual</option>
              <option value="CUSTOM">Custom Date Range</option>
            </select>
          </Field>

          {filters.mode !== "CUSTOM" && (
            <Field label="Year">
              <select
                className={fieldClass}
                value={filters.year}
                onChange={(e) => updateFilter("year", Number(e.target.value))}
              >
                {years.map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </Field>
          )}

          {filters.mode === "MONTH" && (
            <Field label="Month">
              <select
                className={fieldClass}
                value={filters.month}
                onChange={(e) => updateFilter("month", Number(e.target.value))}
              >
                {MONTHS.map((month, i) => (
                  <option key={month} value={i + 1}>
                    {month}
                  </option>
                ))}
              </select>
            </Field>
          )}

          {filters.mode === "QUARTER" && (
            <Field label="Quarter">
              <select
                className={fieldClass}
                value={filters.quarter}
                onChange={(e) => updateFilter("quarter", Number(e.target.value))}
              >
                <option value={1}>Q1 - Jan to Mar</option>
                <option value={2}>Q2 - Apr to Jun</option>
                <option value={3}>Q3 - Jul to Sep</option>
                <option value={4}>Q4 - Oct to Dec</option>
              </select>
            </Field>
          )}

          {filters.mode === "CUSTOM" && (
            <>
              <Field label="Date From">
                <input
                  type="date"
                  required
                  className={fieldClass}
                  value={filters.dateFrom}
                  onChange={(e) => updateFilter("dateFrom", e.target.value)}
                />
              </Field>

              <Field label="Date To">
                <input
                  type="date"
                  required
                  min={filters.dateFrom}
                  className={fieldClass}
                  value={filters.dateTo}
                  onChange={(e) => updateFilter("dateTo", e.target.value)}
                />
              </Field>
            </>
          )}

          <Field label="Invoice Type">
            <select
              className={fieldClass}
              value={filters.sourceType}
              onChange={(e) => updateFilter("sourceType", e.target.value)}
            >
              <option value="">All Invoice Types</option>

              {Object.entries(SOURCE_TYPES).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Breakdown By">
            <select
              className={fieldClass}
              value={filters.groupBy}
              onChange={(e) => updateFilter("groupBy", e.target.value)}
            >
              <option value="MONTH">Month</option>
              <option value="QUARTER">Quarter</option>
              <option value="YEAR">Year</option>
            </select>
          </Field>
        </div>

        <div className="flex gap-2">
          <button
            type="submit"
            disabled={loading}
            className="flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            <Search size={15} />
            Generate Report
          </button>

          <button
            type="button"
            onClick={resetFilters}
            className="rounded-lg border px-5 py-2 text-sm font-semibold"
          >
            Reset
          </button>
        </div>
      </form>

      {loading && (
        <div className="rounded-xl border bg-white p-10 text-center text-sm text-slate-500">
          Loading sales and VAT report...
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {!loading && report && totals && (
        <>
          <div className="rounded-xl border bg-white p-4 text-sm">
            <strong>Reporting period:</strong>{" "}
            {report.date_from} to {report.date_to}

            <span className="ml-4">
              <strong>Invoice type:</strong>{" "}
              {SOURCE_TYPES[report.source_type] || "All Types"}
            </span>
          </div>

          {warnings.map((warning, i) => (
            <div
              key={i}
              className="flex gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800"
            >
              <AlertTriangle size={20} />
              {warning}
            </div>
          ))}

          {/* FINANCIAL SUMMARY */}

          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <SummaryCard
              label="Issued Invoices"
              value={totals.invoice_count}
            />

            <SummaryCard
              label="Taxable Sales"
              value={money(totals.taxable_amount)}
              currency
            />

            <SummaryCard
              label="Output VAT"
              value={money(totals.vat_amount)}
              currency
            />

            <SummaryCard
              label="Gross Sales"
              value={money(totals.total_amount)}
              currency
            />
          </div>

          {/* SALES CHART */}

          <section className="rounded-xl border bg-white p-5 shadow-sm">
            <h2 className="mb-5 font-bold text-slate-900">
              Sales by Reporting Period
            </h2>

            <div className="mb-4 flex flex-wrap gap-5 text-xs text-slate-600">
              <span className="flex items-center gap-2">
                <span className="h-3 w-3 rounded bg-teal-600" />
                Taxable Sales
              </span>

              <span className="flex items-center gap-2">
                <span className="h-3 w-3 rounded bg-blue-400" />
                Output VAT
              </span>
            </div>

            <div className="space-y-4">
              {report.by_period.map((row) => (
                <div
                  key={row.period_start}
                  className="grid grid-cols-[85px_1fr_110px] items-center gap-3 text-xs"
                >
                  <div className="font-semibold text-slate-700">
                    {row.period_label}
                  </div>

                  <div className="flex h-6 overflow-hidden rounded bg-slate-100">
                    <div
                      className="bg-teal-600"
                      style={{
                        width:
                          (Number(row.taxable_amount) / maxAmount * 100) + "%",
                      }}
                    />

                    <div
                      className="bg-blue-400"
                      style={{
                        width:
                          (Number(row.vat_amount) / maxAmount * 100) + "%",
                      }}
                    />
                  </div>

                  <div className="text-right font-semibold">
                    {money(row.total_amount)}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* PERIOD AND INVOICE TYPE BREAKDOWN */}

          <FinancialTable
            title="Financial Breakdown by Period"
            rows={report.by_period}
            labelKey="period_label"
            labelHeading="Period"
            totals={totals}
          />

          <FinancialTable
            title="Financial Breakdown by Invoice Type"
            rows={report.by_source}
            labelKey="source_label"
            labelHeading="Invoice Type"
            totals={totals}
          />

          {/* REPORT FOOTER */}

          <div className="space-y-2 rounded-xl border bg-white p-4 text-xs text-slate-600">
            <div>
              Legacy issued invoices: {totals.legacy_invoice_count}
            </div>

            <div>
              Centrally issued invoices: {totals.central_invoice_count}
            </div>

            <div>
              Incomplete financial records: {totals.incomplete_financial_count}
            </div>

            <p className="border-t pt-3">
              This report represents recorded sales and output VAT.
              Drafts and unconfirmed historical records are excluded.
              Purchase VAT and deductible input VAT are not included.
              This is not a complete VAT return.
            </p>

            {generatedAt && (
              <div>
                Generated:{" "}
                {new Date(generatedAt).toLocaleString("en-GB", {
                  timeZone: "Asia/Riyadh",
                })}{" "}
                (Saudi Arabia)
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}