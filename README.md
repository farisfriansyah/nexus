# Nexus Plant Management Dashboard

Fondasi dashboard plant dengan mode TV dan Analitik. Widget sengaja tetap kosong; aplikasi tidak mengarang angka bisnis.

## Menjalankan

Persyaratan: Node.js 20.9+ dan pnpm.

```bash
pnpm install
Copy-Item .env.example .env.local
# Isi AUTH_SECRET, AUTH_GOOGLE_ID, AUTH_GOOGLE_SECRET
pnpm dev
```

Untuk menghasilkan secret lokal: `npx auth secret` atau buat nilai acak minimal 32 karakter. Jangan commit `.env.local`.

`pnpm build` menghasilkan ulang Prisma Client dari skema terbaru sebelum membangun aplikasi. Jika pemeriksaan tipe dijalankan terpisah setelah skema berubah, jalankan `pnpm db:generate` terlebih dahulu.

## Google OAuth

1. Di Google Cloud Console, buat/pilih project dan aktifkan Google Identity / OAuth.
2. Konfigurasikan consent screen. Jika organisasi memakai Google Workspace, pilih **Internal** untuk membatasi pengguna ke organisasi.
3. Buat OAuth Client ID bertipe **Web application**.
4. Tambahkan Authorized JavaScript origin `http://localhost:3000`.
5. Tambahkan Authorized redirect URI `http://localhost:3000/api/auth/callback/google` (ganti origin sesuai domain produksi).
6. Salin client ID dan secret ke `AUTH_GOOGLE_ID` dan `AUTH_GOOGLE_SECRET`; set `AUTH_URL`, `AUTH_SECRET`, dan `ALLOWED_EMAIL_DOMAIN` di deployment.

Pembatasan domain diperiksa server-side di callback Auth.js: email harus terverifikasi, domain harus cocok persis tanpa membedakan kapital, dan klaim `hd` jika diberikan harus cocok. `hd` yang dikirim saat authorize hanyalah petunjuk UI, bukan kontrol keamanan.

Halaman login menggunakan Google OAuth. `pnpm dev` dan `npm run dev` hanya mendengarkan `127.0.0.1` dan otomatis menggunakan sesi lokal ber-role `dev`, tanpa login Google. Hentikan server untuk menonaktifkannya; pengguna lain di komputer yang sama juga dapat mengaksesnya. Perubahan data tetap memakai database yang dikonfigurasi, sehingga jangan gunakan database bersama jika perubahan tersebut tidak diinginkan. Bypass ini tidak mencatat login individual dan tidak aktif di production. Jangan mengatur `AUTH_LOCAL_BYPASS` secara manual atau menjalankan server bypass melalui jaringan.

## Konfigurasi

| Variabel | Fungsi | Default |
| --- | --- | --- |
| `AUTH_SECRET` | Kunci sesi Auth.js | wajib |
| `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET` | Kredensial Google OAuth | wajib |
| `ALLOWED_EMAIL_DOMAIN` | Domain email yang diizinkan | `mikatasa.com` |
| `ADMIN_EMAILS` | Daftar email legacy dengan akses kelola, dipisah koma; dipakai jika email tidak ditemukan di tabel `users` | kosong |
| `SESSION_MAX_AGE_SECONDS` | Durasi maksimum sesi JWT | 30 hari |
| `API_BASE_URL` | URL backend CI4/Laravel untuk BFF | tidak ada |
| `DATABASE_URL` | URL MySQL/MariaDB untuk role pengguna dan data aplikasi | `mysql://root@127.0.0.1:3306/nexus_plant` |
| `HEARTBEAT_RELOAD_MINUTES` | Watchdog jika heartbeat macet | 10 menit |

Role login dibaca dari kolom `users.email` dan `users.role` berdasarkan email Google. Role `dev` memiliki akses kelola, termasuk pengaturan ambang indikator dan layout; role `viewer` hanya dapat melihat dashboard. Role `admin` lama tetap diakui untuk kompatibilitas. Perubahan role berlaku setelah pengguna login kembali. `ADMIN_EMAILS` dipertahankan sebagai fallback kompatibilitas jika akun tidak memiliki baris di tabel `users`.

