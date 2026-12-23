# Pertanyaan terbuka Logistik

Widget saat ini menggunakan data ilustrasi, bukan koneksi AX, FAA, WMS, PGA, Ops.Eng, atau K3. Contoh delivery memakai periode Januari–September 2022–2026 dan tidak membawa outstanding dari tahun sebelumnya. Perbandingan product base dan top 10 juga merupakan ilustrasi, bukan data produk aktual.

Grafik riwayat bulanan belum mencakup rincian sumber dan agregasi lima tahun. Delivery tracking, product sales trend, dan plan execution belum diimplementasikan; visualisasi planning, utilisasi, OOS, forklift, dan efisiensi juga masih memerlukan penyempurnaan sesuai spesifikasi sebelum dipakai secara operasional.

| No | Widget | Masalah | Keputusan sementara ([ASUMSI]) | Perlu dikonfirmasi ke (PIC) |
|---|---|---|---|---|
| 1 | OTD | Celah 89–90 dan tol. hari RSD vs Actual | 89–<90 kuning; toleransi 0 hari; tabel status biner | Robi |
| 2 | Whse A Utilization | Celah 94–95 dan arah terbalik | 90–95 kuning, >95 merah | Gunawan |
| 3 | Planning Accuracy | Min 70% vs hijau >=90% | Hijau >=90, kuning 70–89, merah <70 | Adelina |
| 4 | OOS | Celah SS–Buffer; formula; PVA; MP12A | SS–Buffer merah; PVA dijumlah; MP12A dipakai | Gries |
| 5 | Forklift | Formula dan target unit; hour counter | Running/standard; unit tanpa counter berstatus no data | Gunawan/Handoyo/Freddy |
| 6 | Output Whse A | Total stock vs total pengiriman | Pakai total pengiriman / MP | Gunawan |
| 7 | Output Delivery | Retail-Member vs non cabang-MK | Ambil Retail+Member sampai MK dijelaskan | Robi |
| 8 | Target history/FAA | Sumber nilai target | Belum ada target numerik = neutral | Adelina/Gunawan/Gries |
| 9 | Logistic Cost | Daftar kategori biaya | Dummy memakai kategori placeholder | Rudy P. |
| 10 | Dead Stock | X hari ageing dan Whse G vs I | 180 hari; label gudang G | Adelina/Puji/Ryan |
| 11 | Inventory Days | Kategori inventory dan status | Gunakan status target bila target tersedia | Adel/Gries |
| 12 | Top 10 FG | Definisi minggu | [ASUMSI] Senin–Minggu, perlu cut-off | Rudy P. |
| 13 | Order Fulfillment | Carry-over lintas tahun | Belum ada carry-over lintas tahun dalam dummy | Rudy P. |
| 14 | Cumulative Delivery | Granularitas on track | Harian dalam bulan berjalan; delta netral | Rudy P. |
| 15 | 5-Year Overview | Pembanding YTD | YTD like-for-like | Rudy P. |
| 16 | Stock vs Order | Aturan top 5 TV | Item rasio terendah, lalu order terbesar | Adelina |
| 17 | Plan Execution | Penempatan slide TV | Hidden default dan belum ditempatkan | Adelina |
| 18 | Slide 16 & 21 | Widget tunggal | Widget melebar penuh | Tim Data |
| 19 | Rotasi TV | Pengelompokan 27 slide | Urutan Page-N dipertahankan, section ditampilkan | Pemilik Dashboard |
| 20 | Kecelakaan Kerja | Band threshold | 0 hijau, 1–3 kuning, >3 merah | Rudy P./K3 |
