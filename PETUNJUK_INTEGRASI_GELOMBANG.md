# Integrasi gelombang ke backend EWS

## Perubahan
- Menambahkan endpoint `GET /wave`.
- Endpoint memakai channel cuaca ThingSpeak yang sama dengan `/weather`, sehingga tidak membutuhkan API key gelombang terpisah.
- Hs dan Ts dihitung di backend dengan persamaan SMB/CERC dari `walhi_gelombang/smb_wave.py`.
- Endpoint mengembalikan 100 feed terakhir sebagai `series`; grafik frontend menghubungkan titik-titik Hs berdasarkan waktu.
- Frontend memuat gelombang secara terpisah agar kegagalan endpoint gelombang tidak menghentikan pembaruan cuaca, iklim, atau pasut.
- API_BASE otomatis diarahkan ke port 3000 saat halaman dibuka dari Live Server port 5500.

## Menjalankan lokal
1. Pastikan `backend.env` di root proyek sudah berisi `THINGSPEAK_WEATHER_CHANNEL_ID` dan `THINGSPEAK_WEATHER_READ_API_KEY` yang sama dengan konfigurasi backend cuaca saat ini.
2. Jalankan `npm install` jika belum pernah.
3. Jalankan backend: `npm run dev`.
4. Buka `http://127.0.0.1:3000/` untuk menggunakan frontend yang disajikan backend.

Jika ingin tetap memakai Live Server, jalankan backend di port 3000 terlebih dahulu, lalu buka `http://127.0.0.1:5500/frontend/html.html`. CORS sudah aktif dan frontend akan mengirim API ke port 3000.

## Pengujian
- Buka `http://127.0.0.1:3000/wave`.
- Respons yang benar berupa JSON dengan `hs`, `ts`, `time`, dan `series`.
- Jika muncul HTTP 502, periksa isi `backend.env`, akses internet server, channel ID, dan Read API Key.
- Setelah mengubah file backend/frontend, restart backend dan lakukan hard refresh browser (Ctrl+Shift+R).

## Catatan interpretasi
Grafik menampilkan estimasi Hs dari feed angin ThingSpeak terbaru (maksimum 100 entri), bukan pengukuran langsung sensor tinggi gelombang. Estimasi mengikuti asumsi dan parameter SMB/CERC yang ada di folder WALHI.
