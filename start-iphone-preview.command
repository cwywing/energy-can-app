#!/bin/bash
cd "$(dirname "$0")"
PORT=8787
IP=$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || echo "localhost")

echo "=================================================="
echo "  🥫 能量罐头 (Energy Can) iOS 局域网预览已启动"
echo "=================================================="
echo ""
echo "  📱 iPhone (同一 Wi-Fi 下用 Safari 打开):"
echo "     http://${IP}:${PORT}"
echo ""
echo "  💻 本机 Mac 浏览器打开:"
echo "     http://localhost:${PORT}"
echo ""
echo "  💡 在 iPhone Safari 打开后，点击底部「分享」→「添加到主屏幕」"
echo "     即可像原生 App 一样全屏点击即开！"
echo ""
echo "  按 Ctrl + C 可停止服务"
echo "=================================================="

python3 -m http.server ${PORT} --bind 0.0.0.0
