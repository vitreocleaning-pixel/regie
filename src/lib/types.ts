export const NETWORKS = [
  "facebook",
  "instagram",
  "tiktok",
  "linkedin",
] as const;

export type Network = (typeof NETWORKS)[number];

export type UserRole = "owner" | "operator" | "client";

export type PublicationStatus =
  | "brouillon"
  | "en_validation"
  | "valide"
  | "refuse"
  | "programme"
  | "envoi"
  | "echec"
  | "publie";

export type SessionUser = {
  id: string;
  email: string;
  role: UserRole;
};
