# ADR 0004 — Autentikasi dan Sesi

- **Status:** Accepted
- **Tanggal:** 2026-12-13
- **Konteks:** Web dan API berada di origin berbeda pada development dan dapat dipisah subdomain pada production.

## Konteks

Access token di localStorage rentan XSS. Cookie untuk access token menambah kerumitan CSRF di setiap request API. Refresh token berumur panjang harus bisa dicabut dan mendeteksi pencurian.

## Keputusan

- **Access token:** JWT HS256, umur 15 menit, disimpan di memori web, dikirim lewat header `Authorization: Bearer`.
- **Refresh token:** string acak 32 byte, disimpan sebagai hash SHA-256, dikirim sebagai cookie `kad_refresh` (`HttpOnly`, `SameSite=Lax`, `Secure` di production), umur 30 hari.
- **Rotasi:** setiap refresh mencabut token lama dan menerbitkan token baru dalam family yang sama. Pemakaian ulang token lama mencabut seluruh family.
- **CSRF:** double-submit cookie `kad_csrf` (dapat dibaca JavaScript) + header `X-CSRF-Token` untuk refresh dan logout.
- **Password:** Argon2id, panjang 12–128, dummy hash untuk menyamakan waktu login email tidak dikenal.
- **Token sekali pakai:** verifikasi email, reset password, dan undangan disimpan sebagai hash SHA-256 dengan masa berlaku dan status used/revoked.
- **OAuth:** authorization code + PKCE S256 + state cookie 10 menit; email provider wajib terverifikasi.
- **Rate limit:** Redis fixed window per IP dan per email (email di-hash).

## Konsekuensi

**Positif**

- XSS tidak bisa mencuri refresh token.
- Access token bocor hanya berlaku 15 menit.
- Deteksi reuse refresh token mencabut sesi yang dicuri.
- API tetap stateless untuk request biasa.

**Negatif**

- Web harus menangani refresh otomatis dan retry request.
- CSRF token perlu disinkronkan di dua origin.
- Logout harus memanggil API, bukan hanya menghapus state lokal.

**Mitigasi**

- Web mencoba refresh saat halaman auth dibuka dan saat access token kedaluwarsa.
- Cookie domain dapat dikonfigurasi untuk subdomain.
- Test mencakup rotasi, reuse, konkurensi refresh, CSRF, dan rate limit.

## Alternatif yang ditolak

- **Session cookie server-side untuk semua request:** sederhana, tetapi menambah lookup Redis/DB di setiap request dan kurang cocok untuk API lintas origin.
- **Access token di localStorage:** mudah, tetapi tidak dapat dipertahankan setelah review keamanan.
