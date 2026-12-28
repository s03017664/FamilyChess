@echo off
chcp 65001 >nul
echo =================================================
echo   親子棋館 v3.3.0 — 一鍵上載 GitHub 打包腳本
echo =================================================
set /p REPO_NAME=請輸入 GitHub Repository 名稱 (直接按 Enter 預設為 FamilyChess): 
if "%REPO_NAME%"=="" set REPO_NAME=FamilyChess
set /p GH_USER=請輸入 GitHub 用戶名 (直接按 Enter 預設為 s03017664): 
if "%GH_USER%"=="" set GH_USER=s03017664

git init
git branch -M main
git add .
git commit -m "feat: release Family Chess Suite v3.3.0 (22-in-1 universal QR multi-device P2P, UNO, Quick Draw 125+ HK words, Minesweeper, Emojis & Share Card)"
git remote remove origin 2>nul
git remote add origin https://github.com/%GH_USER%/%REPO_NAME%.git
git push -u origin main --force

echo.
echo [完成] 已更新上載到 https://github.com/%GH_USER%/%REPO_NAME%
echo 網頁版：https://%GH_USER%.github.io/%REPO_NAME%/
echo APK 與單檔 HTML：請到 Releases／Actions 頁面下載 FamilyChess-v3.3.0.apk 及 FamilyChess-Portable-v3.3.0.html！
pause
