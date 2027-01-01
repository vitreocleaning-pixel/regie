import { writeAudit } from "./audit";
import { usesExternalContent } from "./campaign";
import { readAccessToken } from "./connectors";
import { getDb, newId, nowIso } from "./db";
import { errorText, readJson } from "./http";
import { NETWORKS, type Network } from "./types";

const OLLAMA = "http://127.0.0.1:11434/api/generate";
const MODELS = ["qwen2.5:1.5b", "qwen3:0.6b", "qwen2.5:0.5b"];

type ClientRow = {
  id: string;
  name: string;
  activity: string;
  audience: string;
  notes: string;
};

async function askOllama(prompt: string) {
  let lastError = "Ollama n'a répondu sur aucun modèle local.";
  for (const model of MODELS) {
    try {
      const response = await fetch(OLLAMA, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          prompt,
          stream: false,
          options: { temperature: 0.3, num_predict: 420 },
        }),
        signal: AbortSignal.timeout(180000),
      });
      if (!response.ok) {
        lastError = `Ollama a répondu ${response.status} pour ${model}.`;
        continue;
      }
      const payload = (await response.json()) as { response?: string };
      const text = payload.response?.trim();
      if (!text) {
        lastError = `Ollama n'a renvoyé aucun texte pour ${model}.`;
        continue;
      }
      return { text, model };
    } catch (error) {
      lastError = error instanceof Error ? error.message : "Échec Ollama.";
    }
  }
  throw new Error(lastError);
}

function clientOrThrow(clientId: string) {
  const client = getDb().prepare("SELECT id, name, activity, audience, notes FROM clients WHERE id = ?").get(clientId) as
    | ClientRow
    | undefined;
  if (!client) throw new Error("Client introuvable.");
  return client;
}

