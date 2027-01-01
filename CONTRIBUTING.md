# Contributing a theme or a pack

[Bahasa Indonesia](#bahasa-indonesia) · [English](#english)

## Bahasa Indonesia

### Sebelum mulai

- Kamu harus berusia 18 tahun atau lebih untuk menerbitkan tema atau paket.
- `author.github` di tema atau paketmu harus login GitHub milikmu sendiri, akun yang sama dengan yang membuka PR. CI mengeceknya (huruf besar dan kecil dianggap sama):
  - folder baru ditolak kalau `author.github` bukan akun yang membuka PR;
  - folder yang sudah ada di `main` hanya boleh diubah atau dihapus oleh pemiliknya, yaitu akun di `author.github` versi `main`, atau oleh pemilik repositori;
  - kamu enggak bisa memindahkan tema atau paketmu ke login lain. Kalau login GitHub-mu berganti, minta pemilik repositori lewat issue.
- Setiap PR dibaca oleh pemilik Hyper Sheets sebelum apa pun dirilis.

### Langkah

1. Fork repositori ini, lalu salin contohnya:

   ```sh
   mkdir -p themes/nama-temamu
   cp examples/teh-hijau/theme.json themes/nama-temamu/theme.json
   ```

   Contoh tema lain (`pasir`, `kontras-tinggi`, `kabut`) dan contoh paket untuk tiap jenis soal ada di daftar Contoh di [README.md](README.md#contoh).

2. Ubah `slug` supaya sama persis dengan nama folder, lalu isi judul, deskripsi, login GitHub-mu, dan warnanya.
3. Cek di komputermu (Node 22, tanpa `npm install`):

   ```sh
   node tools/validate.mjs themes/nama-temamu/theme.json
   ```

   Kalau lolos, alat ini mencetak slug dan hash isi temamu. Kalau gagal, setiap baris menyebut kode galat, letaknya, dan angkanya.
4. Commit dengan sign-off: `git commit -s`. Lihat bagian DCO di bawah.
5. Buka pull request yang hanya mengubah satu folder di `themes/`.

### Aturan `theme.json` (skema 1)

```json
{
  "schema": 1,
  "slug": "teh-hijau",
  "title": { "id": "Teh Hijau", "en": "Green Tea" },
  "description": { "id": "...", "en": "..." },
  "author": { "github": "login-kamu" },
  "license": "CC-BY-4.0",
  "light": { "ground": "#fbfcf7", "...": "..." },
  "dark": { "ground": "#0f1610", "...": "..." }
}
```

- Hanya kunci di atas, di tingkat mana pun. `description` boleh dihapus; kalau ada, `id` dan `en` wajib diisi. Kunci lain wajib ada.
- Satu kunci enggak boleh muncul dua kali dalam satu objek, dan angka ditulis sebagai bilangan bulat (`1`, bukan `1.0`).
- `slug`: huruf kecil dan angka, disambung satu tanda hubung (`^[a-z0-9]+(-[a-z0-9]+)*$`), 3 sampai 40 karakter, sama dengan nama folder.
- `title.id` dan `title.en`: 1 sampai 40 karakter. `description.id` dan `description.en`: 1 sampai 140 karakter. Tanpa `<`, `>`, `` ` ``, dan `\`. Aturan teks paket di bawah juga berlaku di sini: tanpa karakter kontrol atau karakter tak terlihat, tautan, alamat email, deretan 10 angka atau lebih, alamat undangan grup chat, dan kata `gak`, `nggak`, atau `pengin` di sisi `id`.
- `author.github`: login GitHub yang sah.
- `license`: persis `CC-BY-4.0`.
- `light` dan `dark` masing-masing berisi tepat 21 token ini, setiap nilainya hex 6 digit huruf kecil (`#1a2b3c`):

| Token | Dipakai untuk |
| --- | --- |
| `ground` | Latar halaman |
| `bg` | Isian cekung di dalam kartu (kolom isian, ubin) |
| `surface` | Kartu |
| `raised` | Isian yang sedikit menonjol (ubin, jalur tab) |
| `line`, `line-strong` | Garis tepi dan pemisah, tipis dan tegas |
| `f1`, `f2`, `f3`, `f4` | Teks, dari yang paling kuat sampai paling lembut |
| `accent` | Warna aksen untuk cincin, rona, dan tanda |
| `accent-text` | Warna aksen untuk teks kecil |
| `coin`, `coin-hi` | Kuning koin untuk teks, dan untuk isian serta ikon |
| `live` | Merah (salah, hapus, sedang berlangsung) |
| `pass` | Hijau (benar, lulus) |
| `blue` | Tautan dan teks biru |
| `blue-face` | Muka biru di bawah teks atau ikon putih |
| `push-face`, `push-edge` | Muka dan tepi tombol utama, dengan label putih |
| `field-edge` | Tepi kolom isian |

Aplikasi membuat `--accent-soft` sendiri dari `accent`, jadi token itu enggak ada di tema.

### Aturan kontras

Dicek untuk terang dan gelap secara terpisah, dengan luminans relatif WCAG 2. Rasionya dibandingkan tanpa pembulatan: 3,849 tetap gagal untuk batas 3,85.

| Teks atau tanda | Di atas | Batas |
| --- | --- | --- |
| `f1`, `f2`, `f3`, `f4`, `accent-text`, `blue` | `ground`, `bg`, `surface`, `raised` | 4.5 |
| `coin`, `live`, `pass` | `ground`, `bg`, `surface`, `raised` | 3.5 |
| `field-edge` | `ground`, `bg`, `surface` | 3.0 |
| `#ffffff` | `push-face` | 3.85 |
| `#ffffff` | `blue-face` | 4.5 |
| `accent` | `ground`, `bg`, `surface`, `raised` | 2.4 |
| `coin-hi` | `ground`, `bg`, `surface`, `raised` | 1.8 |
| `line-strong` | `ground`, `bg`, `surface`, `raised` | 1.25 |

Tiga baris terakhir bukan standar AA. Batas itu hanya menjaga supaya aksen, isian koin, dan garis tegas enggak hilang di latarnya. Warna bawaan aplikasi ada sedikit di atasnya (`accent` terang 2,56 di atas `bg`).

Benar dan salah juga harus tetap terlihat beda, di terang dan gelap: rona (hue HSL) `live` harus merah, dari 330° sampai 30°, dan rona `pass` harus hijau, dari 90° sampai 180°, kedua ujungnya ikut. Warna abu-abu enggak punya rona, jadi ditolak untuk keduanya. Dengan begitu, tema enggak bisa membuat jawaban salah terlihat benar.

Tema yang gagal ditolak, bukan sekadar diberi peringatan.

### Kode galat

`FILE_TOO_LARGE`, `JSON_ENCODING`, `JSON_PARSE`, `JSON_DUPLICATE_KEY`, `JSON_NUMBER`, `TYPE`, `KEY_UNKNOWN`, `KEY_MISSING`, `SCHEMA_VERSION`, `SLUG_FORMAT`, `SLUG_FOLDER`, `TEXT_LENGTH`, `TEXT_CHAR`, `TEXT_URL`, `TEXT_EMAIL`, `TEXT_DIGITS`, `TEXT_INVITE`, `TEXT_WORD`, `AUTHOR_LOGIN`, `LICENSE`, `COLOR_FORMAT`, `CONTRAST`, `COLOR_HUE`. Artinya ditulis di awal `tools/lib/theme.mjs`. Di CI ada juga `NOT_A_FILE` (yang di-commit bukan berkas biasa, misalnya symlink), dan `tools/validate.mjs` menambahkan `FILE_NAME` (berkasnya bukan `theme.json` atau `pack.json`).

### Hash isi

Hash tema adalah `sha256` (hex huruf kecil) dari JSON kanonis seluruh berkas: kunci diurutkan menurut code point di setiap tingkat, tanpa spasi, UTF-8, tanpa escape untuk `/` dan karakter non-ASCII. CI mencetaknya, dan Hyper Sheets menyimpannya bersama versi yang terbit. Cek sendiri dengan `node tools/hash.mjs themes/nama-temamu/theme.json`.

### Paket latihan (skema 1)

Paket berisi 3 sampai 30 soal latihan. Aplikasi menilai setiap soal di browser dengan mesin soalnya sendiri, hanya dari isi `spec`. Tidak ada kode dari paket yang dijalankan, tidak ada yang ditulis ke akun pelajar, dan paket enggak memberi XP, koin, atau lencana. Kemajuan pelajar (soal mana yang sudah selesai) disimpan di perangkatnya sendiri.

Langkahnya sama dengan tema, dengan folder dan contoh paket:

```sh
mkdir -p packs/nama-paketmu
cp examples/packs/git-dasar/pack.json packs/nama-paketmu/pack.json
node tools/validate.mjs packs/nama-paketmu/pack.json
```

PR-mu hanya mengubah satu folder di `packs/`, dan folder itu hanya berisi `pack.json`.

```json
{
  "schema": 1,
  "slug": "git-dasar",
  "title": { "id": "Langkah Pertama dengan Git", "en": "First Steps with Git" },
  "description": { "id": "...", "en": "..." },
  "author": { "github": "login-kamu" },
  "license": "CC-BY-4.0",
  "topic": "git",
  "items": [
    { "id": "commit-pertama", "brief": { "id": "...", "en": "..." }, "spec": { "kind": "order-steps", "...": "..." } }
  ]
}
```

- Hanya kunci di atas, di tingkat mana pun, dan semuanya wajib, termasuk `description`. Di dalam `spec` hanya kunci yang tercantum untuk jenisnya.
- `slug`, `author.github`, dan `license`: sama seperti tema.
- `title.id` dan `title.en`: 1 sampai 40 karakter. `description.id` dan `description.en`: 1 sampai 200. `brief.id` dan `brief.en` (tugas untuk tiap soal): 1 sampai 400.
- `topic`: salah satu dari `html`, `css`, `javascript`, `python`, `sql`, `git`, `terminal`, `umum`.
- `items`: 3 sampai 30 soal, masing-masing `id`, `brief`, dan `spec`. `id` soal dan setiap `id` di dalam `spec`: huruf kecil, angka, dan tanda hubung, diawali huruf atau angka, paling panjang 32 karakter (`^[a-z0-9][a-z0-9-]{0,31}$`). `id` soal enggak boleh kembar, dan di dalam satu `spec` setiap `id` hanya boleh muncul sekali di semua daftarnya (`steps` dan `extra`, `bins` dan `items`, `left` dan `right`).
- Berkas paling besar 64 KiB. Satu kunci enggak boleh muncul dua kali dalam satu objek, dan angka ditulis sebagai bilangan bulat.
- Teks untuk pelajar ditulis `{ "id": "...", "en": "..." }`, atau satu string untuk kode, angka, dan nama yang sama di kedua bahasa. Panjangnya 1 sampai 300 karakter, kecuali judul, deskripsi, dan brief.
- `language` (hanya di `order-steps` dan `click-the-line`): salah satu dari `html`, `css`, `javascript`, `python`, `sql`, `bash`, `json`.

Ditolak di string mana pun dalam paket:

- karakter kontrol, pemisah baris, dan karakter tak terlihat: karakter format seperti spasi lebar nol, tanda hubung lunak (soft hyphen), karakter tag, BOM, dan karakter arah teks (`\p{Cf}`), serta karakter pakai pribadi (`\p{Co}`). Dua karakter format tetap boleh: penyambung dan pemisah lebar nol (U+200D dan U+200C), karena emoji gabungan dan tulisan Persia atau India memerlukannya;
- `://` dan `www.`;
- alamat email (nama berkas seperti `logo@2x.png` bukan alamat email, karena bagian terakhirnya ekstensi berkas);
- 10 angka atau lebih yang berderet atau hanya dipisah spasi, `.`, `-`, `+`, `(`, atau `)`, seperti `0812 3456 7890` atau `+62-812-3456-7890`. Alamat IP yang panjang ikut tertolak, jadi pakai contoh yang pendek (`192.0.2.1`);
- alamat undangan grup chat (`chat.whatsapp.com`, `wa.me`, `t.me`, `discord.gg`, `discord.com/invite`).

Huruf besar dan kecil sama saja. Tautan, email, angka, dan undangan dicek pada salinan teks yang sudah dinormalkan ke NFKC dan dibersihkan dari U+200C dan U+200D, jadi huruf lebar penuh seperti `ｈｔｔｐｓ：／／` dan `wa.me` yang disisipi penyambung tetap ketahuan. Teks yang tersimpan enggak diubah. Judul, deskripsi, dan brief juga enggak boleh berisi `<`, `>`, `` ` ``, atau `\`. Kolom kode boleh berisi karakter itu, karena aplikasi menampilkannya sebagai teks.

Teks berbahasa Indonesia ditulis dengan kata pelajar Hyper Sheets: "enggak" dan "ingin". Kata `gak`, `nggak`, dan `pengin` ditolak sebagai kata utuh, dengan huruf besar maupun kecil. Aturan teks ini juga berlaku untuk judul dan deskripsi tema.

#### Empat jenis soal

Setiap `spec` boleh punya `intro` (teks) dan `shuffle` (`true` atau `false`; di `order-steps` hanya `true`, karena `false` menampilkan langkahnya sudah urut). Contoh kecil untuk tiap jenis:

`order-steps`, menyusun urutan. `extra` berisi langkah yang enggak termasuk:

```json
{ "kind": "order-steps", "language": "bash",
  "steps": [
    { "id": "init", "text": "git init" },
    { "id": "add", "text": "git add halo.txt" },
    { "id": "commit", "text": "git commit -m \"Pertama\"" }
  ],
  "extra": [{ "id": "push", "text": "git push", "why": { "id": "Belum ada remote.", "en": "There is no remote yet." } }] }
```

`sort-bins`, memilah ke wadah:

```json
{ "kind": "sort-bins",
  "bins": [{ "id": "lihat", "label": { "id": "Cuma menampilkan", "en": "Only shows" } }, { "id": "ubah", "label": { "id": "Mengubah", "en": "Changes" } }],
  "items": [
    { "id": "status", "text": "git status", "bin": "lihat" },
    { "id": "log", "text": "git log", "bin": "lihat" },
    { "id": "add", "text": "git add .", "bin": "ubah" },
    { "id": "init", "text": "git init", "bin": "ubah" }
  ] }
```

`match-pairs`, memasangkan. Kartu kanan yang enggak dipasangkan jadi pengecoh:

```json
{ "kind": "match-pairs",
  "left": [{ "id": "commit", "text": "Commit" }, { "id": "branch", "text": "Branch" }],
  "right": [
    { "id": "simpan", "text": { "id": "Satu titik simpan di riwayat", "en": "One save point in the history" } },
    { "id": "jalur", "text": { "id": "Jalur kerja terpisah", "en": "A separate line of work" } },
    { "id": "abaikan", "text": { "id": "Daftar berkas yang diabaikan Git", "en": "A list of files Git ignores" } }
  ],
  "pairs": [{ "left": "commit", "right": "simpan" }, { "left": "branch", "right": "jalur" }] }
```

`click-the-line`, mengetuk baris yang salah. `line` dihitung dari 0:

```json
{ "kind": "click-the-line", "language": "bash",
  "lines": ["git add halo.txt", "git commit \"Perbaiki salam\"", "git log"],
  "wrong": [{ "line": 1, "why": { "id": "Pesan commit perlu -m.", "en": "A commit message needs -m." } }] }
```

| Jenis | Kunci | Aturan |
| --- | --- | --- |
| `order-steps` | `steps`, boleh juga `layout` (`list`, `inline`), `language`, `same`, `extra` | `steps` 3 sampai 10, masing-masing `{id, text, why?, indent?}` dengan `indent` 0 sampai 8; `extra` 0 sampai 5 dengan bentuk yang sama; `id` enggak boleh kembar di `steps` dan `extra`; `same`: grup berisi 2 `id` langkah atau lebih yang urutannya bebas, satu `id` paling banyak di satu grup, langkah-langkah satu grup bersebelahan di `steps`, dan satu grup enggak boleh berisi semua langkah kalau `extra` kosong; `shuffle` enggak boleh `false` |
| `sort-bins` | `bins`, `items`, boleh juga `sample` | `bins` 2 sampai 5, masing-masing `{id, label, hint?}`; `items` 4 sampai 24, masing-masing `{id, text, bin, why?}` dengan `bin` salah satu wadah; setiap wadah berisi paling sedikit satu soal; `sample` bilangan bulat dari jumlah wadah sampai jumlah item |
| `match-pairs` | `left`, `right`, `pairs` | `left` 2 sampai 8; `right` dari jumlah `left` sampai jumlah `left` + 3, masing-masing `{id, text}`; `pairs` satu untuk setiap kartu kiri, masing-masing `{left, right, why?}`, dan satu kartu kanan enggak dipakai dua kali |
| `click-the-line` | `lines`, `wrong`, boleh juga `language`, `decoys`, `tell_count` | `lines` 3 sampai 40; `wrong` 1 sampai 5 dan lebih sedikit dari jumlah `lines`, masing-masing `{line, why?}` dengan `line` di dalam `lines` dan enggak kembar; `decoys` 0 sampai 5, masing-masing `{line, why}`, baris benar yang terlihat salah, bukan baris di `wrong`, dan enggak kembar; tanpa `fix` dan `wrong_count` |

Jenis lain belum diterima di skema 1.

#### Kode galat paket

`FILE_TOO_LARGE`, `JSON_ENCODING`, `JSON_PARSE`, `JSON_DUPLICATE_KEY`, `JSON_NUMBER`, `TYPE`, `KEY_UNKNOWN`, `KEY_MISSING`, `SCHEMA_VERSION`, `SLUG_FORMAT`, `SLUG_FOLDER`, `AUTHOR_LOGIN`, `LICENSE`, `TOPIC`, `ITEM_COUNT`, `ID_FORMAT`, `ID_DUPLICATE`, `TEXT_LENGTH`, `TEXT_CHAR`, `TEXT_URL`, `TEXT_EMAIL`, `TEXT_DIGITS`, `TEXT_INVITE`, `TEXT_WORD`, `SPEC_KIND`, `SPEC_LANGUAGE`, `SPEC_LAYOUT`, `SPEC_COUNT`, `SPEC_RANGE`, `SPEC_REF`, `SPEC_SAME`, `SPEC_SHUFFLE`, `SPEC_BIN_EMPTY`, `SPEC_PAIR`, `SPEC_LINE`. Artinya ditulis di awal `tools/lib/pack.mjs`.

Hash paket dihitung dengan cara yang sama seperti hash tema.

### Mod insight (skema 1)

Insight adalah resep untuk satu grafik tentang sebuah kelas, misalnya latihan yang paling sering gagal. Kamu memilih apa yang diukur, Hyper Sheets yang menghitung. Enggak ada kode, SQL, atau data murid di dalam repositori ini, dan kamu sebagai pembuat enggak menerima datanya.

Langkahnya sama seperti tema: salin `examples/insights/latihan-paling-sulit/insight.json` ke `insights/nama-insightmu/insight.json`, lalu jalankan `node tools/validate.mjs insights/nama-insightmu/insight.json`. PR-mu hanya mengubah satu folder di `insights/`, dan folder itu hanya berisi `insight.json`, paling besar 8 KiB.

Semua kunci wajib ada: `schema`, `slug`, `title`, `description`, `author`, `license`, dan empat kunci resep ini. Aturan teks, `slug`, `author.github`, dan `license` sama seperti paket.

| Kunci | Pilihan |
| --- | --- |
| `metric` | `runs` (berapa kali latihan dijalankan), `active_students` (murid yang menjalankan latihan), `fail_rate` (persen percobaan yang gagal), `pass_share` (persen murid yang berhasil, dari yang mencoba), `tries_to_pass` (rata-rata percobaan sampai berhasil) |
| `group_by` | `exercise`, `category`, `week` |
| `window_days` | `7`, `14`, `28`, `84` |
| `chart` | `bar`, `line` (hanya untuk `week`) |

Yang dijaga aplikasi, apa pun isi resepnya:

- insight mati sampai pengajar menyalakannya di kelasnya;
- hanya orang yang memang boleh melihat progres murid di kelas itu yang melihat hasilnya;
- hasilnya angka per kelompok, tanpa nama murid, dan kelompok dengan kurang dari 10 murid disembunyikan.

#### Coba resepmu di kelas buatan

Kamu enggak butuh akun, kelas, atau data murid. Yang kamu butuhkan hanya Node 22 dan salinan repositori ini. `tools/preview.mjs` menghitung resepmu di sebuah kelas buatan dengan aturan yang sama seperti server Hyper Sheets, lalu menggambar grafiknya.

1. Mulai dari satu pertanyaan yang bisa ditindaklanjuti pengajar, misalnya "latihan mana yang perlu dibahas ulang?".
2. Salin contoh yang paling dekat dari `examples/insights/`, lalu ganti `slug`, `title`, `description`, `author`, dan resepnya.
3. Lihat hasilnya: `node tools/preview.mjs insights/nama-insightmu/insight.json`. Tambahkan `--html pratinjau.html` untuk membukanya di browser, dan `--lang en` untuk teks Inggrisnya.
4. Coba kelas lain: `--seed 2` membuat kelas yang berbeda, dan `--students 12` membuat kelas kecil. Di kelas kecil banyak angka disembunyikan, jadi pastikan judul dan deskripsimu tetap masuk akal.
5. Baca grafiknya sebagai pengajar. Kalau kamu sendiri enggak tahu harus berbuat apa setelah melihatnya, ubah pertanyaannya.
6. Hapus berkas pratinjau sebelum membuka PR, karena PR-mu hanya boleh berisi satu folder.

Kelas buatan berisi kasus yang juga ada di kelas sungguhan: latihan yang baru dicapai sedikit murid, minggu ujian yang sepi, dan murid yang masuk belakangan. Angkanya dibuat oleh program, jadi jangan dipakai sebagai hasil riset. `--json` menampilkan angkanya dalam bentuk yang dikirim server.

Butuh ukuran yang belum ada? Buka issue dan tulis pertanyaan yang ingin kamu jawab. Memakai hasil insight untuk skripsi atau publikasi adalah riset, jadi perlu studi yang terdaftar di Hyper Sheets dan persetujuan peserta.

Kode galat insight: `FILE_TOO_LARGE`, `JSON_ENCODING`, `JSON_PARSE`, `JSON_DUPLICATE_KEY`, `JSON_NUMBER`, `TYPE`, `KEY_UNKNOWN`, `KEY_MISSING`, `SCHEMA_VERSION`, `SLUG_FORMAT`, `SLUG_FOLDER`, `AUTHOR_LOGIN`, `LICENSE`, `TEXT_LENGTH`, `TEXT_CHAR`, `TEXT_URL`, `TEXT_EMAIL`, `TEXT_DIGITS`, `TEXT_INVITE`, `TEXT_WORD`, `METRIC`, `GROUP_BY`, `WINDOW`, `CHART`. Artinya ada di awal `tools/lib/insight.mjs`.

### DCO

Setiap commit wajib punya baris `Signed-off-by: Nama <email>` yang sama dengan nama dan email penulis commit itu. Dengan baris itu kamu menyatakan berhak mengirim karya ini, sesuai Developer Certificate of Origin (https://developercertificate.org/). `git commit -s` menambahkannya. Kalau lupa: `git rebase --signoff main`, lalu push ulang cabangmu.

### Lisensi

Dengan membuka PR, kamu melisensikan tema atau paketmu dengan CC BY 4.0 (lihat [themes/LICENSE.md](themes/LICENSE.md) dan [packs/LICENSE.md](packs/LICENSE.md)). Alat dan skema di repositori ini memakai MIT.

### Yang enggak diterima

- PR yang mengubah lebih dari satu folder di `themes/`, `packs/`, dan `insights/` (satu tema dan satu paket juga dihitung dua), atau berkas lain di luar ketiganya.
- Berkas lain di folder tema selain `theme.json`, di folder paket selain `pack.json`, atau di folder insight selain `insight.json` (gambar belum didukung di skema 1).
- Mengubah atau menghapus tema atau paket milik orang lain, atau `author.github` yang bukan login GitHub-mu sendiri.
- Nama berkas atau folder yang berisi karakter kontrol (misalnya baris baru atau tab).
- Perubahan pada `tools/`, `schemas/`, `.github/` (termasuk template PR), `tests/`, `examples/`, `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, berkas `.md` lain di akar repositori, `themes/LICENSE.md`, `packs/LICENSE.md`, dan `insights/LICENSE.md`: hanya pemilik repositori yang mengubahnya, dan CI memberi peringatan keras untuk itu. Kalau kamu ingin mengusulkan perubahan di sana, buka issue dulu.

### Daftar untuk dibaca pemilik

CI juga mendaftar nama situs sosial (`linktr.ee`, `instagram.com`, `tiktok.com`, `x.com`, `facebook.com`, `youtube.com`, `line.me`), `@nama` akun, dan kata `dm`, `ig`, `wa`, `discord`, dan `telegram` di ringkasan CI, supaya pemilik membacanya dalam konteks. Daftar ini bukan penolakan: kebanyakan isinya wajar. Tapi tema dan paket enggak boleh dipakai untuk mengajak pelajar pindah ke aplikasi atau akun lain.

### Review dan penarikan

Pemilik Hyper Sheets membaca setiap PR. Merge belum berarti terbit: Hyper Sheets menerbitkan tema dan paket dari sisinya sendiri. Yang sudah terbit bisa ditarik, misalnya karena laporan dari pengguna. Menghapus foldernya dari repositori enggak menarik yang sudah terbit.

## English

### Before you start

- You must be 18 or over to publish a theme or a pack.
- `author.github` in your theme or pack must be your own GitHub login, the same account that opens the PR. CI checks it (letter case aside):
  - a new folder is refused when `author.github` is not the account that opens the PR;
  - a folder that already exists on `main` may be changed or removed only by its author, the account in `author.github` on `main`, or by the repository owner;
  - you cannot hand your theme or pack to another login. If your GitHub login changes, ask the repository owner in an issue.
- The Hyper Sheets owner reviews every PR before anything ships.

### Steps

1. Fork this repository and copy the sample:

   ```sh
   mkdir -p themes/your-theme
   cp examples/teh-hijau/theme.json themes/your-theme/theme.json
   ```

   More sample themes (`pasir`, `kontras-tinggi`, `kabut`) and a sample pack for each puzzle kind are in the Examples list in [README.md](README.md#examples).

2. Set `slug` to exactly the folder name, then fill in the title, the description, your GitHub login and the colours.
3. Check it locally (Node 22, no `npm install`):

   ```sh
   node tools/validate.mjs themes/your-theme/theme.json
   ```

   When it passes, it prints your theme's slug and content hash. When it fails, each line names the error code, where it is and the numbers.
4. Commit with a sign-off: `git commit -s`. See DCO below.
5. Open a pull request that changes one folder in `themes/` only.

### `theme.json` rules (schema 1)

- Only the keys shown in the Indonesian section above, at any level. `description` may be left out; when present, both `id` and `en` are required. Every other key is required.
- A key may not appear twice in one object, and numbers are written as integers (`1`, not `1.0`).
- `slug`: lowercase letters and digits joined by single hyphens (`^[a-z0-9]+(-[a-z0-9]+)*$`), 3 to 40 characters, equal to the folder name.
- `title.id` and `title.en`: 1 to 40 characters. `description.id` and `description.en`: 1 to 140 characters. No `<`, `>`, `` ` `` or `\`. The pack text rules below apply here too: no control or invisible characters, links, email addresses, runs of 10 or more digits or chat invite hosts, and no `gak`, `nggak` or `pengin` on the `id` side.
- `author.github`: a valid GitHub login.
- `license`: exactly `CC-BY-4.0`.
- `light` and `dark` each hold exactly these 21 tokens, every value a lowercase 6-digit hex (`#1a2b3c`):

| Token | Used for |
| --- | --- |
| `ground` | The page ground |
| `bg` | The sunken fill inside a card (inputs, tiles) |
| `surface` | Cards |
| `raised` | A slightly raised fill (tiles, tab tracks) |
| `line`, `line-strong` | Borders and dividers, light and strong |
| `f1`, `f2`, `f3`, `f4` | Text, from strongest to softest |
| `accent` | The accent for rings, tints and marks |
| `accent-text` | The accent for small text |
| `coin`, `coin-hi` | Coin amber for text, and for fills and icons |
| `live` | Red (wrong, delete, live) |
| `pass` | Green (right, passed) |
| `blue` | Links and blue text |
| `blue-face` | A blue face under white text or a white icon |
| `push-face`, `push-edge` | The main push button's face and edge, with a white label |
| `field-edge` | The edge of form fields |

The app derives `--accent-soft` from `accent` itself, so that token is not in a theme.

### Contrast rules

Checked for light and dark separately, with WCAG 2 relative luminance. Ratios are compared unrounded: 3.849 still fails a 3.85 floor.

| Text or mark | On | Floor |
| --- | --- | --- |
| `f1`, `f2`, `f3`, `f4`, `accent-text`, `blue` | `ground`, `bg`, `surface`, `raised` | 4.5 |
| `coin`, `live`, `pass` | `ground`, `bg`, `surface`, `raised` | 3.5 |
| `field-edge` | `ground`, `bg`, `surface` | 3.0 |
| `#ffffff` | `push-face` | 3.85 |
| `#ffffff` | `blue-face` | 4.5 |
| `accent` | `ground`, `bg`, `surface`, `raised` | 2.4 |
| `coin-hi` | `ground`, `bg`, `surface`, `raised` | 1.8 |
| `line-strong` | `ground`, `bg`, `surface`, `raised` | 1.25 |

The last three rows are not AA. They only stop the accent, the coin fill and the strong line from disappearing into their ground. The app's own defaults sit just above them (light `accent` 2.56 on `bg`).

Right and wrong also keep their colours, in light and in dark: the HSL hue of `live` must be red, from 330° to 30°, and the hue of `pass` must be green, from 90° to 180°, both ends included. A grey has no hue, so it is refused for both. That way a theme cannot make a wrong answer look right.

A theme that fails is refused, not warned.

### Error codes

`FILE_TOO_LARGE`, `JSON_ENCODING`, `JSON_PARSE`, `JSON_DUPLICATE_KEY`, `JSON_NUMBER`, `TYPE`, `KEY_UNKNOWN`, `KEY_MISSING`, `SCHEMA_VERSION`, `SLUG_FORMAT`, `SLUG_FOLDER`, `TEXT_LENGTH`, `TEXT_CHAR`, `TEXT_URL`, `TEXT_EMAIL`, `TEXT_DIGITS`, `TEXT_INVITE`, `TEXT_WORD`, `AUTHOR_LOGIN`, `LICENSE`, `COLOR_FORMAT`, `CONTRAST`, `COLOR_HUE`. Their meanings are written at the top of `tools/lib/theme.mjs`. CI adds `NOT_A_FILE` (what was committed is not a plain file, a symlink for example), and `tools/validate.mjs` adds `FILE_NAME` (the file is not named `theme.json` or `pack.json`).

### Content hash

A theme's hash is the `sha256` (lowercase hex) of the canonical JSON of the whole file: keys sorted by code point at every level, no whitespace, UTF-8, `/` and non-ASCII characters not escaped. CI prints it, and Hyper Sheets stores it with the published version. Check it yourself with `node tools/hash.mjs themes/your-theme/theme.json`.

### Practice packs (schema 1)

A pack holds 3 to 30 practice puzzles. The app grades each puzzle in the browser with its own puzzle engine, from the `spec` alone. No code from a pack runs, nothing is written to the learner's account, and a pack gives no XP, coins or badges. The learner's progress (which puzzles they solved) is kept on their own device.

The steps are the same as for a theme, with the pack folder and sample: copy `examples/packs/git-dasar/pack.json` to `packs/your-pack/pack.json`, then run `node tools/validate.mjs packs/your-pack/pack.json`. Your PR changes one folder in `packs/` only, and that folder holds only `pack.json`.

- Only the keys shown in the Indonesian section above, at any level, and all of them are required, `description` included. Inside `spec`, only the keys listed for its kind.
- `slug`, `author.github` and `license`: as for themes.
- `title.id` and `title.en`: 1 to 40 characters. `description.id` and `description.en`: 1 to 200. `brief.id` and `brief.en` (the task for each puzzle): 1 to 400.
- `topic`: one of `html`, `css`, `javascript`, `python`, `sql`, `git`, `terminal`, `umum`.
- `items`: 3 to 30 puzzles, each with `id`, `brief` and `spec`. A puzzle `id` and every `id` inside a `spec`: lowercase letters, digits and hyphens, starting with a letter or digit, at most 32 characters (`^[a-z0-9][a-z0-9-]{0,31}$`). Puzzle ids are unique, and inside one `spec` each id appears once across all its lists (`steps` with `extra`, `bins` with `items`, `left` with `right`).
- At most 64 KiB per file. A key may not appear twice in one object, and numbers are written as integers.
- Learner-facing text is `{ "id": "...", "en": "..." }`, or one string for code, numbers and names that read the same in both languages. It is 1 to 300 characters, except titles, descriptions and briefs.
- `language` (in `order-steps` and `click-the-line` only): one of `html`, `css`, `javascript`, `python`, `sql`, `bash`, `json`.

Refused in any string of a pack:

- control characters, line separators and invisible characters: format characters such as zero-width spaces, the soft hyphen, tag characters, the byte order mark and the text-direction characters (`\p{Cf}`), and private-use characters (`\p{Co}`). Two format characters are allowed: the zero-width joiner and non-joiner (U+200D and U+200C), which joined emoji and Persian or Indic writing need;
- `://` and `www.`;
- email addresses (a file name like `logo@2x.png` is not one, since its last part is a file extension);
- 10 or more digits next to each other or joined only by spaces, `.`, `-`, `+`, `(` or `)`, such as `0812 3456 7890` or `+62-812-3456-7890`. A long IP address is refused too, so use a short one in examples (`192.0.2.1`);
- chat group invite hosts (`chat.whatsapp.com`, `wa.me`, `t.me`, `discord.gg`, `discord.com/invite`).

Letter case does not matter. Links, emails, digits and invites are checked on a copy of the text normalised to NFKC, with U+200C and U+200D taken out, so full-width letters such as `ｈｔｔｐｓ：／／` and a `wa.me` with a joiner inside are still caught. The stored text is not changed. Titles, descriptions and briefs also may not hold `<`, `>`, `` ` `` or `\`. Code fields may hold them, since the app shows them as text.

Indonesian text uses the Hyper Sheets learner words "enggak" and "ingin". The words `gak`, `nggak` and `pengin` are refused as whole words, in any letter case. These text rules apply to a theme's title and description too.

#### The four kinds

Every `spec` may have `intro` (a text) and `shuffle` (`true` or `false`; in `order-steps` only `true`, since `false` would show the steps already in order). The Indonesian section above has a tiny example of each kind.

| Kind | Keys | Rules |
| --- | --- | --- |
| `order-steps` | `steps`, and optionally `layout` (`list`, `inline`), `language`, `same`, `extra` | `steps` 3 to 10, each `{id, text, why?, indent?}` with `indent` 0 to 8; `extra` (steps that do not belong) 0 to 5 of the same shape; ids unique across `steps` and `extra`; `same`: groups of 2 or more step ids whose order does not matter, each id in one group at most, the steps of a group next to each other in `steps`, and no single group holding every step when `extra` is empty; `shuffle` not `false` |
| `sort-bins` | `bins`, `items`, and optionally `sample` | `bins` 2 to 5, each `{id, label, hint?}`; `items` 4 to 24, each `{id, text, bin, why?}` with `bin` an existing bin; every bin holds at least one item; `sample` an integer from the number of bins to the number of items |
| `match-pairs` | `left`, `right`, `pairs` | `left` 2 to 8; `right` from `left`'s count to `left`'s count + 3, each `{id, text}`; `pairs` one per left card, each `{left, right, why?}`, no right card used twice; unpaired right cards are decoys |
| `click-the-line` | `lines`, `wrong`, and optionally `language`, `decoys`, `tell_count` | `lines` 3 to 40; `wrong` 1 to 5 and fewer than `lines`, each `{line, why?}` with `line` a 0-based index into `lines`, no index twice; `decoys` 0 to 5, each `{line, why}`, a right line that looks wrong, never a wrong line, no index twice; no `fix`, no `wrong_count` |

Other kinds are not accepted in schema 1.

#### Pack error codes

`FILE_TOO_LARGE`, `JSON_ENCODING`, `JSON_PARSE`, `JSON_DUPLICATE_KEY`, `JSON_NUMBER`, `TYPE`, `KEY_UNKNOWN`, `KEY_MISSING`, `SCHEMA_VERSION`, `SLUG_FORMAT`, `SLUG_FOLDER`, `AUTHOR_LOGIN`, `LICENSE`, `TOPIC`, `ITEM_COUNT`, `ID_FORMAT`, `ID_DUPLICATE`, `TEXT_LENGTH`, `TEXT_CHAR`, `TEXT_URL`, `TEXT_EMAIL`, `TEXT_DIGITS`, `TEXT_INVITE`, `TEXT_WORD`, `SPEC_KIND`, `SPEC_LANGUAGE`, `SPEC_LAYOUT`, `SPEC_COUNT`, `SPEC_RANGE`, `SPEC_REF`, `SPEC_SAME`, `SPEC_SHUFFLE`, `SPEC_BIN_EMPTY`, `SPEC_PAIR`, `SPEC_LINE`. Their meanings are written at the top of `tools/lib/pack.mjs`.

A pack's hash is computed the same way as a theme's.

### Insight mods (schema 1)

An insight is a recipe for one chart about a class, for example the exercises that fail most often. You choose what is measured, Hyper Sheets computes it. There is no code, no SQL and no student data in this repository, and as the author you do not receive the data.

The steps are the same as for a theme: copy `examples/insights/latihan-paling-sulit/insight.json` to `insights/your-insight/insight.json`, then run `node tools/validate.mjs insights/your-insight/insight.json`. Your PR changes one folder in `insights/` only, and that folder holds only `insight.json`, at most 8 KiB.

Every key is required: `schema`, `slug`, `title`, `description`, `author`, `license` and the four recipe keys below. The rules for texts, `slug`, `author.github` and `license` are those of packs.

| Key | Choices |
| --- | --- |
| `metric` | `runs` (how many times exercises were run), `active_students` (students who ran an exercise), `fail_rate` (percent of runs that failed), `pass_share` (percent of students who passed, of those who tried), `tries_to_pass` (average runs until the first pass) |
| `group_by` | `exercise`, `category`, `week` |
| `window_days` | `7`, `14`, `28`, `84` |
| `chart` | `bar`, `line` (only for `week`) |

What the app guards, whatever the recipe says:

- an insight is off until a teacher turns it on in their class;
- only people who may already see student progress in that class see the result;
- the result is numbers per group, without student names, and a group with fewer than 10 students is hidden.

#### Try your recipe on a made-up class

You need no account, no class and no student data, only Node 22 and a copy of this repository. `tools/preview.mjs` counts your recipe on a made-up class by the same rules as the Hyper Sheets server, then draws the chart.

1. Start from one question a teacher can act on, such as "which exercise should we go over again?".
2. Copy the closest example from `examples/insights/`, then change `slug`, `title`, `description`, `author` and the recipe.
3. Look at the result: `node tools/preview.mjs insights/your-insight/insight.json --lang en`. Add `--html preview.html` to open it in a browser, and leave out `--lang en` for the Indonesian text.
4. Try other classes: `--seed 2` makes a different one, and `--students 12` a small one. Many numbers are hidden in a small class, so check that your title and description still make sense.
5. Read the chart as the teacher. If you would not know what to do after seeing it, change the question.
6. Delete the preview file before you open the PR, because your PR may hold one folder only.

The made-up class has the cases a real one has: exercises few students have reached, a quiet exam week, and students who joined late. A program made its numbers, so never use them as research results. `--json` prints the numbers in the shape the server sends.

Need a measure that is not there? Open an issue with the question you want to answer. Using an insight's results in a thesis or a publication is research, so it needs a study registered with Hyper Sheets and the consent of its participants.

The error codes are in the Indonesian section above; their meanings are written at the top of `tools/lib/insight.mjs`.

### DCO

Every commit needs a `Signed-off-by: Name <email>` line that matches the commit's author name and email. With it you certify that you have the right to submit the work, under the Developer Certificate of Origin (https://developercertificate.org/). `git commit -s` adds it. If you forgot: `git rebase --signoff main`, then push your branch again.

### Licence

By opening a PR you license your theme or pack under CC BY 4.0 (see [themes/LICENSE.md](themes/LICENSE.md) and [packs/LICENSE.md](packs/LICENSE.md)). The tools and schemas in this repository are under MIT.

### Not accepted

- A PR that changes more than one folder across `themes/`, `packs/` and `insights/` (one theme plus one pack counts as two), or any other file outside them.
- Any file in a theme folder other than `theme.json`, in a pack folder other than `pack.json`, or in an insight folder other than `insight.json` (images are not supported in schema 1).
- Changing or removing someone else's theme or pack, or an `author.github` that is not your own GitHub login.
- File or folder names holding control characters (a newline or a tab, for example).
- Changes to `tools/`, `schemas/`, `.github/` (the PR template included), `tests/`, `examples/`, `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, any other `.md` file at the root, `themes/LICENSE.md`, `packs/LICENSE.md` and `insights/LICENSE.md`: only the repository owner changes those, and CI gives a loud notice for them. To suggest a change there, open an issue first.

### A list for the owner to read

CI also lists social host names (`linktr.ee`, `instagram.com`, `tiktok.com`, `x.com`, `facebook.com`, `youtube.com`, `line.me`), `@handles`, and the words `dm`, `ig`, `wa`, `discord` and `telegram` in the CI summary, for the owner to read in context. The list is not a refusal: most of what it finds is harmless. But a theme or a pack may not be used to move learners to another app or account.

### Review and withdrawal

The Hyper Sheets owner reviews every PR. A merge is not a release: Hyper Sheets publishes themes and packs from its own side. Anything published can be withdrawn, for example after a user report. Deleting its folder from this repository does not withdraw it.
