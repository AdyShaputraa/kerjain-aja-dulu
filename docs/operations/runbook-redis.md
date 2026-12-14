# Runbook: Redis

Gejala: `/ready` 503, login/refresh gagal karena rate limiter, queue tidak berjalan,
Socket.IO broadcast tidak sampai, atau `kad_dependency_up{dependency="redis"}` = 0.

Redis dipakai untuk rate limit, refresh/CSRF pendukung, queue BullMQ, Socket.IO
adapter, presence, dan cache. API tetap bisa melayani sebagian request bila cache
gagal, tetapi rate limit dan queue memerlukan Redis.

## 1. Konfirmasi

```bash
redis-cli -u "$REDIS_URL" ping
docker exec kad-redis redis-cli ping
docker exec kad-redis redis-cli INFO memory | head
```

## 2. Mitigasi

| Penyebab                | Tindakan                                                                          |
| ----------------------- | --------------------------------------------------------------------------------- |
| Redis mati              | Start service/container; cek disk dan memory.                                     |
| Memory penuh / eviction | Naikkan memory atau set `maxmemory-policy noeviction` untuk queue; cek key besar. |
| Queue macet             | Lihat runbook queue; restart worker setelah Redis sehat.                          |
| Rate limit error        | Pastikan Redis reachable; jangan mematikan rate limit di production.              |
| AOF corrupt (jarang)    | Hentikan Redis, backup file, jalankan `redis-check-aof --fix` sesuai prosedur.    |

Jangan menjalankan `FLUSHALL` di production. Untuk key cache yang rusak, hapus hanya
prefix `kad:cache:*` setelah konfirmasi.

## 3. Setelah Redis Pulih

1. Restart worker/API jika koneksi tidak reconnect otomatis.
2. Cek queue depth dan job failures di Grafana.
3. Cek login, refresh, Socket.IO, dan notifikasi.
4. Pastikan tidak ada job yang hilang; BullMQ akan retry job yang masih tersimpan.

## 4. Verifikasi

```bash
curl -fsS https://api.example.com/ready
redis-cli -u "$REDIS_URL" ping
```

- `kad_dependency_up{dependency="redis"}` = 1.
- `redis-cli info keyspace` menunjukkan database yang diharapkan.
- Queue depth turun kembali.
