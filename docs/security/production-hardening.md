# Hardening Konfigurasi Produksi

Dokumen ini mencatat audit konfigurasi produksi, perbaikan yang diterapkan, dan
pengecualian yang disetujui.

## Perbaikan yang Diterapkan

| Kontrol                       | Implementasi                                                                                                                               | Bukti                                      |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| Validasi konfigurasi produksi | `assessProductionReadiness` menolak HTTP, localhost DB/Redis, placeholder secret, MinIO default, metrics token lemah. Startup gagal cepat. | `apps/api/tests/observability.test.ts`     |
| Cookie sesi                   | Refresh `HttpOnly`, `Secure` di production, `SameSite=Lax`; CSRF cookie non-HttpOnly.                                                      | `auth.controller.ts`, test auth            |
| CORS                          | Allowlist eksplisit dari `CORS_ORIGIN`; tidak ada wildcard.                                                                                | `app.ts`                                   |
| Security headers              | Helmet dengan CSP dinonaktifkan untuk API JSON, HSTS, nosniff, frame deny.                                                                 | `security.integration.test.ts`             |
| Metrics endpoint              | Bearer token wajib; perbandingan timing-safe; 404 bila disabled.                                                                           | `observability.test.ts`                    |
| SSRF                          | URL metadata/SSO/issuer wajib http(s), tanpa credential, production menolak host private/loopback, redirect fetch ditolak.                 | `sso.url.ts`, `sso.oidc.ts`, `sso.saml.ts` |
| Redaksi log                   | Pino redaction untuk authorization, cookie, token, password, secret; URL redaction.                                                        | `logger.ts`, `url-redaction.ts`            |
| Sentry scrub                  | Data user/cookie/header/body dimatikan; URL query dan breadcrumb disanitasi.                                                               | `sentry.ts`, `sentry-scrub.ts`             |
| Backup                        | Enkripsi AES-256-CBC PBKDF2, checksum, manifest, permission `0700`.                                                                        | `scripts/backup/`                          |
| Rate limit                    | Login/register/reset/refresh dibatasi lewat Redis.                                                                                         | `auth.rate-limits.ts`                      |
| Queue                         | Retry terbatas + exponential backoff; kegagalan dikirim ke Sentry dengan tag queue.                                                        | `job-queue.ts`                             |
| Response cache                | Key berisi hash token + organization; TTL pendek; invalidasi mutation pada instance.                                                       | `response-cache.ts`                        |

## Temuan Audit

1. **Secret placeholder** — `.env.example` berisi nilai contoh. Startup production
   sekarang menolak nilai yang mengandung `replace-with`, `change-me`, atau secret
   test.
2. **Koneksi database lokal** — production check menolak `localhost`/`127.0.0.1`.
3. **S3 MinIO default** — kredensial `minioadmin` ditolak.
4. **Metrics tanpa auth** — endpoint metrics hanya aktif dengan token dan menolak
   token salah.
5. **SSRF metadata SSO** — URL divalidasi dan fetch redirect ditolak; host private
   diblokir di production.
6. **Cache data sensitif** — response cache menyertakan hash token/organization dan
   tidak pernah membagikan body antar kredensial.

## Pengecualian yang Disetujui

| Pengecualian                                         | Alasan                                   | Mitigasi                                    | Review                      |
| ---------------------------------------------------- | ---------------------------------------- | ------------------------------------------- | --------------------------- |
| CSP tidak diaktifkan di API                          | API hanya JSON, bukan halaman            | Web memakai header keamanan sendiri         | Saat ada HTML dari API      |
| Sentry alert via API memerlukan akun eksternal       | Repo tidak menyimpan kredensial Sentry   | Script idempoten + dry run                  | Saat onboarding production  |
| Redis TLS bergantung provider                        | Deployment lokal memakai private network | Production check memberi warning `redis://` | Sebelum go-live             |
| Belum ada WAF/CDN di repo                            | Di luar cakupan epic                     | Reverse proxy organisasi                    | Sebelum trafik publik besar |
| Load test 1.000 VU single-process tidak memenuhi p95 | Keterbatasan satu proses/host            | Scale replika 3–4 + load balancer           | Setelah staging scale test  |

## Perintah Audit

```bash
pnpm audit --audit-level high
pnpm lint
pnpm typecheck
pnpm test
pnpm --filter @kad/api exec vitest run tests/security.integration.test.ts \
  tests/observability.test.ts tests/response-cache.test.ts
git grep -n -i -E 'password|secret|token' -- ':!pnpm-lock.yaml' ':!*.test.*'
```

Periksa image container:

```bash
docker run --rm --entrypoint sh kerjain-api:ci -c 'find /app -name ".env*" -o -name "*.pem"'
```

Fixture test di `apps/api/tests/fixtures/saml` hanya untuk test dan tidak masuk image
production (Dockerfile hanya menyalin `dist`).
