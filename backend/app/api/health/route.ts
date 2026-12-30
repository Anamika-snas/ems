/** GET → is this process answering? Used by the load balancer. */
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ ok: true });
}
