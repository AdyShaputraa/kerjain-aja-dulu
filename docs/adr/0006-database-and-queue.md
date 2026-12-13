# ADR 0006 — PostgreSQL, Prisma, Redis, dan BullMQ

- **Status:** Accepted
- **Tanggal:** 2026-12-13
- **Konteks:** Data relasional, pencarian teks, queue email, rate limit, dan presence harus tersedia untuk MVP open-source.

## Konteks

Domain memiliki relasi kuat (organisasi → project → board → list → card → komentar/label/checklist). Pencarian perlu mendukung Bahasa Indonesia dan Inggris. Email dan job terjadwal tidak boleh memblokir request HTTP.

## Keputusan

- **PostgreSQL 16** sebagai satu-satunya sumber kebenaran.
- **Prisma** untuk schema, migrasi, dan query bertipe. Query pencarian memakai `$queryRaw` dengan `Prisma.sql` parameterized.
- **Full-text search** memakai kolom generated `search_vector` (`simple`), bobot A/B, dan index GIN; bukan `LIKE`.
- **Redis 7** untuk rate limit, queue BullMQ, presence, dan Socket.IO adapter.
- **BullMQ** untuk email notifikasi dengan retry exponential backoff dan idempotency key.
- **Search vector** diperbarui otomatis oleh PostgreSQL, sehingga tidak ada sinkronisasi aplikasi.
- Queue dan presence bersifat best-effort: kegagalan Redis tidak menggagalkan penyimpanan data utama.

## Konsekuensi

**Positif**

- Transaksi ACID untuk operasi lintas tabel (mis. membership + invitation).
- Satu database untuk development dan test; mudah dijalankan dengan Docker Compose.
- Pencarian cukup cepat untuk MVP tanpa search engine eksternal.
- Job email tidak memperlambat request.

**Negatif**

- PostgreSQL menjadi bottleneck dan single point of failure bila tidak di-replikasi.
- `simple` dictionary tidak melakukan stemming bahasa Indonesia; hasil bisa kurang sempurna.
- BullMQ menambah ketergantungan Redis dan membutuhkan observability queue.

**Mitigasi**

- Index dan query snapshot diuji dengan 500 card.
- Retry, deduplikasi, dan marker Redis mencegah email ganda.
- Readiness check melaporkan status PostgreSQL dan Redis tanpa membocorkan connection string.
- Replikasi/backup menjadi bagian dari hardening deployment, bukan MVP.

## Alternatif yang ditolak

- **Elasticsearch/Meilisearch:** operasional ekstra untuk kebutuhan pencarian yang masih kecil.
- **SQLite:** tidak cocok untuk konkurensi, full-text, dan deployment multi-instance.
- **ORM lain:** Prisma memberi migrasi dan tipe yang konsisten dengan TypeScript monorepo.
