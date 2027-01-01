import { decryptSecret, encryptSecret } from "./crypto";
import { getDb, newId, nowIso } from "./db";
import { errorText, readJson } from "./http";
import type { Network } from "./types";

const GRAPH = "https://graph.facebook.com/v27.0";

export type ConnectorApp = {
  network: Network;
  appId: string;
  secret: string;
};

type TokenBundle = {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: string;
  scopes?: string;
};

export function appBaseUrl() {
  return (process.env.PUBNEVO_BASE_URL || process.env.REGIE_BASE_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
}

export function redirectUri(network: Network) {
  return `${appBaseUrl()}/api/oauth/${network}/callback`;
}

export function saveConnectorApp(network: Network, appId: string, secret: string) {
  const encrypted = encryptSecret(secret);
  getDb()
    .prepare(
      `INSERT INTO connector_apps (network, app_id, secret_ciphertext, secret_iv, secret_tag, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(network) DO UPDATE SET
         app_id = excluded.app_id,
         secret_ciphertext = excluded.secret_ciphertext,
         secret_iv = excluded.secret_iv,
         secret_tag = excluded.secret_tag,
         updated_at = excluded.updated_at`,
    )
    .run(network, appId, encrypted.ciphertext, encrypted.iv, encrypted.tag, nowIso());
}

function envConnectorApp(network: Network): ConnectorApp | null {
  if (network === "facebook" || network === "instagram") {
    const appId = (process.env.META_APP_ID || "").trim();
    const secret = (process.env.META_APP_SECRET || "").trim();
    if (appId && secret) return { network, appId, secret };
  }
  if (network === "linkedin") {
    const appId = (process.env.LINKEDIN_CLIENT_ID || "").trim();
    const secret = (process.env.LINKEDIN_CLIENT_SECRET || "").trim();
    if (appId && secret) return { network, appId, secret };
  }
  if (network === "tiktok") {
    const appId = (process.env.TIKTOK_CLIENT_KEY || "").trim();
    const secret = (process.env.TIKTOK_CLIENT_SECRET || "").trim();
    if (appId && secret) return { network, appId, secret };
  }
  return null;
}

export function getConnectorApp(network: Network): ConnectorApp | null {
  const lookup = network === "instagram" ? "facebook" : network;
  const row = getDb()
    .prepare(
      "SELECT network, app_id, secret_ciphertext, secret_iv, secret_tag FROM connector_apps WHERE network = ?",
    )
    .get(lookup) as
    | {
        network: Network;
        app_id: string;
        secret_ciphertext: string;
        secret_iv: string;
        secret_tag: string;
      }
    | undefined;
  if (row) {
    return {
      network,
      appId: row.app_id,
      secret: decryptSecret(row.secret_ciphertext, row.secret_iv, row.secret_tag),
    };
  }
  return envConnectorApp(network);
}

export function configuredNetworks() {
  const rows = getDb().prepare("SELECT network FROM connector_apps").all() as { network: Network }[];
  const set = new Set(rows.map((row) => row.network));
  if (envConnectorApp("facebook")) set.add("facebook");
  if (envConnectorApp("linkedin")) set.add("linkedin");
  if (envConnectorApp("tiktok")) set.add("tiktok");
  if (set.has("facebook")) set.add("instagram");
  return set;
}

function storeTokens(clientId: string, network: Network, tokens: TokenBundle, extra: {
  status: string;
  displayName?: string;
  externalId?: string;
  lastError?: string;
  pendingJson?: string;
}) {
  const access = encryptSecret(tokens.accessToken);
  const refresh = tokens.refreshToken ? encryptSecret(tokens.refreshToken) : null;
  getDb()
    .prepare(
      `UPDATE social_accounts SET
         status = ?, display_name = ?, external_id = ?,
         token_ciphertext = ?, token_iv = ?, token_tag = ?,
         refresh_ciphertext = ?, refresh_iv = ?, refresh_tag = ?,
         token_expires_at = ?, scopes = ?, pending_json = ?, last_error = ?, updated_at = ?
       WHERE client_id = ? AND network = ?`,
    )
    .run(
      extra.status,
      extra.displayName ?? "",
      extra.externalId ?? "",
      access.ciphertext,
      access.iv,
      access.tag,
      refresh?.ciphertext ?? null,
      refresh?.iv ?? null,
      refresh?.tag ?? null,
      tokens.expiresAt ?? null,
      tokens.scopes ?? "",
      extra.pendingJson ?? "",
      extra.lastError ?? "",
      nowIso(),
      clientId,
      network,
    );
}

type StoredToken = {
  status: string;
  externalId: string;
  displayName: string;
  token: string;
  pendingJson: string;
  expiresAt: string | null;
  refreshToken: string | null;
};

function readStoredToken(clientId: string, network: Network): StoredToken | null {
  const row = getDb()
    .prepare(
      `SELECT status, external_id, display_name, token_ciphertext, token_iv, token_tag, pending_json,
              token_expires_at, refresh_ciphertext, refresh_iv, refresh_tag
       FROM social_accounts WHERE client_id = ? AND network = ?`,
    )
    .get(clientId, network) as
    | {
        status: string;
        external_id: string;
        display_name: string;
        token_ciphertext: string | null;
        token_iv: string | null;
        token_tag: string | null;
        pending_json: string;
        token_expires_at: string | null;
        refresh_ciphertext: string | null;
        refresh_iv: string | null;
        refresh_tag: string | null;
      }
    | undefined;
  if (!row?.token_ciphertext || !row.token_iv || !row.token_tag) return null;
  return {
    status: row.status,
    externalId: row.external_id,
    displayName: row.display_name,
    token: decryptSecret(row.token_ciphertext, row.token_iv, row.token_tag),
    pendingJson: row.pending_json,
    expiresAt: row.token_expires_at,
    refreshToken:
      row.refresh_ciphertext && row.refresh_iv && row.refresh_tag
        ? decryptSecret(row.refresh_ciphertext, row.refresh_iv, row.refresh_tag)
        : null,
  };
}

export function readAccessToken(clientId: string, network: Network) {
  const row = readStoredToken(clientId, network);
  if (!row) return null;
  return {
    status: row.status,
    externalId: row.externalId,
    displayName: row.displayName,
    token: row.token,
    pendingJson: row.pendingJson,
  };
}

function writeRefreshedToken(clientId: string, network: Network, tokens: TokenBundle) {
  const access = encryptSecret(tokens.accessToken);
  const refresh = tokens.refreshToken ? encryptSecret(tokens.refreshToken) : null;
  getDb()
    .prepare(
      `UPDATE social_accounts SET
         token_ciphertext = ?, token_iv = ?, token_tag = ?,
         refresh_ciphertext = COALESCE(?, refresh_ciphertext),
         refresh_iv = COALESCE(?, refresh_iv),
         refresh_tag = COALESCE(?, refresh_tag),
         token_expires_at = ?, updated_at = ?
       WHERE client_id = ? AND network = ?`,
    )
    .run(
      access.ciphertext,
      access.iv,
      access.tag,
      refresh?.ciphertext ?? null,
      refresh?.iv ?? null,
      refresh?.tag ?? null,
      tokens.expiresAt ?? null,
      nowIso(),
      clientId,
      network,
    );
}

async function refreshRemoteToken(network: Network, refreshToken: string): Promise<TokenBundle> {
  const app = getConnectorApp(network);
  if (!app) throw new Error("Application développeur absente. Le jeton n'a pas été renouvelé.");
  if (network !== "tiktok") throw new Error("Ce réseau ne renouvelle pas son jeton par ce parcours.");
  const response = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_key: app.appId,
      client_secret: app.secret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });
  const payload = await readJson(response);
  if (!response.ok || typeof payload.access_token !== "string") {
    throw new Error(errorText(payload, "TikTok a refusé le renouvellement du jeton."));
  }
  return {
    accessToken: payload.access_token,
    refreshToken: typeof payload.refresh_token === "string" ? payload.refresh_token : refreshToken,
    expiresAt:
      typeof payload.expires_in === "number"
        ? new Date(Date.now() + payload.expires_in * 1000).toISOString()
        : undefined,
  };
}

