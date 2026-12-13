# Pemulihan 2FA dan Lockout

Panduan ini untuk pengguna dan admin yang mengaktifkan autentikasi dua faktor (TOTP) di Kerjain Aja Dulu.

## Enrollment

1. Buka **Pengaturan → Keamanan** lalu pilih **Aktifkan dua faktor**.
2. Pindai QR code dengan aplikasi authenticator (Google Authenticator, 1Password, Authy, dan sejenisnya), atau masukkan secret secara manual.
3. Masukkan kode 6 digit. Setelah valid, 10 recovery code ditampilkan satu kali.
4. Simpan recovery code di tempat aman dan offline. Server hanya menyimpan hash; kode asli tidak dapat ditampilkan lagi.

Secret TOTP disimpan terenkripsi AES-256-GCM. Kunci diturunkan dari `TWO_FACTOR_ENCRYPTION_KEY`; jika variabel itu kosong, server memakai turunan `JWT_REFRESH_SECRET`. Ganti kunci hanya dengan prosedur rotasi yang terkontrol.

## Login dengan 2FA

1. Masukkan email dan password. Jika 2FA aktif, API mengembalikan `202` dengan challenge token berumur 5 menit.
2. Masukkan kode authenticator, atau pilih **Pakai kode recovery**.
3. Setelah berhasil, sesi baru dibuat dan challenge tidak dapat dipakai ulang.

Setiap challenge dibatasi 5 percobaan. Percobaan berikutnya mengembalikan `429 TWO_FACTOR_RATE_LIMITED`. Mulai login baru untuk mendapatkan challenge baru.

## Kehilangan Perangkat

Gunakan salah satu recovery code. Setiap kode hanya berlaku sekali dan langsung dihapus dari daftar setelah dipakai. Jika semua recovery code habis:

1. Hubungi owner atau admin organisasi.
2. Admin memverifikasi identitas pengguna melalui kanal internal.
3. Admin membantu proses reset akun sesuai kebijakan organisasi. Fitur ini tidak menyediakan bypass 2FA melalui API.

## Regenerasi dan Nonaktifkan

- **Buat ulang kode recovery** memerlukan kode authenticator yang valid. Semua kode lama langsung tidak berlaku.
- **Nonaktifkan 2FA** memerlukan password atau kode authenticator yang valid.
- Aksi aktif, nonaktif, dan regenerasi dicatat di audit log organisasi.

## Lockout dan Dukungan

- Challenge kedaluwarsa setelah 5 menit; pengguna dapat memulai login ulang.
- Setelah 5 kode salah, challenge dikunci dan pengguna harus login ulang.
- Jangan pernah mengirim secret, recovery code, atau challenge token melalui tiket dukungan.
- Log server tidak mencatat secret atau kode. Kegagalan dicatat hanya dengan nama event, user id, dan jumlah percobaan.

## Verifikasi

```bash
pnpm --filter @kad/api test
pnpm --filter @kad/api test:integration
pnpm --filter @kad/web test
```

Test keamanan mencakup verifikasi kode, penolakan kode salah, single-use recovery code, batas percobaan challenge, disable dengan password atau kode, dan akses audit oleh non-admin.
