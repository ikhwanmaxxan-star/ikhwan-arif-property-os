# Laporan Fasa 01: Enjin Kiraan Kewangan

30 Disember 2026. Semua angka dalam laporan ini ialah contoh rekaan. Kod berada pada branch kerja sahaja: **belum digabungkan ke `main`, belum dinaikkan, dan database sebenar tidak disentuh.**

## 1. Apa yang dibina
| Bahagian | Hasil |
|---|---|
| Perlindungan data | Butang **Full backup** (semua rekod dan fail dalam satu ZIP), skrip pemulihan, latihan pemulihan penuh, peringatan mingguan |
| Metrik | Lima metrik pulangan pada setiap projek. Tekan untuk lihat formula dan komponennya |
| Modal | Modal yang sudah dibayar diasingkan daripada modal yang masih dijangka |
| Untung | Empat peringkat: Projected, Booked, Paid in full, Final |
| Duit jualan | Rekod bayaran pembeli (sebahagian atau penuh), pulangan kepada pembeli, dan bayaran kepada owner |
| Tutup projek | Hanya selepas duit diterima penuh dan owner dibayar penuh. Projek dikunci, dan boleh dibuka semula |
| Pendua | Amaran sebelum simpan, dan senarai semakan untuk rekod lama. Tiada rekod dibuang sendiri |
| Perlindungan rekod | Batal dengan sebab menggantikan padam. Arkib menggantikan padam projek |
| Lain-lain | Refund daripada pembekal, "No more to pay" untuk kos yang sudah selesai, lajur baru dalam Excel |

## 2. Formula
| Metrik | Formula |
|---|---|
| Untung | Harga jual − jumlah kos projek |
| Jumlah kos projek | Harga bersih owner + kos dibayar + kos tertunggak |
| Return on Al-Arf Capital | Untung ÷ (modal dibayar + kos tertunggak) × 100 |
| ROI on Total Project Cost | Untung ÷ jumlah kos projek × 100 |
| Profit Margin | Untung ÷ harga jual × 100 |
| Simple Annualised Return | Return on Al-Arf Capital × 365 ÷ hari |
| Average Profit Per Month | Untung ÷ bulan kalendar |

**Tempoh** dikira dari tarikh terawal antara deal, tandatangan pertama dan belanja pertama, hingga duit jualan diterima penuh. Projek terjual yang belum dibayar dikira hingga hari ini. Projek belum terjual tidak menunjukkan dua metrik terakhir. Formula lengkap: `BUSINESS_RULES.md`.

**Ujian penerimaan:** harga bersih RM200,000, kos RM40,000, jual RM300,000, 1 Januari hingga 1 Julai.

| Metrik | Dijangka | Hasil |
|---|---|---|
| Untung | RM60,000 | RM60,000 |
| Return on Al-Arf Capital | 150% | 150% |
| ROI on Total Project Cost | 25% | 25% |
| Profit Margin | 20% | 20% |
| Annualised | lebih kurang 300% | 302.5% (181 hari) |
| Untung sebulan | RM10,000 | RM10,000 |

## 3. Perubahan kepada kiraan sedia ada
1. **Kos tertunggak kekal selepas jual.** Dahulu ia hilang apabila status bertukar kepada Sold, jadi untung naik tanpa sebab. Kini ia kekal sehingga dibayar, ditanda selesai, atau projek ditutup.
2. **ROI lama dikekalkan.** Definisinya sama, dan kini dinamakan Return on Al-Arf Capital. Satu-satunya perbezaan datang daripada perkara 1.
3. **Rekod dibatalkan tidak dikira. Refund ditolak daripada kos.**
4. **Anggaran cukai tidak berubah.** Ia masih ikut tarikh booking dan kos yang direkod sahaja. Kos tertunggak disebut di sebelahnya, tetapi tidak ditolak.

### Sebelum dan selepas
Harga bersih RM200,000, kos dibayar RM30,000, yuran ejen dijangka RM10,000 belum dibayar, jual RM300,000.

| Keadaan | Untung sebelum | Untung selepas | ROI sebelum | ROI selepas |
|---|---|---|---|---|
| Belum terjual | RM60,000 | RM60,000 | 150% | 150% |
| Ditukar kepada Sold | **RM70,000** | RM60,000 | **233.3%** | 150% |
| Ejen dibayar | RM60,000 | RM60,000 | 150% | 150% |

