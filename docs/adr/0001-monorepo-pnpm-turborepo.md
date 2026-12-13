# ADR 0001 — Monorepo dengan pnpm workspace dan Turborepo

- **Status:** Accepted
- **Tanggal:** 2026-12-13
- **Konteks:** MVP memiliki API, web, dan paket bersama (config, shared, UI) yang berubah bersamaan.

## Konteks

Perubahan kontrak API sering harus disertai perubahan tipe dan komponen web dalam satu PR. Memisahkan repository menambah overhead sinkronisasi versi dan memperlambat review.

## Keputusan

Gunakan satu repository dengan pnpm workspace:

- `apps/api`, `apps/web`, dan `apps/e2e` adalah aplikasi.
- `packages/config`, `packages/shared`, dan `packages/ui` adalah paket internal.
- Turborepo mengatur task `build`, `lint`, `typecheck`, `test`, dan `clean`.
- Workspace memakai `workspace:*` dan katalog versi untuk TypeScript/Node types.
- Lockfile tunggal (`pnpm-lock.yaml`) dan satu versi Node dari `.nvmrc`.

## Konsekuensi

**Positif**

- Perubahan lintas layer bisa di-review dan di-merge atomik.
- Tipe dan schema bersama tidak perlu dipublikasikan ke registry.
- Cache Turbo mempercepat lint/test/build.
- Satu CI pipeline untuk seluruh produk.

**Negatif**

- CI harus membangun paket bersama sebelum aplikasi.
- Semua kontributor wajib memakai pnpm.
- Boundary antar package perlu disiplin; tanpa aturan, import bisa sembarangan.

**Mitigasi**

- `pnpm build` dijalankan sekali setelah install.
- ESLint boundaries membatasi import di API.
- `packages/ui` dan `packages/shared` hanya mengekspor API publik yang disengaja.

## Alternatif yang ditolak

- **Polyrepo:** sinkronisasi kontrak lebih lambat dan mahal untuk tim kecil.
- **Nx:** fitur lebih banyak, tetapi menambah kompleksitas konfigurasi yang belum dibutuhkan.
