# Panduan Administrator Single Sign-On (SSO)

Panduan ini menjelaskan cara menghubungkan Kerjain Aja Dulu ke identity provider (IdP) OIDC atau SAML, memetakan peran, mengaktifkan enforcement, dan memakai akses darurat. Hanya **Owner** organisasi yang dapat membaca atau mengubah konfigurasi SSO.

## Ringkasan

- Satu organisasi memakai satu provider aktif: `oidc` atau `saml`.
- Login SSO melakukan **JIT provisioning**: user dibuat atau ditautkan berdasarkan email, membership dibuat/diaktifkan, lalu role dipetakan dari claim grup.
- Semua secret disimpan terenkripsi AES-256-GCM dan tidak pernah dikembalikan API.
- Enforcement memblokir password dan login sosial untuk non-Owner. Owner memakai break-glass dengan password + 2FA.
- Belum didukung: SCIM, beberapa IdP aktif bersamaan, sinkronisasi direktori, single logout (SLO), dan assertion terenkripsi.

## Prasyarat

1. API dapat diakses publik lewat `API_PUBLIC_URL` dan web lewat `APP_URL`.
2. Set `SSO_ENCRYPTION_KEY` (minimal 32 karakter acak) di production. Bila kosong, API memakai `TWO_FACTOR_ENCRYPTION_KEY` atau turunan `JWT_REFRESH_SECRET`; sebaiknya gunakan kunci khusus agar rotasi tidak mengganggu 2FA.
3. Owner organisasi sudah memiliki 2FA aktif sebelum enforcement diaktifkan.

## Alur Konfigurasi

1. Buka **Pengaturan → Single sign-on**.
2. Pilih provider dan isi detail koneksi.
3. Simpan konfigurasi.
4. Tekan **Uji koneksi**. Enforcement belum bisa aktif sebelum uji berhasil.
5. Aktifkan **Aktifkan SSO** agar opsi login SSO tampil.
6. Aktifkan **Wajibkan SSO** dan setujui dialog konfirmasi.
7. Uji login dari jendela privat dengan akun non-owner.

Setiap perubahan konfigurasi mereset status uji. Bila enforcement sedang aktif, matikan enforcement terlebih dahulu sebelum mengubah konfigurasi.

## OIDC

### Field

| Field           | Keterangan                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------- |
| Issuer URL      | Basis issuer OIDC. API mengambil `${issuer}/.well-known/openid-configuration`.              |
| Client ID       | Client ID aplikasi di IdP.                                                                  |
| Client secret   | Secret aplikasi. Disimpan terenkripsi; kosongkan saat edit untuk mempertahankan nilai lama. |
| Email attribute | Claim berisi email, default `email`.                                                        |
| Name attribute  | Claim berisi nama, default `name`.                                                          |
| Role claim      | Claim berisi grup/peran, default `groups`.                                                  |

Redirect URI yang didaftarkan di IdP:

```
${API_PUBLIC_URL}/api/v1/auth/sso/oidc/{orgSlug}/callback
```

`orgSlug` adalah slug workspace, misalnya `kerjain-aja-dulu`.

### Microsoft Entra ID (Azure AD)

1. Buat **App registration** di Microsoft Entra admin center.
2. Tambahkan **Web** redirect URI di atas.
3. Buat **Client secret** dan salin nilainya.
4. Dari **Endpoints**, gunakan issuer `https://login.microsoftonline.com/{tenant-id}/v2.0` dan client ID aplikasi.
5. Tambahkan **App roles** atau **Groups claim** pada token. Untuk grup, aktifkan **Group claims** dan pilih grup yang relevan.
6. Pastikan claim `email` berisi email dan `email_verified` bernilai `true` (Microsoft menandai email tenant sebagai terverifikasi).
7. Isi role claim sesuai nama claim grup (biasanya `groups`) dan tambahkan rule untuk object ID atau nama grup sesuai konfigurasi IdP.

Catatan: jumlah grup yang dikirim Microsoft dibatasi; untuk organisasi besar gunakan app roles agar claim tetap kecil.

