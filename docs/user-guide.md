# Panduan Pengguna

Panduan ini menjelaskan cara memakai Kerjain Aja Dulu untuk mengelola project, board, dan pekerjaan tim. Semua contoh memakai Bahasa Indonesia; bahasa Inggris tersedia lewat tombol globe di topbar.

## Masuk dan Akun Demo

1. Buka `http://localhost:3000/login`.
2. Masukkan email dan password.
3. Setelah masuk, kamu diarahkan ke `/dashboard`.

Untuk mencoba cepat dari data seed:

| Peran  | Email                           | Password                       |
| ------ | ------------------------------- | ------------------------------ |
| Owner  | `owner@kerjain-aja-dulu.local`  | `correct horse battery staple` |
| Admin  | `admin@kerjain-aja-dulu.local`  | `correct horse battery staple` |
| Member | `member@kerjain-aja-dulu.local` | `correct horse battery staple` |
| Viewer | `viewer@kerjain-aja-dulu.local` | `correct horse battery staple` |

Password demo mengikuti `SEED_DEMO_PASSWORD` di `apps/api/.env`. Jika nilainya diubah, jalankan ulang seed. Jangan memakai akun demo di production.

- Lupa password memakai tautan reset yang berlaku 30 menit dan hanya bisa dipakai sekali.
- Registrasi mandiri hanya terbuka untuk domain email yang diizinkan owner organisasi.
- Sesi login disimpan lewat refresh cookie httpOnly; access token tidak disimpan di localStorage.

## Peran dan Hak Akses

| Aksi                                   | Owner | Admin | Member | Viewer |
| -------------------------------------- | :---: | :---: | :----: | :----: |
| Melihat organisasi, anggota, dan board |  ya   |  ya   |   ya   |   ya   |
| Mengubah pengaturan organisasi         |  ya   | tidak | tidak  | tidak  |
| Mengundang dan mengelola anggota       |  ya   |  ya   | tidak  | tidak  |
| Membuat dan mengubah project/board     |  ya   |  ya   |   ya   | tidak  |
| Menghapus project                      |  ya   |  ya   | tidak  | tidak  |
| Membuat card, komentar, dan lampiran   |  ya   |  ya   |   ya   | tidak  |
| Membaca dan memfavoritkan              |  ya   |  ya   |   ya   |   ya   |

Owner/Admin dapat menurunkan role Member menjadi Viewer pada satu project tanpa mengubah role organisasi. Override hanya bisa menurunkan, tidak pernah menaikkan.

## Dashboard dan Navigasi

- **Dashboard** menampilkan ringkasan pekerjaan dan status koneksi API.
- **Proyek** berisi daftar project aktif dan arsip.
- **Tim** dipakai owner/admin untuk mengundang anggota dan mengubah peran.
- **Pengaturan** berisi profil, preferensi tampilan, channel notifikasi, dan pengaturan organisasi.
- Di layar kecil, sidebar diganti tombol menu. Tombol "Lewati ke konten" muncul saat fokus keyboard.

## Project dan Board

### Membuat project

1. Buka **Proyek** lalu pilih **Proyek baru**.
2. Isi nama dan key 2–10 huruf/angka. Key menjadi huruf besar dan harus unik dalam organisasi.
3. Deskripsi opsional, lalu simpan.

Project dapat difavoritkan, diarsipkan, atau dipulihkan. Project yang diarsipkan tidak hilang dan masih bisa dibuka dari filter **Arsip**.

### Membuat board

1. Buka project, lalu pilih **Board baru**.
2. Isi nama dan pilih background.
3. Board baru terbuka dengan kanvas kosong; tambahkan list pertama.

Board mendukung drag-and-drop list dan card. Urutan tersimpan di server, sehingga anggota lain melihat posisi yang sama.

## List dan Card

- **Tambah list** membuat kolom baru. Nama list maksimal 80 karakter.
- **Tambah card** membuat card di list tersebut. Judul maksimal 200 karakter.
- Card dapat dipindah antar list pada board yang sama. Pindah ke board lain tidak diizinkan.
- Menu card menyediakan **Buka card** dan **Hapus card**. Penghapusan menyembunyikan card dari board.
- List dapat diganti nama atau diarsipkan dari menu list.

### Keyboard

- `Tab` berpindah antar kontrol.
- Panah atas/bawah berpindah card dalam list; panah kiri/kanan berpindah list.
- `M` masuk mode pindah untuk card yang sedang fokus, lalu panah memilih tujuan, `Enter` menyimpan, `Escape` membatalkan.
- `Space` mengangkat card untuk drag-and-drop keyboard, panah memindahkan, `Space`/`Enter` menjatuhkan, `Escape` membatalkan.
- `Ctrl/Cmd + K` membuka pencarian.

## Detail Card

Klik **Buka card** untuk membuka dialog detail:

