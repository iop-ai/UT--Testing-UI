# Backup script for UT-5000 Pro project
# Creates timestamped backup in Revisions folder

$timestamp = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$revisionsDir = Join-Path $projectRoot "Revisions"
$backupName = "backup_$timestamp"
$backupPath = Join-Path $revisionsDir $backupName

# Create Revisions directory if it doesn't exist
if (-not (Test-Path $revisionsDir)) {
    New-Item -ItemType Directory -Path $revisionsDir | Out-Null
    Write-Host "Created Revisions directory" -ForegroundColor Green
}

# Get current git commit info
$gitBranch = git rev-parse --abbrev-ref HEAD 2>$null
$gitCommit = git rev-parse --short HEAD 2>$null

# Create backup directory
Write-Host "Creating backup: $backupName" -ForegroundColor Cyan
New-Item -ItemType Directory -Path $backupPath | Out-Null

# Copy all files except git, node_modules, and previous Revisions
Write-Host "Copying files..." -ForegroundColor Yellow
$excludeDirs = @('.git', 'node_modules', '.next', 'Revisions', 'out')
Get-ChildItem -Path $projectRoot -Exclude $excludeDirs | ForEach-Object {
    Copy-Item -Path $_.FullName -Destination $backupPath -Recurse -Force
}

# Create backup info file
$infoContent = @"
Backup created: $timestamp
Git branch: $gitBranch
Git commit: $gitCommit
"@

$infoContent | Out-File -FilePath (Join-Path $backupPath "BACKUP_INFO.txt") -Encoding UTF8

Write-Host "`nBackup completed successfully!" -ForegroundColor Green
Write-Host "Location: $backupPath" -ForegroundColor Cyan

# Optional: Create a ZIP archive
$createZip = Read-Host "`nCreate ZIP archive? (y/N)"
if ($createZip -eq 'y' -or $createZip -eq 'Y') {
    $zipPath = "$backupPath.zip"
    Write-Host "Creating ZIP archive..." -ForegroundColor Yellow
    Compress-Archive -Path $backupPath -DestinationPath $zipPath -Force
    Write-Host "ZIP created: $zipPath" -ForegroundColor Green
}
