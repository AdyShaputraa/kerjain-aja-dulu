# ADR 0002 — Modular Monolith untuk API

- **Status:** Accepted
- **Tanggal:** 2026-12-13
- **Konteks:** Domain project management saling terkait erat, tetapi harus tetap bisa dipecah bila skala tim bertambah.

## Konteks

Project, board, list, card, komentar, lampiran, notifikasi, dan realtime saling membutuhkan transaksi dan event yang konsisten. Microservice sejak awal akan menambah distributed transaction, deployment, dan observability yang belum dibutuhkan MVP.

## Keputusan

API adalah **modular monolith** berbasis Express:

- Setiap domain berada di `apps/api/src/modules/<modul>` dengan route, controller, service, repository, dan contract.
- Batas modul ditegakkan `eslint-plugin-boundaries`, bukan hanya konvensi.
- Hanya `*.repository.ts` yang boleh mengimpor Prisma.
- Service berkomunikasi lewat service/API publik modul lain, bukan repository modul lain.
- `tenancy` diperlakukan sebagai shared kernel.
- Satu proses API melayani HTTP dan Socket.IO.

## Konsekuensi

**Positif**

- Transaksi database tetap lokal dan sederhana.
- Refactor batas modul bisa dilakukan tanpa deployment terpisah.
- Debugging dan tracing satu proses lebih mudah.
- Tim kecil bisa bergerak cepat.

**Negatif**

- Satu kegagalan proses memengaruhi seluruh domain.
- Batas modul bisa tergerus bila lint tidak dijalankan.
- Scaling dilakukan per instance API, bukan per domain.

**Mitigasi**

- Event domain disiapkan sejak awal sehingga pemecahan service nanti tidak mengubah kontrak.
- Test boundaries memastikan aturan tidak hanya dokumentasi.
- Readiness, health check, dan graceful shutdown disiapkan untuk deployment multi-instance.

## Alternatif yang ditolak

- **Microservices per domain:** biaya operasional tinggi, transaksi lintas service rumit, dan belum ada kebutuhan skala.
- **Layered monolith tanpa modul:** cepat di awal, tetapi sulit dirawat saat domain bertambah.
