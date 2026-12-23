// Missing files do not need a page layout or any published content queries.
export const dynamic = "force-static";

export function GET() {
  return new Response("Súbor sa nenašiel.", { status: 404 });
}
