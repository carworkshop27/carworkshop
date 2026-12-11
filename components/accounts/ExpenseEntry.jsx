import { useEffect, useMemo, useState } from "react";
import { prepareInvoiceUpload } from "../../lib/pdfOptimizer";

export default function ExpenseEntry({ setActiveScreen }) {
  const [expenseDate, setExpenseDate] = useState(
    new Date().toISOString().split("T")[0],
  );

  const [isActualAdmin, setIsActualAdmin] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const checkAdmin = async () => {
      try {
        const response = await fetch("/api/auth/me", {
          cache: "no-store",
        });

        if (!response.ok) return;

        const result = await response.json();

        if (!cancelled) {
          setIsActualAdmin(
            result.authenticated === true &&
              result.user?.id === "4502b4f1-2e5b-4e62-81c5-0b6e93ec66a1" &&
              result.user?.username?.trim().toLowerCase() === "admin",
          );
        }
      } catch (error) {
        console.error("Expense Admin verification error:", error);
      }
    };

    checkAdmin();

    return () => {
      cancelled = true;
    };
  }, []);

  const [expenseTypes, setExpenseTypes] = useState([]);
  const [expenseType, setExpenseType] = useState("");
  const [vatRegistrationNumber, setVatRegistrationNumber] = useState("");

  const [showAddCategory, setShowAddCategory] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [newCategoryArabic, setNewCategoryArabic] = useState("");
  const [mainCategoryId, setMainCategoryId] = useState("");
  const [newSubcategoryMainId, setNewSubcategoryMainId] = useState("");
  const [customCategories, setCustomCategories] = useState([]);
  const [mainCategories, setMainCategories] = useState([]);
  const [categorySaving, setCategorySaving] = useState(false);
  const [categoryError, setCategoryError] = useState("");

  const expenseLabels = useMemo(() => {
    const labels = new Map();

    for (const item of customCategories) {
      labels.set(item.name_en, item.name_ar);
    }

    return labels;
  }, [customCategories]);

  const filteredExpenseTypes = useMemo(() => {
    if (!isActualAdmin) {
      return expenseTypes;
    }

    if (!mainCategoryId) {
      return [];
    }

    return customCategories
      .filter(
        (item) => String(item.main_category_id) === String(mainCategoryId),
      )
      .map((item) => item.name_en);
  }, [isActualAdmin, mainCategoryId, customCategories, expenseTypes]);

  const displayExpenseLabel = (value) => {
    const arabic = expenseLabels.get(value);
    return arabic ? `${value} — ${arabic}` : value;
  };

  useEffect(() => {
    let cancelled = false;

    const loadCustomCategories = async () => {
      try {
        const response = await fetch("/api/expense-subcategories", {
          cache: "no-store",
        });

        const result = await response.json();

        if (!response.ok) {
          throw new Error(result.error || "Unable to load expense types.");
        }

        if (cancelled) return;

        setCustomCategories(result);

        const names = result.map((item) => item.name_en);

        setExpenseTypes(names);
        setExpenseType((previous) =>
          names.includes(previous) ? previous : names[0] || "",
        );
      } catch (error) {
        console.error("Custom expense category load error:", error);
        if (!cancelled) {
          setCategoryError(error.message);
        }
      }
    };

    loadCustomCategories();

    const loadMainCategories = async () => {
      try {
        const response = await fetch("/api/expense-main-categories", {
          cache: "no-store",
        });

        const result = await response.json();

        if (!response.ok || !Array.isArray(result)) {
          throw new Error(result.error || "Unable to load main categories.");
        }

        if (!cancelled) {
          setMainCategories(result);
        }
      } catch (error) {
        console.error("Main category load error:", error);

        if (!cancelled) {
          setCategoryError(error.message);
        }
      }
    };

    loadMainCategories();

    return () => {
      cancelled = true;
    };
  }, []);

  const [details, setDetails] = useState([
    {
      id: 1,
      description: "",
      amount: "",
      vat: "",
      totalIncludingVat: "",
    },
  ]);

  const [invoiceFile, setInvoiceFile] = useState(null);
  const [saving, setSaving] = useState(false);

  const addCategory = async () => {
    const nameEn = newCategory.trim();
    const nameAr = newCategoryArabic.trim();

    setCategoryError("");

    if (!newSubcategoryMainId || !nameEn || !nameAr) {
      setCategoryError("Main category, English and Arabic are required.");
      return;
    }

    if (
      expenseTypes.some((type) => type.toLowerCase() === nameEn.toLowerCase())
    ) {
      setCategoryError("This expense type already exists.");
      return;
    }

    setCategorySaving(true);

    try {
      const response = await fetch("/api/expense-subcategories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mainCategoryId: newSubcategoryMainId,
          nameEn,
          nameAr,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Unable to add expense type.");
      }

      setCustomCategories((previous) => [...previous, result]);
      setExpenseTypes((previous) => [...previous, result.name_en]);
      setExpenseType(result.name_en);

      setNewCategory("");
      setNewCategoryArabic("");
      setNewSubcategoryMainId("");
      setShowAddCategory(false);
    } catch (error) {
      setCategoryError(error.message || "Unable to add expense type.");
    } finally {
      setCategorySaving(false);
    }
  };
  const addDetailRow = () => {
    setDetails((prev) => [
      ...prev,
      {
        id: Date.now() + Math.random(),
        description: "",
        amount: "",
        vat: "",
        totalIncludingVat: "",
      },
    ]);
  };

  const removeDetailRow = (id) => {
    setDetails((prev) => {
      if (prev.length === 1) return prev;
      return prev.filter((item) => item.id !== id);
    });
  };

  const updateDetail = (id, field, value) => {
    setDetails((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;

        if (field === "amount" || field === "totalIncludingVat") {
          if (value === "") {
            return {
              ...item,
              amount: "",
              vat: "",
              totalIncludingVat: "",
            };
          }

          const input = Number(value);

          if (!Number.isFinite(input) || input < 0) return item;

          const inputCents = Math.round(input * 100);
          let netCents;
          let vatCents;
          let totalCents;

          if (field === "amount") {
            netCents = inputCents;
            vatCents = Math.round(netCents * 15 / 100);
            totalCents = netCents + vatCents;
          } else {
            totalCents = inputCents;
            vatCents = Math.round(totalCents * 15 / 115);
            netCents = totalCents - vatCents;
          }

          return {
            ...item,
            amount:
              field === "amount"
                ? value
                : (netCents / 100).toFixed(2),
            vat: (vatCents / 100).toFixed(2),
            totalIncludingVat:
              field === "totalIncludingVat"
                ? value
                : (totalCents / 100).toFixed(2),
          };
        }

        return { ...item, [field]: value };
      }),
    );
  };

  const summary = useMemo(() => {
    const subtotal = details.reduce(
      (sum, item) => sum + (Number(item.amount) || 0),
      0,
    );

    const vat = details.reduce((sum, item) => sum + (Number(item.vat) || 0), 0);

    return {
      subtotal,
      vat,
      grandTotal: subtotal + vat,
    };
  }, [details]);

  const formatAmount = (value) =>
    Number(value || 0).toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });

  const handleInvoiceChange = (event) => {
    const file = event.target.files?.[0] || null;
    setInvoiceFile(file);
  };

  const handleSave = async () => {
    if (saving) return;

    const validDetails = details.filter(
      (item) => item.description.trim() || item.amount !== "" || item.totalIncludingVat !== "",
    );

    if (!expenseDate) {
      alert("Please select an expense date.");
      return;
    }

    if (isActualAdmin && !mainCategoryId) {
      alert("Please select a Main Category.");
      return;
    }

    if (!expenseType) {
      alert("Please select an expense type.");
      return;
    }

    if (isActualAdmin && !filteredExpenseTypes.includes(expenseType)) {
      alert(
        "Please select an Expense Type belonging to the selected Main Category.",
      );
      return;
    }

    if (validDetails.length === 0) {
      alert("Please add at least one expense detail.");
      return;
    }

    const incompleteDetail = validDetails.find(
      (item) =>
        (item.amount === "" && item.totalIncludingVat === "") ||
        !Number.isFinite(Number(item.totalIncludingVat)) ||
        Number(item.totalIncludingVat) <= 0 ||
        !Number.isFinite(Number(item.amount)) ||
        Number(item.amount) < 0 ||
        !Number.isFinite(Number(item.vat)) ||
        Number(item.vat) < 0,
    );

    if (incompleteDetail) {
      alert(
        "Please enter a valid amount greater than zero for every expense detail.",
      );
      return;
    }

    if (!invoiceFile || invoiceFile.size === 0) {
      alert("Please upload an expense invoice before saving.");
      return;
    }

    try {
      setSaving(true);

      const formData = new FormData();

      formData.append("expenseDate", expenseDate);
      formData.append("expenseType", expenseType);
      formData.append("vatRegistrationNumber", vatRegistrationNumber.trim());

      formData.append("subtotal", summary.subtotal.toFixed(2));

      formData.append("vatAmount", summary.vat.toFixed(2));

      formData.append("grandTotal", summary.grandTotal.toFixed(2));

      formData.append(
        "items",
        JSON.stringify(
          validDetails.map((item) => ({
            description: item.description.trim(),
            amount: Number(item.amount || 0),
            vat: Number(item.vat || 0),
          })),
        ),
      );

      // CW_PDF_UPLOAD_INTEGRATION_V1
      if (invoiceFile) {
        const preparedFile =
          await prepareInvoiceUpload(invoiceFile);

        formData.append("invoiceFile", preparedFile);
      }

      const response = await fetch("/api/expenses", {
        method: "POST",
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Failed to save expense.");
      }

      alert(`Expense ${result.expense.expense_no} saved successfully.`);

      handleClear();
    } catch (error) {
      console.error("Save expense error:", error);
      alert(error.message || "Failed to save expense.");
    } finally {
      setSaving(false);
    }
  };

  const handleClear = () => {
    setExpenseDate(new Date().toISOString().split("T")[0]);
    setExpenseType(expenseTypes[0] || "");
    setVatRegistrationNumber("");
    setInvoiceFile(null);

    setDetails([
      {
        id: Date.now(),
        description: "",
        amount: "",
        vat: "",
        totalIncludingVat: "",
      },
    ]);
  };

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl">
        {/* Header */}
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={() => setActiveScreen("desktop")}
            className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            &larr; Back to Dashboard
          </button>

          <div>
            <h1 className="text-2xl font-bold text-slate-900">Expense Entry</h1>
            <p className="mt-1 text-sm text-slate-500">
              Record and manage workshop expenses
            </p>
          </div>
        </div>

        {/* Expense Information */}
        <section className="mb-6 rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="text-lg font-semibold text-slate-900">
              Expense Information
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 p-5 md:grid-cols-3">
            {/* Purchase Date */}
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Purchase Date
              </label>

              <input
                type="date"
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              />
            </div>

            {/* Main Category - Actual Admin Only */}
            {isActualAdmin && (
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Main Category
                </label>

                <select
                  value={mainCategoryId}
                  onChange={(e) => {
                    setMainCategoryId(e.target.value);
                    setExpenseType("");
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
                >
                  <option value="">Select Main Category</option>
                  {mainCategories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name_en} — {category.name_ar}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Expense Type */}
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                Expense Type
              </label>

              <select
                value={expenseType}
                onChange={(e) => setExpenseType(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              >
                {filteredExpenseTypes.map((type) => (
                  <option key={type} value={type}>
                    {displayExpenseLabel(type)}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setShowAddCategory((prev) => !prev)}
                className="mt-2 text-sm font-medium text-slate-600 hover:text-slate-900"
              >
                + Add Expense Type
              </button>

              {isActualAdmin && showAddCategory && (
                <div className="mt-3 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-700">
                      Main Category
                    </label>
                    <select
                      value={newSubcategoryMainId}
                      onChange={(e) => setNewSubcategoryMainId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="">Select main category</option>
                      {mainCategories.map((category) => (
                        <option key={category.id} value={category.id}>
                          {category.name_en} — {category.name_ar}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-700">
                      New Subcategory (English)
                    </label>
                    <input
                      type="text"
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value)}
                      placeholder="Enter English subcategory"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-700">
                      New Subcategory (Arabic)
                    </label>
                    <input
                      type="text"
                      dir="rtl"
                      value={newCategoryArabic}
                      onChange={(e) => setNewCategoryArabic(e.target.value)}
                      placeholder="أدخل نوع المصروف بالعربية"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>

                  {categoryError && (
                    <p className="text-sm text-red-600" role="alert">
                      {categoryError}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={addCategory}
                    disabled={categorySaving}
                    className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                  >
                    {categorySaving ? "Saving..." : "Add Subcategory"}
                  </button>
                </div>
              )}
            </div>

            {/* VAT Registration Number */}
            <div>
              <label className="mb-2 block text-sm font-medium text-slate-700">
                VAT Registration Number
              </label>

              <input
                type="text"
                value={vatRegistrationNumber}
                onChange={(e) => setVatRegistrationNumber(e.target.value)}
                placeholder="Enter VAT registration number"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-slate-500 focus:ring-2 focus:ring-slate-200"
              />
            </div>
          </div>
        </section>

        {/* Expense Details */}
        <section className="mb-6 rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Expense Details
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Add the details and amounts related to this expense
              </p>
            </div>

            <button
              type="button"
              onClick={addDetailRow}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-blue-700"
            >
              + Add Detail
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="min-w-[900px] w-full">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase text-slate-500">Description</th>
                  <th className="w-44 px-4 py-3 text-left text-xs font-semibold uppercase text-slate-500">Amount Before VAT</th>
                  <th className="w-36 px-4 py-3 text-left text-xs font-semibold uppercase text-slate-500">VAT 15%</th>
                  <th className="w-44 px-4 py-3 text-left text-xs font-semibold uppercase text-slate-500">Total With VAT *</th>
                  <th className="w-24 px-4 py-3 text-center text-xs font-semibold uppercase text-slate-500">Action</th>
                </tr>
              </thead>
              <tbody>
                {details.map((item) => (
                  <tr key={item.id} className="border-b border-slate-100">
                    <td className="px-4 py-4">
                      <input
                        type="text"
                        value={item.description}
                        onChange={(e) => updateDetail(item.id, "description", e.target.value)}
                        placeholder="Enter expense description"
                        className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500"
                      />
                    </td>
                    <td className="px-4 py-4">
                      <input
                        type="number"
                        value={item.amount}
                        onChange={(e) => updateDetail(item.id, "amount", e.target.value)}
                        placeholder="0.00"
                        className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2.5 text-sm text-slate-700"
                      />
                    </td>
                    <td className="px-4 py-4">
                      <input
                        type="number"
                        value={item.vat}
                        readOnly
                        placeholder="0.00"
                        className="w-full rounded-lg border border-slate-200 bg-slate-100 px-3 py-2.5 text-sm text-slate-700"
                      />
                    </td>
                    <td className="px-4 py-4">
                      <input
                        type="number"
                        min="0.01"
                        step="0.01"
                        required
                        value={item.totalIncludingVat}
                        onChange={(e) => updateDetail(item.id, "totalIncludingVat", e.target.value)}
                        placeholder="Enter total"
                        className="w-full rounded-lg border border-blue-300 bg-blue-50 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500"
                      />
                    </td>
                    <td className="px-4 py-4 text-center">
                      <button
                        type="button"
                        onClick={() => removeDetailRow(item.id)}
                        disabled={details.length === 1}
                        className="rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:text-slate-300"
                      >
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Invoice + Summary */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Expense Invoice */}
          <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-lg font-semibold text-slate-900">
                Expense Invoice
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Upload the supporting expense invoice or document
              </p>
            </div>

            <div className="p-5">
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-6 py-10 text-center transition hover:border-slate-400 hover:bg-slate-100">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white text-xl shadow-sm">
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 16V4" />
                    <path d="m7 9 5-5 5 5" />
                    <path d="M4 16v4h16v-4" />
                  </svg>
                </div>

                <span className="text-sm font-semibold text-slate-700">
                  Click to upload invoice
                </span>

                <span className="mt-1 text-xs text-slate-500">
                  PDF, JPG, JPEG or PNG
                </span>

                <input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={handleInvoiceChange}
                  className="hidden"
                />
              </label>

              {invoiceFile && (
                <div className="mt-4 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">
                      {invoiceFile.name}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {(invoiceFile.size / 1024).toFixed(1)} KB
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setInvoiceFile(null)}
                    className="ml-4 text-sm font-medium text-red-600 hover:text-red-700"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Expense Summary */}
          <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="border-b border-slate-200 px-5 py-4">
              <h2 className="text-lg font-semibold text-slate-900">
                Expense Summary
              </h2>
            </div>

            <div className="p-5">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-slate-600">Subtotal</span>
                  <span className="text-sm font-semibold text-slate-900">
                    &#x20C1; {formatAmount(summary.subtotal)}
                  </span>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-sm text-slate-600">VAT</span>
                  <span className="text-sm font-semibold text-slate-900">
                    &#x20C1; {formatAmount(summary.vat)}
                  </span>
                </div>

                <div className="border-t border-slate-200 pt-4">
                  <div className="flex items-center justify-between">
                    <span className="text-base font-semibold text-slate-900">
                      Grand Total
                    </span>
                    <span className="text-xl font-bold text-slate-900">
                      &#x20C1; {formatAmount(summary.grandTotal)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Bottom Actions */}
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={handleClear}
            className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
          >
            Clear
          </button>

          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="rounded-lg bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Expense"}
          </button>
        </div>
      </div>
    </div>
  );
}