### Okta

1. Buat **OIDC Web Application**.
2. Set sign-in redirect URI ke callback di atas.
3. Salin **Client ID** dan **Client secret**.
4. Issuer biasanya `https://{yourOktaDomain}/oauth2/default` (atau authorization server khusus).
5. Tambahkan claim `groups` bertipe string array yang berisi nama grup.
6. Pastikan scope `openid profile email` diizinkan dan email pengguna terverifikasi.

### Keycloak

1. Buat **Client** bertipe OpenID Connect, access type confidential.
2. Set **Valid redirect URIs** ke callback di atas.
3. Salin client secret dari tab **Credentials**.
4. Issuer berbentuk `https://{host}/realms/{realm}`.
5. Tambahkan **Group Membership** mapper ke ID token dengan claim `groups`, lalu isi role mapping dengan nama grup Keycloak (misalnya `/admins` atau `admins`, sesuai output mapper).

## SAML 2.0

### Metadata SP

Daftarkan metadata service provider di IdP:

```
${API_PUBLIC_URL}/api/v1/auth/sso/saml/{orgSlug}/metadata
```

Metadata berisi entity ID dan Assertion Consumer Service (ACS):

```
${API_PUBLIC_URL}/api/v1/auth/sso/saml/{orgSlug}/acs
```

API menerima assertion yang **ditandatangani** (response boleh tidak ditandatangani). Assertion wajib memiliki:

- `Audience` yang sama dengan entity ID SP.
- `Recipient`/`Destination` yang sama dengan ACS.
- `NotOnOrAfter` yang belum lewat.
- `InResponseTo` yang cocok dengan AuthnRequest yang dibuat API.
- ID assertion unik; ID yang pernah dipakai ditolak (replay protection).

### Field

| Field               | Keterangan                                                                                               |
| ------------------- | -------------------------------------------------------------------------------------------------------- |
| IdP entity ID       | Opsional. Bila kosong, diambil dari metadata. Dipakai untuk memverifikasi issuer assertion.              |
| Metadata URL        | URL metadata IdP. API mengambil SSO endpoint dan sertifikat penandatangan.                               |
| Upload metadata XML | Alternatif: file diproses di browser untuk mengisi URL, entity ID, dan sertifikat. File tidak diunggah.  |
| SSO URL             | Endpoint SSO IdP bila tidak memakai metadata.                                                            |
| Sertifikat          | Sertifikat publik penandatangan IdP dalam format PEM/base64. Mendukung beberapa sertifikat untuk rotasi. |
| Email attribute     | Nama atribut email, default `email`.                                                                     |
| Name attribute      | Nama atribut nama tampilan, default `name`.                                                              |
| Role claim          | Nama atribut grup, default `groups`.                                                                     |

### Microsoft Entra ID

1. Buat **Enterprise application** → **Create your own application** → integrasi SAML.
2. **Basic SAML Configuration**:
   - Identifier (Entity ID): URL metadata SP.
   - Reply URL (ACS): URL ACS.
3. **Attributes & Claims**: tambahkan claim `email` (user.mail atau user.userprincipalname) dan `groups`.
4. Unduh **Certificate (Base64)** lalu tempel di field Sertifikat, atau isi Metadata URL dari **App Federation Metadata Url**.
5. Aktifkan **Sign SAML assertion** dan pastikan assertion ditandatangani.

### Okta

1. Buat **SAML 2.0 Web Application**.
2. Set **Single sign-on URL** ke ACS dan **Audience URI** ke metadata SP.
3. Tambahkan attribute statement `email`, `name`, dan `groups`.
4. Unduh signing certificate atau gunakan metadata URL Okta.
5. Pastikan **Assertion Signature** diaktifkan.

### Keycloak

1. Buat **Client** bertipe SAML.
2. Set **Valid redirect URIs** ke ACS dan **Master SAML Processing URL** ke ACS.
3. Set **Client ID** ke URL metadata SP (entity ID).
4. Tambahkan mapper grup ke atribut `groups`.
5. Unduh sertifikat dari tab **Keys** atau gunakan metadata descriptor Keycloak.

