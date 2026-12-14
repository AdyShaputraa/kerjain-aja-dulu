# Performance Tuning

Dokumen ini merangkum bottleneck dari load test 400–1.000 pengguna, perubahan yang
diterapkan, dan cara memverifikasi ulang.

## Ringkasan Perubahan

| Area              | Perubahan                                                                                              |
| ----------------- | ------------------------------------------------------------------------------------------------------ |
| Connection pool   | `DATABASE_CONNECTION_LIMIT` dan `DATABASE_POOL_TIMEOUT` diterapkan ke URL Prisma.                      |
| Index PostgreSQL  | Partial index untuk board snapshot, due date, membership aktif, notifikasi unread, project, dan board. |
| Tenant resolution | Cache membership per `userId`/organization selama `READ_CACHE_SECONDS`.                                |
| Board snapshot    | Cache content list/card di memori per board + filter.                                                  |
| Project list      | Cache daftar project per user, status arsip, dan favorit.                                              |
| List view         | Cache halaman list per user, project, query, dan cursor.                                               |
| HTTP hot reads    | Response cache GET `/projects`, `/boards/:id/snapshot`, `/projects/:id/views/list`.                    |
| Invalidasi        | Mutation event (`card.*`, `list.*`, `board.*`, `project.*`) membersihkan cache response.               |
| Logging           | Load test memakai `LOG_LEVEL=silent`; production tetap `info` dengan redaksi.                          |

## Analisis

`EXPLAIN (ANALYZE)` pada query membership menunjukkan eksekusi ~1ms tetapi planning
~8ms. Pada 400 VU, setiap request melakukan lookup membership, query board, dan query
list/card; pool default dan perulangan query menjadi bottleneck utama.

`board snapshot` 500 card mengembalikan ~175 KB JSON. Mengirim payload ini untuk
setiap request membuat Node dan client sibuk. Response cache menghindari query dan
serialisasi berulang, sedangkan partial index mempercepat query saat cache miss.

## Index

Migrasi `20261214140000_performance_indexes` menambahkan:

- `cards_board_snapshot_idx` — `(board_id, list_id, position)` untuk card aktif non-subtask.
- `cards_board_due_active_idx` — `(board_id, due_date)` untuk list/calendar aktif.
- `memberships_user_active_idx` — lookup tenant aktif.
- `notifications_user_unread_idx` — unread count dan notification center.
- `projects_org_active_created_idx` — daftar project aktif terbaru.
- `boards_project_active_created_idx` — daftar board aktif.

Prisma tidak memodelkan partial index; index dibuat lewat SQL migrasi dan diverifikasi
oleh `apps/api/tests/performance.integration.test.ts`.

## Konfigurasi

```bash
DATABASE_CONNECTION_LIMIT=20     # per API instance; total < PostgreSQL max_connections
DATABASE_POOL_TIMEOUT=10
READ_CACHE_SECONDS=5             # 2-10 detik; 0 mematikan cache
```

Hitung total koneksi: `jumlah_replika × DATABASE_CONNECTION_LIMIT < max_connections`
(sisakan untuk migration, admin, dan monitoring). Contoh 3 replika × 20 = 60 dari 100.

Untuk beban 1.000 pengguna, jalankan beberapa replika API di belakang load balancer.
Socket.IO polling memerlukan sticky session; gunakan WebSocket-only atau sticky
session di load balancer. Redis adapter sudah aktif sehingga broadcast antar worker
bekerja.

## Hasil

Angka lengkap ada di `load-test/README.md`. Ringkasan 400 VU setelah tuning:

| Metrik              | Sebelum | Sesudah |
| ------------------- | ------- | ------- |
| Throughput          | 117/s   | 472/s   |
| projects p95        | 2.32s   | 227ms   |
| browse snapshot p95 | 4.24s   | 226ms   |
| views list p95      | 4.13s   | 221ms   |
| board 500 p95       | 4.24s   | 263ms   |
| Error rate          | 0%      | 0%      |

1.000 VU: error rate 0%, throughput 212/s, p95 latency di atas target single-process.
Gunakan 3–4 replika untuk mempertahankan p95 pada beban tersebut.

## Trade-off dan Risiko

- `READ_CACHE_SECONDS` membuat data bisa tertinggal maksimal selama TTL. Mutation pada
  instance yang sama membersihkan response cache; instance lain baru melihat perubahan
  setelah TTL. Gunakan 2–5 detik untuk data kolaboratif atau invalidasi Redis pub/sub.
- Cache membership juga mengikuti TTL; perubahan role/penghapusan anggota dapat
  memerlukan waktu hingga TTL untuk berlaku. Jangan set TTL panjang untuk organisasi
  yang sering mengubah akses.
- Response cache disimpan per proses; memori dibatasi 100 entry dan 175KB per entry
  untuk board besar. Pantau RSS Node.
- Partial index menambah biaya tulis kecil. Ukur kembali write throughput setelah
  perubahan schema.

## Verifikasi

```bash
pnpm --filter @kad/api exec vitest run tests/performance.integration.test.ts
pnpm --filter @kad/api test
pnpm --filter @kad/web test
```

Load test:

```bash
pnpm --filter @kad/api db:seed
# jalankan API dengan DATABASE_CONNECTION_LIMIT dan READ_CACHE_SECONDS
BASE_URL=http://localhost:4000 USERS=400 BOARD_USERS=5 k6 run load-test/k6/read.js
```

Bila p95 kembali memburuk, periksa dashboard Grafana: error rate, p95 per route,
queue depth, dan `kad_dependency_up`. Bandingkan sebelum/sesudah deploy dan lihat
`EXPLAIN` query board snapshot.
