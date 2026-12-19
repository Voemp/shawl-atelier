@echo off
cd /d "%~dp0"
if not exist node_modules (
  echo Installing dependencies with pnpm...
  call pnpm install
  if errorlevel 1 (
    echo pnpm install failed. Install pnpm 12 and Node.js 22.12 or newer first.
    pause
    exit /b 1
  )
)
call pnpm dev --open
pause
