# Panduan Developer

Panduan ini ditujukan untuk kontributor yang baru clone repository. Ikuti langkah dari atas ke bawah; semua perintah dijalankan dari root repo.

## Prasyarat

- Git
- Node.js 24 (lihat `.nvmrc`)
- pnpm 10.28 (lihat `packageManager` di `package.json`)
- Docker Desktop atau Docker Engine dengan Compose v2
- Chromium untuk E2E (diunduh Playwright)

## Bootstrap dari Clone Bersih

```bash
git clone https://github.com/AdyShaputraa/kerjain-aja-dulu.git
cd kerjain-aja-dulu
pnpm install
pnpm build
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
docker compose up -d --wait postgres redis mailpit
pnpm --filter @kad/api db:migrate:deploy
pnpm --filter @kad/api db:seed
```

Di PowerShell, gunakan `Copy-Item` untuk menyalin `.env`.

`pnpm build` sekali di awal membangun `@kad/shared` dan `@kad/ui` ke `dist/`. Dev server tidak membangun paket workspace secara otomatis.

Jalankan API dan web di dua terminal:

```bash
pnpm --filter @kad/api dev
pnpm --filter @kad/web dev
```

| URL                                 | Kegunaan                     |
| ----------------------------------- | ---------------------------- |
| `http://localhost:3000`             | Web (Bahasa Indonesia)       |
| `http://localhost:3000/en`          | Web (English)                |
| `http://localhost:4000/api/v1/ping` | Smoke check API              |
| `http://localhost:4000/api/v1/docs` | Dokumentasi OpenAPI (Scalar) |
| `http://localhost:8025`             | Mailpit (email lokal)        |
| `http://localhost:9001`             | MinIO console                |

MinIO dibutuhkan untuk upload lampiran. `docker compose up -d` menyalakan semua service, termasuk MinIO; jika port 9000 dipakai proses lain, nyalakan service yang diperlukan saja seperti contoh di atas dan sesuaikan `S3_ENDPOINT`.

## Struktur Repository

```text
apps/
  api/          Express 5 API, Prisma, PostgreSQL, Redis, BullMQ, Socket.IO
    prisma/     Schema dan migrasi
    scripts/    Seed demo, reset, smoke test realtime
    src/modules Modul domain (auth, projects, boards, cards, ...)
    tests/      Unit dan integration test
  web/          Next.js App Router, React, Tailwind, next-intl
    messages/   Terjemahan id/en
    src/app/    Route App Router
    src/components
    src/lib/    API client, state, realtime, helpers
  e2e/          Playwright critical journeys
packages/
  config/       Konfigurasi TypeScript, ESLint, Prettier
  shared/       Skema env, tipe, dan util bersama
  ui/           Design tokens dan komponen bersama
docs/
  adr/          Architecture Decision Records
  security/     Hasil review keamanan
docker/         Dockerfile API dan web
```

## Arsitektur Singkat

Kerjain Aja Dulu adalah **modular monolith**: satu API Express dengan batas modul yang ditegakkan ESLint, satu PostgreSQL sebagai sumber kebenaran, Redis untuk rate limit/queue/presence, dan Socket.IO untuk pembaruan board. Web Next.js memanggil API lewat HTTP dan WebSocket.

Alur request API:

1. `createApp` memasang Helmet, request logger, cookie parser, CORS, dan body parser.
2. Router modul membaca bearer token dan `X-Organization-Id`.
3. `TenantService` memverifikasi access token dan membership aktif.
4. Service menjalankan RBAC dan aturan bisnis.
5. Repository Prisma selalu memakai `tenantWhere(tenant)` untuk model tenant-scoped.
6. Error dipetakan ke RFC 7807; event domain dipublikasikan setelah transaksi selesai.

Keputusan arsitektur ada di [ADR](adr/README.md):

- [0001 — Monorepo pnpm + Turborepo](adr/0001-monorepo-pnpm-turborepo.md)
- [0002 — Modular monolith](adr/0002-modular-monolith.md)
- [0003 — Fractional indexing](adr/0003-fractional-indexing.md)
- [0004 — Autentikasi dan sesi](adr/0004-authentication-and-sessions.md)
- [0005 — Realtime dengan Socket.IO](adr/0005-realtime-socket-io.md)
- [0006 — PostgreSQL, Prisma, Redis, BullMQ](adr/0006-database-and-queue.md)

## Environment

