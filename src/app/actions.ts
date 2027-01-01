"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { runCalendarAgent, runCreationAgent, runPreparationPipeline, runStatsAgent, runStrategyAgent } from "@/lib/agents";
import {
  authenticate,
  canAccessClient,
  createOwner,
  createSession,
  createUser,
  destroySession,
  isTeam,
  requireUser,
} from "@/lib/auth";
import { writeAudit } from "@/lib/audit";
import { prepareNinetyDayCampaign, usesExternalContent } from "@/lib/campaign";
import {
  clearConnection,
  connectionBlockReason,
  finishFacebookPage,
  saveConnectorApp,
} from "@/lib/connectors";
import { getDb, newId, nowIso } from "@/lib/db";
import { cloudinaryConfigured, ensurePublicationMediaHosted, setDeleteCloudinaryAfterPublish } from "@/lib/cloudinary";
import { saveMedia } from "@/lib/media";
import { processDuePublications } from "@/lib/publish";
import { scheduleNextWeek, submitNextWeek, validateNextWeek } from "@/lib/week";
import { NETWORKS, type Network, type UserRole } from "@/lib/types";

function text(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

function refreshClient(clientId: string) {
  revalidatePath("/");
  revalidatePath("/clients");
  revalidatePath(`/clients/${clientId}`);
  revalidatePath("/validations");
  revalidatePath("/calendrier");
  revalidatePath("/agents");
  revalidatePath("/journal");
  revalidatePath("/connecteurs");
  revalidatePath("/mise-en-service");
}

function clientNoticePath(clientId: string, notice: string) {
  return `/clients/${clientId}?avis=${encodeURIComponent(notice)}`;
}

function safeReturnPath(value: string) {
  if (value === "/") return "/";
  if (/^\/clients\/[0-9a-f-]{36}$/i.test(value)) return value;
  return null;
}

export async function setupAction(form: FormData) {
  const email = text(form, "email");
  const password = text(form, "password");
  const userId = createOwner(email, password);
  await createSession(userId);
  writeAudit({ actorId: userId, action: "compte.proprietaire", detail: "Compte propriétaire créé." });
  redirect("/");
}

export async function loginAction(form: FormData) {
  const user = authenticate(text(form, "email"), text(form, "password"));
  if (!user) redirect("/login?erreur=1");
  await createSession(user.id);
  writeAudit({ actorId: user.id, action: "session.ouverte", detail: "Connexion réussie." });
  redirect("/");
}

export async function logoutAction() {
  const user = await requireUser();
  await destroySession();
  writeAudit({ actorId: user.id, action: "session.fermee", detail: "Déconnexion." });
  redirect("/login");
}

export async function createClientAction(form: FormData) {
  const user = await requireUser();
  if (!isTeam(user)) throw new Error("Action réservée à l'équipe.");
  const name = text(form, "name");
  const activity = text(form, "activity");
  if (!name || !activity) throw new Error("Le nom et l'activité sont obligatoires.");
  const id = newId();
  const stamp = nowIso();
  const db = getDb();
  db.prepare(
    "INSERT INTO clients (id, name, activity, audience, notes, status, automation_suspended, created_at) VALUES (?, ?, ?, ?, ?, 'actif', 0, ?)",
  ).run(id, name, activity, text(form, "audience"), text(form, "notes"), stamp);
  db.prepare("INSERT INTO memberships (user_id, client_id, role) VALUES (?, ?, ?)").run(user.id, id, "owner");
  for (const network of NETWORKS) {
    db.prepare(
      `INSERT INTO social_accounts
       (id, client_id, network, status, display_name, external_id, last_error, updated_at)
       VALUES (?, ?, ?, 'non_connecte', '', '', '', ?)`,
    ).run(newId(), id, network, stamp);
  }
  writeAudit({ actorId: user.id, clientId: id, action: "client.cree", detail: `Espace créé pour ${name}.` });
  refreshClient(id);
  redirect(`/clients/${id}`);
}

export async function updateClientAction(form: FormData) {
  const user = await requireUser();
  const clientId = text(form, "clientId");
  if (!canAccessClient(user, clientId) || !isTeam(user)) throw new Error("Accès refusé.");
  const name = text(form, "name");
  const activity = text(form, "activity");
  if (!name || !activity) throw new Error("Le nom et l'activité sont obligatoires.");
  getDb()
    .prepare("UPDATE clients SET name = ?, activity = ?, audience = ?, notes = ? WHERE id = ?")
    .run(name, activity, text(form, "audience"), text(form, "notes"), clientId);
  writeAudit({ actorId: user.id, clientId, action: "client.modifie", detail: `Fiche mise à jour pour ${name}.` });
  refreshClient(clientId);
}

export async function toggleClientAutomationAction(form: FormData) {
  const user = await requireUser();
  const clientId = text(form, "clientId");
  if (!canAccessClient(user, clientId) || !isTeam(user)) throw new Error("Accès refusé.");
  const client = getDb().prepare("SELECT automation_suspended FROM clients WHERE id = ?").get(clientId) as
    | { automation_suspended: number }
    | undefined;
  if (!client) throw new Error("Client introuvable.");
  const next = client.automation_suspended === 1 ? 0 : 1;
  getDb().prepare("UPDATE clients SET automation_suspended = ? WHERE id = ?").run(next, clientId);
  writeAudit({
    actorId: user.id,
    clientId,
    action: next === 1 ? "automatisation.suspendue" : "automatisation.reprise",
    detail: next === 1 ? "Automatisations du client suspendues." : "Automatisations du client reprises.",
  });
  refreshClient(clientId);
}

export async function toggleGlobalPauseAction() {
  const user = await requireUser();
  if (user.role !== "owner") throw new Error("Action réservée au propriétaire.");
  const current = getDb().prepare("SELECT value FROM settings WHERE key = ?").get("automations_paused") as { value: string };
  const next = current.value === "1" ? "0" : "1";
  getDb().prepare("UPDATE settings SET value = ? WHERE key = ?").run(next, "automations_paused");
  writeAudit({
    actorId: user.id,
    action: next === "1" ? "automatisation.globale.suspendue" : "automatisation.globale.reprise",
    detail: next === "1" ? "Toutes les automatisations sont suspendues." : "Les automatisations globales sont reprises.",
  });
  revalidatePath("/");
}

export async function requestConnectionAction(form: FormData) {
  const user = await requireUser();
  const clientId = text(form, "clientId");
  const network = text(form, "network") as Network;
  if (!canAccessClient(user, clientId) || !isTeam(user)) throw new Error("Accès refusé.");
  if (!NETWORKS.includes(network)) throw new Error("Réseau inconnu.");
  const blocked = connectionBlockReason(network);
  if (blocked) {
    getDb()
      .prepare("UPDATE social_accounts SET status = 'non_connecte', last_error = ?, updated_at = ? WHERE client_id = ? AND network = ?")
      .run(blocked, nowIso(), clientId, network);
    writeAudit({ actorId: user.id, clientId, action: "reseau.connexion.refusee", detail: `${network}: ${blocked}` });
    refreshClient(clientId);
    redirect(`/clients/${clientId}?avis=${encodeURIComponent(blocked)}`);
  }
  redirect(`/api/oauth/${network === "instagram" ? "facebook" : network}/start?clientId=${encodeURIComponent(clientId)}`);
}

export async function chooseFacebookPageAction(form: FormData) {
  const user = await requireUser();
  const clientId = text(form, "clientId");
  const pageId = text(form, "pageId");
  if (!canAccessClient(user, clientId) || !isTeam(user)) throw new Error("Accès refusé.");
  try {
    await finishFacebookPage(clientId, pageId);
    writeAudit({ actorId: user.id, clientId, action: "reseau.connecte", detail: `Page Facebook ${pageId} confirmée par Meta.` });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Choix de Page refusé.";
    clearConnection(clientId, "facebook", detail);
    writeAudit({ actorId: user.id, clientId, action: "reseau.connexion.refusee", detail });
  }
  refreshClient(clientId);
}

export async function disconnectNetworkAction(form: FormData) {
  const user = await requireUser();
  const clientId = text(form, "clientId");
  const network = text(form, "network") as Network;
  if (!canAccessClient(user, clientId) || !isTeam(user)) throw new Error("Accès refusé.");
  clearConnection(clientId, network, "Connexion retirée localement. Aucun jeton n'est conservé.");
  writeAudit({ actorId: user.id, clientId, action: "reseau.deconnecte", detail: `${network} déconnecté.` });
  refreshClient(clientId);
}

export async function createContentAction(form: FormData) {
  const user = await requireUser();
  const clientId = text(form, "clientId");
  const network = text(form, "network") as Network;
  if (!canAccessClient(user, clientId)) throw new Error("Accès refusé.");
  if (!NETWORKS.includes(network)) throw new Error("Réseau inconnu.");
  const title = text(form, "title");
  const body = text(form, "body");
  if (!title || !body) throw new Error("Titre et texte obligatoires.");
  const mediaId = text(form, "mediaId") || null;
  if (mediaId) {
    const media = getDb().prepare("SELECT id, client_id FROM media_files WHERE id = ?").get(mediaId) as
      | { id: string; client_id: string }
      | undefined;
    if (!media || media.client_id !== clientId) throw new Error("Le fichier choisi n'appartient pas à ce client.");
  }
  const instagramFormat = text(form, "instagramFormat");
  const format = network === "instagram" && ["photo", "reel", "story"].includes(instagramFormat) ? instagramFormat : "";
  const contentId = newId();
  const stamp = nowIso();
  const scheduledRaw = text(form, "scheduledAt");
  if (scheduledRaw && Number.isNaN(Date.parse(scheduledRaw))) throw new Error("Créneau invalide.");
  const scheduledAt = scheduledRaw ? new Date(scheduledRaw).toISOString() : null;
  const db = getDb();
  db.prepare(
    "INSERT INTO contents (id, client_id, network, title, body, hashtags, status, media_id, media_url, instagram_format, created_at) VALUES (?, ?, ?, ?, ?, ?, 'brouillon', ?, ?, ?, ?)",
  ).run(contentId, clientId, network, title, body, text(form, "hashtags"), mediaId, text(form, "mediaUrl"), format, stamp);
  db.prepare(
    `INSERT INTO publications
     (id, client_id, content_id, network, scheduled_at, status, last_error, external_post_id, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'brouillon', '', '', ?, ?)`,
  ).run(newId(), clientId, contentId, network, scheduledAt, stamp, stamp);
  writeAudit({ actorId: user.id, clientId, action: "contenu.cree", detail: title });
  refreshClient(clientId);
  redirect(clientNoticePath(clientId, "Brouillon enregistré. Soumettez-le dans Publications et calendrier."));
}

export async function uploadMediaAction(form: FormData) {
  const user = await requireUser();
  const clientId = text(form, "clientId");
  if (!canAccessClient(user, clientId) || !isTeam(user)) throw new Error("Accès refusé.");
  const file = form.get("file");
  if (!(file instanceof File)) throw new Error("Aucun fichier reçu.");
  await saveMedia(clientId, file);
  writeAudit({ actorId: user.id, clientId, action: "media.ajoute", detail: file.name });
  refreshClient(clientId);
}

export async function submitPublicationAction(form: FormData) {
  const user = await requireUser();
  const publicationId = text(form, "publicationId");
  const publication = getDb()
    .prepare("SELECT id, client_id, status FROM publications WHERE id = ?")
    .get(publicationId) as { id: string; client_id: string; status: string } | undefined;
  if (!publication || !canAccessClient(user, publication.client_id)) throw new Error("Accès refusé.");
  if (publication.status !== "brouillon" && publication.status !== "refuse" && publication.status !== "echec") {
    throw new Error("Seuls un brouillon, un refus ou un échec peuvent être soumis.");
  }
  getDb().prepare("UPDATE publications SET status = 'en_validation', last_error = '', updated_at = ? WHERE id = ?").run(nowIso(), publicationId);
  writeAudit({
    actorId: user.id,
    clientId: publication.client_id,
    action: "publication.soumise",
    detail: `Publication ${publicationId} envoyée en validation.`,
  });
  refreshClient(publication.client_id);
  redirect(clientNoticePath(publication.client_id, "Publication envoyée en validation. Validez-la ici, sans changer de menu."));
}

export async function decidePublicationAction(form: FormData) {
  const user = await requireUser();
  if (!isTeam(user)) throw new Error("La validation est réservée à l'équipe.");
  const publicationId = text(form, "publicationId");
  const decision = text(form, "decision");
  const publication = getDb()
    .prepare(
      `SELECT publications.id, publications.client_id, publications.status, contents.media_id
       FROM publications JOIN contents ON contents.id = publications.content_id
       WHERE publications.id = ?`,
    )
    .get(publicationId) as { id: string; client_id: string; status: string; media_id: string | null } | undefined;
  if (!publication || !canAccessClient(user, publication.client_id)) throw new Error("Accès refusé.");
  if (publication.status !== "en_validation") {
    redirect(
      clientNoticePath(
        publication.client_id,
        "Cette publication n'attend plus de validation. Si elle est déjà validée, cliquez Programmer sur cette fiche.",
      ),
    );
  }
  if (decision !== "valide" && decision !== "refuse") throw new Error("Décision invalide.");
  if (decision === "valide" && publication.media_id) {
    if (!cloudinaryConfigured()) {
      redirect(clientNoticePath(publication.client_id, "Cloudinary n'est pas configuré. La publication reste en validation."));
    }
    try {
      await ensurePublicationMediaHosted(publicationId);
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Envoi Cloudinary refusé.";
      getDb().prepare("UPDATE publications SET last_error = ?, updated_at = ? WHERE id = ?").run(detail, nowIso(), publicationId);
      redirect(clientNoticePath(publication.client_id, detail));
    }
  }
  getDb().prepare("UPDATE publications SET status = ?, last_error = '', updated_at = ? WHERE id = ?").run(decision, nowIso(), publicationId);
  getDb()
    .prepare(
      "INSERT INTO approvals (id, publication_id, client_id, decision, comment, actor_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    )
    .run(newId(), publicationId, publication.client_id, decision, text(form, "comment"), user.id, nowIso());
  writeAudit({
    actorId: user.id,
    clientId: publication.client_id,
    action: decision === "valide" ? "publication.validee" : "publication.refusee",
    detail: `Publication ${publicationId}.`,
  });
  refreshClient(publication.client_id);
  redirect(
    clientNoticePath(
      publication.client_id,
      decision === "valide"
        ? "Publication validée. Le média est sur Cloudinary si un fichier était joint. Programmez-la ici. Rien n'est encore parti sur le réseau."
        : "Publication refusée. Vous pouvez la corriger puis la soumettre à nouveau.",
    ),
  );
}

export async function schedulePublicationAction(form: FormData) {
  const user = await requireUser();
  const publicationId = text(form, "publicationId");
  const publication = getDb()
    .prepare("SELECT id, client_id, status, scheduled_at FROM publications WHERE id = ?")
    .get(publicationId) as
    | { id: string; client_id: string; status: string; scheduled_at: string | null }
    | undefined;
  if (!publication || !canAccessClient(user, publication.client_id) || !isTeam(user)) throw new Error("Accès refusé.");
  const required = getDb().prepare("SELECT value FROM settings WHERE key = ?").get("human_approval_required") as {
    value: string;
  };
  if (publication.status === "programme" || publication.status === "envoi" || publication.status === "publie") {
    redirect(
      clientNoticePath(
        publication.client_id,
        publication.status === "publie"
          ? "Cette publication est déjà publiée. Aucun second envoi n'a été tenté."
          : "Cette publication est déjà programmée. Aucun second envoi n'a été tenté.",
      ),
    );
  }
  if (required.value === "1" && publication.status !== "valide") {
    throw new Error("Validation humaine obligatoire avant programmation.");
  }
  const scheduledAt = publication.scheduled_at || nowIso();
  const scheduled = getDb()
    .prepare("UPDATE publications SET status = 'programme', scheduled_at = ?, updated_at = ? WHERE id = ? AND status = 'valide'")
    .run(scheduledAt, nowIso(), publicationId) as { changes: number };
  if (scheduled.changes !== 1) {
    redirect(clientNoticePath(publication.client_id, "Cette publication n'était plus à programmer. Aucun second envoi n'a été tenté."));
  }
  writeAudit({
    actorId: user.id,
    clientId: publication.client_id,
    action: "publication.programmee",
    detail: `Publication ${publicationId} programmée. Aucun envoi immédiat.`,
  });
  refreshClient(publication.client_id);
  redirect(
    clientNoticePath(
      publication.client_id,
      "Publication programmée. Si le créneau est atteint, cliquez Publier maintenant sur cette même fiche.",
    ),
  );
}

export async function prepareCampaignAction(form: FormData) {
  const user = await requireUser();
  const clientId = text(form, "clientId");
  if (!canAccessClient(user, clientId) || !isTeam(user)) throw new Error("Accès refusé.");
  const result = prepareNinetyDayCampaign(clientId, user.id);
  if (!result.ok) throw new Error(result.error);
  refreshClient(clientId);
}

export async function submitWeekAction() {
  const user = await requireUser();
  if (!isTeam(user)) throw new Error("Action réservée à l'équipe.");
  const count = submitNextWeek(user) ?? 0;
  revalidatePath("/validations");
  revalidatePath("/calendrier");
  revalidatePath("/clients");
  redirect(
    `/validations?avis=${encodeURIComponent(
      count === 0
        ? "Aucun brouillon daté à soumettre dans les 7 prochains jours."
        : `${count} publication(s) envoyée(s) en validation. Aucun envoi.`,
    )}`,
  );
}

export async function validateWeekAction() {
  const user = await requireUser();
  if (!isTeam(user)) throw new Error("La validation est réservée à l'équipe.");
  const count = await validateNextWeek(user);
  revalidatePath("/validations");
  revalidatePath("/calendrier");
  revalidatePath("/clients");
  redirect(
    `/validations?avis=${encodeURIComponent(
      count === 0 ? "Aucune publication en attente à valider dans les 7 prochains jours." : `${count} publication(s) validée(s). Aucun envoi.`,
    )}`,
  );
}

export async function scheduleWeekAction() {
  const user = await requireUser();
  if (!isTeam(user)) throw new Error("Action réservée à l'équipe.");
  const count = scheduleNextWeek(user) ?? 0;
  revalidatePath("/validations");
  revalidatePath("/calendrier");
  revalidatePath("/clients");
  redirect(
    `/validations?avis=${encodeURIComponent(
      count === 0
        ? "Aucune publication validée à programmer dans les 7 prochains jours."
        : `${count} publication(s) programmée(s). L'envoi attend l'heure du créneau et une connexion réelle.`,
    )}`,
  );
}

export async function runAgentAction(form: FormData) {
  const user = await requireUser();
  const clientId = text(form, "clientId");
  const agent = text(form, "agent");
  if (!canAccessClient(user, clientId) || !isTeam(user)) throw new Error("Accès refusé.");
  const client = getDb().prepare("SELECT name, activity FROM clients WHERE id = ?").get(clientId) as
    | { name: string; activity: string }
    | undefined;
  if (
    client &&
    usesExternalContent(client.name, client.activity) &&
    (agent === "strategie" || agent === "creation" || agent === "preparation")
  ) {
    throw new Error("Le contenu de ce client est préparé en externe. Pubnevo n'en rédige aucun.");
  }
  let notice = "Action terminée.";
  if (agent === "strategie") {
    const result = await runStrategyAgent(clientId, user.id);
    notice = result.ok ? "Stratégie enregistrée." : result.error;
  } else if (agent === "creation") {
    const result = await runCreationAgent(clientId, user.id);
    notice = result.ok ? `${result.count} brouillon(s) créé(s). Aucun envoi.` : result.error;
  } else if (agent === "calendrier") {
    const result = runCalendarAgent(clientId, user.id);
    notice = result.ok ? `${result.count} créneau(x) proposé(s). Rien n'a été envoyé.` : result.error;
  } else if (agent === "statistiques") {
    const result = await runStatsAgent(clientId, user.id);
    notice = result.body;
  } else if (agent === "preparation") {
    const result = await runPreparationPipeline(clientId, user.id);
    notice = result.ok ? "Préparation terminée. Rien n'a été envoyé." : result.error;
  } else {
    throw new Error("Agent inconnu.");
  }
  refreshClient(clientId);
  redirect(`/clients/${clientId}?avis=${encodeURIComponent(notice)}`);
}

export async function processQueueAction(formData: FormData) {
  const user = await requireUser();
  if (!isTeam(user)) throw new Error("Action réservée à l'équipe.");
  const result = await processDuePublications(user.id);
  revalidatePath("/");
  revalidatePath("/calendrier");
  revalidatePath("/journal");
  revalidatePath("/clients");
  const notice =
    "reason" in result && result.reason
      ? result.reason
      : `File traitée. ${result.published} publiée(s), ${result.blocked} bloquée(s), ${result.failed} échec(s). Aucun chiffre n'a été inventé.`;
  const returnTo = safeReturnPath(text(formData, "returnTo"));
  if (returnTo && returnTo !== "/") {
    revalidatePath(returnTo);
    redirect(`${returnTo}?avis=${encodeURIComponent(notice)}`);
  }
  redirect(`/?avis=${encodeURIComponent(notice)}`);
}

export async function saveCloudinaryOptionAction(form: FormData) {
  const user = await requireUser();
  if (user.role !== "owner") throw new Error("Action réservée au propriétaire.");
  const enabled = text(form, "deleteAfterPublish") === "1";
  setDeleteCloudinaryAfterPublish(enabled);
  writeAudit({
    actorId: user.id,
    action: "cloudinary.option",
    detail: enabled
      ? "Suppression Cloudinary après publication confirmée : activée."
      : "Suppression Cloudinary après publication confirmée : désactivée.",
  });
  revalidatePath("/connecteurs");
  revalidatePath("/");
}

export async function saveConnectorAction(form: FormData) {
  const user = await requireUser();
  if (user.role !== "owner") throw new Error("Action réservée au propriétaire.");
  const network = text(form, "network") as Network;
  const appId = text(form, "appId");
  const secret = text(form, "secret");
  if (!NETWORKS.includes(network) || network === "instagram") throw new Error("Réseau invalide.");
  if (!appId || !secret) throw new Error("Identifiant et secret obligatoires.");
  saveConnectorApp(network, appId, secret);
  writeAudit({ actorId: user.id, action: "connecteur.enregistre", detail: `Application ${network} enregistrée. Le secret n'est pas journalisé.` });
  revalidatePath("/connecteurs");
  revalidatePath("/mise-en-service");
}

export async function createTeamUserAction(form: FormData) {
  const user = await requireUser();
  if (user.role !== "owner") throw new Error("Action réservée au propriétaire.");
  const role = text(form, "role") as UserRole;
  if (role !== "operator" && role !== "client") throw new Error("Rôle invalide.");
  const userId = createUser(text(form, "email"), text(form, "password"), role);
  const clientId = text(form, "clientId");
  if (role === "client") {
    if (!clientId) throw new Error("Un compte client doit être rattaché à un espace.");
    getDb().prepare("INSERT INTO memberships (user_id, client_id, role) VALUES (?, ?, ?)").run(userId, clientId, "client");
  }
  writeAudit({ actorId: user.id, clientId: clientId || null, action: "compte.cree", detail: `Compte ${role} créé.` });
  revalidatePath("/equipe");
}
