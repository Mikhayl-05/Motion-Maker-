# Panduan Setup & Render GPU Maksimal — Motion Maker

Panduan ini menjelaskan cara menjalankan Motion Maker dan memaksimalkan **GPU** untuk rendering **WebGL/Three.js (Chromium)** sekaligus **hardware video encoding (FFmpeg NVENC / VAAPI / VideoToolbox)**.

> **Penting:** Environment preview cloud/sandbox tanpa GPU fisik otomatis memakai fallback CPU (`swangle` + `libx264`). Untuk kecepatan render GPU penuh, jalankan proyek ini di PC, laptop, atau server Linux/Windows/macOS yang memiliki GPU.

---

## 1. Prasyarat Dasar

- **Node.js 22+** dan **npm**
- **FFmpeg & FFprobe** (versi modern dengan dukungan `h264_nvenc` / `h264_vaapi` / `h264_videotoolbox`)
- **Driver GPU terbaru** sesuai perangkat Anda

Clone & install dependensi proyek:

```bash
git clone <url-repo-anda>
cd Motion-Maker-
npm install
```

Verifikasi FFmpeg & hardware encoder yang tersedia:

```bash
ffmpeg -hide_banner -encoders | grep -E "nvenc|vaapi|videotoolbox|qsv"
```

---

## 2. Setup Berdasarkan Jenis GPU

### A. NVIDIA GPU (Linux / Ubuntu / WSL2) — Paling Kencang

1. **Install driver NVIDIA & Vulkan ICD:**
   ```bash
   sudo apt update
   sudo apt install -y ffmpeg vulkan-tools mesa-vulkan-drivers libnvidia-egl-wayland1 libgl1-mesa-dri
   ```
   Pastikan GPU terbaca:
   ```bash
   nvidia-smi
   vulkaninfo --summary
   ```

2. **Pastikan Chromium dependencies lengkap (untuk headless Linux):**
   ```bash
   sudo apt install -y libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 libxfixes3 libxrandr2 libgbm1 libasound2t64
   ```

3. **Cek dukungan NVENC pada FFmpeg:**
   ```bash
   ffmpeg -hide_banner -encoders | grep h264_nvenc
   ```

4. **Jalankan render GPU maksimal:**
   ```bash
   MOTION_MAKER_GPU_MODE=gpu-max \
   MOTION_MAKER_GL=vulkan \
   MOTION_MAKER_HW_ACCEL=required \
   MOTION_MAKER_ENCODER=nvenc \
   npm run render:video
   ```
   *(Jika `vulkan` bermasalah di container headless, ganti `MOTION_MAKER_GL=angle-egl` atau `egl`.)*

---

### B. NVIDIA GPU (Windows 10/11)

1. Install **NVIDIA Game Ready / Studio Driver** terbaru.
2. Install **FFmpeg** (misal via `winget install Gyan.FFmpeg`).
3. Jalankan website:
   ```powershell
   npm run dev
   ```
4. Buka `http://localhost:3000` → tab **Render** → pilih mode **GPU Max**.
   - Backend otomatis memakai `angle` (Direct3D) + `h264_nvenc`.
5. Atau render langsung lewat PowerShell:
   ```powershell
   $env:MOTION_MAKER_GPU_MODE="gpu-max"
   $env:MOTION_MAKER_GL="angle"
   $env:MOTION_MAKER_HW_ACCEL="required"
   $env:MOTION_MAKER_ENCODER="nvenc"
   npm run render:video
   ```

---

### C. AMD / Intel GPU (Linux — VAAPI + Vulkan)

1. **Install driver Mesa Vulkan & VAAPI:**
   ```bash
   sudo apt update
   sudo apt install -y ffmpeg vainfo vulkan-tools mesa-vulkan-drivers mesa-va-drivers
   ```
2. **Pastikan render node `/dev/dri/renderD128` tersedia & user ada di grup `render`/`video`:**
   ```bash
   ls -la /dev/dri
   sudo usermod -aG video,render $USER
   vainfo
   ```
   *(Logout lalu login ulang agar grup aktif.)*
3. **Jalankan render:**
   ```bash
   MOTION_MAKER_GPU_MODE=gpu-max \
   MOTION_MAKER_GL=vulkan \
   MOTION_MAKER_ENCODER=vaapi \
   npm run render:video
   ```

---

### D. Apple Silicon (macOS M1 / M2 / M3 / M4)

1. Install FFmpeg via Homebrew:
   ```bash
   brew install ffmpeg
   ```
2. Jalankan website:
   ```bash
   npm run dev
   ```
3. Buka `http://localhost:3000` → tab **Render** → pilih **Auto** atau **GPU Max**.
   - WebGL otomatis menggunakan **Metal** via `angle`.
   - Encoding otomatis menggunakan **VideoToolbox (`h264_videotoolbox`)**.

