# Production Readiness Checklist

Checklist go-live. Setiap item wajib `✅` dengan bukti (link PR, screenshot, output
perintah, atau tiket) atau `⚠️` dengan pengecualian tertulis dan owner.

## 1. Konfigurasi dan Secret

| Item                                                                        | Status | Bukti / catatan                                       |
| --------------------------------------------------------------------------- | ------ | ----------------------------------------------------- |
| `NODE_ENV=production`                                                       | ⬜     |                                                       |
| `APP_URL` dan `API_PUBLIC_URL` HTTPS                                        | ⬜     | `pnpm --filter @kad/api start` gagal bila bukan HTTPS |
| `CORS_ORIGIN` hanya origin produksi                                         | ⬜     |                                                       |
| `COOKIE_DOMAIN` benar untuk web/API                                         | ⬜     |                                                       |
| `TRUST_PROXY_HOPS` sesuai load balancer                                     | ⬜     |                                                       |
| `JWT_ACCESS_SECRET`/`JWT_REFRESH_SECRET` acak, berbeda, dari secret manager | ⬜     |                                                       |
| `SSO_ENCRYPTION_KEY` dan `TWO_FACTOR_ENCRYPTION_KEY` dari secret manager    | ⬜     |                                                       |
| `METRICS_TOKEN` ≥ 24 karakter                                               | ⬜     |                                                       |
| `SENTRY_DSN`, `SENTRY_RELEASE`, `SENTRY_TRACES_SAMPLE_RATE`                 | ⬜     |                                                       |
| `DATABASE_CONNECTION_LIMIT` × replika < `max_connections`                   | ⬜     |                                                       |
| `READ_CACHE_SECONDS` 2–10 (atau 0 dengan alasan)                            | ⬜     |                                                       |
| Tidak ada secret di repository, image, atau log                             | ⬜     | `git grep -i` + audit image                           |

## 2. Jaringan dan TLS

| Item                                                      | Status | Bukti  |
| --------------------------------------------------------- | ------ | ------ |
| TLS terminating proxy dengan sertifikat valid             | ⬜     |        |
| HTTP dialihkan ke HTTPS                                   | ⬜     |        |
| HSTS aktif                                                | ⬜     | Helmet |
| Firewall hanya membuka 443 ke publik; DB/Redis private    | ⬜     |        |
| PostgreSQL/Redis tidak menggunakan kredensial default     | ⬜     |        |
| Redis production memakai `rediss://` atau private network | ⬜     |        |
| S3 bucket private, enkripsi at-rest, lifecycle            | ⬜     |        |

## 3. Autentikasi dan Otorisasi

| Item                                                | Status | Bukti                         |
| --------------------------------------------------- | ------ | ----------------------------- |
| Cookie refresh `HttpOnly`, `Secure`, `SameSite=Lax` | ⬜     |                               |
| CSRF aktif untuk refresh/logout                     | ⬜     |                               |
| Rate limit login/register/reset/refresh             | ⬜     |                               |
| 2FA owner aktif sebelum SSO enforcement             | ⬜     |                               |
| SSO dikonfigurasi dan diuji di staging              | ⬜     |                               |
| Break-glass owner diuji (password + 2FA)            | ⬜     |                               |
| RBAC dan tenant isolation lolos test                | ⬜     | `pnpm --filter @kad/api test` |
| Tidak ada akun demo/seed di production              | ⬜     |                               |

## 4. Database dan Data

| Item                                                   | Status | Bukti                               |
| ------------------------------------------------------ | ------ | ----------------------------------- |
| Migration terbaru diterapkan (`prisma migrate deploy`) | ⬜     |                                     |
| Backup harian + enkripsi + retensi 14 hari             | ⬜     | `scripts/backup/backup.sh`          |
| Restore drill berhasil dan manifest cocok              | ⬜     | `docs/operations/backup-restore.md` |
| Backup disalin ke object storage private               | ⬜     |                                     |
| Retensi data organisasi sesuai kebijakan               | ⬜     | `organization_retention`            |
| Akses DB memakai akun least privilege + audit          | ⬜     |                                     |

## 5. Observability

| Item                                        | Status | Bukti                                      |
| ------------------------------------------- | ------ | ------------------------------------------ |
| `/api/v1/metrics` aktif dan token benar     | ⬜     | `curl` output                              |
| Prometheus target `UP`                      | ⬜     |                                            |
| Dashboard Grafana termuat                   | ⬜     | Screenshot                                 |
| Sentry alert plan diterapkan                | ⬜     | `pnpm --filter @kad/api obs:sentry-alerts` |
| Alert routing (email/Slack/PagerDuty) diuji | ⬜     | Screenshot/test alert                      |
| Log retention dan akses log diatur          | ⬜     |                                            |
| Sentry scrub dan log redaction diuji        | ⬜     | `pnpm --filter @kad/api test`              |

## 6. Performance dan Kapasitas

| Item                                     | Status | Bukti                             |
| ---------------------------------------- | ------ | --------------------------------- |
| Load test 400 pengguna memenuhi target   | ⬜     | `load-test/README.md`             |
| Error rate 1.000 pengguna < 1%           | ⬜     |                                   |
| Jumlah replika API dan pool DB dihitung  | ⬜     |                                   |
| Partial index performance terpasang      | ⬜     | `performance.integration.test.ts` |
| Kapasitas disk untuk log/backup/WAL      | ⬜     |                                   |
| Alert p95, error rate, queue depth aktif | ⬜     |                                   |

## 7. Operasi

| Item                                                 | Status | Bukti                  |
| ---------------------------------------------------- | ------ | ---------------------- |
| Runbook API/DB/Redis/SMTP-S3/queue/rollback tersedia | ⬜     | `docs/operations/`     |
| Kontak escalation nyata                              | ⬜     |                        |
| Image rollback sebelumnya tersedia                   | ⬜     |                        |
| Prosedur deploy dan smoke test diuji                 | ⬜     |                        |
| Tabletop exercise dilakukan                          | ⬜     | `tabletop-exercise.md` |
| Status page/komunikasi insiden disiapkan             | ⬜     |                        |
| On-call (jam kerja) ditetapkan                       | ⬜     |                        |

## 8. Keamanan

| Item                                           | Status | Bukti                                  |
| ---------------------------------------------- | ------ | -------------------------------------- |
| ASVS review ditutup atau risiko diterima       | ⬜     | `docs/security/asvs-level-2-review.md` |
| `pnpm audit --audit-level high` bersih         | ⬜     |                                        |
| Security headers aktif                         | ⬜     | Helmet + test                          |
| Error response tidak membocorkan secret/PII    | ⬜     | Test negatif                           |
| SSRF URL validation dan metrics auth diuji     | ⬜     | Test                                   |
| SPF/DKIM/DMARC email pengirim                  | ⬜     |                                        |
| Backup dan secret manager memiliki audit akses | ⬜     |                                        |

## Sign-off

| Peran          | Nama | Tanggal | Keputusan  |
| -------------- | ---- | ------- | ---------- |
| Platform owner |      |         | Go / No-go |
| Security owner |      |         | Go / No-go |
| Product owner  |      |         | Go / No-go |

Go-live hanya jika tidak ada item **wajib** yang belum ✅. Pengecualian harus
mencantumkan risiko, mitigasi, owner, dan tanggal peninjauan.
