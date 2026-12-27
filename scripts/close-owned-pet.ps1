param(
    [Parameter(Mandatory=$true)][ValidateRange(1,2147483647)][int]$PetId,
    [Parameter(Mandatory=$true)][ValidateRange(1,2147483647)][int]$HostId,
    [Parameter(Mandatory=$true)][ValidateRange(1,65535)][int]$Port,
    [Parameter(Mandatory=$true)][ValidateRange(100,10000)][int]$TimeoutMs,
    [Parameter(Mandatory=$true)][string]$ElectronPath,
    [Parameter(Mandatory=$true)][string]$EntryPath
)
$ErrorActionPreference = 'Stop'
$proc = $null
$code = 5
try {
    try { $proc = Get-Process -Id $PetId -ErrorAction Stop }
    catch { if ($_.CategoryInfo.Category -eq 'ObjectNotFound') { $code = 0 } else { throw } }
    if ($proc) {
        [void]$proc.Handle
        $start = $proc.StartTime
        $pattern = '\A(?:"' + [regex]::Escape($ElectronPath) + '"|' + [regex]::Escape($ElectronPath) + ')\s+(?:"' + [regex]::Escape($EntryPath) + '"|' + [regex]::Escape($EntryPath) + ')(?=\s|$)'
        $valid = { param($w) $w -and $w.ProcessId -eq $PetId -and $w.ParentProcessId -eq $HostId -and [string]::Equals($w.ExecutablePath, $ElectronPath, [StringComparison]::OrdinalIgnoreCase) -and $w.CommandLine -and [regex]::IsMatch($w.CommandLine, $pattern, [Text.RegularExpressions.RegexOptions]::IgnoreCase) -and [math]::Abs(([datetime]$w.CreationDate).Ticks - $start.Ticks) -lt 10 }
        $cim = Get-CimInstance Win32_Process -Filter "ProcessId = $PetId"
        $parent = Get-Process -Id $HostId -ErrorAction SilentlyContinue
        if ($PetId -eq $HostId -or !( & $valid $cim ) -or ![string]::Equals($proc.Path, $ElectronPath, [StringComparison]::OrdinalIgnoreCase) -or !$parent) { $code = 3 }
        else {
            try { $parentStart = $parent.StartTime } finally { $parent.Dispose() }
            $listeners = @(Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort $Port -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.OwningProcess -eq $PetId })
            $cim = Get-CimInstance Win32_Process -Filter "ProcessId = $PetId"
            $hostNow = Get-Process -Id $HostId -ErrorAction SilentlyContinue
            $hostSame = $false
            if ($hostNow) { try { $hostSame = $hostNow.StartTime -eq $parentStart } finally { $hostNow.Dispose() } }
            if ($parentStart -ge $start -or !$listeners.Count -or !( & $valid $cim ) -or !$hostSame) { $code = 3 }
            elseif ($proc.HasExited) { $code = 0 }
            elseif (!$proc.CloseMainWindow()) { $code = 4 }
            elseif (!$proc.WaitForExit($TimeoutMs)) { $code = 4 }
            else { $code = 0 }
        }
    }
} catch { $code = 5 }
finally { if ($proc) { $proc.Dispose() } }
exit $code