- API membaca `apps/api/.env`; semua variabel divalidasi saat startup dengan Zod. Nilai yang salah membuat proses gagal cepat dengan daftar variabel bermasalah.
- Web membaca `apps/web/.env`; `NEXT_PUBLIC_API_URL` dibaca saat build. `NEXT_PUBLIC_S3_ENDPOINT` opsional dan dipakai CSP untuk mengizinkan upload langsung ke object storage; default development adalah `http://localhost:9000`.
- Jangan commit `.env`. Contoh lengkap ada di `.env.example`.
- Secret JWT minimal 32 karakter. Cookie refresh otomatis `Secure` saat `NODE_ENV=production`.
- `TRUST_PROXY_HOPS` harus sesuai jumlah reverse proxy agar rate limit membaca IP klien dengan benar.

## Database dan Migrasi

```bash
pnpm --filter @kad/api db:migrate       # buat migrasi baru saat development
pnpm --filter @kad/api db:migrate:deploy
pnpm --filter @kad/api db:generate
pnpm --filter @kad/api db:studio
```

Aturan:

- Perubahan schema wajib disertai migrasi yang di-commit.
- Gunakan `db:migrate:deploy` di CI dan environment non-development.
- Jangan mengedit migrasi yang sudah di-merge.
- Model tenant-scoped harus memiliki `organization_id` dan index yang sesuai.
- Query pencarian memakai kolom generated `search_vector` dan index GIN; jangan mengganti dengan `LIKE`.

## Seed Demo dan Reset

```bash
pnpm --filter @kad/api db:seed          # organisasi demo + 4 akun + project/board/card + board 500 card
pnpm --filter @kad/api db:seed:base     # hanya organisasi dan owner
pnpm --filter @kad/api db:seed:reset    # hapus organisasi demo dan akun demo
pnpm --filter @kad/api db:reset         # alias reset
```

