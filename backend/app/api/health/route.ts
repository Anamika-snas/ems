/**
 * GET → can the site work? 503 when the database does not answer.
 * GET ?live → is this process answering? Used by the load balancer.
 */
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  if (!new URL(req.url).searchParams.has("live")) {
    const { error } = await supabaseAdmin
      .from("departments")
      .select("id")
      .limit(1)
      .abortSignal(AbortSignal.timeout(5000));
    if (error)
      return Response.json(
        { ok: false, error: "The database is not answering" },
        { status: 503 }
      );
  }
  return Response.json({ ok: true });
}
