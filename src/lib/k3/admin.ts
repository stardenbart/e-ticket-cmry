// Pure rules for the /admin/k3 form (no DB import: this file ships to the browser).

/** True when saving would put the release in the past: the gate opens on "/" for everyone at once. */
export function releasesImmediately(enabled: boolean, releaseIso: string | null, now: number): boolean {
  return enabled && releaseIso !== null && Date.parse(releaseIso) <= now;
}
