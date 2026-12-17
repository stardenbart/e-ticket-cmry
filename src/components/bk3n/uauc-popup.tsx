"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import type { ReporterProfile } from "@/lib/bk3n/uauc";
import { IconX } from "@/components/icons";
import { UaucForm } from "./uauc-form";
import { orderPortalFontVars } from "./fonts";
import { closeAction, markDismissed, readDismissed, shouldShowPopup } from "./popup-rules";

// Hasil cek terakhir per muat halaman: jangan memanggil API di setiap navigasi.
// "anon" = belum login → cek lagi saat pindah halaman (mis. setelah login).
let lastCheck: "anon" | "done" | null = null;

/** Pengingat harian Daily UAUC: Burhan membawa surat, sekali per hari WIB, bisa ditutup. */
export function UaucPopup() {
  const path = usePathname() ?? "/";
  const [profile, setProfile] = useState<ReporterProfile | null>(null);
  const [stage, setStage] = useState<"hidden" | "letter" | "form">("hidden");
  const [submitted, setSubmitted] = useState(false);
  const [dirty, setDirty] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (lastCheck === "done") return;
    const now = Date.now();
    // Cek murah dulu (tanpa jaringan): halaman terkecuali / sudah ditutup hari ini.
    if (!shouldShowPopup({ now, open: true, reportedToday: false, dismissedOn: readDismissed(), path })) return;
    let cancelled = false;
    fetch("/api/uauc", { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) return void (lastCheck = "anon");
        lastCheck = "done";
        if (!res.ok || cancelled) return;
        const data: { open: boolean; profile: ReporterProfile } = await res.json();
        if (!data.profile.ident) return;
        if (shouldShowPopup({ now: Date.now(), open: data.open, reportedToday: data.profile.reportedToday, dismissedOn: readDismissed(), path: window.location.pathname })) {
          restoreFocus.current = document.activeElement as HTMLElement | null;
          setProfile(data.profile);
          setStage("letter");
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [path]);

  const close = useCallback(() => {
    markDismissed();
    setStage("hidden");
    restoreFocus.current?.focus?.();
  }, []);

  // Laporan setengah jadi tidak hilang karena tap latar / Esc tak sengaja.
  const requestClose = useCallback(
    (via: "backdrop" | "esc" | "x") => {
      if (stage === "hidden") return;
      const a = closeAction(stage, dirty, via);
      if (a === "close" || (a === "confirm" && window.confirm("Tutup form? Isian laporan yang belum dikirim akan hilang."))) close();
    },
    [stage, dirty, close],
  );

  useEffect(() => {
    if (stage === "hidden") return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") requestClose("esc");
      if (e.key === "Tab" && sheetRef.current) {
        // Fokus tetap di dalam pop-up.
        const els = sheetRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), input:not([type=hidden]):not([readonly]), textarea, [tabindex]:not([tabindex='-1'])");
        const first = els[0];
        const last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) (e.preventDefault(), last?.focus());
        else if (!e.shiftKey && document.activeElement === last) (e.preventDefault(), first?.focus());
      }
    };
    document.addEventListener("keydown", onKey);
    sheetRef.current?.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKey);
    };
  }, [stage, requestClose]);

  if (stage === "hidden" || !profile) return null;

  return createPortal(
    <div className={`theme-order ${orderPortalFontVars} fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-6`}>
      <div aria-hidden className="or-backdrop-enter absolute inset-0 bg-[#060d19]/75 backdrop-blur-[2px]" onClick={() => requestClose("backdrop")} />
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="uauc-popup-title"
        className={`or-sheet-enter relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[22px] border border-[var(--or-gold)]/40 bg-[var(--or-navy)] shadow-[0_-10px_40px_-10px_rgba(0,0,0,0.7)] sm:rounded-[22px] ${stage === "form" ? "sm:max-w-2xl" : "sm:max-w-md"}`}
      >
        <button
          type="button"
          onClick={() => requestClose("x")}
          aria-label="Tutup"
          className="absolute right-3 top-3 z-10 grid size-10 place-items-center rounded-full text-[var(--or-ivory)]/80 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-[var(--or-yellow)]"
        >
          <IconX size={20} />
        </button>

        {stage === "letter" ? (
          <div className="relative px-6 pb-6 pt-7 text-center">
            <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-[radial-gradient(60%_100%_at_50%_0%,rgba(215,168,78,0.28),transparent)]" />
            {/* eslint-disable-next-line @next/next/no-img-element -- aset statis */}
            <img src="/images/bk3n/burhan-letter.webp" alt="Burhan, burung hantu penjaga Order, membawa surat" width={180} height={232} className="or-owl-enter relative mx-auto h-48 w-auto drop-shadow-[0_12px_18px_rgba(0,0,0,0.5)]" />
            <h2 id="uauc-popup-title" className="or-display mt-3 text-[2.6rem] text-[var(--or-ivory)]">
              Daily UAUC
            </h2>
            <p className="or-cinzel mt-1 text-xs font-bold text-[var(--or-gold)]">The Order of Safety · BK3N 2027</p>
            <p className="mx-auto mt-3 max-w-xs text-[0.95rem] leading-relaxed text-[var(--or-ivory)]/85">
              Burhan membawa pengingat hari ini: sudahkah Anda melihat <em className="not-italic text-[var(--or-yellow)]">unsafe action</em> atau{" "}
              <em className="not-italic text-[var(--or-yellow)]">unsafe condition</em>? Laporkan, dapatkan poin untuk Anda dan house Anda.
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button type="button" data-autofocus onClick={() => setStage("form")} className="or-btn or-btn-primary w-full">
                Laporkan sekarang
              </button>
              <button type="button" onClick={close} className="or-btn or-btn-ghost w-full">
                Nanti saja
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="shrink-0 px-6 pb-3 pt-5 pr-14">
              <h2 id="uauc-popup-title" className="or-display text-3xl text-[var(--or-ivory)]">
                Daily UAUC
              </h2>
              <p className="or-cinzel text-xs text-[var(--or-gold)]">Laporkan temuan Unsafe Action / Unsafe Condition</p>
            </div>
            <div className="overflow-y-auto overscroll-contain px-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-5">
              <div className="or-parchment p-5 sm:p-7">
                <UaucForm profile={profile} onSubmitted={() => setSubmitted(true)} onDirtyChange={setDirty} />
              </div>
              {submitted && (
                <div className="mt-3 flex justify-center">
                  <button type="button" onClick={close} className="or-btn or-btn-ghost">
                    Tutup
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
