# Runbook: Database

Gejala: `/ready` 503, `kad_dependency_up{dependency="database"}` = 0, query timeout,
error Prisma `P1001`/`P1017`, atau connection pool habis.

## 1. Konfirmasi

```bash
psql "$DATABASE_URL" -c "SELECT 1;"
docker exec kad-postgres pg_isready -U kerjain -d kerjain_aja_dulu
```

Cek koneksi:

```sql
SELECT state, count(*) FROM pg_stat_activity
WHERE datname = 'kerjain_aja_dulu' GROUP BY state;

SELECT count(*) FROM pg_stat_activity
WHERE datname = 'kerjain_aja_dulu';

SHOW max_connections;
```

- `idle in transaction` banyak → aplikasi menahan transaksi; restart proses bermasalah.
- Koneksi mendekati `max_connections` → turunkan `DATABASE_CONNECTION_LIMIT` atau
  tambah PgBouncer/replika baca.

## 2. Mitigasi

| Penyebab              | Tindakan                                                                   |
| --------------------- | -------------------------------------------------------------------------- |
| PostgreSQL mati       | Start container/service; cek disk dan log PostgreSQL.                      |
| Disk penuh            | Hapus WAL/backup lama sesuai kebijakan; jangan hapus file database.        |
| Connection pool habis | Restart API berurutan; turunkan pool per instance.                         |
| Query lambat          | Cek `pg_stat_activity` dan `pg_stat_statements`; batalkan query berbahaya. |
| Lock panjang          | Identifikasi `pg_locks`, minta owner query; terminate hanya bila aman.     |
| Data corrupt          | Hentikan API, restore dari backup terverifikasi (runbook backup).          |

Query yang aman untuk melihat aktivitas:

```sql
SELECT pid, state, wait_event_type, wait_event, now() - query_start AS age, left(query, 120)
FROM pg_stat_activity
WHERE datname = 'kerjain_aja_dulu' AND state <> 'idle'
ORDER BY age DESC;
```

## 3. Restore

Ikuti [backup-restore.md](backup-restore.md). Restore ke database baru, verifikasi
manifest, lalu arahkan API ke database hasil restore. Jangan restore langsung ke
database produksi yang sedang melayani trafik.

## 4. Verifikasi

- `SELECT 1` dan `/ready` sukses.
- `kad_dependency_up{dependency="database"}` = 1.
- Board 500 card terbuka; jumlah card sesuai.
- Tidak ada migration yang tertunda (`prisma migrate status`).

## 5. Pencegahan

- Backup harian + restore drill kuartalan.
- Alert connection usage >80%, disk >80%, dan p95 query.
- Pool total < `max_connections`; sisa untuk admin/migration.
- Index baru diverifikasi dengan `EXPLAIN` (lihat performance-tuning).
