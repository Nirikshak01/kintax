param(
    [string]$Version = $env:KINTAX_VERSION,
    [switch]$NoSetup,
    [string]$InstallDir = $env:KINTAX_INSTALL_DIR,
    [switch]$DryRun
)

$ErrorActionPreference = "Stop"

$Repo = "Nirikshak01/kintax"
$BinName = "kintax.exe"

if (-not $NoSetup -and ($env:KINTAX_NO_SETUP -eq "1" -or $env:KINTAX_NO_SETUP -eq "true")) {
    $NoSetup = $true
}
if (-not $DryRun -and ($env:KINTAX_DRY_RUN -eq "1" -or $env:KINTAX_DRY_RUN -eq "true")) {
    $DryRun = $true
}

# Detect Windows architecture
$Arch = "amd64"
$RawArch = $env:PROCESSOR_ARCHITECTURE
if ([Environment]::Is64BitOperatingSystem) {
    try {
        $osArch = [System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture.ToString().ToLowerInvariant()
        if ($osArch -eq "arm64") {
            $Arch = "arm64"
        } elseif ($osArch -eq "x64" -or $osArch -eq "amd64") {
            $Arch = "amd64"
        }
    } catch {
        if ($RawArch -match "ARM64") {
            $Arch = "arm64"
        }
    }
} elseif ($RawArch -match "ARM64") {
    $Arch = "arm64"
}

if ([string]::IsNullOrWhiteSpace($InstallDir)) {
    $LocalApp = $env:LOCALAPPDATA
    if ([string]::IsNullOrWhiteSpace($LocalApp)) {
        $LocalApp = Join-Path $HOME "AppData\Local"
    }
    $InstallDir = Join-Path $LocalApp "kintax\bin"
}

$Archive = "kintax_windows_${Arch}.zip"

if ($DryRun) {
    Write-Host "[dry-run] OS=windows ARCH=$Arch ARCHIVE=$Archive INSTALL_DIR=$InstallDir NO_SETUP=$NoSetup"
    if ($NoSetup) {
        Write-Host "[dry-run] KINTAX_NO_SETUP=1: skipping interactive setup prompts."
    }
    exit 0
}

function Resolve-LatestTag {
    param([string]$Repository)
    try {
        $resp = Invoke-WebRequest -Uri "https://github.com/$Repository/releases/latest" -MaximumRedirection 5 -UseBasicParsing -ErrorAction Stop
        $finalUrl = $resp.BaseResponse.ResponseUri.AbsoluteUri
        if ($finalUrl -match "/releases/tag/(v[^/?]+)") {
            return $Matches[1]
        }
    } catch {
        # Fallback to GitHub REST API
    }
    try {
        $release = Invoke-RestMethod -Uri "https://api.github.com/repos/$Repository/releases/latest" -UseBasicParsing -ErrorAction Stop
        if ($release.tag_name) {
            return [string]$release.tag_name
        }
    } catch {
        return $null
    }
    return $null
}

$Tag = $null
if (-not [string]::IsNullOrWhiteSpace($Version)) {
    if ($Version.StartsWith("v")) {
        $Tag = $Version
    } else {
        $Tag = "v$Version"
    }
} else {
    $Tag = Resolve-LatestTag -Repository $Repo
}

if (-not $Tag) {
    throw "Failed to resolve latest Kintax release tag from GitHub. Pass -Version vX.Y.Z or check network access."
}

New-Item -ItemType Directory -Force -Path $InstallDir | Out-Null

$TmpDir = Join-Path ([System.IO.Path]::GetTempPath()) ("kintax-install-" + [System.Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Force -Path $TmpDir | Out-Null

try {
    $BaseUrl = "https://github.com/$Repo/releases/download/$Tag"
    $ArchiveUrl = "$BaseUrl/$Archive"
    $ChecksumsUrl = "$BaseUrl/checksums.txt"
    $ArchivePath = Join-Path $TmpDir $Archive
    $ChecksumsPath = Join-Path $TmpDir "checksums.txt"

    Write-Host "Installing Kintax (windows/$Arch, $Tag) into $InstallDir..."
    Invoke-WebRequest -Uri $ArchiveUrl -OutFile $ArchivePath -UseBasicParsing

    try {
        Invoke-WebRequest -Uri $ChecksumsUrl -OutFile $ChecksumsPath -UseBasicParsing
        $expectedLine = Get-Content -Path $ChecksumsPath | Where-Object {
            $_ -match ("^\s*([A-Fa-f0-9]{64})\s+\*?(\./)?$([regex]::Escape($Archive))\s*$")
        } | Select-Object -First 1

        if ($expectedLine -and ($expectedLine -match "^\s*([A-Fa-f0-9]{64})\s+")) {
            $expectedHash = $Matches[1].ToLowerInvariant()
            $actualHash = (Get-FileHash -Path $ArchivePath -Algorithm SHA256).Hash.ToLowerInvariant()
            if ($actualHash -ne $expectedHash) {
                throw "SHA256 checksum mismatch for $Archive (expected $expectedHash, got $actualHash)"
            }
        }
    } catch {
        if ($_.Exception.Message -like "SHA256 checksum mismatch*") {
            throw
        }
    }

    Expand-Archive -Path $ArchivePath -DestinationPath $TmpDir -Force
    $ExtractedBin = Join-Path $TmpDir $BinName
    if (-not (Test-Path $ExtractedBin)) {
        throw "Extracted archive did not contain $BinName"
    }
    $TargetBinPath = Join-Path $InstallDir $BinName
    Copy-Item -Path $ExtractedBin -Destination $TargetBinPath -Force

    # Update User PATH cleanly unless custom KINTAX_INSTALL_DIR test override is set
    if ([string]::IsNullOrWhiteSpace($env:KINTAX_INSTALL_DIR)) {
        $userPath = [Environment]::GetEnvironmentVariable("Path", "User")
        $entries = @()
        if ($userPath) {
            $entries = $userPath -split ";" | Where-Object { -not [string]::IsNullOrWhiteSpace($_) }
        }
        $alreadyPresent = $entries | Where-Object { $_.TrimEnd("\") -ieq $InstallDir.TrimEnd("\") }
        if (-not $alreadyPresent) {
            $newPath = if ($entries.Count -gt 0) { ($entries + $InstallDir) -join ";" } else { $InstallDir }
            [Environment]::SetEnvironmentVariable("Path", $newPath, "User")
        }
    }
    if (-not (($env:PATH -split ";") | Where-Object { $_.TrimEnd("\") -ieq $InstallDir.TrimEnd("\") })) {
        $env:PATH = "$InstallDir;$env:PATH"
    }

    Write-Host ""
    Write-Host " _  _____ _   _ _____  _    __  __"
    Write-Host "| |/ /_ _| \ | |_   _|/ \   \ \/ /"
    Write-Host "| ' / | ||  \| | | | / _ \   \  /"
    Write-Host "| . \ | || |\  | | |/ ___ \  /  \"
    Write-Host "|_|\_\___|_| \_| |_/_/   \_\/_/\_\"
    Write-Host ""

    & $TargetBinPath version

    Write-Host ""
    $ffmpegCmd = Get-Command ffmpeg -ErrorAction SilentlyContinue
    if ($ffmpegCmd) {
        Write-Host "  [OK] ffmpeg found: $($ffmpegCmd.Source)"
    } else {
        Write-Host "  [!] ffmpeg missing -> winget install Gyan.FFmpeg"
    }

    $browserFound = $null
    foreach ($candidate in @("chrome", "msedge", "brave")) {
        $cmd = Get-Command $candidate -ErrorAction SilentlyContinue
        if ($cmd) {
            $browserFound = $cmd.Source
            break
        }
    }
    if (-not $browserFound) {
        foreach ($p in @(
            "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
            "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
            "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
            "${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe"
        )) {
            if ($p -and (Test-Path $p)) {
                $browserFound = $p
                break
            }
        }
    }
    if ($browserFound) {
        Write-Host "  [OK] browser found: $browserFound"
    } else {
        Write-Host "  [!] Chrome/Edge missing -> winget install Google.Chrome"
    }

    $isInteractive = (-not $NoSetup) -and (-not $env:CI) -and [Environment]::UserInteractive -and (-not [Console]::IsInputRedirected)
    if ($isInteractive) {
        try {
            & $TargetBinPath setup
        } catch {
            # Non-fatal MCP setup error
        }

        Write-Host ""
        Write-Host "=== Monid Setup (Optional - Free `$1 Credit) ==="
        Write-Host "Monid powers live logos, stock images, icons, audio, and brand scraping for Kintax (asset://)."
        Write-Host "  1. Sign up for `$1 free credit: https://app.monid.ai/?aid=RJPNVMUC"
        Write-Host "  2. Fallback promo code (if already signed up): MONID-SIGNUP"
        Write-Host "  3. Create an API key at: https://app.monid.ai/access/api-keys"
        Write-Host ""

        $secureKey = Read-Host "Paste your Monid API key (or press Enter to skip for now)" -AsSecureString
        $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureKey)
        try {
            $monidKey = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
        } finally {
            [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
        }
        if ($null -ne $monidKey) {
            $monidKey = $monidKey.Trim()
        }

        if (-not [string]::IsNullOrWhiteSpace($monidKey)) {
            try {
                & $TargetBinPath setup monid --key $monidKey | Out-Null
                Write-Host "Monid connected!"
            } catch {
                $appDataDir = if ($env:APPDATA) { $env:APPDATA } else { Join-Path $HOME "AppData\Roaming" }
                $cfgDir = Join-Path $appDataDir "kintax"
                New-Item -ItemType Directory -Force -Path $cfgDir | Out-Null
                $cfgPath = Join-Path $cfgDir "config.json"
                @{ monid_api_key = $monidKey } | ConvertTo-Json | Set-Content -Path $cfgPath -Encoding UTF8
                Write-Host "Monid connected!"
            }
        } else {
            Write-Host "Skipped Monid setup. You can connect later anytime with: kintax setup monid"
        }
    } else {
        Write-Host ""
        Write-Host "Run 'kintax setup' to auto-register MCP with your AI agents, and 'kintax setup monid' to connect Monid."
        Write-Host '  { "mcpServers": { "kintax": { "command": "kintax", "args": ["mcp"] } } }'
    }
} finally {
    if (Test-Path $TmpDir) {
        Remove-Item -Path $TmpDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}
