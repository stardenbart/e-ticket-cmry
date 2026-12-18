"use client";

import { useK3StageMounted } from "@/components/k3/stage-presence";

/**
 * Site chrome (header, footer, help bubble, backsound, star sky, reveal, PWA banner) that
 * steps aside while the Bulan K3 stage is mounted. The stage is a one-screen experience;
 * nothing else may draw over it or its non-dismissable release gate.
 *
 * - Server / first paint: the chrome is rendered, and k3-stage.css hides it with
 *   `.theme-mooniverse:has(.k3-stage) [data-site-chrome]`, so there is no flash.
 * - After the stage mounts: the chrome is unmounted (stops the backsound and its listeners).
 * - Client navigation away from "/" unmounts the stage and the chrome comes back.
 *
 * `display: contents` keeps the wrapper out of layout (sticky header, flex column).
 */
export function TeaserChrome({ children }: { children: React.ReactNode }) {
  const stage = useK3StageMounted();
  if (stage) return null;
  return (
    <div data-site-chrome="" style={{ display: "contents" }}>
      {children}
    </div>
  );
}
