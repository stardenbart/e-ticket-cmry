import type { Metadata } from "next";

// The login page is a client component, so its tab title lives here.
export const metadata: Metadata = { title: { absolute: "Masuk Admin · CMD Event 2027" }, robots: { index: false } };

export default function AdminLoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
