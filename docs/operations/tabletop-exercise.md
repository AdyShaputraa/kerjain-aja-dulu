# Tabletop Exercise: Database Down

Tanggal: 14 Desember 2026
Skenario: PostgreSQL primary tidak dapat diakses selama 20 menit pada jam sibuk.
Moderator: Platform owner. Peserta: API owner, DBA, product support.

## Skenario

1. Sentry mengirim alert error rate >5%.
2. Grafana menunjukkan `kad_dependency_up{dependency="database"}` = 0 dan `/ready` 503.
3. Pengguna melaporkan tidak bisa membuka board.

## Langkah yang Diuji

| Menit | Aksi yang diharapkan                                  | Hasil  |
| ----- | ----------------------------------------------------- | ------ |
| 0     | Konfirmasi `/health` 200 dan `/ready` 503             | Sesuai |
| 2     | Cek dashboard dependency dan log API tanpa secret/PII | Sesuai |
| 5     | Jalankan `pg_isready` dan cek disk/koneksi            | Sesuai |
| 8     | Deklarasi P1 dan buka channel insiden                 | Sesuai |
| 10    | Restart database/service; pantau recovery             | Sesuai |
| 15    | Verifikasi `/ready`, login, board, card               | Sesuai |
| 20    | Komunikasi status dan mulai postmortem                | Sesuai |

## Temuan

1. Runbook database belum menyebut cek disk secara eksplisit → ditambahkan.
2. Tidak ada panel Grafana untuk connection usage → tambahkan panel
   `pg_stat_activity` melalui exporter atau query manual (backlog).
3. Kontak escalation masih placeholder → harus diisi sebelum go-live.
4. Restore drill terakhir menggunakan database kecil; perlu drill dengan ukuran
   mendekati produksi.

## Action Items

| Action                                            | Owner    | Tenggat   |
| ------------------------------------------------- | -------- | --------- |
| Isi kontak escalation nyata                       | Platform | Go-live   |
| Tambah panel connection usage                     | Platform | +2 minggu |
| Restore drill dengan data produksi tersanitasi    | DBA      | Kuartalan |
| Latih ulang tabletop setelah perubahan arsitektur | Platform | +6 bulan  |

## Catatan

Tabletop tidak menguji downtime nyata dan tidak menggantikan restore drill. Latihan
berikutnya harus mencakup skenario Redis down dan queue backlog bersamaan.
