"use client";

import { useState, useEffect } from "react";
import { ArrowLeft, Plus, Trash2, Upload, FileText, Save } from "lucide-react";

export default function PurchaseEntry({
  setActiveScreen,
  purchaseToEdit = null,
  onCancel,
  onSaved,
}) {
  // PURCHASE_EDIT_FORM_V1
  const isEditing = Boolean(purchaseToEdit?.id);
  const [isSaving, setIsSaving] = useState(false);

  const handleCancel = () => {
    if (isEditing && onCancel) {
      onCancel();
    } else {
      setActiveScreen("purchase-records");
    }
  };
  const today = new Date().toISOString().slice(0, 10);

  const [purchaseDate, setPurchaseDate] = useState(purchaseToEdit?.purchase_date || today);
  const [supplier, setSupplier] = useState(purchaseToEdit?.supplier || "");
  // CW_PURCHASE_PARTNER_V1
  const [supplierId, setSupplierId] = useState(
    purchaseToEdit?.supplier_id || ""
  );
  const [partners, setPartners] = useState([]);
  const [partnerSearch, setPartnerSearch] = useState("");
  const [partnerError, setPartnerError] = useState("");

  useEffect(() => {
    let active = true;

    fetch("/api/crm/customers", { cache: "no-store" })
      .then(async response => {
        if (!response.ok) throw new Error("Unable to load business partners.");
        return response.json();
      })
      .then(data => {
        if (active) setPartners(Array.isArray(data) ? data : []);
      })
      .catch(error => {
        if (active) setPartnerError(error.message);
      });

    return () => { active = false; };
  }, []);

  const partnerName = partner =>
    [partner.first_name, partner.last_name]
      .filter(Boolean).join(" ");

  const visiblePartners = partners.filter(partner =>
    partner.id === supplierId ||
    [
      partnerName(partner),
      partner.customer_number,
      partner.phone,
      partner.customer_vat
    ].join(" ").toLowerCase().includes(
      partnerSearch.trim().toLowerCase()
    )
  );

  const selectSupplier = id => {
    const partner = partners.find(record => record.id === id);

    setSupplierId(id);
    setSupplier(partner ? partnerName(partner) : "");
    setVatRegistrationNumber(partner?.customer_vat || "");
  };

  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState(purchaseToEdit?.supplier_invoice_no || "");
  const [paymentMethod, setPaymentMethod] = useState(purchaseToEdit?.payment_method || "Credit");
  const paymentStatus = "Unpaid";
  const [vatRegistrationNumber, setVatRegistrationNumber] = useState(purchaseToEdit?.vat_registration_number || "");
  const [invoiceFile, setInvoiceFile] = useState(null);

  // PURCHASE_ADDITIONAL_DISCOUNT_V1
  const [additionalDiscount, setAdditionalDiscount] = useState(String(purchaseToEdit?.additional_discount || 0));

  const [items, setItems] = useState(() => {
    if (purchaseToEdit?.purchase_items?.length) {
      return purchaseToEdit.purchase_items.map((item, index) => ({
        id: item.id || `item-${index + 1}`,
        item: item.item_name || "",
        quantity: Number(item.quantity),
        unitPrice: Number(item.unit_price),
        discount: Number(item.discount || 0),
      }));
    }

    return [{
      id: "item-1",
      item: "",
      quantity: 1,
      unitPrice: "",
      discount: 0,
    }];
  });

  const addItem = () => {
    setItems((current) => [
      ...current,
      {
        id: `item-${current.length + 1}-${Math.random().toString(36).slice(2)}`,
        item: "",
        quantity: 1,
        unitPrice: "",
        discount: 0,
      },
    ]);
  };

  const removeItem = (id) => {
    setItems((current) => {
      if (current.length === 1) {
        return current;
      }

      return current.filter((item) => item.id !== id);
    });
  };

  // PURCHASE_TWO_WAY_VAT_V1
  const VAT_RATE = 0.15;

  const numberValue = (value) => {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(0, number) : 0;
  };

  const roundMoney = (value) =>
    Math.round((value + Number.EPSILON) * 100) / 100;

  const calculateItemAmounts = (item) => {
    const quantity = numberValue(item.quantity);
    const unitPrice = numberValue(item.unitPrice);
    const discount = numberValue(item.discount);

    if (item.calculationMode === "total") {
      const total = roundMoney(numberValue(item.totalInput));
      const net = roundMoney(total / (1 + VAT_RATE));
      const vat = roundMoney(total - net);

      return { net, vat, total };
    }

    const net = roundMoney(
      Math.max(quantity * unitPrice - discount, 0)
    );

    const vat = roundMoney(net * VAT_RATE);
    const total = roundMoney(net + vat);

    return { net, vat, total };
  };

  const updateItem = (id, field, value) => {
    setItems((current) =>
      current.map((item) => {
        if (item.id !== id) return item;

        const updated = {
          ...item,
          [field]: value,
        };

        if (field === "totalInput") {
          updated.calculationMode = "total";
        }

        if (field === "unitPrice") {
          updated.calculationMode = "unit";
        }

        if (
          updated.calculationMode === "total" &&
          ["totalInput", "quantity", "discount"].includes(field)
        ) {
          const quantity = numberValue(updated.quantity);
          const discount = numberValue(updated.discount);
          const { net } = calculateItemAmounts(updated);

          updated.unitPrice =
            quantity > 0
              ? Number(((net + discount) / quantity).toFixed(8))
              : "";
        }

        return updated;
      })
    );
  };

  // Preserve existing database convention:
  // purchase_items.line_total excludes VAT.
  const calculateItemTotal = (item) =>
    calculateItemAmounts(item).net;

  // Combined item values excluding VAT,
  // after individual item discounts.
  const subtotal = roundMoney(
    items.reduce(
      (sum, item) => sum + calculateItemAmounts(item).net,
      0
    )
  );

  const appliedAdditionalDiscount = roundMoney(
    Math.min(subtotal, numberValue(additionalDiscount))
  );

  const subtotalAfterDiscount = roundMoney(
    subtotal - appliedAdditionalDiscount
  );

  const vat =
    appliedAdditionalDiscount === 0
      ? roundMoney(
          items.reduce(
            (sum, item) => sum + calculateItemAmounts(item).vat,
            0
          )
        )
      : roundMoney(subtotalAfterDiscount * VAT_RATE);

  const grandTotal = roundMoney(
    subtotalAfterDiscount + vat
  );

  const handleUploadInvoice = (event) => {
    const file = event.target.files?.[0];

    if (file) {
      setInvoiceFile(file);
    }
  };

  const handleSavePurchase = async () => {
    if (isSaving) return;

    if (isEditing && String(purchaseToEdit.payment_status).trim().toLowerCase() !== "unpaid") {
      alert("Only unpaid purchases can be edited.");
      return;
    }

    if (isEditing && paymentStatus === "Partial") {
      alert("Partial payment is not supported during purchase editing.");
      return;
    }
    if ((!isEditing && !supplierId) || !supplier.trim()) {
      alert("Please select a business partner.");
      return;
    }

    if (items.some((item) => !item.item.trim())) {
      alert("Please enter the item / part name for all purchase items.");
      return;
    }

    if (
      items.some((item) =>
        !Number.isFinite(Number(item.quantity)) ||
        Number(item.quantity) <= 0 ||
        item.unitPrice === "" ||
        !Number.isFinite(Number(item.unitPrice)) ||
        Number(item.unitPrice) < 0 ||
        !Number.isFinite(Number(item.discount)) ||
        Number(item.discount) < 0 ||
        (
          item.calculationMode === "total" &&
          (
            item.totalInput === "" ||
            !Number.isFinite(Number(item.totalInput)) ||
            Number(item.totalInput) < 0
          )
        ) ||
        numberValue(item.discount) >
          numberValue(item.quantity) *
          numberValue(item.unitPrice) + 0.000001
      )
    ) {
      alert("Please enter valid quantity, price and discount values.");
      return;
    }

    if (
      !Number.isFinite(Number(additionalDiscount)) ||
      Number(additionalDiscount) < 0 ||
      Number(additionalDiscount) > subtotal
    ) {
      alert("Additional discount must be between zero and subtotal.");
      return;
    }

    const purchaseNo = purchaseToEdit?.purchase_no || `PUR-${purchaseDate.replaceAll("-", "")}-${supplierInvoiceNo || "ENTRY"}`;

    const formData = new FormData();

    formData.append("purchaseNo", purchaseNo);

    if (isEditing) {
      formData.append("purchaseId", purchaseToEdit.id);
    }
    formData.append("purchaseDate", purchaseDate);
    formData.append("supplier", supplier);
    formData.append("supplierId", supplierId);
    formData.append("supplierInvoiceNo", supplierInvoiceNo);
    formData.append("vatRegistrationNumber", vatRegistrationNumber);
    formData.append("paymentMethod", paymentMethod);
    formData.append("paymentStatus", paymentStatus);

    formData.append(
      "items",
      JSON.stringify(
        items.map((item) => ({
          item: item.item,
          quantity: Number(item.quantity) || 1,
          unitPrice: Number(item.unitPrice) || 0,
          discount: Number(item.discount) || 0,
          total: calculateItemTotal(item),
        })),
      ),
    );

    formData.append(
      "additionalDiscount",
      String(appliedAdditionalDiscount)
    );

    formData.append(
      "subtotal",
      String(subtotalAfterDiscount)
    );
    formData.append("vatAmount", String(vat));
    formData.append("grandTotal", String(grandTotal));

    if (invoiceFile) {
      formData.append("invoiceFile", invoiceFile);
    }

    setIsSaving(true);
    try {
      const response = await fetch("/api/purchases", {
        method: isEditing ? "PUT" : "POST",
        body: formData,
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result?.error || "Failed to save purchase");
      }

      console.log("Purchase saved:", result);
      alert(isEditing
        ? "Purchase updated successfully."
        : "Purchase saved successfully.");

      if (isEditing && onSaved) {
        onSaved();
      } else {
        setActiveScreen("purchase-records");
      }
    } catch (error) {
      console.error("Purchase save error:", error);
      alert(error.message || "Failed to save purchase.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800">
      <main className="min-w-0 px-3 py-4 sm:px-6 sm:py-8 lg:px-8">
        {/* Header */}
        <div className="mb-6 flex items-start gap-4">
          <button
            type="button"
            onClick={handleCancel}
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
      transition
      hover:bg-slate-50
    "
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Purchase Records
          </button>

          <div>
            <h1 className="text-3xl font-black text-slate-900">
              {isEditing ? "Edit Purchase" : "Purchase Entry"}
            </h1>

            <p className="mt-1 text-sm font-medium text-slate-500">
              {isEditing
                ? `Editing ${purchaseToEdit.purchase_no}`
                : "Record workshop purchases and supplier invoices."}
            </p>
          </div>
        </div>

        {/* Purchase Information */}
        <div className="mb-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="mb-5 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50">
              <FileText className="h-5 w-5 text-blue-600" />
            </div>

            <div>
              <h2 className="text-lg font-black text-slate-900">
                Purchase Information
              </h2>

              <p className="text-sm font-medium text-slate-500">
                Enter supplier and purchase invoice details.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {/* Purchase Date */}
            <div>
              <label className="mb-2 block text-sm font-bold text-slate-700">
                Purchase Date
              </label>

              <input
                type="date"
                value={purchaseDate}
                onChange={(event) => setPurchaseDate(event.target.value)}
                className="
                  w-full
                  rounded-xl
                  border
                  border-slate-200
                  bg-white
                  px-4
                  py-3
                  text-sm
                  font-semibold
                  text-slate-700
                  outline-none
                  focus:border-blue-500
                  focus:ring-2
                  focus:ring-blue-100
                "
              />
            </div>

            {/* Supplier */}
            <div>
              <label className="mb-2 block text-sm font-bold text-slate-700">
                Supplier / Business Partner
              </label>

              {isEditing ? (
                <div className="rounded-xl border bg-slate-50 p-3">
                  {supplier}
                </div>
              ) : (
                <>
                  <input
                    type="search"
                    value={partnerSearch}
                    onChange={event => setPartnerSearch(event.target.value)}
                    placeholder="Search name, partner number, mobile or VAT..."
                    className="mb-2 w-full rounded-xl border border-slate-200 px-4 py-3 text-sm"
                  />

                  <select
                    value={supplierId}
                    onChange={event => selectSupplier(event.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold"
                  >
                    <option value="">Select Business Partner</option>

                    {visiblePartners.map(partner => (
                      <option key={partner.id} value={partner.id}>
                        {partner.customer_number} - {partnerName(partner)}
                      </option>
                    ))}
                  </select>

                  {partnerError && (
                    <p className="mt-2 text-sm text-red-600">
                      {partnerError}
                    </p>
                  )}

                  <p className="mt-2 text-xs text-slate-500">
                    All business partners are available.
                    Supplier classification is assigned after saving.
                  </p>
                </>
              )}
            </div>

            {/* Supplier Invoice */}
            <div>
              <label className="mb-2 block text-sm font-bold text-slate-700">
                Supplier Invoice No.
              </label>

              <input
                type="text"
                value={supplierInvoiceNo}
                onChange={(event) => setSupplierInvoiceNo(event.target.value)}
                placeholder="Enter invoice number"
                className="
                  w-full
                  rounded-xl
                  border
                  border-slate-200
                  bg-white
                  px-4
                  py-3
                  text-sm
                  font-semibold
                  text-slate-700
                  outline-none
                  placeholder:text-slate-400
                  focus:border-blue-500
                  focus:ring-2
                  focus:ring-blue-100
                "
              />
            </div>

            {/* Payment Method */}
            <div>
              <label className="mb-2 block text-sm font-bold text-slate-700">
                Payment Method
              </label>

              <select
                value={paymentMethod}
                onChange={(event) => setPaymentMethod(event.target.value)}
                className="
                  w-full
                  rounded-xl
                  border
                  border-slate-200
                  bg-white
                  px-4
                  py-3
                  text-sm
                  font-semibold
                  text-slate-700
                  outline-none
                  focus:border-blue-500
                  focus:ring-2
                  focus:ring-blue-100
                "
              >
                <option>Cash</option>
                <option>Bank Transfer</option>
                <option>Card</option>
                <option>Credit</option>
              </select>
            </div>

            {/* Payment Status */}
            <div>
              <label className="mb-2 block text-sm font-bold text-slate-700">
                Payment Status
              </label>

              {/* CW_AUTOMATIC_PURCHASE_STATUS_V1 */}

              <div className="w-full rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">

                <span className="text-sm font-black text-amber-700">
                  Unpaid
                </span>

                <span className="ml-2 text-xs font-semibold text-slate-500">
                  Automatic
                </span>

              </div>

              <p className="mt-2 text-xs font-medium text-slate-500">
                Record actual payments from Purchase Records.
                Payment status and supplier balance update automatically.
              </p>
            </div>

            {/* VAT Registration Number */}
            <div>
              <label className="mb-2 block text-sm font-bold text-slate-700">
                VAT Registration Number
              </label>

              <input
                type="text"
                inputMode="numeric"
                value={vatRegistrationNumber}
                onChange={(event) =>
                  setVatRegistrationNumber(
                    event.target.value.replace(/\D/g, ""),
                  )
                }
                placeholder="Enter VAT registration number"
                className="
      w-full
      rounded-xl
      border
      border-slate-200
      bg-white
      px-4
      py-3
      text-sm
      font-semibold
      text-slate-700
      outline-none
      placeholder:text-slate-400
      focus:border-blue-500
      focus:ring-2
      focus:ring-blue-100
    "
              />
            </div>
          </div>
        </div>

        {/* Purchase Items */}
        <div className="mb-6 rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col items-stretch gap-3 border-b border-slate-200 px-3 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:py-5">
            <div>
              <h2 className="text-lg font-black text-slate-900">
                Purchase Items
              </h2>

              <p className="mt-1 text-sm font-medium text-slate-500">
                Add the parts or materials purchased.
              </p>
            </div>

            <button
              type="button"
              onClick={addItem}
              className="
                inline-flex
                items-center
                gap-2
                rounded-xl
                bg-blue-600
                px-4
                py-2.5
                text-sm
                font-bold
                text-white
                shadow-sm
                transition
                hover:bg-blue-700
              "
            >
              <Plus className="h-4 w-4" />
              Add Item
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="px-5 py-4 text-left text-xs font-black uppercase tracking-wide text-slate-600">
                    #
                  </th>

                  <th className="px-5 py-4 text-left text-xs font-black uppercase tracking-wide text-slate-600">
                    Item / Part
                  </th>

                  <th className="px-5 py-4 text-left text-xs font-black uppercase tracking-wide text-slate-600">
                    Quantity
                  </th>

                  <th className="px-5 py-4 text-left text-xs font-black uppercase tracking-wide text-slate-600">
                    Unit Price
                  </th>

                  <th className="px-5 py-4 text-left text-xs font-black uppercase tracking-wide text-slate-600">
                    Discount
                  </th>

                  <th className="px-5 py-4 text-right text-xs font-black uppercase tracking-wide text-slate-600">
                    VAT 15%
                  </th>

                  <th className="px-5 py-4 text-right text-xs font-black uppercase tracking-wide text-slate-600">
                    Total
                  </th>

                  <th className="px-5 py-4 text-center text-xs font-black uppercase tracking-wide text-slate-600">
                    Action
                  </th>
                </tr>
              </thead>

              <tbody>
                {items.map((item, index) => (
                  <tr
                    key={item.id}
                    className="border-b border-slate-100 last:border-b-0"
                  >
                    <td className="px-5 py-4 text-sm font-bold text-slate-600">
                      {index + 1}
                    </td>

                    <td className="px-5 py-4">
                      <input
                        type="text"
                        value={item.item}
                        onChange={(event) =>
                          updateItem(item.id, "item", event.target.value)
                        }
                        placeholder="Part / material name"
                        className="
                          w-full
                          rounded-lg
                          border
                          border-slate-200
                          px-3
                          py-2.5
                          text-sm
                          font-semibold
                          outline-none
                          focus:border-blue-500
                        "
                      />
                    </td>

                    <td className="px-5 py-4">
                      <input
                        type="number"
                        min="1"
                        value={item.quantity}
                        onChange={(event) =>
                          updateItem(item.id, "quantity", event.target.value)
                        }
                        className="
                          w-24
                          rounded-lg
                          border
                          border-slate-200
                          px-3
                          py-2.5
                          text-sm
                          font-semibold
                          outline-none
                          focus:border-blue-500
                        "
                      />
                    </td>

                    <td className="px-5 py-4">
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={item.unitPrice}
                        onChange={(event) =>
                          updateItem(item.id, "unitPrice", event.target.value)
                        }
                        placeholder="0.00"
                        className="
                          w-32
                          rounded-lg
                          border
                          border-slate-200
                          px-3
                          py-2.5
                          text-sm
                          font-semibold
                          outline-none
                          focus:border-blue-500
                        "
                      />
                    </td>

                    <td className="px-5 py-4">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.discount}
                        onChange={(event) =>
                          updateItem(item.id, "discount", event.target.value)
                        }
                        className="
                          w-28
                          rounded-lg
                          border
                          border-slate-200
                          px-3
                          py-2.5
                          text-sm
                          font-semibold
                          outline-none
                          focus:border-blue-500
                        "
                      />
                    </td>

                    <td className="px-5 py-4 text-right text-sm font-bold text-slate-700">
                      {calculateItemAmounts(item).vat.toFixed(2)}
                    </td>

                    <td className="px-5 py-4 text-right">
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        aria-label="Total including VAT"
                        value={
                          item.calculationMode === "total"
                            ? item.totalInput
                            : calculateItemAmounts(item).total.toFixed(2)
                        }
                        onChange={(event) =>
                          updateItem(
                            item.id,
                            "totalInput",
                            event.target.value
                          )
                        }
                        onBlur={() => {
                          if (item.calculationMode === "total") {
                            updateItem(
                              item.id,
                              "totalInput",
                              calculateItemAmounts(item).total.toFixed(2)
                            );
                          }
                        }}
                        className="w-32 rounded-lg border border-slate-200 bg-blue-50 px-3 py-2.5 text-right text-sm font-black text-blue-700 outline-none focus:border-blue-500"
                      />
                    </td>

                    <td className="px-5 py-4 text-center">
                      <button
                        type="button"
                        onClick={() => removeItem(item.id)}
                        disabled={items.length === 1}
                        className="
                          inline-flex
                          h-9
                          w-9
                          items-center
                          justify-center
                          rounded-lg
                          border
                          border-red-200
                          text-red-500
                          transition
                          hover:bg-red-50
                          disabled:cursor-not-allowed
                          disabled:opacity-30
                        "
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Bottom Section */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Upload Invoice */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="mb-2 text-lg font-black text-slate-900">
              Purchase Invoice
            </h2>

            <p className="mb-5 text-sm font-medium text-slate-500">
              {isEditing
                ? "Existing supplier invoice will be preserved."
                : "Upload the supplier invoice for this purchase."}
            </p>

            <label
              className="
                flex
                min-h-[130px]
                cursor-pointer
                flex-col
                items-center
                justify-center
                rounded-xl
                border-2
                border-dashed
                border-slate-300
                bg-slate-50
                px-6
                py-5
                text-center
                transition
                hover:border-blue-400
                hover:bg-blue-50
              "
            >
              <Upload className="mb-3 h-7 w-7 text-blue-600" />

              <span className="text-sm font-bold text-slate-700">
                {invoiceFile?.name || purchaseToEdit?.invoice_file_name || "Upload Purchase Invoice"}
              </span>

              <span className="mt-1 text-xs font-medium text-slate-400">
                PDF, JPG, PNG
              </span>

              <input
                type="file"
                accept=".pdf,.jpg,.jpeg,.png"
                onChange={handleUploadInvoice}
                disabled={isEditing}
                className="hidden"
              />
            </label>
          </div>

          {/* Totals */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="mb-5 text-lg font-black text-slate-900">
              Purchase Summary
            </h2>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-500">
                  Subtotal (Before VAT)
                </span>

                <span className="text-sm font-bold text-slate-800">
                  ⃁{subtotal.toFixed(2)}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-500">
                  Additional Discount
                </span>

                <input
                  type="number"
                  min="0"
                  max={subtotal}
                  step="0.01"
                  value={additionalDiscount}
                  onChange={(event) =>
                    setAdditionalDiscount(event.target.value)
                  }
                  onFocus={(event) => event.target.select()}
                  className="w-32 rounded-lg border border-slate-200 bg-white px-3 py-2 text-right text-sm font-bold text-slate-800 outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-500">
                  Subtotal After Discount
                </span>

                <span className="text-sm font-bold text-slate-800">
                  SAR {subtotalAfterDiscount.toFixed(2)}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-500">
                  VAT 15%
                </span>

                <span className="text-sm font-bold text-slate-800">
                  ⃁{vat.toFixed(2)}
                </span>
              </div>

              <div className="border-t border-slate-200 pt-4">
                <div className="flex items-center justify-between">
                  <span className="text-base font-black text-slate-900">
                    Grand Total
                  </span>

                  <span className="text-2xl font-black text-blue-600">
                    ⃁{grandTotal.toFixed(2)}
                  </span>
                </div>

                <p className="mt-1 text-right text-xs font-semibold text-slate-400">
                  Including VAT
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={handleCancel}
            className="
              inline-flex
              items-center
              gap-2
              rounded-xl
              border
              border-slate-200
              bg-white
              px-5
              py-3
              text-sm
              font-bold
              text-slate-700
              shadow-sm
              transition
              hover:bg-slate-50
            "
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleSavePurchase}
            disabled={isSaving}
            className="
              inline-flex
              items-center
              gap-2
              rounded-xl
              bg-blue-600
              px-6
              py-3
              text-sm
              font-black
              text-white
              shadow-sm
              transition
              hover:bg-blue-700
            "
          >
            <Save className="h-4 w-4" />
            {isSaving
              ? "Saving..."
              : isEditing
                ? "Save Changes"
                : "Save Purchase"}
          </button>
        </div>
      </main>
    </div>
  );
}
