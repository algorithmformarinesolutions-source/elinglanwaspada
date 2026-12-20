# Integrasi estimasi gelombang WALHI ke backend website

## Yang ditambahkan
- `GET /wave` mengambil feed angin terbaru dari ThingSpeak dan menghitung Hs, Ts, serta kondisi governing dengan persamaan SMB/CERC yang sama dengan `walhi_gelombang/smb_wave.py`.
- Frontend mengambil hasil dari `/wave`; perhitungan perkiraan gelombang di browser tidak lagi dipakai sebagai hasil utama.
- Endpoint mengembalikan status AMAN/WASPADA/BAHAYA berdasarkan ambang pada `walhi_gelombang/alerts.py`.

## Konfigurasi server
Buat `backend.env` di root proyek (sejajar dengan `package.json`) berdasarkan `backend.env.example`, lalu isi:
- `THINGSPEAK_WAVE_CHANNEL_ID`
- `THINGSPEAK_WAVE_READ_API_KEY`

Jangan commit atau mengirim `backend.env` yang berisi API key. Server yang berjalan harus memiliki akses baca ke channel ThingSpeak 3433995 (atau channel yang ditentukan).

Parameter opsional:
- `WAVE_WIND_SPEED_FIELD` (default `field1`, satuan m/s)
- `WAVE_WIND_DIR_FIELD` (default `field2`, derajat)
- `WAVE_FETCH_METER` (default `150000`)
- `WAVE_DURATION_HOURS` (default `3`)

## Menjalankan lokal
```bash
npm install
npm run dev
```
Buka `http://localhost:3000/wave` untuk memeriksa JSON endpoint, lalu buka halaman dashboard.

## Catatan penting
- Endpoint `/wave` menghitung estimasi dari feed angin terbaru; ini bukan prediksi gelombang ke masa depan.
- Pastikan `field1` memang kecepatan angin dalam m/s. Jika unit atau field channel berbeda, ubah konfigurasi sebelum deploy.
- Integrasi ini tidak mengubah endpoint `/weather`, `/climate`, atau `/tide`.
- Setelah deploy, restart backend agar environment variable baru terbaca.
