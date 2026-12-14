# Runbook: Deploy dan Rollback

Deploy dilakukan dengan image container immutable. CD otomatis berada di luar cakupan;
langkah di bawah dijalankan manual atau lewat pipeline organisasi.

## Sebelum Deploy

1. Pastikan CI hijau (`pnpm lint`, `typecheck`, `test`, `build`).
2. Backup database terbaru terverifikasi.
3. Catat image digest dan commit SHA.
4. Cek migration yang akan berjalan (`prisma migrate status`).
5. Siapkan rollback image sebelumnya dan pastikan kompatibel dengan schema.

## Deploy

```bash
docker pull registry.example.com/kerjain-api:<sha>
docker tag registry.example.com/kerjain-api:<sha> registry.example.com/kerjain-api:current
# rolling restart satu per satu, tunggu /ready 200
docker compose up -d --no-deps api
curl -fsS https://api.example.com/ready
```

Urutan aman:

1. Jalankan migration (jika ada) dengan `prisma migrate deploy` dari job terpisah.
2. Deploy API baru satu replika, cek `/ready` dan smoke test.
3. Lanjutkan replika berikutnya.
4. Deploy web.
5. Pantau dashboard 15 menit (error rate, p95, queue).

## Smoke Test

```bash
curl -fsS https://api.example.com/health
curl -fsS https://api.example.com/ready
curl -fsS -o /dev/null -w '%{http_code}' https://app.example.com/login
```

Login, buka project, buka board, buat card, dan logout.

## Rollback

Rollback bila error rate >5%, p95 >2x baseline, atau fitur kritis gagal setelah deploy.

```bash
docker tag registry.example.com/kerjain-api:<previous-sha> registry.example.com/kerjain-api:current
docker compose up -d --no-deps api
```

- Rollback aplikasi **tidak** otomatis rollback schema. Migration harus backward
  compatible (additive). Bila tidak, gunakan database restore terverifikasi.
- Rollback web dengan image sebelumnya.
- Setelah rollback, cek `/ready`, login, dan board.
- Catat insiden dan buat postmortem.

## Pencegahan

- Migration additive: tambah kolom/table, jangan hapus/rename sebelum kode lama hilang.
- Feature flag untuk perubahan berisiko.
- Deploy di jam kerja dengan monitoring aktif.
- Simpan minimal 2 image terakhir.