export async function ensureFreshAccessToken(clientId: string, network: Network) {
  const row = readStoredToken(clientId, network);
  if (!row) return null;
  const expiry = row.expiresAt ? Date.parse(row.expiresAt) : Number.NaN;
  const due = Number.isFinite(expiry) && expiry - Date.now() < 5 * 60 * 1000;
  if (network === "tiktok" && row.refreshToken && due) {
    const next = await refreshRemoteToken(network, row.refreshToken);
    writeRefreshedToken(clientId, network, next);
    return { ...row, token: next.accessToken, expiresAt: next.expiresAt ?? row.expiresAt };
  }
  return row;
}

export async function extendFacebookUserToken(tokens: TokenBundle) {
  const app = getConnectorApp("facebook");
  if (!app) return tokens;
  const params = new URLSearchParams({
    grant_type: "fb_exchange_token",
    client_id: app.appId,
    client_secret: app.secret,
    fb_exchange_token: tokens.accessToken,
  });
  const response = await fetch(`${GRAPH}/oauth/access_token?${params.toString()}`);
  const payload = await readJson(response);
  if (!response.ok || typeof payload.access_token !== "string") return tokens;
  return {
    accessToken: payload.access_token,
    expiresAt:
      typeof payload.expires_in === "number"
        ? new Date(Date.now() + payload.expires_in * 1000).toISOString()
        : tokens.expiresAt,
  } satisfies TokenBundle;
}

