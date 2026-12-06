@echo off
chcp 65001 >nul
title Day ban cap nhat len GitHub - EduEquip THCS - NTQ TECH
cd /d "E:\quan-ly-thiet-bi-truong-hoc"

echo ====================================================================
echo   NTQ - TECH ^| DAY PHIEN BAN MOI LEN GITHUB DE TU DONG CAP NHAT
echo ====================================================================
echo.

git remote get-url origin >nul 2>nul
if not errorlevel 1 goto HAS_REMOTE

set /p REPO_URL=Nhap link repo GitHub cua ban: 
if "%REPO_URL%"=="" (
  echo Da huy vi chua nhap link GitHub.
  pause
  exit /b 1
)
git remote add origin "%REPO_URL%"

:HAS_REMOTE
for /f "delims=" %%i in ('git remote get-url origin') do set CUR_REMOTE=%%i
echo Kho GitHub hien tai: %CUR_REMOTE%
echo.

set /p COMMIT_MSG=Nhap noi dung ban cap nhat [Enter de dung mac dinh]: 
if "%COMMIT_MSG%"=="" set COMMIT_MSG=Cap nhat EduEquip THCS - NTQ TECH

git add -A
git commit -m "%COMMIT_MSG%"
git branch -M main
echo.
echo Dang day ma nguon len GitHub...
git push -u origin main

if errorlevel 1 (
  echo.
  echo [LOI] Chua day duoc len GitHub!
  echo Hay kiem tra:
  echo   1. Ban da tao kho "quan-ly-thiet-bi-thcs" tren tai khoan ntq-tech-95 chua?
  echo   2. Ban da dang nhap tai khoan GitHub khi cua so dang nhap hien ra chua?
) else (
  echo.
  echo [THANH CONG] Da day ma nguon len GitHub!
  echo Cac may tai truong chi can bam nut "Cap nhat" la tu dong tai ban moi.
)
echo.
pause
