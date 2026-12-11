# Kerjain Aja Dulu

[![CI](https://github.com/AdyShaputraa/kerjain-aja-dulu/actions/workflows/ci.yml/badge.svg)](https://github.com/AdyShaputraa/kerjain-aja-dulu/actions/workflows/ci.yml)

Open-source project and task management for internal teams: Trello-like simplicity with Jira-style sprints and backlog.

## Struktur Monorepo

```text
apps/
  web/        Next.js application (placeholder sampai E0.5)
  api/        Express API (placeholder sampai E0.4)
packages/
  config/     Base TypeScript configuration
  shared/     Shared constants, types, and utilities
  ui/         Shared UI package
```

## Prasyarat

- Node.js 24 (lihat `.nvmrc`)
- pnpm 10

## Environment

Setiap app memiliki contoh environment sendiri:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

Di PowerShell:

```powershell
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/web/.env.example apps/web/.env
```

- Jangan commit file `.env`.
- API memvalidasi environment saat startup dan gagal cepat dengan daftar variabel yang bermasalah.
- Ganti nilai placeholder, terutama `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, serta kredensial S3 dan SMTP.

## Local Infrastructure

Jalankan dependency lokal dengan Docker Compose:

```bash
docker compose up -d
docker compose ps
```

| Service      | Port   | Keterangan                                                                 |
| ------------ | ------ | -------------------------------------------------------------------------- |
| PostgreSQL   | `5432` | User/password/database: `kerjain` / `kerjain` / `kerjain_aja_dulu`         |
| Redis        | `6379` | Append-only mode aktif                                                     |
| MinIO S3     | `9000` | Console di `http://localhost:9001`, kredensial `minioadmin` / `minioadmin` |
| MinIO bucket | —      | Bucket `kerjain-aja-dulu` dibuat otomatis oleh `minio-init`                |
| Mailpit SMTP | `1025` | UI di `http://localhost:8025`                                              |

Hentikan service tanpa menghapus data:

```bash
docker compose down
```

Reset seluruh data lokal:

```bash
docker compose down -v
```

## Container Images

Build image dari root repo:

```bash
docker build -f docker/api.Dockerfile -t kerjain-api .
docker build -f docker/web.Dockerfile -t kerjain-web .
```

Jalankan image:

```bash
docker run --rm -p 4000:4000 --env-file apps/api/.env.example kerjain-api
docker run --rm -p 3000:3000 kerjain-web
```

API image memakai user non-root dan health check `GET /api/v1/ping`. Web image memakai Next.js standalone output dan health check `GET /`.

## Perintah

```bash
pnpm install
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm format:check
```

Gunakan `pnpm dev` untuk menjalankan task development yang tersedia. Detail setup lokal akan dilengkapi pada story E0.3-S4.

### Menjalankan API

```bash
cp apps/api/.env.example apps/api/.env
pnpm --filter @kad/api dev
```

API berjalan di `http://localhost:4000` dan menyediakan `GET /api/v1/ping` sebagai smoke check.

### Database

```bash
pnpm --filter @kad/api db:migrate
pnpm --filter @kad/api db:generate
pnpm --filter @kad/api db:studio
```

Gunakan `db:migrate:deploy` untuk menerapkan migrasi yang sudah ada di environment non-development.

### Seed Data

```bash
pnpm --filter @kad/api db:seed
pnpm --filter @kad/api db:seed:reset
```

Seed membuat organisasi dasar dan Owner dari environment `SEED_*` di `apps/api/.env`. Seed dan reset hanya boleh dijalankan di lokal/test, bukan produksi.

## CI

Workflow `.github/workflows/ci.yml` berjalan pada setiap pull request dan push ke `main`:

- install dependency dengan cache pnpm,
- `pnpm audit --audit-level high`,
- `pnpm format:check`,
- `pnpm lint`,
- `pnpm typecheck`,
- `pnpm test` dengan coverage service layer minimal 80%,
- `pnpm build`.

CI juga menyalakan service container PostgreSQL 16 dan Redis 7, menerapkan migrasi Prisma, lalu menjalankan integration test database dan Redis.

### Branch protection (manual)

Pemilik repo perlu mengaktifkan aturan berikut di **Settings → Branches** untuk `main`:

- Require status check **Lint, typecheck, test, and build** sebelum merge.
- Require branch up to date sebelum merge.
- Disallow force pushes.
- Disallow direct pushes bila tim sudah lebih dari satu orang.

## Lisensi

MIT
