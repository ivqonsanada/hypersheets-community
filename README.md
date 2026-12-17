# Hyper Sheets Community

[Bahasa Indonesia](#bahasa-indonesia) · [English](#english)

## Bahasa Indonesia

Repositori ini tempat komunitas membuat tema untuk Hyper Sheets. Sebuah tema hanya berisi warna: satu berkas `theme.json` dengan 21 token warna untuk mode terang dan 21 untuk mode gelap. Tidak ada CSS, gambar, font, atau kode.

### Isi repositori

- `themes/<slug>/theme.json`: tema yang sudah diterima.
- `examples/teh-hijau/theme.json`: contoh tema lengkap. Folder ini enggak pernah diterbitkan.
- `schemas/theme.schema.json`: JSON Schema untuk editor, supaya kunci dan format warna langsung dicek saat kamu mengetik.
- `tools/`: alat pengecek tanpa dependensi (Node 22): validasi tema, aturan kontras, dan hash isi.
- `tests/`: tes untuk alat-alat itu (`node --test`).

### Cara tema masuk ke aplikasi

1. Kamu membuka pull request yang mengubah satu folder di `themes/`.
2. CI mengecek skema, kontras, dan sign-off DCO di setiap commit.
3. Pemilik Hyper Sheets membaca setiap PR sebelum apa pun dirilis.
4. Setelah di-merge, Hyper Sheets menerbitkan tema itu dari sisinya sendiri. Merge belum berarti terbit, dan tema yang sudah terbit bisa ditarik lagi.

Untuk menerbitkan tema, kamu harus berusia 18 tahun atau lebih.

Langkah lengkapnya ada di [CONTRIBUTING.md](CONTRIBUTING.md). Laporan celah keamanan: [SECURITY.md](SECURITY.md).

### Lisensi

Alat, skema, dan workflow memakai lisensi MIT ([LICENSE](LICENSE)). Setiap tema di `themes/` memakai CC BY 4.0 ([themes/LICENSE.md](themes/LICENSE.md)).

## English

This repository is where the community makes themes for Hyper Sheets. A theme is colours only: one `theme.json` file with 21 colour tokens for light mode and 21 for dark mode. No CSS, images, fonts or code.

### What is here

- `themes/<slug>/theme.json`: accepted themes.
- `examples/teh-hijau/theme.json`: a complete sample theme. This folder is never published.
- `schemas/theme.schema.json`: a JSON Schema for editors, so keys and colour formats are checked as you type.
- `tools/`: zero-dependency checkers (Node 22): theme validation, the contrast rules and the content hash.
- `tests/`: tests for those tools (`node --test`).

### How a theme reaches the app

1. You open a pull request that changes one folder in `themes/`.
2. CI checks the schema, the contrast and the DCO sign-off on every commit.
3. The Hyper Sheets owner reviews every PR before anything ships.
4. After the merge, Hyper Sheets publishes the theme from its own side. A merge is not a release, and a published theme can be withdrawn.

You must be 18 or over to publish a theme.

The full steps are in [CONTRIBUTING.md](CONTRIBUTING.md). Security reports: [SECURITY.md](SECURITY.md).

### Licence

The tools, schemas and workflows are under the MIT licence ([LICENSE](LICENSE)). Every theme in `themes/` is under CC BY 4.0 ([themes/LICENSE.md](themes/LICENSE.md)).