Route privat memeriksa sesi di proxy, server layout, serta handler yang memerlukan autentikasi. Route API backend sebaiknya menggunakan `requireSession()` di setiap handler.

## Log error

Error server yang tidak tertangani dan kegagalan operasi yang ditangani dicatat di konsol proses server; untuk service systemd lihat `journalctl -u nexus -f`. Error browser dicatat di konsol DevTools browser, termasuk kegagalan query/mutasi dan error yang tidak tertangani; log browser tidak dikirim ke server. Logger baru menyertakan waktu UTC, konteks, jenis error, serta kode atau digest jika tersedia, tanpa body, header, query string, pesan error, atau stack. Log lama dan log bawaan framework masih dapat memuat detail error, sehingga aksesnya harus dibatasi dan isinya diperiksa sebelum dibagikan. Log konsol tidak menyediakan penyimpanan atau riwayat tersendiri, dan tidak menjamin penangkapan setiap kegagalan browser atau jaringan.

## Riwayat login

Login Google dan login pengembangan yang berhasil dicatat dalam tabel `LoginLog`: email, nama, role, metode login, user-agent, dan waktu pencatatan database. Token dan kredensial tidak disimpan. Kegagalan menyimpan log dicatat pada log server dan tidak memblokir login; akses tabel perlu dibatasi karena memuat data pengguna. Jalankan `pnpm db:deploy` pada database deployment untuk menerapkan migrasi sebelum memakai fitur ini.

Tabel `AuditLog` mencatat perubahan ambang (nilai sebelum dan sesudah), perubahan layout/preset, penolakan domain atau akses, kegagalan callback Google, serta transisi alert Travo ke bahaya, keluar dari bahaya, dan kembali normal. Alert dinilai dari pembacaan aktual yang valid ketika dashboard aktif; tidak ada pemantauan ketika seluruh dashboard tertutup. Data usang atau tidak tersedia tidak dianggap sebagai pemulihan. `TravoAlertState` menyimpan status terakhir untuk mencegah duplikasi antar-dashboard. Waktu pada data alert adalah timestamp sumber, sedangkan `createdAt` adalah waktu pencatatan database.

Jika terjadi deadlock database, pencatatan alert dicoba ulang maksimal dua kali; kegagalan setelah percobaan ulang dicatat pada log server.

Pencatatan seluruh indikator satu Travo digabung dalam satu transaksi untuk mengurangi query berurutan. Transaksi menunggu koneksi maksimal 10 detik dan memiliki timeout 15 detik; gangguan database tetap dicatat di log server.

Log yang berusia lebih dari satu tahun dihapus otomatis paling sering sekali sehari saat aplikasi menerima data Travo; jika dashboard tidak aktif, pembersihan tertunda sampai data berikutnya diterima. Batasi akses database ke tabel log karena mengandung data pengguna.

Tombol notifikasi menampilkan indikator Travo yang merah berdasarkan pembacaan tidak lebih dari 30 detik serta riwayat alert terbaru; pilih **Lihat semua** untuk riwayat lengkap, termasuk yang sudah tidak merah. Tidak adanya pembacaan merah terbaru tidak memastikan sensor normal. Status dibaca dan teratasi berlaku bersama untuk semua pengguna yang login. Teratasi ditandai manual dan tidak berarti sensor sudah normal. Alert simulasi tidak disimpan; pemantauan dan retensi mengikuti batasan di atas. Jalankan `pnpm db:deploy` sebelum menggunakan fitur notifikasi.

## Database lokal XAMPP

Widget Produksi & Packing membaca nama produk dan kode batch dari baris `reactor_data` terbaru untuk setiap `reactor_id`, berdasarkan `created_date` lalu `id`. Waktu yang ditampilkan mengikuti zona waktu sesi database; baris terbaru dapat berasal dari periode sebelumnya dan bukan jaminan batch masih berjalan. Pembacaan diperbarui bersama data live setiap 10 detik saat widget terlihat.