### Rotasi Sertifikat

- IdP biasanya menerbitkan sertifikat baru sebelum yang lama kedaluwarsa.
- Tempel **kedua** sertifikat (PEM berurutan) di field Sertifikat, atau biarkan Metadata URL mengambil kumpulan sertifikat terbaru.
- Uji koneksi lalu login SSO. Setelah IdP hanya memakai sertifikat baru, hapus sertifikat lama.

## Pemetaan Peran

Contoh:

```json
{
  "attributeMapping": { "email": "email", "name": "name" },
  "roleMapping": {
    "claim": "groups",
    "defaultRole": "viewer",
    "rules": [
      { "value": "platform-owners", "role": "owner" },
      { "value": "platform-admins", "role": "admin" },
      { "value": "staff", "role": "member" }
    ]
  }
}
```

- Rule pertama yang cocok dipakai. Nilai dibandingkan persis (case-sensitive) dengan nilai claim.
- Bila tidak ada rule yang cocok, `defaultRole` dipakai. Bila `defaultRole` kosong, default role organisasi dipakai.
- **Owner hanya dapat diberikan lewat rule eksplisit.** Fallback tidak pernah menghasilkan Owner.
- Owner yang sudah ada tidak pernah diturunkan otomatis saat login SSO, untuk mencegah hilangnya owner terakhir.

## Enforcement dan Break-Glass

Saat enforcement aktif:

- Login password dan OAuth ditolak untuk member, admin, maupun viewer dengan kode `SSO_ENFORCEMENT_ACTIVE`.
- Owner dapat memakai break-glass: password valid **dan** 2FA aktif. Tanpa 2FA, login ditolak dengan kode `SSO_BREAK_GLASS_2FA_REQUIRED`.
- Setiap break-glass dicatat sebagai audit `sso.break_glass` dan event `auth.sso.break_glass`.
- Enforcement hanya dapat diaktifkan bila:
  - SSO `enabled` dan konfigurasi lengkap.
  - Uji koneksi terakhir berstatus `success` untuk konfigurasi yang tersimpan.
  - Request menyertakan `confirmEnforcement: true`.
- Perubahan konfigurasi saat enforcement aktif ditolak dengan `SSO_ENFORCEMENT_LOCKED`. Nonaktifkan enforcement, ubah konfigurasi, uji, lalu aktifkan kembali.

### Prosedur Darurat IdP Down

1. Owner login dengan password + 2FA (break-glass).
2. Buka **Pengaturan → Single sign-on**.
3. Matikan **Wajibkan SSO** dan simpan. Member dapat login dengan password lagi.
4. Setelah IdP pulih, uji koneksi lalu aktifkan enforcement kembali.

Jangan menghapus konfigurasi SSO saat enforcement aktif; matikan enforcement terlebih dahulu.

## Keamanan

- **OIDC**: state, nonce, PKCE S256, verifikasi signature lewat JWKS, issuer, audience, expiry, dan `email_verified`. Flow cookie ditandatangani HMAC dan berumur 10 menit.
- **SAML**: signature assertion, issuer, audience, recipient, expiry, `InResponseTo`, dan replay protection berbasis ID assertion. Request ID disimpan di cache per organisasi; deployment multi-instance memerlukan sticky session atau cache bersama.
- **Secret**: client secret OIDC dienkripsi AES-256-GCM. Respons API hanya menyertakan `hasClientSecret`. Log dan audit menyaring password/secret/token.
- **URL**: metadata dan SSO URL wajib http(s), tidak boleh memuat kredensial. Gunakan HTTPS di production.
- **Tenant**: konfigurasi selalu dibaca dari organisasi aktif pada access token/membership. Owner organisasi lain tidak dapat membaca konfigurasi organisasi ini.
- **Peran**: hanya Owner yang memiliki izin `sso:read` dan `sso:manage`.

## Endpoint Referensi

