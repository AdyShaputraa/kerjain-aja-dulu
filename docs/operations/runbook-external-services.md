# Runbook: SMTP dan Object Storage (S3/MinIO)

## SMTP

Gejala: email verifikasi/reset/undangan/notifikasi tidak terkirim; log
`email.delivery_failed` atau `job_queue.failed` pada queue `email-notifications`.

### Diagnosis

1. Cek kredensial `SMTP_*` dan apakah host/port dapat dijangkau dari container API.
2. Cek log worker email (tanpa alamat penerima lengkap):
   ```bash
   docker logs --since 15m kad-api 2>&1 | grep -i -E 'email|smtp|notification' | tail -n 100
   ```
3. Kirim email uji dari host:
   ```bash
   swaks --server "$SMTP_HOST:$SMTP_PORT" --to test@example.com --from "$SMTP_FROM"
   ```

### Mitigasi

- Kredensial salah/expired → perbarui secret, restart worker.
- Provider membatasi pengiriman → cek kuota/bounce; antrean akan retry.
- Email gagal permanen → job masuk `failed`; jangan retry ribuan kali. Perbaiki
  konfigurasi lalu requeue manual bila perlu.
- Jangan mencatat alamat lengkap, token verifikasi, atau isi email di tiket.

## S3/MinIO

Gejala: upload/download attachment gagal; log `storage.*` error; presigned URL 403.

### Diagnosis

```bash
curl -I "$S3_ENDPOINT"
aws --endpoint-url "$S3_ENDPOINT" s3 ls "s3://$S3_BUCKET" --profile ops
```

- `403` → bucket policy/kredensial.
- `404` → bucket belum dibuat.
- Timeout → network/private endpoint.
- URL kedaluwarsa → minta user mengulang upload/download.

### Mitigasi

- Buat bucket dan set private (`mc anonymous set none`).
- Rotasi kredensial S3, restart API.
- Jangan mengubah object menjadi public sebagai workaround.
- File yatim setelah upload gagal dapat dibersihkan sesuai retensi; jangan hapus
  object yang masih direferensikan `Attachment`.

## Verifikasi

- Kirim email uji dan pastikan diterima.
- Upload lalu download attachment dari UI.
- Cek tidak ada job email/storage yang gagal berulang di dashboard.
