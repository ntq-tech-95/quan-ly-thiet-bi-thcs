@echo off
chcp 65001 >nul
title EduEquip THCS - Chia se Internet Mien phi (NTQ - TECH)
cd /d "E:\quan-ly-thiet-bi-truong-hoc"

echo ====================================================================
echo   EDUEQUIP THCS - TRUONG THCS NHON NINH - PHAN HIEU 2
echo   Tac gia: NTQ - TECH
echo   CHIA SE PHAN MEM LEN INTERNET (HTTPS MIEN PHI QUA CLOUDFLARE)
echo ====================================================================
echo.
echo Luu y: Hay dam bao ban da mo MO-PHAN-MEM.bat (cong 3000 dang chay)
echo truoc khi chay cong cu chia se nay!
echo.

where cloudflared >nul 2>nul
if %errorlevel%==0 (
  echo Da tim thay cloudflared. Dang tao duong dan HTTPS mien phi...
  cloudflared tunnel --url http://localhost:3000
  pause
  exit /b
)

echo May chua cai cloudflared. Dang chay tam bang npx cloudflared...
echo (Hay copy duong dan https://...trycloudflare.com hien ra ben duoi
echo va dan vao muc Cai dat ^> Chia se Wi-Fi de in ma QR dung toan truong!)
echo.
npx --yes cloudflared tunnel --url http://localhost:3000
pause
