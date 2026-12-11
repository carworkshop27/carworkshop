"use client";

import { useEffect, useState } from "react";

// CW_SUPPLIER_PAYMENT_UI_V1
// CW_ADJUSTED_SUPPLIER_PAYMENTS_UI_V1

const money = value =>
  value == null ? "Not verified" :
  Number(value).toLocaleString("en-SA", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

const field =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm";

export default function SupplierPayments({ purchase, onChanged }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(today);
  const [method, setMethod] = useState("Bank Transfer");
  const [reference, setReference] = useState("");

  const [reverseId, setReverseId] = useState("");
  const [reason, setReason] = useState("");
  const [reversalDate, setReversalDate] = useState(today);

  const load = async () => {
    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/purchases/payments?purchaseId=${encodeURIComponent(purchase.id)}`,
        { cache: "no-store" }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to load payments");
      }

      setData(result);

    } catch (err) {
      setData(null);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (purchase.supplier_id) load();
    else setLoading(false);
  }, [purchase.id]);

  const submit = async payload => {
    if (saving) return;

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const response = await fetch("/api/purchases/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Payment request failed");
      }

      setMessage(
        payload.action === "reverse"
          ? "Payment reversed successfully."
          : "Payment recorded successfully."
      );

      setAmount("");
      setReference("");
      setReverseId("");
      setReason("");

      await load();

      if (onChanged) await onChanged();

    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const recordPayment = event => {
    event.preventDefault();

    const value = Number(amount);

    if (
      !Number.isFinite(value) ||
      value <= 0 ||
      value > Number(data?.outstanding || 0) ||
      !reference.trim()
    ) {
      setError("Enter a valid payment amount and reference.");
      return;
    }

    if (!window.confirm(`Record supplier payment of SAR ${money(value)}?`)) {
      return;
    }

    submit({
      action: "payment",
      purchaseId: purchase.id,
      amount: value,
      paymentDate,
      paymentMethod: method,
      reference: reference.trim(),
    });
  };

  const reversePayment = event => {
    event.preventDefault();

    if (!reverseId || !reason.trim()) return;

    if (!window.confirm("Reverse this payment in full?")) return;

    submit({
      action: "reverse",
      paymentId: reverseId,
      reversalDate,
      reason: reason.trim(),
    });
  };

  if (!purchase.supplier_id) {
    return (
      <section className="rounded-xl border border-amber-200 bg-amber-50 p-4">
        <p className="text-sm font-bold text-amber-800">
          This purchase is not linked to a registered business partner.
        </p>
      </section>
    );
  }

  const transactions = data?.transactions || [];

  const blocked =
    data?.financialBalanceBlocked ||
    data?.historicalReconciliationRequired ||
    data?.creditNoteReconciliationRequired;

  const canPay =
    data &&
    !blocked &&
    data.outstanding !== null &&
    Number(data.outstanding) > 0;

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">

      <div className="flex items-center justify-between gap-3">
        <h3 className="text-lg font-black text-slate-900">
          Supplier Payments
        </h3>

        {data && (
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-black">
            {data.adjustedPaymentStatus}
          </span>
        )}
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {message && (
        <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">
          {message}
        </div>
      )}

      {loading && <p className="text-sm">Loading payment information...</p>}

      {!loading && !data && (
        <button
          type="button"
          onClick={load}
          className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-bold"
        >
          Reload Payment Information
        </button>
      )}

      {data && !loading && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-bold text-slate-500">
                Issued Credit Notes
              </p>
              <p className="mt-2 text-xl font-black">
                SAR {money(data.creditedTotal)}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-bold text-slate-500">
                Adjusted Invoice Total
              </p>
              <p className="mt-2 text-xl font-black">
                SAR {money(data.adjustedInvoiceTotal)}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-bold text-slate-500">
                Supplier Credit Balance
              </p>
              <p className="mt-2 text-xl font-black">
                SAR {money(data.supplierCreditBalance)}
              </p>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-xs font-bold text-slate-500">Original Invoice Total</p>
              <p className="mt-2 text-xl font-black">
                SAR {money(data.originalInvoiceTotal)}
              </p>
            </div>

            <div className="rounded-xl bg-emerald-50 p-4">
              <p className="text-xs font-bold text-emerald-700">Amount Paid</p>
              <p className="mt-2 text-xl font-black text-emerald-800">
                SAR {money(data.paidAmount)}
              </p>
            </div>

            <div className="rounded-xl bg-amber-50 p-4">
              <p className="text-xs font-bold text-amber-700">Adjusted Outstanding</p>
              <p className="mt-2 text-xl font-black text-amber-800">
                {data.outstanding === null
                  ? "Pending reconciliation"
                  : `SAR ${money(data.outstanding)}`}
              </p>
            </div>

          </div>

          {blocked && (
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
              Financial reconciliation is required before further payments.
            </p>
          )}

          {canPay && (
            <form onSubmit={recordPayment} className="space-y-3 rounded-xl border p-4">

              <h4 className="font-black text-slate-800">
                Record Supplier Payment
              </h4>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">

                <label className="space-y-1 text-xs font-bold">
                  Payment Amount (SAR)
                  <input
                    className={field}
                    type="number"
                    min="0.01"
                    max={data.outstanding}
                    step="0.01"
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                    required
                  />
                </label>

                <label className="space-y-1 text-xs font-bold">
                  Payment Date
                  <input
                    className={field}
                    type="date"
                    max={today()}
                    value={paymentDate}
                    onChange={e => setPaymentDate(e.target.value)}
                    required
                  />
                </label>

                <label className="space-y-1 text-xs font-bold">
                  Payment Method
                  <select
                    className={field}
                    value={method}
                    onChange={e => setMethod(e.target.value)}
                  >
                    <option>Bank Transfer</option>
                    <option>Cash</option>
                    <option>Card</option>
                  </select>
                </label>

                <label className="space-y-1 text-xs font-bold">
                  Payment Reference
                  <input
                    className={field}
                    value={reference}
                    onChange={e => setReference(e.target.value)}
                    maxLength={200}
                    placeholder="Receipt / bank reference"
                    required
                  />
                </label>

              </div>

              <div className="flex flex-wrap gap-2">

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setAmount(Number(data.outstanding).toFixed(2))}
                  className="rounded-lg bg-slate-100 px-4 py-2 text-sm font-bold"
                >
                  Pay Full Balance
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-emerald-600 px-5 py-2 text-sm font-bold text-white disabled:opacity-50"
                >
                  {saving ? "Processing..." : "Record Payment"}
                </button>

              </div>
            </form>
          )}

          <h4 className="font-black text-slate-800">Payment History</h4>

          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-left text-sm">

              <thead className="bg-slate-100 text-xs uppercase text-slate-600">
                <tr>
                  <th className="p-3">Date</th>
                  <th className="p-3">Transaction</th>
                  <th className="p-3">Description</th>
                  <th className="p-3 text-right">Debit</th>
                  <th className="p-3 text-right">Credit</th>
                  <th className="p-3">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y">

                {transactions.length === 0 && (
                  <tr>
                    <td colSpan={6} className="p-5 text-center text-slate-500">
                      No payments recorded.
                    </td>
                  </tr>
                )}

                {transactions.map(row => {
                  const reversed = transactions.some(
                    item =>
                      item.reference_key ===
                      `SUPPLIER_PAYMENT_REVERSAL:${row.id}`
                  );

                  return (
                    <tr key={row.id}>
                      <td className="p-3 whitespace-nowrap">
                        {row.transaction_date}
                      </td>
                      <td className="p-3 font-bold">
                        {row.transaction_type.replaceAll("_", " ")}
                      </td>
                      <td className="p-3">{row.description}</td>
                      <td className="p-3 text-right">{money(row.debit)}</td>
                      <td className="p-3 text-right">{money(row.credit)}</td>
                      <td className="p-3">
                        {row.transaction_type === "PAYMENT" && (
                          reversed ? (
                            <span className="text-xs text-slate-500">Reversed</span>
                          ) : !blocked && (
                            <button
                              type="button"
                              disabled={saving}
                              onClick={() => {
                                setReverseId(row.id);
                                setReason("");
                              }}
                              className="rounded-lg bg-red-50 px-3 py-1 text-xs font-bold text-red-700"
                            >
                              Reverse
                            </button>
                          )
                        )}
                      </td>
                    </tr>
                  );
                })}

              </tbody>
            </table>
          </div>

          {reverseId && !blocked && (
            <form
              onSubmit={reversePayment}
              className="space-y-3 rounded-xl border border-red-200 bg-red-50 p-4"
            >

              <h4 className="font-black text-red-800">Reverse Payment</h4>

              <label className="block text-xs font-bold">
                Reversal Date
                <input
                  type="date"
                  className={field}
                  value={reversalDate}
                  max={today()}
                  onChange={e => setReversalDate(e.target.value)}
                  required
                />
              </label>

              <label className="block text-xs font-bold">
                Reason for Reversal
                <textarea
                  className={field}
                  value={reason}
                  onChange={e => setReason(e.target.value)}
                  maxLength={500}
                  required
                />
              </label>

              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-50"
                >
                  Confirm Reversal
                </button>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setReverseId("")}
                  className="rounded-lg bg-white px-4 py-2 text-sm font-bold"
                >
                  Cancel
                </button>
              </div>

            </form>
          )}

        </>
      )}
    </section>
  );
}