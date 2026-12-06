import { cookies } from "next/headers";
import { signSession, verifySession } from "./crypto";
import { getDb } from "./db";
import type { User } from "./types";

export const SESSION_COOKIE_NAME = "eduequip_session";
const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days

export async function setSessionCookie(user: { id: number; role: string }) {
  const token = signSession({
    uid: user.id,
    role: user.role,
    exp: Date.now() + SESSION_MAX_AGE * 1000,
  });
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getCurrentUser(): Promise<User | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = verifySession(token);
  if (!payload) return null;

  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, username, full_name, email, role, department, phone, created_at
       FROM users WHERE id = ?`
    )
    .get(payload.uid) as User | undefined;

  return row ?? null;
}

export function isAdmin(role: string): boolean {
  return role === "ADMIN";
}

export function canManageInventory(role: string): boolean {
  return role === "ADMIN" || role === "PRINCIPAL" || role === "STAFF";
}
