function Assert-UnityClosed([string]$project) {
    # Process listings inside a sandbox may omit the user's Editor process.
    # Unity's exclusive project lock is visible in the shared workspace.
    $lockPath = Join-Path $project 'Temp/UnityLockfile'
    if (Test-Path -LiteralPath $lockPath) {
        $lockHandle = $null
        try {
            $lockHandle = [IO.File]::Open($lockPath,[IO.FileMode]::Open,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None)
        } catch {
            throw 'Close this project in Unity before changing resources. UnityLockfile is in use.'
        } finally {
            if ($null -ne $lockHandle) { $lockHandle.Dispose() }
        }
    }
}
