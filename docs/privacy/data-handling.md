# Penanganan Data Pribadi

Dokumen ini menjelaskan bagaimana Kerjain Aja Dulu memenuhi praktik dasar UU PDP untuk anggota organisasi: ekspor data, penghapusan akun, dan retensi.

## Peran dan Dasar

- Organisasi adalah pengendali data untuk data project, board, card, dan komentar.
- Pengguna dapat meminta salinan data pribadinya dan meminta penghapusan akun.
- Data yang masih diperlukan untuk kewajiban hukum atau audit tidak ikut dihapus sebelum masa retensi berakhir.

## Ekspor Data Pribadi

1. Buka **Pengaturan → Privasi** lalu pilih **Minta ekspor**.
2. Permintaan dibuat sebagai job asynchronous. Status berubah dari `queued` menjadi `processing`, lalu `ready` atau `failed`.
3. File JSON berisi profil, keanggotaan organisasi, preferensi, project dan card yang dibuat, assignment, komentar, activity, notifikasi, dan metadata attachment.
4. File disimpan di object storage dengan enkripsi server-side dan hanya dapat diunduh melalui signed URL berumur 5 menit.
5. Tautan kedaluwarsa 24 jam setelah file siap. Job retensi menghapus file dan baris export setelahnya.
6. Password, secret TOTP, recovery code, dan token sesi tidak pernah dimasukkan ke file ekspor.

Status dan unduhan dapat diakses melalui:

- `GET /api/v1/privacy/exports`
- `POST /api/v1/privacy/exports`
- `GET /api/v1/privacy/exports/:id/download`

## Penghapusan Akun

1. Buka **Pengaturan → Privasi → Hapus akun**.
2. Konfirmasi dengan password atau kode 2FA dan ketik kata konfirmasi.
3. Sistem menolak permintaan dengan `409 LAST_OWNER` jika pengguna adalah owner aktif terakhir di sebuah organisasi. Transfer kepemilikan terlebih dahulu.
4. Akun langsung dinonaktifkan dan seluruh refresh token dicabut. Masa tenggang 30 hari dimulai.
5. Selama masa tenggang, pengguna dapat membatalkan dengan kredensialnya melalui halaman login atau `POST /api/v1/privacy/account-deletion/cancel`.
6. Setelah masa tenggang, job harian menganonimkan profil: email diganti alamat `@anonymized.invalid`, nama dan password dihapus, akun OAuth, token, secret TOTP, dan preferensi notifikasi dihapus. Baris pengguna tetap ada sebagai tombstone agar referensi komentar dan activity tidak kehilangan integritas.
7. Status penghapusan dicatat di audit log organisasi.

Endpoint:

- `GET /api/v1/privacy/account-deletion`
- `POST /api/v1/privacy/account-deletion`
- `DELETE /api/v1/privacy/account-deletion`
- `POST /api/v1/privacy/account-deletion/cancel`

## Retensi Data

Owner organisasi dapat mengatur:

| Pengaturan          | Default  | Rentang     |
| ------------------- | -------- | ----------- |
| Activity            | 365 hari | 7–3650 hari |
| Notifikasi          | 180 hari | 7–3650 hari |
| File ekspor pribadi | 24 jam   | 1–720 jam   |

Endpoint `GET/PATCH /api/v1/organizations/current/retention` menyimpan kebijakan per organisasi. Job cleanup berjalan setiap hari pukul 03:15 dan mencatat jumlah data yang dihapus ke audit log (`privacy.cleanup_completed`). Selain activity dan notifikasi, log eksekusi automation yang lebih lama dari batas activity ikut dibersihkan. Cleanup bersifat idempoten dan tidak menghapus data yang masih berada dalam batas retensi.

Retensi backup dan data legal khusus berada di luar lingkup fitur ini.

## Keamanan dan Log

- Audit log bersifat append-only. Trigger database menolak `UPDATE`, dan API tidak menyediakan endpoint hapus.
- Metadata audit menyaring field sensitif seperti password, token, secret, kode OTP, dan cookie sebelum disimpan.
- IP dan user agent dicatat untuk aksi sensitif bila tersedia.
- Hanya owner dan admin yang dapat membaca audit log organisasi.

## Verifikasi

```bash
pnpm --filter @kad/api test
pnpm --filter @kad/api test:integration
pnpm --filter @kad/web test
```

Test privasi mencakup otorisasi export, expiry, cleanup retensi, penolakan last owner, pembatalan, dan anonimisasi.
