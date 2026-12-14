# Prosedur Insiden dan Postmortem

## Alur Insiden

1. **Deteksi** — alert Sentry/Grafana, laporan pengguna, atau health check.
2. **Deklarasi** — tentukan severity (P1–P4) dan buka channel insiden.
3. **Triage** — cek dashboard, Sentry, log, dan dependency.
4. **Mitigasi** — rollback/scale/restart/restore sesuai runbook.
5. **Komunikasi** — update status ke stakeholder setiap 30 menit untuk P1.
6. **Resolusi** — pastikan metrik normal dan fitur utama berfungsi.
7. **Postmortem** — dalam 5 hari kerja untuk P1/P2.

## Peran

| Peran         | Tanggung jawab                                 |
| ------------- | ---------------------------------------------- |
| Incident lead | Koordinasi, keputusan mitigasi, komunikasi.    |
| Ops/DBA       | Menjalankan perintah database/Redis/container. |
| Comms         | Update stakeholder dan status page.            |
| Scribe        | Timeline, keputusan, action item.              |

Satu orang boleh merangkap peran pada tim kecil. Jangan melakukan perubahan besar
tanpa persetujuan incident lead.

## Template Postmortem

Simpan di `docs/operations/postmortems/YYYY-MM-DD-<slug>.md` (folder dibuat saat
insiden pertama; jangan commit data pribadi/secret).

```markdown
# Postmortem: <judul>

- Tanggal:
- Severity:
- Durasi dampak:
- Incident lead:
- Layanan terdampak:

## Ringkasan

## Timeline (WIB)

| Waktu | Kejadian | Aksi |
| ----- | -------- | ---- |

## Dampak

- Pengguna/organisasi terdampak:
- Data hilang/bocor: ya/tidak (jelaskan)
- Error rate / p95:

## Akar Masalah

## Deteksi

- Alert yang bekerja:
- Alert yang terlambat/tidak ada:

## Mitigasi

## Tindakan Pencegahan

| Action | Owner | Tenggat | Status |
| ------ | ----- | ------- | ------ |

## Pelajaran

## Tautan

- Sentry issue:
- Grafana timeframe:
- PR/commit:
```

## Aturan Data

- Jangan menyalin token, cookie, password, isi email, atau data pribadi ke postmortem.
- Gunakan ID internal, bukan email/nama pengguna.
- Lampiran screenshot harus disanitasi.
