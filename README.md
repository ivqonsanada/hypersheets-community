# Hyper Sheets Community

[Bahasa Indonesia](#bahasa-indonesia) · [English](#english)

## Bahasa Indonesia

Repositori ini tempat komunitas membuat tema dan paket latihan untuk Hyper Sheets. Sebuah tema hanya berisi warna: satu berkas `theme.json` dengan 21 token warna untuk mode terang dan 21 untuk mode gelap. Tidak ada CSS, gambar, font, atau kode.

### Isi repositori

- `themes/<slug>/theme.json`: tema yang sudah diterima.
- `packs/<slug>/pack.json`: paket latihan yang sudah diterima.
- `insights/<slug>/insight.json`: mod insight yang sudah diterima.
- `examples/`: contoh tema dan paket yang lengkap (lihat [Contoh](#contoh)). Gambar pratinjaunya ada di `examples/previews/`. Folder `examples/` enggak pernah diterbitkan.
- `schemas/theme.schema.json` dan `schemas/pack.schema.json`: JSON Schema untuk editor, supaya kunci dan formatnya langsung dicek saat kamu mengetik.
- `tools/`: alat pengecek tanpa dependensi (Node 22): validasi tema dan paket, aturan kontras, dan hash isi.
- `tests/`: tes untuk alat-alat itu (`node --test`).
- `OWNER-SETUP.md`: pengaturan GitHub yang wajib dipasang pemilik sebelum repositori ini dibuka untuk umum.

### Paket latihan

Paket adalah kumpulan pendek 3 sampai 30 soal latihan dalam empat jenis soal yang sudah ada di aplikasi: menyusun urutan (`order-steps`), memilah ke wadah (`sort-bins`), memasangkan (`match-pairs`), dan mengetuk baris yang salah (`click-the-line`). Aplikasi menilainya di browser dengan mesin soalnya sendiri, hanya dari isi `pack.json`. Tidak ada kode dari paket yang dijalankan. Kemajuan belajar disimpan di perangkat pelajar, bukan di akunnya, dan paket enggak memberi XP, koin, atau lencana.

### Mod insight

Mod insight adalah resep untuk satu grafik tentang sebuah kelas, dibuat misalnya oleh mahasiswa untuk skripsi atau riset belajar online. Isinya hanya pilihan: apa yang diukur, dikelompokkan menurut apa, dan berapa hari. Hyper Sheets yang menghitung. Resepnya terbuka untuk siapa saja, sedangkan hasilnya hanya untuk pengajar kelas yang menyalakannya. Lihat bagian Mod insight di [CONTRIBUTING.md](CONTRIBUTING.md).

### Contoh

Salin contoh yang paling mirip dengan yang ingin kamu buat. Semuanya lolos setiap aturan, dan hash isinya dikunci di `tests/examples.test.mjs`.

Tema:

- `examples/teh-hijau/theme.json` (Teh Hijau): hijau matcha yang tenang di atas kertas krem.
- `examples/pasir/theme.json` (Pasir): tema terang yang hangat, kertas pasir dengan aksen terakota, dan malam cokelat kopi.
- `examples/kontras-tinggi/theme.json` (Kontras Tinggi): hitam di atas putih dan putih di atas hitam, dengan garis tegas. Teks `f1` sampai `f4` paling sedikit 10:1 di setiap latar.
- `examples/kabut/theme.json` (Kabut): abu-abu batu dan hijau sage yang redup, untuk yang suka warna tenang.

Paket, masing-masing untuk pemula:

- `examples/packs/git-dasar/pack.json` (Langkah Pertama dengan Git): keempat jenis soal dalam satu paket.
- `examples/packs/kerangka-html/pack.json` (Kerangka Halaman HTML): `order-steps` saja, dengan `layout` `list` dan `inline`, `indent`, satu grup `same`, dan langkah `extra`.
- `examples/packs/pilah-css/pack.json` (Memilah Aturan CSS): `sort-bins` saja, dengan dua dan tiga wadah, `hint`, dan `sample`.
- `examples/packs/metode-array/pack.json` (Metode Array JavaScript): `match-pairs` saja, dengan kartu pengecoh dan `intro` berisi kode.
- `examples/packs/cari-salah-python/pack.json` (Cari yang Salah di Python): `click-the-line` saja, dengan satu atau dua baris salah, `decoys`, dan `tell_count`.

Mod insight, masing-masing bisa dicoba dengan `node tools/preview.mjs <berkas>` di kelas buatan, tanpa data murid:

- `examples/insights/latihan-paling-sulit/insight.json`: `fail_rate` per latihan.
- `examples/insights/berhasil-per-latihan/insight.json`: `pass_share` per latihan.
- `examples/insights/percobaan-per-topik/insight.json`: `tries_to_pass` per kategori.
- `examples/insights/murid-aktif-mingguan/insight.json`: `active_students` per minggu, sebagai garis.
- `examples/insights/ritme-latihan/insight.json`: `runs` per minggu, sebagai batang.

### Pratinjau

Begini tampilannya di aplikasi. Semua gambar diambil di halaman paket latihan (`/komunitas/paket`).

Tema mengganti warna latar halaman, kartu, garis, teks, dan tombol utama. Logo dan garis oranye di menu tetap, karena tema hanya mengganti warna. Di tiap gambar, baris atas mode terang dan baris bawah mode gelap.

| Bawaan (tanpa tema) | Teh Hijau |
|---|---|
| ![Tampilan bawaan]($examples/previews/theme-default.png) | ![Teh Hijau]($examples/previews/theme-teh-hijau.png) |
| **Pasir** | **Kontras Tinggi** |
| ![Pasir]($examples/previews/theme-pasir.png) | ![Kontras Tinggi]($examples/previews/theme-kontras-tinggi.png) |
| **Kabut** | |
| ![Kabut]($examples/previews/theme-kabut.png) | |

Paket memakai papan soal milik aplikasi sendiri. Satu jenis soal per gambar:

| Mengetuk baris yang salah (`click-the-line`) | Memasangkan (`match-pairs`) |
|---|---|
| ![click-the-line]($examples/previews/pack-click-the-line.png) | ![match-pairs]($examples/previews/pack-match-pairs.png) |
| **Menyusun urutan (`order-steps`)** | **Memilah ke wadah (`sort-bins`)** |
| ![order-steps]($examples/previews/pack-order-steps.png) | ![sort-bins]($examples/previews/pack-sort-bins.png) |

Setelah menekan Periksa, pelajar melihat tanda mana yang tepat dan mana yang belum, beserta penjelasan yang kamu tulis di paket:

![Setelah Periksa]($examples/previews/pack-checked.png)

### Cara tema dan paket masuk ke aplikasi

1. Kamu membuka pull request yang mengubah satu folder saja, di `themes/`, `packs/`, atau `insights/`.
2. CI mengecek skema, aturan tiap jenis (kontras dan warna benar-salah untuk tema, aturan soal dan teks untuk paket), bahwa `author.github` adalah akun yang membuka PR, dan sign-off DCO di setiap commit.
3. Pemilik Hyper Sheets membaca setiap PR sebelum apa pun dirilis.
4. Setelah di-merge, Hyper Sheets menerbitkannya dari sisinya sendiri. Merge belum berarti terbit, dan yang sudah terbit bisa ditarik lagi.

Untuk menerbitkan tema atau paket, kamu harus berusia 18 tahun atau lebih.

Langkah lengkapnya ada di [CONTRIBUTING.md](CONTRIBUTING.md). Laporan celah keamanan: [SECURITY.md](SECURITY.md).

### Lisensi

Alat, skema, dan workflow memakai lisensi MIT ([LICENSE](LICENSE)). Setiap tema di `themes/`, setiap paket di `packs/`, dan setiap insight di `insights/` memakai CC BY 4.0 ([themes/LICENSE.md](themes/LICENSE.md), [packs/LICENSE.md](packs/LICENSE.md)).

## English

This repository is where the community makes themes and practice packs for Hyper Sheets. A theme is colours only: one `theme.json` file with 21 colour tokens for light mode and 21 for dark mode. No CSS, images, fonts or code.

### What is here

- `themes/<slug>/theme.json`: accepted themes.
- `packs/<slug>/pack.json`: accepted practice packs.
- `insights/<slug>/insight.json`: accepted insight mods.
- `examples/`: complete sample themes and packs (see [Examples](#examples)). The preview pictures are in `examples/previews/`. The `examples/` folder is never published.
- `schemas/theme.schema.json` and `schemas/pack.schema.json`: JSON Schemas for editors, so keys and formats are checked as you type.
- `tools/`: zero-dependency checkers (Node 22): theme and pack validation, the contrast rules and the content hash.
- `tests/`: tests for those tools (`node --test`).
- `OWNER-SETUP.md`: the GitHub settings the owner must turn on before this repository goes public.

### Practice packs

A pack is a short set of 3 to 30 practice puzzles in four puzzle kinds the app already has: put steps in order (`order-steps`), sort into bins (`sort-bins`), match pairs (`match-pairs`) and tap the wrong line (`click-the-line`). The app grades them in the browser with its own puzzle engine, from the contents of `pack.json` alone. No code from a pack runs. Progress is kept on the learner's device, not on their account, and a pack gives no XP, coins or badges.

### Insight mods

An insight mod is a recipe for one chart about a class, made for example by a student for a thesis or for research on online learning. It holds only choices: what is measured, how it is grouped and over how many days. Hyper Sheets computes it. The recipe is open to everyone; the result is only for the teachers of a class that turned it on. See Insight mods in [CONTRIBUTING.md](CONTRIBUTING.md).

### Examples

Copy the sample closest to what you want to make. Every one passes every rule, and its content hash is pinned in `tests/examples.test.mjs`.

Themes:

- `examples/teh-hijau/theme.json` (Green Tea): calm matcha green on cream paper.
- `examples/pasir/theme.json` (Sand): a warm light theme, sand paper with a terracotta accent, and a coffee brown night.
- `examples/kontras-tinggi/theme.json` (High Contrast): black on white and white on black, with firm lines. Text `f1` to `f4` is at least 10:1 on every ground.
- `examples/kabut/theme.json` (Mist): muted slate grey and sage green, for those who like quiet colours.

Packs, each for beginners:

- `examples/packs/git-dasar/pack.json` (First Steps with Git): all four kinds in one pack.
- `examples/packs/kerangka-html/pack.json` (The Skeleton of an HTML Page): `order-steps` only, with `layout` `list` and `inline`, `indent`, one `same` group and `extra` steps.
- `examples/packs/pilah-css/pack.json` (Sorting CSS Rules): `sort-bins` only, with two and three bins, `hint` and `sample`.
- `examples/packs/metode-array/pack.json` (JavaScript Array Methods): `match-pairs` only, with decoy cards and an `intro` holding code.
- `examples/packs/cari-salah-python/pack.json` (Spot the Mistake in Python): `click-the-line` only, with one or two wrong lines, `decoys` and `tell_count`.

Insight mods, each of which you can try with `node tools/preview.mjs <file> --lang en` on a made-up class, with no student data:

- `examples/insights/latihan-paling-sulit/insight.json`: `fail_rate` by exercise.
- `examples/insights/berhasil-per-latihan/insight.json`: `pass_share` by exercise.
- `examples/insights/percobaan-per-topik/insight.json`: `tries_to_pass` by category.
- `examples/insights/murid-aktif-mingguan/insight.json`: `active_students` by week, as a line.
- `examples/insights/ritme-latihan/insight.json`: `runs` by week, as bars.

### Preview

This is how they look in the app. Every picture was taken on the practice pack page (`/komunitas/paket`).

A theme changes the page background, cards, lines, text and the main button. The logo and the orange underline in the menu stay, since a theme only changes colours. In each picture the top row is light mode and the bottom row is dark mode.

| Default (no theme) | Teh Hijau |
|---|---|
| ![The default look]($examples/previews/theme-default.png) | ![Teh Hijau]($examples/previews/theme-teh-hijau.png) |
| **Pasir** | **Kontras Tinggi** |
| ![Pasir]($examples/previews/theme-pasir.png) | ![Kontras Tinggi]($examples/previews/theme-kontras-tinggi.png) |
| **Kabut** | |
| ![Kabut]($examples/previews/theme-kabut.png) | |

Packs play on the app's own puzzle boards. One puzzle kind per picture:

| Tap the wrong line (`click-the-line`) | Match pairs (`match-pairs`) |
|---|---|
| ![click-the-line]($examples/previews/pack-click-the-line.png) | ![match-pairs]($examples/previews/pack-match-pairs.png) |
| **Put steps in order (`order-steps`)** | **Sort into bins (`sort-bins`)** |
| ![order-steps]($examples/previews/pack-order-steps.png) | ![sort-bins]($examples/previews/pack-sort-bins.png) |

After pressing Periksa (Check), the learner sees which marks are right and which are not, with the explanations you wrote in the pack:

![After Periksa]($examples/previews/pack-checked.png)

### How a theme or a pack reaches the app

1. You open a pull request that changes one folder only, in `themes/`, `packs/` or `insights/`.
2. CI checks the schema, the rules of each kind (contrast and the right and wrong colours for themes, the puzzle and text rules for packs), that `author.github` is the account that opened the PR, and the DCO sign-off on every commit.
3. The Hyper Sheets owner reviews every PR before anything ships.
4. After the merge, Hyper Sheets publishes it from its own side. A merge is not a release, and anything published can be withdrawn.

You must be 18 or over to publish a theme or a pack.

The full steps are in [CONTRIBUTING.md](CONTRIBUTING.md). Security reports: [SECURITY.md](SECURITY.md).

### Licence

The tools, schemas and workflows are under the MIT licence ([LICENSE](LICENSE)). Every theme in `themes/`, every pack in `packs/` and every insight in `insights/` is under CC BY 4.0 ([themes/LICENSE.md](themes/LICENSE.md), [packs/LICENSE.md](packs/LICENSE.md)).
