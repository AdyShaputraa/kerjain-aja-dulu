# Architecture Decision Records

ADR mencatat keputusan arsitektur yang mahal untuk diubah dan alasan di baliknya. Format mengikuti [MADR](https://adr.github.io/madr/) ringkas: konteks, keputusan, konsekuensi, dan alternatif.

| Nomor | Keputusan                                      | Status   |
| ----- | ---------------------------------------------- | -------- |
| 0001  | Monorepo dengan pnpm workspace dan Turborepo   | Accepted |
| 0002  | Modular monolith untuk API                     | Accepted |
| 0003  | Fractional indexing untuk urutan list dan card | Accepted |
| 0004  | Access token + refresh rotation untuk sesi     | Accepted |
| 0005  | Realtime dengan Socket.IO dan Redis adapter    | Accepted |
| 0006  | PostgreSQL + Prisma, Redis, dan BullMQ         | Accepted |

## Kapan menambah ADR

Tambahkan ADR baru bila perubahan menyentuh:

- batas modul atau pembagian service,
- model data inti, indexing, atau migrasi yang tidak reversibel,
- mekanisme auth/session/otorisasi,
- transport realtime atau queue,
- dependency infrastruktur baru,
- strategi testing atau deployment yang mengubah cara kerja tim.

Jangan mengubah ADR lama selain status dan catatan supersede. Buat ADR baru yang merujuk ADR lama.
