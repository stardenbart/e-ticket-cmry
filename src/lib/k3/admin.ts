// Pure rules for the /admin/k3 form (no DB import: this file ships to the browser).

/** True when the teaser would start at or after its own release (the countdown would never show). */
export function startsAfterRelease(startIso: string | null, releaseIso: string | null): boolean {
  return startIso !== null && releaseIso !== null && Date.parse(startIso) >= Date.parse(releaseIso);
}

/** True when saving would put the release in the past: the gate opens on "/" for everyone at once. */
export function releasesImmediately(enabled: boolean, releaseIso: string | null, now: number): boolean {
  return enabled && releaseIso !== null && Date.parse(releaseIso) <= now;
}
