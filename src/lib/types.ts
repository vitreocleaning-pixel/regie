export const NETWORKS = [
  "facebook",
  "instagram",
  "tiktok",
  "youtube",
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
  | "echec"
  | "publie";

export type SessionUser = {
  id: string;
  email: string;
  role: UserRole;
};
