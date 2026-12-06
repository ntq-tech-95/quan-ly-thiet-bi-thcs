@echo off
chcp 65001 >nul
title EduEquip THCS - Truong THCS Nhon Ninh PH2 (NTQ - TECH)
cd /d "E:\quan-ly-thiet-bi-truong-hoc"

echo ========================================================
echo   EDUEQUIP THCS - TRUONG THCS NHON NINH - PHAN HIEU 2
echo   Tac gia: NTQ - TECH
echo ========================================================
echo Dang khoi dong may chu... Vui long khong tat cua so nay.
echo.

if not exist ".next\standalone\server.js" (
  echo Lan dau chay: dang bien dich ung dung...
  call npm run build
  call node scripts\prepare-standalone.js
)

set PORT=3000
set HOSTNAME=0.0.0.0
set EDUEQUIP_DATA_DIR=E:\quan-ly-thiet-bi-truong-hoc\data

start "" /b cmd /c "timeout /t 2 /nobreak >nul & start msedge --app=http://localhost:3000 2>nul || start http://localhost:3000"
node .next\standalone\server.js
pause
