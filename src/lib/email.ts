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

export function ticketEmail(t: TicketView, kind: "ISSUED" | "RESEND" | "REISSUED" | "REMINDER" | "UPGRADED") {
  const tier = /vip/i.test(t.category_name) ? "VIP" : t.category_name;
  const when = `${fmtDate(t.start_at, t.timezone)}, ${fmtTime(t.start_at, t.timezone)}`;
  const intro = {
    ISSUED: "Selamat! Tiket Anda berhasil diklaim.",
    RESEND: "Berikut tiket Anda yang diminta untuk dikirim ulang.",
    REISSUED: "Tiket Anda diterbitkan ulang. QR sebelumnya sudah tidak berlaku — gunakan QR di bawah ini.",
    REMINDER: "Acara tinggal beberapa hari lagi. Jika Anda tidak bisa hadir, batalkan tiket agar slotnya bisa dipakai orang lain.",
    UPGRADED: `Selamat anda sudah diupgrade menjadi tamu ${tier}! Tiket Anda sekarang kategori ${t.category_name}. Gunakan QR di bawah ini untuk check-in di gate.`,
  }[kind];
  const subject = {
    ISSUED: `Tiket Anda: ${t.event_name}`,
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
