import nodemailer, { type Transporter } from "nodemailer";
import type { TicketView } from "./tickets";
import { fmtDate, fmtTime } from "./format";
import { displayNik } from "./employee-shared";
import { env } from "./env";

let transport: Transporter | null = null;

export function mailer() {
  if (!transport) {
    transport = nodemailer.createTransport({
      host: process.env.SMTP_HOST ?? "localhost",
      port: Number(process.env.SMTP_PORT ?? 1025),
      secure: process.env.SMTP_SECURE === "true",
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  }
  return transport;
}

export const MAIL_FROM = () => process.env.MAIL_FROM ?? "E-Ticket <no-reply@eticket.local>";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Kerangka email bermerek: header gradien biru → merah, isi putih. */
export function layout(title: string, inner: string) {
  return `<!doctype html><html lang="id"><body style="margin:0;background:#F8FAFC;font-family:Inter,Segoe UI,Arial,sans-serif;color:#0F172A">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F8FAFC;padding:24px 0"><tr><td align="center">
<table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;background:#fff;border-radius:16px;overflow:hidden;border:1px solid #E2E8F0">
<tr><td style="background:#1B3A6F;background-image:linear-gradient(135deg,#1B3A6F,#2A4F8F,#E63946);padding:24px 28px;color:#fff">
<div style="font-size:12px;letter-spacing:.12em;text-transform:uppercase;opacity:.85">E-Ticket Gathering</div>
<div style="font-size:20px;font-weight:700;margin-top:6px">${esc(title)}</div></td></tr>
<tr><td style="padding:28px">${inner}</td></tr>
<tr><td style="padding:16px 28px;border-top:1px solid #E2E8F0;font-size:12px;color:#64748B">Email ini dikirim otomatis. Jangan balas email ini.</td></tr>
</table></td></tr></table></body></html>`;
}

const PURPOSE_TEXT: Record<string, string> = {
  VERIFY_EMAIL: "verifikasi email Anda",
  RESET_PASSWORD: "mengatur ulang password",
  LOGIN_2FA: "masuk ke panel admin/staf",
};

export function otpEmail(name: string, purpose: string, code: string) {
  const subject = `Kode verifikasi: ${code}`;
  const html = layout("Kode verifikasi Anda", `
<p>Halo ${esc(name)},</p>
<p>Gunakan kode berikut untuk ${PURPOSE_TEXT[purpose] ?? "melanjutkan"}:</p>
<div style="font-size:34px;font-weight:700;letter-spacing:10px;color:#1B3A6F;background:#F1F5F9;border-radius:12px;padding:16px;text-align:center;margin:16px 0">${code}</div>
<p style="color:#475569">Kode berlaku 5 menit dan hanya bisa dipakai sekali. Jangan berikan kode ini kepada siapa pun, termasuk panitia.</p>`);
  return { subject, html, text: `Kode verifikasi Anda: ${code} (berlaku 5 menit).` };
}

/** Content-ID unik berformat nama@domain — paling konsisten dirender Gmail & Outlook. */
export const qrCid = (ticketId: string) => `qr-${ticketId}@mooniverse.cimory`;

/** Blok QR + info tiket, dipakai bersama oleh ticketEmail() dan accountWelcomeEmail(). */
function ticketDetailsBlock(t: TicketView) {
  const when = `${fmtDate(t.start_at, t.timezone)}, ${fmtTime(t.start_at, t.timezone)}`;
  return `
<div style="text-align:center;margin:20px 0"><img src="cid:${qrCid(t.id)}" width="240" height="240" alt="QR tiket" style="display:block;margin:0 auto;border:1px solid #E2E8F0;border-radius:12px;background:#fff"/></div>
<p style="text-align:center;font-size:12px;color:#64748B;margin-top:-8px">QR tidak tampil? Klik "Tampilkan gambar" di email ini, buka lampiran PDF, atau lihat di menu Tiket Saya.</p>
<table role="presentation" width="100%" style="font-size:14px;border-collapse:collapse">
<tr><td style="color:#64748B;padding:6px 0;width:38%">Nama pemegang</td><td style="font-weight:600">${esc(t.holder_name)}</td></tr>
<tr><td style="color:#64748B;padding:6px 0">Kategori</td><td style="font-weight:600">${esc(t.category_name)}</td></tr>
<tr><td style="color:#64748B;padding:6px 0">NIK / Dept</td><td style="font-weight:600">${esc([t.nik && displayNik(t.nik), t.dept].filter(Boolean).join(" / ") || "-")}</td></tr>
<tr><td style="color:#64748B;padding:6px 0">Ukuran baju</td><td style="font-weight:600">${esc(t.shirt_size ?? "-")}</td></tr>
<tr><td style="color:#64748B;padding:6px 0">Tanggal</td><td style="font-weight:600">${esc(when)}</td></tr>
<tr><td style="color:#64748B;padding:6px 0">Lokasi</td><td style="font-weight:600">${esc(t.venue)}${t.address ? `<br><span style="font-weight:400;color:#475569">${esc(t.address)}</span>` : ""}</td></tr>
<tr><td style="color:#64748B;padding:6px 0">ID tiket</td><td style="font-family:monospace;font-size:12px">${t.id}</td></tr>
</table>
<div style="background:#FEF2F2;border-left:4px solid #E63946;padding:12px 14px;margin:20px 0;border-radius:8px;font-size:14px">
<b>${t.nik && /^\d{16}$/.test(t.nik) ? "Bawa KTP" : "Bawa Kartu Karyawan"}</b> (${esc(t.nik && /^\d{16}$/.test(t.nik) ? displayNik(t.nik) : `NIK ${t.nik ?? "-"}`)}). Nama dan NIK di tiket dicocokkan di gate. Jangan bagikan foto QR ini.</div>`;
}

const ctaButton = (label: string, url: string) =>
  `<p style="text-align:center"><a href="${url}" style="display:inline-block;background:#1B3A6F;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:600">${esc(label)}</a></p>`;

export type TicketEmailKind = "ISSUED" | "AUTO" | "RESEND" | "REISSUED" | "REMINDER" | "UPGRADED";

export function ticketEmail(t: TicketView, kind: TicketEmailKind) {
  // Tamu VIP: email info hari-H khusus VIP (kaos & wristband, merchandise, transportasi) + QR.
  if (isVipTicket(t)) return vipTicketEmail(t, kind);
  const tier = /vip/i.test(t.category_name) ? "VIP" : t.category_name;
  const when = `${fmtDate(t.start_at, t.timezone)}, ${fmtTime(t.start_at, t.timezone)}`;
  const intro = {
    ISSUED: "Selamat! Tiket Anda berhasil diklaim.",
    AUTO: "Tiket Anda sudah diterbitkan otomatis oleh panitia — Anda tidak perlu klaim lagi. Simpan QR di bawah ini untuk check-in di venue.",
    RESEND: "Berikut tiket Anda yang diminta untuk dikirim ulang.",
    REISSUED: "Tiket Anda diterbitkan ulang. QR sebelumnya sudah tidak berlaku — gunakan QR di bawah ini.",
    REMINDER: "Acara tinggal beberapa hari lagi. Jika Anda tidak bisa hadir, batalkan tiket agar slotnya bisa dipakai orang lain.",
    UPGRADED: `Selamat anda sudah diupgrade menjadi tamu ${tier}! Tiket Anda sekarang kategori ${t.category_name}. Gunakan QR di bawah ini untuk check-in di gate.`,
  }[kind];
  const subject = {
    ISSUED: `Tiket Anda: ${t.event_name}`,
    AUTO: `Tiket Anda sudah terbit: ${t.event_name}`,
    RESEND: `Tiket Anda: ${t.event_name}`,
    REISSUED: `Tiket baru (QR diperbarui): ${t.event_name}`,
    REMINDER: `Pengingat: ${t.event_name}`,
    UPGRADED: `Selamat! Anda diupgrade menjadi tamu ${tier} — ${t.event_name}`,
  }[kind];
  const ticketUrl = `${env.APP_URL}/tiket-saya/${t.id}`;
  const html = layout(t.event_name, `
<p>Halo ${esc(t.holder_name)},</p>
<p>${esc(intro)}</p>
${t.email_text ? `<p style="color:#334155">${esc(t.email_text)}</p>` : ""}
${ticketDetailsBlock(t)}
${ctaButton("Buka di Tiket Saya", ticketUrl)}`);
  return { subject, html, text: `${intro}\n${t.event_name} — ${when}\n${t.venue}\nKategori: ${t.category_name}\nLihat tiket: ${ticketUrl}` };
}

/** Tiket kategori VIP (mis. "VIP Pass") memakai email khusus tamu VIP. */
export const isVipTicket = (t: Pick<TicketView, "category_name">) => /\bvip\b/i.test(t.category_name);

const MAPS_URL = "https://maps.app.goo.gl/btaRwp9NFiKtJVDm9?g_st=ac";

const vipSection = (title: string, body: string) =>
  `<div style="margin:18px 0 0"><div style="font-size:15px;font-weight:700;color:#1B3A6F">${title}</div><div style="margin-top:4px;color:#334155;line-height:1.55">${body}</div></div>`;

/** Email tiket untuk tamu VIP: informasi penting sebelum hari-H + QR E-Ticket. */
function vipTicketEmail(t: TicketView, kind: TicketEmailKind) {
  const reissued = kind === "REISSUED";
  const subject = reissued
    ? `QR E-Ticket VIP diperbarui — ${t.event_name}`
    : `The event is getting closer! Info penting & QR E-Ticket VIP — ${t.event_name}`;
  const ticketUrl = `${env.APP_URL}/tiket-saya/${t.id}`;
  const html = layout(t.event_name, `
<p style="font-size:16px;font-weight:700;margin:0">Hi Bapak/Ibu! 👋</p>
<p style="color:#334155;line-height:1.55">The event is getting closer! Kami sudah tidak sabar untuk menyambut kehadiran Bapak/Ibu. Sebelum hari-H, ada beberapa informasi penting yang ingin kami share:</p>
${reissued ? `<div style="background:#FEF2F2;border-left:4px solid #E63946;padding:10px 14px;border-radius:8px;font-size:14px;margin:12px 0">QR E-Ticket Bapak/Ibu diterbitkan ulang. QR sebelumnya sudah tidak berlaku — gunakan QR di email ini.</div>` : ""}
${vipSection("Kaos &amp; VIP Wristband 👕", "Sedang dalam proses pengiriman ke <b>Cimory Tower</b> dan dapat diambil melalui receptionist mulai <b>Kamis, 19 November 2026</b>. Jangan lupa untuk mengambil paketnya, ya!")}
${vipSection("Merchandise &amp; Meal Voucher 🎁", "Tenang saja! Keduanya akan dibagikan langsung oleh panitia saat Bapak/Ibu tiba di venue.")}
${vipSection("Transportation 🚗", "A little heads-up! Panitia belum menyediakan fasilitas transportasi menuju venue, termasuk untuk tamu VIP. Jadi, mohon Bapak/Ibu dapat mengatur transportasi secara mandiri. We apologize for the inconvenience and appreciate your understanding.")}
<div style="margin:22px 0 0;background:#F1F5F9;border-radius:12px;padding:14px 16px">
<div style="font-size:15px;font-weight:700;color:#1B3A6F">A Few Things to Remember!</div>
<ul style="margin:8px 0 0;padding-left:20px;color:#334155;line-height:1.6">
<li><b>VIP Wristband:</b> Gunakan dan tunjukkan wristband VIP kepada petugas saat memasuki area parkir</li>
<li><b>Gate Opening &amp; Closing:</b> Pastikan untuk memperhatikan jadwal buka dan tutup gate agar tidak tertinggal keseruan acara!</li>
<li><b>Event Location:</b> 📍 Sentul OTO Park — <a href="${MAPS_URL}" style="color:#1B3A6F;font-weight:600">Google Maps – Sentul OTO Park</a></li>
</ul></div>
<p style="margin-top:22px;color:#334155">Berikut kami kirimkan juga QR E-Ticket untuk masuk ke area venue 👇</p>
${ticketDetailsBlock(t)}
${ctaButton("Buka di Tiket Saya", ticketUrl)}
<p style="color:#334155">That's all for now!</p>
<p style="color:#334155;line-height:1.55">Terima kasih atas perhatian Bapak/Ibu. Sampai bertemu di acara! Semoga kita bisa have a great time together! 🥳</p>`);
  const text = [
    "Hi Bapak/Ibu!",
    "",
    "The event is getting closer! Kami sudah tidak sabar untuk menyambut kehadiran Bapak/Ibu. Sebelum hari-H, ada beberapa informasi penting yang ingin kami share:",
    ...(reissued ? ["", "QR E-Ticket Bapak/Ibu diterbitkan ulang. QR sebelumnya sudah tidak berlaku — gunakan QR terbaru."] : []),
    "",
    "Kaos & VIP Wristband",
    "Sedang dalam proses pengiriman ke Cimory Tower dan dapat diambil melalui receptionist mulai Kamis, 19 November 2026. Jangan lupa untuk mengambil paketnya, ya!",
    "",
    "Merchandise & Meal Voucher",
    "Tenang saja! Keduanya akan dibagikan langsung oleh panitia saat Bapak/Ibu tiba di venue.",
    "",
    "Transportation",
    "A little heads-up! Panitia belum menyediakan fasilitas transportasi menuju venue, termasuk untuk tamu VIP. Jadi, mohon Bapak/Ibu dapat mengatur transportasi secara mandiri. We apologize for the inconvenience and appreciate your understanding.",
    "",
    "A Few Things to Remember!",
    "- VIP Wristband: Gunakan dan tunjukkan wristband VIP kepada petugas saat memasuki area parkir",
    "- Gate Opening & Closing: Pastikan untuk memperhatikan jadwal buka dan tutup gate agar tidak tertinggal keseruan acara!",
    `- Event Location: Sentul OTO Park — ${MAPS_URL}`,
    "",
    `QR E-Ticket untuk masuk ke area venue ada di lampiran email ini, atau buka: ${ticketUrl}`,
    "",
    "That's all for now!",
    "Terima kasih atas perhatian Bapak/Ibu. Sampai bertemu di acara! Semoga kita bisa have a great time together!",
  ].join("\n");
  return { subject, html, text };
}

/**
 * Akun dibuatkan admin (mis. batch VIP Corporate) dengan password default digenerate sistem.
 * Berisi info login + (bila sudah ada) tiket & QR-nya sekaligus — akun wajib ganti password saat login pertama.
 */
export function accountWelcomeEmail(opts: { name: string; email: string; password: string; ticket: TicketView | null }) {
  const { name, email, password, ticket } = opts;
  const subject = ticket ? `Akun & tiket Anda: ${ticket.event_name}` : "Akun Anda sudah disiapkan — Cimory Employee Gathering 2026";
  const loginUrl = `${env.APP_URL}/login`;
  const html = layout("Akun Anda sudah disiapkan", `
<p>Halo ${esc(name)},</p>
<p>Akun Anda untuk Cimory Employee Gathering 2026 sudah dibuatkan. Gunakan info berikut untuk masuk:</p>
<table role="presentation" width="100%" style="font-size:14px;border-collapse:collapse;margin:14px 0">
<tr><td style="color:#64748B;padding:6px 0;width:30%">Email</td><td style="font-weight:600">${esc(email)}</td></tr>
<tr><td style="color:#64748B;padding:6px 0">Password</td><td style="font-weight:700;font-family:monospace;font-size:16px;letter-spacing:.03em">${esc(password)}</td></tr>
</table>
<div style="background:#FFFBEB;border-left:4px solid #D97706;padding:12px 14px;margin:16px 0;border-radius:8px;font-size:14px">
Demi keamanan, Anda akan diminta mengganti password ini saat login pertama kali. Jangan teruskan email ini ke orang lain.</div>
${ctaButton("Login Sekarang", loginUrl)}
${ticket ? `<p style="margin-top:24px">Tiket Anda untuk <b>${esc(ticket.event_name)}</b>:</p>${ticketDetailsBlock(ticket)}` : ""}`);
  const text = [`Akun Anda sudah disiapkan.`, `Email: ${email}`, `Password: ${password}`, `Wajib ganti password saat login pertama.`, `Login: ${loginUrl}`].join("\n");
  return { subject, html, text };
}

export function simpleEmail(title: string, paragraphs: string[], cta?: { label: string; url: string }) {
  const html = layout(title, `${paragraphs.map((p) => `<p>${esc(p)}</p>`).join("")}${
    cta ? `<p style="text-align:center;margin-top:20px"><a href="${cta.url}" style="display:inline-block;background:#1B3A6F;color:#fff;text-decoration:none;padding:12px 22px;border-radius:10px;font-weight:600">${esc(cta.label)}</a></p>` : ""
  }`);
  return { subject: title, html, text: paragraphs.join("\n\n") + (cta ? `\n\n${cta.label}: ${cta.url}` : "") };
}
