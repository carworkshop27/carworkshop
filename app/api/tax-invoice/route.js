import { enforceManagerApiAccess } from "../../../lib/managerApiGuard";
import { requireWorkshopInvoiceIssuer } from "../../../lib/workshopAuth";
import { NextResponse } from "next/server";
import { supabaseAdmin } from "../../../lib/supabaseAdmin";

export async function GET() {
  const managerAccessDenied = await enforceManagerApiAccess(
    "/api/tax-invoice",
    "GET"
  );

  if (managerAccessDenied) return managerAccessDenied;

  try {
    const { data, error } = await supabaseAdmin
      .from("tax_invoices")
      .select(
        "id, quotation_id, quotation_no, tax_invoice_no, issue_date, issue_time, supply_date, customer_name, address, contact_number, email, customer_vat_number, customer_cr_number, subtotal, discount, additional_discount, taxable_amount, vat_rate, vat_amount, total_amount, items, zatca_qr_payload, zatca_issued_at",
      )
      .order("issue_date", { ascending: false });

    if (error) {
      console.error("Get tax invoices error:", error);

      return NextResponse.json(
        {
          error: error.message || "Failed to load tax invoices.",
        },
        { status: 500 },
      );
    }

    return NextResponse.json(data || []);
  } catch (error) {
    console.error("Tax Invoice GET error:", error);

    return NextResponse.json(
      {
        error: error.message || "Failed to load tax invoices.",
      },
      { status: 500 },
    );
  }
}

export async function POST() {
  const managerAccessDenied = await enforceManagerApiAccess(
    "/api/tax-invoice",
    "POST"
  );

  if (managerAccessDenied) return managerAccessDenied;

  return NextResponse.json(
    {
      error: "Legacy invoice creation is disabled. Use the coordinated ZATCA issuance endpoint."
    },
    { status: 409 }
  );
}
