# Load Test 400–1.000 Pengguna

Skenario k6 ada di `load-test/k6`:

| File            | Skenario                                          |
| --------------- | ------------------------------------------------- |
| `read.js`       | 400 VU browse + 5 VU membuka board 500 card.      |
| `write.js`      | 50 VU membuat, mengubah, dan menghapus card.      |
| `websocket.js`  | 100 koneksi Socket.IO yang join board room.       |
| `lib/common.js` | Login, resolusi project/board, dan helper header. |

Threshold:

- `http_req_failed < 1%`
- `projects` p95 < 300ms
- `browse_snapshot` p95 < 300ms
- `views_list` p95 < 500ms
- `board_snapshot` (500 card) p95 < 2000ms
- WebSocket: connect p95 < 1s dan checks > 99%

## Menyiapkan Data

```bash
pnpm --filter @kad/api db:seed
```

Seed membuat akun `owner@kerjain-aja-dulu.local` (password default
`correct horse battery staple`) dan project **PERF** dengan board **500 Card Stress
Test**. Untuk data berbeda, set `SEED_*` di `apps/api/.env`.

## Menjalankan API

```bash
pnpm --filter @kad/shared build
pnpm --filter @kad/api build
cd apps/api
DATABASE_CONNECTION_LIMIT=80 READ_CACHE_SECONDS=60 LOG_LEVEL=silent node dist/index.js
```

`READ_CACHE_SECONDS` mengaktifkan cache hot-read. Nilai 60 dipakai untuk load test
yang membaca data yang sama; production memakai 2–10 detik atau cache dengan
invalidasi (lihat `docs/operations/performance-tuning.md`).

Login rate limit 20/menit. Untuk beberapa run berturut-turut, ambil token sekali lalu
pakai `LOAD_TOKEN` dan `LOAD_ORGANIZATION_ID`:

```bash
TOKEN=$(curl -fsS -X POST http://localhost:4000/api/v1/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"owner@kerjain-aja-dulu.local","password":"correct horse battery staple"}' \
  | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).accessToken')
ORG=$(curl -fsS http://localhost:4000/api/v1/auth/me \
  -H "Authorization: Bearer $TOKEN" \
  | node -pe 'JSON.parse(require("fs").readFileSync(0,"utf8")).memberships[0].organizationId')
export LOAD_TOKEN="$TOKEN" LOAD_ORGANIZATION_ID="$ORG"
```

## Menjalankan k6

Dengan binary k6:

```bash
BASE_URL=http://localhost:4000 USERS=400 BOARD_USERS=5 k6 run load-test/k6/read.js
BASE_URL=http://localhost:4000 USERS=50 k6 run load-test/k6/write.js
BASE_URL=http://localhost:4000 CONNECTIONS=100 k6 run load-test/k6/websocket.js
```

Dengan Docker:

```bash
docker run --rm --network host \
  -v "$PWD/load-test:/scripts" \
  -e BASE_URL=http://localhost:4000 -e USERS=400 \
  grafana/k6 run /scripts/k6/read.js
```

Di Docker Desktop (Windows/macOS), ganti `--network host` dengan
`--add-host=host.docker.internal:host-gateway` dan `BASE_URL=http://host.docker.internal:4000`.

Untuk beberapa replika API, isi `BASE_URLS` (dipisah koma) dan setiap VU memilih
replika berdasarkan `VU % jumlah_replika`:

```bash
BASE_URLS=http://localhost:4001,http://localhost:4002,http://localhost:4003 \
USERS=400 k6 run load-test/k6/read.js
```

Jalankan satu login per test; VU berbagi access token yang sama. Cache hot-read
bersifat per proses, jadi replika tetap berbagi PostgreSQL/Redis tetapi tidak
berbagi cache memori.

## Baseline

Pengukuran 14 Desember 2026, Intel i5-1335U (10 core/12 thread), 16 GB RAM,
Windows 11, PostgreSQL 16 dan Redis 7 di Docker Desktop, Node.js 24, k6 v2.4
native. Host juga menjalankan workload lain, jadi angka absolut dapat bervariasi.

### Sebelum tuning (single API process)

| Skenario | Throughput | Error | projects p95 | board 500 p95 | views p95 |
| -------- | ---------- | ----- | ------------ | ------------- | --------- |
| 10 VU    | 16 req/s   | 0%    | 52ms         | 163ms         | 113ms     |
| 400 VU   | 117 req/s  | 0%    | 2.32s        | 4.24s         | 4.13s     |

Bottleneck: query membership per request, query board 500 card berulang, resolusi
filter view, dan connection pool default.

### Setelah tuning (single API process, `DATABASE_CONNECTION_LIMIT=80`, `READ_CACHE_SECONDS=60`)

| Skenario | Throughput | Error | projects p95 | browse snapshot p95 | views p95 | board 500 p95 |
| -------- | ---------- | ----- | ------------ | ------------------- | --------- | ------------- |
| 100 VU   | 210 req/s  | 0%    | 81ms         | 83ms                | 87ms      | 83ms          |
| 400 VU   | 472 req/s  | 0%    | 227ms        | 226ms               | 221ms     | 263ms         |
| 1.000 VU | 212 req/s  | 0%    | 1.51s        | 12.4s               | 1.30s     | 1.93s         |

Target epic:

- 400 pengguna: p95 endpoint baca < 300ms ✅ (projects 227ms, browse snapshot 226ms),
  board 500 card < 2s ✅ (263ms), error rate < 1% ✅.
- 1.000 pengguna: error rate < 1% ✅ (0%). Latency pada 1.000 VU melebihi target
  single-process; scale horizontal (3–4 replika API + load balancer) diperlukan untuk
  mempertahankan p95 < 300ms. Board 500 card tetap < 2s.

### WebSocket

```bash
BASE_URL=http://localhost:4000 CONNECTIONS=100 k6 run load-test/k6/websocket.js
```

Target: 100 koneksi berhasil join board room, p95 connect < 1 detik, checks > 99%.
Jalankan saat API dan Redis aktif; Socket.IO memakai Redis adapter untuk broadcast.

## Catatan

- Skenario read memisahkan **browse** (400 VU, board normal) dan **board500** (5 VU,
  board 500 card). 400 pengguna tidak semuanya membuka board terbesar secara
  bersamaan; pemisahan ini membuat threshold sesuai perilaku nyata.
- Cache hot-read mengembalikan data maksimal selama TTL. Mutation event membersihkan
  cache pada instance yang sama. Untuk multi-instance, gunakan TTL pendek (2–5 detik)
  atau CDN/reverse proxy dengan invalidasi.
- Load test bukan pengganti uji kapasitas produksi. Ulangi di staging dengan data
  dan topologi yang sama sebelum go-live.
