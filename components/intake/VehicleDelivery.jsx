"use client";

import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Search,
  CarFront,
  Printer,
  CheckCircle2,
  ClipboardList
} from "lucide-react";

// CW_VEHICLE_DELIVERY_UI_V1

const API = "/api/vehicle-delivery";

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500";

const money = (value) =>
  value == null || value === ""
    ? "-"
    : Number(value).toLocaleString("en-SA", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }) + " SAR";

function Field({ label, arabic, value }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
      <div className="flex justify-between gap-2 text-xs font-bold text-slate-500">
        <span>{label}</span>
        <span lang="ar" dir="rtl">{arabic}</span>
      </div>
      <div className="mt-2 break-words font-semibold text-slate-900">
        {value ?? "-"}
      </div>
    </div>
  );
}

function Section({ title, arabic, children }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="mb-4 flex justify-between gap-3 border-b border-slate-200 pb-3">
        <h2 className="font-black text-slate-800">{title}</h2>
        <h2 lang="ar" dir="rtl" className="font-bold text-slate-800">
          {arabic}
        </h2>
      </div>
      {children}
    </section>
  );
}

async function request(url, options = {}) {
  const response = await fetch(url, {
    cache: "no-store",
    ...options
  });

  const data = await response.json();

  if (!response.ok || !data.success) {
    throw new Error(data.error || "Request failed.");
  }

  return data;
}

