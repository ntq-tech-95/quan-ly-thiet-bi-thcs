@echo off
chcp 65001 >nul
title Day ban cap nhat len GitHub - EduEquip THCS (NTQ - TECH)
cd /d "E:\quan-ly-thiet-bi-truong-hoc"

echo ====================================================================
echo   NTQ - TECH | DAY PHIEN BAN MOI LEN GITHUB DE TU DONG CAP NHAT
echo ====================================================================
echo.

git remote get-url origin >nul 2>nul
if errorlevel 1 (
  set /p REPO_URL="Nhap link repo GitHub cua ban (VD: https://github.com/ten/eduequip-thcs.git): "
  if "%REPO_URL%"=="" (
    echo Da huy vi chua nhap link GitHub.
    pause
    exit /b 1
  )
  git remote add origin "%REPO_URL%"
)

set /p COMMIT_MSG="Nhap noi dung ban cap nhat (VD: Cap nhat v1.3.1): "
if "%COMMIT_MSG%"=="" set COMMIT_MSG=Cap nhat EduEquip THCS (NTQ - TECH)

git add -A
git commit -m "%COMMIT_MSG%"
git branch -M main
git push -u origin main

echo.
echo Hoan tat! Cac may tai truong chi can bam nut "Cap nhat" la tu dong tai ban moi.
pause
