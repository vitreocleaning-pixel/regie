export const STATUS_LABELS: Record<string, string> = {
  non_connecte: "Non connecté",
  connecte: "Connecté",
  choix_page: "Choix de Page en attente",
  brouillon: "Brouillon",
  en_validation: "En validation",
  valide: "Validé",
  refuse: "Refusé",
  programme: "Programmé",
  envoi: "Envoi en cours",
  echec: "Échec",
  publie: "Publié",
  actif: "Actif",
  reussi: "Réussi",
  faible: "Faible",
  bloque: "Bloqué",
};

export const ROLE_LABELS: Record<string, string> = {
  owner: "Propriétaire",
  operator: "Opérateur",
  client: "Client",
};

export const AGENT_LABELS: Record<string, string> = {
  strategie: "Stratégie",
  creation: "Création",
  calendrier: "Calendrier",
  statistiques: "Statistiques",
  preparation: "Préparation",
};

export function labelStatus(value: string) {
  return STATUS_LABELS[value] ?? value;
}

export function labelRole(value: string) {
  return ROLE_LABELS[value] ?? value;
}

export function labelAgent(value: string) {
  return AGENT_LABELS[value] ?? value;
}