- Seed bersifat idempoten: ID dan posisi dibuat deterministik, sehingga menjalankan dua kali tidak menduplikasi data.
- Seed dan reset menolak berjalan saat `NODE_ENV=production`.
- Variabel `SEED_*` di `.env` mengatur nama organisasi, akun, domain demo, password, dan apakah board 500 card dibuat (`SEED_DEMO_PERFORMANCE_BOARD`).
- Akun demo memakai password dari `SEED_OWNER_PASSWORD` dan `SEED_DEMO_PASSWORD`. Lihat [panduan pengguna](user-guide.md#masuk-dan-akun-demo).
- E2E memakai organisasi terpisah `kerjain-e2e` supaya data demo lokal tidak terhapus.

## Testing

Piramida test:

| Lapisan     | Perintah                                           | Cakupan                                                   |
| ----------- | -------------------------------------------------- | --------------------------------------------------------- |
| Unit        | `pnpm test`                                        | Service, validasi, helper, komponen web                   |
| Integration | `pnpm --filter @kad/api test:integration`          | PostgreSQL, Redis, auth, tenant isolation, realtime, seed |
| E2E         | `pnpm test:e2e`                                    | Login, project/board/list/card, move, komentar, search    |
| Lint/tipe   | `pnpm lint`, `pnpm typecheck`, `pnpm format:check` | Batas modul, tipe, format                                 |

`pnpm test` menjalankan semua package yang punya script `test`. Integration test otomatis di-skip bila `DATABASE_URL` tidak tersedia. E2E tidak termasuk `pnpm test`; jalankan terpisah karena membutuhkan browser dan server.

### Integration test

```bash
pnpm --filter @kad/api test:integration
```

File penting:

- `apps/api/tests/cross-tenant.integration.test.ts` — organisasi, anggota, undangan, override project.
- `apps/api/tests/tenant-isolation.integration.test.ts` — matriks seluruh modul MVP termasuk project, board, list, card, label, komentar, checklist, lampiran, notifikasi, search, dan ETag cache.
- `apps/api/tests/seed-demo.integration.test.ts` — idempotensi seed, 500 card, reset, guard production.
- `apps/api/tests/realtime.smoke.integration.test.ts` — 100 koneksi Socket.IO.
- `apps/api/tests/reports.integration.test.ts` — akurasi summary/workload/burndown/throughput dan filter.
- `apps/api/tests/automation.integration.test.ts` — CRUD rule, validasi, eksekusi aksi, run log, disabled rule.
- `apps/api/tests/security.integration.test.ts` — enrollment 2FA, challenge login, recovery code sekali pakai, audit, immutability.
- `apps/api/tests/privacy.integration.test.ts` — export, pembatasan akses, pembatalan penghapusan, last owner, retention cleanup.

Test unit baru: `reports.service.test.ts`, `automation.service.test.ts`, `two-factor.service.test.ts`, `audit.service.test.ts`, `privacy.service.test.ts`, dan `totp.test.ts`. Test web baru mencakup komponen reports, automation, 2FA challenge, audit, dan privacy.

### E2E Playwright

```bash
pnpm --filter @kad/e2e install:browsers
pnpm test:e2e
```

`apps/e2e/global-setup.ts` melakukan:

1. `db:migrate:deploy`,
2. reset dan seed organisasi `kerjain-e2e` (tanpa board 500 card).

Script root `pnpm test:e2e` membangun `@kad/shared` dan `@kad/ui` terlebih dahulu agar dev server API dan web bisa start dari clone bersih.

Konfigurasi `playwright.config.ts` menjalankan API dan web sebagai `webServer`, retry 1, trace/screenshot/video saat gagal, dan artifact HTML report. Pada CI, artifact diunggah dengan nama `playwright-artifacts`.

Menjalankan satu skenario:

```bash
pnpm --filter @kad/e2e exec playwright test tests/critical-journeys.spec.ts --grep "critical user journeys"
```

### Test web

```bash
pnpm --filter @kad/web test
```

Test memakai Vitest + jsdom + Testing Library, termasuk axe untuk pelanggaran critical, sinkronisasi kunci terjemahan, sanitasi Markdown, dan header keamanan.

## Batas Modul dan Lint

`eslint-plugin-boundaries` menegakkan aturan berikut pada `apps/api/src`:

- Modul hanya boleh mengimpor modul sendiri, `src/lib`, `src/middleware`, dan shared kernel `tenancy`, `rbac`, serta `audit`.
- Modul `auth` boleh memakai modul `two-factor` untuk gate login dan challenge.
- Hanya `*.repository.ts` yang boleh mengimpor Prisma.
- Service hanya boleh mengimpor repository modulnya sendiri; modul lain lewat service/API publik.
- `src/lib` hanya bergantung pada `src/lib`; `src/middleware` hanya bergantung pada `src/lib`.
- Helper lintas modul seperti hash token, verifikasi password, dan TOTP berada di `src/lib` agar tidak memicu dependency silang.

Pelanggaran menggagalkan `pnpm lint`. Test `apps/api/tests/boundaries.test.js` memastikan aturan benar-benar berjalan.

## Tenant Scoping dan Otorisasi

- Repository menerima `TenantContext`, bukan `organizationId` mentah.
- Selalu sertakan `tenantWhere(tenant)` pada query baca dan tulis.
- Gunakan `requireTenantResource` agar resource asing menjadi 404, bukan 403 yang membocorkan keberadaan data.
- RBAC dipanggil di service layer, bukan hanya route.
- Setiap endpoint baru wajib punya test isolasi tenant dan test role matrix.
- Override role project hanya menurunkan role; Owner/Admin selalu bypass.

## Event, Notifikasi, dan Realtime

- Event domain (`project.*`, `board.*`, `list.*`, `card.*`, `sprint.*`, `custom_field.*`, `comment.*`, `attachment.*`) dipublikasikan setelah transaksi selesai.
- Event sprint (`sprint.created`, `sprint.updated`, `sprint.deleted`, `sprint.started`, `sprint.completed`) dan perubahan backlog (`card.sprint_changed`, `card.backlog_reordered`) dicatat ke activity. Event sprint disimpan dengan `sprint_id` dan `board_id` nullable.
- Perubahan nilai custom field (`card.custom_field_changed`) dikirim ke room board dan invalidasi detail card. Event hanya membawa `fieldId`/`fieldKey`, bukan nilai, agar log tidak menyimpan data sensitif.
- Consumer notifikasi membuat notifikasi in-app dan job email; deduplikasi memakai `dedupe_key`. Aksi yang dilakukan user sendiri tidak menghasilkan notifikasi.
- Email dikirim lewat BullMQ + Nodemailer. Tanpa Redis/SMTP, notifikasi in-app tetap tersimpan.
- Socket.IO memakai access token dan `organizationId`; room board dan room project hanya bisa di-join setelah otorisasi.
- Event board dikirim ke room `board:{id}`. Event sprint dan backlog dikirim ke room `project:{id}` dengan envelope `{ id, type, projectId, entityId, version, payload }`.
- Envelope realtime hanya membawa metadata, bukan isi entity. Client melakukan resync snapshot saat reconnect.

## OpenAPI dan Dokumentasi API

- Kontrak Zod berada di `apps/api/src/lib/contracts`.
- Registrasi OpenAPI ada di `apps/api/src/modules/docs/openapi.ts`.
- Spesifikasi: `GET /api/v1/openapi.json`; UI: `GET /api/v1/docs`.
- Setiap perubahan route, schema request/response, atau status code harus memperbarui kontrak dan test `apps/api/tests/docs.test.ts`.
- Endpoint sprint: `GET/POST /api/v1/projects/{projectId}/sprints`, `PATCH/DELETE /api/v1/sprints/{sprintId}`, `POST /api/v1/sprints/{sprintId}/start`, `POST /api/v1/sprints/{sprintId}/complete`, `GET /api/v1/sprints/{sprintId}/board`, `GET /api/v1/sprints/{sprintId}/activities`.
- Endpoint backlog: `GET /api/v1/projects/{projectId}/backlog`, `POST /api/v1/cards/{cardId}/sprint`, `POST /api/v1/cards/{cardId}/backlog`, `POST /api/v1/cards/{cardId}/backlog/move`.
- Endpoint custom field: `GET/POST /api/v1/projects/{projectId}/custom-fields`, `PATCH/DELETE /api/v1/custom-fields/{fieldId}`, `PUT/DELETE /api/v1/cards/{cardId}/custom-fields/{fieldId}`. Filter snapshot board memakai query `cf` berisi JSON key ke nilai.
- Endpoint views: `GET /api/v1/projects/{projectId}/views/filters`, `GET .../views/list`, dan `GET .../views/calendar`. List memakai cursor opaque, shared filter Zod, dan sort `title|due_date|assignee|status|updated_at`; calendar mengelompokkan due date per hari memakai timezone pengguna/organisasi dengan rentang maksimal 366 hari.
- Backlog rank memakai fractional indexing dan dialokasikan di bawah lock transaksi project agar dua request tidak mendapat rank yang sama.

## CI

`.github/workflows/ci.yml` menjalankan:

1. **Quality:** install, audit dependency high, migrasi, format check, lint, typecheck, test, build.
2. **Playwright:** service PostgreSQL/Redis, install Chromium, `pnpm test:e2e`, upload artifact.
3. **Containers:** build image API/web dan smoke test.

Branch protection manual: wajib status check CI, branch up to date, dan larang force push ke `main`.

## Alur Kontribusi

1. Pilih issue, pastikan blocker closed, dan assign diri sendiri.
2. Buat branch `<type>/<nomor-issue>-<slug>`.
3. Implementasi + test + dokumentasi.
4. Jalankan `pnpm lint`, `pnpm typecheck`, `pnpm test`, dan `pnpm test:e2e` bila menyentuh alur kritis.
5. Commit Conventional Commits, buka PR dengan `Closes #N`.
6. Squash merge setelah CI hijau.

Detail lengkap ada di `CONTRIBUTING.md`.

## Troubleshooting

| Gejala                                    | Penyebab umum                               | Solusi                                                           |
| ----------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------- |
| API gagal start                           | `.env` hilang atau nilai tidak valid        | Salin `.env.example`, isi secret, baca daftar variabel di error. |
| `Cannot find module @kad/shared/dist`     | Paket workspace belum dibangun              | `pnpm build`.                                                    |
| Migrasi gagal                             | PostgreSQL belum siap                       | `docker compose ps`, lalu ulangi `db:migrate:deploy`.            |
| E2E gagal membuka browser                 | Chromium belum diunduh                      | `pnpm --filter @kad/e2e install:browsers`.                       |
| E2E gagal login                           | Seed belum jalan atau `NODE_ENV=production` | Hapus `NODE_ENV` production, lalu ulangi `pnpm test:e2e`.        |
| Upload gagal                              | MinIO tidak berjalan atau `S3_*` salah      | Nyalakan MinIO dan cek bucket `kerjain-aja-dulu`.                |
| Email tidak masuk                         | Mailpit tidak berjalan                      | `docker compose up -d mailpit`, buka `http://localhost:8025`.    |
| Rate limit terlalu agresif saat testing   | Redis menyimpan counter lama                | Tunggu window selesai atau flush Redis lokal.                    |
| Next typecheck gagal setelah clone bersih | Tipe route belum digenerate                 | `pnpm --filter @kad/web typegen` atau `pnpm typecheck`.          |