1. Jalankan **MySQL** dari XAMPP Control Panel dan buat database `nexus_plant` lewat phpMyAdmin dengan collation `utf8mb4_unicode_ci`.
2. Atur `DATABASE_URL` di `.env.local` ke `mysql://root@127.0.0.1:3306/nexus_plant`. Jika root memakai password atau port MySQL berbeda, sesuaikan URL (encode karakter khusus pada password).
3. Terapkan skema: `pnpm db:migrate`.

Untuk memindahkan versi layout dari PostgreSQL lokal lama, jangan hapus database PostgreSQL sebelum selesai. Set `POSTGRES_SOURCE_URL` di `.env.local` ke URL PostgreSQL lama, lalu jalankan `pnpm db:copy-postgres`. Perintah hanya menyalin tabel `LayoutVersion` ke MySQL dan menolak menimpa tabel target yang sudah berisi data. Setelah aplikasi dan layout terverifikasi di MySQL, URL PostgreSQL lama dapat dihapus.

## Preset layout TV

Admin dapat membuka **Preset layout** dari navbar TV untuk membuat, mengganti nama, dan menghapus preset bersama. Preset baru dimulai dari layout TV yang sedang diterbitkan; tiap tab dapat disesuaikan melalui editor preset dan langsung tersimpan. Perangkat TV memilih preset lewat selector di navbar, lalu pilihan disimpan di local storage perangkat dan digunakan pada seluruh tab. Profile layout disimpan pada tabel `TvLayoutProfile`; jalankan `pnpm db:migrate` setelah mengambil perubahan skema.

## Struktur dan validasi

- Tab tunggal dikonfigurasi pada `src/config/tabs.ts`; seed layout TV/Analitik berupa data bertipe dan divalidasi Zod.
- Preferensi lokal disimpan per email/perangkat lewat repository versioned dengan migrasi. Implementasi repository API dapat menggantikan local storage.
- Route `/api/mock/stream` mengirim heartbeat SSE; belum mengandung metrik bisnis. Stream diperbarui setiap lima menit secara terjadwal tanpa dianggap sebagai error; gangguan koneksi dan kegagalan heartbeat tetap dicatat di konsol browser.
- `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm test:e2e`, dan `pnpm build`.
- Playwright menggunakan sesi viewer tiruan yang hanya aktif pada environment non-production melalui `AUTH_E2E_BYPASS`; jangan set variabel ini di deployment. Validasi Google OAuth live tetap perlu kredensial dan diuji manual di environment terkonfigurasi.

Pada mode TV, widget dipasang untuk slide aktif dan tiga slide di setiap sisinya (maksimal tujuh saat carousel diam), termasuk melingkar dari slide terakhir ke pertama. Slide lain yang sedang terlihat selama transisi juga dipasang sementara; widget di luar jangkauan dilepas sampai diperlukan lagi. Ini menunda render dan pengambilan data widget, bukan seluruh JavaScript widget. Ukur LCP dan INP pada build production (`pnpm build` lalu `pnpm start`), karena kompilasi dan Fast Refresh pada `pnpm dev` dapat mendominasi hasil. Bandingkan reload dan interaksi pada tab, viewport, jaringan, dan throttling CPU yang sama.

## Checklist verifikasi manual

- [ ] Login dengan email domain yang salah ditolak dan pesan domain ditampilkan.
- [ ] Coba ukuran 1280×720, 1366×768, 1920×1080, 2560×1440, dan 3840×2160 di setiap tab.
- [ ] Pastikan TV mode tidak scroll, uji keyboard, drag/swipe, autoplay, pause/resume, dan slide yang di-hide.
- [ ] Uji tampilan pada layar TV nyata, Wake Lock, fullscreen, dan kursor auto-hide.
- [ ] Ganti tema dark/light dan cek kontras.
- [ ] Sembunyikan semua widget pada satu slide, pastikan slide dilewati; reload dan cek persistensi.
