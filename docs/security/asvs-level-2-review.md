# OWASP ASVS Level 2 Security Review

- **Tanggal review:** 13 Desember 2026
- **Cakupan:** `apps/api`, `apps/web`, migrasi Prisma, konfigurasi Docker lokal, dan pipeline CI.
- **Target:** OWASP ASVS Level 2 (manual review, bukan sertifikasi formal).
- **Di luar cakupan:** penetration test eksternal, load testing, deployment produksi, audit infrastruktur cloud, dan MFA/SSO (Phase 2).

## Metode

1. Threat model singkat: penyerang anonim, user lintas tenant, user dengan role rendah, dan penyerang dengan akses ke jaringan.
2. Review manual kode auth, session, otorisasi, validasi input, upload, logging, error handling, konfigurasi, dan dependency.
3. Verifikasi otomatis: unit/integration test, matriks isolasi tenant, E2E Playwright, `pnpm audit --audit-level high`, dan pemeriksaan header dengan `curl`.
4. Setiap temuan high/medium diperbaiki di PR yang sama dan diberi regression test.

## Ringkasan Temuan

| ID     | Severity | Temuan                                                                   | Status   |
| ------ | -------- | ------------------------------------------------------------------------ | -------- |
| SEC-01 | High     | Token undangan dan authorization code OAuth tercatat di access log.      | Fixed    |
| SEC-02 | Medium   | Respons API tidak menetapkan `Cache-Control`, sehingga bisa di-cache.    | Fixed    |
| SEC-03 | Medium   | Web app tidak mengirim security header atau CSP.                         | Fixed    |
| SEC-04 | Medium   | Resend verification dan change password tidak memiliki rate limit.       | Fixed    |
| SEC-05 | Low      | CSP produksi masih memakai `script-src 'unsafe-inline'` untuk hydration. | Accepted |
| SEC-06 | Low      | Route dokumentasi Scalar menonaktifkan CSP agar UI interaktif berjalan.  | Accepted |
| SEC-07 | Info     | Tidak ada penetration test eksternal dan MFA/SSO di MVP.                 | Accepted |

Tidak ada temuan high/critical yang dibiarkan terbuka.

## Detail Temuan

### SEC-01 — Secret di access log

**Severity:** High  
**Status:** Fixed

Token undangan (`GET /api/v1/invitations/:token`) dan authorization code/state OAuth berada di URL. Logger HTTP mencatat URL dan query mentah, sehingga bearer credential ini tersimpan di log dan berpotensi ikut ke Sentry bila terjadi error.

**Bukti:** `apps/api/src/middleware/request-logger.ts` sebelumnya meneruskan `req.url` dan `req.query` apa adanya.

**Perbaikan:**

- `redactSensitiveUrl` menyamarkan segmen token undangan serta query `token`, `code`, `state`, `code_verifier`, `access_token`, `refresh_token`, dan `csrf_token`.
- Custom serializer juga menyamarkan nilai query/params dengan nama kunci yang sama.
- Pino meredaksi `Authorization`, `Cookie`, `X-CSRF-Token`, dan header respons `Set-Cookie`, sehingga refresh token dan CSRF token tidak masuk log.
- Sentry API mematikan `userInfo`, cookies, header, body, dan query params, lalu `beforeSend` menyamarkan URL request dan breadcrumb yang memuat token.

**Regression test:** `apps/api/tests/app.test.ts` — "redacts invitation tokens and OAuth codes from request logs" dan "redacts session cookies and CSRF tokens from request and response logs"; `apps/api/tests/sentry.test.ts` — "scrubs invitation and OAuth secrets from event URLs".

### SEC-02 — Respons API dapat di-cache

**Severity:** Medium  
**Status:** Fixed

Respons API tidak memiliki `Cache-Control`, sehingga browser, proxy, atau shared cache dapat menyimpan data tenant. Snapshot board sudah memakai ETag, tetapi endpoint lain tidak punya kebijakan cache eksplisit.

**Perbaikan:** middleware global untuk `/api/v1` menetapkan `Cache-Control: no-store` dan `Pragma: no-cache`. Controller snapshot tetap boleh menimpa dengan kebijakan revalidasi miliknya.

**Regression test:** `apps/api/tests/app.test.ts` — "marks API responses as non-cacheable".

### SEC-03 — Security header web app

**Severity:** Medium  
**Status:** Fixed

