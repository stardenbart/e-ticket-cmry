"use client";

import { useEffect, useState } from "react";
import { IconAlert, IconCheck } from "@/components/icons";

/**
 * Daftarkan service worker scanner (scope /scanner) agar aplikasi tetap terbuka saat offline, lalu minta SW
 * menyimpan semua berkas yang sudah dimuat halaman ini (termasuk pada kunjungan pertama). Menampilkan
 * penanda kecil "Siap offline" begitu aplikasi tersimpan di perangkat.
 */
export function SwRegister() {
  const [ready, setReady] = useState<null | boolean>(null);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) {
      setReady(false);
      return;
    }
    // Minta penyimpanan permanen agar browser tidak menghapus cache/manifest saat memori menipis.
    navigator.storage?.persist?.().catch(() => {});
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === "precached") setReady(e.data.ok > 0 && e.data.ok >= e.data.total);
    };
    navigator.serviceWorker.addEventListener("message", onMsg);
    navigator.serviceWorker
      .register("/sw.js", { scope: "/scanner" })
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        const send = () => {
          const urls = [
            location.pathname,
            ...performance
              .getEntriesByType("resource")
              .map((r) => r.name)
              .filter((u) => u.startsWith(location.origin + "/_next/static/")),
          ];
          reg.active?.postMessage({ type: "precache", urls: [...new Set(urls)] });
        };
        // Tunggu chunk yang dimuat belakangan (lazy) ikut tercatat.
        if (document.readyState === "complete") setTimeout(send, 1500);
        else addEventListener("load", () => setTimeout(send, 1500), { once: true });
      })
      .catch(() => setReady(false));
    return () => navigator.serviceWorker.removeEventListener("message", onMsg);
  }, []);
  if (ready === null) return null;
  return (
    <div
      className={`pointer-events-none fixed bottom-[76px] left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold backdrop-blur ${ready ? "bg-emerald-950/80 text-emerald-300" : "bg-amber-950/80 text-amber-300"}`}
      role="status"
    >
      {ready ? <IconCheck className="mr-1" /> : <IconAlert className="mr-1" />}
      {ready ? "Aplikasi siap offline" : "Mode offline tidak tersedia di browser/alamat ini"}
    </div>
  );
}