Projek yang tiada kos dijangka tidak berubah.

## 4. Keputusan ujian
| Ujian | Keputusan |
|---|---|
| Typecheck, lint, build | Lulus |
| Ujian unit | 49 lulus (30 lama, 19 baru) |
| Ujian pelayar sedia ada | 39 semakan lulus |
| Ujian pelayar dan peraturan database Fasa 01 | 7 lulus |
| Backup, padam semua, pulih ke akaun baru | 4 lulus: kandungan setiap jadual dan setiap fail sepadan |
| Lebar telefon dalam WebKit (enjin Safari) | 20 skrin lulus pada lebar 447 px; Chromium pada 375 px untuk skrin baru |
| Undur dan pasang semula migrasi | 3 lulus: struktur kembali sama tepat dengan sebelum Fasa 01, tiada rekod hilang |

Semua 15 senario yang diminta diuji: untung, rugi, pulang modal, pendahuluan owner, bayaran owner sebahagian, modal sifar, tiada harga jual, belum terjual, terjual dengan kos tertunggak, menunggu bayaran, bayaran sebahagian, pendua, transaksi dibatalkan, arkib, dan projek ditutup.

Tiga ujian lama diubah kerana peraturannya memang berubah: dua kerana nama medan, satu kerana kos tertunggak kini kekal selepas jual. Langkah "padam" dalam ujian pelayar ditukar kepada "batal" dan "arkib".

## 5. Had yang diketahui
- Backup masih ditekan sendiri. Pelan database percuma tiada backup automatik.
- Pemulihan diuji pada database tempatan, bukan pada projek Supabase kedua.
- Pada telefon, backup dengan banyak video mungkin gagal kerana memori. Guna komputer atau tinggalkan video.
- Semakan pendua hanya mengesan jumlah yang **sama tepat** dalam 14 hari. Bayaran yang dipecahkan tidak dikesan.
- Hanya reno, ejen dan peguam ada kos dijangka. Kos lain dikira apabila direkod.
- Dokumen dan gambar masih boleh dipadam. Menggantikan resit membuang fail resit lama.
- Harga dan bajet yang diedit tiada sejarah perubahan (dirancang untuk fasa kemudian).
- Tiada baki tunai syarikat (Fasa 04). Dashboard mengira seluruh modal projek terjual sebagai "in use" sehingga duit diterima penuh.

## 6. Migrasi database
| Fail | Kesan |
|---|---|
| `20261230000015_full_backup.sql` | Fungsi backup dan tarikh backup terakhir |
| `20261230000016_financial_engine.sql` | Lajur, dua jadual dan peraturan baru. Tiada baris sedia ada diubah atau dibuang |

**Menaikkan (perlu kelulusan owner):**
1. Muat turun Excel dan fail setiap projek daripada app sekarang, kerana butang Full backup belum ada di sana.
2. Pasang migrasi 15, kemudian 16.
3. Terus naikkan kod. Antara langkah 2 dan 3, butang padam belanja dalam app lama akan ditolak; yang lain berfungsi.
4. Banding bilangan rekod dan jumlah setiap projek dengan sebelum migrasi.
5. Tekan **Full backup** kali pertama, dan jalankan semakan `--check`.

**Mengundur:** buat Full backup, naikkan semula kod lama, kemudian jalankan `supabase/rollback/20261230000016_financial_engine.sql` dan selepas itu `20261230000015_full_backup.sql`. Rekod yang app lama tidak faham (dibatalkan, refund, duit jualan) dipindahkan ke schema `phase01_kept`, bukan dibuang. Selepas mengundur, refund tidak lagi ditolak daripada kos.

## 7. Keputusan yang masih menunggu owner
1. Bila Fasa 01 hendak dinaikkan.
2. Tarikh untung dikira untuk cukai: booking, SPA atau duit diterima. Perlu disahkan akauntan.
3. Backup automatik: pelan berbayar, atau kekal dibuat sendiri setiap minggu.
4. Deposit yang disimpan apabila pembeli tarik diri: buat masa ini direkod dalam Finance sebagai pendapatan lain.
5. Tempoh biasa mutual agreement, pengguna lain, dan pelabur luar (untuk fasa kemudian).
