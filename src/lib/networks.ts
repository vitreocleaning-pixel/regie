import type { Network } from "./types";

export const NETWORK_LABELS: Record<Network, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  tiktok: "TikTok",
  linkedin: "LinkedIn",
};

export const NETWORK_FACTS: Record<
  Network,
  { cost: string; gate: string; publishReady: boolean }
> = {
  facebook: {
    cost: "API gratuite, quota Meta",
    gate: "Connexion déjà testée une fois par Anthony, preuve ensuite supprimée. Le test Pubnevo photo puis vidéo avec URL Cloudinary reste à lancer. Revue d'application obligatoire pour servir plusieurs clients.",
    publishReady: false,
  },
  instagram: {
    cost: "API gratuite, quota Meta",
    gate: "Compte professionnel lié à la Page, URL HTTPS Cloudinary, instagram_basic et instagram_content_publish. Revue d'application pour plusieurs clients. Les docs Meta indiquent 50 ou 100 publications API par 24 h selon la page.",
    publishReady: false,
  },
  tiktok: {
    cost: "API gratuite, audit obligatoire pour le public",
    gate: "Sans audit, publication limitée au privé et à 5 comptes par 24 h. Les règles officielles excluent un outil interne qui publie seulement pour les comptes gérés par l'équipe.",
    publishReady: false,
  },
  linkedin: {
    cost: "Accès soumis à validation LinkedIn",
    gate: "Community Management API, OAuth, puis revue d'accès. Aucun tarif d'abonnement n'a été retenu ici faute de source de prix.",
    publishReady: false,
  },
};
