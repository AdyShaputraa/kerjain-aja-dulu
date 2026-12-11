# Contributing to Kerjain Aja Dulu

Terima kasih sudah berkontribusi. Dokumen ini menjelaskan alur kerja Git yang wajib diikuti agar setiap perubahan dapat ditelusuri ke issue GitHub-nya.

Repo ini adalah proyek open-source dengan lisensi MIT: aplikasi manajemen proyek dan tugas internal yang dapat dipakai perusahaan mana pun. Backlog dikelola sebagai GitHub Issues dua level: **Epic** dan **Story**.

## Prasyarat

- Git
- Node.js sesuai `.nvmrc` (tersedia setelah story E0.1 selesai)
- pnpm
- Akses ke repo `AdyShaputraa/kerjain-aja-dulu`

## Sebelum Mulai

1. Buka [halaman Issues](https://github.com/AdyShaputraa/kerjain-aja-dulu/issues) dan pilih issue berlabel `type:story`.
2. Pastikan seluruh `Blocked by` pada issue tersebut sudah **closed**.
3. Assign issue ke diri sendiri atau tulis komentar singkat bahwa kamu mengerjakannya.
4. Baca seluruh body issue: **Konteks**, **Tujuan**, **Lingkup**, **Spesifikasi Teknis**, **Acceptance Criteria**, **Tugas**, dan **Definition of Done**.
5. Issue pertama yang tidak punya blocker adalah **#26 — Initialize Turborepo and pnpm workspace**. Setelah issue itu selesai, story lain terbuka sesuai graf dependensi.

## Alur Kerja

### 1. Ambil issue di GitHub

- Pilih satu issue story. Satu issue = satu branch = satu PR.
- Jangan mengerjakan dua issue dalam satu PR.
- Jika issue ternyata terlalu besar, pecah menjadi issue baru dan diskusikan di komentar issue lama.

### 2. Buat branch baru

Selalu mulai dari `main` terbaru.

```bash
git checkout main
git pull origin main
git checkout -b <type>/<nomor-issue>-<slug-pendek>
```

Format nama branch:

```text
<type>/<nomor-issue>-<slug-pendek>
```

Contoh:

```text
feat/26-init-turborepo-workspace
fix/72-card-move-concurrency
docs/47-local-development-setup
```

Gunakan `type` yang sama dengan tipe commit utama (lihat langkah 4).

### 3. Kerjakan task

- Implementasikan sesuai **Spesifikasi Teknis** dan **Tugas** pada issue.
- Penuhi semua **Acceptance Criteria**, termasuk kasus gagal, otorisasi, dan tenant scoping.
- Tambahkan atau perbarui unit/integration test untuk logika baru.
- Untuk story UI, sertakan state loading, empty, error, responsivitas, dan aksesibilitas sesuai design system.
- Jalankan verifikasi lokal:

```bash
pnpm lint
pnpm typecheck
pnpm test
```

Perintah tambahan (integration/E2E) tercantum di **Definition of Done** masing-masing issue.

### 4. Commit sesuai task

Semua commit wajib mengikuti **Conventional Commits**.

```text
<type>(<scope>): <description>

<body penjelasan teknis>

Closes #<nomor-issue>
```

Tipe yang dipakai:

| Type       | Kapan dipakai                                 |
| ---------- | --------------------------------------------- |
| `feat`     | Fitur baru                                    |
| `fix`      | Perbaikan bug                                 |
| `docs`     | Dokumentasi                                   |
| `refactor` | Perubahan struktur tanpa perubahan perilaku   |
| `test`     | Penambahan atau perbaikan test                |
| `chore`    | Tooling, dependency, atau task runner         |
| `ci`       | Workflow CI                                   |
| `build`    | Build system dan Dockerfile                   |
| `perf`     | Perbaikan performa                            |
| `style`    | Format atau whitespace tanpa perubahan logika |

Aturan penulisan:

- `description` memakai imperative mood, huruf kecil, tanpa titik di akhir, maksimal sekitar 72 karakter.
- `scope` opsional dan mengikuti nama modul/area, misalnya `auth`, `board-ui`, `ci`, `docs`.
- Body commit menjelaskan **apa yang dikerjakan**, **keputusan teknis penting**, dan **bagaimana dites**.
- Footer `Closes #N` wajib agar issue otomatis tertutup saat PR merge.
- Pecah pekerjaan menjadi commit kecil; setiap commit idealnya tetap lolos lint dan typecheck.

Contoh:

```text
feat(api): add refresh token rotation with reuse detection

- add RefreshToken model with family_id, token_hash, and replaced_by_id
- rotate token atomically and revoke the whole family on reuse
- emit auth.token.rotated and auth.token.reuse_detected events
- cover expiry, reuse, and concurrent refresh in integration tests

Closes #52
```

Setelah story E0.1-S3 (#28) selesai, commitlint akan memvalidasi format pesan commit secara otomatis. Sebelum itu, ikuti format ini secara manual.

### 5. Push ke remote dan buka PR

```bash
git push -u origin <nama-branch>
```

Buka Pull Request ke `main` dengan ketentuan:

- **Judul PR** mengikuti conventional commit dan menyertakan nomor issue, contoh:
  `feat(api): add refresh token rotation with reuse detection (#52)`
- **Description PR** memuat ringkasan, daftar perubahan, cara verifikasi, dan `Closes #N`.
- Sertakan screenshot atau rekaman layar bila mengubah UI.
- Tandai sebagai **draft** bila pekerjaan belum siap direview.

Template description PR:

```markdown
## Ringkasan

<jelaskan tujuan perubahan dalam 1-2 kalimat>

## Perubahan

- ...
- ...

## Verifikasi

- [ ] `pnpm lint`
- [ ] `pnpm typecheck`
- [ ] `pnpm test`
- [ ] Test tambahan sesuai Definition of Done
- [ ] Dicek manual di browser (bila UI berubah)

## Catatan

<keputusan teknis, trade-off, atau hal yang perlu diperhatikan reviewer>

Closes #<nomor-issue>
```

### 6. Merge ke `main`

- PR hanya boleh di-merge setelah **seluruh CI hijau**.
- Jangan merge PR dengan CI merah; perbaiki di branch yang sama, push ulang, lalu tunggu CI selesai.
- Gunakan **Squash and merge** agar `main` memiliki satu commit conventional per task. Judul PR menjadi pesan commit.
- Hapus branch remote setelah merge.
- Jangan push langsung ke `main`.

Status saat ini:

- Workflow CI dibuat lewat story E0.2 (#44–#46).
- Branch protection diterapkan manual oleh pemilik repo: wajib status check CI dan melarang force-push.
- Sebelum CI dan branch protection aktif, jalankan verifikasi lokal dan minta pemilik repo memeriksa PR sebelum merge.

### 7. Sync `main` di lokal

Setelah PR merge:

```bash
git checkout main
git pull origin main
git branch -d <nama-branch>
git fetch --prune
```

## Menutup PR yang Sudah Dikerjakan

### Sebelum merge

1. Centang semua item **Tugas** dan **Acceptance Criteria** di body issue.
2. Pastikan **Definition of Done** terpenuhi dan CI hijau.
3. Resolve konflik dengan `main` bila ada:

```bash
git fetch origin
git rebase origin/main
```

4. Minta pemeriksaan pemilik repo bila branch protection belum aktif.

### Saat merge

5. Merge dengan **Squash and merge**. PR otomatis tertutup, dan issue terkait otomatis tertutup karena footer `Closes #N`.
6. Hapus branch remote lewat tombol **Delete branch** setelah merge.

### Setelah merge

7. Buka issue terkait dan pastikan statusnya **CLOSED**.
8. Checklist story di body epic akan **tercentang otomatis** oleh GitHub karena merujuk nomor issue.
9. Jalankan langkah 7: sync `main` lokal dan hapus branch lokal.

### Bila PR dibatalkan atau ditinggalkan

10. Close PR **tanpa merge** dan tulis komentar alasan: pendekatan berubah, issue dipecah, atau dikerjakan ulang.
11. **Jangan close issue secara manual.** Biarkan issue tetap open dan lepas assignee agar bisa diambil kembali.
12. Revisi atas review tetap di PR yang sama dengan push ke branch yang sama. Jangan buka PR baru untuk task yang sama.

### Aturan follow-up

13. PR yang sudah close **tidak dibuka kembali**. Bug atau pekerjaan lanjutan setelah merge harus dibuat sebagai issue baru dan PR baru.

## Aturan Penting

- Satu issue = satu branch = satu PR.
- Jangan commit secret, token, atau data sensitif.
- Jangan mengubah keputusan arsitektur di issue tanpa diskusi.
- Jangan menutup issue secara manual; biarkan `Closes #N` yang menutupnya.
- Jangan force-push ke `main`.
- Jangan reopen PR yang sudah closed; buat issue dan PR baru untuk follow-up.
- Untuk perubahan UI, sertakan bukti visual dan pastikan aksesibilitas tetap terjaga.

## Definition of Done

Sebelum meminta review, pastikan:

- [ ] Lolos lint, typecheck, dan seluruh tes di CI
- [ ] Unit/integration test untuk logika baru; E2E bila alur kritis
- [ ] Otorisasi dan tenant scoping teruji
- [ ] OpenAPI dan dokumentasi diperbarui bila ada perubahan
- [ ] Tidak ada secret atau data sensitif di kode maupun log
- [ ] PR merujuk `Closes #N` dan memakai Conventional Commits
