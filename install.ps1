$ErrorActionPreference = "Stop"

$Repo = "Nirikshak01/kintax"
$InstallDir = if ($env:KINTAX_INSTALL_DIR) { $env:KINTAX_INSTALL_DIR } else { Join-Path $env:LOCALAPPDATA "kintax\bin" }
New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null

$Arch = if ([System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture -eq [System.Runtime.InteropServices.Architecture]::Arm64) { "arm64" } else { "amd64" }
$Archive = "kintax_windows_${Arch}.zip"

# Resolve latest tag via redirect
$LatestUri = "https://github.com/$Repo/releases/latest"
$Req = [System.Net.HttpWebRequest]::Create($LatestUri)
$Req.AllowAutoRedirect = $true
$Resp = $Req.GetResponse()
$FinalUrl = $Resp.ResponseUri.AbsoluteUri
$Resp.Close()

if ($FinalUrl -match "/releases/tag/(v[^/?]+)") {
  $Tag = $Matches[1]
} else {
  $Rel = Invoke-RestMethod -Uri "https://api.github.com/repos/$Repo/releases/latest"
  $Tag = $Rel.tag_name
}

$BaseUrl = "https://github.com/$Repo/releases/download/$Tag"
$TmpDir = Join-Path ([System.IO.Path]::GetTempPath()) ("kintax-install-" + [System.Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Force -Path $TmpDir | Out-Null

try {
  $ZipPath = Join-Path $TmpDir $Archive
  $ChecksumsPath = Join-Path $TmpDir "checksums.txt"

  Write-Host "Installing Kintax (windows/$Arch, $Tag) into $InstallDir..."
  Invoke-WebRequest -Uri "$BaseUrl/$Archive" -OutFile $ZipPath -UseBasicParsing
  Invoke-WebRequest -Uri "$BaseUrl/checksums.txt" -OutFile $ChecksumsPath -UseBasicParsing

  $ExpectedLine = Get-Content $ChecksumsPath | Where-Object { $_ -match "\s$([regex]::Escape($Archive))$" } | Select-Object -First 1
  if ($ExpectedLine) {
    $ExpectedHash = ($ExpectedLine -split "\s+")[0].ToUpper()
    $ActualHash = (Get-FileHash -Path $ZipPath -Algorithm SHA256).Hash.ToUpper()
    if ($ActualHash -ne $ExpectedHash) {
      throw "SHA256 checksum mismatch for $Archive (expected $ExpectedHash, got $ActualHash)"
    }
  }

  Expand-Archive -Path $ZipPath -DestinationPath $TmpDir -Force
  Copy-Item -Path (Join-Path $TmpDir "kintax.exe") -Destination (Join-Path $InstallDir "kintax.exe") -Force
} finally {
  Remove-Item -Recurse -Force $TmpDir -ErrorAction SilentlyContinue
}

# Add InstallDir to User PATH idempotently
if (-not $env:KINTAX_INSTALL_DIR) {
  $UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
  $Parts = if ($UserPath) { $UserPath -split ";" } else { @() }
  if ($Parts -notcontains $InstallDir) {
    $NewPath = if ($UserPath) { "$UserPath;$InstallDir" } else { $InstallDir }
    [Environment]::SetEnvironmentVariable("Path", $NewPath, "User")
    $env:Path = "$env:Path;$InstallDir"
  }
}

Write-Host ""
Write-Host " _  _____ _   _ _____  _    __  __"
Write-Host "| |/ /_ _| \ | |_   _|/ \   \ \/ /"
Write-Host "| ' / | ||  \| | | | / _ \   \  /"
Write-Host "| . \ | || |\  | | |/ ___ \  /  \"
Write-Host "|_|\_\___|_| \_| |_/_/   \_\/_/\_\"
Write-Host ""

$Exe = Join-Path $InstallDir "kintax.exe"
& $Exe version

if (-not $env:KINTAX_NO_SETUP -and [Environment]::UserInteractive) {
  & $Exe setup
}