export function httpsReadiness() {
  const base = appBaseUrl();
  const secure = base.startsWith("https://");
  return {
    base,
    secure,
    facebookRedirect: redirectUri("facebook"),
    tiktokRedirect: redirectUri("tiktok"),
  };
}

export function clearConnection(clientId: string, network: Network, reason: string) {
  getDb()
    .prepare(
      `UPDATE social_accounts SET
         status = 'non_connecte', display_name = '', external_id = '',
         token_ciphertext = NULL, token_iv = NULL, token_tag = NULL,
         refresh_ciphertext = NULL, refresh_iv = NULL, refresh_tag = NULL,
         token_expires_at = NULL, scopes = '', pending_json = '', last_error = ?, updated_at = ?
       WHERE client_id = ? AND network = ?`,
    )
    .run(reason, nowIso(), clientId, network);
}

export function connectionBlockReason(network: Network) {
  if (network === "tiktok" && !appBaseUrl().startsWith("https://")) {
    return "TikTok exige une URI de redirection HTTPS. Pubnevo tourne encore en HTTP local. Aucune connexion n'a été tentée.";
  }
  if (!getConnectorApp(network)) {
    return "Aucune application développeur n'est enregistrée pour ce réseau. Aucun mot de passe de réseau n'est demandé.";
  }
  return null;
}

export function authorizationUrl(network: Network, state: string) {
  const app = getConnectorApp(network);
  if (!app) throw new Error("Application développeur absente.");
  const redirect = redirectUri(network === "instagram" ? "facebook" : network);
  if (network === "facebook" || network === "instagram") {
    const scope = [
      "pages_show_list",
      "pages_read_engagement",
      "pages_manage_posts",
      "pages_manage_metadata",
      "publish_video",
      "instagram_basic",
      "instagram_content_publish",
      "business_management",
    ].join(",");
    const params = new URLSearchParams({
      client_id: app.appId,
      redirect_uri: redirectUri("facebook"),
      state,
      response_type: "code",
      scope,
    });
    return `https://www.facebook.com/v27.0/dialog/oauth?${params.toString()}`;
  }
  if (network === "linkedin") {
    const params = new URLSearchParams({
      response_type: "code",
      client_id: app.appId,
      redirect_uri: redirect,
      state,
      scope: "openid profile w_member_social",
    });
    return `https://www.linkedin.com/oauth/v2/authorization?${params.toString()}`;
  }
  const params = new URLSearchParams({
    client_key: app.appId,
    redirect_uri: redirect,
    response_type: "code",
    state,
    scope: "user.info.basic,video.publish",
  });
  return `https://www.tiktok.com/v2/auth/authorize/?${params.toString()}`;
}

