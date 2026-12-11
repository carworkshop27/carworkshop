import "server-only";
import { requireWorkshopAdmin } from "@/lib/workshopAuth";

export const dynamic = "force-dynamic";

// CW_BUSINESS_PARTNER_PERMISSION_V1

export async function GET() {
    const auth = await requireWorkshopAdmin();

    return Response.json(
        {
            canAccessFinancials: auth.authorized === true
        },
        {
            headers: {
                "Cache-Control": "no-store"
            }
        }
    );
}