- **Judul dan deskripsi** — deskripsi mendukung Markdown aman (tanpa HTML mentah). Tautan hanya boleh `http`, `https`, atau `mailto`.
- **Assignee** — hanya anggota aktif organisasi. Card dapat punya beberapa assignee.
- **Label** — label milik board yang sama. Label dapat dibuat, diubah, atau dihapus dari dialog.
- **Tenggat** — tanggal, dengan penanda terlambat atau segera jatuh tempo.
- **Checklist** — item dapat dicentang, diurutkan, dan dihapus.
- **Subtask** — satu level di bawah card induk; subtask tidak bisa punya subtask lagi.
- **Lampiran** — maksimal 25 MB per file. Tipe yang diizinkan: gambar, PDF, DOCX, XLSX, TXT, dan ZIP. File diunggah langsung ke object storage lewat URL sementara.
- **Komentar** — tulis komentar dan sebut anggota dengan `@nama`. Mention mengirim notifikasi. Penulis, admin, dan owner dapat mengubah atau menghapus komentar.
- **Aktivitas** — riwayat perubahan card dalam urutan waktu.

Jika ada perubahan yang belum disimpan, menutup dialog akan meminta konfirmasi.

## Sprint dan Backlog

- Buka **Proyek → Sprint** untuk membuka perencanaan sprint dan backlog.
- Setiap card memiliki tipe **Task**, **Bug**, atau **Story**. Tipe dapat diubah dari detail card dan tampil sebagai badge di board.
- **Sprint baru** dibuat dengan status terencana. Isi nama, tujuan opsional, tanggal mulai, dan tanggal selesai. Tanggal selesai tidak boleh lebih awal dari tanggal mulai.
- **Mulai** mengubah sprint terencana menjadi satu-satunya sprint aktif di proyek. Sprint aktif lain harus diselesaikan lebih dulu.
- **Board sprint** hanya menampilkan card yang berada di sprint aktif, dikelompokkan per list.
- **Backlog** berisi card yang tidak berada di sprint. Gunakan tombol naik/turun untuk mengurutkan, atau pilih sprint lalu **Masukkan ke sprint**.
- **Selesaikan** sprint membuka pilihan carry-over: card yang belum selesai kembali ke backlog atau dipindahkan ke sprint lain yang masih terbuka. Card yang sudah selesai tetap tersimpan di sprint.
- Sprint terencana dapat diubah atau dihapus. Menghapus sprint mengembalikan card-nya ke backlog.
- Perubahan sprint tercatat di aktivitas dan dikirim ke notifikasi serta update realtime.

## Laporan

- Buka **Laporan** di navigasi utama. Pilih project, sprint, dan rentang tanggal; filter tersimpan di URL sehingga bisa dibagikan.
- Kartu ringkasan menampilkan total card, selesai, lewat tenggat, dan tanpa assignee.
- Chart beban kerja menampilkan card per anggota; burndown memakai snapshot sprint harian; throughput menampilkan card selesai per sprint.
- Angka mengikuti role efektif project. Card subtask dan card terhapus tidak dihitung.
- Gunakan **Coba lagi** bila request gagal. Bila project belum punya card atau sprint selesai, empty state menjelaskan langkah berikutnya.

## Otomasi

- Buka **Proyek → Otomasi**. Hanya Owner/Admin project yang dapat membuat atau mengubah aturan.
- Pilih list asal (opsional) dan list tujuan, lalu tambahkan aksi: assign anggota, tambah/hapus label, atau kirim notifikasi.
- Aktifkan/nonaktifkan aturan lewat tombol **Aktifkan/Nonaktifkan**. Setiap eksekusi tercatat di **Log eksekusi** beserta status dan hasil tiap aksi.
- Jika target anggota/label sudah tidak valid, eksekusi ditandai gagal dengan alasan. Automation tidak memindahkan card, sehingga tidak memicu loop.

## Keamanan dan Audit

- Buka **Pengaturan → Keamanan** untuk mengaktifkan autentikasi dua faktor. Pindai QR atau masukkan secret, lalu verifikasi kode 6 digit.
- Simpan 10 recovery code yang ditampilkan sekali. Setiap kode hanya bisa dipakai sekali.
- Saat login, masukkan kode authenticator atau pilih **Pakai kode recovery**. Setelah 5 kode salah, challenge dikunci; mulai login baru.
- **Buat ulang kode** memerlukan kode authenticator aktif. **Nonaktifkan** memerlukan password atau kode valid.
- Owner/Admin dapat membuka **Pengaturan → Audit log** untuk memfilter aktor, aksi, dan tanggal, lalu membuka detail metadata.

## Privasi

- Buka **Pengaturan → Privasi** lalu **Minta ekspor** untuk membuat arsip JSON. Status berubah dari antrean, diproses, siap, atau gagal. Unduhan memakai tautan bertanda tangan yang kedaluwarsa.
- **Hapus akun** memerlukan konfirmasi berlapis (kata konfirmasi + password/kode 2FA). Owner aktif terakhir harus mentransfer kepemilikan lebih dulu.
- Akun langsung nonaktif selama masa tenggang 30 hari. Setelah itu profil dianonimkan. Pembatalan dapat dilakukan dari halaman login dengan email dan password.
- Owner dapat mengatur retensi activity, notifikasi, dan file export di bagian **Retensi data**.

