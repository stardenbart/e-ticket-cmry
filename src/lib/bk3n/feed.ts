// Feed beranda BK3N: temuan Daily UAUC yang sudah dinyatakan VALID oleh tim HSE (otomatis tayang).
import { sql } from "../db";

export type FeedPost = {
  id: string;
  kind: "UNSAFE_ACTION" | "UNSAFE_CONDITION";
  description: string;
  location: string;
  houseName: string | null;
  houseCrest: string | null;
  reporterName: string;
  beforeUrl: string | null;
  afterUrl: string | null;
  createdAt: string;
};

export type FeedPage = { posts: FeedPost[]; nextCursor: string | null };

export const FEED_PAGE_SIZE = 8;

/** Kursor = `<created_at ISO>|<id>` (urutan terbaru dulu, id sebagai pemecah seri). */
export function parseCursor(raw: string | null | undefined): { at: Date; id: string } | null {
  if (!raw || raw.length > 80) return null;
  const [at, id] = raw.split("|");
  const d = new Date(at ?? "");
  if (Number.isNaN(d.getTime()) || !/^[0-9a-f-]{36}$/i.test(id ?? "")) return null;
  return { at: d, id };
}

type Row = Omit<FeedPost, "beforeUrl" | "afterUrl" | "createdAt"> & { createdAt: Date; before_id: string | null; after_id: string | null };

export async function uaucFeed(cursor?: string | null, limit = FEED_PAGE_SIZE): Promise<FeedPage> {
  const c = parseCursor(cursor);
  const rows = await sql<Row[]>`
    SELECT r.id, r.kind, r.description, r.location, h.name AS "houseName", h.crest AS "houseCrest",
      r.reporter_name AS "reporterName", r.created_at AS "createdAt",
      (SELECT id FROM uauc_photos WHERE report_id = r.id AND phase = 'before') AS before_id,
      (SELECT id FROM uauc_photos WHERE report_id = r.id AND phase = 'after') AS after_id
    FROM uauc_reports r LEFT JOIN houses h ON h.id = r.house_id
    WHERE r.validity = 'VALID' AND r.source = 'FORM'
      ${c ? sql`AND (r.created_at, r.id) < (${c.at}, ${c.id}::uuid)` : sql``}
    ORDER BY r.created_at DESC, r.id DESC
    LIMIT ${limit + 1}`;
  const more = rows.length > limit;
  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return {
    posts: page.map(({ before_id, after_id, createdAt, ...r }) => ({
      ...r,
      createdAt: createdAt.toISOString(),
      beforeUrl: before_id ? `/api/uauc/photos/${before_id}` : null,
      afterUrl: after_id ? `/api/uauc/photos/${after_id}` : null,
    })),
    nextCursor: more && last ? `${last.createdAt.toISOString()}|${last.id}` : null,
  };
}
