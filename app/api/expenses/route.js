import { enforceManagerApiAccess } from "../../../lib/managerApiGuard";
import { NextResponse } from "next/server";
import { supabaseServer } from "../../../lib/supabaseServer";
import { requireWorkshopSuperUser, requireWorkshopAdmin, requireWorkshopAdminOrManager } from "../../../lib/workshopAuth";

const EXPENSE_BUCKET = "expense-invoices";

const ALLOWED_FILE_TYPES = ["application/pdf", "image/jpeg", "image/png"];

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

export async function GET() {
  const managerAccessDenied = await enforceManagerApiAccess(
    "/api/expenses",
    "GET"
  );

  if (managerAccessDenied) return managerAccessDenied;

  try {
    const { data: expenses, error: expensesError } = await supabaseServer
      .from("expenses")
      .select("*")
      .order("expense_date", { ascending: false })
      .order("created_at", { ascending: false });

    if (expensesError) {
      console.error("Expense records load error:", expensesError);

      return NextResponse.json(
        { error: expensesError.message },
        { status: 500 },
      );
    }

    if (!expenses || expenses.length === 0) {
      return NextResponse.json([]);
    }

    // CW_EXPENSE_ITEMS_BATCH_V1
    const expenseIds = expenses.map((expense) => expense.id);

    const items = [];
    const batchSize = 100;
    const pageSize = 500;

    for (let i = 0; i < expenseIds.length; i += batchSize) {
      const batchIds = expenseIds.slice(i, i + batchSize);
      let offset = 0;

      while (true) {
        const { data: batchItems, error: itemsError } =
          await supabaseServer
            .from("expense_items")
            .select("*")
            .in("expense_id", batchIds)
            .order("created_at", { ascending: true })
            .order("id", { ascending: true })
            .range(offset, offset + pageSize - 1);

        if (itemsError) {
          console.error("Expense items load error:", itemsError);

          return NextResponse.json(
            { error: itemsError.message },
            { status: 500 }
          );
        }

        const rows = batchItems || [];

        items.push(...rows);

        if (rows.length < pageSize) {
          break;
        }

        offset += rows.length;
      }
    }

    const itemsByExpense = new Map();

    for (const item of items || []) {
      if (!itemsByExpense.has(item.expense_id)) {
        itemsByExpense.set(item.expense_id, []);
      }

      itemsByExpense.get(item.expense_id).push(item);
    }

    const result = expenses.map((expense) => ({
      ...expense,
      items: itemsByExpense.get(expense.id) || [],
    }));

    return NextResponse.json(result);
  } catch (error) {
    console.error("Expense GET error:", error);

    return NextResponse.json(
      { error: error.message || "Failed to load expenses." },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  const managerAccessDenied = await enforceManagerApiAccess(
    "/api/expenses",
    "POST"
  );

  if (managerAccessDenied) return managerAccessDenied;

  let uploadedFilePath = null;
  let createdExpenseId = null;

  try {
    const formData = await request.formData();

    const expenseNo = String(formData.get("expenseNo") || "").trim();
    const expenseDate = String(formData.get("expenseDate") || "").trim();
    const expenseType = String(formData.get("expenseType") || "").trim();
    const vatRegistrationNumber = String(
      formData.get("vatRegistrationNumber") || "",
    ).trim();

    const subtotal = Number(formData.get("subtotal") || 0);
    const vatAmount = Number(formData.get("vatAmount") || 0);
    const grandTotal = Number(formData.get("grandTotal") || 0);

    const itemsRaw = String(formData.get("items") || "[]");

    if (!expenseDate) {
      return NextResponse.json(
        { error: "Expense date is required." },
        { status: 400 },
      );
    }

    if (!expenseType) {
      return NextResponse.json(
        { error: "Expense type is required." },
        { status: 400 },
      );
    }

    let items;

    try {
      items = JSON.parse(itemsRaw);
    } catch {
      return NextResponse.json(
        { error: "Invalid expense details." },
        { status: 400 },
      );
    }

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: "At least one expense detail is required." },
        { status: 400 },
      );
    }

    const cleanedItems = items.map((item) => {
      const description = String(item.description || "").trim();
      const amount = Number(item.amount || 0);
      const vat = Number(item.vat || 0);

      return {
        description,
        amount,
        vat,
        line_total: amount + vat,
      };
    });


    if (
      cleanedItems.some(
        (item) =>
          !Number.isFinite(item.amount) ||
          item.amount <= 0 ||
          !Number.isFinite(item.vat) ||
          item.vat < 0,
      )
    ) {
      return NextResponse.json(
        { error: "Expense amounts and VAT must be valid positive numbers." },
        { status: 400 },
      );
    }

    if (
      !Number.isFinite(subtotal) ||
      !Number.isFinite(vatAmount) ||
      !Number.isFinite(grandTotal)
    ) {
      return NextResponse.json(
        { error: "Invalid expense totals." },
        { status: 400 },
      );
    }

    const calculatedSubtotal = cleanedItems.reduce(
      (sum, item) => sum + item.amount,
      0,
    );

    const calculatedVat = cleanedItems.reduce((sum, item) => sum + item.vat, 0);

    const calculatedGrandTotal = calculatedSubtotal + calculatedVat;

    const rounded = (value) => Number(Number(value).toFixed(2));

    if (
      rounded(subtotal) !== rounded(calculatedSubtotal) ||
      rounded(vatAmount) !== rounded(calculatedVat) ||
      rounded(grandTotal) !== rounded(calculatedGrandTotal)
    ) {
      return NextResponse.json(
        { error: "Expense totals do not match the expense details." },
        { status: 400 },
      );
    }

    const invoiceFile = formData.get("invoiceFile");

    if (
      !invoiceFile ||
      typeof invoiceFile !== "object" ||
      typeof invoiceFile.size !== "number" ||
      invoiceFile.size <= 0
    ) {
      return NextResponse.json(
        { error: "Expense invoice is required." },
        { status: 400 },
      );
    }

    if (
      invoiceFile &&
      typeof invoiceFile === "object" &&
      typeof invoiceFile.size === "number" &&
      invoiceFile.size > 0
    ) {
      if (!ALLOWED_FILE_TYPES.includes(invoiceFile.type)) {
        return NextResponse.json(
          { error: "Invoice must be PDF, JPG, JPEG, or PNG." },
          { status: 400 },
        );
      }

      if (invoiceFile.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          { error: "Invoice file must not exceed 10 MB." },
          { status: 400 },
        );
      }
    }

    const generatedExpenseNo =
      expenseNo || `EXP-${expenseDate.replaceAll("-", "")}-${Date.now()}`;

    const expenseInsert = {
      expense_no: generatedExpenseNo,
      expense_date: expenseDate,
      expense_type: expenseType,
      vat_registration_number: vatRegistrationNumber || null,
      subtotal: rounded(calculatedSubtotal),
      vat_amount: rounded(calculatedVat),
      grand_total: rounded(calculatedGrandTotal),
      invoice_file_name: null,
      invoice_file_path: null,
    };

    // Upload invoice first.
    if (
      invoiceFile &&
      typeof invoiceFile === "object" &&
      typeof invoiceFile.size === "number" &&
      invoiceFile.size > 0
    ) {
      const originalName = String(invoiceFile.name || "invoice");
      const extension = originalName.includes(".")
        ? originalName.split(".").pop().toLowerCase()
        : "bin";

      const safeBaseName = originalName
        .replace(/\.[^/.]+$/, "")
        .replace(/[^a-zA-Z0-9-_]/g, "-")
        .replace(/-+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 80);

      const fileName = `${safeBaseName || "invoice"}-${Date.now()}.${extension}`;

      uploadedFilePath = `expenses/${generatedExpenseNo}/${fileName}`;

      const fileBuffer = Buffer.from(await invoiceFile.arrayBuffer());

      const { error: uploadError } = await supabaseServer.storage
        .from(EXPENSE_BUCKET)
        .upload(uploadedFilePath, fileBuffer, {
          contentType: invoiceFile.type,
          upsert: false,
        });

      if (uploadError) {
        console.error("Expense invoice upload error:", uploadError);

        return NextResponse.json(
          { error: uploadError.message || "Failed to upload expense invoice." },
          { status: 500 },
        );
      }

      expenseInsert.invoice_file_name = originalName;
      expenseInsert.invoice_file_path = uploadedFilePath;
    }

    // Create parent expense.
    const { data: createdExpense, error: expenseError } = await supabaseServer
      .from("expenses")
      .insert(expenseInsert)
      .select()
      .single();

    if (expenseError) {
      console.error("Expense insert error:", expenseError);

      if (uploadedFilePath) {
        await supabaseServer.storage
          .from(EXPENSE_BUCKET)
          .remove([uploadedFilePath]);
      }

      return NextResponse.json(
        { error: expenseError.message || "Failed to save expense." },
        { status: 500 },
      );
    }

    createdExpenseId = createdExpense.id;

    // Create expense detail records.
    const itemRows = cleanedItems.map((item) => ({
      expense_id: createdExpense.id,
      description: item.description,
      amount: rounded(item.amount),
      vat: rounded(item.vat),
      line_total: rounded(item.line_total),
    }));

    const { data: createdItems, error: itemsError } = await supabaseServer
      .from("expense_items")
      .insert(itemRows)
      .select();

    if (itemsError) {
      console.error("Expense items insert error:", itemsError);

      await supabaseServer
        .from("expenses")
        .delete()
        .eq("id", createdExpense.id);

      if (uploadedFilePath) {
        await supabaseServer.storage
          .from(EXPENSE_BUCKET)
          .remove([uploadedFilePath]);
      }

      return NextResponse.json(
        { error: itemsError.message || "Failed to save expense details." },
        { status: 500 },
      );
    }

    return NextResponse.json(
      {
        success: true,
        expense: {
          ...createdExpense,
          items: createdItems || [],
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Expense POST error:", error);

    if (createdExpenseId) {
      await supabaseServer.from("expenses").delete().eq("id", createdExpenseId);
    }

    if (uploadedFilePath) {
      await supabaseServer.storage
        .from(EXPENSE_BUCKET)
        .remove([uploadedFilePath]);
    }

    return NextResponse.json(
      { error: error.message || "Failed to save expense." },
      { status: 500 },
    );
  }
}

export async function DELETE(request) {
  const managerAccessDenied = await enforceManagerApiAccess(
    "/api/expenses",
    "DELETE"
  );

  if (managerAccessDenied) return managerAccessDenied;

  try {
    const auth = await requireWorkshopAdmin();

    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status },
      );
    }

    const { searchParams } = new URL(request.url);
    const expenseId = searchParams.get("id");

    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!expenseId || !uuidPattern.test(expenseId)) {
      return NextResponse.json(
        { error: "Invalid expense ID." },
        { status: 400 },
      );
    }

    const { data: expense, error: lookupError } = await supabaseServer
      .from("expenses")
      .select("id, expense_no, invoice_file_path")
      .eq("id", expenseId)
      .maybeSingle();

    if (lookupError) {
      console.error("Expense delete lookup error:", lookupError);

      return NextResponse.json(
        { error: "Unable to verify expense record." },
        { status: 500 },
      );
    }

    if (!expense) {
      return NextResponse.json(
        { error: "Expense record not found." },
        { status: 404 },
      );
    }

    const { data: deleted, error: deleteError } = await supabaseServer
      .from("expenses")
      .delete()
      .eq("id", expenseId)
      .select("id")
      .maybeSingle();

    if (deleteError || !deleted) {
      console.error("Expense database deletion error:", deleteError);

      return NextResponse.json(
        { error: "Unable to delete expense record." },
        { status: 500 },
      );
    }

    // PostgreSQL ON DELETE CASCADE removes associated expense_items.
    // Storage cleanup is performed only after successful database deletion.
    let invoiceCleanupWarning = null;

    if (expense.invoice_file_path) {
      const { data: otherReferences, error: referenceError } =
        await supabaseServer
          .from("expenses")
          .select("id")
          .eq("invoice_file_path", expense.invoice_file_path)
          .limit(1);

      if (referenceError) {
        console.error("Expense invoice reference check error:", referenceError);
        invoiceCleanupWarning =
          "Expense deleted, but invoice cleanup could not be verified.";
      } else if (!otherReferences?.length) {
        const { error: storageError } = await supabaseServer.storage
          .from(EXPENSE_BUCKET)
          .remove([expense.invoice_file_path]);

        if (storageError) {
          console.error("Expense invoice cleanup error:", storageError);
          invoiceCleanupWarning =
            "Expense deleted, but the attached invoice file could not be removed.";
        }
      }
    }

    return NextResponse.json({
      success: true,
      deletedId: deleted.id,
      message: "Expense record deleted successfully.",
      warning: invoiceCleanupWarning,
    });
  } catch (error) {
    console.error("Expense DELETE API error:", error);

    return NextResponse.json(
      { error: "Unable to delete expense record." },
      { status: 500 },
    );
  }
}

