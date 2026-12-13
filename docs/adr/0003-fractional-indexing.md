# ADR 0003 — Fractional Indexing untuk Urutan List dan Card

- **Status:** Accepted
- **Tanggal:** 2026-12-13
- **Konteks:** Reorder list/card harus murah, aman saat dua pengguna bergerak bersamaan, dan tidak merenomor seluruh koleksi.

## Konteks

Pendekatan integer `position` memaksa update banyak baris saat menyisipkan di tengah, rawan konflik, dan membuat drag-and-drop terasa lambat pada board besar. Board 500 card juga harus tetap responsif.

## Keputusan

Gunakan **fractional indexing** dengan alfabet base36:

- `position` adalah string unik per parent (`board_id` untuk list, `list_id` untuk card).
- `positionBetween(before, after)` menghitung posisi baru di antara dua tetangga.
- `rebalancedPosition(index)` membuat posisi berjarak seragam saat ruang habis.
- Server menghitung posisi dari `beforeId`/`afterId`, bukan menerima posisi mentah dari client.
- Tabrakan ditangani retry transaksi, pengecekan tetangga, dan rebalance.
- Alfabet lowercase base36 dipilih agar urutan PostgreSQL sama dengan JavaScript.

## Konsekuensi

**Positif**

- Insert/move hanya menulis satu baris pada kasus normal.
- Drag-and-drop cepat dan tidak merenomor koleksi.
- Urutan stabil saat dua request bersamaan berkat transaksi dan pengecekan bound.

**Negatif**

- String position bisa tumbuh panjang bila penyisipan terus menumpuk di satu celah.
- Debugging posisi lebih sulit dibanding integer.
- Rebalance membutuhkan lock/transaction yang benar.

**Mitigasi**

- Rebalance otomatis saat ruang habis.
- Test konkurensi memastikan posisi tetap unik.
- Index `(board_id, list_id, position)` dan `(list_id, position)` menjaga query tetap cepat.

## Alternatif yang ditolak

- **Integer position + renumber:** mahal dan rawan race.
- **LexoRank library:** menambah dependency; kebutuhan kita cukup dengan base36 sederhana.
