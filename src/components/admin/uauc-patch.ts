type Current = { status: string; validity: string; carousel_show: boolean; carousel_from: string | null; carousel_until: string | null };
type Next = { status: string; validity: string; show: boolean; from: string; until: string };

/** Hanya field yang diubah admin ini: edit status tidak menimpa validitas yang baru diubah PIC lain. */
export function changedFields(cur: Current, next: Next) {
  const p: { status?: string; validity?: string; carouselShow?: boolean; carouselFrom?: string; carouselUntil?: string } = {};
  if (next.status !== cur.status) p.status = next.status;
  if (next.validity !== cur.validity) p.validity = next.validity;
  if (next.show !== cur.carousel_show) p.carouselShow = next.show;
  if (next.from && next.from !== cur.carousel_from) p.carouselFrom = next.from;
  if (next.until && next.until !== cur.carousel_until) p.carouselUntil = next.until;
  return p;
}
