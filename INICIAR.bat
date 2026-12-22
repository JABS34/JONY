@echo off
title JONY
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo No se encontro Node.js. Instalalo desde https://nodejs.org ^(version LTS^) y vuelve a abrir este archivo.
  pause
  exit /b 1
)
if not exist node_modules (
  echo Instalando dependencias, solo la primera vez...
  call npm install --omit=dev
  if errorlevel 1 (
    echo Fallo la instalacion. Revisa tu conexion a internet.
    pause
    exit /b 1
  )
)
if not exist .env (
  if exist .env.example (
    copy .env.example .env >nul
    echo Se creo el archivo .env. Para activar la IA, abrelo con el Bloc de notas y pega tu clave de Anthropic.
  )
)
rem El puerto se puede cambiar en el archivo .env (PORT=3100).
if "%PORT%"=="" if exist .env for /f "tokens=2 delims== " %%p in ('findstr /b /i "PORT=" .env') do set PORT=%%p
if "%PORT%"=="" set PORT=3000
start "" cmd /c "timeout /t 2 >nul & start http://localhost:%PORT%"
node backend\server.js
pause