function recordRun(clientId: string, agent: string, status: string, detail: string) {
  getDb()
    .prepare("INSERT INTO agent_runs (id, client_id, agent, status, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .run(newId(), clientId, agent, status, detail, nowIso());
}

function mentionsActivity(text: string, activity: string) {
  const tokens = activity
    .toLowerCase()
    .split(/[^a-zàâäéèêëïîôùûüç0-9]+/i)
    .filter((token) => token.length >= 4);
  if (tokens.length === 0) return true;
  const haystack = text.toLowerCase();
  return tokens.some((token) => haystack.includes(token));
}

export async function runStrategyAgent(clientId: string, actorId: string) {
  const client = clientOrThrow(clientId);
  if (usesExternalContent(client.name, client.activity)) {
    const detail = "Contenu préparé en externe. Aucune stratégie n'est rédigée.";
    recordRun(clientId, "strategie", "bloque", detail);
    return { ok: false as const, error: detail };
  }
  try {
    const prompt = `Tu es un stratège éditorial. Réponds uniquement en français, sans titre marketing.
Client: ${client.name}
Activité obligatoire à respecter: ${client.activity}
Cible connue: ${client.audience || "non renseignée"}
Notes: ${client.notes || "aucune"}
Donne exactement:
Cible: ...
Thèmes: 3 thèmes liés à l'activité
Idées: 3 idées de contenus concrètes
Interdit: inventer une autre activité.`;
    let result = await askOllama(prompt);
    if (!mentionsActivity(result.text, client.activity)) {
      result = await askOllama(`${prompt}\nLa réponse précédente hors sujet est refusée. Recommence en citant l'activité ${client.activity}.`);
    }
    const quality = mentionsActivity(result.text, client.activity) ? "ok" : "faible";
    getDb()
      .prepare("INSERT INTO strategies (id, client_id, body, source, created_at) VALUES (?, ?, ?, ?, ?)")
      .run(newId(), clientId, result.text, `ollama:${result.model}:${quality}`, nowIso());
    recordRun(clientId, "strategie", quality === "ok" ? "reussi" : "faible", `Stratégie enregistrée depuis ${result.model}.`);
    writeAudit({ actorId, clientId, action: "agent.strategie", detail: "Stratégie générée et enregistrée." });
    return { ok: true as const, body: result.text };
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Échec inconnu.";
    recordRun(clientId, "strategie", "echec", detail);
    writeAudit({ actorId, clientId, action: "agent.strategie.echec", detail });
    return { ok: false as const, error: detail };
  }
}

export async function runCreationAgent(clientId: string, actorId: string) {
  const client = clientOrThrow(clientId);
  if (usesExternalContent(client.name, client.activity)) {
    const detail = "Contenu préparé en externe. Aucun brouillon n'est rédigé.";
    recordRun(clientId, "creation", "bloque", detail);
    return { ok: false as const, error: detail };
  }
  const strategy = getDb()
    .prepare("SELECT body FROM strategies WHERE client_id = ? ORDER BY created_at DESC LIMIT 1")
    .get(clientId) as { body: string } | undefined;
  try {
    const created: string[] = [];
    for (const network of NETWORKS) {
      const result = await askOllama(
        `Rédige en français une publication pour ${network}.
Client: ${client.name}
Activité: ${client.activity}
Stratégie: ${strategy?.body || "pas encore de stratégie"}
Format obligatoire:
Ligne 1: titre
Puis le texte adapté au réseau
Dernière ligne: hashtags commençant par #
N'invente pas de statistiques.`,
      );
      const lines = result.text.split("\n").map((line) => line.trim()).filter(Boolean);
      const title = lines[0]?.slice(0, 120) || `Brouillon ${network}`;
      const hashtags = lines.find((line) => line.includes("#")) || "";
      getDb()
        .prepare(
          "INSERT INTO contents (id, client_id, network, title, body, hashtags, status, media_url, created_at) VALUES (?, ?, ?, ?, ?, ?, 'brouillon', '', ?)",
        )
        .run(newId(), clientId, network, title, result.text, hashtags, nowIso());
      created.push(network);
    }
    recordRun(clientId, "creation", "reussi", `Brouillons créés pour ${created.join(", ")}.`);
    writeAudit({ actorId, clientId, action: "agent.creation", detail: "Brouillons enregistrés. Aucune publication." });
    return { ok: true as const, count: created.length };
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Échec inconnu.";
    recordRun(clientId, "creation", "echec", detail);
    writeAudit({ actorId, clientId, action: "agent.creation.echec", detail });
    return { ok: false as const, error: detail };
  }
}

export function runCalendarAgent(clientId: string, actorId: string) {
  clientOrThrow(clientId);
  const drafts = getDb()
    .prepare(
      `SELECT contents.id, contents.network
       FROM contents
       WHERE contents.client_id = ? AND contents.status = 'brouillon'
       AND contents.id NOT IN (SELECT content_id FROM publications)`,
    )
    .all(clientId) as { id: string; network: Network }[];
  const undated = getDb()
    .prepare(
      `SELECT id FROM publications
       WHERE client_id = ? AND status = 'brouillon' AND scheduled_at IS NULL`,
    )
    .all(clientId) as { id: string }[];

  if (drafts.length === 0 && undated.length === 0) {
    const detail = "Aucun contenu à placer. Enregistrez un brouillon, puis relancez le calendrier.";
    recordRun(clientId, "calendrier", "echec", detail);
    return { ok: false as const, error: detail };
  }

  const existing = getDb()
    .prepare("SELECT scheduled_at FROM publications WHERE client_id = ? AND scheduled_at IS NOT NULL")
    .all(clientId) as { scheduled_at: string }[];
  const taken = new Set(existing.map((row) => row.scheduled_at.slice(0, 13)));

  let cursor = new Date();
  cursor.setUTCDate(cursor.getUTCDate() + 1);
  cursor.setUTCHours(9, 0, 0, 0);
  let placed = 0;

  for (const draft of drafts) {
    while (taken.has(cursor.toISOString().slice(0, 13))) {
      cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000);
    }
    const stamp = nowIso();
    getDb()
      .prepare(
        `INSERT INTO publications
         (id, client_id, content_id, network, scheduled_at, status, last_error, external_post_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'brouillon', '', '', ?, ?)`,
      )
      .run(newId(), clientId, draft.id, draft.network, cursor.toISOString(), stamp, stamp);
    taken.add(cursor.toISOString().slice(0, 13));
    cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000);
    placed += 1;
  }

  for (const publication of undated) {
    while (taken.has(cursor.toISOString().slice(0, 13))) {
      cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000);
    }
    getDb()
      .prepare("UPDATE publications SET scheduled_at = ?, updated_at = ? WHERE id = ?")
      .run(cursor.toISOString(), nowIso(), publication.id);
    taken.add(cursor.toISOString().slice(0, 13));
    cursor = new Date(cursor.getTime() + 24 * 60 * 60 * 1000);
    placed += 1;
  }

  recordRun(clientId, "calendrier", "reussi", `${placed} créneau(x) proposé(s), sans envoi.`);
  writeAudit({ actorId, clientId, action: "agent.calendrier", detail: `${placed} créneau(x) proposé(s).` });
  return { ok: true as const, count: placed };
}

