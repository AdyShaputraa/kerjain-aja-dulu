# Runbook: Queue dan Job Backlog

Queue BullMQ: `email-notifications`, `automation-runs`, `privacy-jobs`,
`report-snapshots`. Gejala: `kad_queue_depth` naik terus, job failures meningkat,
email/automation/report terlambat.

## 1. Diagnosis

```bash
redis-cli -u "$REDIS_URL" --scan --pattern 'bull:*:wait' | head
curl -fsS -H "Authorization: Bearer $METRICS_TOKEN" https://api.example.com/api/v1/metrics \
  | grep 'kad_queue_'
```

- Depth tinggi tetapi failures 0 → worker kurang/lambat; tambah worker atau scale API.
- Failures tinggi → cek log `job_queue.failed`; error biasanya pada handler.
- Redis memory penuh → lihat runbook Redis.
- Automation run gagal → cek data rule/action dan akses project.

## 2. Mitigasi

| Penyebab                      | Tindakan                                                         |
| ----------------------------- | ---------------------------------------------------------------- |
| Worker mati                   | Restart worker/API; pastikan `NODE_ENV` dan `REDIS_URL` benar.   |
| Job lambat                    | Naikkan concurrency worker atau jumlah replika.                  |
| Job poison/retry terus        | Hentikan enqueue, perbaiki handler/data, lalu requeue.           |
| Email provider down           | Biarkan retry dengan backoff; pantau kuota.                      |
| Automation loop               | Nonaktifkan rule terkait, periksa trigger/action.                |
| Privacy export/deletion macet | Cek storage dan worker privacy; jangan hapus data secara manual. |

Jangan menghapus key `bull:*` secara manual di production; gunakan BullMQ API atau
dashboard queue untuk retry/remove.

## 3. Verifikasi

- `kad_queue_depth` kembali mendekati 0.
- `kad_queue_failures_total` tidak bertambah.
- Email uji, automation uji, dan export privacy berhasil.
- Tidak ada job `failed` baru selama 15 menit.

## 4. Pencegahan

- Alert depth >1.000 selama 10 menit dan failures >5/10 menit.
- Batasi retry dan gunakan exponential backoff (sudah default 4 attempts).
- Pisahkan worker dari API bila beban tinggi (deployment worker terpisah).
