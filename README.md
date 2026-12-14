# Kerjain Aja Dulu

[![CI](https://github.com/AdyShaputraa/kerjain-aja-dulu/actions/workflows/ci.yml/badge.svg)](https://github.com/AdyShaputraa/kerjain-aja-dulu/actions/workflows/ci.yml)

Open-source project and task management for internal teams: Trello-like simplicity with Jira-style sprints and backlog.

## Dokumentasi

- [Panduan pengguna](docs/user-guide.md): board, card, kolaborasi, role, notifikasi, dan pengaturan.
- [Panduan developer](docs/developer-guide.md): arsitektur, environment, testing, dan kontribusi.
- [Architecture Decision Records](docs/adr/README.md): keputusan monorepo, modular monolith, fractional indexing, auth, realtime, dan database.
- [Review keamanan ASVS Level 2](docs/security/asvs-level-2-review.md): temuan, perbaikan, dan risiko yang diterima.
- [Pemulihan 2FA dan lockout](docs/security/two-factor-recovery.md): enrollment, recovery code, dan batas percobaan.
- [Administrasi SSO](docs/sso-administrator-guide.md): setup OIDC/SAML, pemetaan peran, enforcement, dan break-glass.
- [Observability](docs/observability/README.md): metrik Prometheus, dashboard Grafana, Sentry alert, dan escalation.
- [Operasi dan runbook](docs/operations/README.md): insiden, database/Redis/queue, rollback, backup, dan checklist produksi.
- [Load test](load-test/README.md): skenario k6 400–1.000 pengguna dan baseline.
- [Hardening produksi](docs/security/production-hardening.md): audit konfigurasi, perbaikan, dan pengecualian.
- [Penanganan data pribadi](docs/privacy/data-handling.md): ekspor data, penghapusan akun, dan retensi.

## Quickstart

Prasyarat:

- Git
- Node.js 24 (lihat `.nvmrc`)
- pnpm 10
- Docker Desktop atau Docker Engine dengan Compose v2

Langkah dari clone bersih:

```bash
git clone https://github.com/AdyShaputraa/kerjain-aja-dulu.git
cd kerjain-aja-dulu
pnpm install
pnpm build
```

`pnpm build` diperlukan sekali agar paket workspace `@kad/shared` dan `@kad/ui` memiliki output `dist` sebelum dev server dijalankan.

Salin environment lokal:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

Di PowerShell:

```powershell
Copy-Item apps/api/.env.example apps/api/.env
Copy-Item apps/web/.env.example apps/web/.env
```

Jalankan dependency lokal:

```bash
docker compose up -d --wait
```

Terapkan migrasi dan seed demo:

```bash
pnpm --filter @kad/api db:migrate:deploy
pnpm --filter @kad/api db:seed
```

Jalankan API dan web di dua terminal:

```bash
pnpm --filter @kad/api dev
pnpm --filter @kad/web dev
```

| URL                                 | Keterangan      |
| ----------------------------------- | --------------- |
| `http://localhost:3000`             | Web Next.js     |
| `http://localhost:4000/api/v1/ping` | Smoke check API |
| `http://localhost:8025`             | Mailpit UI      |
| `http://localhost:9001`             | MinIO console   |

Verifikasi cepat:

```bash
curl http://localhost:4000/api/v1/ping
```

## Struktur Monorepo

```text
apps/
  web/        Next.js App Router, React, Tailwind CSS
  api/        Express API, Prisma, PostgreSQL, Redis
  e2e/        Playwright critical journeys
packages/
  config/     Base TypeScript, ESLint, dan Prettier
  shared/     Skema env, tipe, konstanta, dan util bersama
  ui/         Komponen UI bersama dan design tokens
docker/
  api.Dockerfile
  web.Dockerfile
docs/
  adr/        Architecture Decision Records
  security/   Review keamanan
```

## Environment

Setiap app memiliki contoh environment sendiri:

| File                    | Kegunaan                                         |
| ----------------------- | ------------------------------------------------ |
| `apps/api/.env.example` | Database, Redis, JWT, S3, SMTP, Sentry, dan seed |
| `apps/web/.env.example` | URL API dan Sentry web                           |

Catatan:

- Jangan commit file `.env`.
- API memvalidasi environment saat startup dan gagal cepat dengan daftar variabel yang bermasalah.
- Ganti nilai placeholder, terutama `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, serta kredensial S3 dan SMTP.
- `SSO_ENCRYPTION_KEY` opsional untuk mengenkripsi client secret SSO; bila kosong, API memakai `TWO_FACTOR_ENCRYPTION_KEY` atau turunan `JWT_REFRESH_SECRET`.
- `METRICS_TOKEN` mengaktifkan `GET /api/v1/metrics` (Prometheus). `READ_CACHE_SECONDS` mengaktifkan cache hot-read; `DATABASE_CONNECTION_LIMIT` mengatur pool Prisma per instance.
- Seed membaca `SEED_*` dari `apps/api/.env`; nilai default hanya untuk lokal.

## Local Infrastructure

`docker-compose.yml` menyediakan:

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
docker compose up -d --wait
```

## Database dan Seed

```bash
pnpm --filter @kad/api db:migrate
pnpm --filter @kad/api db:generate
pnpm --filter @kad/api db:studio
```

Gunakan `db:migrate:deploy` untuk menerapkan migrasi yang sudah ada di environment non-development.

Seed demo:

```bash
pnpm --filter @kad/api db:seed
pnpm --filter @kad/api db:seed:base
pnpm --filter @kad/api db:seed:reset
pnpm --filter @kad/api db:reset
```

`db:seed` membuat organisasi demo lengkap: empat akun, beberapa project dan board, label, komentar, checklist, subtask, notifikasi, serta board sintetis berisi 500 card untuk uji performa. Data dibuat deterministik dan idempoten; menjalankan seed dua kali tidak menduplikasi baris. Gunakan `SEED_DEMO_PERFORMANCE_BOARD=false` untuk melewati board 500 card.

| Peran  | Email                           | Password                       |
| ------ | ------------------------------- | ------------------------------ |
| Owner  | `owner@kerjain-aja-dulu.local`  | `correct horse battery staple` |
| Admin  | `admin@kerjain-aja-dulu.local`  | `correct horse battery staple` |
| Member | `member@kerjain-aja-dulu.local` | `correct horse battery staple` |
| Viewer | `viewer@kerjain-aja-dulu.local` | `correct horse battery staple` |

Password mengikuti `SEED_OWNER_PASSWORD` dan `SEED_DEMO_PASSWORD`. `db:seed:base` hanya membuat organisasi dasar dan Owner. Seed, reset, dan `db:reset` menolak berjalan saat `NODE_ENV=production`; reset hanya menghapus organisasi demo dan akun demo, bukan tenant lain. Detail variabel ada di `apps/api/.env.example`.

## Authentication

Registrasi email/password memakai modul `auth` dan hanya menerima domain email yang ada di `allowedEmailDomains` organisasi. Organisasi dipilih dari domain yang cocok; user baru dibuat belum terverifikasi dan mendapat membership berstatus `invited` yang aktif setelah email diverifikasi.

Endpoint yang tersedia:

| Method | Path                                            | Keterangan                                             |
| ------ | ----------------------------------------------- | ------------------------------------------------------ |
| POST   | `/api/v1/auth/register`                         | Buat akun dan kirim email verifikasi.                  |
| POST   | `/api/v1/auth/verify-email`                     | Verifikasi email dengan token sekali pakai.            |
| POST   | `/api/v1/auth/resend-verification`              | Kirim ulang email verifikasi; respons selalu 202.      |
| POST   | `/api/v1/auth/login`                            | Login email/password, terbitkan access token + cookie. |
| POST   | `/api/v1/auth/refresh`                          | Rotasi refresh cookie dan terbitkan access token baru. |
| POST   | `/api/v1/auth/forgot-password`                  | Kirim tautan reset password (selalu 202).              |
| POST   | `/api/v1/auth/reset-password`                   | Reset password dengan token sekali pakai.              |
| POST   | `/api/v1/auth/change-password`                  | Ganti password dengan password lama yang valid.        |
| POST   | `/api/v1/auth/logout`                           | Cabut refresh token family dan bersihkan cookie.       |
| GET    | `/api/v1/auth/oauth/:provider`                  | Mulai login Google/GitHub dengan state dan PKCE.       |
| GET    | `/api/v1/auth/oauth/:provider/callback`         | Proses callback, tautkan akun, dan set cookie.         |
| GET    | `/api/v1/auth/sso/:orgSlug`                     | Status SSO publik untuk halaman login.                 |
| GET    | `/api/v1/auth/sso/oidc/:orgSlug/start`          | Mulai login OIDC dengan state, nonce, dan PKCE.        |
| GET    | `/api/v1/auth/sso/oidc/:orgSlug/callback`       | Verifikasi id_token, provisioning JIT, dan set cookie. |
| GET    | `/api/v1/auth/sso/saml/:orgSlug/start`          | Mulai login SAML dengan AuthnRequest.                  |
| POST   | `/api/v1/auth/sso/saml/:orgSlug/acs`            | Validasi assertion dan provisioning JIT.               |
| GET    | `/api/v1/auth/sso/saml/:orgSlug/metadata`       | Metadata service provider untuk IdP.                   |
| GET    | `/api/v1/organizations/current/sso`             | Baca konfigurasi SSO tanpa secret (owner).             |
| PUT    | `/api/v1/organizations/current/sso`             | Simpan konfigurasi OIDC/SAML (owner).                  |
| POST   | `/api/v1/organizations/current/sso/test`        | Uji discovery/JWKS atau metadata/sertifikat (owner).   |
| GET    | `/api/v1/metrics`                               | Metrik Prometheus (Bearer `METRICS_TOKEN`).            |
| GET    | `/api/v1/auth/me`                               | Profil user dan membership aktif dari access token.    |
| GET    | `/api/v1/organizations/current`                 | Baca settings organisasi aktif.                        |
| PATCH  | `/api/v1/organizations/current`                 | Ubah nama, slug, domain, dan default role (owner).     |
| GET    | `/api/v1/organizations/current/members`         | Daftar anggota aktif organisasi.                       |
| PATCH  | `/api/v1/organizations/current/members/:id`     | Ubah peran anggota.                                    |
| DELETE | `/api/v1/organizations/current/members/:id`     | Hapus anggota dari organisasi.                         |
| GET    | `/api/v1/organizations/current/invitations`     | Daftar undangan yang masih menunggu.                   |
| POST   | `/api/v1/organizations/current/invitations`     | Buat undangan dan kirim email.                         |
| DELETE | `/api/v1/organizations/current/invitations/:id` | Cabut undangan.                                        |
| GET    | `/api/v1/invitations/:token`                    | Detail undangan publik untuk halaman acceptance.       |
| POST   | `/api/v1/invitations/:token/accept`             | Terima undangan sekali pakai.                          |
| GET    | `/api/v1/projects`                              | Daftar project aktif; filter arsip dan favorit.        |
| POST   | `/api/v1/projects`                              | Buat project (Member ke atas).                         |
| GET    | `/api/v1/projects/:id`                          | Detail project dan status favorit pemanggil.           |
| PATCH  | `/api/v1/projects/:id`                          | Ubah nama, key, atau deskripsi project.                |
| DELETE | `/api/v1/projects/:id`                          | Soft delete project (Owner/Admin).                     |
| POST   | `/api/v1/projects/:id/archive`                  | Arsipkan atau pulihkan project.                        |
| POST   | `/api/v1/projects/:id/favorite`                 | Simpan atau hapus favorit per pengguna.                |
| GET    | `/api/v1/projects/:id/access`                   | Daftar role efektif anggota pada project.              |
| PUT    | `/api/v1/projects/:id/access/:userId`           | Set override role project (Owner/Admin).               |
| DELETE | `/api/v1/projects/:id/access/:userId`           | Hapus override role project.                           |
| GET    | `/api/v1/projects/:id/boards`                   | Daftar board dalam project; filter arsip/favorit.      |
| POST   | `/api/v1/projects/:id/boards`                   | Buat board dengan background preset.                   |
| GET    | `/api/v1/projects/:id/custom-fields`            | Daftar definisi custom field project.                  |
| POST   | `/api/v1/projects/:id/custom-fields`            | Buat custom field (Owner/Admin).                       |
| PATCH  | `/api/v1/custom-fields/:id`                     | Ubah custom field (Owner/Admin).                       |
| DELETE | `/api/v1/custom-fields/:id`                     | Hapus custom field dan nilainya.                       |
| PUT    | `/api/v1/cards/:id/custom-fields/:fieldId`      | Simpan nilai custom field bertipe pada card.           |
| DELETE | `/api/v1/cards/:id/custom-fields/:fieldId`      | Hapus nilai custom field opsional.                     |
| GET    | `/api/v1/projects/:id/views/filters`            | Metadata filter bersama list dan calendar.             |
| GET    | `/api/v1/projects/:id/views/list`               | Daftar card dengan filter, sorting, dan cursor.        |
| GET    | `/api/v1/projects/:id/views/calendar`           | Card per tanggal due date dalam rentang dan timezone.  |
| GET    | `/api/v1/boards/:id`                            | Detail board dan status favorit pemanggil.             |
| PATCH  | `/api/v1/boards/:id`                            | Ubah nama, deskripsi, atau background board.           |
| DELETE | `/api/v1/boards/:id`                            | Soft delete board (Member ke atas).                    |
| POST   | `/api/v1/boards/:id/archive`                    | Arsipkan atau pulihkan board.                          |
| POST   | `/api/v1/boards/:id/favorite`                   | Simpan atau hapus favorit board per pengguna.          |

Catatan keamanan:

- Password minimal 12 dan maksimal 128 karakter, disimpan sebagai hash argon2id.
- Token verifikasi berupa string acak 32 byte; database hanya menyimpan hash SHA-256 dan token berlaku 24 jam.
- Respons duplikasi email memakai 409 tanpa mengungkap status verifikasi.
- Error mengikuti RFC 7807 dan menyertakan `code` yang stabil, misalnya `EMAIL_DOMAIN_NOT_ALLOWED`.
- Login menerbitkan access token JWT HS256 berumur 15 menit dengan `JWT_ACCESS_SECRET`.
- Refresh token berupa string acak yang disimpan sebagai hash SHA-256, berlaku 30 hari, dan dikirim sebagai cookie `kad_refresh` (`HttpOnly`, `SameSite=Lax`, `Secure` di production).
- Login untuk akun belum terverifikasi mengembalikan 403 `EMAIL_NOT_VERIFIED`; kredensial salah selalu 401 generik.
- `POST /refresh` merotasi refresh token: token lama dicabut, token baru diterbitkan dalam family yang sama, dan cookie diperbarui. Token lama yang dipakai lagi dianggap reuse dan seluruh family dicabut.
- Rotasi memakai row lock PostgreSQL agar dua refresh bersamaan tidak menghasilkan dua token aktif.
- Forgot password selalu 202, menyimpan hash token reset 30 menit, dan hanya mengirim email untuk akun yang ada.
- Reset password memakai token sekali pakai, mengganti hash password, dan mencabut seluruh refresh token user.
- Change password membutuhkan access token dan password lama yang valid, lalu mencabut seluruh refresh token user.
- Logout dan refresh yang gagal selalu membersihkan cookie. `GET /me` membutuhkan header `Authorization: Bearer <accessToken>`.

### Organisasi, Anggota, dan RBAC

Endpoint tenant-scoped memakai `Authorization: Bearer <accessToken>`. Organisasi dipilih dari header `X-Organization-Id`; tanpa header, API memakai membership aktif pertama. User yang tidak punya membership aktif di organisasi tersebut mendapat 404 agar keberadaan tenant lain tidak bocor.

| Aksi                              | Owner | Admin | Member | Viewer |
| --------------------------------- | :---: | :---: | :----: | :----: |
| Baca organisasi dan anggota       |  ya   |  ya   |   ya   |   ya   |
| Ubah settings organisasi          |  ya   | tidak | tidak  | tidak  |
| Undang, ubah peran, hapus anggota |  ya   |  ya   | tidak  | tidak  |
| Assign peran owner/admin          |  ya   | tidak | tidak  | tidak  |
| CRUD konten                       |  ya   |  ya   |   ya   | tidak  |
| Isi nilai custom field            |  ya   |  ya   |   ya   | tidak  |
| Kelola definisi custom field      |  ya   |  ya   | tidak  | tidak  |
| Hapus project                     |  ya   |  ya   | tidak  | tidak  |

- Policy engine berada di `apps/api/src/modules/rbac` dan dipanggil di service layer, bukan hanya di route. Aksi yang tidak terdaftar ditolak dan dicatat sebagai warning.
- Owner terakhir tidak bisa diturunkan atau dihapus; pengecekan memakai row lock agar dua perubahan bersamaan tidak mengunci organisasi.
- Undangan memakai token acak 32 byte, database hanya menyimpan hash SHA-256, berlaku 7 hari, dan sekali pakai. Email sudah menjadi anggota atau masih punya undangan aktif menghasilkan 409.
- Admin hanya bisa mengundang Member/Viewer; Owner bisa mengundang semua peran. Penerimaan undangan untuk akun baru membuat user terverifikasi dan membership aktif dalam satu transaksi.
- Halaman `/invitations/accept?token=...` menangani penerimaan untuk akun baru maupun yang sudah ada.
- Override peran project disimpan di `project_memberships` lewat service `rbac`. Override hanya bisa menurunkan Member/Viewer, tidak pernah menaikkan di atas peran organisasi; Owner/Admin selalu bypass. Project selalu di-scope ke `organization_id` pemiliknya.
- Endpoint `GET/PUT/DELETE /api/v1/projects/:id/access` menampilkan role organisasi, override, role efektif, dan sumber role. Hanya Owner/Admin yang bisa mengubah override; Viewer boleh membaca.
- Guard project/board memakai role efektif dari override. Member yang diturunkan menjadi Viewer tidak bisa update/archive project atau membuat/mengubah board, tetapi tetap bisa membaca dan memfavoritkan.
- Event domain (`project.*` dan `board.*`) dipublikasikan lewat event bus internal setelah transaksi database selesai, dengan payload minimal tanpa PII, deduplikasi berdasarkan key perubahan, dan kegagalan handler tidak me-rollback perubahan data.
- Halaman `/team` menyediakan tabel anggota, dialog undangan, perubahan peran dengan konfirmasi, serta daftar undangan yang bisa dicabut.

![Halaman anggota tim](docs/screenshots/team-members.png)

![Dialog undangan anggota](docs/screenshots/team-invite-dialog.png)

![Halaman penerimaan undangan](docs/screenshots/invitation-accept.png)

### Project

Project adalah wadah tenant-scoped untuk board dan pengaturan kerja. Semua endpoint project memakai `Authorization: Bearer <accessToken>` dan organisasi aktif dari `X-Organization-Id`.

- `GET /api/v1/projects` mengembalikan project terbaru beserta `isFavorite` milik pemanggil. Default hanya project aktif; gunakan `?archived=true` untuk arsip saja atau `?archived=all` untuk keduanya. Filter `?favorite=true|false` mempersempit berdasarkan favorit.
- `POST /api/v1/projects` membutuhkan role Member atau lebih tinggi. `name` 1-100 karakter, `key` 2-10 huruf/angka dan dinormalisasi menjadi uppercase, `description` opsional maksimal 1000 karakter.
- Key unik per organisasi; duplikasi mengembalikan 409 `PROJECT_KEY_TAKEN` dengan detail field `key`.
- `PATCH` mengizinkan perubahan sebagian (`name`, `key`, `description`); `description: ""` menghapus deskripsi. Viewer mendapat 403.
- `POST /:id/archive` menyetel `archived_at` sehingga project hilang dari daftar utama tanpa menghapus data. Kirim `{ "archived": false }` untuk memulihkan. Aksi ini idempoten.
- `POST /:id/favorite` menyimpan status favorit per pengguna (semua role, termasuk Viewer). Kirim `{ "favorite": true|false }`; status yang sama tidak menulis ulang data.
- `DELETE /:id` melakukan soft delete dan hanya tersedia untuk Owner/Admin. Hard delete hanya lewat proses privasi.
- Project milik organisasi lain selalu menghasilkan 404 agar keberadaan tenant lain tidak bocor.
- Setiap perubahan penting mencatat event `project.created`, `project.updated`, `project.archived`, `project.favorited`, atau `project.deleted` tanpa PII.

### Board

Board adalah kanvas visual di dalam project. Board selalu mewarisi organisasi dari project sehingga akses lintas tenant tetap 404.

- `GET /api/v1/projects/:projectId/boards` mendukung filter `archived=false|true|all` dan `favorite=true|false`, serta mengembalikan `isFavorite` milik pemanggil.
- `POST` membutuhkan role Member atau lebih tinggi. `name` 1-100 karakter, `description` opsional maksimal 1000 karakter.
- `backgroundPreset` harus salah satu token `ocean`, `sunset`, `forest`, `plum`, `slate`, atau `sand` (default `ocean`). Semua preset memakai latar gelap sehingga teks putih memenuhi kontras WCAG AA.
- `PATCH` mengizinkan perubahan sebagian nama, deskripsi, dan background. Viewer mendapat 403.
- `POST /:id/archive` bersifat idempoten dan mendukung `{ "archived": false }` untuk memulihkan board.
- `POST /:id/favorite` menyimpan favorit per pengguna; semua role, termasuk Viewer, boleh memfavoritkan board.
- `DELETE /:id` melakukan soft delete untuk Member ke atas.
- Event yang dicatat: `board.created`, `board.updated`, `board.archived`, `board.favorited`, dan `board.deleted`, tanpa PII.

### List dan Card

List adalah kolom pada board dan Card adalah unit kerja di dalamnya. Keduanya memakai fractional index server-side sehingga reorder tidak merenomor seluruh koleksi.

- `GET/POST /api/v1/boards/:boardId/lists` dan `PATCH/DELETE /api/v1/lists/:listId` untuk CRUD list. `POST /api/v1/lists/:listId/move` menerima `beforeId` dan/atau `afterId`; keduanya opsional dan tanpa bound berarti pindah ke akhir.
- `GET/POST /api/v1/lists/:listId/cards`, `PATCH/DELETE /api/v1/cards/:cardId`, dan `POST /api/v1/cards/:cardId/move` untuk CRUD card serta pindah antar list.
- Nama list 1-80 karakter. Judul card 1-200 karakter, deskripsi maksimal 5000 karakter, dan `dueDate` berupa ISO 8601 atau `null`.
- Posisi dihitung dari `beforeId`/`afterId`. Tabrakan posisi ditangani dengan retry transaksi, pengecekan tetangga, dan rebalance otomatis bila ruang antar posisi habis.
- Card hanya dapat dipindah ke list pada board yang sama. List dan card yang diarsipkan/dihapus tidak muncul di snapshot maupun daftar aktif.
- Event yang dicatat: `list.created`, `list.updated`, `list.moved`, `list.archived`, `card.created`, `card.updated`, `card.moved`, dan `card.deleted`, tanpa PII.
- `GET /api/v1/boards/:boardId/snapshot` mengembalikan board, list aktif, dan card aktif dengan field minimal untuk render. Endpoint memakai dua query batch (tanpa N+1), index `(board_id, list_id, position)`, serta `ETag`/`If-None-Match` untuk revalidasi TanStack Query. Board 500 card diuji tetap di bawah 2 detik.

Kanvas board di web mendukung drag-and-drop dengan `@dnd-kit` dan optimistic update TanStack Query. Saat request gagal, posisi card/list dikembalikan ke snapshot sebelumnya dan toast error ditampilkan. Pengguna keyboard dapat memakai panah untuk berpindah card/list, `M` untuk mode pindah, `Enter` untuk menyimpan, dan `Escape` untuk batal; hasil move diumumkan lewat live region dan dialog shortcut tersedia dari toolbar board.

### Sprint dan Backlog

Sprint adalah wadah perencanaan per project, sedangkan backlog menyimpan card yang belum masuk sprint. Card memiliki tipe `task`, `bug`, atau `story` (default `task`).

- `GET/POST /api/v1/projects/:projectId/sprints`, `PATCH/DELETE /api/v1/sprints/:sprintId`, `POST /api/v1/sprints/:sprintId/start`, dan `POST /api/v1/sprints/:sprintId/complete` untuk CRUD serta lifecycle sprint.
- Hanya satu sprint aktif per project. Partial unique index `sprints_one_active_per_project` menjadi pengaman terakhir bila dua request mulai bersamaan.
- Start hanya dari `planned`; complete hanya dari `active`. Complete memindahkan card yang belum selesai ke backlog atau ke sprint tujuan pada project yang sama. Card selesai tetap tersimpan di sprint.
- `GET /api/v1/sprints/:sprintId/board` hanya mengembalikan card sprint tersebut, dikelompokkan per list. `GET /api/v1/projects/:projectId/backlog` mengurutkan card tanpa sprint memakai `backlog_rank`.
- `POST /api/v1/cards/:cardId/sprint`, `POST /api/v1/cards/:cardId/backlog`, dan `POST /api/v1/cards/:cardId/backlog/move` memindahkan card serta mengubah urutan backlog. Rank dialokasikan di bawah row lock project sehingga dua request tidak mendapat rank yang sama. Subtask tidak dapat masuk sprint/backlog.
- Event `sprint.created`, `sprint.updated`, `sprint.deleted`, `sprint.started`, `sprint.completed`, `card.sprint_changed`, dan `card.backlog_reordered` dicatat ke activity, notifikasi, dan realtime.
- Halaman web `/projects/:projectId/sprints` menyediakan header sprint, board sprint, panel backlog, dialog create/edit/start/complete, serta pilihan carry-over.

### Reports

Modul `reports` menyediakan ringkasan project, beban kerja, burndown, dan throughput. Semua query di-scope organisasi dan memakai role efektif project.

- `GET /api/v1/projects/:projectId/reports/summary?from=&to=` mengembalikan total card, selesai, lewat tenggat, tanpa assignee, serta agregasi per list, tipe, dan assignee. Subtask dan card terhapus tidak dihitung.
- `GET /api/v1/projects/:projectId/reports/workload?from=&to=` mengembalikan beban per anggota beserta jumlah selesai, lewat tenggat, dan tipe card.
- `GET /api/v1/projects/:projectId/reports/burndown?sprintId=` membangun titik harian dari `sprint_snapshots`; hari tanpa snapshot ditandai `projected`. `Card.completed_at` menjadi sumber card selesai.
- `GET /api/v1/projects/:projectId/reports/throughput` menghitung card selesai per sprint yang sudah selesai.
- Snapshot harian di-upsert oleh BullMQ repeatable job setiap jam, sehingga setiap timezone organisasi mendapat titik untuk hari lokalnya tanpa menunggu tengah malam UTC. Sprint start/complete juga menulis snapshot agar baseline langsung tersedia.
- Respons metrik di-cache singkat (15 detik) dan invalidasi mengikuti event `card.*`/`sprint.*`.
- Halaman web `/reports` menyediakan filter project, sprint, dan rentang tanggal di URL, kartu ringkasan, chart workload/burndown/throughput, tabel metrik, serta state loading/empty/error. Chart menyertakan tabel alternatif untuk screen reader.

### Automation

Automation menjalankan aksi aman saat card berpindah list.

- Model `AutomationRule` menyimpan `trigger_type` (`card.moved`), `trigger_config` (`toListId`, `fromListId` opsional), `actions` jsonb, dan flag `enabled`. Model `AutomationRun` menyimpan status, hasil per aksi, error, dan waktu eksekusi.
- `GET/POST /api/v1/projects/:projectId/automation-rules`, `PATCH/DELETE /api/v1/automation-rules/:id`, dan `GET /api/v1/automation-rules/:id/runs`.
- Hanya Owner/Admin project yang dapat membuat, mengubah, menghapus, dan membaca run log. Member dan Viewer hanya membaca daftar aturan.
- Aksi yang didukung: `set_assignee`, `add_label`, `remove_label`, dan `send_notification`. Target user/label divalidasi ulang saat eksekusi; target yang tidak valid menghasilkan run `failed` dengan pesan jelas.
- Event `card.moved` dicocokkan dengan rule aktif, lalu job dimasukkan ke BullMQ `automation-runs` dengan idempotency key rule+card+event. Job duplikat tidak dieksekusi dua kali.
- Executor menulis langsung ke database dan tidak mempublikasikan `card.moved` baru, sehingga perubahan dari automation tidak memicu loop.
- Run log memakai cursor pagination dan filter status. Retensinya mengikuti job privasi organisasi.
- Halaman web `/projects/:projectId/automation` menyediakan daftar rule, builder dengan validasi inline, enable/disable, konfirmasi hapus, dan dialog run log.

### 2FA dan Audit Log

- Enrollment TOTP tersedia di `POST /api/v1/auth/2fa/enroll` (secret + otpauth URI + QR), `POST /api/v1/auth/2fa/verify` (mengaktifkan dan menampilkan 10 recovery code sekali), `POST /api/v1/auth/2fa/disable`, dan `POST /api/v1/auth/2fa/recovery-codes/regenerate`. Status dibaca dari `GET /api/v1/auth/2fa/status`.
- Secret disimpan dengan AES-256-GCM; kunci memakai `TWO_FACTOR_ENCRYPTION_KEY` atau turunan `JWT_REFRESH_SECRET`. Recovery code hanya disimpan sebagai hash dan dihapus saat dipakai.
- Login akun ber-2FA mengembalikan `202` beserta challenge token 5 menit. `POST /api/v1/auth/2fa/challenge` menerima kode TOTP atau recovery code; 5 percobaan gagal menghasilkan `429`, dan setiap challenge hanya bisa dipakai sekali.
- `AuditLog` mencatat aksi sensitif: perubahan role, undangan, penghapusan anggota, 2FA, penghapusan project, automation, dan aksi privasi. Metadata disaring dari password/token/secret/kode. Trigger database menolak `UPDATE` sehingga log append-only.
- `GET /api/v1/audit-logs?actor=&action=&entityType=&from=&to=&cursor=` hanya untuk Owner/Admin, selalu di-scope organisasi, dan membatasi rentang tanggal maksimal 1 tahun.
- Halaman **Pengaturan → Keamanan** mengelola enrollment, recovery code, dan disable. Halaman **Pengaturan → Audit log** menampilkan filter, tabel, pagination, dan detail metadata. Login web menampilkan challenge 2FA serta opsi recovery code.

Dokumentasi pemulihan: [docs/security/two-factor-recovery.md](docs/security/two-factor-recovery.md).

### Privacy

- `POST /api/v1/privacy/exports` membuat job asynchronous; `GET /api/v1/privacy/exports`, `GET /api/v1/privacy/exports/:id`, dan `GET /api/v1/privacy/exports/:id/download` memantau status serta membuat signed URL 5 menit. File JSON dienkripsi server-side dan kedaluwarsa 24 jam.
- `POST /api/v1/privacy/account-deletion` meminta penghapusan dengan konfirmasi password/2FA, menolak owner aktif terakhir (`409 LAST_OWNER`), menonaktifkan akun, dan mencabut sesi. Masa tenggang 30 hari; pembatalan tersedia lewat `DELETE` atau `POST /api/v1/privacy/account-deletion/cancel` dengan email+password.
- Job harian menganonimkan profil setelah masa tenggang: email tombstone, nama/password/token/secret TOTP dihapus, sementara referensi komentar/activity tetap utuh tanpa PII.
- Owner dapat mengatur retensi activity, notifikasi, dan file export lewat `GET/PATCH /api/v1/organizations/current/retention` (rentang 7–3650 hari, export 1–720 jam). Cleanup berjalan harian dan mencatat jumlah yang dihapus ke audit log.
- Halaman **Pengaturan → Privasi** menyediakan permintaan export, status/unduhan, pembatalan penghapusan, dialog hapus akun berlapis, dan pengaturan retensi untuk Owner.

Dokumentasi penanganan data: [docs/privacy/data-handling.md](docs/privacy/data-handling.md).

### Custom Field

Custom field menambahkan informasi bertipe per project tanpa mengubah skema standar card. Tipe yang didukung: `text`, `number`, `date`, dan `select`.

- `GET/POST /api/v1/projects/:projectId/custom-fields` dan `PATCH/DELETE /api/v1/custom-fields/:fieldId` mengelola definisi. Key unik per project, hanya huruf kecil/angka/underscore, dan select wajib punya minimal satu opsi unik.
- Hanya Owner/Admin project yang dapat mengelola definisi. Member dapat mengisi nilai; Viewer hanya membaca. Project override tetap berlaku karena guard memakai role efektif.
- `PUT /api/v1/cards/:cardId/custom-fields/:fieldId` menyimpan nilai sesuai tipe: teks (maksimal 2000 karakter), angka, tanggal `YYYY-MM-DD`, atau salah satu opsi select. Field harus berasal dari project card tersebut. Field `required` tidak boleh dikosongkan.
- `DELETE` pada endpoint nilai yang sama menghapus nilai opsional. Menghapus definisi ikut menghapus seluruh nilainya, sehingga nilai lama tidak tampil lagi di detail card.
- Tipe field tidak dapat diubah selama masih ada nilai. Opsi select yang masih dipakai card juga tidak dapat dihapus; kosongkan nilai terkait lebih dulu.
- Detail card mengembalikan `customFields` berisi definisi dan nilai, diurutkan sesuai posisi field.
- Snapshot board menerima filter `cf` berisi objek JSON key field ke nilai, misalnya `?cf={"priority":"High"}`. Teks difilter case-insensitive, select harus salah satu opsi, angka harus numerik, dan tanggal memakai `YYYY-MM-DD`. Key yang sudah tidak ada diabaikan agar URL lama tetap aman.
- Event `custom_field.created`, `custom_field.updated`, `custom_field.deleted`, dan `card.custom_field_changed` dipublikasikan tanpa menyimpan nilai sensitif di log.
- Halaman web `/projects/:projectId/custom-fields` menyediakan daftar, dialog create/edit, editor opsi, dan konfirmasi hapus. Detail card merender input dinamis; filter board mendukung tipe teks, angka, tanggal, dan select dengan state di URL.

### List dan Kalender

List dan calendar adalah dua tampilan project yang memakai state filter bersama. Filter disimpan di URL, sehingga perpindahan antara kedua tampilan tidak kehilangan konteks.

- `GET /api/v1/projects/:projectId/views/filters` mengembalikan anggota aktif beserta role efektif, label pada board aktif, dan custom field project.
- `GET /api/v1/projects/:projectId/views/list` menerima `assignee`, `label`, `due`, `custom`, `sort`, `direction`, `limit`, `cursor`, dan `timezone`. Sort yang didukung: `title`, `due_date`, `assignee`, `status`, dan `updated_at`. Hasil memakai cursor opaque dan menyertakan `total`.
- `GET /api/v1/projects/:projectId/views/calendar` menerima `from`, `to`, `assignee`, `label`, `due`, `custom`, dan `timezone`. Rentang maksimal 366 hari; tanggal dikelompokkan memakai timezone pengguna atau `organizations.timezone`. Card tanpa due date tidak disertakan.
- Query list dan calendar hanya membaca board/list aktif, tidak pernah lintas organisasi, dan memakai index `(board_id, updated_at)`, `(board_id, title)`, `(board_id, completed_at)`, serta `(board_id, due_date)` untuk filter dan sorting utama.
- Halaman `/projects/:projectId/views/list` menampilkan tabel responsif dengan sorting, pagination, filter bersama, serta detail card. Halaman `/projects/:projectId/views/calendar` menampilkan grid bulanan desktop dan agenda mobile dengan navigasi bulan dan tombol hari ini. Keduanya dapat dibuka dari halaman project maupun board dan membawa filter aktif.

### OAuth

Google dan GitHub didukung lewat authorization code flow dengan PKCE (S256) dan state cookie berumur 10 menit.

- Konfigurasi: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GITHUB_CLIENT_ID`, dan `GITHUB_CLIENT_SECRET`. Provider tanpa kredensial tidak tersedia.
- Callback URL yang didaftarkan di provider: `${API_PUBLIC_URL}/api/v1/auth/oauth/google/callback` dan `${API_PUBLIC_URL}/api/v1/auth/oauth/github/callback`.
- Email dari provider wajib terverifikasi. Email yang sudah punya akun akan menautkan provider ke akun tersebut, bukan membuat duplikat.
- Domain allowlist dan membership tetap diperiksa. Undangan `invited` diaktifkan; membership `suspended` ditolak.
- Login sukses menyetel cookie refresh dan mengarahkan ke `${APP_URL}/auth/callback?status=ok`; halaman web memanggil `/api/v1/auth/refresh` untuk mendapatkan access token.
- Penolakan kebijakan mengarah ke `${APP_URL}/login?error=<code>` dengan kode seperti `domain_not_allowed`, `email_not_verified`, atau `membership_suspended`. State tidak valid mengembalikan 400 tanpa membuat sesi.

### Single Sign-On (OIDC dan SAML)

Setiap organisasi dapat mengonfigurasi satu identity provider aktif (OIDC atau SAML) lewat modul `sso`. Konfigurasi hanya dapat dibaca dan diubah oleh Owner.

**Konfigurasi admin**

- `GET /api/v1/organizations/current/sso` mengembalikan konfigurasi dengan `hasClientSecret`; client secret terenkripsi tidak pernah dikirim ke client.
- `PUT /api/v1/organizations/current/sso` menyimpan provider, issuer, client ID/secret, metadata URL, SSO URL, sertifikat, attribute mapping, dan role mapping. Setiap perubahan konfigurasi mereset hasil uji koneksi.
- `POST /api/v1/organizations/current/sso/test` memeriksa discovery dan JWKS OIDC atau metadata dan sertifikat SAML, lalu menyimpan `testStatus`. Enforcement hanya dapat diaktifkan setelah uji berhasil dan `confirmEnforcement` dikirim.
- Secret dienkripsi AES-256-GCM memakai `SSO_ENCRYPTION_KEY` (fallback ke kunci 2FA atau `JWT_REFRESH_SECRET`). Error, log, dan audit tidak memuat secret atau token.

**Login OIDC**

- `GET /api/v1/auth/sso/oidc/:orgSlug/start` membuat state, nonce, dan PKCE S256, menyimpannya di cookie HttpOnly bertanda HMAC, lalu mengarahkan ke authorization endpoint.
- Callback memverifikasi signature id_token lewat JWKS, issuer, audience, expiry, dan nonce; email wajib `email_verified`.
- `GET /api/v1/auth/sso/oidc/:orgSlug/callback` melakukan JIT provisioning: user baru dibuat dengan email terverifikasi, membership dibuat/diaktifkan, dan role dipetakan dari claim grup.

**Login SAML**

- `GET /api/v1/auth/sso/saml/:orgSlug/metadata` menyajikan metadata SP (entity ID dan ACS URL) untuk didaftarkan di IdP.
- Start membuat AuthnRequest HTTP-Redirect; ACS menerima `SAMLResponse` dan memvalidasi signature assertion, issuer, audience, recipient, expiry, `InResponseTo`, serta replay assertion ID.
- Sertifikat dapat diisi langsung (mendukung beberapa PEM untuk rotasi) atau diambil dari metadata URL.

**Pemetaan peran dan enforcement**

- `attributeMapping` menentukan claim email/nama; `roleMapping.claim` menentukan claim grup, lalu setiap rule memetakan nilai grup ke `owner`, `admin`, `member`, atau `viewer`.
- `roleMapping.defaultRole` (admin/member/viewer) dipakai bila tidak ada rule yang cocok; jika kosong, API memakai default role organisasi. Owner hanya dapat diberikan lewat rule eksplisit.
- Saat enforcement aktif, login password dan OAuth diblokir untuk non-owner. Owner dapat memakai break-glass dengan password + 2FA; setiap pemakaian dicatat sebagai audit `sso.break_glass`.
- Enforcement tidak dapat diaktifkan sebelum konfigurasi diuji. Perubahan konfigurasi saat enforcement aktif harus didahului dengan menonaktifkan enforcement.

Panduan setup per vendor, troubleshooting, dan batasan ada di [docs/sso-administrator-guide.md](docs/sso-administrator-guide.md).

### Halaman Auth (Web)

Route auth berada di `apps/web/src/app/[locale]/(auth)` dan tersedia dalam ID/EN:

| Route                                 | Isi                                                             |
| ------------------------------------- | --------------------------------------------------------------- |
| `/login`                              | Login email/password, tombol SSO, Google/GitHub, link reset.    |
| `/register`                           | Registrasi, indikator kekuatan password, notice verifikasi.     |
| `/forgot-password`                    | Permintaan tautan reset dengan respons generik.                 |
| `/reset-password?token=...`           | Password baru dan konfirmasi.                                   |
| `/verify-email?token=...`             | Verifikasi otomatis, state sukses/gagal, kirim ulang.           |
| `/auth/callback`                      | Menyelesaikan sesi OAuth lalu redirect ke dashboard.            |
| `/invitations/accept?token=...`       | Detail undangan dan penerimaan untuk akun baru/lama.            |
| `/team`                               | Manajemen anggota dan undangan (owner/admin).                   |
| `/projects`                           | Daftar proyek aktif/arsip, favorit, dan pembuatan proyek.       |
| `/projects/:projectId`                | Board dalam proyek, breadcrumb, favorit, dan pembuatan board.   |
| `/projects/:projectId/settings`       | Edit project, arsip, favorit, dan override akses anggota.       |
| `/projects/:projectId/custom-fields`  | Kelola custom field, tipe, opsi, dan status wajib.              |
| `/projects/:projectId/views/list`     | Daftar card project dengan sorting dan filter bersama.          |
| `/projects/:projectId/views/calendar` | Kalender bulanan dan agenda mobile dengan filter bersama.       |
| `/boards/:boardId`                    | Kanvas board: list, card, drag-and-drop, dan navigasi keyboard. |
| `/boards/:boardId/settings`           | Edit board, background picker, arsip, dan favorit.              |

- Access token disimpan di memori (bukan localStorage); refresh memakai cookie httpOnly dan otomatis dicoba saat halaman auth dibuka.
- `kad_csrf` dibaca dari cookie atau dari respons login/refresh lalu dikirim sebagai `X-CSRF-Token`.
- Pengguna yang sudah login dan membuka halaman login/register diarahkan ke `/dashboard`.
- Form mencegah submit ganda, menampilkan error problem+json dalam bahasa aktif, dan memakai `aria-live` untuk error/status.
- Password dapat ditampilkan/disembunyikan; registrasi menampilkan indikator kekuatan password.
- Jika web dan API berada di subdomain berbeda, set `COOKIE_DOMAIN` (misalnya `.example.com`) agar cookie `kad_csrf` dapat dibaca web.
- Tombol keluar di menu pengguna memanggil `/logout` lalu kembali ke halaman login.
- Navigasi `Proyek` menampilkan daftar proyek dari API dengan filter Aktif/Arsip, toggle favorit, skeleton loading, empty state dengan CTA, dan error state dengan retry.
- Halaman project menampilkan breadcrumb, daftar board dengan filter arsip, toggle favorit proyek/board, serta dialog pembuatan board dan pemilihan background preset.
- Halaman board menampilkan header berwarna preset, breadcrumb ke project, toggle favorit, dan kanvas kosong; list/card menyusul di epic E1.4.
- Halaman settings project menyediakan edit nama/key/deskripsi, aksi arsip/pulihkan dengan konfirmasi, favorite, serta tabel akses anggota dengan override role untuk Owner/Admin. Viewer melihat form read-only.
- Halaman settings board menyediakan edit nama/deskripsi, background picker visual dengan preset yang sama seperti API, aksi arsip/pulihkan, dan favorite. Form read-only bila role efektif Viewer.
- Setiap perubahan menampilkan state saving, toast sukses, error problem+json, dan tetap mempertahankan konteks halaman.

Test web mencakup login, validasi dan submit ganda, kekuatan password, registrasi + resend, verifikasi, reset tanpa token, dan callback OAuth:

```bash
pnpm --filter @kad/web test
```

### Production Readiness

Fitur observability dan operasi produksi:

- **Metrik**: `GET /api/v1/metrics` mengembalikan request rate, error class, histogram latency, queue depth/failures, dan status database/Redis. Endpoint hanya aktif bila `METRICS_TOKEN` diisi dan wajib Bearer token.
- **Dashboard**: `docker compose -f docker-compose.observability.yml up -d` menjalankan Prometheus (9090) dan Grafana (3001) dengan dashboard provisioning dan token file.
- **Sentry**: plan alert ada di `docs/observability/sentry-alerts.json`; terapkan idempoten dengan `pnpm --filter @kad/api obs:sentry-alerts` (butuh `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_TEAM`).
- **Backup**: `scripts/backup/backup.sh` membuat dump terenkripsi + manifest + checksum, dan `restore.sh` memverifikasi row count/checksum ke database scratch. Drill dan RPO/RTO ada di `docs/operations/backup-restore.md`.
- **Load test**: `load-test/k6/read.js` (400 VU browse + board 500 card), `write.js`, dan `websocket.js` (100 koneksi). Baseline dan hasil tuning ada di `load-test/README.md`.
- **Performance**: partial index migrasi `20261214140000_performance_indexes`, pool Prisma `DATABASE_CONNECTION_LIMIT`, cache hot-read `READ_CACHE_SECONDS`, dan response cache dengan invalidasi mutation. Detail di `docs/operations/performance-tuning.md`.
- **Hardening**: startup production menolak HTTP/localhost/placeholder secret/MinIO default/metrics token lemah. Checklist go-live ada di `docs/operations/production-checklist.md` dan temuan audit di `docs/security/production-hardening.md`.
- **Runbook**: API, database, Redis, queue, SMTP/S3, deploy rollback, insiden, dan postmortem ada di `docs/operations/`.

Verifikasi cepat:

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm audit --audit-level high
pnpm --filter @kad/api exec vitest run tests/observability.test.ts tests/response-cache.test.ts tests/performance.integration.test.ts
```

## Rate Limit, CSRF, dan Security Headers

Rate limit memakai Redis dengan fixed window dan dihitung per IP serta per email (email di-hash sebelum dijadikan key):

| Aksi            | Batas per IP | Batas per email |
| --------------- | ------------ | --------------- |
| Register        | 10/menit     | 3/jam           |
| Login           | 20/menit     | 10/menit        |
| Forgot password | 10/menit     | 5/15 menit      |
| Reset password  | 10/menit     | —               |
| Refresh token   | 60/menit     | —               |

Respons 429 memakai problem+json dengan `code: "RATE_LIMITED"` dan header `Retry-After`. Jika API berada di belakang reverse proxy, set `TRUST_PROXY_HOPS` sesuai jumlah hop agar IP klien terbaca benar.

CSRF memakai pola double-submit:

- Login, refresh, dan callback OAuth menyetel cookie `kad_csrf` yang dapat dibaca JavaScript (bukan httpOnly).
- `POST /refresh` dan `POST /logout` wajib mengirim header `X-CSRF-Token` yang nilainya sama dengan cookie tersebut selama cookie refresh ada.
- Token hilang/tidak cocok → 403 `INVALID_CSRF_TOKEN`. Logout tanpa cookie refresh tetap 204.

Helmet memasang header keamanan dasar (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, dan lainnya). CSP dimatikan agar halaman Scalar tetap berfungsi; `Cross-Origin-Resource-Policy` diset `cross-origin` untuk API lintas origin. CORS tetap memakai allowlist `CORS_ORIGIN` dengan credentials.

Web Next.js memasang CSP dan header keamanan lewat `apps/web/src/lib/security-headers.ts`. HSTS hanya dikirim pada build production. API menandai seluruh respons `/api/v1` sebagai `Cache-Control: no-store`, menyamarkan token undangan dan authorization code OAuth di access log, dan membatasi resend verification serta change password dengan rate limit.

Review OWASP ASVS Level 2 beserta temuan dan perbaikannya ada di [`docs/security/asvs-level-2-review.md`](docs/security/asvs-level-2-review.md).

Log aplikasi meredaksi header `authorization`/`cookie` serta field password/token; rate limit key email disimpan sebagai hash.

Agar registrasi lokal bisa dipakai, isi domain pada organisasi melalui seed:

```bash
SEED_ALLOWED_EMAIL_DOMAINS=example.com pnpm --filter @kad/api db:seed
```

Email dikirim lewat SMTP dari `SMTP_*` di `apps/api/.env`. Untuk lokal, Mailpit menyediakan SMTP di port `1025` dan UI di `http://localhost:8025`:

```bash
docker compose up -d mailpit
```

Email verifikasi berisi tautan `APP_URL/verify-email?token=...`; halaman web-nya dibangun pada story terpisah.

## Perintah

```bash
pnpm install
pnpm lint
pnpm typecheck
pnpm test
pnpm --filter @kad/api test:integration
pnpm test:e2e
pnpm build
pnpm format:check
```

Gunakan `pnpm dev` untuk menjalankan semua task development yang tersedia. API membutuhkan `apps/api/.env`; web membutuhkan `apps/web/.env`. `test:integration` membutuhkan `DATABASE_URL` yang bisa dijangkau; tanpa itu suite integration otomatis di-skip. Matriks otorisasi dan isolasi lintas tenant ada di `apps/api/tests/cross-tenant.integration.test.ts` dan `apps/api/tests/tenant-isolation.integration.test.ts`.

E2E Playwright menjalankan API dan web sebagai `webServer`, menerapkan migrasi, lalu seed organisasi khusus `kerjain-e2e` tanpa menyentuh data demo lokal:

```bash
pnpm --filter @kad/e2e install:browsers
pnpm test:e2e
```

Konfigurasi ada di `apps/e2e/playwright.config.ts`; retry 1, trace/screenshot/video saat gagal, dan artifact HTML report diunggah CI.

### Menjalankan API

```bash
pnpm --filter @kad/api dev
```

API berjalan di `http://localhost:4000` dan menyediakan `GET /api/v1/ping` sebagai smoke check. Dokumentasi interaktif tersedia di `http://localhost:4000/api/v1/docs`, dengan spesifikasi OpenAPI di `/api/v1/openapi.json`.

### Menjalankan Web

```bash
pnpm --filter @kad/web dev
```

Web berjalan di `http://localhost:3000` (Bahasa Indonesia) dan `http://localhost:3000/en` (English). Pratinjau design system tersedia di `http://localhost:3000/design-system`.

## Design System

Token desain berada di `packages/ui/src/styles/tokens.css` dan diekspor sebagai `@kad/ui/styles/tokens.css`. `apps/web/src/app/globals.css` mengimpor token tersebut setelah Tailwind, lalu memetakannya menjadi utility lewat `@theme inline`.

- Warna: primary `#2563EB` (blue-600), accent sky `#0EA5E9`, skala blue/sky/slate 50–950, serta success/warning/danger. Dark mode memakai blue-500 `#3B82F6` agar kontras tetap aman.
- Tipografi: Inter dengan fallback system UI.
- Bentuk: radius 8–12px, shadow lembut (`shadow-soft`), dan transisi 150–200ms.
- Light/dark memakai CSS variable yang sama; komponen tidak perlu menulis warna hardcoded.

Mode gelap ditangani `next-themes` dengan `attribute="class"`, default mengikuti sistem, dan `disableTransitionOnChange`. Root layout memakai `suppressHydrationWarning` sehingga tema tidak berkedip saat halaman dimuat. Tombol tema ada di header beranda dan halaman design system.

Komponen dasar ada di `apps/web/src/components/ui`:

| Komponen | Fungsi                                                        |
| -------- | ------------------------------------------------------------- |
| Button   | Varian default, secondary, outline, ghost, destructive, link. |
| Input    | Field dengan border, focus ring, dan state disabled.          |
| Dialog   | Radix Dialog dengan judul, deskripsi, overlay, dan Esc.       |
| Dropdown | Menu aksesibel dengan navigasi keyboard.                      |
| Skeleton | Placeholder loading tanpa layout shift besar.                 |
| Toaster  | Sonner yang mengikuti tema dan token popover.                 |

`apps/web/src/components/states.tsx` menyediakan `LoadingState`, `EmptyState`, dan `ErrorState` dengan retry. Semua state bisa dicoba di `/design-system`.

Menambah komponen baru:

```bash
pnpm dlx shadcn@latest add <nama-komponen>
```

`apps/web/components.json` sudah menunjuk ke `src/app/globals.css` dan alias `@/components`, jadi CLI menulis ke lokasi yang benar. Token tetap satu-satunya sumber warna; jangan menambahkan palet baru di komponen.

Test web memakai Vitest, jsdom, dan Testing Library:

```bash
pnpm --filter @kad/web test
```

Test mencakup varian Button, Input, Dialog (termasuk Esc), Dropdown, ThemeToggle, dan state loading/empty/error. Kontras teks minimum 4.5:1, focus ring terlihat, dialog punya nama aksesibel, dan `prefers-reduced-motion` mematikan animasi.

## App Shell

Halaman produk memakai route group `apps/web/src/app/[locale]/(workspace)` dengan `AppShell` yang terdiri dari sidebar, topbar, dan navigasi mobile.

- Sidebar desktop dapat diciutkan lewat tombol di topbar. Pilihan disimpan di `localStorage` (`sidebar-collapsed`) sehingga tetap sama setelah reload.
- Di bawah breakpoint `lg`, sidebar diganti tombol menu yang membuka sheet dari kiri. Fokus masuk ke sheet, Esc menutupnya, dan memilih tautan menutup sheet otomatis.
- Tautan "Lewati ke konten" muncul saat fokus keyboard dan melompat ke `<main id="main-content">`.
- Rute aktif ditandai `aria-current="page"`. Menu yang belum tersedia dirender sebagai entri `aria-disabled`, bukan tautan mati.
- Topbar berisi label ruang kerja, pengalih tema, dan menu pengguna dengan item Profil, Pengaturan, dan Keluar.
- `loading.tsx` memakai skeleton dengan tinggi yang mendekati konten akhir, dan `error.tsx` memakai `ErrorState` dengan tombol retry yang memanggil `reset`.

Halaman `/dashboard` adalah contoh isi: ringkasan statistik, empty state proyek, dan tombol aksi. Data masih placeholder sampai modul proyek tersedia.

```bash
pnpm --filter @kad/web test
```

Test app shell mencakup skip link, rute aktif, entri disabled, collapse yang tersimpan, sheet mobile dengan Esc, dan menu pengguna.

## Internationalization

Web memakai `next-intl` dengan dua locale: `id` (default) dan `en`.

- Routing locale memakai `localePrefix: "as-needed"`. Locale default tidak memakai prefix, sedangkan locale lain memakai prefix: `/dashboard` untuk Indonesia dan `/en/dashboard` untuk Inggris.
- Pilihan locale disimpan di cookie `KAD_LOCALE` selama satu tahun. Kunjungan pertama memakai `Accept-Language`, lalu jatuh ke `id`.
- `src/proxy.ts` menjalankan middleware `next-intl`; `src/i18n/routing.ts` menyimpan konfigurasi locale; `src/i18n/request.ts` memuat pesan; `src/i18n/navigation.ts` menyediakan `Link`, `usePathname`, dan `useRouter` yang sadar locale.
- Pesan berada di `apps/web/messages/id.json` dan `apps/web/messages/en.json`. Kedua file wajib punya kunci yang sama; test `messages.test.ts` memeriksa hal ini.
- Bahasa dapat diganti lewat tombol globe di topbar dan header beranda. Pilihan langsung berpindah tanpa kehilangan halaman aktif.
- Server Component memakai `getTranslations` dari `next-intl/server`; Client Component memakai `useTranslations`.
- Halaman 404 juga diterjemahkan: `app/[locale]/not-found.tsx` untuk rute yang dikenal, dengan catch-all `app/[locale]/[...rest]/page.tsx` yang memanggil `notFound()`.

Menambah teks baru:

```json
{
  "Dashboard": {
    "newKey": "Teks Indonesia"
  }
}
```

Tambahkan kunci yang sama di `en.json`, lalu pakai `const t = await getTranslations("Dashboard")` atau `useTranslations("Dashboard")`.

Test web mencakup terjemahan app shell pada locale `id` dan `en`, menu bahasa, serta sinkronisasi kunci pesan:

```bash
pnpm --filter @kad/web test
```

## API Client dan Data Fetching

Web memanggil API lewat `apps/web/src/lib/api/client.ts`.

- Base URL berasal dari `NEXT_PUBLIC_API_URL` dan divalidasi bersama environment web lainnya di `src/env.ts`.
- Setiap request mengirim `X-Request-Id` (UUID), memakai `credentials: "include"`, dan menerima `application/json` serta `application/problem+json`.
- Respons error dipetakan menjadi `ApiError` dengan `status`, `title`, `detail`, `requestId`, dan `errors` dari problem details. Error jaringan dibungkus dengan `status: 0` sehingga UI tetap bisa menampilkan retry.
- `apps/web/src/lib/api/ping.ts` menjadi contoh endpoint bertipe untuk `GET /api/v1/ping`.

`QueryProvider` di `src/components/query-provider.tsx` memasang `QueryClientProvider` untuk seluruh app:

- `staleTime` 30 detik, retry maksimal 2 kali dengan exponential backoff (1s, 2s, 4s, maksimal 10s).
- Error 4xx tidak di-retry; error 5xx, jaringan, dan error tak dikenal dilaporkan ke Sentry.
- React Query Devtools hanya dimuat saat `NODE_ENV=development` dan tidak masuk bundle produksi.

Dashboard menampilkan kartu status API yang memakai query tersebut: skeleton saat memuat, status terhubung beserta waktu pengecekan, dan state error dengan request id serta tombol retry.

API mengizinkan origin web lewat `CORS_ORIGIN` (dipisah koma) dan mengirim `Access-Control-Allow-Credentials` serta `X-Request-Id` di exposed headers. Untuk lokal, `apps/api/.env` memakai `CORS_ORIGIN=http://localhost:3000`.

`NEXT_PUBLIC_API_URL` dibaca saat build. CI mengisinya lewat environment job, dan `docker/web.Dockerfile` menerimanya sebagai build arg dengan default `http://localhost:4000`. `NEXT_PUBLIC_S3_ENDPOINT` opsional untuk mengizinkan origin object storage tertentu pada CSP; default development adalah `http://localhost:9000`, sedangkan storage HTTPS sudah diizinkan oleh `connect-src`:

```bash
docker build -f docker/web.Dockerfile \
  --build-arg NEXT_PUBLIC_API_URL=https://api.example.com \
  --build-arg NEXT_PUBLIC_S3_ENDPOINT=https://files.example.com \
  -t kerjain-web .
```

## Error Tracking

Sentry web diinisialisasi lewat `src/instrumentation-client.ts` (browser) dan `src/instrumentation.ts` (server dan edge). Keduanya memakai `initWebSentry()` di `src/lib/sentry/init.ts`.

- DSN dibaca dari `NEXT_PUBLIC_SENTRY_DSN`. Bila kosong, Sentry tidak diinisialisasi sehingga development dan CI tidak mengirim event.
- `dataCollection` mematikan user info, cookie, HTTP header, body, dan query parameter.
- `beforeSend` melakukan sanitasi tambahan: menghapus data user, cookie, header, body, query string, dan query/hash pada URL request serta breadcrumb.
- `tracesSampleRate: 0`; tracing belum diaktifkan.
- Error boundary workspace dan `app/global-error.tsx` memanggil `Sentry.captureException`. Query error yang layak dilaporkan juga dikirim ke Sentry.

Test yang relevan:

```bash
pnpm --filter @kad/web test
```

Mencakup parsing problem+json, request id, network error, retry/backoff configuration, sanitasi Sentry, inisialisasi Sentry, status API, dan error boundary.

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

## Troubleshooting

**Port sudah dipakai**

Hentikan service lokal yang memakai port tersebut, atau ubah mapping port host di `docker-compose.yml` (misalnya `5433:5432`). Jika port diubah, sesuaikan `DATABASE_URL`, `REDIS_URL`, atau `S3_ENDPOINT` di `apps/api/.env`.

**MinIO bucket tidak terbentuk**

Periksa log inisialisasi:

```bash
docker compose logs minio-init
```

Jika perlu reset volume:

```bash
docker compose down -v
docker compose up -d --wait
```

**API gagal start karena environment**

Pastikan `apps/api/.env` ada dan diisi dari `.env.example`. Pesan error menyebutkan variabel yang bermasalah tanpa menampilkan nilainya.

**API gagal menemukan `@kad/shared/dist`**

Jalankan `pnpm build` sekali dari root repo. Dev server individual tidak membangun paket workspace secara otomatis.

**Migrasi database gagal**

Pastikan container PostgreSQL sehat:

```bash
docker compose ps
pnpm --filter @kad/api db:migrate:deploy
```

**Next.js typecheck gagal setelah clone bersih**

Jalankan `pnpm --filter @kad/web typegen` atau langsung `pnpm typecheck`; script typecheck menjalankan typegen terlebih dahulu.

## Tenant Scoping

Semua data domain terikat ke organisasi. Repository tidak menerima `organizationId` mentah; mereka menerima `TenantContext` yang sudah divalidasi:

```ts
import { createTenantContext } from "./modules/tenancy/tenant-context.js";

const tenant = createTenantContext({ organizationId: request.params.organizationId });
const membership = await findMembership(tenant, userId);
```

Aturan konvensi:

- `createTenantContext` memvalidasi `organizationId` sebagai UUID dan mengembalikan context yang immutable. Input tidak valid menjadi 400 problem+json dengan detail field `organizationId`.
- Setiap query tenant-scoped menyebarkan `tenantWhere(tenant)` ke klausa `where`, termasuk operasi baca dan tulis (`findMany`, `updateMany`, `deleteMany`).
- `requireTenantResource` mengubah hasil kosong menjadi 404 problem+json sehingga resource milik organisasi lain tidak bisa dibedakan dari resource yang tidak ada.
- Jangan memakai `update`/`delete` berbasis `id` saja untuk model tenant-scoped; selalu sertakan filter organisasi.

Contoh penerapan ada di `apps/api/src/modules/memberships/membership.repository.ts`. Unit test ada di `apps/api/tests/tenancy.test.ts`, dan integration test lintas tenant berjalan saat `DATABASE_URL` tersedia.

## Batas Modul Backend

Layer dan batas modul ditegakkan otomatis oleh `eslint-plugin-boundaries`, sehingga pelanggaran arsitektur gagal di `pnpm lint` dan CI.

Aturan yang berlaku untuk `apps/api/src`:

- File di `src/modules/<modul>` hanya boleh mengimpor file dari modul yang sama, `src/lib`, dan `src/middleware`. Modul `tenancy` adalah shared kernel yang boleh diimpor semua modul.
- Route, controller, service, dan file pendukung modul tidak boleh mengimpor Prisma (`src/lib/prisma`). Hanya `*.repository.ts` yang boleh.
- Service hanya boleh mengimpor repository dari modulnya sendiri. Untuk modul lain, gunakan service atau API publiknya.
- `src/lib` hanya boleh bergantung pada `src/lib`, dan `src/middleware` hanya boleh bergantung pada `src/lib`.
- Impor dari package eksternal dan `@kad/*` tidak dibatasi; aturan hanya menilai dependency antar-file di API.

Konfigurasi ada di `packages/config/eslint.boundaries.mjs` dan dipakai oleh `packages/config/eslint.base.mjs`. Verifikasi:

```bash
pnpm lint
pnpm --filter @kad/api exec vitest run tests/boundaries.test.js
```

Test tersebut menjalankan ESLint pada contoh kode yang melanggar dan memastikan pelanggaran terdeteksi, sekaligus memastikan repository boleh mengimpor Prisma dan service boleh mengimpor repository modulnya sendiri.

`pnpm lint` hanya membaca file dan tidak menulis apa pun, jadi aman dijalankan berulang. Jika `eslint-plugin-boundaries` atau `eslint-import-resolver-typescript` belum terpasang, ESLint berhenti dengan pesan modul tidak ditemukan; jalankan `pnpm install` yang idempoten lalu ulangi lint.

## Observability

API mencatat setiap request sebagai JSON terstruktur dan mengembalikan error dengan format RFC 7807 (`application/problem+json`).

- Header `X-Request-Id` diteruskan bila dikirim client, atau dibuat otomatis (`crypto.randomUUID()`). Nilai yang sama muncul di response header, body error, dan log request.
- `LOG_LEVEL` mengatur level log (`fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent`). Default `info`; saat `NODE_ENV=test` log otomatis `silent`.
- Field sensitif seperti `authorization`, `cookie`, `password`, `token`, dan `secret` di-redact sebelum ditulis ke log.
- Error 4xx dicatat sebagai `warn`, error 5xx sebagai `error`. Detail internal tidak dikirim ke client.

Contoh respons error:

```json
{
  "type": "about:blank",
  "title": "Validation Error",
  "status": 400,
  "detail": "Request validation failed.",
  "instance": "/api/v1/example",
  "requestId": "0f0c8f9e-4b7a-4f1e-9c0e-1f2a3b4c5d6e",
  "errors": [{ "path": "email", "message": "Invalid email address" }]
}
```

## Health dan Sentry

API menyediakan dua endpoint operasional di root (tanpa prefix `/api/v1`):

| Endpoint  | Fungsi    | Respons                                                                 |
| --------- | --------- | ----------------------------------------------------------------------- |
| `/health` | Liveness  | `200` dengan `{ status, service, timestamp }`.                          |
| `/ready`  | Readiness | `200` bila PostgreSQL dan Redis siap; `503` bila salah satu tidak siap. |

Contoh `/ready` saat database bermasalah:

```json
{
  "status": "unavailable",
  "dependencies": {
    "database": { "status": "down" },
    "redis": { "status": "up" }
  }
}
```

Readiness hanya melaporkan `up`/`down`; connection string dan pesan error tidak pernah dikirim ke client. Setiap pengecekan punya timeout 2 detik.

Sentry aktif bila `SENTRY_DSN` diisi. `SENTRY_RELEASE` opsional untuk metadata release. Error 5xx dikirim ke Sentry dengan tag `requestId`. Bila `SENTRY_DSN` kosong, API tetap berjalan dan mencatat warning saat startup.

## Settings dan Polish

Halaman `/settings` memiliki tab Profil, Preferensi, Notifikasi, Organisasi, Keamanan, Privasi, Audit log, dan Single sign-on (khusus owner).

- `GET /api/v1/users/me` mengembalikan nama, email read-only, locale, timezone, dan preferensi theme/locale. Preferensi default dibuat saat pertama dibaca.
- `PATCH /api/v1/users/me` menyimpan nama, locale (ID/EN), dan timezone IANA tervalidasi. Perubahan locale ikut menyinkronkan preferensi dan digunakan oleh email notifikasi.
- `PATCH /api/v1/users/me/preferences` menyimpan theme (`light`/`dark`/`system`) dan locale; web menyinkronkan pilihan ke `next-themes` dan `next-intl`.
- Tab notifikasi memakai API preferensi notifikasi yang sudah ada sehingga setiap tipe event bisa diatur in-app/email.
- Tab organisasi memakai `GET/PATCH /api/v1/organizations/current`: nama, domain registrasi yang diizinkan, dan role default. Hanya owner yang dapat menyimpan; admin/member/viewer melihat kebijakan secara read-only. Menghapus domain memberi peringatan bila ada undangan aktif di domain tersebut.
- Tab Single sign-on menyediakan pilihan provider OIDC/SAML, upload metadata XML yang diproses di browser, tabel role mapping, uji koneksi, serta konfirmasi enforcement. Secret hanya dikirim sekali dan tidak pernah ditampilkan kembali.
- Profil dan preferensi memakai skeleton loading, empty state, error dengan retry, status `aria-live`, dan fokus yang terlihat.

Polish responsif dan aksesibilitas:

- Dialog card detail menjadi full-screen di viewport kecil, dengan padding `safe-area-inset-bottom` dan padding desktop tetap.
- Aksi card/list/topbar memakai target sentuh minimal 44px di mobile lalu kembali ringkas di `sm`.
- Board tetap memakai scroll horizontal yang disengaja dan filter bar sticky; navigasi mobile tetap memakai sheet dengan fokus terkelola.
- `error.tsx` melaporkan error ke Sentry dan memindahkan fokus ke heading; `global-error.tsx` dan `not-found.tsx` tetap menjadi fallback terakhir.
- Test axe memastikan tidak ada pelanggaran critical pada app shell dan form profil. Skip link, label form, `aria-current`, dan focus ring dipertahankan.

Verifikasi:

```bash
pnpm --filter @kad/api exec vitest run tests/user.service.test.ts tests/user.integration.test.ts
pnpm --filter @kad/web exec vitest run tests/settings.test.tsx tests/app-shell.test.tsx
```

## Search dan Filter

Pencarian memakai PostgreSQL full-text search, bukan `LIKE`:

- Kolom generated `search_vector` pada `projects`, `boards`, dan `cards` memakai konfigurasi `simple` agar cocok untuk campuran Bahasa Indonesia dan Inggris.
- Bobot judul/nama `A` dan deskripsi `B`; setiap kolom memiliki index GIN. Vector diperbarui otomatis oleh PostgreSQL saat insert/update.
- `GET /api/v1/search?q=&type=&limit=&cursor=` memvalidasi query 2-100 karakter, mendukung filter tipe `project`/`board`/`card`, dan selalu di-scope ke organisasi aktif.
- Hasil diurutkan berdasarkan `ts_rank` (dibulatkan 6 desimal), lalu `updated_at` dan id. Cursor opaque berisi rank+id sehingga halaman berikutnya tidak duplikat.
- Command palette web (`Ctrl/Cmd+K`) memakai debounce 250ms, grouped results, highlight kata kunci, navigasi panah/Enter, dan state loading/empty/error dengan retry.

Filter board:

- `GET /api/v1/boards/:boardId/snapshot?assignee=&label=&due=` menerima kombinasi assignee, label, dan due date.
- Assignee harus anggota aktif organisasi; label harus milik board yang sama. ID asing/invalid menghasilkan 400 problem+json.
- `due` mendukung `overdue`, `today`, `week`, dan `none`. Batas hari dihitung memakai timezone organisasi.
- Filter diterapkan sebelum snapshot dibentuk; ETag berubah ketika filter berubah.
- UI menyimpan filter di URL (`?assignee=&label=&due=`), menampilkan chip aktif dan clear-all, mempertahankan data lama saat query berjalan, serta menampilkan empty state dengan aksi clear saat tidak ada card yang cocok.

Verifikasi:

```bash
pnpm --filter @kad/api exec vitest run tests/search.service.test.ts tests/search.integration.test.ts
pnpm --filter @kad/api exec vitest run tests/board-filters.integration.test.ts
pnpm --filter @kad/web exec vitest run tests/command-palette.test.tsx tests/board-filter-bar.test.tsx tests/board-filters.test.ts
```

## Notifications

Notifikasi in-app dan email dibuat dari event domain, bukan dipanggil manual di setiap endpoint.

- Tabel `notifications` menyimpan tipe, judul, isi, `data` jsonb, `read_at`, dan `dedupe_key` unik. Tabel `notification_preferences` menyimpan channel `in_app` dan `email` per tipe.
- Event consumer menangani `comment.mentioned`, `comment.created`, `card.assignee_added`, `card.due_soon`, `card.sprint_changed`, `sprint.started`, dan `sprint.completed`. Aksi terhadap diri sendiri tidak menghasilkan notifikasi, mention menggantikan notifikasi komentar untuk user yang sama, dan penerima tanpa akses project dilewati.
- Deduplikasi memakai `event + user + tipe` (ditambah due date untuk `card.due_soon`) sehingga event yang dikirim ulang tidak membuat notifikasi ganda.
- Job due date berjalan setiap jam, menentukan akhir hari esok pada timezone organisasi (`organizations.timezone`), dan hanya memproses card yang belum selesai.
- Event `notification.created` diteruskan ke room `user:{userId}` sehingga badge web bertambah tanpa refresh.

Endpoint:

| Endpoint                                 | Fungsi                                       |
| ---------------------------------------- | -------------------------------------------- |
| `GET /api/v1/notifications`              | Daftar notifikasi milik user + unread count. |
| `GET /api/v1/notifications/unread-count` | Jumlah notifikasi belum dibaca.              |
| `POST /api/v1/notifications/{id}/read`   | Tandai satu notifikasi dibaca.               |
| `POST /api/v1/notifications/read-all`    | Tandai semua notifikasi dibaca.              |
| `GET /api/v1/notification-preferences`   | Baca preferensi (default dibuat otomatis).   |
| `PATCH /api/v1/notification-preferences` | Ubah channel in-app/email per tipe.          |

Daftar memakai cursor pagination (maksimum 50), hanya menampilkan data user dan organisasi aktif, dan menandai `targetAvailable: false` bila board/card sudah dihapus sehingga UI menampilkan pesan tanpa navigasi.

Email dikirim lewat BullMQ queue `email-notifications` dan Nodemailer:

- Job memakai idempotency key (`jobId` hash) sehingga job duplikat tidak mengirim dua kali; Redis marker 7 hari mencegah pengiriman ulang setelah retry.
- Retry 3 kali dengan exponential backoff (4 attempt including the initial one). Kegagalan SMTP dicatat tanpa menulis alamat penerima atau isi email ke log.
- Template tersedia dalam ID/EN sesuai `users.locale`. Untuk lokal, Mailpit menangkap email di `http://localhost:8025`.
- Bila Redis atau SMTP tidak tersedia, notifikasi in-app tetap tersimpan dan request tidak gagal; kegagalan queue hanya dicatat.

Verifikasi:

```bash
pnpm --filter @kad/api exec vitest run tests/notification.service.test.ts
pnpm --filter @kad/api exec vitest run tests/notification.consumer.test.ts
pnpm --filter @kad/api exec vitest run tests/notification.integration.test.ts
pnpm --filter @kad/api exec vitest run tests/email-queue.integration.test.ts
```

## Real-time

Board changes are pushed over Socket.IO on the same HTTP server at path `/socket.io`.

- Handshake memakai access token dan `organizationId`. Token diverifikasi ulang oleh tenant service; token invalid atau kedaluwarsa ditolak dengan `connect_error` `UNAUTHENTICATED`.
- `board.join` memeriksa keanggotaan organisasi dan izin `content:read` pada project board. Board organisasi lain menghasilkan ack `{ ok: false, status: 404 }` tanpa event apa pun.
- Broadcast event memakai envelope `{ id, type, boardId, entityId, version, payload }` untuk `list.*` dan `card.*`. Event sprint dan backlog memakai room `project:{projectId}` dengan envelope `{ id, type, projectId, entityId, version, payload }`. Envelope tidak membawa isi entity, jadi client hanya menerima data dari room yang diikuti.
- Presence disimpan di Redis hash dengan TTL dan heartbeat 20 detik; member yang tidak heartbeat selama 60 detik dibersihkan. Saat Redis tidak tersedia, gateway memakai fallback in-memory per instance dan pulih otomatis.
- `GET /api/v1/boards/{boardId}/presence` mengembalikan daftar penonton untuk polling fallback.
- Redis adapter (`@socket.io/redis-adapter`) menyebarkan event antar instance API. Saat shutdown, Socket.IO dan koneksi adapter ditutup lebih dulu.
- Web memakai `useBoardRealtime` untuk board dan `useProjectRealtime` untuk halaman sprint/backlog: reconnect dengan exponential backoff, resync snapshot, deduplikasi event berdasarkan id dan versi, presence avatars, serta banner status. Bila koneksi tidak pulih dalam 10 detik, snapshot di-polling setiap 12 detik.
- `auth.expired` dipancarkan tepat saat access token kedaluwarsa; client me-refresh sesi lalu reconnect dengan token baru.

Test multi-client dan smoke 100 koneksi berjalan bersama integration test lain saat PostgreSQL tersedia:

```bash
pnpm --filter @kad/api exec vitest run tests/realtime.integration.test.ts
pnpm --filter @kad/api exec vitest run tests/realtime.smoke.integration.test.ts
```

Untuk menjalankan smoke test terhadap API yang sedang berjalan:

```bash
REALTIME_SMOKE_API_URL=http://localhost:4000 \
REALTIME_SMOKE_TOKEN=<access-token> \
REALTIME_SMOKE_ORGANIZATION_ID=<organization-id> \
REALTIME_SMOKE_BOARD_ID=<board-id> \
pnpm --filter @kad/api smoke:realtime
```

Script mencetak jumlah koneksi/join, koneksi gagal, latensi minimum/rata-rata/p95/maksimum, durasi, dan heap usage. Exit code bukan nol bila ada koneksi yang gagal.

## CI

Workflow `.github/workflows/ci.yml` berjalan pada setiap pull request dan push ke `main`:

- install dependency dengan cache pnpm,
- `pnpm audit --audit-level high`,
- `pnpm format:check`,
- `pnpm lint`,
- `pnpm typecheck`,
- `pnpm test` dengan coverage service layer minimal 80%,
- `pnpm build`,
- job Playwright terpisah untuk alur kritis di Chromium dengan artifact trace/screenshot/report.

CI juga menyalakan service container PostgreSQL 16 dan Redis 7, menerapkan migrasi Prisma, menjalankan integration test database/Redis/seed, lalu membangun dan smoke test image API dan web.

### Branch protection (manual)

Pemilik repo perlu mengaktifkan aturan berikut di **Settings → Branches** untuk `main`:

- Require status check **Lint, typecheck, test, and build** sebelum merge.
- Require branch up to date sebelum merge.
- Disallow force pushes.
- Disallow direct pushes bila tim sudah lebih dari satu orang.

## OpenAPI dan Scalar

Spesifikasi OpenAPI dihasilkan dari skema Zod melalui `@asteasolutions/zod-to-openapi`, sehingga dokumen mengikuti kontrak kode, bukan salinan manual.

| Endpoint               | Fungsi                                             |
| ---------------------- | -------------------------------------------------- |
| `/api/v1/openapi.json` | Dokumen OpenAPI 3.1 dalam format JSON.             |
| `/api/v1/docs`         | Scalar API reference yang memuat dokumen tersebut. |

Dokumen saat ini mencakup `GET /health`, `GET /ready`, dan `GET /api/v1/ping`, plus komponen `SystemStatus`, `Liveness`, `Readiness`, dan `ProblemDetails` (RFC 7807) serta skema keamanan `bearerAuth` untuk endpoint terautentikasi berikutnya.

Saat menambah endpoint, daftarkan path dan skemanya di `apps/api/src/modules/docs/openapi.ts`. Test `apps/api/tests/docs.test.ts` memeriksa dokumen dan memvalidasi respons API dengan skema yang sama, sehingga perubahan kontrak yang tidak terdokumentasi akan menggagalkan test.

## Lisensi

MIT
