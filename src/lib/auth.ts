import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { hashPassword, verifyPassword } from "./crypto";
import { getDb, newId, nowIso } from "./db";
import type { SessionUser, UserRole } from "./types";

const COOKIE = "pubnevo_session";
const LEGACY_COOKIE = "regie_session";
const SESSION_DAYS = 7;

export function userCount() {
  const row = getDb().prepare("SELECT COUNT(*) AS count FROM users").get() as { count: number };
  return row.count;
}

export function createOwner(email: string, password: string) {
  if (userCount() > 0) {
    throw new Error("Un compte existe déjà.");
  }
  return createUser(email, password, "owner");
}

export function createUser(email: string, password: string, role: UserRole) {
  if (!email.includes("@") || password.length < 10) {
    throw new Error("E-mail invalide ou mot de passe trop court.");
  }
  const id = newId();
  getDb()
    .prepare("INSERT INTO users (id, email, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(id, email.trim().toLowerCase(), hashPassword(password), role, nowIso());
  return id;
}

export function authenticate(email: string, password: string) {
  const user = getDb()
    .prepare("SELECT id, email, password_hash, role FROM users WHERE email = ?")
    .get(email.trim().toLowerCase()) as
    | { id: string; email: string; password_hash: string; role: UserRole }
    | undefined;
  if (!user || !verifyPassword(password, user.password_hash)) {
    return null;
  }
  return { id: user.id, email: user.email, role: user.role } satisfies SessionUser;
}

export async function createSession(userId: string) {
  const id = newId();
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  getDb()
    .prepare("INSERT INTO sessions (id, user_id, expires_at) VALUES (?, ?, ?)")
    .run(id, userId, expires.toISOString());
  const store = await cookies();
  store.set(COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: false,
    path: "/",
    expires,
  });
}

export async function destroySession() {
  const store = await cookies();
  const token = store.get(COOKIE)?.value || store.get(LEGACY_COOKIE)?.value;
  if (token) {
    getDb().prepare("DELETE FROM sessions WHERE id = ?").run(token);
  }
  store.delete(COOKIE);
  store.delete(LEGACY_COOKIE);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(COOKIE)?.value || store.get(LEGACY_COOKIE)?.value;
  if (!token) return null;
  const row = getDb()
    .prepare(
      `SELECT users.id, users.email, users.role, sessions.expires_at
       FROM sessions JOIN users ON users.id = sessions.user_id
       WHERE sessions.id = ?`,
    )
    .get(token) as { id: string; email: string; role: UserRole; expires_at: string } | undefined;
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    getDb().prepare("DELETE FROM sessions WHERE id = ?").run(token);
    return null;
  }
  return { id: row.id, email: row.email, role: row.role };
}

export async function requireUser() {
  if (userCount() === 0) redirect("/setup");
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export function canAccessClient(user: SessionUser, clientId: string) {
  if (user.role === "owner" || user.role === "operator") return true;
  const row = getDb()
    .prepare("SELECT 1 AS ok FROM memberships WHERE user_id = ? AND client_id = ?")
    .get(user.id, clientId) as { ok: number } | undefined;
  return Boolean(row);
}

export function isTeam(user: SessionUser) {
  return user.role === "owner" || user.role === "operator";
}

export function visibleClientFilter(user: SessionUser) {
  if (isTeam(user)) return { sql: "1 = 1", params: [] as string[] };
  return {
    sql: "clients.id IN (SELECT client_id FROM memberships WHERE user_id = ?)",
    params: [user.id],
  };
}
