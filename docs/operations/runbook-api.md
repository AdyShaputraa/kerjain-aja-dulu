# Runbook: API Down / Error Tinggi

Gejala: `/health` gagal, `/ready` 503, error rate 5xx naik, atau pengguna tidak bisa
membuka aplikasi.

## 1. Konfirmasi

```bash
curl -i https://api.example.com/health
curl -i https://api.example.com/ready
curl -i https://api.example.com/api/v1/ping
```

- `/health` 200 tetapi `/ready` 503 → dependency (database/Redis) bermasalah.
- Keduanya gagal → proses API mati, container restart loop, atau load balancer salah.
- 200 tetapi UI gagal → cek `APP_URL`, CORS, cookie domain, atau web deployment.

## 2. Triage Cepat

1. Cek dashboard Grafana: request rate, error rate, p95, `kad_dependency_up`.
2. Cek Sentry untuk error baru dan release terakhir.
3. Cek log container API (15 menit terakhir), tanpa menyalin token/PII ke tiket:

```bash
docker logs --since 15m kad-api 2>&1 | tail -n 200
```

4. Cek status database dan Redis (lihat runbook masing-masing).
5. Bila error mulai tepat setelah deploy, siapkan rollback (runbook deploy).

## 3. Mitigasi

| Penyebab                    | Tindakan                                                               |
| --------------------------- | ---------------------------------------------------------------------- |
| Container mati/restart loop | Cek disk/memory, env wajib, migration; restart setelah penyebab jelas. |
| DB/Redis down               | Ikuti runbook dependency; API akan 503 sampai dependency pulih.        |
| Error setelah deploy        | Rollback image sebelumnya; jangan menambal di production.              |
| Lonjakan trafik             | Scale replika API; pastikan pool total < `max_connections`.            |
| Rate limit terlalu ketat    | Naikkan bucket login/refresh sementara lewat konfigurasi terversion.   |
| Disk penuh (log/backup)     | Bersihkan artifact lama; cek retensi backup dan log driver.            |

Setelah mitigasi:

```bash
curl -fsS https://api.example.com/ready
```

## 4. Verifikasi

- `/ready` 200 dan dependency `up`.
- Error rate kembali < 1%.
- Login, buka project, buka board, dan buat card berhasil.
- Tidak ada antrean job yang menumpuk.

## 5. Setelah Insiden

- Catat timeline, dampak, dan penyebab di postmortem.
- Tambahkan alert/test bila penyebab tidak terdeteksi.
- Tindak lanjut action item dengan owner dan tenggat.
