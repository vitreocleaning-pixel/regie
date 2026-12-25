import type { Network } from "./types";

export const NETWORK_LABELS: Record<Network, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  tiktok: "TikTok",
  youtube: "YouTube",
  linkedin: "LinkedIn",
};

export const NETWORK_FACTS: Record<
  Network,
  { cost: string; gate: string; publishReady: boolean }
> = {
  facebook: {
    cost: "API gratuite, quota Meta",
    gate: "Jeton de Page et permissions pages_manage_posts. Revue d'application obligatoire pour servir plusieurs clients.",
    publishReady: false,
  },
  instagram: {
    cost: "API gratuite, quota Meta",
    gate: "Compte professionnel, média sur URL publique, permission de publication. Revue d'application pour plusieurs clients. Limite officielle : 100 publications API par 24 h.",
    publishReady: false,
  },
  tiktok: {
    cost: "API gratuite, audit obligatoire pour le public",
    gate: "Sans audit, publication limitée au privé et à 5 comptes par 24 h. Les règles officielles excluent un outil interne qui publie seulement pour les comptes gérés par l'équipe.",
    publishReady: false,
  },
  youtube: {
    cost: "Quota gratuit par défaut",
    gate: "Projet Google Cloud et OAuth. Quota par défaut : 100 envois videos.insert par jour.",
    publishReady: false,
  },
  linkedin: {
    cost: "Accès soumis à validation LinkedIn",
    gate: "Community Management API, OAuth, puis revue d'accès. Aucun tarif d'abonnement n'a été retenu ici faute de source de prix.",
    publishReady: false,
  },
};
