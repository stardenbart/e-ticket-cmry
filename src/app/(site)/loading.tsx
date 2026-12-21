import "./loading.css";

/** Shown while a page in the site loads: the K3 gear breathing over a gold sweep. */
export default function Loading() {
  return (
    <div className="theme-order or-page k3-loading" role="status" aria-label="Memuat">
      {/* eslint-disable-next-line @next/next/no-img-element -- small static logo */}
      <img src="/images/bk3n/k3-logo-192.webp" alt="" width={196} height={192} className="k3-loading-logo" />
      <div className="k3-loading-bar" aria-hidden>
        <i />
      </div>
      <p className="or-cinzel k3-loading-text">Memuat…</p>
    </div>
  );
}
