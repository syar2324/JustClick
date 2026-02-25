param([int]$Port = 3001)
$connections = Get-NetTCPConnection -LocalPort $Port -ErrorAction SilentlyContinue
$ownerPids = $connections | Select-Object -ExpandProperty OwningProcess | Sort-Object -Unique
foreach ($ownerPid in $ownerPids) {
    if ($ownerPid -gt 0) {
        Stop-Process -Id $ownerPid -Force -ErrorAction SilentlyContinue
        Write-Host "Killed PID $ownerPid on port $Port"
    }
}
Write-Host "Port $Port is now free."
