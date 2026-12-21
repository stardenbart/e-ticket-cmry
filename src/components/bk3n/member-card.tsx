/**
 * Kartu Anggota Bulan K3 (gaya di auth/k3-auth.css, `.k3a-card`). Dipakai di panel masuk/daftar
 * (terisi saat mengetik) dan di halaman profil. Dekoratif: data yang sama tertulis sebagai teks di
 * sekitarnya, jadi kartu disembunyikan dari pembaca layar.
 */
export function K3MemberCard({ name, nik, crest, className = "" }: { name: string; nik: string; crest?: string | null; className?: string }) {
  return (
    <div className={`k3a-card ${className}`} aria-hidden>
      <div className="hd">
        {/* eslint-disable-next-line @next/next/no-img-element -- ikon kecil statis */}
        <img src="/images/bk3n/k3-owl-96.webp" width={124} height={96} alt="" />
        <p>
          KARTU ANGGOTA<span>BULAN K3 NASIONAL 2027</span>
        </p>
      </div>
      <div className="bd">
        <p className={`nm${name ? (name.length > 40 ? " xlong" : name.length > 22 ? " long" : "") : " empty"}`}>{name || "NAMA KAMU"}</p>
        <p className={`nk${nik ? "" : " empty"}`}>{nik || "04.•••••"}</p>
      </div>
      <div className="ft">
        <small>THE MAGIC OF SAFETY</small>
        <div className="slot">
          {crest ? (
            // eslint-disable-next-line @next/next/no-img-element -- lambang House statis
            <img key={crest} src={crest} alt="" />
          ) : (
            <>
              <svg viewBox="0 0 82 100">
                <path d="M41 3 L78 14 V52 C78 76 60 90 41 97 C22 90 4 76 4 52 V14 Z" fill="rgb(10 20 36 / 0.5)" stroke="#d7a84e" strokeWidth="1.6" strokeDasharray="4 3" />
              </svg>
              <b>?</b>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