export async function PUT(request) {
  const managerAccessDenied = await enforceManagerApiAccess(
    "/api/expenses",
    "PUT"
  );

  if (managerAccessDenied) return managerAccessDenied;

  try {
    const auth = await requireWorkshopAdminOrManager();

    if (!auth.authorized) {
      return NextResponse.json(
        { error: auth.error },
        { status: auth.status }
      );
    }

    const isMultipart = request.headers
      .get("content-type")
      ?.toLowerCase()
      .startsWith("multipart/form-data");

    let replacementFile = null;
    let body;

    if (isMultipart) {
      const formData = await request.formData();
      replacementFile = formData.get("invoiceFile");

      try {
        body = JSON.parse(String(formData.get("expenseData") || ""));
      } catch {
        return NextResponse.json(
          { error: "Invalid expense information." },
          { status: 400 }
        );
      }

      if (
        !replacementFile ||
        typeof replacementFile.arrayBuffer !== "function" ||
        !replacementFile.size ||
        !ALLOWED_FILE_TYPES.includes(replacementFile.type) ||
        replacementFile.size > MAX_FILE_SIZE
      ) {
        return NextResponse.json(
          { error: "Choose a valid PDF, JPG, JPEG, or PNG invoice up to 10 MB." },
          { status: 400 }
        );
      }
    } else {
      body = await request.json();
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        { error: "Invalid request." },
        { status: 400 }
      );
    }

    const {
      id,
      expenseDate,
      expenseType,
      vatRegistrationNumber,
      items,
    } = body;

    const uuidPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (
      typeof id !== "string" ||
      !uuidPattern.test(id) ||
      typeof expenseDate !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(expenseDate) ||
      typeof expenseType !== "string" ||
      !expenseType.trim() ||
      (vatRegistrationNumber != null &&
        typeof vatRegistrationNumber !== "string") ||
      !Array.isArray(items) ||
      items.length === 0
    ) {
      return NextResponse.json(
        { error: "Invalid expense information." },
        { status: 400 }
      );
    }

    const cleanedItems = [];

    for (const item of items) {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        return NextResponse.json(
          { error: "Invalid expense detail." },
          { status: 400 }
        );
      }

      const description =
        typeof item.description === "string"
          ? item.description.trim()
          : "";

      const amount = Number(item.amount);
      const vat = Number(item.vat);

      if (
        !Number.isFinite(amount) ||
        amount < 0 ||
        !Number.isFinite(vat) ||
        vat < 0 ||
        !Number.isInteger(Math.round(amount * 100)) ||
        !Number.isInteger(Math.round(vat * 100)) ||
        Math.abs(amount * 100 - Math.round(amount * 100)) > 0.000001 ||
        Math.abs(vat * 100 - Math.round(vat * 100)) > 0.000001 ||
        (item.id != null &&
          (typeof item.id !== "string" ||
            !uuidPattern.test(item.id)))
      ) {
        return NextResponse.json(
          { error: "Invalid expense detail values." },
          { status: 400 }
        );
      }

      cleanedItems.push({
        ...(item.id ? { id: item.id } : {}),
        description,
        amount: amount.toFixed(2),
        vat: vat.toFixed(2),
      });
    }

    let uploadedPath = null;
    let previousPath = null;

    if (replacementFile) {
      const { data: currentExpense, error: lookupError } =
        await supabaseServer
          .from("expenses")
          .select("id, expense_no, invoice_file_path")
          .eq("id", id)
          .maybeSingle();

      if (lookupError || !currentExpense) {
        return NextResponse.json(
          { error: "Unable to verify the expense record." },
          { status: lookupError ? 500 : 404 }
        );
      }

      previousPath = currentExpense.invoice_file_path || null;

      const expectedPath = body.expectedInvoicePath ?? null;

      if (previousPath !== expectedPath) {
        return NextResponse.json(
          { error: "The invoice has changed. Refresh the expense before saving." },
          { status: 409 }
        );
      }

      const extensionByType = {
        "application/pdf": "pdf",
        "image/jpeg": "jpg",
        "image/png": "png",
      };

      const extension = extensionByType[replacementFile.type];
      const safeExpenseNo = String(currentExpense.expense_no)
        .replace(/[^a-zA-Z0-9_-]/g, "-");

      uploadedPath =
        `expenses/${safeExpenseNo}/replacement-${crypto.randomUUID()}.${extension}`;

      const fileBuffer = Buffer.from(await replacementFile.arrayBuffer());

      const { error: uploadError } = await supabaseServer.storage
        .from(EXPENSE_BUCKET)
        .upload(uploadedPath, fileBuffer, {
          contentType: replacementFile.type,
          upsert: false,
        });

      if (uploadError) {
        console.error("Expense replacement upload error:", uploadError);

        return NextResponse.json(
          { error: "Unable to upload replacement invoice." },
          { status: 500 }
        );
      }

      let replacementResult;

      try {
        replacementResult = await supabaseServer.rpc(
          "admin_update_expense_with_invoice",
          {
            p_expense_id: id,
            p_expense_date: expenseDate,
            p_expense_type: expenseType.trim(),
            p_vat_registration_number:
              (vatRegistrationNumber || "").trim(),
            p_items: cleanedItems,
            p_expected_invoice_path: expectedPath,
            p_invoice_file_name: replacementFile.name,
            p_invoice_file_path: uploadedPath,
          }
        );
      } catch (rpcError) {
        replacementResult = { error: rpcError };
      }

      if (replacementResult.error) {
        console.error(
          "Expense invoice replacement transaction error:",
          replacementResult.error
        );

        const { error: cleanupError } = await supabaseServer.storage
          .from(EXPENSE_BUCKET)
          .remove([uploadedPath]);

        if (cleanupError) {
          console.error("Failed replacement upload cleanup:", cleanupError);
        }

        return NextResponse.json(
          { error: "Expense update failed. The original invoice was preserved." },
          { status: 500 }
        );
      }

      let warning = null;

      if (previousPath && previousPath !== uploadedPath) {
        const { data: references, error: referenceError } =
          await supabaseServer
            .from("expenses")
            .select("id")
            .eq("invoice_file_path", previousPath)
            .limit(1);

        if (referenceError) {
          warning = "Expense saved, but previous invoice cleanup could not be verified.";
        } else if (!references?.length) {
          const { error: removeError } = await supabaseServer.storage
            .from(EXPENSE_BUCKET)
            .remove([previousPath]);

          if (removeError) {
            console.error("Previous invoice cleanup error:", removeError);
            warning = "Expense saved, but the previous invoice file could not be removed.";
          }
        }
      }

      return NextResponse.json({
        success: true,
        result: replacementResult.data,
        invoiceReplaced: true,
        warning,
      });
    }

    const { data, error } = await supabaseServer.rpc(
      "admin_update_expense",
      {
        p_expense_id: id,
        p_expense_date: expenseDate,
        p_expense_type: expenseType.trim(),
        p_vat_registration_number:
          (vatRegistrationNumber || "").trim(),
        p_items: cleanedItems,
      }
    );

    if (error) {
      console.error("Expense update error:", error);

      return NextResponse.json(
        { error: "Unable to update expense." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      result: data,
    });
  } catch (error) {
    console.error("Expense PUT API error:", error);

    return NextResponse.json(
      { error: "Unable to process expense update." },
      { status: 500 }
    );
  }
}