export function createOAuthState(clientId: string, network: Network, actorId: string) {
  const state = newId();
  const expires = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  getDb()
    .prepare("INSERT INTO oauth_states (state, client_id, network, actor_id, expires_at) VALUES (?, ?, ?, ?, ?)")
    .run(state, clientId, network, actorId, expires);
  return state;
}

export function consumeOAuthState(state: string) {
  const row = getDb()
    .prepare("SELECT state, client_id, network, actor_id, expires_at FROM oauth_states WHERE state = ?")
    .get(state) as
    | { state: string; client_id: string; network: Network; actor_id: string; expires_at: string }
    | undefined;
  if (!row) return null;
  getDb().prepare("DELETE FROM oauth_states WHERE state = ?").run(state);
  if (new Date(row.expires_at).getTime() < Date.now()) return null;
  return row;
}

async function exchangeCode(network: Network, code: string) {
  const app = getConnectorApp(network);
  if (!app) throw new Error("Application développeur absente.");
  if (network === "facebook" || network === "instagram") {
    const params = new URLSearchParams({
      client_id: app.appId,
      client_secret: app.secret,
      redirect_uri: redirectUri("facebook"),
      code,
    });
    const response = await fetch(`${GRAPH}/oauth/access_token?${params.toString()}`);
    const payload = await readJson(response);
    if (!response.ok || typeof payload.access_token !== "string") {
      throw new Error(errorText(payload, "Échange du code Meta refusé."));
    }
    return {
      accessToken: payload.access_token,
      expiresAt:
        typeof payload.expires_in === "number"
          ? new Date(Date.now() + payload.expires_in * 1000).toISOString()
          : undefined,
    } satisfies TokenBundle;
  }
  if (network === "linkedin") {
    const response = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: redirectUri("linkedin"),
        client_id: app.appId,
        client_secret: app.secret,
      }),
    });
    const payload = await readJson(response);
    if (!response.ok || typeof payload.access_token !== "string") {
      throw new Error(errorText(payload, "Échange du code LinkedIn refusé."));
    }
    return {
      accessToken: payload.access_token,
      expiresAt:
        typeof payload.expires_in === "number"
          ? new Date(Date.now() + payload.expires_in * 1000).toISOString()
          : undefined,
    } satisfies TokenBundle;
  }
  const response = await fetch("https://open.tiktokapis.com/v2/oauth/token/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_key: app.appId,
      client_secret: app.secret,
      code,
      grant_type: "authorization_code",
      redirect_uri: redirectUri("tiktok"),
    }),
  });
  const payload = await readJson(response);
  if (!response.ok || typeof payload.access_token !== "string") {
    throw new Error(errorText(payload, "Échange du code TikTok refusé."));
  }
  return {
    accessToken: payload.access_token,
    refreshToken: typeof payload.refresh_token === "string" ? payload.refresh_token : undefined,
    expiresAt:
      typeof payload.expires_in === "number"
        ? new Date(Date.now() + payload.expires_in * 1000).toISOString()
        : undefined,
    scopes: typeof payload.scope === "string" ? payload.scope : undefined,
  } satisfies TokenBundle;
}

type FacebookPage = { id: string; name: string; access_token: string; instagram_business_account?: { id: string } };

async function loadFacebookPages(userToken: string) {
  const response = await fetch(
    `${GRAPH}/me/accounts?fields=id,name,access_token,instagram_business_account&access_token=${encodeURIComponent(userToken)}`,
  );
  const payload = await readJson(response);
  if (!response.ok) throw new Error(errorText(payload, "Lecture des Pages Facebook refusée."));
  return Array.isArray(payload.data) ? (payload.data as FacebookPage[]) : [];
}