---

### E. Docker / Cloud GPU Server (RunPod, Vast.ai, GCP L4/T4/A100, AWS G5)

Jalankan container dengan `--gpus all`:

```bash
docker run --gpus all -p 3000:3000 \
  -e NVIDIA_VISIBLE_DEVICES=all \
  -e NVIDIA_DRIVER_CAPABILITIES=all \
  <image-anda>
```

> **Catatan penting:** `NVIDIA_DRIVER_CAPABILITIES=all` wajib agar pustaka **graphics (EGL/Vulkan)** dan **video (NVENC)** sama-sama ter-mount ke container (default `compute,utility` tidak cukup untuk WebGL/NVENC).

---

## 3. Menjalankan & Render dari Website

1. Jalankan server:
   ```bash
   npm run dev
   ```
2. Buka **`http://localhost:3000`**.
3. Masuk ke tab **Render** di panel kanan.
4. Periksa kartu **Hardware / GPU** — aplikasi otomatis mendeteksi:
   - Nama GPU, driver, dan VRAM
   - Status **Vulkan**
   - Encoder FFmpeg yang tersedia (`h264_nvenc`, `h264_vaapi`, `h264_videotoolbox`, dll.)
   - Jumlah CPU threads & RAM
5. Pilih preset:
   - **Auto** *(direkomendasikan)*: otomatis memilih backend GPU & encoder terbaik, aman fallback ke CPU.
   - **GPU Max**: memaksa GPU WebGL + hardware encoder + concurrency maksimal.
   - **CPU Safe**: menggunakan software `swangle` + `libx264`.
6. *(Opsional)* Buka **Advanced GPU & Encoder Settings** untuk mengatur:
   - **WebGL Backend**: `vulkan`, `angle-egl`, `egl`, `angle`, `swangle`, `swiftshader`
   - **HW Encoder Mode**: `auto`, `if-possible`, `required`, `disable`
   - **Video Encoder**: `auto`, `nvenc`, `vaapi`, `libx264`
   - **Bitrate / Quality**: Default, Draft (`6M`), High (`16M`), Ultra (`30M`)
   - **Concurrency**: jumlah tab Chromium paralel (1–16; idealnya `4–8` untuk GPU dengan VRAM ≥ 8 GB)
7. Klik **Render MP4**. Pantau progres frame, kecepatan (`fps`), dan backend aktif langsung di panel.
8. Setelah selesai, klik **Preview MP4** atau **Download** (file tersimpan di `out/<nama_file>.mp4`).

---

## 4. Referensi Environment Variables (CLI)

| Variable | Pilihan | Fungsi |
|---|---|---|
| `MOTION_MAKER_GPU_MODE` | `auto`, `gpu-max`, `cpu-safe` | Preset akselerasi utama |
| `MOTION_MAKER_GL` | `auto`, `vulkan`, `angle-egl`, `egl`, `angle`, `swangle`, `swiftshader` | Backend OpenGL/WebGL Chromium |
| `MOTION_MAKER_HW_ACCEL` | `auto`, `if-possible`, `required`, `disable` | Mode hardware encoding Remotion |
| `MOTION_MAKER_ENCODER` | `auto`, `nvenc`, `vaapi`, `libx264` | Pemilihan encoder video |
| `MOTION_MAKER_CONCURRENCY` | `auto`, `1`..`16` | Jumlah worker/tab Chromium paralel |
| `MOTION_MAKER_QUALITY` | `default`, `draft`, `high`, `ultra` | Preset bitrate (`6M` / `16M` / `30M`) & kualitas JPEG |

---

## 5. Troubleshooting Cepat

- **Error `crf option is not supported with hardware acceleration`**: Aplikasi sudah otomatis menggunakan `videoBitrate` (bukan `crf`) saat hardware acceleration aktif. Jika memakai CLI Remotion manual, jangan gabungkan `--crf` dengan `--hardware-acceleration=required`.
- **Vulkan gagal di Linux headless / Docker**: Ubah **WebGL Backend** ke `angle-egl` atau `egl`, dan pastikan `NVIDIA_DRIVER_CAPABILITIES=all`.
- **VRAM habis / Chromium crash saat render**: Turunkan **Concurrency** menjadi `2–4` (setiap tab WebGL Three.js membuka context GPU sendiri).
- **Render lambat / GPU 0%**: Cek tab **Render Output** untuk memastikan log `Render plan:` menampilkan `gl` GPU (`vulkan`/`angle-egl`/`angle`), bukan `swangle`. Pantau beban GPU secara live dengan `nvidia-smi -l 1` (NVIDIA) atau `intel_gpu_top` / `radeontop`.
