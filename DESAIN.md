# DESAIN — Token Radar v3 (radar-3-fitted)

## Satu kalimat
Radar yang sama seperti v2, tetapi nilainya **di-fit dari snapshot** (bukan
median + bobot tangan) dan **dibuktikan dengan validasi held-out** — supaya
juri, yang memutuskan pada kriteria pertama yang berbeda, melihat model yang
teruji, bukan klaim.

## Bar kompetisi (riset 10 Des 2026, leaderboard token-radar-01)
- Juara: `Huber size-curve value + peer odds (AUC .84/.80)`, `758 accounted,
  198 ranked`, `value and odds terms kept only if they pass two held-out
  tests`, `walk-forward x2.02–x2.92`, `Brier .159–.199`, `costed farm plans`.
- v2 kita: 12-0 tak terkalahkan tapi cuma 12 match (WR 88,07%, rank 16.939);
  model median + bobot tangan (40/25/20/15); 178 baris; judul placeholder
  "Hopeful Node"; validasi NOL.
- Aturan main final (RULES.txt): v2 kemungkinan **tersaring** dari final
  (interval high 91,46% di bawah garis 40 besar). v3 harus menang telak
  lawan dashboard house di dev heat (margin 5) supaya intervalnya naik.

## Yang berubah vs v2
1. **Nilai: kurva Huber yang di-fit.** `log(mcap) ~ a + b·log(tvl) +
   c·age_years + d·growth_pct`, di-fit Huber-IRLS pada 128 live peer
   (mcap/tvl valid). Menggantikan median kategori + pengali growth/maturity
   tangan. Implied value = exp(prediksi kurva). Peer-median dipertahankan
   sebagai **starter** (pembanding validasi) dan fallback bila kurva tak
   bisa di-fit.
2. **Odds: logistik yang di-fit.** Fitur: category token share, log TVL,
   growth, age. Label: has-token (live vs pre-token). Fit IRLS
   deterministik. Skor 0–100 = 100 × probabilitas fit. Band dan threshold
   farm dipertahankan (Strong ≥65, Possible ≥40; Farm ≥50, Watch ≥35).
3. **Validasi (dihitung program, ditampilkan di dashboard):**
   - Held-out 5-fold atas 128 live peer: miss kurva vs starter (median
     |log error| sebagai faktor ×N.N).
   - Walk-forward: fit pada peer listed sebelum 2025-01-01, uji pada yang
     listed sesudahnya; miss kurva vs starter.
   - Odds AUC + Brier, 5-fold CV dengan **fitur out-of-fold** (category
     share dihitung dari train fold saja — tanpa itu ada leakage).
     Pembanding: skor bobot-tangan v2 pada fold yang sama.
   - Placebo: label diacak (seed tetap) → AUC ≈ 0,5; kurva pada mcap
     diacak → miss membesar. Dilaporkan sebagai "placebo rejected".
   - Bootstrap B=200 (mulberry32, seed tetap) atas live peer: refit kurva,
     hitung p10–p90 tiap baris → implied_low/high. Koefisien kurva juga
     dilaporkan dengan rentang bootstrap.
4. **Cakupan: 178 → 198 baris.** v2 hanya meranking rankable di bawah floor
   (138) + watchlist (40). v3 meranking **semua rankable (198)** termasuk
   60 di atas floor yang lolos semua tes house rule. Diukur di snapshot
   sealed: rankable total 198, di bawah floor 138, di atas floor 60.
   (Starter house meranking 200 dengan aturan isRankable yang lebih longgar;
   juara meranking 198 — sama dengan aturan ketat v2.)
5. **Ledger + integrity strip.** 758 total = 198 ranked + 144 pre-token
   ter-exclude (128 kategori, 11 versioned, 5 wrapped-word, 0 exchange)
   + 416 live-token (144 bermarket-cap, 128 jadi peer). Strip menjelaskan
   tiap alasan exclude, plus caveat: snapshot tidak membawa parentProtocol,
   jadi protokol di atas floor di luar watchlist diranking sebagai kandidat
   mandiri karena lolos semua tes yang snapshot bawa.
6. **Judul pitch** (diisi angka terukur setelah diukur, ≤200 karakter):
   `Token Radar v3: Huber size-curve value (held-out miss ×A vs starter ×B),
   peer odds AUC .XX / Brier .XXX, 758 accounted, 198 ranked, costed farm plans`.

## Yang TIDAK berubah
- Farm verdict + 6 langkah costed per baris (v2 sudah bagus).
- Dashboard statis tanpa network; sort/filter/detail view; live-token view.
- Gate shape: board 100–4000 baris, watchlist ter-cover penuh, rank 1..N,
  implied tidak naik seiring rank, farm_steps 3–12 × 20–600 karakter,
  3 screenshot, dossier via buildDossier, sumber dashboard <64 KB.
- main.ts, vendor/, LICENSE, .makefun/owner.json tidak berubah kecuali
  yang diperlukan.

## Data & pengujian
- **Snapshot sealed ADA di kit** (`token-radar-01-kit/.../input/snapshot.json`,
  758 protokol, as_of 2026-11-14) — tugas awal mengira tidak ada, ternyata
  ada dan RULES menyatakan grader membaca byte yang sama. Uji utama di
  snapshot ini (bukan stand-in DefiLlama). Snapshot TIDAK disalin ke repo;
  model menghitung segalanya dari snapshot yang diberikan.
