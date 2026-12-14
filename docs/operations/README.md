# Operasi dan Insiden

Dokumen operasi untuk deployment produksi Kerjain Aja Dulu.

## Indeks

- [Runbook API](runbook-api.md)
- [Runbook database](runbook-database.md)
- [Runbook Redis](runbook-redis.md)
- [Runbook layanan eksternal](runbook-external-services.md)
- [Runbook queue dan job](runbook-queue.md)
- [Runbook deploy dan rollback](runbook-deploy-rollback.md)
- [Backup dan restore](backup-restore.md)
- [Performance tuning](performance-tuning.md)
- [Prosedur insiden dan postmortem](incident-response.md)
- [Tabletop exercise](tabletop-exercise.md)
- [Production readiness checklist](production-checklist.md)
- [Observability dan alerting](../observability/README.md)
- [Hardening produksi](../security/production-hardening.md)

## Tingkat Keparahan

| Level | Definisi                                                   | Target respons    |
| ----- | ---------------------------------------------------------- | ----------------- |
| P1    | Layanan tidak tersedia, data loss, atau kebocoran keamanan | 15 menit          |
| P2    | Fitur utama terganggu, error rate tinggi, latensi parah    | 1 jam (jam kerja) |
| P3    | Degradasi minor, satu fitur/daemon, workaround tersedia    | 1 hari kerja      |
| P4    | Kosmetik atau permintaan perubahan                         | Backlog           |

## Kontak Escalation

Ganti placeholder di bawah saat go-live. Jangan simpan nomor pribadi di repository
publik; simpan di secret manager atau halaman internal.

| Peran            | Kontak                           | Escalation |
| ---------------- | -------------------------------- | ---------- |
| On-call engineer | `#oncall` / `oncall@example.com` | P1         |
| Database owner   | `dba@example.com`                | P1 DB      |
| Platform owner   | `platform@example.com`           | P1/P2      |
| Security owner   | `security@example.com`           | Kebocoran  |
| Product owner    | `product@example.com`            | Komunikasi |

## Prinsip

1. **Utamakan mitigasi**: pulihkan layanan dulu, analisis akar masalah setelah stabil.
2. **Jangan menambah perubahan besar saat insiden**. Rollback lebih aman daripada hotfix.
3. **Catat waktu dan keputusan** di channel insiden.
4. **Jangan menyalin secret, token, atau data pribadi** ke tiket/chat/log.
5. Setiap P1/P2 memiliki postmortem dalam 5 hari kerja.

## Akses Darurat

- Break-glass aplikasi: Owner login password + 2FA saat SSO enforcement aktif.
- Akses database: gunakan akun operasi dengan audit, bukan akun aplikasi.
- Semua tindakan darurat dicatat di `AuditLog` aplikasi atau change log operasi.