## Custom Field

- Buka **Proyek → Custom field** untuk mengelola field khusus project.
- Field dapat bertipe **Teks**, **Angka**, **Tanggal**, atau **Pilihan**. Field pilihan wajib memiliki minimal satu opsi unik.
- Hanya Owner dan Admin project yang dapat membuat, mengubah, atau menghapus definisi. Member dapat mengisi nilai; Viewer hanya membaca.
- Key field unik per project dan hanya boleh berisi huruf kecil, angka, dan underscore. Tipe field tidak dapat diubah selama masih ada nilai.
- Nilai field tampil di detail card sesuai tipenya. Field bertanda **Wajib** tidak boleh dikosongkan.
- Filter board mendukung setiap custom field. Filter teks mencari sebagian kata tanpa membedakan huruf besar/kecil, pilihan mencocokkan opsi, angka harus numerik, dan tanggal memakai format `YYYY-MM-DD`. Filter disimpan di URL.
- Menghapus field juga menghapus seluruh nilainya di card.

## Tampilan Daftar dan Kalender

- Buka **Proyek → Daftar** atau **Proyek → Kalender**. Kedua tampilan juga bisa dibuka dari header board dan membawa filter yang sedang aktif.
- Filter bersama mencakup penerima tugas, label, tenggat, dan custom field. Filter disimpan di URL sehingga bisa dibagikan dan tetap sama saat berpindah antara daftar dan kalender.
- **Daftar** menampilkan card dari seluruh board aktif dalam project. Klik judul kolom untuk mengurutkan berdasarkan card, penerima, tenggat, status, atau waktu diperbarui. Gunakan **Muat lebih banyak** untuk halaman berikutnya.
- **Kalender** menampilkan card berdasarkan due date pada bulan berjalan. Di desktop tampil grid bulanan; di mobile tampil agenda per tanggal. Gunakan tombol bulan sebelumnya/berikutnya atau **Hari ini**.
- Kartu tanpa due date hanya muncul di tampilan daftar. Tanggal kalender mengikuti timezone aplikasi/organisasi.
- Klik card di daftar maupun kalender untuk membuka detail card.

## Pencarian dan Filter

- Tekan `Ctrl/Cmd + K` atau klik tombol cari di topbar.
- Kata kunci minimal 2 karakter. Hasil dikelompokkan menjadi project, board, dan card.
- Pilih hasil dengan mouse atau panah + `Enter`.
- Filter board tersedia untuk assignee, label, tenggat (`Lewat tenggat`, `Hari ini`, `7 hari ke depan`, `Tanpa tenggat`), dan custom field. Filter disimpan di URL sehingga bisa dibagikan.

## Notifikasi

- Lonceng di topbar menampilkan jumlah notifikasi belum dibaca.
- Notifikasi muncul untuk mention, penugasan, komentar, tenggat, perubahan sprint, dan perpindahan card antara sprint dan backlog.
- Gunakan filter **Semua/Belum dibaca**, tandai satu, atau **Tandai semua dibaca**.
- Channel in-app dan email dapat diatur per tipe di **Pengaturan → Notifikasi**.
- Jika board atau card sudah dihapus, notifikasi menampilkan keterangan tanpa tautan.

## Pengaturan

- **Profil:** nama tampilan, email read-only, bahasa, dan zona waktu.
- **Preferensi:** tema terang/gelap/sistem dan bahasa. Perubahan langsung diterapkan.
- **Notifikasi:** aktifkan atau matikan in-app/email per tipe event.
- **Keamanan:** aktifkan 2FA, kelola recovery code, dan nonaktifkan 2FA.
- **Privasi:** export data, hapus akun, dan atur retensi (Owner).
- **Audit log:** cari aksi sensitif organisasi (Owner/Admin).
- **Organisasi:** nama workspace, domain pendaftaran mandiri, dan role default. Hanya owner yang dapat menyimpan.

## Tips dan Batasan

- Gunakan key project yang singkat dan konsisten, misalnya `WEB`, `MOB`, atau `OPS`.
- Board dengan 500 card tetap dapat dimuat; gunakan filter untuk mempersempit pekerjaan.
- Semua data terikat ke organisasi. Membuka tautan resource milik organisasi lain akan menghasilkan "tidak ditemukan".
- Jika sesi berakhir, aplikasi mencoba refresh otomatis. Bila gagal, kamu diarahkan untuk masuk kembali.

## Bantuan

- Panduan developer dan arsitektur: [`docs/developer-guide.md`](developer-guide.md)
- Pemulihan 2FA: [`docs/security/two-factor-recovery.md`](security/two-factor-recovery.md)
- Penanganan data pribadi: [`docs/privacy/data-handling.md`](privacy/data-handling.md)
- Hasil review keamanan: [`docs/security/asvs-level-2-review.md`](security/asvs-level-2-review.md)
- Laporan bug: buat issue di repository GitHub dengan langkah reproduksi dan versi commit.
