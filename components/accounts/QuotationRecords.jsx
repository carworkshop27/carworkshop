"use client";

import { ArrowLeft, FileText, Pencil, Trash2 } from "lucide-react";
import QRCode from "react-qr-code";
import { useEffect, useState } from "react";

export default function QuotationRecords({
  setActiveScreen,
  onOpenQuotation,
  currentUser,
  registerInvoice = null,
  onCloseRegisterInvoice = null,
}) {
  // CW_REGISTER_QUOTATION_REPRINT_V1
  const registerReadOnly = Boolean(registerInvoice);
  // WORKSHOP_MANAGER_QUOTATION_PERMISSION_V1
  const canDeleteQuotation = !registerReadOnly && currentUser?.role === "Super User";

  const [quotations, setQuotations] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [quotationToGenerate, setQuotationToGenerate] = useState(null);
  const [issuingQuotation, setIssuingQuotation] = useState(false);
  const [invoiceLayout, setInvoiceLayout] = useState("professional");
  const [generatedInvoices, setGeneratedInvoices] = useState({});
  const [generatedTaxInvoices, setGeneratedTaxInvoices] = useState({});
  const [selectedTaxInvoice, setSelectedTaxInvoiceState] = useState(
    () => registerInvoice
      ? {
          ...registerInvoice,
          printLayout: registerInvoice.printLayout || "professional",
        }
      : null
  );

  const setSelectedTaxInvoice = (value) => {
    if (registerReadOnly) {
      if (value === null) onCloseRegisterInvoice?.();
      return;
    }

    setSelectedTaxInvoiceState(value);
  };
  const [quotationToDelete, setQuotationToDelete] = useState(null);
  const [quotationSearch, setQuotationSearch] = useState("");

  const handleDeleteQuotation = async () => {
    if (!canDeleteQuotation || !quotationToDelete) return;

    const quotationId = quotationToDelete.id;

    if (generatedInvoices[quotationId] || generatedTaxInvoices[quotationId]) {
      alert(
        "This quotation cannot be deleted because an invoice or tax invoice already exists.",
      );
      setQuotationToDelete(null);
      return;
    }

    try {
      const response = await fetch(
        `/api/quotations?id=${encodeURIComponent(quotationId)}`,
        {
          method: "DELETE",
        },
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data?.error || "Failed to delete quotation.");
      }

      setQuotations((previous) =>
        previous.filter((quotation) => quotation.id !== quotationId),
      );

      setQuotationToDelete(null);
      alert("Quotation deleted successfully.");
    } catch (error) {
      console.error("Delete quotation error:", error);
      alert(error.message || "Failed to delete quotation.");
    }
  };

  const handleGenerateInvoice = async () => {
    if (registerReadOnly) return;
    if (!quotationToGenerate || issuingQuotation) return;

    if (
      generatedInvoices[quotationToGenerate.id] ||
      generatedTaxInvoices[quotationToGenerate.id]
    ) {
      alert("This quotation already has an issued invoice.");
      setQuotationToGenerate(null);
      return;
    }

    setIssuingQuotation(true);

    try {
      const response = await fetch("/api/quotation-invoices/issue", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          quotationId: quotationToGenerate.id,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result?.error || "Failed to generate quotation invoices."
        );
      }

      if (!result?.invoice || !result?.taxInvoice) {
        throw new Error("Incomplete invoice issuance response.");
      }

      // CW_QUOTATION_CENTRAL_ISSUANCE_V1
      const officialNumber = result.invoice.invoice_no;

      if (
        !/^CW-INV-[0-9]{6,}$/.test(officialNumber || "") ||
        officialNumber !== result.taxInvoice.tax_invoice_no ||
        !result.invoice.zatca_qr_payload ||
        result.invoice.zatca_qr_payload !==
          result.taxInvoice.zatca_qr_payload ||
        !result.invoice.zatca_issued_at ||
        result.invoice.zatca_issued_at !==
          result.taxInvoice.zatca_issued_at ||
        String(result.invoice.quotation_id) !==
          String(quotationToGenerate.id) ||
        String(result.taxInvoice.quotation_id) !==
          String(quotationToGenerate.id)
      ) {
        throw new Error(
          "Issuance response could not be confirmed. Reload records before retrying."
        );
      }

      setGeneratedInvoices((previous) => ({
        ...previous,
        [quotationToGenerate.id]: true,
      }));

      setGeneratedTaxInvoices((previous) => ({
        ...previous,
        [quotationToGenerate.id]: result.taxInvoice,
      }));

      setQuotationToGenerate(null);

      alert(
        `Invoice and tax-invoice generated successfully.\nInvoice No.: ${result.invoice.invoice_no}\nTax Invoice No.: ${result.taxInvoice.tax_invoice_no}`
      );
    } catch (error) {
      console.error("Generate invoice error:", error);
      alert(error.message || "Failed to generate invoice.");
    } finally {
      setIssuingQuotation(false);
    }
  };
  useEffect(() => {
    let cancelled = false;

    const loadQuotations = async () => {
      if (registerReadOnly) {
        setIsLoading(false);
        return;
      }
      try {
        const [quotationsResponse, invoicesResponse, taxInvoicesResponse] =
          await Promise.all([
            fetch("/api/quotations"),
            fetch("/api/invoices"),
            fetch("/api/tax-invoice"),
          ]);

        const quotationsData = await quotationsResponse.json();
        const invoicesData = await invoicesResponse.json();
        const taxInvoicesData = await taxInvoicesResponse.json();

        if (!quotationsResponse.ok) {
          throw new Error(
            quotationsData?.error || "Failed to load quotation records.",
          );
        }

        if (!invoicesResponse.ok) {
          throw new Error(invoicesData?.error || "Failed to load invoices.");
        }

        if (!taxInvoicesResponse.ok) {
          throw new Error(
            taxInvoicesData?.error || "Failed to load tax invoices.",
          );
        }

        if (!cancelled) {
          const quotationList = Array.isArray(quotationsData)
            ? quotationsData
            : [];

          const invoiceList = Array.isArray(invoicesData) ? invoicesData : [];

          const taxInvoiceList = Array.isArray(taxInvoicesData)
            ? taxInvoicesData
            : [];

          const savedInvoices = {};
          const savedTaxInvoices = {};

          invoiceList.forEach((invoice) => {
            if (invoice?.quotation_id) {
              savedInvoices[invoice.quotation_id] = true;
            }
          });

          taxInvoiceList.forEach((taxInvoice) => {
            if (taxInvoice?.quotation_id) {
              savedTaxInvoices[taxInvoice.quotation_id] = taxInvoice;
            }
          });

          setQuotations(quotationList);
          setGeneratedInvoices(savedInvoices);
          setGeneratedTaxInvoices(savedTaxInvoices);
          setIsLoading(false);
        }
      } catch (error) {
        if (!cancelled) {
          console.error("Load quotation records error:", error);
          setIsLoading(false);
          alert(error.message || "Failed to load quotation records.");
        }
      }
    };

    loadQuotations();

    return () => {
      cancelled = true;
    };
  }, []);

  const formatDate = (dateValue) => {
    if (!dateValue) return "-";

    const date = new Date(dateValue);

    if (Number.isNaN(date.getTime())) {
      return dateValue;
    }

    return date.toLocaleDateString("en-GB");
  };

  const normalizedQuotationSearch = quotationSearch.trim().toLowerCase();

  const filteredQuotations = quotations.filter((quotation) => {
    if (!normalizedQuotationSearch) return true;

    const displayedDate = formatDate(
      quotation.quotation_date || quotation.created_at,
    );

    const searchableValues = [
      quotation.quotation_no,
      quotation.customer_name,
      quotation.address,
      quotation.contact_number,
      quotation.email,
      displayedDate,
    ];

    return searchableValues.some((value) =>
      String(value || "").toLowerCase().includes(normalizedQuotationSearch),
    );
  });

  const getQuotationTotal = (quotation) => {
    if (
      quotation?.total != null ||
      quotation?.grand_total != null ||
      quotation?.quotation_total != null
    ) {
      return Number(
        quotation.total ??
          quotation.grand_total ??
          quotation.quotation_total ??
          0,
      ).toFixed(2);
    }

    const items = Array.isArray(quotation?.items)
      ? quotation.items
      : [];

    const subtotal = items.reduce(
      (sum, item) =>
        sum + (Number(item.quantity) || 0) * (Number(item.unit_price) || 0),
      0
    );

    const itemDiscount = items.reduce((sum, item) => {
      const gross = (Number(item.quantity) || 0) *
        (Number(item.unit_price) || 0);

      return sum + gross * (Number(item.discount_percent) || 0) / 100;
    }, 0);

    const taxableAmount = subtotal - itemDiscount;
    const vatAmount = taxableAmount * 0.15;
    const additionalDiscount = Number(quotation?.additional_discount) || 0;

    return Math.max(
      0,
      taxableAmount + vatAmount - additionalDiscount
    ).toFixed(2);
  };

  if (selectedTaxInvoice) {
    const items = Array.isArray(selectedTaxInvoice.items)
      ? selectedTaxInvoice.items
      : [];

    const subtotal = Number(selectedTaxInvoice.subtotal || 0);
    const discount = Number(selectedTaxInvoice.discount || 0);

    const taxableAmount = Number(
      selectedTaxInvoice.taxable_amount ??
        selectedTaxInvoice.taxableAmount ??
        subtotal - discount,
    );

    const vatRate = Number(
      selectedTaxInvoice.vat_rate ?? selectedTaxInvoice.vatRate ?? 15,
    );

    const vatAmount = Number(
      selectedTaxInvoice.vat_amount ??
        selectedTaxInvoice.vatAmount ??
        taxableAmount * (vatRate / 100),
    );

    const additionalDiscount = Math.max(
      0,
      Number(
        selectedTaxInvoice.additional_discount ??
        selectedTaxInvoice.additionalDiscount ??
        0
      )
    );

    const isZatcaInvoice = Boolean(selectedTaxInvoice.zatca_qr_payload);

    const beforeAdditional = isZatcaInvoice
      ? Number((
          items.reduce(
            (sum, item) => sum + Number(item.total ?? 0),
            0
          )
        ).toFixed(2))
      : taxableAmount + vatAmount;

    const totalAmount = Number(
      selectedTaxInvoice.total_amount ??
      selectedTaxInvoice.totalAmount ??
      Math.max(0, beforeAdditional - additionalDiscount)
    );

    const taxInvoiceNumber =
      selectedTaxInvoice.tax_invoice_no ||
      "UNASSIGNED";

    const issueDateValue = selectedTaxInvoice.zatca_qr_payload
      ? (
          selectedTaxInvoice.zatca_issued_at ||
          selectedTaxInvoice.issue_date ||
          selectedTaxInvoice.invoice_date
        )
      : (
          selectedTaxInvoice.invoice_date ||
          selectedTaxInvoice.tax_invoice_date ||
          selectedTaxInvoice.created_at
        );

    const issueDate = issueDateValue
      ? new Date(issueDateValue).toLocaleDateString("en-GB", { timeZone: "Asia/Riyadh" })
      : "N/A";

    const issueTime = issueDateValue
      ? new Date(issueDateValue).toLocaleTimeString("en-GB", { timeZone: "Asia/Riyadh",
          hour: "2-digit",
          minute: "2-digit",
        })
      : "N/A";

    const supplyDate = issueDate;

    const formatAmount = (value) => Number(value || 0).toFixed(2);

    const numberToWords = (value) => {
      const ones = [
        "Zero",
        "One",
        "Two",
        "Three",
        "Four",
        "Five",
        "Six",
        "Seven",
        "Eight",
        "Nine",
        "Ten",
        "Eleven",
        "Twelve",
        "Thirteen",
        "Fourteen",
        "Fifteen",
        "Sixteen",
        "Seventeen",
        "Eighteen",
        "Nineteen",
      ];

      const tens = [
        "",
        "",
        "Twenty",
        "Thirty",
        "Forty",
        "Fifty",
        "Sixty",
        "Seventy",
        "Eighty",
        "Ninety",
      ];

      const underThousand = (number) => {
        if (number < 20) return ones[number];

        if (number < 100) {
          return `${tens[Math.floor(number / 10)]}${
            number % 10 ? ` ${ones[number % 10]}` : ""
          }`;
        }

        return `${ones[Math.floor(number / 100)]} Hundred${
          number % 100 ? ` ${underThousand(number % 100)}` : ""
        }`;
      };

      const integerValue = Math.floor(Number(value || 0));

      if (integerValue === 0) return "Zero";

      if (integerValue < 1000) {
        return underThousand(integerValue);
      }

      if (integerValue < 1000000) {
        return `${underThousand(Math.floor(integerValue / 1000))} Thousand${
          integerValue % 1000 ? ` ${underThousand(integerValue % 1000)}` : ""
        }`;
      }

      return `${underThousand(Math.floor(integerValue / 1000000))} Million${
        integerValue % 1000000
          ? ` ${underThousand(integerValue % 1000000)}`
          : ""
      }`;
    };

    const numberToArabicWords = (value, feminine = false) => {
      const n = Math.floor(Number(value));

      const ones = [
        "صفر", "واحد", "اثنان", "ثلاثة", "أربعة",
        "خمسة", "ستة", "سبعة", "ثمانية", "تسعة"
      ];

      const feminineOnes = [
        "صفر", "واحدة", "اثنتان", "ثلاث", "أربع",
        "خمس", "ست", "سبع", "ثمان", "تسع"
      ];

      const tens = [
        "", "", "عشرون", "ثلاثون", "أربعون",
        "خمسون", "ستون", "سبعون", "ثمانون", "تسعون"
      ];

      const hundreds = [
        "", "مائة", "مائتان", "ثلاثمائة", "أربعمائة",
        "خمسمائة", "ستمائة", "سبعمائة",
        "ثمانمائة", "تسعمائة"
      ];

      const units = feminine ? feminineOnes : ones;

      if (n < 10) return units[n];

      if (n === 10) return feminine ? "عشر" : "عشرة";
      if (n === 11) return feminine ? "إحدى عشرة" : "أحد عشر";
      if (n === 12) return feminine ? "اثنتا عشرة" : "اثنا عشر";

      if (n < 20) {
        return units[n - 10] + (feminine ? " عشرة" : " عشر");
      }

      if (n < 100) {
        const remainder = n % 10;
        return [
          remainder ? units[remainder] : "",
          tens[Math.floor(n / 10)]
        ].filter(Boolean).join(" و");
      }

      if (n < 1000) {
        return [
          hundreds[Math.floor(n / 100)],
          n % 100 ? numberToArabicWords(n % 100, feminine) : ""
        ].filter(Boolean).join(" و");
      }

      const scale = n >= 1000000 ? 1000000 : 1000;
      const count = Math.floor(n / scale);
      const remainder = n % scale;

      const singular = scale === 1000000 ? "مليون" : "ألف";
      const dual = scale === 1000000 ? "مليونان" : "ألفان";
      const plural = scale === 1000000 ? "ملايين" : "آلاف";

      const prefix =
        count === 1 ? singular :
        count === 2 ? dual :
        count <= 10
          ? numberToArabicWords(count) + " " + plural
          : numberToArabicWords(count) + " " + (count % 100 >= 11 ? singular + "ًا" : singular);

      return [
        prefix,
        remainder ? numberToArabicWords(remainder, feminine) : ""
      ].filter(Boolean).join(" و");
    };

    const totalHalalas = Math.round(totalAmount * 100);
    const wholeRiyals = Math.floor(totalHalalas / 100);
    const remainingHalalas = totalHalalas % 100;

    const formatArabicRiyals = (n) => {
      if (n === 0) return "صفر ريال سعودي";
      if (n === 1) return "ريال سعودي واحد";
      if (n === 2) return "ريالان سعوديان";

      if (n >= 3 && n <= 10) {
        return numberToArabicWords(n) + " ريالات سعودية";
      }

      const remainder = n % 100;

      if (n >= 100 && remainder >= 1 && remainder <= 10) {
        return formatArabicRiyals(n - remainder) +
          " و" + formatArabicRiyals(remainder);
      }

      if (remainder === 0) {
        let words = numberToArabicWords(n);

        words = words
          .replace(/مائتان$/, "مائتا")
          .replace(/ألفان$/, "ألفا")
          .replace(/مليونان$/, "مليونا");

        return words + " ريال سعودي";
      }

      return numberToArabicWords(n) + " ريالاً سعودياً";
    };

    const arabicRiyals = formatArabicRiyals(wholeRiyals);

    const arabicHalalas =
      remainingHalalas === 1 ? "هللة واحدة" :
      remainingHalalas === 2 ? "هللتان" :
      remainingHalalas >= 3 && remainingHalalas <= 10
        ? numberToArabicWords(remainingHalalas, true) + " هللات"
        : numberToArabicWords(remainingHalalas, true) + " هللة";

    const amountInArabicWords =
      "فقط " +
      [
        wholeRiyals > 0 || remainingHalalas === 0
          ? arabicRiyals : "",
        remainingHalalas > 0 ? arabicHalalas : ""
      ].filter(Boolean).join(" و") +
      " لا غير";

const amountInWords =
      `${numberToWords(wholeRiyals)} Saudi ${wholeRiyals === 1 ? "Riyal" : "Riyals"}` +
      (remainingHalalas > 0
        ? ` and ${numberToWords(remainingHalalas)} ${remainingHalalas === 1 ? "Halala" : "Halalas"}`
        : "") +
      " Only";

    const qrData = JSON.stringify({
      invoiceNo: taxInvoiceNumber,
      workshopName: "AutoFix Pro",
      vatNumber: "VAT NUMBER",
      invoiceTotal: totalAmount.toFixed(2),
      vatTotal: vatAmount.toFixed(2),
    });

    return (
      <div className="min-h-screen bg-slate-100 p-6 text-slate-900">
        <div className="mx-auto max-w-7xl">
          {/* TOP CONTROLS */}
          <div className="mb-4 flex flex-wrap items-center gap-3 print:hidden">
            <span className="text-sm font-bold text-slate-700">
              Print Layout / نموذج الطباعة:
            </span>
            <select
              value={selectedTaxInvoice.printLayout || "professional"}
              onChange={(event) =>
                setSelectedTaxInvoice((previous) => ({
                  ...previous,
                  printLayout: event.target.value,
                }))
              }
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold"
            >
              <option value="professional">
                Professional Invoice / فاتورة احترافية
              </option>
              <option value="workshop">
                Detailed Workshop Invoice / فاتورة ورشة تفصيلية
              </option>
            </select>
          </div>
          <div className="mb-4 flex flex-wrap items-center gap-3 print:hidden">
            <span className="text-sm font-bold text-slate-700">
              Print Layout / نموذج الطباعة:
            </span>
            <select
              value={selectedTaxInvoice.printLayout || "professional"}
              onChange={(event) =>
                setSelectedTaxInvoice((previous) => ({
                  ...previous,
                  printLayout: event.target.value,
                }))
              }
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold"
            >
              <option value="professional">
                Professional Invoice / فاتورة احترافية
              </option>
              <option value="workshop">
                Detailed Workshop Invoice / فاتورة ورشة تفصيلية
              </option>
            </select>
          </div>
          <div className="mb-4 flex items-center justify-between print:hidden">
            <button
              type="button"
              onClick={() => {
                setSelectedTaxInvoice(null);
                setActiveScreen("quotation-records");
              }}
              className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm transition hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Quotation Records
            </button>

            <button
              type="button"
              onClick={() => {
                const originalTitle = document.title;
                document.title = taxInvoiceNumber;
                try {
                  window.print();
                } finally {
                  setTimeout(() => {
                    document.title = originalTitle;
                  }, 1000);
                }
              }}
              className="rounded-lg bg-blue-600 px-5 py-2.5 font-bold text-white shadow-sm transition hover:bg-blue-700"
            >
              Print Tax Invoice
            </button>
          </div>

          <style jsx global>{`
            .professional-invoice-layout {
              max-width: 850px;
              margin: 0 auto;
              padding: 24px;
              border: 1px solid #cbd5e1;
              box-shadow: 0 10px 25px rgba(15, 23, 42, 0.08);
            }

            .workshop-invoice-layout {
              max-width: 1100px;
              margin: 0 auto;
              padding: 20px;
              border: 3px solid #334155;
              box-shadow: 0 10px 25px rgba(15, 23, 42, 0.08);
            }

            .workshop-invoice-layout table thead {
              background: #dbeafe;
            }

            .workshop-invoice-layout table th {
              font-weight: 800;
            }

            @media print {
              @page {
                size: A4 portrait;
                margin: 8mm;
              }

              html,
              body {
                margin: 0 !important;
                padding: 0 !important;
                background: white !important;
              }

              body:has(.tax-invoice-print) *:not(.tax-invoice-print):not(.tax-invoice-print *):not(:has(.tax-invoice-print)) {
                display: none !important;
              }

              body:has(.tax-invoice-print) *:has(.tax-invoice-print) {
                display: block !important;
                position: static !important;
                width: 100% !important;
                max-width: none !important;
                height: auto !important;
                min-height: 0 !important;
                margin: 0 !important;
                padding: 0 !important;
                overflow: visible !important;
                background: white !important;
                transform: none !important;
              }

              .tax-invoice-print {
                position: static !important;
                width: 100% !important;
                max-width: none !important;
                margin: 0 !important;
                padding: 0 !important;
                box-sizing: border-box !important;
                background: white !important;
                print-color-adjust: exact;
                -webkit-print-color-adjust: exact;
              }

              .tax-invoice-print tr {
                break-inside: avoid;
                page-break-inside: avoid;
              }

              .tax-invoice-print thead {
                display: table-header-group;
              }

              .professional-invoice-layout,
              .workshop-invoice-layout {
                max-width: none;
                margin: 0;
                padding: 8mm;
                border: none;
                box-shadow: none;
              }

              .workshop-invoice-layout table thead {
                background: #dbeafe !important;
                print-color-adjust: exact;
                -webkit-print-color-adjust: exact;
              }
            }
          `}</style>
          <div className={`tax-invoice-print bg-white text-slate-900 ${
              selectedTaxInvoice.printLayout === "workshop"
                ? "workshop-invoice-layout"
                : "professional-invoice-layout"
            }`}>
            {/* =====================================================
              HEADER
          ===================================================== */}

            <div className="border border-slate-300">
              <div className="grid min-h-[105px] grid-cols-[1fr_2fr_1fr]">
                {/* LOGO */}
                <div className="flex items-center justify-center border-r border-slate-300 p-4">
                  <img
                    src="/images/garage-logo.png"
                    alt="Garage Altalaa Fahir"
                    className="h-auto w-64 object-contain"
                  />
                </div>

                {/* TITLE */}
                <div className="flex flex-col items-center justify-center px-4 text-center">
                  <div dir="rtl" className="text-xl font-bold">
                    فاتورة ضريبية مبسطة
                  </div>

                  <div className="mt-2 text-xl font-semibold">
                    Simplified Tax Invoice
                  </div>
                </div>

                {/* QR */}
                <div className="flex items-center justify-center border-l border-slate-300 p-4">
                  <div className="flex flex-col items-center justify-center">
                    <div className="bg-white p-4">
                      {selectedTaxInvoice?.zatca_qr_payload ? (<QRCode
                        value={selectedTaxInvoice.zatca_qr_payload.replace(/[\r\n]/g, "")}
                        size={120}
                        bgColor="#ffffff"
                        fgColor="#000000"
                        level="M"
                      />) : null}
                    </div>

                    <div className="mt-1 text-[8px] font-semibold text-slate-500">
                      Scan for invoice details
                    </div>
                  </div>
                </div>
              </div>

              {/* ===================================================
                SELLER INFORMATION
            =================================================== */}

              <div className="border-t border-slate-300">
                <div className="grid grid-cols-[1fr_2fr_1fr] text-xs">
                  <div className="border-r border-slate-300 p-2 font-bold">
                    Seller Name:
                  </div>

                  <div className="border-r border-slate-300 p-2">
                    {isZatcaInvoice ? "مركز الطلاء الفاخر" : "AutoFix Pro"}
                  </div>

                  <div dir="rtl" className="p-2 text-right font-bold">
                    اسم البائع :
                  </div>
                </div>

                <div className="grid grid-cols-[1fr_2fr_1fr] border-t border-slate-300 text-xs">
                  <div className="border-r border-slate-300 p-2 font-bold">
                    Address:
                  </div>

                  <div className="border-r border-slate-300 p-2">
                    Building 8693, Hamza Yaqut Sadawi Street,
                    <br />
                    Industrial 1 District, Jeddah 23796,
                    <br />
                    Secondary No. 4232, Saudi Arabia
                  </div>

                  <div dir="rtl" className="p-2 text-right font-bold">
                    العنوان :
                  </div>
                </div>

                <div className="grid grid-cols-[1fr_2fr_1fr] border-t border-slate-300 text-xs">
                  <div className="border-r border-slate-300 p-2 font-bold">
                    VAT No:
                  </div>

                  <div className="border-r border-slate-300 p-2">
                    {isZatcaInvoice ? "300096253100003" : "VAT NUMBER"}
                  </div>

                  <div dir="rtl" className="p-2 text-right font-bold">
                    الرقم الضريبي :
                  </div>
                </div>

                <div className="grid grid-cols-[1fr_2fr_1fr] border-t border-slate-300 text-xs">
                  <div className="border-r border-slate-300 p-2 font-bold">
                    CR Number:
                  </div>

                  <div className="border-r border-slate-300 p-2">7052309825</div>

                  <div dir="rtl" className="p-2 text-right font-bold">
                    رقم السجل التجاري :
                  </div>
                </div>
              </div>

              {/* ===================================================
                TAX INVOICE INFORMATION
            =================================================== */}

              <div className="border-t border-slate-300">
                <div className="grid grid-cols-[1fr_2fr_1fr] text-xs">
                  <div className="border-r border-slate-300 p-2 font-bold">
                    Tax Invoice No:
                  </div>

                  <div className="border-r border-slate-300 p-2">
                    {taxInvoiceNumber}
                  </div>

                  <div dir="rtl" className="p-2 text-right font-bold">
                    رقم الفاتورة الضريبية :
                  </div>
                </div>

                <div className="grid grid-cols-[1fr_2fr_1fr] border-t border-slate-300 text-xs">
                  <div className="border-r border-slate-300 p-2 font-bold">
                    Tax Invoice Issue Date:
                  </div>

                  <div className="border-r border-slate-300 p-2">
                    {issueDate}
                  </div>

                  <div dir="rtl" className="p-2 text-right font-bold">
                    تاريخ إصدار الفاتورة :
                  </div>
                </div>

                <div className="grid grid-cols-[1fr_2fr_1fr] border-t border-slate-300 text-xs">
                  <div className="border-r border-slate-300 p-2 font-bold">
                    Tax Invoice Issue Time:
                  </div>

                  <div className="border-r border-slate-300 p-2">
                    {issueTime}
                  </div>

                  <div dir="rtl" className="p-2 text-right font-bold">
                    وقت إصدار الفاتورة :
                  </div>
                </div>

                <div className="grid grid-cols-[1fr_2fr_1fr] border-t border-slate-300 text-xs">
                  <div className="border-r border-slate-300 p-2 font-bold">
                    Supply Date:
                  </div>

                  <div className="border-r border-slate-300 p-2">
                    {supplyDate}
                  </div>

                  <div dir="rtl" className="p-2 text-right font-bold">
                    تاريخ التوريد :
                  </div>
                </div>
              </div>

              {/* ===================================================
                CUSTOMER INFORMATION
            =================================================== */}

              <div className="border-t border-slate-300">
                <div className="grid grid-cols-[1fr_2fr_1fr] text-xs">
                  <div className="border-r border-slate-300 p-2 font-bold">
                    Customer Name:
                  </div>

                  <div className="border-r border-slate-300 p-2">
                    {selectedTaxInvoice.customer_name || "N/A"}
                  </div>

                  <div dir="rtl" className="p-2 text-right font-bold">
                    اسم العميل :
                  </div>
                </div>

                <div className="grid grid-cols-[1fr_2fr_1fr] border-t border-slate-300 text-xs">
                  <div className="border-r border-slate-300 p-2 font-bold">
                    Address:
                  </div>

                  <div className="border-r border-slate-300 p-2">
                    {selectedTaxInvoice.address || "N/A"}
                  </div>

                  <div dir="rtl" className="p-2 text-right font-bold">
                    العنوان :
                  </div>
                </div>

                <div className="grid grid-cols-[1fr_2fr_1fr] border-t border-slate-300 text-xs">
                  <div className="border-r border-slate-300 p-2 font-bold">
                    VAT No:
                  </div>

                  <div className="border-r border-slate-300 p-2">
                    {selectedTaxInvoice.customer_vat_number || "N/A"}
                  </div>

                  <div dir="rtl" className="p-2 text-right font-bold">
                    الرقم الضريبي :
                  </div>
                </div>

                <div className="grid grid-cols-[1fr_2fr_1fr] border-t border-slate-300 text-xs">
                  <div className="border-r border-slate-300 p-2 font-bold">
                    Customer CR Number:
                  </div>

                  <div className="border-r border-slate-300 p-2">
                    {selectedTaxInvoice.customer_cr_number || "N/A"}
                  </div>

                  <div dir="rtl" className="p-2 text-right font-bold">
                    رقم السجل التجاري للعميل :
                  </div>
                </div>

                <div className="grid grid-cols-[1fr_2fr_1fr] border-t border-slate-300 text-xs">
                  <div className="border-r border-slate-300 p-2 font-bold">
                    Quotation No:
                  </div>

                  <div className="border-r border-slate-300 p-2">
                    {selectedTaxInvoice.quotation_no || "N/A"}
                  </div>

                  <div dir="rtl" className="p-2 text-right font-bold">
                    رقم العرض السعري :
                  </div>
                </div>
              </div>
            </div>

            {/* =====================================================
              QUOTATION ITEMS ONLY
          ===================================================== */}

            <div className="mt-4 overflow-hidden border border-slate-300">
              <table className="w-full border-collapse text-[10px]">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="border border-slate-300 p-2 text-center">
                      S.No
                      <br />
                      الرقم
                    </th>

                    <th className="border border-slate-300 p-2 text-center">
                      Description
                      <br />
                      وصف
                    </th>

                    <th className="border border-slate-300 p-2 text-center">
                      Qty
                      <br />
                      كمية
                    </th>

                    <th className="border border-slate-300 p-2 text-center">
                      Unit Price
                      <br />
                      سعر الوحدة
                    </th>

                    <th className="border border-slate-300 p-2 text-center">
                      Discount/Unit
                      <br />
                      خصم
                    </th>

                    <th className="border border-slate-300 p-2 text-center">
                      Taxable Amount
                      <br />
                      المبلغ الخاضع للضريبة
                    </th>

                    <th className="border border-slate-300 p-2 text-center">
                      VAT Rate
                      <br />
                      قيمة الضريبة %
                    </th>

                    <th className="border border-slate-300 p-2 text-center">
                      VAT Amount
                      <br />
                      قيمة الضريبة
                    </th>

                    <th className="border border-slate-300 p-2 text-center">
                      Total Amount
                      <br />
                      المبلغ الإجمالي
                    </th>
                  </tr>
                </thead>

                <tbody>
                  {items.length === 0 ? (
                    <tr>
                      <td
                        colSpan="9"
                        className="border border-slate-300 p-5 text-center text-slate-500"
                      >
                        No quotation items recorded.
                      </td>
                    </tr>
                  ) : (
                    items.map((item, index) => {
                      const quantity = Number(item.quantity || 0);

                      const unitPrice = Number(
                        item.unit_price ?? item.unitPrice ?? 0,
                      );

                      const amount = Number(
                        isZatcaInvoice
                          ? (item.amount ?? quantity * unitPrice)
                          : (item.total ?? quantity * unitPrice)
                      );

                      const itemDiscount = Number(
                        item.discount ?? item.discount_amount ?? 0,
                      );

                      const taxableItemAmount = Math.max(
                        0,
                        amount - itemDiscount,
                      );

                      const rowVat = isZatcaInvoice && item.vat_amount != null ? Number(item.vat_amount) : taxableItemAmount * (vatRate / 100);

                      const rowTotal = isZatcaInvoice && item.total != null ? Number(item.total) : taxableItemAmount + rowVat;

                      return (
                        <tr key={index}>
                          <td className="border border-slate-300 p-2 text-center">
                            {index + 1}
                          </td>

                          <td className="border border-slate-300 p-2">
                            {item.description || "-"}
                          </td>

                          <td className="border border-slate-300 p-2 text-center">
                            {quantity}
                          </td>

                          <td className="border border-slate-300 p-2 text-right">
                            {formatAmount(unitPrice)}
                          </td>

                          <td className="border border-slate-300 p-2 text-right">
                            {formatAmount(itemDiscount)}
                          </td>

                          <td className="border border-slate-300 p-2 text-right">
                            {formatAmount(taxableItemAmount)}
                          </td>

                          <td className="border border-slate-300 p-2 text-center">
                            {vatRate.toFixed(2)}
                          </td>

                          <td className="border border-slate-300 p-2 text-right">
                            {formatAmount(rowVat)}
                          </td>

                          <td className="border border-slate-300 p-2 text-right">
                            {formatAmount(rowTotal)}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* =====================================================
              TOTALS
          ===================================================== */}

            <div className="mt-3 flex justify-end">
              <table className="w-[52%] border-collapse text-xs">
                <tbody>
                  <tr>
                    <td className="border border-slate-300 p-2 font-semibold">
                      Total amount before discount
                    </td>

                    <td
                      dir="rtl"
                      className="border border-slate-300 p-2 text-right font-semibold"
                    >
                      المبلغ الإجمالي قبل الخصم
                    </td>

                    <td className="border border-slate-300 p-2 text-right">
                      {formatAmount(subtotal)}
                    </td>
                  </tr>

                  <tr>
                    <td className="border border-slate-300 p-2 font-semibold">
                      Discount amount
                    </td>

                    <td
                      dir="rtl"
                      className="border border-slate-300 p-2 text-right font-semibold"
                    >
                      مقدار الخصم
                    </td>

                    <td className="border border-slate-300 p-2 text-right">
                      {formatAmount(discount)}
                    </td>
                  </tr>

                  {isZatcaInvoice ? (
                    <>
                  <tr>
                    <td className="border border-slate-300 p-2 font-semibold">
                      Amount Before Additional Discount
                    </td>
                    <td className="border border-slate-300 p-2 text-right" dir="rtl"></td>
                    <td className="border border-slate-300 p-2 text-right">
                      {formatAmount(beforeAdditional)}
                    </td>
                  </tr>

                  <tr>
                    <td className="border border-slate-300 p-2 font-semibold">
                      Additional Discount
                    </td>
                    <td className="border border-slate-300 p-2 text-right" dir="rtl"></td>
                    <td className="border border-slate-300 p-2 text-right">
                      {formatAmount(additionalDiscount)}
                    </td>
                  </tr>

                  <tr>
                    <td className="border border-slate-300 p-2 font-semibold">
                      Total Taxable Amount
                    </td>
                    <td className="border border-slate-300 p-2 text-right" dir="rtl"></td>
                    <td className="border border-slate-300 p-2 text-right">
                      {formatAmount(taxableAmount)}
                    </td>
                  </tr>

                  <tr>
                    <td className="border border-slate-300 p-2 font-semibold">
                      Total VAT
                    </td>
                    <td className="border border-slate-300 p-2 text-right" dir="rtl"></td>
                    <td className="border border-slate-300 p-2 text-right">
                      {formatAmount(vatAmount)}
                    </td>
                  </tr>
                    </>
                  ) : (
                    <>
                  <tr>
                    <td className="border border-slate-300 p-2 font-semibold">
                      Total Taxable Amount
                    </td>

                    <td
                      dir="rtl"
                      className="border border-slate-300 p-2 text-right font-semibold"
                    >
                      إجمالي المبلغ الخاضع للضريبة
                    </td>

                    <td className="border border-slate-300 p-2 text-right">
                      {formatAmount(taxableAmount)}
                    </td>
                  </tr>

                  <tr>
                    <td className="border border-slate-300 p-2 font-semibold">
                      Total VAT
                    </td>

                    <td
                      dir="rtl"
                      className="border border-slate-300 p-2 text-right font-semibold"
                    >
                      إجمالي ضريبة القيمة المضافة
                    </td>

                    <td className="border border-slate-300 p-2 text-right">
                      {formatAmount(vatAmount)}
                    </td>
                  </tr>

                  <tr>
                    <td className="border border-slate-300 p-2 font-semibold">
                      Total Before Additional Discount
                    </td>
                    <td className="border border-slate-300 p-2 text-right" dir="rtl">
                      الإجمالي قبل الخصم الإضافي
                    </td>
                    <td className="border border-slate-300 p-2 text-right">
                      {formatAmount(beforeAdditional)}
                    </td>
                  </tr>

                  <tr>
                    <td className="border border-slate-300 p-2 font-semibold">
                      Additional Discount
                    </td>
                    <td className="border border-slate-300 p-2 text-right" dir="rtl">
                      الخصم الإضافي
                    </td>
                    <td className="border border-slate-300 p-2 text-right">
                      {formatAmount(additionalDiscount)}
                    </td>
                  </tr>

                    </>
                  )}

                  <tr className="font-black">
                    <td className="border border-slate-300 p-2">
                      Final Payable
                    </td>

                    <td
                      dir="rtl"
                      className="border border-slate-300 p-2 text-right"
                    >
                      المبلغ الإجمالي مع ضريبة القيمة المضافة
                    </td>

                    <td className="border border-slate-300 p-2 text-right">
                      {formatAmount(totalAmount)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* CURRENCY */}

            <div className="mt-3 flex justify-between text-xs">
              <div>
                <span className="font-bold">Currency:</span> Saudi Riyal
              </div>

              <div dir="rtl" className="font-bold">
                العملة: الريال السعودي
              </div>
            </div>

            {/* AMOUNT IN WORDS */}

            <div className="mt-2 flex justify-between text-xs">
              <div>
                <span className="font-bold">Amount in Words:</span>{" "}
                {amountInWords}
              </div>

              <div dir="rtl" className="font-bold">
                المبلغ كتابة: {amountInArabicWords}
              </div>
            </div>

            {/* PRINT */}

            <div className="mt-5 flex justify-end print:hidden">
              <button
                type="button"
                onClick={() => {
                const originalTitle = document.title;
                document.title = taxInvoiceNumber;
                try {
                  window.print();
                } finally {
                  setTimeout(() => {
                    document.title = originalTitle;
                  }, 1000);
                }
              }}
                className="rounded-lg bg-blue-600 px-5 py-2.5 font-bold text-white transition hover:bg-blue-700"
              >
                Print Tax Invoice
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 p-6 text-slate-800">
      <div className="mx-auto max-w-7xl">
        {/* HEADER */}
        <div className="mb-6 flex items-center gap-4">
          <button
            type="button"
            onClick={() => setActiveScreen("desktop")}
            className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 shadow-sm transition hover:bg-slate-50"
          >
            <ArrowLeft className="h-4 w-4" />
            Dashboard
          </button>

          <div>
            <h1 className="text-2xl font-black text-slate-900">
              Quotation Records
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              View and edit saved quotations.
            </p>
          </div>
        </div>

        {/* QUOTATION SEARCH */}
        <div className="mb-3 flex justify-start">
          <div className="w-full max-w-md">
            <input
              type="search"
              value={quotationSearch}
              onChange={(event) => setQuotationSearch(event.target.value)}
              placeholder="Search quotation number, customer info or date..."
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
            />
          </div>
        </div>

        {/* RECORDS TABLE */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {isLoading ? (
            <div className="p-10 text-center text-sm font-semibold text-slate-500">
              Loading quotation records...
            </div>
          ) : filteredQuotations.length === 0 ? (
            <div className="p-10 text-center">
              <FileText className="mx-auto mb-3 h-10 w-10 text-slate-300" />

              <p className="text-sm font-bold text-slate-500">
                {quotationSearch.trim()
                  ? "No quotation matches your search."
                  : "No quotation records found."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] border-collapse">
                <thead>
                  <tr className="bg-slate-800 text-left text-xs font-black uppercase tracking-wide text-white">
                    <th className="px-5 py-4">Quotation Number</th>

                    <th className="px-5 py-4">Customer Info</th>

                    <th className="px-5 py-4">Quotation Date</th>

                    <th className="px-5 py-4 text-right">Quotation Total</th>

                    <th className="px-5 py-4 text-center">Open</th>

                    <th className="px-5 py-4 text-center">Delete</th>

                    <th className="px-5 py-4 text-center">Invoice</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredQuotations.map((quotation) => (
                    <tr
                      key={quotation.id}
                      className="border-t border-slate-200 transition hover:bg-slate-50"
                    >
                      {/* QUOTATION NUMBER */}
                      <td className="px-5 py-4 align-top">
                        <div className="font-black text-slate-900">
                          {quotation.quotation_no || "-"}
                        </div>
                      </td>

                      {/* CUSTOMER INFO */}
                      <td className="px-5 py-4 align-top">
                        <div className="font-bold text-slate-900">
                          {quotation.customer_name || "-"}
                        </div>

                        {quotation.address && (
                          <div className="mt-1 text-xs text-slate-500">
                            {quotation.address}
                          </div>
                        )}

                        {quotation.contact_number && (
                          <div className="mt-1 text-xs text-slate-500">
                            {quotation.contact_number}
                          </div>
                        )}

                        {quotation.email && (
                          <div className="mt-1 text-xs text-slate-500">
                            {quotation.email}
                          </div>
                        )}
                      </td>

                      {/* DATE */}
                      <td className="px-5 py-4 align-top text-sm font-semibold text-slate-700">
                        {formatDate(
                          quotation.quotation_date || quotation.created_at,
                        )}
                      </td>

                      {/* TOTAL */}
                      <td className="px-5 py-4 text-right align-top text-sm font-black text-slate-900">
                        ⃁ {getQuotationTotal(quotation)}
                      </td>

                      {/* OPEN */}
                      <td className="px-5 py-4 text-center align-top">
                        <button
                          type="button"
                          onClick={() => onOpenQuotation(quotation)}
                          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-black text-white shadow-sm transition hover:bg-blue-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Open
                        </button>
                      </td>

                      {/* DELETE */}
                      <td className="px-5 py-4 text-center align-top">
                        {canDeleteQuotation && !generatedInvoices[quotation.id] &&
                        !generatedTaxInvoices[quotation.id] ? (
                          <button
                            type="button"
                            onClick={() => setQuotationToDelete(quotation)}
                            className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-xs font-black text-white shadow-sm transition hover:bg-red-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Delete
                          </button>
                        ) : (
                          <span className="text-xs font-bold text-slate-400">
                            Protected
                          </span>
                        )}
                      </td>

                      {/* GENERATE INVOICE */}
                      <td className="px-5 py-4 text-center align-top">
                        <div className="flex flex-col items-center gap-2">
                          <button
                            type="button"
                            disabled={
                              issuingQuotation ||
                              Boolean(generatedInvoices[quotation.id]) ||
                              Boolean(generatedTaxInvoices[quotation.id])
                            }
                            onClick={() => setQuotationToGenerate(quotation)}
                            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-xs font-black text-white shadow-sm transition hover:bg-amber-600"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            {generatedInvoices[quotation.id] || generatedTaxInvoices[quotation.id] ? "Already Issued" : "Issue Invoice"}
                          </button>

                          <div className="flex w-full gap-2">
                            {generatedInvoices[quotation.id] ? (
                              <button
                                type="button"
                                onClick={() => onOpenQuotation(quotation, true)}
                                className="flex-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-center text-[11px] font-black text-white transition hover:bg-emerald-600"
                              >
                                Invoice Saved
                              </button>
                            ) : (
                              <div className="flex-1 rounded-lg bg-slate-300 px-3 py-1.5 text-center text-[11px] font-black text-slate-600">
                                Not Issued
                              </div>
                            )}

                            {generatedTaxInvoices[quotation.id] ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedTaxInvoice({
                                      ...generatedTaxInvoices[quotation.id],
                                      printLayout: invoiceLayout,
                                    })
                                }
                                className="flex-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-center text-[11px] font-black text-white transition hover:bg-emerald-600"
                              >
                                Tax-invoice Saved
                              </button>
                            ) : (
                              <div className="flex-1 rounded-lg bg-slate-300 px-3 py-1.5 text-center text-[11px] font-black text-slate-600">
                                Not Issued
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {quotationToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-xl font-black text-slate-900">
              Delete Quotation
            </h2>

            <p className="mt-3 text-sm font-medium text-slate-600">
              Are you sure you want to permanently delete quotation{" "}
              <span className="font-black text-slate-900">
                {quotationToDelete.quotation_no || "-"}
              </span>
              ?
            </p>

            <p className="mt-2 text-xs font-bold text-red-600">
              This action cannot be undone.
            </p>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setQuotationToDelete(null)}
                className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-black text-slate-700 transition hover:bg-slate-50"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleDeleteQuotation}
                className="rounded-lg bg-red-600 px-5 py-2.5 text-sm font-black text-white transition hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {quotationToGenerate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-xl font-black text-slate-900">
              Invoice Format / نموذج الفاتورة
            </h2>
            <div className="mt-4 grid gap-3">
              {[
                {
                  id: "professional",
                  en: "Option 1 — Professional Invoice",
                  ar: "الخيار الأول — فاتورة احترافية",
                },
                {
                  id: "workshop",
                  en: "Option 2 — Detailed Workshop Invoice",
                  ar: "الخيار الثاني — فاتورة ورشة تفصيلية",
                },
              ].map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setInvoiceLayout(option.id)}
                  className={`rounded-xl border-2 p-4 text-left transition ${
                    invoiceLayout === option.id
                      ? "border-emerald-600 bg-emerald-50"
                      : "border-slate-200 bg-white hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-sm font-black text-slate-900">
                      {option.en}
                    </span>
                    <span className="text-lg text-emerald-700">
                      {invoiceLayout === option.id ? "●" : "○"}
                    </span>
                  </div>
                  <p className="mt-2 text-sm font-semibold text-slate-700" dir="rtl">
                    {option.ar}
                  </p>
                </button>
              ))}
            </div>

            <p className="mt-3 text-sm font-medium text-slate-600">
              Confirm final invoice issuance for quotation{" "}
              <span className="font-black text-slate-900">
                {quotationToGenerate.quotation_no || "-"}
              </span>
              ?
            </p>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setQuotationToGenerate(null)}
                className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-black text-slate-700 transition hover:bg-slate-50"
              >
                No
              </button>

              <button
                type="button"
                disabled={issuingQuotation}
                 onClick={handleGenerateInvoice}
                className="rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-black text-white transition hover:bg-emerald-700"
              >
                Yes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
