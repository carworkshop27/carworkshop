import { supabaseAdmin } from "../../../lib/supabaseAdmin";
import { requireWorkshopIntakeAccess } from "../../../lib/workshopAuth";
import { enforceManagerApiAccess } from "../../../lib/managerApiGuard";

// CW_VEHICLE_DELIVERY_API_V1

export const dynamic = "force-dynamic";

const API_PATH = "/api/vehicle-delivery";

const JOB_FIELDS = [
  "id",
  "owner",
  "phone",
  "email",
  "company",
  "customer_id",
  "make",
  "model",
  "year",
  "color",
  "plate",
  "intake_date",
  "intake_time",
  "intake_completed_at",
  "approximate_cost",
  "payment_status",
  "status"
].join(",");

function reply(data, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store"
    }
  });
}

async function authorize(method) {
  const denied = await enforceManagerApiAccess(
    API_PATH,
    method
  );

  if (denied) {
    return { response: denied };
  }

  const access = await requireWorkshopIntakeAccess();

  if (!access.authorized) {
    return {
      response: reply(
        { error: access.error },
        access.status || 403
      )
    };
  }

  return { user: access.user };
}

async function loadJob(jobId) {
  return supabaseAdmin
    .from("jobs")
    .select(JOB_FIELDS)
    .eq("id", jobId)
    .maybeSingle();
}

export async function GET(request) {
  try {
    const access = await authorize("GET");

    if (access.response) {
      return access.response;
    }

    const params = new URL(request.url).searchParams;
    const jobId = String(
      params.get("jobId") || ""
    ).trim();

    if (!jobId) {
      const { data, error } = await supabaseAdmin
        .from("vehicle_delivery_notes")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);

      if (error) throw error;

      return reply({
        success: true,
        deliveries: data || []
      });
    }

    const { data: job, error: jobError } =
      await loadJob(jobId);

    if (jobError) throw jobError;

    if (!job) {
      return reply(
        { error: "Job Card not found." },
        404
      );
    }

    const { data: delivery, error: deliveryError } =
      await supabaseAdmin
        .from("vehicle_delivery_notes")
        .select("*")
        .eq("job_id", jobId)
        .maybeSingle();

    if (deliveryError) throw deliveryError;

    return reply({
      success: true,
      job,
      originalIntakeAmount: job.approximate_cost,
      finalDeliveryAmount:
        delivery?.final_delivery_amount ??
        job.approximate_cost,
      delivery: delivery || null,
      isDelivered: Boolean(delivery)
    });

  } catch (error) {
    console.error("Vehicle delivery GET:", error);

    return reply(
      { error: "Unable to retrieve delivery information." },
      500
    );
  }
}

export async function POST(request) {
  try {
    const access = await authorize("POST");

    if (access.response) {
      return access.response;
    }

    let body;

    try {
      body = await request.json();
    } catch {
      return reply(
        { error: "Invalid request data." },
        400
      );
    }

    if (!body || typeof body !== "object") {
      return reply(
        { error: "Invalid request data." },
        400
      );
    }

    const jobId = String(body.jobId || "").trim();

        // CW_DELIVERY_PAYMENT_API_V1
    const amountReceived = String(
      body.amountReceived ?? "0"
    ).trim();

    if (!/^\d{1,12}(\.\d{1,2})?$/.test(amountReceived)) {
      return Response.json(
        { success: false, error: "Invalid received amount." },
        { status: 400 }
      );
    }

    if (
      String(body.paymentMethod || "").trim() === "Credit" &&
      Number(amountReceived) > 0
    ) {
      return Response.json(
        { success: false, error: "Credit delivery cannot record a cash or online receipt." },
        { status: 400 }
      );
    }

    const paymentMethod = String(
      body.paymentMethod || ""
    ).trim();

    const comments = String(
      body.comments || ""
    ).trim();

    const amountText = String(
      body.finalDeliveryAmount ?? ""
    ).trim();

    if (!jobId) {
      return reply(
        { error: "Job Card number is required." },
        400
      );
    }

    if (!/^\d{1,12}(\.\d{1,2})?$/.test(amountText)) {
      return reply(
        { error: "Enter a valid final delivery amount." },
        400
      );
    }

    const finalAmount = Number(amountText);

    if (!["Credit", "Cash", "Online"].includes(paymentMethod)) {
      return reply(
        { error: "Select Credit, Cash or Online." },
        400
      );
    }

    if (comments.length > 5000) {
      return reply(
        { error: "Comments exceed the permitted length." },
        400
      );
    }

    const { data: job, error: jobError } =
      await loadJob(jobId);

    if (jobError) throw jobError;

    if (!job) {
      return reply(
        { error: "Job Card not found." },
        404
      );
    }

    if (!job.intake_completed_at) {
      return reply(
        { error: "Vehicle Intake must be completed first." },
        409
      );
    }

    const { data: existing, error: existingError } =
      await supabaseAdmin
        .from("vehicle_delivery_notes")
        .select("id")
        .eq("job_id", jobId)
        .maybeSingle();

    if (existingError) throw existingError;

    if (existing) {
      return reply(
        { error: "A Delivery Note already exists for this Job Card." },
        409
      );
    }

    const record = {
      job_id: job.id,
      customer_id: job.customer_id || null,
      customer_name: job.owner,
      customer_phone: job.phone || null,
      customer_email: job.email || null,
      company_name: job.company || null,

      vehicle_make: job.make || null,
      vehicle_model: job.model || null,
      vehicle_year: job.year || null,
      vehicle_color: job.color || null,
      plate_number: job.plate || null,

      intake_date: job.intake_date || null,
      intake_time: job.intake_time || null,

      original_intake_amount: job.approximate_cost,
      final_delivery_amount: finalAmount,
      payment_method: paymentMethod,
      amount_received: Number(amountReceived),

      comments: comments || null,

      delivered_by:
        access.user.full_name ||
        access.user.username ||
        access.user.id
    };

    const { data: delivery, error: saveError } =
      await supabaseAdmin
        .from("vehicle_delivery_notes")
        .insert(record)
        .select("*")
        .single();

    if (saveError?.code === "23505") {
      return reply(
        { error: "This vehicle already has a Delivery Note." },
        409
      );
    }

    if (saveError) throw saveError;

    return reply({
      success: true,
      message: "Vehicle delivery saved successfully.",
      delivery
    }, 201);

  } catch (error) {
    console.error("Vehicle delivery POST:", error);

    return reply(
      { error: "Unable to save Vehicle Delivery Note." },
      500
    );
  }
}