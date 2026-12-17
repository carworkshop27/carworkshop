"use client";

import React, { useMemo, useState, useEffect, useRef } from "react";
import { ArrowLeft, House, Phone, Plus, Printer, Trash2 } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";

const DISCLAIMER_EN =
  "This is not a tax invoice. Please request a tax invoice if required.";

const DISCLAIMER_AR =
  "هذه ليست فاتورة ضريبية. يرجى طلب فاتورة ضريبية عند الحاجة.";

const money = (value) =>
  Number(value || 0).toLocaleString("en-SA", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const newItem = (category = "item") => ({
  id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
  category,
  description: "",
  quantity: 1,
  unitPrice: 0,
  discount: 0,
});

export default function StandaloneSalesInvoice({
  template = "professional",
  setActiveScreen,
  initialInvoice = null,
  backScreen = "sales",
}) {
  const partnerWorkshop = template === "partner-workshop";
  const workshop = template === "workshop" || partnerWorkshop;

  const [invoice, setInvoice] = useState(() => ({
    number: "",
    date: new Date().toISOString().slice(0, 10),
    company: "",
    companyArabic: "",
    companyPhone: "",
    companyAddress: "",
    customer: "",
    customerArabic: "",
    customerPhone: "",
    customerAddress: "",
    customerVat: "",
    vehicleMake: "",
    vehicleModel: "",
    plateNumber: "",
    chassisNumber: "",
    mileage: "",
    notes: "",
    discount: 0,
    ...(initialInvoice
      ? {
          number: initialInvoice.status === "issued" ? initialInvoice.invoice_no || "" : "",
          date: initialInvoice.invoice_date || "",
          company: initialInvoice.company_name || "",
          companyArabic: initialInvoice.company_name_ar || "",
          companyPhone: initialInvoice.company_phone || "",
          companyAddress: initialInvoice.company_address || "",
          customer: initialInvoice.customer_name || "",
          customerArabic: initialInvoice.customer_name_ar || "",
          customerPhone: initialInvoice.customer_phone || "",
          customerAddress: initialInvoice.customer_address || "",
          customerVat: initialInvoice.customer_vat || "",
          vehicleMake: initialInvoice.vehicle_make || "",
          vehicleModel: initialInvoice.vehicle_model || "",
          plateNumber: initialInvoice.plate_number || "",
          chassisNumber: initialInvoice.chassis_number || "",
          mileage: initialInvoice.mileage || "",
          notes: initialInvoice.notes || "",
          discount: initialInvoice.discount || 0,
        }
      : {}),
  }));

  const [issuing, setIssuing] = useState(false);
  const [issueError, setIssueError] = useState("");
  const [savedInvoice, setSavedInvoice] = useState(initialInvoice);
  const isHistorical = Boolean(savedInvoice && /^(PSI|WSI)-[0-9]+$/.test(savedInvoice.invoice_no || "") && savedInvoice.vat_amount == null && !savedInvoice.issued_at);
  const isIssued = savedInvoice?.status === "issued";
  const locked = isIssued || isHistorical;
  const displayTotals = isIssued ? {
    subtotal: Number(savedInvoice.subtotal), discount: Number(savedInvoice.discount),
    taxable: Number(savedInvoice.taxable_amount), vat: Number(savedInvoice.vat_amount),
    total: Number(savedInvoice.total_amount),
  } : null;

  const handleIssueInvoice = async () => {
    if (!savedInvoice?.id || isHistorical || isIssued || issuing || saving) return;

    if (hasUnsavedChanges) {
      setIssueError("Save all draft changes before issuing the invoice.");
      return;
    }
    if (!window.confirm("Issue this VAT tax invoice? Once issued, it cannot be edited.")) return;
    setIssuing(true);
    setIssueError("");
    try {
      const response = await fetch("/api/standalone-sales-invoices/issue", {
        method: "POST", headers: { "Content-Type": "application/json" },
        credentials: "same-origin", body: JSON.stringify({ id: savedInvoice.id }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || "Issuance failed.");
      if (!result.invoice || result.invoice.status !== "issued" || !result.invoice.zatca_qr_payload || !/^CW-INV-[0-9]{6,}$/.test(result.invoice.invoice_no || "")) {
        throw new Error("Invoice issuance response is incomplete. Reload records before retrying.");
      }
      // CW_CENTRAL_INVOICE_NUMBER_V1
      setSavedInvoice(result.invoice);
      // CW_ISSUED_AUTHORITATIVE_VALUES_V1
      const official = result.invoice;

      setInvoice({
        number: official.invoice_no || "",
        date: official.invoice_date || "",
        company: official.company_name || "",
        companyArabic: official.company_name_ar || "",
        companyPhone: official.company_phone || "",
        companyAddress: official.company_address || "",
        customer: official.customer_name || "",
        customerArabic: official.customer_name_ar || "",
        customerPhone: official.customer_phone || "",
        customerAddress: official.customer_address || "",
        customerVat: official.customer_vat || "",
        vehicleMake: official.vehicle_make || "",
        vehicleModel: official.vehicle_model || "",
        plateNumber: official.plate_number || "",
        chassisNumber: official.chassis_number || "",
        mileage: official.mileage || "",
        notes: official.notes || "",
        discount: official.discount || 0,
      });

      setItems(
        (official.items || []).map((item) => ({
          ...item,
          id: newItem().id,
        }))
      );
    } catch (error) { setIssueError(error.message || "Issuance failed."); }
    finally { setIssuing(false); }
  };
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [items, setItems] = useState(() =>
    initialInvoice?.items?.length
      ? initialInvoice.items.map((item) => ({
          ...item,
          id: newItem().id,
        }))
      : [newItem(workshop ? "part" : "item")],
  );

  // RW_CUSTOMER_LOOKUP_V1
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerMatches, setCustomerMatches] = useState([]);
  const [customerLoading, setCustomerLoading] = useState(false);
  const [customerError, setCustomerError] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] =
    useState(initialInvoice?.customer_id || null);

  // CW_WALK_IN_STANDALONE_UI_V1
  const walkInMasterId = "bec958fc-7dd7-4204-b187-d59ac9fca6e5";
  const isWalkIn = selectedCustomerId === walkInMasterId;
  const savedWalkIn = Boolean(savedInvoice?.walk_in_customer_id);

  // CW_CUSTOMER_SEARCH_BOTH_V1
  const searchCustomers = async () => {
    const query = customerSearch.trim().toLowerCase();

    if (!query) {
      setCustomerMatches([]);
      setCustomerError("Enter a name, phone number, email or customer ID.");
      return;
    }

    setCustomerLoading(true);
    setCustomerError("");
    setCustomerMatches([]);

    try {
      const results = await Promise.allSettled([
        fetch("/api/crm/customers", {
          credentials: "same-origin",
          cache: "no-store",
        }).then(async (response) => {
          if (!response.ok) throw new Error("CRM customer lookup failed");
          return response.json();
        }),
        fetch("/api/quotations", {
          credentials: "same-origin",
          cache: "no-store",
        }).then(async (response) => {
          if (!response.ok) throw new Error("Quotation customer lookup failed");
          return response.json();
        }),
      ]);

      const crmRecords =
        results[0].status === "fulfilled" && Array.isArray(results[0].value)
          ? results[0].value
          : [];

      const quotations =
        results[1].status === "fulfilled" && Array.isArray(results[1].value)
          ? results[1].value
          : [];

      if (results.every((result) => result.status === "rejected")) {
        throw new Error("Unable to load customers from either source.");
      }

      const normalized = [
        ...crmRecords.map((customer) => ({
          id: `crm-${customer.id}`,
          originalId: customer.id,
          isWalkIn: customer.is_walk_in === true,
          source: "CRM",
          name: [customer.first_name, customer.last_name]
            .filter(Boolean)
            .join(" ")
            .trim(),
          phone: customer.is_walk_in ? "" : customer.phone || "",
          address: customer.address || "",
          customerVat: customer.customer_vat || "",
          email: customer.email || "",
        })),
        ...quotations.filter(
          (quotation) => quotation.customer_id !== walkInMasterId
        ).map((quotation) => ({
          id: `quotation-${quotation.id}`,
          originalId: null,
          source: "Quotation",
          name: quotation.customer_name || "",
          phone: quotation.contact_number || "",
          address: quotation.address || "",
          customerVat: quotation.customer_vat || "",
          email: quotation.email || "",
        })),
      ];

      const seen = new Set();

      const matches = normalized.filter((customer) => {
        const searchable = [
          customer.name,
          customer.phone,
          customer.address,
          customer.email,
          customer.originalId,
        ].some((value) =>
          String(value || "")
            .toLowerCase()
            .includes(query),
        );

        if (!searchable) return false;

        const identity = customer.phone.trim()
          ? `phone:${customer.phone.replace(/\D/g, "")}`
          : `name:${customer.name.trim().toLowerCase()}`;

        if (seen.has(identity)) return false;
        seen.add(identity);
        return true;
      });

      setCustomerMatches(matches.slice(0, 30));

      if (matches.length === 0) {
        setCustomerError("No matching customer found.");
      }
    } catch (error) {
      setCustomerError(error.message || "Customer search failed.");
    } finally {
      setCustomerLoading(false);
    }
  };

  const selectExistingCustomer = (customer) => {
    if (locked || issuing || saving || savedWalkIn) return;

    if (customer.isWalkIn && savedInvoice?.id) {
      setCustomerError("Create a new invoice for a Walk-in customer.");
      return;
    }
    setInvoice((previous) => ({
      ...previous,
      customer: customer.name || "",
      customerPhone: customer.isWalkIn ? "" : customer.phone || "",
      customerAddress: customer.address || "",
      customerVat: customer.isWalkIn ? "" : String(customer.customerVat || "").trim(),
    }));

    setSelectedCustomerId(customer.originalId || null);
    setCustomerSearch(customer.name || "");
    setCustomerMatches([]);
    setCustomerError("");
  };
  // CW_ISSUED_INVOICE_READ_ONLY_V1
  const updateInvoice = (key, value) => {
    if (locked || issuing || saving) return;

    if (isWalkIn && ["customer", "customerVat"].includes(key)) return;
    if (savedWalkIn && key === "customerPhone") return;
    setInvoice((previous) => ({ ...previous, [key]: value }));
  };

  const updateItem = (id, key, value) => {
    if (locked || issuing || saving) return;
    setItems((previous) =>
      previous.map((item) =>
        item.id === id ? { ...item, [key]: value } : item,
      ),
    );
  };

  const totals = useMemo(() => {
    const subtotal = items.reduce(
      (sum, item) =>
        sum +
        Math.max(
          0,
          Number(item.quantity || 0) * Number(item.unitPrice || 0) -
            Number(item.discount || 0),
        ),
      0,
    );

    const discount = Math.max(0, Number(invoice.discount || 0));

    const taxable = Math.max(0, Math.round((subtotal - discount) * 100) / 100);
    const vat = Math.round((taxable * 0.15 + Number.EPSILON) * 100) / 100;
    return { subtotal, discount, taxable, vat, total: taxable + vat };
  }, [items, invoice.discount]);

  // CW_DRAFT_UNSAVED_PROTECTION_V1
  const currentDraftSignature = JSON.stringify({
    invoice: { ...invoice, number: "" },
    // CW_WALK_IN_DRAFT_SIGNATURE_V1
    walkInCustomerId: isWalkIn ? walkInMasterId : null,
    items,
    template,
  });

  const [savedDraftSignature, setSavedDraftSignature] =
    useState(() => initialInvoice ? currentDraftSignature : null);

  const hasUnsavedChanges =
    !savedInvoice?.id ||
    savedDraftSignature !== currentDraftSignature;

  const handleSaveInvoice = async () => {
    if (saving || issuing || locked) return;

    setSaveError("");

    if (
      invoice.customerVat.trim() &&
      !/^[0-9]{15}$/.test(invoice.customerVat.trim())
    ) {
      setSaveError("Customer VAT number must contain exactly 15 digits.");
      return;
    }

    if (isWalkIn && !invoice.customerPhone.trim()) {
      setSaveError("Individual Walk-in mobile number is required.");
      return;
    }

    if (!invoice.customer.trim()) {
      setSaveError("Customer name is required.");
      return;
    }

    if (
      !items.length ||
      items.some(
        (item) => !item.description.trim() || Number(item.quantity) <= 0,
      )
    ) {
      setSaveError("Enter at least one valid invoice item.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/standalone-sales-invoices", {
        method: savedInvoice?.id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          ...(savedInvoice?.id ? { id: savedInvoice.id } : {}),
          template_type: template,
          invoice_date: invoice.date,
          company_name: invoice.company,
          company_name_ar: invoice.companyArabic,
          company_phone: invoice.companyPhone,
          company_address: invoice.companyAddress,
          customer_id: isWalkIn ? walkInMasterId : undefined,
          customer_name: invoice.customer,
          customer_name_ar: invoice.customerArabic,
          customer_phone: invoice.customerPhone,
          customer_address: invoice.customerAddress,
          customer_vat: invoice.customerVat.trim() || null,
          vehicle_make: invoice.vehicleMake,
          vehicle_model: invoice.vehicleModel,
          plate_number: invoice.plateNumber,
          chassis_number: invoice.chassisNumber,
          mileage: invoice.mileage,
          items,
          discount: invoice.discount,
          notes: invoice.notes,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || "Failed to save invoice.");
      }

      if (
        result.customerRegistration &&
        ["failed", "skipped"].includes(result.customerRegistration.status)
      ) {
        setSaveError(result.customerRegistration.message);
      } else {
        setSaveError("");
      }

      const persistedInvoice = {
        ...invoice,
        number: result.invoice.status === "issued"
          ? result.invoice.invoice_no
          : "",
        ...(isWalkIn
          ? {
              customer: result.invoice.customer_name,
              customerPhone: result.invoice.customer_phone,
              customerVat: result.invoice.customer_vat || "",
            }
          : {}),
      };

      setSavedInvoice(result.invoice);
      setInvoice(persistedInvoice);

      setSavedDraftSignature(JSON.stringify({
        invoice: { ...persistedInvoice, number: "" },
        walkInCustomerId: isWalkIn ? walkInMasterId : null,
        items,
        template,
      }));

      setIssueError("");
    } catch (error) {
      setSaveError(error.message || "Failed to save invoice.");
    } finally {
      setSaving(false);
    }
  };

  // CW_A4_PRINT_ITEMS_V1
  // Keep the original item order and use the existing invoice totals.
    // CW_A4_PAGINATION_STATE_V1
  const printPagesRef = useRef(null);
  const [printPages, setPrintPages] = useState([]);
  const [printLayoutReady, setPrintLayoutReady] = useState(false);
    // CW_A4_ITEM_AMOUNT_V1
  const getPrintItemAmount = (item) =>
    Math.max(
      0,
      Number(item.quantity || 0) * Number(item.unitPrice || 0) -
        Number(item.discount || 0),
    );
  const printItems = useMemo(
    () =>
      items.map((item) => ({
        ...item,
                amount: getPrintItemAmount(item),
      })),
    [items],
  );

    // CW_A4_PAGE_GENERATOR_V1
  // CW_ORIGINAL_INVOICE_PRINT_PROTECTION_V1
  const canPrintOriginal = Boolean(
    isIssued &&
    savedInvoice?.invoice_no &&
    savedInvoice?.issued_at &&
    savedInvoice?.zatca_qr_payload &&
    savedInvoice?.taxable_amount != null &&
    savedInvoice?.vat_amount != null &&
    savedInvoice?.total_amount != null &&
    Number.isFinite(Number(savedInvoice.taxable_amount)) &&
    Number.isFinite(Number(savedInvoice.vat_amount)) &&
    Number.isFinite(Number(savedInvoice.total_amount)) &&
    Math.round(Number(savedInvoice.taxable_amount) * 100) +
      Math.round(Number(savedInvoice.vat_amount) * 100) ===
      Math.round(Number(savedInvoice.total_amount) * 100)
  );

  const prepareA4Print = () => {
    if ((!canPrintOriginal && !isHistorical) || saving || issuing) {
      return false;
    }
    const source = document.getElementById("cw-original-invoice");
    const target = printPagesRef.current;

    if (!source || !target) return false;

    // Preserve the original invoice until the new pages are verified.
    target.replaceChildren();

    const sourceHeader = source.querySelector(":scope > header");
    const sourceFooter = source.querySelector(":scope > footer");

    if (!sourceHeader || !sourceFooter) return false;

    const page = document.createElement("article");
    page.className = "invoice-paper cw-a4-page";

        const header = sourceHeader.cloneNode(true);
    const footer = sourceFooter.cloneNode(true);

    const sections = Array.from(source.children).filter(
      (element) => element.tagName === "SECTION",
    );

    // Customer details, plus vehicle details for Workshop invoices.
    const customerSection = sections[0];
    const vehicleSection = workshop && !partnerWorkshop ? sections[1] : null;

    // Locate the existing totals and Notes sections.
    const totalsSection = sections.find(
      (section) =>
        section.textContent.includes("Subtotal / المجموع") &&
        section.textContent.includes("Total / الإجمالي"),
    );

    const notesSection = sections.find(
      (section) => section.querySelector("textarea"),
    );

    page.appendChild(header);

    if (customerSection) {
      page.appendChild(customerSection.cloneNode(true));
    }

    if (vehicleSection) {
      page.appendChild(vehicleSection.cloneNode(true));
    }

    if (totalsSection) {
      page.appendChild(totalsSection.cloneNode(true));
    }

    if (notesSection) {
      page.appendChild(notesSection.cloneNode(true));
    }

        page.appendChild(footer);
    target.appendChild(page);

    // CW_A4_ITEM_TABLE_COLLECTION_V1
    // Read the existing rendered tables without changing their contents.
    const sourceTables = Array.from(source.querySelectorAll("table"));

    const printableTables = sourceTables.map((table) => {
      const originalSection = table.closest("section");
      const heading = originalSection?.querySelector("h3");

      return {
        heading: heading?.textContent?.trim() || "",
        header: table.querySelector("thead")?.cloneNode(true),
        rows: Array.from(table.querySelectorAll("tbody > tr")).map((row) =>
          row.cloneNode(true),
        ),
      };
    });

    // Preserve the exact order of items and table categories.
    const totalPrintableRows = printableTables.reduce(
      (count, table) => count + table.rows.length,
      0,
    );

    if (totalPrintableRows !== items.length) {
      console.error("A4 pagination: invoice item count mismatch.");
      target.replaceChildren();
      return false;
    }

        // CW_A4_ROW_PAGINATION_V1
        // CW_A4_PAGE_HEIGHT_V2
        // CW_A4_PAGE_CAPACITY_V3
    const pageHeight = (297 - 5.08) * (96 / 25.4);
    const safetySpace = 12;

        // CW_A4_PAGE_CAPACITY_DEBUG_V1
    console.log("A4 pagination capacity:", {
      pageHeight,
      safetySpace,
      availableHeight: pageHeight - safetySpace,
      targetWidth: target.getBoundingClientRect().width,
    });

        // CW_A4_REAL_CONTENT_OVERFLOW_V5
    const pageExceedsA4 = (pageElement) => {
      const footerElement = pageElement.querySelector(":scope > footer");
      if (!footerElement) return true;

      const pageTop = pageElement.getBoundingClientRect().top;
      const footerBottom = footerElement.getBoundingClientRect().bottom;

      // Measure the actual bottom of the printable content.
      // Allow the page to use the full A4 printable height.
      return footerBottom - pageTop > pageHeight;
    };

    // Remove the temporary page before generating the final pages.
    target.replaceChildren();

        const makePage = () => {
      const newPage = page.cloneNode(true);
      newPage.classList.add("cw-a4-page");

      // Reserve payment summary space only on the final page.
      const summarySection = Array.from(newPage.children).find(
        (element) =>
          element.tagName === "SECTION" &&
          element.textContent.includes("Subtotal / المجموع") &&
          element.textContent.includes("Total / الإجمالي"),
      );

      if (summarySection) {
        summarySection.remove();
      }

      // CW_WORKSHOP_DYNAMIC_PAGINATION_V2
      if (workshop) {
        newPage.classList.add("cw-workshop-item-page");

        newPage
          .querySelector(":scope > section:has(textarea)")
          ?.remove();

        newPage.querySelector(":scope > footer")?.remove();
      }

      target.appendChild(newPage);
      return newPage;
    };

    // CW_A4_TEN_ITEMS_PER_PAGE_V1
// Regular Sales Invoice: maximum 10 items per page.
// Workshop Invoice: use available A4 space.
const MAX_ITEMS_PER_PAGE = workshop
  ? Number.MAX_SAFE_INTEGER
  : 10;

let currentPage = makePage();
let currentTableBody = null;
let itemsOnCurrentPage = 0;

    const createTable = (tableData) => {
      const section = document.createElement("section");
      section.className = "cw-a4-items-section";

      if (tableData.heading) {
        const heading = document.createElement("h3");
        heading.textContent = tableData.heading;
        section.appendChild(heading);
      }

      const table = document.createElement("table");
      table.className = "cw-a4-items-table";

      if (tableData.header) {
        table.appendChild(tableData.header.cloneNode(true));
      }

      const body = document.createElement("tbody");
      table.appendChild(body);
      section.appendChild(table);

            // CW_A4_ITEMS_BEFORE_FIXED_BOTTOM_V1
      const bottomSections = Array.from(currentPage.children).filter(
        (element) =>
          element.tagName === "SECTION" &&
          (element.textContent.includes("Subtotal / المجموع") ||
            element.querySelector("textarea")),
      );

      const firstBottomSection = bottomSections[0];

      if (firstBottomSection) {
        currentPage.insertBefore(section, firstBottomSection);
      } else {
        const footerElement = currentPage.querySelector(":scope > footer");
        currentPage.insertBefore(section, footerElement);
      }

      return body;
    };

    for (const tableData of printableTables) {
      if (!tableData.rows.length) continue;

      currentTableBody = createTable(tableData);

      for (const originalRow of tableData.rows) {
  if (itemsOnCurrentPage >= MAX_ITEMS_PER_PAGE) {
    currentPage = makePage();
    currentTableBody = createTable(tableData);
    itemsOnCurrentPage = 0;
  }

  const row = originalRow.cloneNode(true);
  currentTableBody.appendChild(row);
  itemsOnCurrentPage += 1;

                console.log("A4 item measurement:", {
          item: row.querySelector("td")?.textContent?.trim(),
          pageHeight: currentPage.getBoundingClientRect().height,
          footerBottom:
            currentPage.querySelector(":scope > footer")
              ?.getBoundingClientRect().bottom -
            currentPage.getBoundingClientRect().top,
          exceeds: pageExceedsA4(currentPage),
        });

        if (
  workshop
    ? currentTableBody.getBoundingClientRect().bottom -
        currentPage.getBoundingClientRect().top >
      pageHeight - safetySpace
    : pageExceedsA4(currentPage)
) {
  currentTableBody.removeChild(row);
  itemsOnCurrentPage -= 1;

  if (workshop && !currentTableBody.rows.length) {
    currentTableBody.closest("section")?.remove();
  }

  if (workshop && itemsOnCurrentPage === 0) {
    console.error("A4 pagination: Workshop item cannot fit.");
    target.replaceChildren();
    return false;
  }

  currentPage = makePage();
  currentTableBody = createTable(tableData);
  currentTableBody.appendChild(row);
  itemsOnCurrentPage = 1;

                    if (
  workshop
    ? currentTableBody.getBoundingClientRect().bottom -
        currentPage.getBoundingClientRect().top >
      pageHeight - safetySpace
    : pageExceedsA4(currentPage)
) {
            console.error("A4 pagination: an item exceeds page capacity.");
            target.replaceChildren();
            return false;
          }
        }
      }
    }

        // CW_A4_SUMMARY_LAST_PAGE_ONLY_V1
    const generatedPages = Array.from(
      target.querySelectorAll(".cw-a4-page"),
    );

    generatedPages.slice(0, -1).forEach((printedPage) => {
      const summarySection = Array.from(printedPage.children).find(
        (element) =>
          element.tagName === "SECTION" &&
          element.textContent.includes("Subtotal / المجموع") &&
          element.textContent.includes("Total / الإجمالي"),
      );

      if (summarySection) {
        summarySection.remove();
      }
    });

        // CW_WORKSHOP_LOCKED_BOTTOM_V1
// Keep the regular Sales Invoice printing unchanged.
const lastPage = generatedPages[generatedPages.length - 1];

if (lastPage && totalsSection) {
  if (workshop) {
    // Remove Notes and Thank You from earlier Workshop pages.
    generatedPages.slice(0, -1).forEach((printedPage) => {
      printedPage
        .querySelector(":scope > section:has(textarea)")
        ?.remove();

      printedPage.querySelector(":scope > footer")?.remove();
    });

    // Collect the three sections into one indivisible group.
    const bottomGroup = document.createElement("div");
    bottomGroup.className = "cw-workshop-locked-bottom";

    const summary = totalsSection.cloneNode(true);
    const notes = lastPage.querySelector(
      ":scope > section:has(textarea)"
    );
    const footer = lastPage.querySelector(":scope > footer");

    bottomGroup.appendChild(summary);

    if (notes || notesSection) {
      bottomGroup.appendChild(
        notes || notesSection.cloneNode(true)
      );
    }

    bottomGroup.appendChild(
      footer || sourceFooter.cloneNode(true)
    );

    lastPage.appendChild(bottomGroup);

    // Measure whether the complete group fits on the A4 page.
    const groupBottom =
      bottomGroup.getBoundingClientRect().bottom -
      lastPage.getBoundingClientRect().top;

    if (groupBottom > pageHeight - safetySpace) {
      // CW_WORKSHOP_FOOTER_ONLY_PAGE_V1
// Create a clean page containing only the locked bottom group.
// CW_WORKSHOP_REPEAT_HEADER_ON_FOOTER_PAGE_V1
const newPage = document.createElement("article");
newPage.className = "invoice-paper cw-a4-page cw-workshop-footer-only";

// Repeat the same company and invoice header.
newPage.appendChild(sourceHeader.cloneNode(true));

// Repeat customer details.
if (customerSection) {
  newPage.appendChild(customerSection.cloneNode(true));
}

// Repeat vehicle details.
if (vehicleSection) {
  newPage.appendChild(vehicleSection.cloneNode(true));
}

// Keep the entire bottom group together.
newPage.appendChild(bottomGroup);

target.appendChild(newPage);

      const newGroupBottom =
        bottomGroup.getBoundingClientRect().bottom -
        newPage.getBoundingClientRect().top;

      /* CW_WORKSHOP_A4_HEIGHT_DIAGNOSTICS_V1 */
console.log(
  "CW_A4_HEIGHT_DIAGNOSTICS",
  JSON.stringify({
    pageHeight,
    safetySpace,
    availableHeight: pageHeight - safetySpace,
    newGroupBottom,
    overflow: newGroupBottom - (pageHeight - safetySpace),
    pageWidth: newPage.getBoundingClientRect().width,
    pageDisplay: getComputedStyle(newPage).display,
    sections: Array.from(newPage.children).map((element) => ({
      tag: element.tagName,
      className: element.className,
      height: element.getBoundingClientRect().height,
      marginTop: getComputedStyle(element).marginTop,
      marginBottom: getComputedStyle(element).marginBottom
    })),
    bottomGroupSections: Array.from(bottomGroup.children).map((element) => ({
      tag: element.tagName,
      className: element.className,
      height: element.getBoundingClientRect().height,
      marginTop: getComputedStyle(element).marginTop,
      marginBottom: getComputedStyle(element).marginBottom
    }))
  }, null, 2)
);

if (newGroupBottom > pageHeight - safetySpace) {
        console.error(
          "Workshop invoice bottom group exceeds A4 capacity."
        );
        target.replaceChildren();
        return false;
      }
    }
  } else {
    // Preserve the existing regular Sales Invoice behavior.
    const summary = totalsSection.cloneNode(true);
    const notes = lastPage.querySelector(
      ":scope > section:has(textarea)"
    );

    if (notes) {
      lastPage.insertBefore(summary, notes);
    } else {
      lastPage.insertBefore(
        summary,
        lastPage.querySelector(":scope > footer")
      );
    }

    if (pageExceedsA4(lastPage)) {
      console.warn(
        "A4 pagination: final page summary requires more space."
      );
    }
  }
}

    // CW_A4_PAGE_NUMBER_V1
const numberedPages = Array.from(
  target.querySelectorAll(".cw-a4-page"),
);

if (numberedPages.length > 1) {
  numberedPages.forEach((printedPage, index) => {
    const pageNumber = document.createElement("div");

    pageNumber.className = "cw-a4-page-number";
    pageNumber.textContent =
      `Page ${index + 1}/${numberedPages.length}`;

    printedPage.appendChild(pageNumber);
  });
}

    return true;
  };

  const inputClass =
    "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500";

  const field = (label, key, type = "text") => (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-slate-600">
        {label}
      </span>
      <input
        type={type}
        value={invoice[key]}
        required={isWalkIn && key === "customerPhone"}
        readOnly={
          (isWalkIn && key === "customer") ||
          (savedWalkIn && key === "customerPhone")
        }
        onChange={(event) => updateInvoice(key, event.target.value)}
        disabled={locked || issuing || saving}
        className={inputClass}
      />
    </label>
  );

  const renderTable = (category, heading) => {
    const filtered = workshop
      ? items.filter((item) => item.category === category)
      : items;

    return (
      <section className="mb-6">
        {heading && (
          <h3 className="mb-3 border-b pb-2 text-base font-bold text-slate-800">
            {heading}
          </h3>
        )}

        <div className="overflow-x-auto">
          <table className="cw-invoice-items-table w-full border-collapse text-sm">
  <colgroup>
    <col style={{ width: "46%" }} />
    <col style={{ width: "9%" }} />
    <col style={{ width: "11%" }} />
    <col style={{ width: "11%" }} />
    <col style={{ width: "14%" }} />
    <col className="no-print" style={{ width: "9%" }} />
  </colgroup>
            <thead>
              <tr className="bg-slate-100 text-left text-slate-700">
                <th className="border p-2">Description / الوصف</th>
                <th className="border p-2">Qty / الكمية</th>
                <th className="border p-2">Price / السعر</th>
                <th className="border p-2">Discount / الخصم</th>
                <th className="border p-2 text-right">Amount / المبلغ</th>
                <th className="no-print border p-2">Action</th>
              </tr>
            </thead>

            <tbody>
              {filtered.map((item) => {
                const amount = Math.max(
                  0,
                  Number(item.quantity || 0) * Number(item.unitPrice || 0) -
                    Number(item.discount || 0),
                );

                return (
                  <tr key={item.id}>
                    <td className="border p-2">
                      <input
                        value={item.description}
                        onChange={(event) =>
                          updateItem(item.id, "description", event.target.value)
                        }
                        disabled={locked || issuing || saving}
                        className="w-full min-w-40 bg-transparent outline-none"
                        placeholder="Item or service"
                      />
                    </td>
                    {["quantity", "unitPrice", "discount"].map((key) => (
                      <td className="border p-2" key={key}>
                        <input
                          type="number"
                          min="0"
                          step={key === "quantity" ? "1" : "0.01"}
                          value={item[key]}
                          onChange={(event) =>
                            updateItem(item.id, key, event.target.value)
                          }
                          disabled={locked || issuing || saving}
                          className="w-full min-w-0 bg-transparent outline-none"
                        />
                      </td>
                    ))}
                    <td className="border p-2 text-right font-semibold">
                      {money(amount)}
                    </td>
                    <td className="no-print border p-2">
                      <button
                        type="button"
                        onClick={() =>
                          setItems((previous) =>
                            previous.filter((row) => row.id !== item.id),
                          )
                        }
                        disabled={locked || issuing || saving}
                        className="text-red-600 disabled:opacity-30"
                        aria-label="Remove item"
                      >
                        <Trash2 size={17} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <button
          type="button"
          onClick={() =>
            setItems((previous) => [...previous, newItem(category)])
          }
          disabled={locked || issuing || saving}
          className="no-print mt-3 inline-flex items-center gap-2 rounded-lg bg-blue-50 px-3 py-2 text-sm font-bold text-blue-700"
        >
          <Plus size={16} /> Add {category === "labor" ? "Labor" : "Item"}
        </button>
      </section>
    );
  };

  return (
    <div className="min-h-screen bg-slate-100 px-4 py-6 text-slate-900 md:px-8">
      <style jsx global>{`

      /* CW_WORKSHOP_INVOICE_COLUMN_WIDTHS_V1 */
.cw-invoice-items-table {
  width: 100%;
  table-layout: fixed;
}

.cw-invoice-items-table td,
.cw-invoice-items-table th {
  overflow-wrap: anywhere;
}

.cw-invoice-items-table input {
  min-width: 0;
  max-width: 100%;
}

.cw-a4-print-pages .cw-a4-items-table th:nth-child(1),
.cw-a4-print-pages .cw-a4-items-table td:nth-child(1) {
  width: 50%;
}

.cw-a4-print-pages .cw-a4-items-table th:nth-child(2),
.cw-a4-print-pages .cw-a4-items-table td:nth-child(2) {
  width: 10%;
}

.cw-a4-print-pages .cw-a4-items-table th:nth-child(3),
.cw-a4-print-pages .cw-a4-items-table td:nth-child(3) {
  width: 12%;
}

.cw-a4-print-pages .cw-a4-items-table th:nth-child(4),
.cw-a4-print-pages .cw-a4-items-table td:nth-child(4) {
  width: 12%;
}

.cw-a4-print-pages .cw-a4-items-table th:nth-child(5),
.cw-a4-print-pages .cw-a4-items-table td:nth-child(5) {
  width: 16%;
}
      
        /* CW_SALES_INVOICE_ALL_BLACK_TEXT_V1 */
        .invoice-paper,
        .invoice-paper h1,
        .invoice-paper h2,
        .invoice-paper h3,
        .invoice-paper p,
        .invoice-paper span,
        .invoice-paper label,
        .invoice-paper td,
        .invoice-paper th,
        .invoice-paper input,
        .invoice-paper textarea,
        .invoice-paper button {
          color: #000000 !important;
          -webkit-text-fill-color: #000000 !important;
        }

        .invoice-paper input::placeholder,
        .invoice-paper textarea::placeholder {
          color: #000000 !important;
          opacity: 1 !important;
        }

        .cw-print-logo {
          display: none;
        }

                        /* CW_A4_PAGINATION_CONTAINER_V2 */
                /* CW_A4_MEASUREMENT_LAYOUT_V3 */
        .cw-a4-print-pages {
          position: absolute;
          left: -20000px;
          top: 0;
          width: calc(210mm - 0.2in);
          visibility: hidden;
          pointer-events: none;
        }

        /* CW_A4_MEASUREMENT_PAGE_V4 */
.cw-a4-print-pages .cw-a4-page {
min-height: calc(297mm - 0.2in);
display: flex;
flex-direction: column;
  box-sizing: border-box;
  width: 100%;
  max-width: none;
  padding: 0;
  margin: 0;
  background: white;
}

/* Keep Notes and the thank-you footer at the bottom of each A4 page */
.cw-a4-print-pages .cw-a4-page > section:has(textarea) {
  margin-top: auto !important;
}

.cw-a4-print-pages .cw-a4-page > footer {
  flex-shrink: 0;
}

/* CW_WORKSHOP_ITEM_PAGE_MEASUREMENT_V2 */
.cw-a4-print-pages .cw-a4-page.cw-workshop-item-page {
  display: block !important;
  width: 100% !important;
}

/* CW_WORKSHOP_FOOTER_MEASUREMENT_V1 */
.cw-a4-print-pages .cw-a4-page.cw-workshop-footer-only {
  display: block !important;
  width: 100% !important;
}

/* CW_WORKSHOP_BOTTOM_SPACING_V1 */

.cw-a4-print-pages
.cw-workshop-locked-bottom > section:first-child {
  margin-top: 12px !important;
}

.cw-a4-print-pages
.cw-workshop-locked-bottom > section:has(textarea) {
  margin-top: 12px !important;
}

.cw-a4-print-pages
.cw-workshop-locked-bottom > footer {
  margin-top: 16px !important;
}

/* Match the compact printed header spacing during measurement */
.cw-a4-print-pages .cw-a4-page > header {
  margin-bottom: 20px !important;
  padding-bottom: 12px !important;
}

/* Match the printed customer section */
.cw-a4-print-pages .cw-a4-page > section:first-of-type {
  margin-bottom: 16px !important;
}

/* Match the printed summary and notes spacing */
.cw-a4-print-pages .cw-a4-page > section:has(textarea) {
  margin-top: 12px !important;
  margin-bottom: 0 !important;
}

.cw-a4-print-pages .cw-a4-page > section textarea {
  height: 28px !important;
  min-height: 28px !important;
  max-height: 28px !important;
  padding: 4px 6px !important;
  margin-top: 4px !important;
}

/* Match the compact printed footer */
.cw-a4-print-pages .cw-a4-page > footer {
  margin-top: 8px !important;
  padding-top: 8px !important;
}

        .cw-a4-print-pages .cw-a4-items-table {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
          font-size: 12px;
        }

        .cw-a4-print-pages .cw-a4-items-table th,
        .cw-a4-print-pages .cw-a4-items-table td {
          border: 1px solid #000;
          padding: 6px;
          overflow-wrap: anywhere;
        }

        .cw-a4-print-pages .cw-a4-items-section {
          margin: 8px 0;
        }

        .cw-a4-print-pages .cw-a4-items-section h3 {
          margin-bottom: 6px;
          font-size: 14px;
          font-weight: 700;
        }

        @media screen {
          .cw-a4-print-pages {
            overflow: hidden;
          }
        }

        /* CW_A4_PAGE_NUMBER_V1 */
.cw-a4-page {
  position: relative;
}

.cw-a4-page-number {
  position: absolute;
  right: 12px;
  bottom: 8px;
  font-size: 10px;
  font-weight: 600;
  color: #000;
  line-height: 1;
  pointer-events: none;
}

@media screen {
  .cw-a4-page-number {
    display: none;
  }
}

        @media print {

        /* CW_WORKSHOP_FOOTER_ONLY_PAGE_V1 */
.cw-a4-print-pages .cw-workshop-footer-only {
  display: block !important;
  width: 100% !important;
  break-after: auto;
}

/* CW_A4_TEST_PRINT_MODE_V1 */

body:has(.cw-a4-print-pages.cw-test-print-active)
  #cw-original-invoice {
  display: none !important;
}

body:has(.cw-a4-print-pages.cw-test-print-active)
  .cw-a4-print-pages {
  display: block !important;
  position: static !important;
  left: auto !important;
  top: auto !important;
  width: 100% !important;
  visibility: visible !important;
  overflow: visible !important;
}

body:has(.cw-a4-print-pages.cw-test-print-active)
  .cw-a4-page {
  display: block !important;
  width: 100% !important;
  break-after: page !important;
  page-break-after: always !important;
}

body:has(.cw-a4-print-pages.cw-test-print-active)
  .cw-a4-page:last-child {
  break-after: auto !important;
  page-break-after: auto !important;
}

          /* CW_FINAL_PRINT_HEADER_V1 */

          .invoice-paper > header {
            display: grid !important;
            grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) !important;
            grid-template-rows: auto auto !important;
            align-items: start !important;
            column-gap: 16px !important;
          }

          .invoice-paper > header > .cw-print-logo {
            grid-column: 1 !important;
            grid-row: 1 !important;
            align-self: start !important;
            justify-self: start !important;
            margin: 0 !important;
            padding: 0 !important;
            height: auto !important;
          }

          .invoice-paper > header > .cw-print-logo img {
            width: 220px !important;
            max-width: 100% !important;
            max-height: 110px !important;
            height: auto !important;
            margin: 0 !important;
          }

          .invoice-paper > header > div:not(.cw-print-logo) {
            display: contents !important;
          }

          .invoice-paper > header > div:not(.cw-print-logo) > div:last-child {
            grid-column: 2 !important;
            grid-row: 1 / span 2 !important;
            align-self: start !important;
            justify-self: stretch !important;
            display: flex !important;
            flex-direction: column !important;
            justify-content: flex-start !important;
            margin: 0 !important;
            padding: 0 !important;
          }

          .invoice-paper
            > header
            > div:not(.cw-print-logo)
            > div:last-child
            h1 {
            margin: 0 !important;
            padding: 0 !important;
            line-height: 1.1 !important;
          }

          .invoice-paper > header > div:not(.cw-print-logo) > div:first-child {
            grid-column: 1 !important;
            grid-row: 2 !important;
            align-self: start !important;
          }
          /* CW_EXACT_TOP_ALIGNMENT_V1 */

          .invoice-paper > header {
            display: grid !important;
            grid-template-columns: 1fr 1fr !important;
            grid-template-rows: auto auto !important;
            align-items: start !important;
            column-gap: 16px !important;
          }

          .invoice-paper > header > .cw-print-logo {
            grid-column: 1 !important;
            grid-row: 1 !important;
            align-self: start !important;
            justify-self: start !important;
            display: flex !important;
            justify-content: flex-start !important;
            align-items: flex-start !important;
            margin: 0 !important;
            padding: 0 !important;
          }

          .invoice-paper > header > .cw-print-logo img {
            display: block !important;
            max-width: 220px !important;
            max-height: 110px !important;
            width: auto !important;
            height: auto !important;
            margin: 0 !important;
            padding: 0 !important;
          }

          .invoice-paper > header > div:not(.cw-print-logo) {
            display: contents !important;
          }

          .invoice-paper > header > div:not(.cw-print-logo) > div:last-child {
            grid-column: 2 !important;
            grid-row: 1 !important;
            align-self: start !important;
            margin: 0 !important;
            padding: 0 !important;
          }

          .invoice-paper
            > header
            > div:not(.cw-print-logo)
            > div:last-child
            h1 {
            margin: 0 !important;
            padding: 0 !important;
            line-height: 1 !important;
          }

          .invoice-paper > header > div:not(.cw-print-logo) > div:first-child {
            grid-column: 1 !important;
            grid-row: 2 !important;
          }
          /* CW_PRINT_HEADER_ALIGNMENT_V1 */

          .invoice-paper > header {
            display: grid !important;
            grid-template-columns: 1fr 1fr !important;
            column-gap: 16px !important;
            align-items: start !important;
          }

          .invoice-paper > header > .cw-print-logo {
            grid-column: 1 !important;
            grid-row: 1 !important;
            display: flex !important;
            justify-content: flex-start !important;
            align-items: flex-start !important;
            margin: 0 !important;
          }

          .invoice-paper > header > .cw-print-logo img {
            max-width: 220px !important;
            max-height: 110px !important;
            width: auto !important;
            height: auto !important;
          }

          .invoice-paper > header > div:not(.cw-print-logo) {
            display: contents !important;
          }

          .invoice-paper > header > div:not(.cw-print-logo) > div:first-child {
            grid-column: 1 !important;
            grid-row: 2 !important;
          }

          .invoice-paper > header > div:not(.cw-print-logo) > div:last-child {
            grid-column: 2 !important;
            grid-row: 1 / span 2 !important;
            align-self: start !important;
          }

          .invoice-paper > header h1 {
            margin-top: 0 !important;
            line-height: 1.2 !important;
          }
          /* CW_HIDE_PRINT_COMPANY_NAMES_V1 */
          .invoice-paper
            > header
            > div:not(.cw-print-logo)
            > div:first-child
            > input:nth-of-type(1),
          .invoice-paper
            > header
            > div:not(.cw-print-logo)
            > div:first-child
            > input:nth-of-type(2) {
            display: none !important;
          }
          /* CW_PRINT_HEADER_FIX_V1 */
          .invoice-paper > header {
            display: block !important;
            visibility: visible !important;
            position: relative !important;
            height: auto !important;
            overflow: visible !important;
            break-inside: avoid !important;
          }

          .invoice-paper > header > div:not(.cw-print-logo) {
            display: flex !important;
            visibility: visible !important;
          }

          .invoice-paper > header input,
          .invoice-paper > header h1,
          .invoice-paper > header p,
          .invoice-paper > header span {
            visibility: visible !important;
          }

          .invoice-paper .cw-print-logo {
            display: flex !important;
            justify-content: flex-start !important;
            width: 100% !important;
          }
          .cw-print-logo {
            display: flex !important;
            justify-content: flex-start !important;
            align-items: center !important;
            width: 100% !important;
            margin-bottom: 14px !important;
          }

          .cw-print-logo img {
            display: block !important;
            width: auto !important;
            max-width: 190px !important;
            max-height: 90px !important;
            object-fit: contain !important;
          }


          /* CW_WINDOWS_A4_HEADER_ALIGNMENT_V2 */
          .invoice-paper > header {
            display: grid !important;
            grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) !important;
            grid-template-rows: auto auto !important;
            column-gap: 16px !important;
            align-items: start !important;
          }

          .invoice-paper > header > .cw-print-logo {
            display: flex !important;
            grid-column: 1 !important;
            grid-row: 1 !important;
            width: auto !important;
            margin: 0 !important;
            padding: 0 !important;
            align-items: flex-start !important;
          }

          .invoice-paper > header > .cw-print-logo img {
            display: block !important;
            max-width: 190px !important;
            max-height: 90px !important;
            width: auto !important;
            height: auto !important;
          }

          .invoice-paper > header > div:not(.cw-print-logo) {
            display: contents !important;
          }

          .invoice-paper > header > div:not(.cw-print-logo) > div:first-child {
            grid-column: 1 !important;
            grid-row: 2 !important;
            align-self: start !important;
          }

          .invoice-paper > header > div:not(.cw-print-logo) > div:last-child {
            grid-column: 2 !important;
            grid-row: 1 / span 2 !important;
            align-self: start !important;
            margin: 0 !important;
            padding: 0 !important;
          }


          @page {
            size: A4 portrait;
            margin: 0.1in;
          }
          body {
            background: white !important;
          }
          .no-print {
            display: none !important;
          }
          .invoice-paper {
            border: none !important;
            box-shadow: none !important;
            padding: 0 !important;
            max-width: none !important;
          }
          .invoice-paper input,
          .invoice-paper textarea {
            border: none !important;
            box-shadow: none !important;
            resize: none !important;
          }

          
          /* CW_PRINT_INVOICE_DATE_ALIGNMENT_V2 */
          .invoice-paper > header
          > div:not(.cw-print-logo)
          > div:last-child
          > div.grid {
            display: grid !important;
            grid-template-columns: 75px 110px !important;
justify-content: end !important;
            width: 100% !important;
            gap: 6px 8px !important;
            align-items: center !important;
          }

          .invoice-paper > header
          > div:not(.cw-print-logo)
          > div:last-child
          > div.grid input {
            display: block !important;
            box-sizing: border-box !important;
            width: 110px !important;
            min-width: 0 !important;
            max-width: 110px !important;
            margin: 0 !important;
            padding: 0 !important;
            text-align: right !important;
            border: none !important;
          }

          .invoice-paper > header input[type="date"] {
            appearance: none !important;
            -webkit-appearance: none !important;
          }

          .invoice-paper > header
          input[type="date"]::-webkit-calendar-picker-indicator {
            display: none !important;
            -webkit-appearance: none !important;
          }

          .invoice-paper > header
          input[type="date"]::-webkit-datetime-edit {
            display: block !important;
            width: 100% !important;
            text-align: right !important;
          }

          .invoice-paper > header
          input[type="date"]::-webkit-datetime-edit-fields-wrapper {
            display: flex !important;
            width: 100% !important;
            justify-content: flex-end !important;
          }

/* CW_WORKSHOP_VEHICLE_PRINT_GRID_V1 */
@media print {
  .invoice-paper > section:has(h2) > div.grid.md\:grid-cols-3 {
    display: grid !important;
    grid-template-columns: repeat(3, minmax(0, 1fr)) !important;
    gap: 12px !important;
    width: 100% !important;
  }

  .invoice-paper > section:has(h2) > div.grid.md\:grid-cols-3 > label {
    min-width: 0 !important;
    width: 100% !important;
  }

  .invoice-paper > section:has(h2) > div.grid.md\:grid-cols-3 input {
    width: 100% !important;
    box-sizing: border-box !important;
  }
}

/* CW_WORKSHOP_VEHICLE_INPUT_BORDERS_V1 */
.invoice-paper > section:has(.md\:grid-cols-3) input {
  border: 1px solid #000 !important;
  border-radius: 6px !important;
  background: #fff !important;
  box-sizing: border-box !important;
  padding: 8px 12px !important;
}

          /* CW_PRINT_CUSTOMER_FIELD_BORDERS_V1 */
          .invoice-paper > section:first-of-type label input {
            border: 1px solid #000 !important;
            border-radius: 6px !important;
            padding: 8px 12px !important;
            background: #fff !important;
            box-shadow: none !important;
          }

          .invoice-paper table {
            page-break-inside: auto;
          }
          .invoice-paper tr {
            page-break-inside: avoid;
          }
          
          /* CW_PRINT_COMPACT_NOTES_V1 */
          .invoice-paper > section:has(textarea) {
            margin-top: 12px !important;
            margin-bottom: 0 !important;
          }

          .invoice-paper > section textarea {
          border: 1px solid #000 !important;
border-radius: 6px !important;
box-sizing: border-box !important;
            height: 28px !important;
            min-height: 28px !important;
            max-height: 28px !important;
            padding: 4px 6px !important;
            margin-top: 4px !important;
            overflow: hidden !important;
          }

          /* CW_WORKSHOP_LOCKED_BOTTOM_PRINT_V1 */
.cw-a4-print-pages .cw-workshop-locked-bottom {
  display: flow-root !important;
  width: 100% !important;
  break-inside: avoid !important;
  page-break-inside: avoid !important;
}

.cw-workshop-locked-bottom > section:first-child {
  margin-left: auto !important;
}

.cw-workshop-locked-bottom > section:has(textarea) {
  margin-top: 12px !important;
  margin-bottom: 0 !important;
}

.cw-workshop-locked-bottom > footer {
  display: block !important;
  visibility: visible !important;
  margin-top: 8px !important;
  padding-top: 8px !important;
  border-top: 1px solid #000 !important;
  text-align: center !important;
  break-inside: avoid !important;
}
          
          /* CW_PRINT_INVOICE_FOOTER_V2 */
          .invoice-paper > footer {
            display: block !important;
            visibility: visible !important;
            position: static !important;
            width: 100% !important;
            margin-top: 8px !important;
            padding-top: 8px !important;
            border-top: 1px solid #000 !important;
            text-align: center !important;
            break-inside: avoid !important;
          }


          .invoice-paper > footer p,
          .invoice-paper > footer div {
            display: block !important;
            visibility: visible !important;
            opacity: 1 !important;
          }

        }
      `}</style>

      <div className="no-print mx-auto mb-5 flex max-w-5xl flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setActiveScreen(backScreen)}
          className="inline-flex items-center gap-2 rounded-lg border bg-white px-4 py-2 font-semibold"
        >
          <ArrowLeft size={17} />{" "}
          {initialInvoice ? "Back to Records" : "Back to Sales"}
        </button>

        <button
          type="button"
          onClick={handleSaveInvoice}
          disabled={saving || issuing || locked}
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2 font-bold text-white disabled:opacity-50"
        >
          {saving
            ? "Saving..."
            : initialInvoice
              ? "Save Changes"
              : savedInvoice
                ? "Save Draft Changes"
                : "Save to Database"}
        </button>
        {savedInvoice && !isHistorical && !isIssued && (
          <button type="button" onClick={handleIssueInvoice} disabled={issuing || saving || hasUnsavedChanges} title={hasUnsavedChanges ? "Save draft changes before issuance" : "Issue official invoice"}
            className="rounded-lg bg-amber-700 px-5 py-2 font-bold text-white disabled:opacity-50">
            {issuing ? "Issuing..." : "Issue Tax Invoice / إصدار فاتورة ضريبية"}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
    if ((!canPrintOriginal && !isHistorical) || saving || issuing) {
    alert("A complete issued invoice is required before printing.");
    return;
  }

  const success = prepareA4Print();

  if (!success) {
    alert("A4 pagination failed. Printing was cancelled.");
    return;
  }

  const container = printPagesRef.current;
  const pageCount = container?.querySelectorAll(".cw-a4-page").length || 0;

  if (!pageCount) {
    alert("No A4 pages were generated.");
    return;
  }

  container.classList.add("cw-test-print-active");

  const restoreOriginalPrinting = () => {
    container.classList.remove("cw-test-print-active");
    window.removeEventListener("afterprint", restoreOriginalPrinting);
  };

  window.addEventListener("afterprint", restoreOriginalPrinting);

  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      window.print();
    });
  });
}}
          disabled={(!canPrintOriginal && !isHistorical) || saving || issuing} className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2 font-bold text-white disabled:opacity-50"
        >
          <Printer size={17} /> {canPrintOriginal ? "Print Original / Save as PDF" : isHistorical ? "Print Historical Copy" : "Issue Before Printing"}
        </button>
      </div>

      {/* CW_DRAFT_PRINT_PROTECTION_V1 */}{((!canPrintOriginal && !isHistorical) || saving || issuing) && <style>{`@media print { body { display: none !important; } }`}</style>}{issueError && <p className="no-print mx-auto mb-4 max-w-5xl rounded-lg bg-red-50 p-3 text-sm font-bold text-red-700">{issueError}</p>}
      {saveError && (
        <p className="no-print mx-auto mb-4 max-w-5xl rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700">
          {saveError}
        </p>
      )}

      {savedInvoice && (
        <p className="no-print mx-auto mb-4 max-w-5xl rounded-lg bg-emerald-50 p-3 text-sm font-semibold text-emerald-800">
          {isIssued || isHistorical ? `Invoice No: ${savedInvoice.invoice_no}` : "Draft saved successfully. Official number will be allocated upon issuance."}
        </p>
      )}
      <section className="no-print mx-auto mb-4 max-w-5xl rounded-xl border border-blue-200 bg-white p-4">
        <h2 className="mb-3 text-base font-black text-slate-800">
          Existing Customer Search / البحث عن عميل
        </h2>

        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            value={customerSearch}
            onChange={(event) => setCustomerSearch(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                searchCustomers();
              }
            }}
            placeholder="Search by customer name, phone, email or ID"
            className="min-w-56 flex-1 rounded-lg border px-3 py-2 text-sm"
          />

          <button
            type="button"
            onClick={searchCustomers}
            disabled={customerLoading || locked}
            className="rounded-lg bg-blue-700 px-5 py-2 font-bold text-white disabled:opacity-50"
          >
            {customerLoading ? "Searching..." : "Search Customer"}
          </button>
        </div>

        {customerError && (
          <p className="mt-2 text-sm text-red-700">{customerError}</p>
        )}

        {selectedCustomerId && (
          <p className="mt-2 text-sm font-semibold text-emerald-700">
            {isWalkIn
              ? "Walk-in Customer selected. Enter the individual mobile number."
              : "Existing customer selected."}
          </p>
        )}

        {customerMatches.length > 0 && (
          <div className="mt-3 max-h-60 overflow-y-auto rounded-lg border">
            {customerMatches.map((customer) => (
              <button
                key={customer.id}
                type="button"
                onClick={() => selectExistingCustomer(customer)}
                className="flex w-full items-center justify-between gap-3 border-b px-3 py-3 text-left text-sm hover:bg-blue-50"
              >
                <span className="font-semibold">{customer.name}</span>
                <span className="text-slate-500">
                  {customer.phone || customer.email || ""}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
      <main
  id="cw-original-invoice"
  className="invoice-paper mx-auto max-w-5xl rounded-xl border border-slate-200 bg-white p-6 shadow-sm md:p-10"
>
        <header className="mb-8 border-b-2 border-slate-800 pb-5">
          {/* CW_PRINT_LOGO_V1 */}
          <div className="cw-print-logo">
            <img src="/images/garage-logo.png" alt="Company Logo" />
          </div>
          <div className="flex flex-wrap justify-between gap-5">
            <div className="min-w-64 flex-1 space-y-2">
              <input
 disabled={locked || issuing || saving}                className="w-full text-2xl font-black outline-none"
                placeholder="Workshop / Company Name"
                value={invoice.company}
                onChange={(event) =>
                  updateInvoice("company", event.target.value)
                }
              />
              <input
 disabled={locked || issuing || saving}                dir="rtl"
                className="w-full text-right text-lg font-bold outline-none"
                placeholder="اسم الشركة / الورشة"
                value={invoice.companyArabic}
                onChange={(event) =>
                  updateInvoice("companyArabic", event.target.value)
                }
              />
              
              {/* CW_COMPANY_CONTACT_ICONS_V1 */}
              <div className="flex items-center gap-2">
                <House
                  size={15}
                  strokeWidth={1.8}
                  className="shrink-0 text-slate-700"
                />
                <input
 disabled={locked || issuing || saving}                  className="min-w-0 flex-1 text-sm outline-none"
                  placeholder="JEDDAH-SMART CITY ASFAN SHOP NO.2162 A.B"
                  value={invoice.companyAddress}
                  onChange={(event) =>
                    updateInvoice("companyAddress", event.target.value)
                  }
                />
              </div>

              <div className="flex items-center gap-2">
                <Phone
                  size={15}
                  strokeWidth={1.8}
                  className="shrink-0 text-slate-700"
                />
                <input
 disabled={locked || issuing || saving}                  className="min-w-0 flex-1 text-sm outline-none"
                  placeholder="+966 506620654"
                  value={invoice.companyPhone}
                  onChange={(event) =>
                    updateInvoice("companyPhone", event.target.value)
                  }
                />
              </div>

            </div>

            <div className="min-w-56">
              <h1 className="text-right text-2xl font-black">
                {!isIssued && !isHistorical ? "DRAFT - NOT ISSUED" : isIssued ? "TAX INVOICE" : partnerWorkshop ? "PARTNER WORKSHOP SALES INVOICE" : workshop ? "WORKSHOP SALES INVOICE" : "SALES INVOICE"}
              </h1>
              <p className="text-right text-lg font-bold" dir="rtl">
                {isIssued ? "فاتورة ضريبية" : "فاتورة مبيعات"}
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                <span>{isIssued || isHistorical ? "Invoice No." : "Draft Status"}</span>
                <input
                  className="w-full border-b outline-none"
                  placeholder="Number"
                  readOnly value={isIssued || isHistorical ? savedInvoice?.invoice_no || "" : "NOT ISSUED"}
                  onChange={(event) =>
                    updateInvoice("number", event.target.value)
                  }
                />
                <span>Date</span>
                <input
 disabled={locked || issuing || saving}                  type="date"
                  className="w-full border-b outline-none"
                  value={invoice.date}
                  onChange={(event) =>
                    updateInvoice("date", event.target.value)
                  }
                />
              </div>
            </div>
          </div>
        </header>

        <section className="mb-7">
          <h2 className="mb-3 text-base font-black">
            Customer Details / بيانات العميل
          </h2>
          <div className="grid grid-cols-2 gap-3">
            {field("Customer Name", "customer")}
            {field("اسم العميل", "customerArabic")}
            {field(
              isWalkIn ? "Walk-in Mobile Number *" : "Phone / الهاتف",
              "customerPhone"
            )}
            {field("Address / العنوان", "customerAddress")}

            {/* CW_CUSTOMER_VAT_FIELD_V1 */}
            {!isWalkIn && (!locked || invoice.customerVat) && (
              <label className="col-span-2 block">
                <span className="mb-1 block text-xs font-semibold text-slate-600">
                  {"Customer VAT Number / \u0627\u0644\u0631\u0642\u0645 \u0627\u0644\u0636\u0631\u064a\u0628\u064a \u0644\u0644\u0639\u0645\u064a\u0644"}
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={15}
                  dir="ltr"
                  value={invoice.customerVat}
                  onChange={(event) =>
                    updateInvoice(
                      "customerVat",
                      event.target.value.replace(/[^0-9]/g, "").slice(0, 15)
                    )
                  }
                  disabled={locked || issuing || saving}
                  className={inputClass}
                />
              </label>
            )}
          </div>
        </section>

        {workshop && !partnerWorkshop && (
          <section className="mb-7 rounded-lg border bg-slate-50 p-4">
            <h2 className="mb-3 text-base font-black">
              Vehicle Details / بيانات المركبة
            </h2>
            <div className="grid gap-3 md:grid-cols-3">
              {field("Make / الشركة", "vehicleMake")}
              {field("Model / الطراز", "vehicleModel")}
              {field("Plate Number / اللوحة", "plateNumber")}
              {field("Chassis / الهيكل", "chassisNumber")}
              {field("Mileage / العداد", "mileage")}
            </div>
          </section>
        )}

        {workshop ? (
          <>
            {renderTable("part", "Parts & Materials / قطع الغيار والمواد")}
            {renderTable("labor", "Services & Labor / الخدمات وأجور العمل")}
          </>
        ) : (
          renderTable("item", "Invoice Items / بنود الفاتورة")
        )}

        <section className="ml-auto mt-6 w-full max-w-sm space-y-3 rounded-lg border p-4">
          <div className="flex justify-between">
            <span>Subtotal / المجموع</span>
            <strong>{money(totals.subtotal)} SAR</strong>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span>Additional Discount / خصم إضافي</span>
            <input
 disabled={locked || issuing || saving}              type="number"
              min="0"
              step="0.01"
              value={invoice.discount}
              onChange={(event) =>
                updateInvoice("discount", event.target.value)
              }
              className="w-24 rounded border px-2 py-1 text-right"
            />
          </div>

          {!isHistorical && (
            <>
              <div className="flex justify-between"><span>Taxable Amount / المبلغ الخاضع للضريبة</span><strong>{money(displayTotals?.taxable ?? totals.taxable)} SAR</strong></div>
              <div className="flex justify-between"><span>VAT 15% / ضريبة القيمة المضافة</span><strong>{money(displayTotals?.vat ?? totals.vat)} SAR</strong></div>
            </>
          )}
          <div className="flex justify-between border-t-2 pt-3 text-lg font-black">
            <span>Total / الإجمالي</span>
            <span>{money(isHistorical ? totals.taxable : displayTotals?.total ?? totals.total)} SAR</span>
          </div>
        </section>

        <section className="mt-8">
          <label className="block text-sm font-bold">
            Notes / ملاحظات
            <textarea
              value={invoice.notes}
              onChange={(event) => updateInvoice("notes", event.target.value)}
                disabled={locked || issuing || saving}
              rows={3}
              className="mt-2 w-full rounded-lg border p-3 text-sm font-normal"
              placeholder="Additional notes..."
            />
          </label>
        </section>

        {workshop && (
          <div className="mt-10 grid grid-cols-2 gap-8 text-sm">
            <div className="border-t pt-2">Prepared By / أعد بواسطة</div>
            <div className="border-t pt-2">
              Customer Signature / توقيع العميل
            </div>
          </div>
        )}

        <footer className="mt-12 border-t pt-5 text-center">
          <p className="font-bold">Thank you for your business!</p>
          <p className="font-bold" dir="rtl">
            شكراً لتعاملكم معنا
          </p>

          {isIssued && savedInvoice?.zatca_qr_payload ? (
            <div className="mt-3 flex flex-col items-center gap-1">
              <QRCodeSVG value={savedInvoice.zatca_qr_payload} size={110} level="M" />
              <p className="text-[10px]">VAT No. / الرقم الضريبي: 300096253100003</p>
              <p className="text-[10px]">Issued / تاريخ الإصدار: {savedInvoice.issued_at ? new Date(savedInvoice.issued_at).toLocaleString("en-GB", { timeZone: "Asia/Riyadh", hour12: false }) : "-"}</p>
            </div>
          ) : (
            <div className="mt-5 text-[9px] leading-relaxed text-slate-500">
              <p>{DISCLAIMER_EN}</p><p dir="rtl">{DISCLAIMER_AR}</p>
            </div>
          )}
        </footer>
            </main>

      {/* CW_A4_PAGINATION_CONTAINER_V1 */}
            <div
        ref={printPagesRef}
        id="cw-a4-print-pages"
        className="cw-a4-print-pages"
        aria-hidden="true"
      />

      <p className="no-print mx-auto mt-4 max-w-5xl text-center text-xs text-amber-700">
        {isIssued || isHistorical ? "Original invoice available for reprinting." : "Save as draft, then issue the invoice before printing the final copy."}
      </p>
    </div>
  );
}