HTML dari Next.js tidak mengirim CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, atau HSTS. API sudah memakai Helmet, tetapi halaman web adalah origin yang menyimpan sesi.

**Perbaikan:**

- `apps/web/src/lib/security-headers.ts` membangun header untuk seluruh route.
- `next.config.ts` memasang header tersebut lewat `headers()`.
- CSP membatasi `default-src`, script, style, image, font, connect (HTTP + WebSocket API + object storage), `frame-ancestors 'none'`, dan `object-src 'none'`.
- HSTS hanya dikirim pada build production.

**Regression test:** `apps/web/tests/security-headers.test.ts`.

### SEC-04 — Rate limit endpoint sensitif

**Severity:** Medium  
**Status:** Fixed

`POST /api/v1/auth/resend-verification` dapat dipanggil berulang untuk membanjiri email, dan `POST /api/v1/auth/change-password` dapat dipakai brute force password lama selama access token masih berlaku. Keduanya belum melewati rate limiter.

**Perbaikan:**

- Resend: 10/menit per IP dan 5/jam per email (email di-hash).
- Change password: 10/menit per IP.
- Bucket baru ditambahkan ke `AuthRateLimiters` dan dipasang di router.

**Regression test:** `apps/api/tests/auth.integration.test.ts` — "rate limits repeated verification email resends".

## Checklist ASVS Level 2

| Area                       | Hasil | Catatan                                                                                        |
| -------------------------- | ----- | ---------------------------------------------------------------------------------------------- |
| Authentication             | Lulus | Argon2id, password 12–128, verifikasi email, reset sekali pakai, pesan login generik.          |
| Session management         | Lulus | Access token 15 menit di memori, refresh httpOnly + rotasi + reuse detection, CSRF.            |
| Access control             | Lulus | RBAC di service layer, tenant scoping, matriks isolasi lintas modul, 404 untuk resource asing. |
| Input validation           | Lulus | Zod di route/contract, batas ukuran body 1 MB, validasi tipe/ukuran upload, URL Markdown.      |
| Cryptography               | Lulus | Argon2id, SHA-256 untuk token acak, HS256 access token, secret minimal 32 karakter.            |
| Error handling and logging | Lulus | RFC 7807 tanpa stack, redaksi header/body, token URL sekarang disamarkan.                      |
| Data protection            | Lulus | Password/token di-hash, cookie httpOnly/SameSite/Secure di production, respons no-store.       |
| Communications             | Lulus | CORS allowlist + credentials, HSTS di production, WebSocket memakai token tervalidasi.         |
| File upload                | Lulus | Allowlist MIME, maksimum 25 MB, presigned URL singkat, verifikasi ukuran/tipe saat complete.   |
| Business logic             | Lulus | Owner terakhir dilindungi, escalation role ditolak, deduplikasi notifikasi.                    |
| Configuration              | Lulus | Env divalidasi saat startup, tidak ada secret default di kode, container non-root.             |
| Dependencies               | Lulus | `pnpm audit --audit-level high` di CI.                                                         |

## Risiko yang Diterima

- **SEC-05:** CSP produksi memakai `script-src 'unsafe-inline'` karena Next.js menyisipkan script hydration. Nonce-based CSP membutuhkan middleware dinamis dan dijadwalkan sebagai follow-up. `unsafe-eval` hanya aktif di development.
- **SEC-06:** `/api/v1/docs` memakai Scalar yang membutuhkan inline script. Route ini bukan permukaan produk dan tidak menyimpan sesi.
- **SEC-07:** MFA, SSO, dan penetration test eksternal berada di luar lingkup MVP. SSO sudah memiliki backlog Phase 2.
- Rate limit berbasis Redis memakai fixed window; burst tepat di batas window masih mungkin. Untuk kebutuhan MVP, batas ini cukup dan kegagalan Redis tidak membuka akses (middleware meneruskan error).

## Verifikasi

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm audit --audit-level high
pnpm --filter @kad/api exec vitest run tests/app.test.ts tests/auth.integration.test.ts tests/tenant-isolation.integration.test.ts
pnpm --filter @kad/web exec vitest run tests/security-headers.test.ts
pnpm test:e2e
```

Pemeriksaan header runtime:

```bash
curl -sI http://localhost:3000 | grep -Ei "content-security-policy|x-frame-options|x-content-type-options|referrer-policy|permissions-policy"
curl -sI http://localhost:4000/api/v1/ping | grep -Ei "cache-control|x-content-type-options|x-frame-options"
```
