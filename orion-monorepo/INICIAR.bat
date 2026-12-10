@echo off
setlocal EnableExtensions
title NEXUS - iniciando
cd /d "%~dp0"

echo.
echo   ==============================================
echo                  N E X U S
echo   ==============================================
echo.

rem ---- 1. Node --------------------------------------------------------
where node >nul 2>nul
if errorlevel 1 (
  echo [x] Node.js nao encontrado. Instale o Node 20+ em https://nodejs.org e rode de novo.
  goto :fim_erro
)

rem ---- 2. .env (so verifica, nunca cria nem altera) -------------------
if not exist "apps\api\.env" (
  echo [!] apps\api\.env nao existe. Copie apps\api\.env.example para apps\api\.env e preencha as chaves.
  goto :fim_erro
)

rem ---- 3. Docker ------------------------------------------------------
where docker >nul 2>nul
if errorlevel 1 (
  echo [x] Docker nao encontrado. Instale o Docker Desktop e rode de novo.
  goto :fim_erro
)
docker info >nul 2>nul
if not errorlevel 1 goto :docker_ok
echo [..] Abrindo o Docker Desktop...
if exist "%ProgramFiles%\Docker\Docker\Docker Desktop.exe" start "" "%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
set /a tentativas=0
:espera_docker
timeout /t 3 /nobreak >nul
docker info >nul 2>nul
if not errorlevel 1 goto :docker_ok
set /a tentativas+=1
if %tentativas% GEQ 40 goto :docker_falhou
goto :espera_docker
:docker_falhou
echo [x] O Docker nao respondeu em 2 minutos. Abra o Docker Desktop e rode de novo.
goto :fim_erro
:docker_ok
echo [ok] Docker rodando

echo [..] Subindo Postgres e Redis...
docker compose up -d
if errorlevel 1 (
  echo [x] Falha no docker compose.
  goto :fim_erro
)

rem ---- 4. Dependencias ------------------------------------------------
if not exist "node_modules" (
  echo [..] Instalando dependencias - so na primeira vez, pode demorar...
  call npm install
  if errorlevel 1 goto :fim_erro
)

rem ---- 5. Banco -------------------------------------------------------
echo [..] Preparando o banco...
pushd apps\api
set /a tentativas=0
:espera_pg
call npx prisma db push --skip-generate >nul 2>nul
if not errorlevel 1 goto :pg_ok
set /a tentativas+=1
if %tentativas% GEQ 10 (
  popd
  echo [x] Nao consegui aplicar o schema. Rode "npx prisma db push" em apps\api para ver o erro.
  goto :fim_erro
)
timeout /t 3 /nobreak >nul
goto :espera_pg
:pg_ok
call npx prisma generate >nul 2>nul
popd
echo [ok] Banco pronto

rem ---- 6. API e Web ---------------------------------------------------
echo [..] Abrindo API e Web em janelas proprias...
start "NEXUS API" /min cmd /k "cd /d "%~dp0apps\api" && npm run dev"
start "NEXUS Web" /min cmd /k "cd /d "%~dp0apps\web" && npm run dev"

rem ---- 7. Espera o web e abre ----------------------------------------
set /a tentativas=0
:espera_web
timeout /t 2 /nobreak >nul
powershell -NoProfile -Command "try { (Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://localhost:5173) | Out-Null; exit 0 } catch { exit 1 }"
if not errorlevel 1 goto :web_ok
set /a tentativas+=1
if %tentativas% GEQ 45 goto :web_ok
goto :espera_web
:web_ok

set "IP="
for /f "usebackq delims=" %%i in (`powershell -NoProfile -Command "(Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.PrefixOrigin -ne 'WellKnown' } | Select-Object -First 1).IPAddress"`) do set "IP=%%i"

start "" http://localhost:5173/m/quest

echo.
echo   ----------------------------------------------
echo    NEXUS no ar
echo    Neste PC:   http://localhost:5173
if defined IP echo    No celular: http://%IP%:5173   (mesma rede Wi-Fi)
echo.
echo    Para encerrar: feche as janelas "NEXUS API" e "NEXUS Web".
echo    O banco continua no Docker (docker compose down para parar).
echo   ----------------------------------------------
echo.
pause
exit /b 0

:fim_erro
echo.
pause
exit /b 1
