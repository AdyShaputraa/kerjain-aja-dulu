# ADR 0005 — Realtime dengan Socket.IO dan Redis Adapter

- **Status:** Accepted
- **Tanggal:** 2026-12-13
- **Konteks:** Beberapa pengguna dapat membuka board yang sama dan mengharapkan perubahan muncul tanpa refresh.

## Konteks

Polling setiap beberapa detik membebani API dan terlambat. WebSocket memberi pembaruan langsung, tetapi perlu autentikasi, otorisasi per board, reconnection, dan dukungan multi-instance.

## Keputusan

- Gunakan **Socket.IO** pada HTTP server yang sama, path `/socket.io`.
- Handshake memakai access token + `organizationId`; token diverifikasi ulang oleh tenant service.
- `board.join` memeriksa membership dan izin `content:read` pada project board.
- Broadcast memakai envelope `{ id, type, boardId, entityId, version, payload }`; envelope tidak membawa isi entity.
- Presence disimpan di Redis hash dengan TTL dan heartbeat; fallback in-memory bila Redis tidak tersedia.
- `@socket.io/redis-adapter` menyebarkan event antar instance API.
- Client melakukan reconnect exponential backoff, resync snapshot, deduplikasi event berdasarkan id+version, dan polling fallback bila koneksi tidak pulih dalam 10 detik.
- `auth.expired` dikirim tepat saat access token kedaluwarsa agar client me-refresh dan reconnect.

## Konsekuensi

**Positif**

- Board terasa hidup tanpa polling agresif.
- Otorisasi tetap di server; client hanya menerima event dari room yang diizinkan.
- Multi-instance didukung tanpa sticky session untuk event (Socket.IO masih memerlukan sticky session di load balancer untuk polling transport).

**Negatif**

- Menambah kompleksitas koneksi, presence, dan cleanup.
- Event realtime bukan pengganti sumber kebenaran; snapshot tetap authoritative.
- Redis menjadi dependency untuk presence lintas instance.

**Mitigasi**

- Snapshot + ETag tetap menjadi fallback.
- Smoke test 100 koneksi dan test multi-client ada di CI.
- Presence TTL mencegah data basi.

## Alternatif yang ditolak

- **Polling saja:** sederhana, tetapi boros dan lambat untuk kolaborasi.
- **SSE:** cukup untuk server → client, tetapi tidak memberi presence/ack dua arah dengan mudah.
- **WebSocket mentah:** harus membangun ulang reconnect, room, dan adapter.
