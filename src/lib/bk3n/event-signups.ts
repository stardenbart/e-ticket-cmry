// Pendaftaran event Bulan K3 yang perlu daftar (lihat catalog.ts, action "signup").
import { sql } from "../db";
import { SIGNUP_EVENT_KEYS } from "@/components/bk3n/events/catalog";

export const isSignupEvent = (key: string) => SIGNUP_EVENT_KEYS.includes(key);

export async function mySignups(userId: string): Promise<Set<string>> {
  const rows = await sql<{ event_key: string }[]>`SELECT event_key FROM k3_event_signups WHERE user_id = ${userId}`;
  return new Set(rows.map((r) => r.event_key));
}

export async function signupCounts(): Promise<Record<string, number>> {
  const rows = await sql<{ event_key: string; n: number }[]>`SELECT event_key, count(*)::int AS n FROM k3_event_signups GROUP BY event_key`;
  return Object.fromEntries(rows.map((r) => [r.event_key, r.n]));
}

/** Daftar / batal; mengembalikan jumlah pendaftar terbaru. */
export async function setSignup(userId: string, key: string, on: boolean): Promise<number> {
  if (on) await sql`INSERT INTO k3_event_signups (user_id, event_key) VALUES (${userId}, ${key}) ON CONFLICT DO NOTHING`;
  else await sql`DELETE FROM k3_event_signups WHERE user_id = ${userId} AND event_key = ${key}`;
  const [r] = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM k3_event_signups WHERE event_key = ${key}`;
  return r.n;
}
