import { NextResponse } from "next/server";
import { writeAudit } from "@/lib/audit";
import { clearConnection, completeOAuth, consumeOAuthState } from "@/lib/connectors";
import { NETWORKS, type Network } from "@/lib/types";

export async function GET(request: Request, context: { params: Promise<{ network: string }> }) {
  const { network: raw } = await context.params;
  const network = raw as Network;
  const url = new URL(request.url);
  const state = url.searchParams.get("state") || "";
  const code = url.searchParams.get("code") || "";
  const oauthError = url.searchParams.get("error_description") || url.searchParams.get("error") || "";
  const stored = consumeOAuthState(state);
  if (!NETWORKS.includes(network) || !stored) {
    return NextResponse.redirect(new URL("/connecteurs?erreur=etat", request.url));
  }
  if (oauthError || !code) {
    const detail = oauthError || "Aucun code d'autorisation reçu.";
    clearConnection(stored.client_id, stored.network, detail);
    writeAudit({
      actorId: stored.actor_id,
      clientId: stored.client_id,
      action: "reseau.connexion.refusee",
      detail: `${stored.network}: ${detail}`,
    });
    return NextResponse.redirect(new URL(`/clients/${stored.client_id}`, request.url));
  }
  try {
    await completeOAuth(stored.network, stored.client_id, code);
    writeAudit({
      actorId: stored.actor_id,
      clientId: stored.client_id,
      action: "reseau.oauth.retour",
      detail: `${stored.network}: retour OAuth traité. Le statut connecté n'est posé qu'après confirmation API.`,
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Connexion refusée.";
    clearConnection(stored.client_id, stored.network === "instagram" ? "facebook" : stored.network, detail);
    writeAudit({
      actorId: stored.actor_id,
      clientId: stored.client_id,
      action: "reseau.connexion.refusee",
      detail: `${stored.network}: ${detail}`,
    });
  }
  return NextResponse.redirect(new URL(`/clients/${stored.client_id}`, request.url));
}
