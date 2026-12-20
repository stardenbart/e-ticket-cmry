"use client";

import { ViewTransition } from "react";

/**
 * Page change from the site nav (links tagged "nav-page" in site-nav.tsx): the old page fades out
 * fast, the new one fades in and rises a little (site-nav.css). Other updates (refresh, forms,
 * links elsewhere) do not animate. The header and tab bar are anchored and never move.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition update={{ "nav-page": "page-swap", default: "none" }} enter="none" exit="none" default="none">
      <div>{children}</div>
    </ViewTransition>
  );
}
