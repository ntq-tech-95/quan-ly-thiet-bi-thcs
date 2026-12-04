@echo off
chcp 65001 >nul
title EduEquip THCS - Quan ly Phong Thiet bi Truong hoc
cd /d "E:\quan-ly-thiet-bi-truong-hoc"

echo ========================================================
echo   EDUEQUIP THCS - PHAN MEM QUAN LY PHONG THIET BI
echo ========================================================
echo Dang khoi dong may chu... Vui long khong tat cua so nay.
echo.

if not exist ".next\BUILD_ID" (
  echo Lan dau chay: dang bien dich ung dung...
  call npm run build
)

start "" /b cmd /c "timeout /t 3 /nobreak >nul & start msedge --app=http://localhost:3000 2>nul || start http://localhost:3000"
call npm run start -- -H 0.0.0.0 -p 3000
pause
