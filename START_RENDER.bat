@echo off
setlocal EnableExtensions EnableDelayedExpansion
chcp 65001 >nul 2>&1
title Motion Maker Studio - GPU Interactive Installer ^& Renderer

cd /d "%~dp0"

REM --- Aktifkan ANSI Escape Code di Windows CMD ---
for /f %%a in ('echo prompt $E^| cmd') do set "ESC=%%a"
set "C_VIOLET=%ESC%[38;2;167;139;250m"
set "C_CYAN=%ESC%[38;2;56;189;248m"
set "C_GREEN=%ESC%[38;2;52;211;153m"
set "C_AMBER=%ESC%[38;2;251;191;36m"
set "C_RED=%ESC%[38;2;251;113;133m"
set "C_MUTED=%ESC%[38;2;161;161;170m"
set "C_BOLD=%ESC%[1m"
set "C_RESET=%ESC%[0m"

cls
echo.
echo %C_VIOLET%%C_BOLD%  ========================================================================%C_RESET%
echo %C_CYAN%%C_BOLD%    MOTION MAKER STUDIO  ^|  GPU AUTO-INSTALL ^& INTERACTIVE RENDER CLI%C_RESET%
echo %C_VIOLET%%C_BOLD%  ========================================================================%C_RESET%
echo %C_MUTED%    Workspace : %CD%%C_RESET%
echo.

REM --- [1/3] Cek Prasyarat Sistem ---
echo %C_VIOLET%  [1/3]%C_RESET% %C_BOLD%Memeriksa Node.js, FFmpeg, dan GPU...%C_RESET%

where node >nul 2>&1
if errorlevel 1 (
    echo %C_RED%  [ERROR] Node.js tidak ditemukan di PATH!%C_RESET%
    echo          Silakan install Node.js 22+ dari https://nodejs.org/
    echo.
    pause
    exit /b 1
)

where npm >nul 2>&1
if errorlevel 1 (
    echo %C_RED%  [ERROR] npm tidak ditemukan di PATH!%C_RESET%
    echo.
    pause
    exit /b 1
)

for /f "delims=" %%v in ('node -v') do set "NODE_VER=%%v"
echo %C_GREEN%    ✔%C_RESET% Node.js     : %C_CYAN%!NODE_VER!%C_RESET%

where ffmpeg >nul 2>&1
if errorlevel 1 (
    echo %C_AMBER%    ▲%C_RESET% FFmpeg      : %C_AMBER%Tidak ditemukan di PATH (opsional: winget install Gyan.FFmpeg)%C_RESET%
) else (
    echo %C_GREEN%    ✔%C_RESET% FFmpeg      : %C_GREEN%Tersedia di PATH%C_RESET%
)

where nvidia-smi >nul 2>&1
if not errorlevel 1 (
    for /f "delims=" %%g in ('nvidia-smi --query-gpu=name --format=csv,noheader 2^>nul') do (
        echo %C_GREEN%    ✔%C_RESET% GPU NVIDIA  : %C_GREEN%%%g%C_RESET%
    )
)

echo.

REM --- [2/3] Install Dependencies ---
echo %C_VIOLET%  [2/3]%C_RESET% %C_BOLD%Menginstall semua dependencies (npm install)...%C_RESET%
echo %C_MUTED%  [████████░░░░░░░░░░░░░░░░░░░░░░░░] Menyiapkan paket Node.js ^& Remotion...%C_RESET%
echo.

call npm install --no-audit --no-fund
if errorlevel 1 (
    echo.
    echo %C_RED%  [ERROR] npm install gagal! Periksa koneksi internet atau pesan error di atas.%C_RESET%
    echo.
    pause
    exit /b 1
)

echo.
echo %C_GREEN%    ✔%C_RESET% Semua dependency berhasil terinstall!
echo.

REM --- [3/3] Jalankan Interactive GPU Render CLI ---
echo %C_VIOLET%  [3/3]%C_RESET% %C_BOLD%Membuka Interactive Render CLI...%C_RESET%
timeout /t 1 /nobreak >nul

set "MOTION_MAKER_INTERACTIVE=1"
set "MOTION_MAKER_GPU_MODE=gpu-max"
set "MOTION_MAKER_GL=angle"
set "MOTION_MAKER_HW_ACCEL=auto"
set "MOTION_MAKER_ENCODER=auto"
set "MOTION_MAKER_CONCURRENCY=auto"
set "MOTION_MAKER_QUALITY=default"

call npm --silent run render:video
if errorlevel 1 (
    echo.
    echo %C_RED%  ========================================================================%C_RESET%
    echo %C_RED%  [ERROR] Proses render mengalami kegagalan.%C_RESET%
    echo %C_MUTED%          Tips: pastikan driver GPU terbaru terinstall atau coba mode CPU-SAFE.%C_RESET%
    echo %C_RED%  ========================================================================%C_RESET%
    echo.
    pause
    exit /b 1
)

exit /b 0
