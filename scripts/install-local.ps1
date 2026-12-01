# Compila Bloom en release (.msi), desinstala la versión anterior e instala la nueva.
# Uso (desde C:\Dev\projects\bloom en PowerShell):
#   .\scripts\install-local.ps1
$ErrorActionPreference = 'Stop'

$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location $repoRoot

Write-Host "==> Compilando Bloom (.msi)..." -ForegroundColor Cyan
bun run tauri build --bundles msi
if ($LASTEXITCODE -ne 0) { throw "Falló bun run tauri build" }

$version = (Get-Content (Join-Path $repoRoot "package.json") -Raw | ConvertFrom-Json).version
$msi = Join-Path $repoRoot "src-tauri\target\release\bundle\msi\bloom_${version}_x64_en-US.msi"
if (-not (Test-Path $msi)) { throw "No se encontró el instalador en $msi" }

Write-Host "==> Cerrando Bloom actual..." -ForegroundColor Cyan
Stop-Process -Name bloom -Force -ErrorAction SilentlyContinue
Start-Sleep -Milliseconds 600

$uninstallKeys = @(
    "HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*",
    "HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*",
    "HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\*"
)
$old = Get-ItemProperty $uninstallKeys -ErrorAction SilentlyContinue | Where-Object { $_.DisplayName -eq "bloom" }
foreach ($item in $old) {
    $code = $item.PSChildName
    if ($code -match '^\{.*\}$') {
        Write-Host "==> Desinstalando versión anterior ($code)..." -ForegroundColor Cyan
        $u = Start-Process msiexec.exe -ArgumentList "/x $code /qn /norestart" -Verb RunAs -Wait -PassThru
        if ($u.ExitCode -notin 0, 1605, 3010) { throw "La desinstalación falló con código $($u.ExitCode)" }
    }
}

Write-Host "==> Instalando nueva versión..." -ForegroundColor Cyan
$p = Start-Process msiexec.exe -ArgumentList "/i `"$msi`" /qn /norestart" -Verb RunAs -Wait -PassThru
if ($p.ExitCode -notin 0, 3010) { throw "msiexec falló con código $($p.ExitCode)" }

Copy-Item $msi "$env:USERPROFILE\Downloads\bloom_${version}_custom_x64.msi" -Force
# A través de Explorer, para que no herede permisos de administrador.
Start-Process explorer.exe "`"$env:ProgramFiles\bloom\bloom.exe`""
Write-Host "==> Listo! Bloom está abierto." -ForegroundColor Green
