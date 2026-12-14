# Backup dan Restore PostgreSQL

Script ada di `scripts/backup/`:

| File         | Fungsi                                                                |
| ------------ | --------------------------------------------------------------------- |
| `backup.sh`  | `pg_dump` custom format, enkripsi opsional, manifest, retensi.        |
| `restore.sh` | Verifikasi checksum, restore ke database kosong, verifikasi manifest. |
| `verify.sh`  | Membandingkan row count dan checksum ID 10 tabel kunci.               |

## Target

- **RPO**: 24 jam dengan backup harian (turunkan ke 1 jam bila backup per jam).
- **RTO**: 60 menit untuk database di bawah 50 GB; ukur ulang saat restore drill.
- Backup disimpan minimal 14 hari. Sesuaikan dengan kebijakan retensi data organisasi.
- Backup dienkripsi sebelum meninggalkan host database.

## Prasyarat

- PostgreSQL client `pg_dump`, `pg_restore`, dan `psql`. Versi major yang sama dengan
  server direkomendasikan. Script memberi warning bila `pg_dump` berbeda dan
  `restore.sh` menyaring preamble `transaction_timeout` dari client yang lebih baru.
- `openssl` bila backup dienkripsi.
- Direktori backup dengan permission `0700` dan ruang disk minimal 2x ukuran database.
- Passphrase enkripsi disimpan di secret manager, bukan di environment shell atau repository.
  Gunakan `BACKUP_ENCRYPTION_PASSPHRASE_FILE` yang menunjuk file berisi passphrase.

## Backup

```bash
export DATABASE_URL='postgresql://user:password@db.internal:5432/kerjain'
export BACKUP_DIR='/var/backups/kerjain'
export BACKUP_RETENTION_DAYS=14
export BACKUP_ENCRYPTION_PASSPHRASE_FILE='/run/secrets/kad-backup-passphrase'

sh scripts/backup/backup.sh
```

Output:

```text
backup: ok
backup_file=/var/backups/kerjain/kad-20261214T012432Z-7.dump.enc
manifest_file=/var/backups/kerjain/kad-20261214T012432Z-7.dump.manifest
sha256_file=/var/backups/kerjain/kad-20261214T012432Z-7.dump.enc.sha256
```

Setiap backup menghasilkan:

- `.dump` atau `.dump.enc`: dump custom format.
- `.manifest`: `tabel|jumlah_baris|md5(id)` untuk `organizations`, `users`, `memberships`,
  `projects`, `boards`, `lists`, `cards`, `comments`, `notifications`, dan `audit_logs`.
- `.sha256`: checksum file backup.

Script aman dijalankan berulang. Retensi hanya menghapus file dengan prefix `kad-` yang lebih tua
dari `BACKUP_RETENTION_DAYS`. `BACKUP_RETENTION_DAYS=0` menonaktifkan retensi (gunakan hanya untuk
drill atau test).

### Jadwal harian (cron)

```cron
15 2 * * * cd /srv/kerjain && set -a && . /etc/kerjain/backup.env && set +a && sh scripts/backup/backup.sh >> /var/log/kad-backup.log 2>&1
```

Pastikan `backup.env` hanya berisi path secret, bukan passphrase. Batasi permission ke `0600` dan
milik user backup. Salin hasil backup ke object storage dengan versioning dan lifecycle policy.

## Restore Drill

Selalu restore ke database **baru**, bukan database produksi.

```bash
createdb -h db.internal -U kerjain kad_restore_drill_db
export RESTORE_DATABASE_URL='postgresql://user:password@db.internal:5432/kad_restore_drill_db'
export BACKUP_ENCRYPTION_PASSPHRASE_FILE='/run/secrets/kad-backup-passphrase'

sh scripts/backup/restore.sh /var/backups/kerjain/kad-20261214T012432Z-7.dump.enc
```

Script akan:

1. Memeriksa checksum `.sha256`.
2. Menolak target yang sudah berisi tabel kecuali `RESTORE_FORCE=1`.
3. Mendekripsi ke file sementara dengan permission terbatas.
4. Menjalankan `pg_restore --clean --if-exists --no-owner --no-acl`.
5. Membandingkan manifest dan gagal bila ada selisih row count/checksum.

Contoh output sukses:

```text
restore: decrypting backup
restore: restoring into postgresql://.../kad_restore_drill_db
restore: verifying manifest
verify: ok (10 tables)
restore: ok
```

Setelah restore, jalankan smoke test aplikasi terhadap database drill:

```bash
DATABASE_URL="$RESTORE_DATABASE_URL" pnpm --filter @kad/api db:migrate:deploy
DATABASE_URL="$RESTORE_DATABASE_URL" pnpm --filter @kad/api exec tsx scripts/seed.ts --base
```

Untuk production, langkah terakhir adalah mengarahkan instance API sementara ke database drill dan
memeriksa login, daftar project, dan board 500 card.

## Failure Mode

| Gejala                                     | Arti / tindakan                                                                             |
| ------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `pg_dump is required`                      | Install PostgreSQL client yang sesuai di host backup.                                       |
| `pg_dump major ... differs`                | Warning; matching majors is recommended. Restore strips newer-client `transaction_timeout`. |
| `openssl is required`                      | Install OpenSSL atau nonaktifkan enkripsi (tidak disarankan).                               |
| `checksum mismatch`                        | File backup rusak; ambil salinan lain dari object storage.                                  |
| `is not empty`                             | Target restore bukan database kosong. Buat database baru.                                   |
| `verify: row counts ... do not match`      | Restore tidak lengkap atau backup dari waktu berbeda. Jangan promote.                       |
| `BACKUP_ENCRYPTION_PASSPHRASE is required` | Secret file tidak terbaca. Periksa permission dan path.                                     |

## Catatan Keamanan

- Jangan simpan passphrase di repository, command history, atau log. Gunakan `*_FILE`.
- `umask 077` diterapkan script; direktori backup dibuat `0700`.
- Manifest berisi jumlah baris dan checksum, bukan data pribadi.
- Backup database berisi data pengguna. Object storage harus private, terenkripsi, dan memiliki
  audit akses.
- Uji restore minimal setiap kuartal dan setelah perubahan schema besar.

## Menjalankan Test Drill di CI

```bash
RUN_BACKUP_TEST=1 pnpm --filter @kad/api exec vitest run tests/backup-restore.integration.test.ts
```

Test hanya berjalan bila `pg_dump`, `pg_restore`, `psql`, dan `openssl` tersedia.
CI menjalankan langkah ini terpisah setelah suite utama agar tidak ada penulisan
paralel ke database saat manifest dibuat.

## Bukti Drill

| Tanggal          | Backup                                                         | Target             | Hasil                    |
| ---------------- | -------------------------------------------------------------- | ------------------ | ------------------------ |
| 14 Desember 2026 | `kad-20261214T012444Z-7.dump.enc` (16.162 card, 66 organisasi) | `kad_restore_test` | `verify: ok (10 tables)` |

Drill lokal dijalankan dengan image `postgres:16`, passphrase uji, lalu database target dihapus
setelah verifikasi. Ulangi drill di environment staging dengan ukuran data produksi.
