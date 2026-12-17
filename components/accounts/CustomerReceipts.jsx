"use client";

import { useEffect, useState } from "react";

// CW_CUSTOMER_RECEIPTS_UI_V1
// CW_ADJUSTED_CUSTOMER_RECEIPTS_UI_V1

// CW_WALK_IN_RECEIPTS_UI_V1

function searchableMobile(value) {
  return String(value || "")
    .replace(/[٠-٩]/g, digit => "٠١٢٣٤٥٦٧٨٩".indexOf(digit))
    .replace(/[۰-۹]/g, digit => "۰۱۲۳۴۵۶۷۸۹".indexOf(digit))
    .replace(/\D/g, "")
    .replace(/^(00966|966|0)(?=5)/, "");
}

function customerLabel(row) {
  if (row.customer_scope === "INDIVIDUAL") {
    return `Walk-in Customer - ${row.walk_in_mobile}`;
  }

  if (row.customer_scope === "HISTORICAL") {
    return "Walk-in Customer - Mobile not recorded";
  }

  return row.customer_name || "";
}

const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).format(new Date());

const money = value =>
  value == null ? "Not verified" :
    Number(value).toLocaleString("en-SA", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });

const emptyReceipt = () => ({
  amount: "",
  paymentDate: today(),
  paymentMethod: "Bank Transfer",
  reference: ""
});

async function request(url, options) {
  const response = await fetch(url, {
    cache: "no-store",
    ...options
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error || "Request failed");
  }

  return data;
}

const inputClass =
  "w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900";

const buttonClass =
  "rounded-lg bg-blue-700 px-4 py-2 text-white disabled:opacity-50";

function ReceiptFields({ value, onChange, disabled }) {
  const update = (key, val) =>
    onChange({ ...value, [key]: val });

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
      <label>
        <span className="text-sm font-medium">Amount (SAR)</span>
        <input
          className={inputClass}
          type="number"
          min="0.01"
          step="0.01"
          value={value.amount}
          disabled={disabled}
          onChange={e => update("amount", e.target.value)}
        />
      </label>

      <label>
        <span className="text-sm font-medium">Payment Date</span>
        <input
          className={inputClass}
          type="date"
          max={today()}
          value={value.paymentDate}
          disabled={disabled}
          onChange={e => update("paymentDate", e.target.value)}
        />
      </label>

      <label>
        <span className="text-sm font-medium">Payment Method</span>
        <select
          className={inputClass}
          value={value.paymentMethod}
          disabled={disabled}
          onChange={e => update("paymentMethod", e.target.value)}
        >
          {["Cash", "Bank Transfer", "Card", "Online"].map(method => (
            <option key={method}>{method}</option>
          ))}
        </select>
      </label>

      <label>
        <span className="text-sm font-medium">Payment Reference</span>
        <input
          className={inputClass}
          maxLength={200}
          value={value.reference}
          disabled={disabled}
          onChange={e => update("reference", e.target.value)}
        />
      </label>
    </div>
  );
}

