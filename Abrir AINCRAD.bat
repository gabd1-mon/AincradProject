@echo off
rem Abre o painel do AINCRAD no navegador (deixe esta janela aberta enquanto usa).
rem Antes de abrir, confere se o PC tem tudo (Node, bibliotecas...); se faltar algo, roda o instalador sozinho.
chcp 65001 >nul
cd /d "%~dp0"
call :caminho
set "PRECISA="
where node >nul 2>nul || set "PRECISA=1"
if not defined PRECISA node -e "process.exit(+process.versions.node.split('.')[0]>=24?0:1)" >nul 2>nul || set "PRECISA=1"
if not exist "node_modules\" set "PRECISA=1"
if not exist ".instalado" set "PRECISA=1"
if defined PRECISA (
  echo Primeira vez neste PC: vou fazer a varredura e instalar o que falta. Pode demorar alguns minutos.
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar.ps1"
  if errorlevel 1 (
    echo.
    echo A instalacao nao terminou. Leia a mensagem acima e clique de novo em "Abrir AINCRAD".
    pause
    exit /b 1
  )
  call :caminho
)
start "" http://localhost:4777
node src\cli.ts plataforma 4777
pause
exit /b

:caminho
rem as ferramentas portateis do AINCRAD e onde o instalador achou cada programa
set "PATH=%~dp0.ferramentas\node;%~dp0.ferramentas\ffmpeg\bin;%~dp0.ferramentas\bin;%USERPROFILE%\.local\bin;%PATH%"
if exist "%~dp0.ferramentas\caminho.txt" for /f "usebackq delims=" %%p in ("%~dp0.ferramentas\caminho.txt") do set "PATH=%%p;%PATH%"
exit /b