export async function finishFacebookPage(clientId: string, pageId: string) {
  const current = readAccessToken(clientId, "facebook");
  if (!current) throw new Error("Aucun jeton Facebook en attente.");
  const pages = current.pendingJson ? (JSON.parse(current.pendingJson) as FacebookPage[]) : await loadFacebookPages(current.token);
  const page = pages.find((item) => item.id === pageId);
  if (!page?.access_token) throw new Error("Page introuvable dans l'autorisation reçue.");
  const check = await fetch(`${GRAPH}/${page.id}?fields=id,name&access_token=${encodeURIComponent(page.access_token)}`);
  const checked = await readJson(check);
  if (!check.ok || checked.id !== page.id) {
    throw new Error(errorText(checked, "Le jeton de Page n'a pas été confirmé par Meta."));
  }
  storeTokens(
    clientId,
    "facebook",
    { accessToken: page.access_token },
    { status: "connecte", displayName: page.name, externalId: page.id },
  );
  const igId = page.instagram_business_account?.id;
  if (igId) {
    const ig = await fetch(
      `${GRAPH}/${igId}?fields=id,username&access_token=${encodeURIComponent(page.access_token)}`,
    );
    const igPayload = await readJson(ig);
    if (ig.ok && igPayload.id === igId) {
      storeTokens(
        clientId,
        "instagram",
        { accessToken: page.access_token },
        {
          status: "connecte",
          displayName: typeof igPayload.username === "string" ? igPayload.username : igId,
          externalId: igId,
        },
      );
    } else {
      clearConnection(clientId, "instagram", errorText(igPayload, "Compte Instagram professionnel non confirmé."));
    }
  } else {
    clearConnection(
      clientId,
      "instagram",
      "Aucune compte Instagram professionnel n'est lié à cette Page. Instagram reste non connecté.",
    );
  }
}

export async function completeOAuth(network: Network, clientId: string, code: string) {
  const exchanged = await exchangeCode(network, code);
  const tokens =
    network === "facebook" || network === "instagram" ? await extendFacebookUserToken(exchanged) : exchanged;
  if (network === "facebook" || network === "instagram") {
    const pages = await loadFacebookPages(tokens.accessToken);
    if (pages.length === 0) {
      throw new Error("Meta n'a renvoyé aucune Page administrable. Facebook reste non connecté.");
    }
    if (pages.length === 1) {
      storeTokens(
        clientId,
        "facebook",
        { accessToken: tokens.accessToken, expiresAt: tokens.expiresAt },
        {
          status: "choix_page",
          pendingJson: JSON.stringify(pages),
          lastError: "Choisissez la Page à connecter.",
        },
      );
      await finishFacebookPage(clientId, pages[0].id);
      return;
    }
    storeTokens(
      clientId,
      "facebook",
      { accessToken: tokens.accessToken, expiresAt: tokens.expiresAt },
      {
        status: "choix_page",
        pendingJson: JSON.stringify(pages.map((page) => ({ id: page.id, name: page.name, access_token: page.access_token, instagram_business_account: page.instagram_business_account }))),
        lastError: "Plusieurs Pages sont disponibles. Choisissez celle de ce client.",
      },
    );
    return;
  }
  if (network === "linkedin") {
    const response = await fetch("https://api.linkedin.com/v2/userinfo", {
      headers: { Authorization: `Bearer ${tokens.accessToken}` },
    });
    const payload = await readJson(response);
    if (!response.ok || typeof payload.sub !== "string") {
      throw new Error(errorText(payload, "Identité LinkedIn non confirmée."));
    }
    storeTokens(clientId, "linkedin", tokens, {
      status: "connecte",
      displayName: typeof payload.name === "string" ? payload.name : payload.sub,
      externalId: `urn:li:person:${payload.sub}`,
    });
    return;
  }
  const response = await fetch("https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name", {
    headers: { Authorization: `Bearer ${tokens.accessToken}` },
  });
  const payload = await readJson(response);
  const user = (payload.data as { user?: { open_id?: string; display_name?: string } } | undefined)?.user;
  if (!response.ok || !user?.open_id) {
    throw new Error(errorText(payload, "Identité TikTok non confirmée."));
  }
  storeTokens(clientId, "tiktok", tokens, {
    status: "connecte",
    displayName: user.display_name || user.open_id,
    externalId: user.open_id,
  });
}
