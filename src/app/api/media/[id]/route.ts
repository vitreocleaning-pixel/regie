import { readFileSync } from "node:fs";
import { canAccessClient, requireUser } from "@/lib/auth";
import { getMedia, mediaPath } from "@/lib/media";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await context.params;
  const media = getMedia(id);
  if (!media || !canAccessClient(user, media.client_id)) {
    return new Response("Introuvable", { status: 404 });
  }
  const bytes = readFileSync(mediaPath(media.client_id, media.stored_name));
  return new Response(bytes, {
    headers: {
      "Content-Type": media.mime,
      "Content-Disposition": `inline; filename="${media.original_name.replace(/"/g, "")}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
