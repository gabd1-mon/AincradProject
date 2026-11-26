@echo off
rem Instala o AINCRAD: faz a varredura do PC e instala tudo o que falta (Node, FFmpeg, yt-dlp, uv, Claude Code...).
rem Clique duas vezes. Pode rodar de novo quando quiser: o que ja esta instalado e pulado.
chcp 65001 >nul
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar.ps1"
if errorlevel 1 (
  echo.
  echo A instalacao nao terminou. Leia a mensagem acima e rode de novo.
) else (
  echo.
  echo Tudo pronto. Agora clique duas vezes em "Abrir AINCRAD".
)
pause