export default function VehicleDelivery({
  setActiveScreen,
  recordsMode = false
}) {
  const [jobId, setJobId] = useState("");
  const [job, setJob] = useState(null);
  const [delivery, setDelivery] = useState(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("");

  // CW_DELIVERY_PAYMENT_UI_V1
  const [received, setReceived] = useState("0");
  const [comments, setComments] = useState("");
  const [records, setRecords] = useState([]);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!recordsMode) return;

    let cancelled = false;

    request(API)
      .then((data) => {
        if (!cancelled) setRecords(data.deliveries || []);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [recordsMode]);

  async function loadJob(event) {
    event?.preventDefault();

    if (!jobId.trim() || busy) return;

    setBusy(true);
    setError("");
    setJob(null);
    setDelivery(null);
    setAmount(""); setReceived("0");
    setMethod("");
    setComments("");

    try {
      const data = await request(
        API + "?jobId=" + encodeURIComponent(jobId.trim())
      );

      setJob(data.job);
      setDelivery(data.delivery);

      setAmount(
        data.finalDeliveryAmount == null
          ? ""
          : String(data.finalDeliveryAmount)
      );

      const originalMethod = data.job.payment_status;

      const matchedMethod = ["Credit", "Cash", "Online"].find(
        (item) =>
          item.toLowerCase() ===
          String(originalMethod || "").trim().toLowerCase()
      );

      setMethod(
        data.delivery?.payment_method || matchedMethod || ""
      );

      setComments(data.delivery?.comments || ""); setReceived(String(data.delivery?.amount_received ?? "0"));

    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelivery() {
    if (!job || delivery || busy) return;

    setError("");

    if (!/^\d{1,12}(\.\d{1,2})?$/.test(amount.trim())) {
      setError("Please enter a valid final amount.");
      return;
    }

    if (!method) {
      setError("Please select a payment method.");
      return;
    }

    if (!/^\d{1,12}(\.\d{1,2})?$/.test(received.trim())) {
      setError("Please enter a valid received amount.");
      return;
    }

    if (method === "Credit" && Number(received) > 0) {
      setError("Select Cash or Online when recording a payment.");
      return;
    }

    if (!window.confirm(
      "Confirm vehicle delivery for " + job.id +
      "\nFinal amount: " + money(amount) +
      "\nPayment method: " + method + "\nAmount received: " + money(received)
    )) return;

    setBusy(true);

    try {
      const data = await request(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobId: job.id,
          finalDeliveryAmount: amount,
          paymentMethod: method, amountReceived: received,
          comments
        })
      });

      setDelivery(data.delivery);

    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function openRecord(record) {
    setJob(null);
    setDelivery(record);
    setAmount(String(record.final_delivery_amount));
    setMethod(record.payment_method); setReceived(String(record.amount_received ?? "0"));
    setComments(record.comments || "");
    setError("");
  }

  const visibleRecords = records.filter((record) =>
    [
      record.job_id,
      record.customer_name,
      record.plate_number,
      record.vehicle_make,
      record.vehicle_model,
      record.payment_method
    ].join(" ").toLowerCase().includes(filter.toLowerCase())
  );

  const details = delivery || (job ? {
    job_id: job.id,
    customer_name: job.owner,
    customer_phone: job.phone,
    customer_email: job.email,
    company_name: job.company,
    vehicle_make: job.make,
    vehicle_model: job.model,
    vehicle_year: job.year,
    vehicle_color: job.color,
    plate_number: job.plate,
    intake_date: job.intake_date,
    intake_time: job.intake_time,
    original_intake_amount: job.approximate_cost
  } : null);

  return (
    <div className="min-h-screen bg-slate-100 p-4 md:p-6">

      <style>{`
        @media print {
          @page {
            size: A4 portrait;
            margin: 12mm;
          }

          body * {
            visibility: hidden !important;
          }

          #cw-delivery-print,
          #cw-delivery-print * {
            visibility: visible !important;
          }

          #cw-delivery-print {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            max-width: none !important;
            margin: 0 !important;
            padding: 0 !important;
            background: white !important;
            box-shadow: none !important;
            color: black !important;
          }

          .cw-delivery-no-print,
          .cw-delivery-no-print * {
            display: none !important;
          }

          #cw-delivery-print section {
            break-inside: avoid;
          }
        }
      `}</style>

      <div className="cw-delivery-no-print mb-6 flex flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-4">
        <button
          onClick={() => setActiveScreen("workshop-intake")}
          className="flex items-center gap-2 rounded-xl border bg-white px-4 py-3 font-bold"
        >
          <ArrowLeft size={18} />
          Back to In-Take
        </button>

        <button
          onClick={() => setActiveScreen(
            recordsMode ? "vehicle-delivery" : "vehicle-delivery-records"
          )}
          className="flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-3 font-bold text-white"
        >
          <ClipboardList size={18} />
          {recordsMode ? "New Delivery" : "Delivery Records"}
        </button>
      </div>

      <div className="cw-delivery-no-print mb-5">
        <h1 className="flex items-center gap-3 text-3xl font-black text-slate-900">
          <CarFront size={30} />
          {recordsMode ? "Delivery Records" : "Vehicle Delivery"}
        </h1>

        <p lang="ar" className="mt-1 text-2xl font-bold text-slate-600">
          {recordsMode ? "سجلات تسليم المركبات" : "تسليم المركبة"}
        </p>
      </div>

      {!recordsMode && (
        <form
          onSubmit={loadJob}
          className="cw-delivery-no-print mb-5 flex flex-wrap gap-3 rounded-xl border bg-white p-4"
        >
          <input
            className={inputClass + " flex-1"}
            value={jobId}
            onChange={(e) => setJobId(e.target.value)}
            placeholder="Enter Job Card Number"
            required
          />

          <button
            disabled={busy}
            className="flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-3 font-bold text-white disabled:opacity-50"
          >
            <Search size={18} />
            {busy ? "Please wait..." : "Search Job Card"}
          </button>
        </form>
      )}

      {error && (
        <div role="alert" className="cw-delivery-no-print mb-4 rounded-lg border border-red-200 bg-red-50 p-4 text-red-700">
          {error}
        </div>
      )}

      {recordsMode && !delivery && (
        <div className="cw-delivery-no-print rounded-xl border bg-white p-5">
          <input
            className={inputClass}
            placeholder="Search Job Card, customer, vehicle or plate..."
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-100">
                <tr>
                  {[
                    "Job Card",
                    "Customer",
                    "Plate",
                    "Delivery Date",
                    "Final Amount",
                    "Payment",
                    "Action"
                  ].map((heading) => (
                    <th key={heading} className="p-3">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {visibleRecords.map((record) => (
                  <tr key={record.id} className="border-b">
                    <td className="p-3 font-bold">{record.job_id}</td>
                    <td className="p-3">{record.customer_name}</td>
                    <td className="p-3">{record.plate_number}</td>
                    <td className="p-3">{record.delivery_date}</td>
                    <td className="p-3">{money(record.final_delivery_amount)}</td>
                    <td className="p-3">{record.payment_method}</td>
                    <td className="p-3">
                      <button
                        onClick={() => openRecord(record)}
                        className="rounded-lg bg-blue-50 px-3 py-2 font-bold text-blue-700"
                      >
                        View / Print
                      </button>
                    </td>
                  </tr>
                ))}

                {!visibleRecords.length && (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-500">
                      No Delivery Notes found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {details && (
        <section className="cw-delivery-no-print mx-auto mb-4 max-w-5xl rounded-xl border border-blue-200 bg-white p-5">

          <h2 className="mb-4 text-lg font-black text-slate-800">
            Payment Collection
          </h2>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">

            <div>
              <label className="mb-2 block text-sm font-bold">
                Actual Amount Received (SAR)
              </label>

              <input
                type="number"
                min="0"
                step="0.01"
                className={inputClass}
                value={received}
                disabled={Boolean(delivery) || busy}
                onChange={(e) => setReceived(e.target.value)}
              />
            </div>

            <div className="rounded-lg border bg-slate-50 p-4">
              <p className="text-sm font-bold text-slate-500">
                Payment Received at Delivery
              </p>
              <p className="mt-2 text-xl font-black text-green-700">
                {delivery && delivery.amount_received == null
                  ? "Not recorded"
                  : money(received)}
              </p>
            </div>

          </div>

          <p className="mt-3 text-xs text-slate-500">
            Enter only the actual payment received now.
            For unpaid credit deliveries, enter zero.
            Previous payments are maintained in the customer ledger.
          </p>

        </section>
      )}

      {details && (
        <>
          <div
            id="cw-delivery-print"
            className="mx-auto max-w-5xl space-y-4 rounded-2xl bg-white p-5 shadow-sm md:p-8"
          >
            <header className="border-b-2 border-slate-800 pb-5 text-center">
              <h1 className="text-3xl font-black text-slate-900">
                VEHICLE DELIVERY NOTE
              </h1>
              <h2 lang="ar" dir="rtl" className="mt-2 text-3xl font-bold">
                سند تسليم المركبة
              </h2>

              <div className="mt-3 font-bold text-slate-600">
                Job Card: {details.job_id}
              </div>

              {delivery && (
                <div className="cw-delivery-no-print mt-3 flex items-center justify-center gap-2 font-bold text-green-700">
                  <CheckCircle2 size={20} />
                  Delivery Confirmed
                </div>
              )}
            </header>

            <div className="grid grid-cols-2 gap-3">
              <Field
                label="Intake Date"
                arabic="تاريخ الاستلام"
                value={details.intake_date}
              />

              <Field
                label="Delivery Date / Time"
                arabic="تاريخ ووقت التسليم"
                value={delivery
                  ? delivery.delivery_date + " " +
                    String(delivery.delivery_time || "").slice(0, 5)
                  : "On confirmation"}
              />
            </div>

            <Section title="Customer Information" arabic="بيانات العميل">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Customer Name" arabic="اسم العميل" value={details.customer_name} />
                <Field label="Phone" arabic="رقم الهاتف" value={details.customer_phone} />
                <Field label="Company" arabic="الشركة" value={details.company_name} />
                <Field label="Email" arabic="البريد الإلكتروني" value={details.customer_email} />
              </div>
            </Section>

            <Section title="Vehicle Information" arabic="بيانات المركبة">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                <Field label="Make" arabic="الشركة المصنعة" value={details.vehicle_make} />
                <Field label="Model" arabic="الموديل" value={details.vehicle_model} />
                <Field label="Plate Number" arabic="رقم اللوحة" value={details.plate_number} />
                <Field label="Year" arabic="سنة الصنع" value={details.vehicle_year} />
                <Field label="Color" arabic="اللون" value={details.vehicle_color} />
              </div>
            </Section>

            <Section title="Final Payment Details" arabic="تفاصيل الدفع النهائي">

              <div className="grid grid-cols-2 gap-4">

                <Field
                  label="Original Intake Amount"
                  arabic="المبلغ التقديري عند الاستلام"
                  value={money(details.original_intake_amount)}
                />

                {delivery ? (
                  <Field
                    label="Final Delivery Amount"
                    arabic="المبلغ النهائي عند التسليم"
                    value={money(delivery.final_delivery_amount)}
                  />
                ) : (
                  <div>
                    <label className="mb-2 block text-sm font-bold">
                      Final Delivery Amount (SAR)
                    </label>

                    <input
                      type="number"
                      min="0"
                      max="999999999999.99"
                      step="0.01"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className={inputClass + " text-xl font-black"}
                    />
                  </div>
                )}
              </div>

              <div className="mt-5">
                <label className="mb-3 block font-bold">
                  Payment Method / طريقة الدفع
                </label>

                <div className="grid grid-cols-3 gap-3">
                  {[
                    ["Credit", "آجل"],
                    ["Cash", "نقداً"],
                    ["Online", "دفع إلكتروني"]
                  ].map(([value, arabic]) => (
                    <button
                      key={value}
                      type="button"
                      disabled={Boolean(delivery)}
                      onClick={() => setMethod(value)}
                      className={
                        "rounded-xl border-2 p-3 text-center font-bold " +
                        (method === value
                          ? "border-blue-600 bg-blue-50 text-blue-800"
                          : "border-slate-200 text-slate-500")
                      }
                    >
                      {value}
                      <div lang="ar" className="mt-1">
                        {arabic}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4 flex justify-between rounded-xl bg-slate-100 p-4">
                <span className="font-bold">Final Amount / المبلغ النهائي</span>
                <span className="text-xl font-black">
                  {money(amount)}
                </span>
              </div>
            </Section>

            <Section title="Comments" arabic="ملاحظات">
              {delivery ? (
                <p className="min-h-12 whitespace-pre-wrap break-words">
                  {delivery.comments || "-"}
                </p>
              ) : (
                <textarea
                  rows={3}
                  maxLength={5000}
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                  className={inputClass}
                  placeholder="Optional comments..."
                />
              )}
            </Section>

            <div className="grid grid-cols-2 gap-8 pt-8">
              <div className="border-t border-slate-400 pt-3">
                <p className="font-bold">Delivered By / تم التسليم بواسطة</p>
                <p className="mt-2">{delivery?.delivered_by || "-"}</p>
              </div>

              <div className="border-t border-slate-400 pt-3">
                <p className="font-bold">Customer Signature / توقيع العميل</p>
              </div>
            </div>
          </div>

          <div className="cw-delivery-no-print mx-auto mt-5 flex max-w-5xl flex-wrap justify-end gap-3">

            {recordsMode && (
              <button
                onClick={() => setDelivery(null)}
                className="rounded-xl border bg-white px-5 py-3 font-bold"
              >
                Back to Records
              </button>
            )}

            {!delivery && (
              <button
                onClick={confirmDelivery}
                disabled={busy || !job?.intake_completed_at}
                className="flex items-center gap-2 rounded-xl bg-green-700 px-6 py-3 font-bold text-white disabled:opacity-50"
              >
                <CheckCircle2 size={20} />
                {busy ? "Saving..." : "Confirm Delivery"}
              </button>
            )}

            {delivery && (
              <button
                onClick={() => window.print()}
                className="flex items-center gap-2 rounded-xl bg-blue-700 px-6 py-3 font-bold text-white"
              >
                <Printer size={20} />
                Print Delivery Note
              </button>
            )}
          </div>

          {!delivery && job && !job.intake_completed_at && (
            <p className="cw-delivery-no-print mt-4 text-center font-bold text-amber-700">
              Vehicle Intake must be completed before delivery.
            </p>
          )}
        </>
      )}
    </div>
  );
}