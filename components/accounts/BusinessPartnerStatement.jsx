"use client";

import { useEffect, useState } from "react";

// CW_BUSINESS_PARTNER_STATEMENT_UI_V1

const endpoint = "/api/business-partner-statement";

const money = value =>
  Number(value || 0).toLocaleString("en-SA", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const balance = value => {
  const n = Number(value || 0);

  return `${money(Math.abs(n))}${n > 0 ? " DR" : n < 0 ? " CR" : ""}`;
};

const modeNames = {
  COMBINED: "Combined",
  SALES: "Sales Only",
  PURCHASE: "Purchases Only",
};

const field =
  "w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm";

async function getData(url) {
  const response = await fetch(url, { cache: "no-store" });
  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.error || "Unable to load statement");
  }

  return result;
}

function SummaryCard({ label, value, color = "text-slate-900" }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-bold uppercase text-slate-500">
        {label}
      </p>
      <p className={`mt-2 text-xl font-black ${color}`}>
        {value}
      </p>
    </div>
  );
}

export default function BusinessPartnerStatement() {
  const [partners, setPartners] = useState([]);

  // CW_PARTNER_WALK_IN_UI_V1
  const [walkInProfiles, setWalkInProfiles] = useState([]);
  const [walkInCustomerId, setWalkInCustomerId] = useState("");
  const [partnerId, setPartnerId] = useState("");
  const [search, setSearch] = useState("");
  const [mode, setMode] = useState("COMBINED");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadingPartners, setLoadingPartners] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    getData(endpoint)
      .then(result => {
        if (active) {
          setPartners(result.partners || []);
          setWalkInProfiles(result.walkInProfiles || []);
        }
      })
      .catch(err => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoadingPartners(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const selectedPartner = partners.find(
    row => row.partner_id === partnerId
  );

  const isWalkIn = Boolean(selectedPartner?.is_walk_in);

  const mobileProfiles = walkInProfiles.filter(
    row => row.customer_id === partnerId
  );

  const filteredPartners = partners.filter(partner =>
    partner.partner_id === partnerId ||
    `${partner.partner_number} ${partner.partner_name}`
      .toLowerCase()
      .includes(search.trim().toLowerCase())
  );

  const loadStatement = async event => {
    event.preventDefault();

    if (!partnerId || loading) return;

    if (dateFrom && dateTo && dateFrom > dateTo) {
      setError("Date From cannot be after Date To.");
      return;
    }

    setLoading(true);
    setError("");
    setData(null);

    try {
      const params = new URLSearchParams({
        walkInCustomerId: isWalkIn ? walkInCustomerId : "",
        partnerId,
        mode,
        dateFrom,
        dateTo,
      });

      setData(await getData(`${endpoint}?${params}`));

    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const summary = data?.summary;
  const partner = data?.partner;

  const stale = data && (
    partnerId !== partner.id ||
    walkInCustomerId !== (data.filters.walkInCustomerId || "") ||
    mode !== data.filters.mode ||
    dateFrom !== data.filters.dateFrom ||
    dateTo !== data.filters.dateTo
  );

  // CW_PARTNER_EXCEL_EXPORT_V1

  const exportExcel = async () => {
    if (!data || stale || loading) return;

    setError("");

    try {
      const XLSX = await import("xlsx");

      const s = data.summary;
      const p = data.partner;
      const f = data.filters;

      const summaryRows = [
        ["BUSINESS PARTNER STATEMENT"],
        ["Currency", "SAR"],
        [],
        ["Partner Number", p.customer_number],
        ["Partner Name", p.partner_name],
        ["VAT Number", p.customer_vat || ""],
        [p.is_walk_in ? "Mobile Number" : "Phone",
          p.is_walk_in ? (p.walk_in_mobile || "All Mobile Numbers") : (p.phone || "")],
        ["Email", p.email || ""],
        ["Address", p.address || ""],
        ["City", p.city || ""],
        ["Statement Type", modeNames[f.mode]],
        ["Date From", f.dateFrom || "Beginning"],
        ["Date To", f.dateTo || "All recorded dates"],
        [],
        ["OVERALL FINANCIAL POSITION - BOTH ACCOUNTS"],
        ["Accounts Receivable", s.accounts_receivable],
        ["Accounts Payable", s.accounts_payable],
        ["Customer Advance", s.customer_advance],
        ["Supplier Advance", s.supplier_advance],
        [
          "Net Financial Position",
          Math.abs(s.net_financial_position),
          s.net_position_type
        ],
        [],
        ["SELECTED STATEMENT PERIOD"],
        [
          "Opening Balance",
          Math.abs(s.opening_balance),
          s.opening_balance_type
        ],
        ["Period Debit", s.total_debit],
        ["Period Credit", s.total_credit],
        [
          "Closing Balance",
          Math.abs(s.closing_balance),
          s.closing_balance_type
        ],
        ["Transaction Count", s.transaction_count],
        [],
        ["Net financial position is informational only."],
        ["Receivable and payable accounts remain independent."],
        ["Includes recorded sales receipts and posted sales credit-note entries."]
      ];

      const transactionRows = [
        [
          "Date",
          "Account",
          "Transaction Type",
          "Reference",
          "Description",
          "Debit (SAR)",
          "Credit (SAR)",
          "Balance (SAR)",
          "DR / CR"
        ],
        [
          f.dateFrom || "",
          "",
          "OPENING BALANCE",
          "",
          "",
          0,
          0,
          Math.abs(s.opening_balance),
          s.opening_balance_type
        ],

        ...data.transactions.map(row => [
          row.transaction_date,
          row.transaction_category === "SALES"
            ? "Sales"
            : "Purchases",
          String(row.transaction_type || "").replaceAll("_", " "),
          row.reference_no || "",
          row.description || "",
          Number(row.debit || 0),
          Number(row.credit || 0),
          Math.abs(Number(row.running_balance || 0)),
          row.balance_type
        ]),

        [
          f.dateTo || "",
          "",
          "CLOSING BALANCE",
          "",
          "Period Total",
          s.total_debit,
          s.total_credit,
          Math.abs(s.closing_balance),
          s.closing_balance_type
        ]
      ];

      const summarySheet =
        XLSX.utils.aoa_to_sheet(summaryRows);

      const transactionSheet =
        XLSX.utils.aoa_to_sheet(transactionRows);

      summarySheet["!cols"] = [
        { wch: 44 },
        { wch: 45 },
        { wch: 16 }
      ];

      transactionSheet["!cols"] = [
        { wch: 14 },
        { wch: 15 },
        { wch: 28 },
        { wch: 42 },
        { wch: 65 },
        { wch: 18 },
        { wch: 18 },
        { wch: 20 },
        { wch: 12 }
      ];

      transactionSheet["!autofilter"] = {
        ref: `A1:I${transactionRows.length - 1}`
      };

      const numberFormat = "#,##0.00";

      summaryRows.forEach((row, index) => {
        if (
          typeof row[1] === "number" &&
          row[0] !== "Transaction Count"
        ) {
          const cell = summarySheet[`B${index + 1}`];

          if (cell) cell.z = numberFormat;
        }
      });

      for (let row = 2; row <= transactionRows.length; row++) {
        for (const col of ["F", "G", "H"]) {
          const cell = transactionSheet[`${col}${row}`];

          if (cell && cell.t === "n") {
            cell.z = numberFormat;
          }
        }
      }

      const workbook = XLSX.utils.book_new();

      XLSX.utils.book_append_sheet(
        workbook,
        summarySheet,
        "Financial Summary"
      );

      XLSX.utils.book_append_sheet(
        workbook,
        transactionSheet,
        "Transaction Statement"
      );

      const safeNumber = String(p.customer_number || "PARTNER")
        .replace(/[^a-zA-Z0-9_-]/g, "_");

      const filename =
        `Business-Partner-${safeNumber}-${f.mode}-${f.dateFrom || "ALL"}-${f.dateTo || "ALL"}.xlsx`;

      XLSX.writeFile(workbook, filename);

    } catch (err) {
      console.error("Statement Excel export:", err);
      setError("Unable to export Excel statement.");
    }
  };

  // CW_PARTNER_PRINT_FIX_V2
  const printStatement = () => {
    if (!data || stale || loading) return;

    const statement = document.getElementById(
      "cw-partner-statement-print"
    );

    if (!statement) {
      setError("Statement is not available for printing.");
      return;
    }

    const printWindow = window.open(
      "",
      "_blank",
      "width=1200,height=900"
    );

    if (!printWindow) {
      setError("Please allow pop-ups to print the statement.");
      return;
    }

    const printDocument = printWindow.document;

    printDocument.open();
    printDocument.write(`
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8">
        <title>Business Partner Statement</title>
        <style>
          @page {
            size: A4 landscape;
            margin: 10mm;
          }

          * {
            box-sizing: border-box;
          }

          body {
            font-family: Arial, sans-serif;
            font-size: 11px;
            color: #0f172a;
            margin: 0;
            background: white;
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }

          h2 {
            font-size: 20px;
            margin: 0 0 12px;
          }

          h3 {
            font-size: 13px;
            margin: 0 0 10px;
          }

          p {
            margin: 4px 0;
          }

          .grid {
            display: grid;
            gap: 8px;
            grid-template-columns: repeat(2, 1fr);
          }

          .grid.md\\:grid-cols-3 {
            grid-template-columns: repeat(3, 1fr);
          }

          .grid.lg\\:grid-cols-4 {
            grid-template-columns: repeat(4, 1fr);
          }

          .border {
            border: 1px solid #cbd5e1;
          }

          .rounded-xl, .rounded-2xl {
            border-radius: 6px;
          }

          .p-4, .p-5 {
            padding: 10px;
          }

          .space-y-5 > * + * {
            margin-top: 12px;
          }

          .text-xl {
            font-size: 17px;
          }

          .text-xs {
            font-size: 10px;
          }

          .font-bold, .font-black {
            font-weight: bold;
          }

          .text-right {
            text-align: right;
          }

          .text-emerald-700 { color: #047857; }
          .text-red-700 { color: #b91c1c; }
          .text-blue-700 { color: #1d4ed8; }
          .text-violet-700 { color: #6d28d9; }

          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 10px;
          }

          th, td {
            border: 1px solid #cbd5e1;
            padding: 7px;
            text-align: left;
          }

          th {
            background: #1e293b;
            color: white;
          }

          td.text-right, th.text-right {
            text-align: right;
          }

          thead {
            display: table-header-group;
          }

          tr {
            break-inside: avoid;
          }

          tfoot {
            background: #f1f5f9;
            font-weight: bold;
          }

          .overflow-x-auto {
            overflow: visible;
          }

          .whitespace-nowrap {
            white-space: nowrap;
          }
        </style>
      </head>
      <body></body>
      </html>
    `);

    printDocument.close();

    const content = printDocument.importNode(
      statement,
      true
    );

    printDocument.body.appendChild(content);

    printWindow.onafterprint = () => {
      printWindow.close();
    };

    printWindow.focus();

    printWindow.setTimeout(() => {
      printWindow.print();
    }, 300);
  };

  return (
    <div className="space-y-5">

      <style jsx global>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 10mm;
          }

          body:has(#cw-partner-statement-print) * {
            visibility: hidden !important;
          }

          #cw-partner-statement-print,
          #cw-partner-statement-print * {
            visibility: visible !important;
          }

          #cw-partner-statement-print {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            background: white !important;
          }

          #cw-partner-statement-print table {
            width: 100% !important;
          }

          #cw-partner-statement-print thead {
            display: table-header-group;
          }

          #cw-partner-statement-print tr {
            break-inside: avoid;
          }

          #cw-partner-statement-print .overflow-x-auto {
            overflow: visible !important;
          }

          .cw-no-print {
            display: none !important;
          }
        }
      `}</style>

      <div className="cw-no-print rounded-2xl border border-slate-200 bg-white p-5">

        <h2 className="text-2xl font-black text-slate-900">
          Business Partner Statement
        </h2>

        <p className="mt-1 text-sm text-slate-500">
          Sales, purchases and independent financial balances.
        </p>

        <form onSubmit={loadStatement} className="mt-5 space-y-4">

          <fieldset disabled={loading} className="space-y-4">

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">

              <label className="space-y-1 text-xs font-bold text-slate-600">
                Search Business Partner

                <input
                  className={field}
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Partner number or name"
                />
              </label>

              <label className="space-y-1 text-xs font-bold text-slate-600">
                Business Partner

                <select
                  className={field}
                  value={partnerId}
                  onChange={e => {
                    setPartnerId(e.target.value);
                    setWalkInCustomerId("");
                    setData(null);
                  }}
                  required
                >
                  <option value="">
                    {loadingPartners ? "Loading..." : "Select Business Partner"}
                  </option>

                  {filteredPartners.map(p => (
                    <option key={p.partner_id} value={p.partner_id}>
                      {p.partner_number} - {p.partner_name}
                      {p.is_customer && p.is_supplier
                        ? " (Customer & Supplier)"
                        : p.is_supplier
                          ? " (Supplier)"
                          : p.is_customer
                            ? " (Customer)"
                            : " (Unclassified)"}
                    </option>
                  ))}
                </select>
              </label>

            </div>

            {isWalkIn && (
              <label className="block space-y-1 text-xs font-bold text-slate-600">
                Walk-in Mobile Number

                <select
                  className={field}
                  value={walkInCustomerId}
                  onChange={e => {
                    setWalkInCustomerId(e.target.value);
                    setData(null);
                  }}
                >
                  <option value="">All Mobile Numbers</option>

                  {mobileProfiles.map(profile => (
                    <option key={profile.id} value={profile.id}>
                      {profile.mobile_number}
                    </option>
                  ))}
                </select>

                <span className="block font-normal text-slate-500">
                  {walkInCustomerId
                    ? "Selected mobile number financial history."
                    : "Complete Walk-in Customer financial history."}
                </span>
              </label>
            )}

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">

              <label className="space-y-1 text-xs font-bold text-slate-600">
                Statement Type

                <select
                  className={field}
                  value={mode}
                  onChange={e => setMode(e.target.value)}
                >
                  <option value="COMBINED">Combined</option>
                  <option value="SALES">Sales Only</option>
                  <option value="PURCHASE">Purchases Only</option>
                </select>
              </label>

              <label className="space-y-1 text-xs font-bold text-slate-600">
                Date From

                <input
                  type="date"
                  className={field}
                  value={dateFrom}
                  onChange={e => setDateFrom(e.target.value)}
                />
              </label>

              <label className="space-y-1 text-xs font-bold text-slate-600">
                Date To

                <input
                  type="date"
                  className={field}
                  value={dateTo}
                  onChange={e => setDateTo(e.target.value)}
                />
              </label>

            </div>

            <div className="flex flex-wrap gap-3">

              <button
                type="submit"
                disabled={!partnerId || loading}
                className="rounded-xl bg-violet-600 px-6 py-3 text-sm font-black text-white disabled:opacity-50"
              >
                {loading ? "Loading Statement..." : "Generate Statement"}
              </button>

              <button
                type="button"
                disabled={!data || stale || loading}
                onClick={printStatement}
                className="rounded-xl bg-slate-800 px-6 py-3 text-sm font-black text-white disabled:opacity-50"
              >
                Print / Save PDF
              </button>

              <button
                type="button"
                disabled={!data || stale || loading}
                onClick={exportExcel}
                className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-black text-white disabled:opacity-50"
              >
                Export Excel
              </button>


            </div>

          </fieldset>

        </form>

        {error && (
          <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm font-bold text-red-700">
            {error}
          </p>
        )}

        {stale && (
          <p className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800">
            Filters changed. Generate the statement again.
          </p>
        )}

      </div>

      {data && !stale && (
        <div id="cw-partner-statement-print" className="space-y-5">

          <div className="rounded-2xl border bg-white p-5">

            <h2 className="text-2xl font-black text-slate-900">
              Business Partner Statement
            </h2>

            <div className="mt-4 grid grid-cols-1 gap-3 text-sm md:grid-cols-2">

              <div>
                <p><strong>Partner:</strong> {partner.partner_name}</p>
                <p><strong>Partner Number:</strong> {partner.customer_number}</p>
                <p><strong>VAT Number:</strong> {partner.customer_vat || "-"}</p>
                <p>
                  <strong>{partner.is_walk_in ? "Mobile Number:" : "Phone:"}</strong>
                  {" "}
                  {partner.is_walk_in
                    ? (partner.walk_in_mobile || "All Mobile Numbers")
                    : (partner.phone || "-")}
                </p>
                <p><strong>Email:</strong> {partner.email || "-"}</p>
              </div>

              <div>
                <p><strong>Statement:</strong> {modeNames[data.filters.mode]}</p>
                <p><strong>From:</strong> {data.filters.dateFrom || "Beginning"}</p>
                <p><strong>To:</strong> {data.filters.dateTo || "All recorded dates"}</p>
                <p><strong>Currency:</strong> SAR</p>
                <p><strong>Transactions:</strong> {summary.transaction_count}</p>
              </div>

            </div>

          </div>

          <div className="rounded-2xl border bg-slate-50 p-4">

            <h3 className="mb-3 text-sm font-black text-slate-700">
              Overall Financial Position
              {data.filters.dateTo ? ` as of ${data.filters.dateTo}` : ""}
              {" - Both Accounts"}
            </h3>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">

              <SummaryCard
                label="Accounts Receivable"
                value={money(summary.accounts_receivable)}
                color="text-emerald-700"
              />

              <SummaryCard
                label="Accounts Payable"
                value={money(summary.accounts_payable)}
                color="text-red-700"
              />

              <SummaryCard
                label="Net Financial Position"
                value={balance(summary.net_financial_position)}
                color="text-violet-700"
              />

              <SummaryCard
                label="Customer Advance"
                value={money(summary.customer_advance)}
              />

              <SummaryCard
                label="Supplier Advance"
                value={money(summary.supplier_advance)}
              />

            </div>

            <p className="mt-3 text-xs text-slate-600">
              Net financial position is informational only.
              Receivable and payable accounts remain independent.
            </p>

          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">

            <SummaryCard
              label="Opening Balance"
              value={balance(summary.opening_balance)}
            />

            <SummaryCard
              label="Period Debit"
              value={money(summary.total_debit)}
            />

            <SummaryCard
              label="Period Credit"
              value={money(summary.total_credit)}
            />

            <SummaryCard
              label="Closing Balance"
              value={balance(summary.closing_balance)}
              color="text-blue-700"
            />

          </div>

          <div className="overflow-x-auto rounded-2xl border bg-white">

            <table className="w-full text-left text-xs">

              <thead className="bg-slate-800 text-white">
                <tr>
                  <th className="p-3">Date</th>
                  <th className="p-3">Account</th>
                  <th className="p-3">Transaction</th>
                  <th className="p-3">Reference</th>
                  <th className="p-3">Description</th>
                  <th className="p-3 text-right">Debit</th>
                  <th className="p-3 text-right">Credit</th>
                  <th className="p-3 text-right">Balance</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200">

                <tr className="bg-slate-100 font-bold">
                  <td colSpan={5} className="p-3">Opening Balance</td>
                  <td className="p-3 text-right">-</td>
                  <td className="p-3 text-right">-</td>
                  <td className="p-3 text-right whitespace-nowrap">
                    {balance(summary.opening_balance)}
                  </td>
                </tr>

                {data.transactions.map((row, index) => (
                  <tr
                    key={`${row.transaction_category}-${row.id}-${index}`}
                    className="hover:bg-slate-50"
                  >

                    <td className="p-3 whitespace-nowrap">
                      {row.transaction_date}
                    </td>

                    <td className="p-3">
                      {row.transaction_category === "SALES"
                        ? "Sales"
                        : "Purchases"}
                    </td>

                    <td className="p-3 font-bold">
                      {String(row.transaction_type || "").replaceAll("_", " ")}
                    </td>

                    <td className="p-3 break-all">
                      {row.reference_no || "-"}
                    </td>

                    <td className="p-3">
                      {row.description || "-"}
                    </td>

                    <td className="p-3 text-right">
                      {money(row.debit)}
                    </td>

                    <td className="p-3 text-right">
                      {money(row.credit)}
                    </td>

                    <td className="p-3 text-right font-bold whitespace-nowrap">
                      {balance(row.running_balance)}
                    </td>

                  </tr>
                ))}

                {data.transactions.length === 0 && (
                  <tr>
                    <td colSpan={8} className="p-6 text-center text-slate-500">
                      No transactions within the selected period.
                    </td>
                  </tr>
                )}

              </tbody>

              <tfoot className="bg-slate-100 font-black">
                <tr>
                  <td colSpan={5} className="p-3">Period Total / Closing Balance</td>
                  <td className="p-3 text-right">{money(summary.total_debit)}</td>
                  <td className="p-3 text-right">{money(summary.total_credit)}</td>
                  <td className="p-3 text-right whitespace-nowrap">
                    {balance(summary.closing_balance)}
                  </td>
                </tr>
              </tfoot>

            </table>

          </div>

          <p className="text-xs text-slate-500">
            Based on recorded ledger transactions.
            Includes recorded sales receipts and posted sales credit-note entries.
          </p>

        </div>
      )}

    </div>
  );
}