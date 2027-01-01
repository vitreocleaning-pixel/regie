import { configuredNetworks } from "@/lib/connectors";
import { getDb } from "@/lib/db";
import { ollamaReady } from "@/lib/ollama";

export async function GET() {
  const clients = getDb().prepare("SELECT COUNT(*) AS count FROM clients").get() as { count: number };
  const connected = getDb()
    .prepare("SELECT COUNT(*) AS count FROM social_accounts WHERE status = 'connecte'")
    .get() as { count: number };
  const ollama = await ollamaReady();
  return Response.json({
    ok: true,
    service: "pubnevo",
    clients: clients.count,
    comptesConnectes: connected.count,
    applicationsConfigurees: [...configuredNetworks()],
    ollama,
    publication: connected.count > 0 ? "possible_apres_validation" : "bloquee_sans_connexion",
  });
}
