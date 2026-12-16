#!/bin/zsh -l
# Собирает игру и открывает её в браузере. Закрой это окно, чтобы остановить.
cd "$(dirname "$0")"
command -v node >/dev/null || { echo "Сначала установи Node.js: https://nodejs.org"; read -k1; exit 1; }
node tools/dev.mjs --open
