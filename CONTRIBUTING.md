# Contributing a theme

[Bahasa Indonesia](#bahasa-indonesia) · [English](#english)

## Bahasa Indonesia

### Sebelum mulai

- Kamu harus berusia 18 tahun atau lebih untuk menerbitkan tema.
- `author.github` di temamu harus login GitHub milikmu sendiri, akun yang sama dengan yang membuka PR.
- Setiap PR dibaca oleh pemilik Hyper Sheets sebelum apa pun dirilis.

### Langkah

1. Fork repositori ini, lalu salin contohnya:

   ```sh
   mkdir -p themes/nama-temamu
   cp examples/teh-hijau/theme.json themes/nama-temamu/theme.json
   ```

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
- `title.id` dan `title.en`: 1 sampai 40 karakter. `description.id` dan `description.en`: 1 sampai 140 karakter. Tanpa karakter kontrol atau karakter arah teks, tanpa `<`, `>`, `` ` ``, `\`, dan tanpa tautan (`://` atau `www.`).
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

Tema yang gagal ditolak, bukan sekadar diberi peringatan.

### Kode galat

`FILE_TOO_LARGE`, `JSON_ENCODING`, `JSON_PARSE`, `JSON_DUPLICATE_KEY`, `JSON_NUMBER`, `TYPE`, `KEY_UNKNOWN`, `KEY_MISSING`, `SCHEMA_VERSION`, `SLUG_FORMAT`, `SLUG_FOLDER`, `TEXT_LENGTH`, `TEXT_CHAR`, `TEXT_URL`, `AUTHOR_LOGIN`, `LICENSE`, `COLOR_FORMAT`, `CONTRAST`. Di CI ada juga `NOT_A_FILE` (yang di-commit bukan berkas biasa, misalnya symlink).

### Hash isi

Hash tema adalah `sha256` (hex huruf kecil) dari JSON kanonis seluruh berkas: kunci diurutkan menurut code point di setiap tingkat, tanpa spasi, UTF-8, tanpa escape untuk `/` dan karakter non-ASCII. CI mencetaknya, dan Hyper Sheets menyimpannya bersama versi yang terbit. Cek sendiri dengan `node tools/hash.mjs themes/nama-temamu/theme.json`.

### DCO

Setiap commit wajib punya baris `Signed-off-by: Nama <email>` yang sama dengan nama dan email penulis commit itu. Dengan baris itu kamu menyatakan berhak mengirim karya ini, sesuai Developer Certificate of Origin (https://developercertificate.org/). `git commit -s` menambahkannya. Kalau lupa: `git rebase --signoff main`, lalu push ulang cabangmu.

### Lisensi

Dengan membuka PR, kamu melisensikan temamu dengan CC BY 4.0 (lihat [themes/LICENSE.md](themes/LICENSE.md)). Alat dan skema di repositori ini memakai MIT.

### Yang enggak diterima

- PR yang mengubah lebih dari satu folder tema, atau berkas di luar `themes/`, `examples/`, dan dokumen.
- Berkas lain di folder tema selain `theme.json` (gambar belum didukung di skema 1).
- Perubahan pada `tools/`, `schemas/`, `.github/`, dan `tests/`: hanya pemilik repositori yang mengubahnya. Kalau kamu ingin mengusulkan perubahan di sana, buka issue dulu.

### Review dan penarikan

Pemilik Hyper Sheets membaca setiap PR. Merge belum berarti terbit: Hyper Sheets menerbitkan tema dari sisinya sendiri. Tema yang sudah terbit bisa ditarik, misalnya karena laporan dari pengguna. Menghapus folder tema dari repositori enggak menarik tema yang sudah terbit.

## English

### Before you start

- You must be 18 or over to publish a theme.
- `author.github` in your theme must be your own GitHub login, the same account that opens the PR.
- The Hyper Sheets owner reviews every PR before anything ships.

### Steps

1. Fork this repository and copy the sample:

   ```sh
   mkdir -p themes/your-theme
   cp examples/teh-hijau/theme.json themes/your-theme/theme.json
   ```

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
- `title.id` and `title.en`: 1 to 40 characters. `description.id` and `description.en`: 1 to 140 characters. No control or text-direction characters, no `<`, `>`, `` ` ``, `\`, and no links (`://` or `www.`).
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

A theme that fails is refused, not warned.

### Error codes

`FILE_TOO_LARGE`, `JSON_ENCODING`, `JSON_PARSE`, `JSON_DUPLICATE_KEY`, `JSON_NUMBER`, `TYPE`, `KEY_UNKNOWN`, `KEY_MISSING`, `SCHEMA_VERSION`, `SLUG_FORMAT`, `SLUG_FOLDER`, `TEXT_LENGTH`, `TEXT_CHAR`, `TEXT_URL`, `AUTHOR_LOGIN`, `LICENSE`, `COLOR_FORMAT`, `CONTRAST`. CI adds `NOT_A_FILE` (what was committed is not a plain file, a symlink for example).

### Content hash

A theme's hash is the `sha256` (lowercase hex) of the canonical JSON of the whole file: keys sorted by code point at every level, no whitespace, UTF-8, `/` and non-ASCII characters not escaped. CI prints it, and Hyper Sheets stores it with the published version. Check it yourself with `node tools/hash.mjs themes/your-theme/theme.json`.

### DCO

Every commit needs a `Signed-off-by: Name <email>` line that matches the commit's author name and email. With it you certify that you have the right to submit the work, under the Developer Certificate of Origin (https://developercertificate.org/). `git commit -s` adds it. If you forgot: `git rebase --signoff main`, then push your branch again.

### Licence

By opening a PR you license your theme under CC BY 4.0 (see [themes/LICENSE.md](themes/LICENSE.md)). The tools and schemas in this repository are under MIT.

### Not accepted

- A PR that changes more than one theme folder, or files outside `themes/`, `examples/` and the docs.
- Any file in a theme folder other than `theme.json` (images are not supported in schema 1).
- Changes to `tools/`, `schemas/`, `.github/` and `tests/`: only the repository owner changes those. To suggest a change there, open an issue first.

### Review and withdrawal

The Hyper Sheets owner reviews every PR. A merge is not a release: Hyper Sheets publishes themes from its own side. A published theme can be withdrawn, for example after a user report. Deleting a theme folder from this repository does not withdraw a published theme.
