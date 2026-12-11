# Kerjain Aja Dulu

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

## Perintah

```bash
pnpm install
pnpm build
pnpm typecheck
pnpm test
```

Gunakan `pnpm dev` untuk menjalankan task development yang tersedia. Detail setup lokal akan dilengkapi pada story E0.3-S4.

## Lisensi

MIT
