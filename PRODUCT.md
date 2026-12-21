# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Cimory employees**: CMD and outsourcing (OS). Mostly factory staff on their own phones, often during breaks or shift changes; some use older Android phones. They sign up and log in with their employee number (NIK), claim event tickets, report Daily UAUC during Bulan K3, and play games and prize draws.
- **Event admins and gate staff**: run events, imports, the scanner and moderation, on laptops and phones. Admins log in with email and get an email OTP (2FA) on the server.

## Product Purpose

Cimory's internal event site ("Mooniverse"). It started as the e-ticket site for CMD Employee Gathering 2026: one employee, one NIK, one ticket with a QR code, then check-in at the gate.

It now also carries **Bulan K3 Nasional 2027 — The Magic of Safety**, the national occupational safety month:
- a teaser countdown;
- a release moment;
- Daily UAUC reporting (unsafe act / unsafe condition), scored per **House**.

Success: every eligible employee can get in quickly on a cheap phone, knows exactly what to type, and arrives where the current event wants them.

## Positioning

It only works for people on Cimory's employee list. Identity is the NIK on their employee card, and every employee belongs to one of eight Bulan K3 Houses, grouped by department.

## Operating Context

- **Sign-up:** NIK karyawan (`04.xxxxx` / `A1.xx.xxxx`) or NIK KTP (16 digits), full name in CAPITALS exactly as on the Kartu Karyawan, WhatsApp number, email, password (8+ characters), and consent to the terms. Eligibility is checked against the imported employee list.
- **Login:** NIK, NIK KTP or email, plus password. Google login is optional (off unless configured). Forgot-password goes by email code.
- **Big moments:** traffic peaks at the K3 release and on event days, so logging in early is encouraged.
- **Theme:** the site switches between the Mooniverse look and the Bulan K3 look per period, from admin. The K3 look applies while Bulan K3 runs, and Mooniverse must be able to come back.

## Capabilities and Constraints

- Next.js 16 App Router, React 19, Tailwind 4, Postgres, Redis. Self-hosted on Cimory's server, behind Cloudflare.
- Must run smoothly on mid-range phones: animate only transform and opacity, with big motion only at rare moments.
- All copy is in Bahasa Indonesia.
- Houses: Production CMD 1, Production CMD 2, Production CMD 3, Quality Control, Office, HRGA & Security, Engineering Project & Maintenance, PPIC Dairy Service & Warehouse. A department maps to a House, with per-employee overrides (`src/lib/bk3n/houses.ts`).

## Brand Commitments

- Cimory brand. The Mooniverse world: neon, the cow mascot "Moo".
- Bulan K3 Nasional 2027 "The Magic of Safety" Grand Design: navy, gold, ivory, Cinzel ceremonial type, the event logo, the Cimory nightscape, House crests, the K3 gear.
- Original magic-school mood only: no Harry Potter names, logos, art or terms (no "Sorting Hat", no "Daily Prophet").

## Evidence on Hand

- Event logo: `public/images/bk3n/bulan-k3-nasional-2027.webp`
- Nightscape: `public/images/bk3n/nightscape-*.webp`
- Eight House crests: `public/images/bk3n/crests/*.webp`
- K3 owl mark (owl in a gold safety helmet with the K3 gear): `public/images/bk3n/k3-owl-*.webp`, cut out of the design file main-logo.jpeg (black background removed; source not committed)
- Guild banner SVG: `src/components/k3/guild-banner.tsx`
- Mooniverse art: `public/images/mooniverse`

There are no testimonials or statistics. Don't invent any.

## Product Principles

1. Get in fast on a cheap phone. Every extra step or heavy effect costs people on a short break.
2. Tell people exactly what to type, with real examples from their own card, before they make a mistake.
3. One task per screen. Wonder goes in the rare moments (release, first sign-up), not in the things people do daily.
4. The theme follows the period, but function stays the same across themes.

## Accessibility & Inclusion

Phones used in bright factory or outdoor light and by older eyes: strong contrast, large tap targets (44px or more), readable 16px-or-larger inputs, plain Bahasa Indonesia, and nothing that depends on hover.