- Uji kedua: snapshot sintetis kecil (buatan tangan, ~30 protokol: null,
  kategori tipis, nama versioned) untuk robustness.
- Uji: board 198 baris; validasi terhitung (bukan placeholder) dan waras;
  determinisme (dua run → byte-identik: board.json, data.js, dossier.json);
  dashboard di browser asli, 0 console error; 3 screenshot di-render ulang
  agar cocok dengan dashboard v3.

## Hasil terukur (10 Des 2026, snapshot sealed 758 protokol)

- **Kurva: `log_tvl` saja yang lolos seleksi.** Held-out miss per set:
  `log_tvl` ×3.5445, `log_tvl+age_years` ×3.5532, `log_tvl+growth` ×3.4902,
  `log_tvl+age_years+growth` ×3.5952. Aturan "paling sederhana dalam 2% dari
  yang terbaik" memilih `log_tvl` (3.5445 ≤ 3.4902 × 1.02). Koefisien:
  intercept 6.4682, log-TVL 0.5516, age 0, growth 0; bootstrap log-TVL
  [0.4297, 0.6452]. Walk-forward (cutoff 2025-01-01, 64 train / 31 test):
  kurva ×3.0487 vs starter ×5.2946 — justru lebih baik dari held-out,
  karena koefisien growth yang tidak stabil tidak ikut dibawa ke masa depan.
  Placebo kurva (mcap diacak, seed 20261212): ×3.7484 — hanya sedikit lebih
  buruk dari ×3.5445, karena median error didominasi lebar sebaran market
  cap; edge kurva yang jelas adalah atas starter (×5.2759) dan ke depan
  (walk-forward). Diagnostik tambahan: dummy kategori (8 kategori teratas)
  tidak membantu held-out (×3.5860 vs ×3.6089 OLS) — kurva tetap global.
- **Odds: `share+scale+age` yang lolos.** AUC per set: `share+scale` 0.6044,
  `share+scale+age` 0.6708, `share+scale+growth` 0.6197,
  `share+scale+growth+age` 0.6732, `+chains` 0.6691. Aturan "paling
  sederhana dalam 0.01 dari yang terbaik" memilih `share+scale+age`.
  AUC fitted 0.6708 vs hand 0.6341; Brier 0.2296 vs 0.2353; placebo 0.485.
  Bobot: intercept −3.1846, share 2.8071, scale 0.4852, age 2.0169,
  growth 0, chains 0. Growth berbobot negatif pada fit penuh (−2.97) dan
  tidak lolos seleksi — di snapshot ini protokol yang tumbuh paling cepat
  adalah yang paling muda dan kecil, yang paling sering belum punya token.
- **Cakupan:** board 198 baris (40 watchlist + 138 di bawah floor + 60 di
  atas floor); ledger 758 = 198 + 144 ter-exclude + 416 live; verdict 26
  Farm, 109 Watch, 63 Low priority; implied $103.786.782 (rank 1) s.d.
  $3.194.108 (rank 198). `boardIssue` null.
- **Robustness:** snapshot sintetis 36 protokol (null, kategori null, TVL 0,
  nama versioned, wrapped, Bridge, nama exchange) — model jalan tanpa crash,
  ledger eksak, exclude benar, seleksi istilah bekerja di data lain
  (kurva memilih `log_tvl+age_years`, odds memilih `share+scale`). Gate
  menolak board 10 baris (di bawah minimum 100) sebagaimana mestinya.
  Satu catatan: walk-forward pada peer set yang sangat kecil memberi miss
  NaN (fit butuh ≥12 peer) — dashboard dan main.ts mencetak `n/a`, bukan
  ×NaN.
- **Determinisme:** dua run penuh byte-identik (board.json, data.js,
  dossier.json, dashboard, screenshots). Dashboard total teks 40.373 byte
  (< 64 KB). Browser asli (Chromium lokal via CDP): 0 console error, 0
  failed request; detail view "matches the board (display rounding only)";
  3 screenshot di-render ulang (1-board, 2-detail, 3-filtered), semua
  < 512 KiB. Panel validasi + integrity strip awalnya di atas tabel dan
  mendorong tabel keluar viewport screenshot — dipindah ke bawah tabel
  (detail-holder) supaya framing screenshot sama dengan v2.
- **Judul pitch yang diusulkan (136 karakter):**
  `Token Radar v3: Huber size-curve value, held-out miss ×3.54 vs starter ×5.28, peer odds AUC 0.67 / Brier 0.23, 758 accounted, 198 ranked`
- **Gap yang tersisa vs juara:** walk-forward kita ×3.05 vs juara
  ×2.02–×2.92; odds AUC kita 0.67 vs juara 0.80–0.84. Kurva global
  log-TVL saja sudah di batas data untuk keluarga fitur ini (kategori,
  age, growth, chains semua gagal lolos held-out). Menutup gap itu butuh
  keluarga fitur lain, bukan tuning threshold — di luar scope v3 ini.

## Risiko
- Odds fit bisa mengubah distribusi verdict (Farm/Watch/Low) — ukur dulu;
  threshold tidak di-tune supaya terlihat bagus.
- v3 menggantikan v2 (Force_Last): gerbang kompetisi — submit hanya bila
  v3 jelas mengalahkan v2 pada checklist bar kompetisi.
- Waktu: tutup 14 Des 10:00 UTC. Build selesai 12 Des supaya verifikasi +
  push + submit masih sempat.