| Method | Path                                       | Keterangan                           |
| ------ | ------------------------------------------ | ------------------------------------ |
| GET    | `/api/v1/organizations/current/sso`        | Baca konfigurasi (secret diredaksi). |
| PUT    | `/api/v1/organizations/current/sso`        | Simpan konfigurasi.                  |
| POST   | `/api/v1/organizations/current/sso/test`   | Uji koneksi dan simpan hasil.        |
| GET    | `/api/v1/auth/sso/{orgSlug}`               | Status publik provider/enforcement.  |
| GET    | `/api/v1/auth/sso/oidc/{orgSlug}/start`    | Mulai OIDC.                          |
| GET    | `/api/v1/auth/sso/oidc/{orgSlug}/callback` | Callback OIDC.                       |
| GET    | `/api/v1/auth/sso/saml/{orgSlug}/start`    | Mulai SAML.                          |
| POST   | `/api/v1/auth/sso/saml/{orgSlug}/acs`      | Consume assertion SAML.              |
| GET    | `/api/v1/auth/sso/saml/{orgSlug}/metadata` | Metadata SP.                         |

Semua error memakai RFC 7807 (`application/problem+json`) dengan `code` stabil, misalnya `SSO_CONFIG_INCOMPLETE`, `SSO_ENFORCEMENT_NOT_READY`, `SSO_STATE_INVALID`, dan `SSO_LOGIN_FAILED`.

## Pengujian

Unit test mencakup validasi konfigurasi, redaksi secret, pemetaan role, JIT provisioning, enforcement, dan parser metadata. Integration test menjalankan mock OIDC provider dan menandatangani assertion SAML, termasuk kasus signature invalid dan replay:

```bash
pnpm --filter @kad/api test
pnpm --filter @kad/api exec vitest run tests/sso.integration.test.ts
pnpm --filter @kad/web exec vitest run tests/sso.test.tsx
```

Mock IdP berada di `apps/api/tests/sso.integration.test.ts`; sertifikat dan key fixture ada di `apps/api/tests/fixtures/saml/`. Jangan memakai fixture tersebut di production.

## Troubleshooting

| Gejala                           | Penyebab umum                                                                                  |
| -------------------------------- | ---------------------------------------------------------------------------------------------- |
| `SSO_NOT_CONFIGURED`             | SSO belum diaktifkan, provider tidak cocok, atau slug salah.                                   |
| `SSO_CONFIG_INCOMPLETE`          | Field wajib OIDC/SAML belum lengkap atau sertifikat tidak bisa diparse.                        |
| `OIDC_ISSUER_MISMATCH`           | Issuer di discovery berbeda dengan Issuer URL yang dikonfigurasi.                              |
| `SSO_STATE_INVALID`              | Cookie flow kedaluwarsa, state tidak cocok, atau domain cookie salah.                          |
| `SSO_LOGIN_FAILED`               | Signature/issuer/audience/nonce/assertion gagal diverifikasi.                                  |
| `SSO_EMAIL_NOT_VERIFIED`         | IdP tidak mengirim `email_verified=true` (OIDC).                                               |
| `SSO_DOMAIN_NOT_ALLOWED`         | Domain email tidak ada di allowlist organisasi.                                                |
| `SSO_MEMBERSHIP_SUSPENDED`       | Membership user berstatus suspended.                                                           |
| `SSO_ENFORCEMENT_NOT_READY`      | Belum ada uji koneksi sukses untuk konfigurasi yang tersimpan.                                 |
| `SSO_BREAK_GLASS_2FA_REQUIRED`   | Owner mencoba break-glass tanpa 2FA aktif.                                                     |
| SAML `InResponseTo is not valid` | Deployment multi-instance tanpa cache/sticky session, atau flow kedaluwarsa.                   |
| SAML signature invalid           | Sertifikat salah, assertion berubah setelah ditandatangani, atau canonicalization tidak cocok. |

Untuk melihat pesan detail dari library SAML saat debugging lokal, jalankan API dengan `NODE_DEBUG=node-saml`. Jangan aktifkan debug di production karena dapat menulis data assertion ke log.
