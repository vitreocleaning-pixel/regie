import { NextResponse } from "next/server";
import { canAccessClient, isTeam, requireUser } from "@/lib/auth";
import { authorizationUrl, connectionBlockReason, createOAuthState } from "@/lib/connectors";
import { NETWORKS, type Network } from "@/lib/types";

export async function GET(request: Request, context: { params: Promise<{ network: string }> }) {
  const user = await requireUser();
  const { network: raw } = await context.params;
  const network = raw as Network;
  const clientId = new URL(request.url).searchParams.get("clientId") || "";
  if (!NETWORKS.includes(network) || !clientId || !canAccessClient(user, clientId) || !isTeam(user)) {
    return NextResponse.redirect(new URL("/clients", request.url));
  }
  const blocked = connectionBlockReason(network);
  if (blocked) {
    return NextResponse.redirect(new URL(`/clients/${clientId}?erreur=${encodeURIComponent(blocked)}`, request.url));
  }
  const state = createOAuthState(clientId, network, user.id);
  return NextResponse.redirect(authorizationUrl(network, state));
}
