"use client";

import { useEffect, useMemo, useState } from "react";
import SupplierPayments from "./SupplierPayments";
import {
  ArrowLeft,
  FileText,
  RefreshCw,
  X,
  Eye,
  Paperclip,
  Pencil,
  LockKeyhole,
} from "lucide-react";

export default function PurchaseRecords({ setActiveScreen, onEditPurchase }) {
  const [purchases, setPurchases] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedMonth, setSelectedMonth] = useState("all");

  // CW_PURCHASE_SEARCH_V1
  const [showAdvanced, setShowAdvanced] = useState(false);

  const emptyFilters = {
    search: "",
    dateFrom: "",
    dateTo: "",
    supplier: "",
    purchaseNo: "",
    invoiceNo: "",
    amountFrom: "",
    amountTo: "",
    paymentStatus: "",
    paymentMethod: "",
    partNumber: "",
    description: "",
  };

  const [filters, setFilters] = useState(emptyFilters);

  const updateFilter = (name, value) => {
    setFilters(previous => ({
      ...previous,
      [name]: value,
    }));

    if (name === "dateFrom" || name === "dateTo") {
      setSelectedMonth("all");
    }
  };

  const resetFilters = () => {
    setFilters(emptyFilters);
    setSelectedMonth("all");
  };

  const normalize = value =>
    String(value ?? "").trim().toLowerCase();

  const contains = (value, search) =>
    normalize(value).includes(normalize(search));

  const filterClass =
    "w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100";
  const [selectedPurchase, setSelectedPurchase] = useState(null);

  const loadPurchases = async () => {
    try {
      setIsLoading(true);
      setError("");

      const response = await fetch("/api/purchases", {
        cache: "no-store",
      });

      if (!response.ok) {
        throw new Error("Failed to load purchase records.");
      }

      const data = await response.json();

      if (!Array.isArray(data)) {
        throw new Error("Invalid purchase records response.");
      }

      setPurchases(data);
    } catch (err) {
      console.error("Purchase records load error:", err);
      setError(err.message || "Failed to load purchase records.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadPurchases();
  }, []);

  const availableMonths = useMemo(() => {
    const months = purchases
      .map((purchase) => purchase.purchase_date)
      .filter(Boolean)
      .map((date) => String(date).slice(0, 7));

    return [...new Set(months)].sort().reverse();
  }, [purchases]);





  const formatCurrency = (value) => `⃁${Number(value || 0).toFixed(2)}`;

  const formatDate = (value) => {
    if (!value) return "-";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return String(value);
    }

    return date.toLocaleDateString("en-GB");
  };

  // CW_PURCHASE_DUE_DATE_V1

  const todayInSaudi = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const isCreditPurchase = purchase =>
    String(purchase.payment_method || "")
      .trim().toLowerCase() === "credit";

  const isOverdue = purchase => {
    const status = String(purchase.payment_status || "")
      .trim().toLowerCase();

    return (
      isCreditPurchase(purchase) &&
      Boolean(purchase.payment_due_date) &&
      ["unpaid", "partial", "partially paid"].includes(status) &&
      String(purchase.payment_due_date).slice(0, 10) < todayInSaudi
    );
  };

  const availableSuppliers = useMemo(() =>
    [...new Set(
      purchases.map(p => String(p.supplier || "").trim())
        .filter(Boolean)
    )].sort((a, b) => a.localeCompare(b)),
    [purchases]
  );

  const availablePaymentMethods = useMemo(() =>
    [...new Set(
      purchases.map(p => String(p.payment_method || "").trim())
        .filter(Boolean)
    )].sort(),
    [purchases]
  );

  const invalidDateRange =
    filters.dateFrom &&
    filters.dateTo &&
    filters.dateFrom > filters.dateTo;

  const invalidAmountRange =
    (filters.amountFrom !== "" && Number(filters.amountFrom) < 0) ||
    (filters.amountTo !== "" && Number(filters.amountTo) < 0) ||
    (
      filters.amountFrom !== "" &&
      filters.amountTo !== "" &&
      Number(filters.amountFrom) > Number(filters.amountTo)
    );

  const filteredPurchases = purchases.filter(purchase => {
    if (invalidDateRange || invalidAmountRange) return false;

    const date = String(purchase.purchase_date || "").slice(0, 10);
    const amount = Number(purchase.grand_total || 0);
    const items = purchase.purchase_items || [];

    if (
      selectedMonth !== "all" &&
      date.slice(0, 7) !== selectedMonth
    ) return false;

    if (filters.dateFrom && (!date || date < filters.dateFrom))
      return false;

    if (filters.dateTo && (!date || date > filters.dateTo))
      return false;

    if (
      filters.supplier &&
      normalize(purchase.supplier) !== normalize(filters.supplier)
    ) return false;

    if (!contains(purchase.purchase_no, filters.purchaseNo))
      return false;

    if (!contains(purchase.supplier_invoice_no, filters.invoiceNo))
      return false;

    if (
      filters.amountFrom !== "" &&
      amount < Number(filters.amountFrom)
    ) return false;

    if (
      filters.amountTo !== "" &&
      amount > Number(filters.amountTo)
    ) return false;

    if (
      filters.paymentMethod &&
      normalize(purchase.payment_method) !==
        normalize(filters.paymentMethod)
    ) return false;

    const status = normalize(purchase.payment_status);

    if (filters.paymentStatus === "overdue") {
      if (!isOverdue(purchase)) return false;
    } else if (filters.paymentStatus === "partial") {
      if (!["partial", "partially paid"].includes(status))
        return false;
    } else if (
      filters.paymentStatus &&
      status !== filters.paymentStatus
    ) return false;

    if (filters.partNumber || filters.description) {
      if (!items.some(item =>
        contains(item.item_name, filters.partNumber) &&
        contains(item.description, filters.description)
      )) return false;
    }

    if (filters.search.trim()) {
      const searchable = [
        purchase.purchase_no,
        purchase.supplier_invoice_no,
        purchase.supplier,
        purchase.purchase_date,
        formatDate(purchase.purchase_date),
        purchase.vat_registration_number,
        purchase.payment_status,
        purchase.payment_method,
        Number(purchase.subtotal || 0).toFixed(2),
        Number(purchase.vat_amount || 0).toFixed(2),
        Number(purchase.grand_total || 0).toFixed(2),
        ...items.flatMap(item => [
          item.item_name,
          item.description,
        ]),
      ].map(normalize).join(" ");

      const words = normalize(filters.search).split(/\s+/);

      if (!words.every(word => searchable.includes(word)))
        return false;
    }

    return true;
  });

  const activeFilterCount =
    Object.values(filters).filter(value => value !== "").length +
    (selectedMonth !== "all" ? 1 : 0);

  const totals = useMemo(() => {
    return filteredPurchases.reduce(
      (summary, purchase) => ({
        subtotal: summary.subtotal + Number(purchase.subtotal || 0),
        vat: summary.vat + Number(purchase.vat_amount || 0),
        grandTotal: summary.grandTotal + Number(purchase.grand_total || 0),
      }),
      {
        subtotal: 0,
        vat: 0,
        grandTotal: 0,
      },
    );
  }, [filteredPurchases]);

  const formatMonth = (value) => {
    if (!value) return "All Months";

    const date = new Date(`${value}-01T00:00:00`);

    if (Number.isNaN(date.getTime())) {
      return value;
    }

    return date.toLocaleDateString("en-GB", {
      month: "long",
      year: "numeric",
    });
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800">
      <main className="min-w-0 px-3 py-4 sm:px-6 sm:py-8 lg:px-8">
        {/* Page Header */}
        <div className="mb-6 flex flex-wrap items-start gap-3 sm:flex-nowrap sm:gap-4">
          <button
            type="button"
            onClick={() => setActiveScreen("desktop")}
            className="
      inline-flex
      items-center
      gap-2
      rounded-xl
      border
      border-slate-200
      bg-white
      px-4
      py-2.5
      text-sm
      font-bold
      text-slate-700
      shadow-sm
      transition-all
      hover:border-blue-300
      hover:bg-blue-50
      hover:text-blue-700
    "
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Dashboard
          </button>

          <div>
            <h1 className="text-3xl font-black text-slate-900">
              Purchase Records
            </h1>

            <p className="mt-1 text-sm font-medium text-slate-500">
              View and manage purchase records and supplier invoices.
            </p>
          </div>

          {/* PURCHASE_NEW_BUTTON_V1 */}
          <button
            type="button"
            onClick={() => setActiveScreen("purchase")}
            className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-xl sm:ml-auto sm:w-auto bg-blue-600 px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-blue-700"
          >
            <span className="text-xl leading-none">+</span>
            New Purchase
          </button>
        </div>

        {/* Purchase Ledger */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="flex flex-col gap-4 border-b border-slate-200 p-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex items-center gap-4">
              <div
                className="
                  flex
                  h-12
                  w-12
                  shrink-0
                  items-center
                  justify-center
                  rounded-xl
                  bg-blue-50
                "
              >
                <FileText className="h-6 w-6 text-blue-600" />
              </div>

              <div>
                <h2 className="text-lg font-black text-slate-900">
                  Purchase Ledger
                </h2>

                <p className="mt-1 text-sm font-medium text-slate-500">
                  Purchase transactions and supplier invoice history.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={selectedMonth}
                onChange={(e) => {
                  setSelectedMonth(e.target.value);
                  setFilters(previous => ({
                    ...previous,
                    dateFrom: "",
                    dateTo: "",
                  }));
                }}
                className="
                  rounded-xl
                  border
                  border-slate-300
                  bg-white
                  px-4
                  py-2.5
                  text-sm
                  font-bold
                  text-slate-700
                  outline-none
                  focus:border-blue-500
                  focus:ring-2
                  focus:ring-blue-100
                "
              >
                <option value="all">All Months</option>

                {availableMonths.map((month) => (
                  <option key={month} value={month}>
                    {formatMonth(month)}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={loadPurchases}
                disabled={isLoading}
                className="
                  inline-flex
                  items-center
                  gap-2
                  rounded-xl
                  border
                  border-slate-200
                  bg-white
                  px-4
                  py-2.5
                  text-sm
                  font-bold
                  text-slate-700
                  shadow-sm
                  hover:bg-slate-50
                  disabled:cursor-not-allowed
                  disabled:opacity-50
                "
              >
                <RefreshCw
                  className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
                />
                Refresh
              </button>
            </div>
          </div>

          {/* CW_PURCHASE_SEARCH_PANEL_V1 */}
          <section className="border-b border-slate-200 bg-slate-50/70 p-4 sm:p-6">

            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-slate-900">
                  Purchase Search &amp; Filters
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Search by date, supplier, invoice or amount.
                </p>
              </div>

              <button
                type="button"
                onClick={resetFilters}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                Reset Filters
                {activeFilterCount > 0 && ` (${activeFilterCount})`}
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">

              <label className="block md:col-span-2">
                <span className="mb-1 block text-xs font-bold text-slate-600">
                  Universal Search
                </span>
                <input
                  type="search"
                  value={filters.search}
                  onChange={e => updateFilter("search", e.target.value)}
                  placeholder="Purchase no, invoice, supplier, part number..."
                  className={filterClass}
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-600">
                  Date From
                </span>
                <input
                  type="date"
                  value={filters.dateFrom}
                  onChange={e => updateFilter("dateFrom", e.target.value)}
                  className={filterClass}
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-600">
                  Date To
                </span>
                <input
                  type="date"
                  value={filters.dateTo}
                  onChange={e => updateFilter("dateTo", e.target.value)}
                  className={filterClass}
                />
              </label>

              <label className="block md:col-span-2">
                <span className="mb-1 block text-xs font-bold text-slate-600">
                  Supplier / Company
                </span>
                <select
                  value={filters.supplier}
                  onChange={e => updateFilter("supplier", e.target.value)}
                  className={filterClass}
                >
                  <option value="">All Suppliers</option>
                  {availableSuppliers.map(supplier => (
                    <option key={supplier} value={supplier}>
                      {supplier}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-600">
                  Amount From (SAR)
                </span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={filters.amountFrom}
                  onChange={e => updateFilter("amountFrom", e.target.value)}
                  placeholder="Minimum"
                  className={filterClass}
                />
              </label>

              <label className="block">
                <span className="mb-1 block text-xs font-bold text-slate-600">
                  Amount To (SAR)
                </span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={filters.amountTo}
                  onChange={e => updateFilter("amountTo", e.target.value)}
                  placeholder="Maximum"
                  className={filterClass}
                />
              </label>
            </div>

            {showAdvanced && (
              <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 md:grid-cols-2 xl:grid-cols-4">

                {[
                  ["purchaseNo", "Purchase Number"],
                  ["invoiceNo", "Supplier Invoice Number"],
                  ["partNumber", "Part Number"],
                  ["description", "Item Description"],
                ].map(([name, label]) => (
                  <label key={name} className="block">
                    <span className="mb-1 block text-xs font-bold text-slate-600">
                      {label}
                    </span>
                    <input
                      type="search"
                      value={filters[name]}
                      onChange={e => updateFilter(name, e.target.value)}
                      placeholder={label}
                      className={filterClass}
                    />
                  </label>
                ))}

                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-slate-600">
                    Payment Status
                  </span>
                  <select
                    value={filters.paymentStatus}
                    onChange={e => updateFilter("paymentStatus", e.target.value)}
                    className={filterClass}
                  >
                    <option value="">All Statuses</option>
                    <option value="unpaid">Unpaid</option>
                    <option value="partial">Partially Paid</option>
                    <option value="paid">Paid</option>
                    <option value="overdue">Overdue</option>
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1 block text-xs font-bold text-slate-600">
                    Payment Method
                  </span>
                  <select
                    value={filters.paymentMethod}
                    onChange={e => updateFilter("paymentMethod", e.target.value)}
                    className={filterClass}
                  >
                    <option value="">All Methods</option>
                    {availablePaymentMethods.map(method => (
                      <option key={method} value={method}>
                        {method}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}

            {(invalidDateRange || invalidAmountRange) && (
              <p role="alert" className="mt-3 text-xs font-bold text-red-600">
                {invalidDateRange
                  ? "Date From cannot be after Date To."
                  : "Please enter a valid amount range."}
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">

              <button
                type="button"
                aria-expanded={showAdvanced}
                onClick={() => setShowAdvanced(previous => !previous)}
                className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-bold text-blue-700 hover:bg-blue-100"
              >
                {showAdvanced ? "- Hide Advanced Filters" : "+ Advanced Filters"}
              </button>

              <p className="text-sm font-bold text-slate-600">
                Showing
                <span className="mx-1 font-black text-blue-700">
                  {filteredPurchases.length}
                </span>
                of {purchases.length} purchases
              </p>

            </div>
          </section>

          {/* Summary */}
          <div className="grid grid-cols-1 gap-4 border-b border-slate-200 p-6 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
              <p className="text-xs font-black uppercase tracking-wider text-slate-500">
                Total Purchases
              </p>

              <p className="mt-2 text-2xl font-black text-slate-900">
                {formatCurrency(totals.subtotal)}
              </p>

              <p className="mt-1 text-xs font-medium text-slate-500">
                Without VAT
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-5">
              <p className="text-xs font-black uppercase tracking-wider text-slate-500">
                VAT
              </p>

              <p className="mt-2 text-2xl font-black text-slate-900">
                {formatCurrency(totals.vat)}
              </p>

              <p className="mt-1 text-xs font-medium text-slate-500">
                VAT included
              </p>
            </div>

            <div className="rounded-xl border border-blue-200 bg-blue-50 p-5">
              <p className="text-xs font-black uppercase tracking-wider text-blue-700">
                Grand Total
              </p>

              <p className="mt-2 text-2xl font-black text-blue-700">
                {formatCurrency(totals.grandTotal)}
              </p>

              <p className="mt-1 text-xs font-medium text-blue-600">
                Including VAT
              </p>
            </div>
          </div>

          {/* Loading */}
          {isLoading && (
            <div className="p-10 text-center">
              <RefreshCw className="mx-auto h-6 w-6 animate-spin text-blue-600" />
              <p className="mt-3 text-sm font-bold text-slate-500">
                Loading purchase records...
              </p>
            </div>
          )}

          {/* Error */}
          {!isLoading && error && (
            <div className="p-10 text-center">
              <p className="text-sm font-bold text-rose-600">{error}</p>

              <button
                type="button"
                onClick={loadPurchases}
                className="mt-4 rounded-xl bg-blue-600 px-4 py-2 text-sm font-bold text-white hover:bg-blue-700"
              >
                Try Again
              </button>
            </div>
          )}

          {/* Records */}
          {!isLoading && !error && (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1350px] text-left">
                <thead className="bg-slate-50">
                  <tr className="border-b border-slate-200">
                    <th className="px-5 py-4 text-xs font-black uppercase tracking-wider text-slate-500">
                      S.No
                    </th>

                    <th className="px-5 py-4 text-xs font-black uppercase tracking-wider text-slate-500">
                      Purchase No
                    </th>

                    <th className="px-5 py-4 text-xs font-black uppercase tracking-wider text-slate-500">
                      Date
                    </th>

                    <th className="px-5 py-4 text-xs font-black uppercase tracking-wider text-slate-500">
                      Supplier
                    </th>

                    <th className="px-5 py-4 text-xs font-black uppercase tracking-wider text-slate-500">
                      Invoice No
                    </th>

                    <th className="px-5 py-4 text-right text-xs font-black uppercase tracking-wider text-slate-500">
                      Without VAT
                    </th>

                    <th className="px-5 py-4 text-right text-xs font-black uppercase tracking-wider text-slate-500">
                      VAT
                    </th>

                    <th className="px-5 py-4 text-right text-xs font-black uppercase tracking-wider text-slate-500">
                      Total
                    </th>

                    <th className="px-5 py-4 text-xs font-black uppercase tracking-wider text-slate-500">
                      Payment
                    </th>
                    <th className="px-5 py-4 text-xs font-black uppercase tracking-wider text-slate-500">
                      Credit Period
                    </th>

                    <th className="px-5 py-4 text-xs font-black uppercase tracking-wider text-slate-500">
                      Due Date
                    </th>

                    <th className="px-5 py-4 text-xs font-black uppercase tracking-wider text-slate-500">
                      Invoice
                    </th>

                    <th className="px-5 py-4 text-center text-xs font-black uppercase tracking-wider text-slate-500">
                      Action
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-200">
                  {filteredPurchases.map((purchase, index) => (
                    <tr
                      key={purchase.id}
                      className="transition-colors hover:bg-blue-50/40"
                    >
                      <td className="px-5 py-4 text-sm font-bold text-slate-500">
                        {index + 1}
                      </td>

                      <td className="px-5 py-4">
                        <span className="font-mono text-sm font-black text-blue-700">
                          {purchase.purchase_no}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-sm font-bold text-slate-700">
                        {formatDate(purchase.purchase_date)}
                      </td>

                      <td className="px-5 py-4 text-sm font-bold text-slate-900">
                        {purchase.supplier || "-"}
                      </td>

                      <td className="px-5 py-4 text-sm font-medium text-slate-700">
                        {purchase.supplier_invoice_no || "-"}
                      </td>

                      <td className="px-5 py-4 text-right text-sm font-bold text-slate-800">
                        {formatCurrency(purchase.subtotal)}
                      </td>

                      <td className="px-5 py-4 text-right text-sm font-bold text-slate-800">
                        {formatCurrency(purchase.vat_amount)}
                      </td>

                      <td className="px-5 py-4 text-right text-sm font-black text-slate-900">
                        {formatCurrency(purchase.grand_total)}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-black uppercase ${
                            String(
                              purchase.payment_status || "",
                            ).toLowerCase() === "paid"
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-amber-200 bg-amber-50 text-amber-700"
                          }`}
                        >
                          {purchase.payment_status || "-"}
                        </span>
                      </td>
                      <td className="px-5 py-4 whitespace-nowrap text-sm font-semibold text-slate-700">
                        {isCreditPurchase(purchase)
                          ? purchase.credit_period_days
                            ? `${purchase.credit_period_days} Days`
                            : "Not Set"
                          : "-"}
                      </td>

                      <td className="px-5 py-4 whitespace-nowrap">
                        <p className={`text-sm font-bold ${
                          isOverdue(purchase)
                            ? "text-red-600"
                            : "text-slate-700"
                        }`}>
                          {formatDate(purchase.payment_due_date)}
                        </p>

                        {isOverdue(purchase) && (
                          <span className="mt-1 inline-flex rounded-full border border-red-200 bg-red-50 px-2 py-1 text-[10px] font-black uppercase text-red-700">
                            Overdue
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <button
                          type="button"
                          onClick={() => setSelectedPurchase(purchase)}
                          className="
      inline-flex
      items-center
      gap-1.5
      rounded-lg
      border
      border-blue-200
      bg-blue-50
      px-3
      py-2
      text-xs
      font-black
      text-blue-700
      transition-all
      hover:border-blue-300
      hover:bg-blue-100
    "
                        >
                          <Eye className="h-4 w-4" />
                          View Full
                        </button>
                      </td>

                      {/* PURCHASE_EDIT_BUTTON_V1 */}
                      <td className="px-5 py-4 text-center">
                        {String(purchase.payment_status || "").trim().toLowerCase() === "unpaid" ? (
                          <button
                            type="button"
                            onClick={() => onEditPurchase(purchase)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-black text-amber-700 transition hover:border-amber-300 hover:bg-amber-100"
                          >
                            <Pencil className="h-4 w-4" />
                            Edit
                          </button>
                        ) : (
                          <span
                            title="Only unpaid purchases can be edited"
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400"
                          >
                            <LockKeyhole className="h-4 w-4" />
                            Locked
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}

                  {filteredPurchases.length === 0 && (
                    <tr>
                      <td
                        colSpan="13"
                        className="px-5 py-12 text-center text-sm font-bold text-slate-500"
                      >
                        No purchases match your search criteria.
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="ml-2 font-bold text-blue-600 underline"
                        >
                          Reset Filters
                        </button>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
      {selectedPurchase && (
        <div
          className="
            fixed
            inset-0
            z-50
            flex
            items-center
            justify-center
            bg-slate-950/50
            p-4
          "
          onClick={() => setSelectedPurchase(null)}
        >
          <div
            className="
              w-full
              max-w-7xl
              max-h-[90vh]
              overflow-y-auto
              rounded-2xl
              bg-white
              shadow-2xl
            "
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-slate-200 p-6">
              <div>
                <p className="text-xs font-black uppercase tracking-wider text-blue-600">
                  Purchase Details
                </p>

                <h2 className="mt-1 text-2xl font-black text-slate-900">
                  {selectedPurchase.purchase_no}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setSelectedPurchase(null)}
                className="
                  rounded-lg
                  p-2
                  text-slate-400
                  hover:bg-slate-100
                  hover:text-slate-700
                "
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-6 p-6">
              {/* Supplier Information */}
              <section>
                <h3 className="text-sm font-black uppercase tracking-wider text-slate-500">
                  Supplier Information
                </h3>

                <div className="mt-3 grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-4">
                  <div>
                    <p className="text-xs font-bold text-slate-500">Supplier</p>
                    <p className="mt-1 text-sm font-black text-slate-900">
                      {selectedPurchase.supplier || "-"}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-bold text-slate-500">
                      Supplier Invoice No.
                    </p>
                    <p className="mt-1 text-sm font-black text-slate-900">
                      {selectedPurchase.supplier_invoice_no || "-"}
                    </p>
                  </div>

                  <div>
                    <p className="text-xs font-bold text-slate-500">
                      Purchase Date
                    </p>
                    <p className="mt-1 text-sm font-black text-slate-900">
                      {formatDate(selectedPurchase.purchase_date)}
                    </p>
                  </div>
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-500">
                    VAT Registration Number
                  </p>
                  <p className="mt-1 text-sm font-black text-slate-900">
                    {selectedPurchase.vat_registration_number || "-"}
                  </p>
                </div>
              </section>

                            {/* CW_PURCHASE_DUE_DATE_DETAILS_V1 */}

              <section>
                <h3 className="text-sm font-black uppercase tracking-wider text-slate-500">
                  Payment Terms
                </h3>

                <div className="mt-3 grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-3">

                  <div>
                    <p className="text-xs font-bold text-slate-500">
                      Payment Method
                    </p>

                    <p className="mt-1 text-sm font-black text-slate-900">
                      {selectedPurchase.payment_method || "-"}
                    </p>
                  </div>

                  {isCreditPurchase(selectedPurchase) && (
                    <>
                      <div>
                        <p className="text-xs font-bold text-slate-500">
                          Credit Period
                        </p>

                        <p className="mt-1 text-sm font-black text-slate-900">
                          {selectedPurchase.credit_period_days
                            ? `${selectedPurchase.credit_period_days} Days`
                            : "Not Set"}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs font-bold text-slate-500">
                          Payment Due Date
                        </p>

                        <p className={`mt-1 text-sm font-black ${
                          isOverdue(selectedPurchase)
                            ? "text-red-600"
                            : "text-slate-900"
                        }`}>
                          {formatDate(selectedPurchase.payment_due_date)}
                        </p>

                        {isOverdue(selectedPurchase) && (
                          <p className="mt-1 text-xs font-bold text-red-600">
                            Payment Overdue
                          </p>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </section>

              {/* CW_SUPPLIER_PAYMENT_PANEL_V1 */}

              <SupplierPayments
                key={selectedPurchase.id}
                purchase={selectedPurchase}
                onChanged={loadPurchases}
              />


              {/* Purchase Items */}
              <section>
                <h3 className="text-sm font-black uppercase tracking-wider text-slate-500">
                  Purchase Items
                </h3>

                <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left">
                    <thead className="bg-slate-50">
                      <tr className="border-b border-slate-200">
                        <th className="px-4 py-3 text-xs font-black uppercase text-slate-500">
                          #
                        </th>
                        <th className="px-4 py-3 text-xs font-black uppercase text-slate-500">
                          Part Number
                        </th>
                        <th className="px-4 py-3 text-xs font-black uppercase text-slate-500">
                          Description
                        </th>
                        <th className="px-4 py-3 text-right text-xs font-black uppercase text-slate-500">
                          Unit Price
                        </th>
                        <th className="px-4 py-3 text-right text-xs font-black uppercase text-slate-500">
                          Qty
                        </th>
                        <th className="px-4 py-3 text-right text-xs font-black uppercase text-slate-500">
                          Discount
                        </th>
                        <th className="px-4 py-3 text-right text-xs font-black uppercase text-slate-500">
                          Taxable Amount
                        </th>
                        <th className="px-4 py-3 text-right text-xs font-black uppercase text-slate-500">
                          VAT Amount
                        </th>
                        <th className="px-4 py-3 text-right text-xs font-black uppercase text-slate-500">
                          Total with VAT
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-200">
                      {(selectedPurchase.purchase_items || []).map(
                        (item, itemIndex) => (
                          <tr key={item.id || itemIndex}>
                            <td className="px-4 py-3 text-sm font-bold text-slate-500">
                              {itemIndex + 1}
                            </td>

                            <td className="px-4 py-3 text-sm font-black text-slate-900">
                              {item.item_name || "-"}
                            </td>
                            <td className="px-4 py-3 text-sm text-slate-700">
                              {item.description || "-"}
                            </td>

                            <td className="px-4 py-3 text-right text-sm font-bold text-slate-700">
                              {formatCurrency(item.unit_price)}
                            </td>

                            <td className="px-4 py-3 text-right text-sm font-bold text-slate-700">
                              {item.quantity}
                            </td>

                            <td className="px-4 py-3 text-right text-sm font-bold text-slate-700">
                              {formatCurrency(item.discount)}
                            </td>

                            <td className="px-4 py-3 text-right text-sm font-black text-slate-900">
                              {formatCurrency(item.line_total)}
                            </td>
                            <td className="px-4 py-3 text-right text-sm font-bold text-slate-700">
                              {formatCurrency(
                                Math.round(Number(item.line_total || 0) * 15) / 100
                              )}
                            </td>
                            <td className="px-4 py-3 text-right text-sm font-black text-blue-700">
                              {formatCurrency(
                                Number(item.line_total || 0) +
                                Math.round(Number(item.line_total || 0) * 15) / 100
                              )}
                            </td>
                          </tr>
                        ),
                      )}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Purchase Summary */}
              <section>
                <h3 className="text-sm font-black uppercase tracking-wider text-slate-500">
                  Purchase Summary
                </h3>

                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-5">
                  <div className="flex items-center justify-between py-2">
                    <span className="text-sm font-bold text-slate-600">
                      Subtotal (Before VAT)
                    </span>
                    <span className="text-sm font-black text-slate-900">
                      {formatCurrency(
                        Number(selectedPurchase.subtotal || 0) +
                        Number(selectedPurchase.additional_discount || 0)
                      )}
                    </span>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-200 py-2">
                    <span className="text-sm font-bold text-slate-600">
                      Additional Discount
                    </span>
                    <span className="text-sm font-black text-slate-900">
                      {formatCurrency(selectedPurchase.additional_discount)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-200 py-2">
                    <span className="text-sm font-bold text-slate-600">
                      Subtotal After Discount
                    </span>
                    <span className="text-sm font-black text-slate-900">
                      {formatCurrency(selectedPurchase.subtotal)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-200 py-2">
                    <span className="text-sm font-bold text-slate-600">
                      VAT 15%
                    </span>
                    <span className="text-sm font-black text-slate-900">
                      {formatCurrency(selectedPurchase.vat_amount)}
                    </span>
                  </div>

                  <div className="mt-2 flex items-center justify-between border-t border-slate-300 pt-4">
                    <span className="text-base font-black text-slate-900">
                      Grand Total
                    </span>
                    <span className="text-xl font-black text-blue-700">
                      {formatCurrency(selectedPurchase.grand_total)}
                    </span>
                  </div>
                </div>
              </section>

              {/* Invoice */}
              <section>
                <h3 className="text-sm font-black uppercase tracking-wider text-slate-500">
                  Supplier Invoice
                </h3>

                <div className="mt-3 rounded-xl border border-blue-200 bg-blue-50 p-4">
                  {selectedPurchase.invoice_file_name ? (
                    <div>
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-white">
                          <FileText className="h-5 w-5 text-blue-600" />
                        </div>

                        <div className="min-w-0">
                          <p className="text-sm font-black text-slate-900">
                            {selectedPurchase.invoice_file_name}
                          </p>

                          <p className="mt-0.5 text-xs font-medium text-slate-500">
                            Supplier invoice attached
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            const response = await fetch(
                              `/api/purchases/invoice?path=${encodeURIComponent(
                                selectedPurchase.invoice_file_path,
                              )}`,
                            );

                            const data = await response.json();

                            if (!response.ok || !data.url) {
                              throw new Error(
                                data.error ||
                                  "Failed to open purchase invoice.",
                              );
                            }

                            window.open(
                              data.url,
                              "_blank",
                              "noopener,noreferrer",
                            );
                          } catch (error) {
                            console.error(
                              "Purchase invoice open error:",
                              error,
                            );
                            alert(
                              error.message ||
                                "Failed to open purchase invoice.",
                            );
                          }
                        }}
                        className="
    w-full
    inline-flex
    items-center
    justify-center
    gap-2
    rounded-xl
    bg-blue-600
    px-4
    py-3
    text-sm
    font-black
    text-white
    shadow-sm
    transition
    hover:bg-blue-700
  "
                      >
                        <Paperclip className="h-4 w-4" />
                        View Purchase Invoice
                      </button>
                    </div>
                  ) : (
                    <p className="text-sm font-bold text-slate-500">
                      No supplier invoice is attached to this purchase.
                    </p>
                  )}
                </div>
              </section>

              {/* Close */}
              <div className="border-t border-slate-200 pt-5">
                <button
                  type="button"
                  onClick={() => setSelectedPurchase(null)}
                  className="
                    w-full
                    rounded-xl
                    border
                    border-slate-300
                    bg-white
                    px-4
                    py-3
                    text-sm
                    font-black
                    text-slate-700
                    hover:bg-slate-50
                  "
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