export default function CustomerReceipts() {
  const [invoices, setInvoices] = useState([]);
  const [search, setSearch] = useState("");
  const [customerScope, setCustomerScope] = useState("ALL");
  const [walkInCustomerId, setWalkInCustomerId] = useState("");
  const [invoiceId, setInvoiceId] = useState("");
  const [detail, setDetail] = useState(null);
  const [receipt, setReceipt] = useState(emptyReceipt);
  const [historical, setHistorical] = useState([]);
  const [notes, setNotes] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [reverseId, setReverseId] = useState("");
  const [reversalDate, setReversalDate] = useState(today);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function loadInvoices() {
    const data = await request("/api/customer-receipts");
    setInvoices(data.invoices || []);
  }

  useEffect(() => {
    loadInvoices().catch(e => setError(e.message));
  }, []);

  async function selectInvoice(id) {
    if (busy) return;

    setInvoiceId(id);
    setDetail(null);
    setError("");
    setMessage("");
    setReceipt(emptyReceipt());
    setHistorical([]);
    setNotes("");
    setConfirmed(false);
    setReverseId("");
    setReason("");
    setReversalDate(today());

    if (!id) return;

    setBusy(true);

    try {
      setDetail(await request(
        `/api/customer-receipts?invoiceId=${encodeURIComponent(id)}`
      ));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function submit(body, confirmation) {
    if (
      busy ||
      !invoiceId ||
      detail?.invoice?.invoice_register_id !== invoiceId
    ) return;

    if (!window.confirm(
      `${confirmation}\n\nInvoice: ${detail.invoice.invoice_number}\nCustomer: ${customerLabel(detail.invoice)}`
    )) return;

    setBusy(true);
    setError("");
    setMessage("");

    let committed = false;

    try {
      await request("/api/customer-receipts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...body, invoiceId })
      });

      committed = true;

      setReceipt(emptyReceipt());
      setHistorical([]);
      setNotes("");
      setConfirmed(false);
      setReverseId("");
      setReason("");

      setDetail(null);

      await loadInvoices();

      setDetail(await request(
        `/api/customer-receipts?invoiceId=${encodeURIComponent(invoiceId)}`
      ));

      setMessage("Transaction recorded successfully.");

    } catch (e) {
      setDetail(null);

      setError(committed
        ? "Transaction saved, but refresh failed. Reload before continuing."
        : `${e.message}. Reload and check transaction history before retrying.`
      );
    } finally {
      setBusy(false);
    }
  }

  const invoice = detail?.invoice;
  const transactions = detail?.transactions || [];

  const walkInProfiles = Array.from(
    new Map(
      invoices
        .filter(row =>
          row.customer_scope === "INDIVIDUAL" &&
          row.walk_in_customer_id
        )
        .map(row => [
          row.walk_in_customer_id,
          row
        ])
    ).values()
  ).sort((a, b) =>
    String(a.walk_in_number).localeCompare(
      String(b.walk_in_number)
    )
  );

  const query = search.trim().toLowerCase();

  const mobileQuery = /^[+\d٠-٩۰-۹\s()-]+$/.test(query)
    ? searchableMobile(query)
    : "";

  const filtered = invoices.filter(row => {
    if (
      customerScope !== "ALL" &&
      (customerScope === "WALK_IN"
        ? !["INDIVIDUAL", "HISTORICAL"].includes(row.customer_scope)
        : row.customer_scope !== customerScope)
    ) {
      return false;
    }

    if (
      walkInCustomerId &&
      row.walk_in_customer_id !== walkInCustomerId
    ) {
      return false;
    }

    return (
      `${row.invoice_number} ${customerLabel(row)} ${row.adjusted_payment_status}`
        .toLowerCase().includes(query) ||
      Boolean(
        mobileQuery &&
        searchableMobile(row.walk_in_mobile)
          .includes(mobileQuery)
      ) ||
      row.invoice_register_id === invoiceId
    );
  });

  const reversed = new Set(
    transactions.map(row => row.reversal_of).filter(Boolean)
  );

  const pending =
    invoice?.adjusted_payment_status === "RECONCILIATION_REQUIRED";

  const canPay =
    invoice?.reconciliation_status === "VERIFIED" &&
    ["Unpaid", "Partial"].includes(invoice?.adjusted_payment_status) &&
    Number(invoice?.adjusted_outstanding_balance) > 0;

  const historicalTotal = historical.reduce(
    (sum, row) => sum + Math.round(Number(row.amount || 0) * 100),
    0
  ) / 100;

  return (
    <div className="space-y-5 rounded-xl bg-white p-5 text-gray-900">

      <div>
        <h2 className="text-xl font-bold">
          Customer Receipts
        </h2>
        <p className="text-sm text-gray-500">
          Independent sales invoices, reconciliation and actual receipts.
        </p>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 p-3 text-red-800">
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-lg bg-green-50 p-3 text-green-800">
          {message}
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-2">

        <select
          className={inputClass}
          value={customerScope}
          disabled={busy}
          onChange={e => {
            setCustomerScope(e.target.value);
            setWalkInCustomerId("");
            setSearch("");
            selectInvoice("");
          }}
        >
          <option value="ALL">All Customers</option>
          <option value="REGISTERED">Registered Customers</option>
          <option value="WALK_IN">Walk-in Customer</option>
          {/* CW_SINGLE_WALK_IN_RECEIPTS_V2 */}
        </select>

        {customerScope === "WALK_IN" && (
          <select
            className={inputClass}
            value={walkInCustomerId}
            disabled={busy}
            onChange={e => {
              setWalkInCustomerId(e.target.value);
              setSearch("");
              selectInvoice("");
            }}
          >
            <option value="">All Mobile Numbers</option>

            {walkInProfiles.map(row => (
              <option
                key={row.walk_in_customer_id}
                value={row.walk_in_customer_id}
              >
                {row.walk_in_mobile}
              </option>
            ))}
          </select>
        )}

        <input
          className={inputClass}
          placeholder="Search invoice, customer, WI number or mobile"
          value={search}
          disabled={busy}
          onChange={e => {
            setSearch(e.target.value);
            selectInvoice("");
          }}
        />

        <select
          className={inputClass}
          value={invoiceId}
          disabled={busy}
          onChange={e => selectInvoice(e.target.value)}
        >
          <option value="">Select Sales Invoice</option>

          {filtered.map(row => (
            <option
              key={row.invoice_register_id}
              value={row.invoice_register_id}
            >
              {row.invoice_number} - {customerLabel(row)}
              {" - "}{row.adjusted_payment_status}
            </option>
          ))}
        </select>
      </div>

      <button
        className="rounded-lg border px-4 py-2"
        disabled={busy}
        onClick={() => selectInvoice(invoiceId)}
      >
        Reload Invoice
      </button>

      {busy && <p>Processing...</p>}

      {invoice && (
        <>
          <section className="rounded-xl border p-4">
            <h3 className="font-bold">{invoice.invoice_number}</h3>
            <p>{customerLabel(invoice)}</p>

            {invoice.customer_scope === "INDIVIDUAL" && (
              <div className="mt-2 rounded-lg border bg-gray-50 p-3 text-sm">
                <p>
                  Walk-in Number: <strong>{invoice.walk_in_number}</strong>
                </p>
                <p>
                  Mobile Number: <strong>{invoice.walk_in_mobile}</strong>
                </p>
              </div>
            )}

            {invoice.customer_scope === "HISTORICAL" && (
              <p className="mt-2 text-sm text-amber-700">
                Historical invoice without an individual Walk-in identity.
              </p>
            )}
            <p className="text-sm text-gray-500">
              Invoice Date: {invoice.invoice_date}
            </p>

            <div className="mt-4 grid gap-3 md:grid-cols-4">
              {[
                ["Original Invoice Total", money(invoice.invoice_total)],
                ["Issued Credit Notes", money(invoice.credited_total)],
                ["Adjusted Invoice Total", money(invoice.adjusted_invoice_total)],
                ["Net Received", money(invoice.net_received)],
                ["Adjusted Outstanding", money(invoice.adjusted_outstanding_balance)],
                ["Customer Credit Balance", money(invoice.customer_credit_balance)],
                ["Payment Status", invoice.adjusted_payment_status]
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg bg-gray-50 p-3">
                  <p className="text-sm text-gray-500">{label}</p>
                  <p className="break-words font-bold">{value}</p>
                </div>
              ))}
            </div>
          </section>

          {invoice.adjusted_payment_status ===
            "CUSTOMER_MAPPING_REQUIRED" && (
            <div className="rounded-lg bg-amber-50 p-4">
              Customer mapping must be resolved before recording receipts.
            </div>
          )}

          {pending && (
            <section className="space-y-4 rounded-xl border border-amber-300 p-4">
              <h3 className="font-bold">Historical Payment Reconciliation</h3>

              <p className="text-sm text-gray-600">
                Check actual bank, cash and payment records.
                Add every confirmed historical receipt.
                Leave the list empty only when no previous payment was received.
              </p>

              {historical.map((row, index) => (
                <div key={index} className="space-y-2 rounded-lg border p-3">
                  <ReceiptFields
                    value={row}
                    disabled={busy}
                    onChange={value => {
                      setHistorical(previous =>
                        previous.map((item, i) =>
                          i === index ? value : item
                        )
                      );
                      setConfirmed(false);
                    }}
                  />

                  <button
                    className="text-sm text-red-700"
                    disabled={busy}
                    onClick={() => {
                      setHistorical(previous =>
                        previous.filter((_, i) => i !== index)
                      );
                      setConfirmed(false);
                    }}
                  >
                    Remove Receipt
                  </button>
                </div>
              ))}

              <button
                className="rounded-lg border px-4 py-2"
                disabled={busy || historical.length >= 500}
                onClick={() => {
                  setHistorical(previous => [...previous, emptyReceipt()]);
                  setConfirmed(false);
                }}
              >
                + Add Historical Receipt
              </button>

              <p className="font-medium">
                Historical Receipts: SAR {money(historicalTotal)}
              </p>

              <p>
                Proposed Outstanding: SAR {
                  money(Number(invoice.adjusted_invoice_total) - historicalTotal)
                }
              </p>

              <textarea
                className={inputClass}
                rows={3}
                maxLength={2000}
                placeholder="Verification notes and supporting evidence references"
                value={notes}
                disabled={busy}
                onChange={e => {
                  setNotes(e.target.value);
                  setConfirmed(false);
                }}
              />

              <label className="flex items-start gap-2">
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={busy}
                  onChange={e => setConfirmed(e.target.checked)}
                />

                <span className="text-sm">
                  I confirm that actual historical payment records
                  have been checked and all previous receipts are included.
                  An empty list confirms no previous payments.
                </span>
              </label>

              <button
                className={buttonClass}
                disabled={
                  busy ||
                  !confirmed ||
                  notes.trim().length < 10 ||
                  historicalTotal > Number(invoice.invoice_total)
                }
                onClick={() => submit({
                  action: "reconcile",
                  notes,
                  receipts: historical,
                  confirmed
                }, "Confirm historical reconciliation and post all listed receipts?")}
              >
                Verify and Reconcile Invoice
              </button>
            </section>
          )}

          {canPay && (
            <section className="space-y-4 rounded-xl border p-4">
              <h3 className="font-bold">Record Customer Payment</h3>

              <ReceiptFields
                value={receipt}
                onChange={setReceipt}
                disabled={busy}
              />

              <div className="flex flex-wrap gap-3">
                <button
                  className="rounded-lg border px-4 py-2"
                  disabled={busy}
                  onClick={() => setReceipt(previous => ({
                    ...previous,
                    amount: Number(invoice.adjusted_outstanding_balance).toFixed(2)
                  }))}
                >
                  Fill Outstanding Amount
                </button>

                <button
                  className={buttonClass}
                  disabled={
                    busy ||
                    Number(receipt.amount) <= 0 ||
                    Number(receipt.amount) > Number(invoice.adjusted_outstanding_balance) ||
                    !receipt.reference.trim()
                  }
                  onClick={() => submit({
                    action: "payment",
                    ...receipt
                  }, `Confirm actual receipt of SAR ${money(receipt.amount)}?`)}
                >
                  Record Payment
                </button>
              </div>
            </section>
          )}

          <section className="space-y-3 rounded-xl border p-4">
            <h3 className="font-bold">Receipt History</h3>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead className="bg-gray-100">
                  <tr>
                    {["Date", "Type", "Method", "Reference",
                      "Debit", "Credit", "Action"].map(label => (
                      <th key={label} className="border p-2 text-left">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody>
                  {transactions.map(row => (
                    <tr key={row.id}>
                      <td className="border p-2">{row.transaction_date}</td>
                      <td className="border p-2">{row.transaction_type}</td>
                      <td className="border p-2">{row.payment_method}</td>
                      <td className="border p-2">
                        {row.payment_reference}
                        <p className="text-xs text-gray-500">
                          {row.description}
                        </p>
                      </td>
                      <td className="border p-2">{money(row.debit)}</td>
                      <td className="border p-2">{money(row.credit)}</td>
                      <td className="border p-2">
                        {row.transaction_type === "PAYMENT" &&
                          (reversed.has(row.id) ? "Reversed" : (
                            <button
                              className="text-red-700"
                              disabled={busy}
                              onClick={() => {
                                setReverseId(row.id);
                                setReason("");
                                setReversalDate(today());
                              }}
                            >
                              Reverse
                            </button>
                          ))}
                      </td>
                    </tr>
                  ))}

                  {!transactions.length && (
                    <tr>
                      <td colSpan={7} className="p-4 text-center text-gray-500">
                        No recorded receipts.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {reverseId && (
              <div className="space-y-3 rounded-lg border border-red-300 p-4">
                <h4 className="font-bold text-red-700">
                  Reverse Customer Receipt
                </h4>

                <input
                  type="date"
                  className={inputClass}
                  max={today()}
                  value={reversalDate}
                  disabled={busy}
                  onChange={e => setReversalDate(e.target.value)}
                />

                <textarea
                  className={inputClass}
                  placeholder="Reason for reversal"
                  maxLength={500}
                  value={reason}
                  disabled={busy}
                  onChange={e => setReason(e.target.value)}
                />

                <div className="flex gap-3">
                  <button
                    className="rounded-lg bg-red-700 px-4 py-2 text-white disabled:opacity-50"
                    disabled={busy || !reason.trim()}
                    onClick={() => submit({
                      action: "reverse",
                      receiptId: reverseId,
                      reversalDate,
                      reason
                    }, "Confirm full reversal of this receipt?")}
                  >
                    Confirm Reversal
                  </button>

                  <button
                    className="rounded-lg border px-4 py-2"
                    disabled={busy}
                    onClick={() => setReverseId("")}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}