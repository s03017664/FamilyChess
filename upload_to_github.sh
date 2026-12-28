#!/usr/bin/env bash
set -e
read -p "GitHub 用戶名 (預設 s03017664): " GH_USER
GH_USER=${GH_USER:-s03017664}
read -p "GitHub Repository 名稱 (預設 FamilyChess): " REPO_NAME
REPO_NAME=${REPO_NAME:-FamilyChess}

git init
git branch -M main
git add .
git commit -m "feat: release Family Chess Suite v3.3.0 (22-in-1 universal QR multi-device P2P, UNO, Quick Draw 125+ HK words, Minesweeper, Emojis & Share Card)"
git remote remove origin 2>/dev/null || true
git remote add origin "https://github.com/${GH_USER}/${REPO_NAME}.git"
git push -u origin main --force

echo "完成！網頁版：https://${GH_USER}.github.io/${REPO_NAME}/"
echo "APK 與單檔 HTML：請到 Releases／Actions 頁面下載 FamilyChess-v3.3.0.apk 及 FamilyChess-Portable-v3.3.0.html！"
