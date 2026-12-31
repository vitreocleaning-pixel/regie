import { jobKeyMatches } from "@/lib/jobs";
import { processDuePublications } from "@/lib/publish";

export async function POST(request: Request) {
  const key = request.headers.get("x-pubnevo-job-key") || request.headers.get("x-regie-job-key");
  if (!jobKeyMatches(key)) {
    return Response.json({ ok: false, error: "Clé de tâche refusée." }, { status: 401 });
  }
  const result = await processDuePublications(null);
  return Response.json({ ok: true, ...result });
}
