$ErrorActionPreference = 'Stop'

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$rootDir = Split-Path -Parent $scriptDir
$tauriConfigPath = Join-Path $rootDir 'src-tauri\tauri.conf.json'

if (-not (Test-Path -LiteralPath $tauriConfigPath)) {
  throw "tauri.conf.json introuvable: $tauriConfigPath"
}

$tauriConfig = Get-Content -LiteralPath $tauriConfigPath -Raw | ConvertFrom-Json
$version = $tauriConfig.version
$bundleDir = Join-Path $rootDir 'src-tauri\target\release\bundle'
$outputDir = Join-Path $rootDir ("release\windows\v{0}" -f $version)

Set-Location -LiteralPath $rootDir

# This script expects `tauri build` to have already generated
# `src-tauri/target/release/bundle/*`.
if (-not (Test-Path -LiteralPath $bundleDir)) {
  throw "Dossier bundle introuvable: $bundleDir"
}

$artifacts = Get-ChildItem -LiteralPath $bundleDir -Recurse -File |
  Where-Object { $_.Extension -match '^\.(exe|msi|sig)$' }

if ($artifacts.Count -eq 0) {
  throw "Aucun artefact installable (.exe/.msi/.sig) trouve dans $bundleDir"
}

if (Test-Path -LiteralPath $outputDir) {
  Remove-Item -LiteralPath $outputDir -Recurse -Force
}
New-Item -ItemType Directory -Path $outputDir -Force | Out-Null

$checksums = @()
function Get-Sha256Hex([string]$path) {
  $sha256 = [System.Security.Cryptography.SHA256]::Create()
  try {
    $stream = [System.IO.File]::OpenRead($path)
    try {
      $hashBytes = $sha256.ComputeHash($stream)
      return ([System.BitConverter]::ToString($hashBytes)).Replace('-', '').ToLowerInvariant()
    } finally {
      $stream.Dispose()
    }
  } finally {
    $sha256.Dispose()
  }
}

foreach ($artifact in $artifacts) {
  $relativePath = $artifact.FullName.Substring($bundleDir.Length).TrimStart('\')
  $destinationPath = Join-Path $outputDir $relativePath
  $destinationFolder = Split-Path -Parent $destinationPath

  if (-not (Test-Path -LiteralPath $destinationFolder)) {
    New-Item -ItemType Directory -Path $destinationFolder -Force | Out-Null
  }

  Copy-Item -LiteralPath $artifact.FullName -Destination $destinationPath -Force
  $hash = Get-Sha256Hex $destinationPath
  $checksums += "$hash *$relativePath"
}

$buildInfo = @(
  "productName=$($tauriConfig.productName)"
  "version=$version"
  "builtAt=$([DateTime]::UtcNow.ToString('o'))"
  "sourceBundleDir=$bundleDir"
)

Set-Content -LiteralPath (Join-Path $outputDir 'BUILD_INFO.txt') -Value ($buildInfo -join [Environment]::NewLine)
Set-Content -LiteralPath (Join-Path $outputDir 'SHA256SUMS.txt') -Value ($checksums -join [Environment]::NewLine)

Write-Host '[release] Windows release prete:'
Write-Host "[release] $outputDir"
