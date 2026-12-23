import { MvImg } from "@/components/site/ornaments";
import "./loading.css";

/**
 * Shown while a page in the site loads: the logo breathing over a light sweep.
 * Mooniverse cow until SiteHeader marks Bulan K3 as started (.k3-chrome), then the K3 owl (loading.css).
 * Never put .or-page here: it switches the whole site chrome to the K3 look, which would give
 * Bulan K3 away on every load of the Mooniverse home.
 */
export default function Loading() {
  return (
    <div className="theme-order k3-loading" role="status" aria-label="Memuat">
      <MvImg name="cowHead" className="k3-loading-logo k3-loading-mv" />
      {/* eslint-disable-next-line @next/next/no-img-element -- small static logo; lazy: not fetched while hidden */}
      <img src="/images/bk3n/k3-owl-192.webp" alt="" width={249} height={192} loading="lazy" className="k3-loading-logo k3-loading-k3" />
      <div className="k3-loading-bar" aria-hidden>
        <i />
      </div>
      <p className="k3-loading-text">Memuat…</p>
    </div>
  );
}