async function collectNetworkStats(clientId: string, network: Network) {
  const account = readAccessToken(clientId, network);
  if (!account || account.status !== "connecte") {
    return `${network}: non connecté.`;
  }
  try {
    if (network === "facebook") {
      const response = await fetch(
        `https://graph.facebook.com/v27.0/${account.externalId}?fields=name,fan_count,followers_count&access_token=${encodeURIComponent(account.token)}`,
      );
      const payload = await readJson(response);
      if (!response.ok) return `facebook: lecture refusée. ${errorText(payload, "erreur API")}`;
      return `facebook: Page ${String(payload.name ?? account.displayName)}, fans ${String(payload.fan_count ?? "non fourni")}, abonnés ${String(payload.followers_count ?? "non fourni")}.`;
    }
    if (network === "instagram") {
      const response = await fetch(
        `https://graph.facebook.com/v27.0/${account.externalId}?fields=username,followers_count,media_count&access_token=${encodeURIComponent(account.token)}`,
      );
      const payload = await readJson(response);
      if (!response.ok) return `instagram: lecture refusée. ${errorText(payload, "erreur API")}`;
      return `instagram: ${String(payload.username ?? account.displayName)}, abonnés ${String(payload.followers_count ?? "non fourni")}, médias ${String(payload.media_count ?? "non fourni")}.`;
    }
    if (network === "tiktok") {
      const response = await fetch("https://open.tiktokapis.com/v2/user/info/?fields=display_name,follower_count,video_count", {
        headers: { Authorization: `Bearer ${account.token}` },
      });
      const payload = await readJson(response);
      const user = (payload.data as { user?: Record<string, unknown> } | undefined)?.user;
      if (!response.ok || !user) return `tiktok: lecture refusée. ${errorText(payload, "erreur API")}`;
      return `tiktok: ${String(user.display_name ?? account.displayName)}, abonnés ${String(user.follower_count ?? "non fourni")}, vidéos ${String(user.video_count ?? "non fourni")}.`;
    }
    return "linkedin: aucune statistique d'organisation n'a été lue. L'accès Community Management n'est pas confirmé.";
  } catch (error) {
    return `${network}: lecture impossible. ${error instanceof Error ? error.message : "erreur réseau"}`;
  }
}

export async function runStatsAgent(clientId: string, actorId: string) {
  clientOrThrow(clientId);
  const accounts = getDb()
    .prepare("SELECT network, status FROM social_accounts WHERE client_id = ?")
    .all(clientId) as { network: Network; status: string }[];
  const connected = accounts.filter((account) => account.status === "connecte");
  let body: string;
  let source = "controle-local";
  if (connected.length === 0) {
    body = "Aucune statistique récupérée. Aucun réseau n'est connecté. Aucun chiffre n'a été inventé.";
  } else {
    const lines = [];
    for (const account of connected) {
      lines.push(await collectNetworkStats(clientId, account.network));
    }
    body = lines.join("\n");
    source = "api-officielle";
  }
  getDb()
    .prepare("INSERT INTO stats_reports (id, client_id, body, source, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(newId(), clientId, body, source, nowIso());
  recordRun(clientId, "statistiques", connected.length === 0 ? "bloque" : "reussi", body);
  writeAudit({ actorId, clientId, action: "agent.statistiques", detail: body.slice(0, 400) });
  return { ok: true as const, body };
}

export async function runPreparationPipeline(clientId: string, actorId: string) {
  const strategy = await runStrategyAgent(clientId, actorId);
  if (!strategy.ok) return strategy;
  const creation = await runCreationAgent(clientId, actorId);
  if (!creation.ok) return creation;
  const calendar = runCalendarAgent(clientId, actorId);
  return calendar;
}
