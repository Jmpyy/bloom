param(
    [ValidateSet('claude', 'codex', 'antigravity')][string]$Agent,
    # Antigravity does not name the event in its payload, so its hooks pass it here.
    [string]$HookEvent
)
# Bloom-owned hook. Always advisory: no approval decisions and no agent output.
$ErrorActionPreference = 'Stop'
try {
    # When the agent launched this hook (Unix ms). Lets Bloom drop events that
    # arrive after a newer one, since background hooks can finish out of order.
    $startedAt = $null
    try { $startedAt = [DateTimeOffset]::new((Get-Process -Id $PID).StartTime).ToUnixTimeMilliseconds() } catch {}
    [System.Net.ServicePointManager]::Expect100Continue = $false
    $eventData = [Console]::In.ReadToEnd() | ConvertFrom-Json
    $eventName = if ($HookEvent) { $HookEvent } else { $eventData.hook_event_name }
    if (-not $eventName) { $eventName = $eventData.hookEventName }
    $toolName = [string]$eventData.tool_name
    if (-not $toolName -and $eventData.toolCall) { $toolName = [string]$eventData.toolCall.name }
    $activity = $null
    $kind = switch ($eventName) {
        'Stop' {
            if ($Agent -ne 'antigravity') { 'ready' }
            elseif ($eventData.terminationReason -eq 'error' -or $eventData.error) { 'error' }
            elseif ($eventData.terminationReason -eq 'USER_CANCELED') { 'stopped' }
            # Background commands or tasks are still running.
            elseif ($eventData.fullyIdle -eq $false) { $activity = 'working'; 'working' }
            else { 'ready' }
        }
        'PermissionRequest' {
            # This fires before the approval decision, including automatic review.
            # Keep the label neutral: this hook does not identify who reviews the request
            # or signal when the command starts executing.
            if ($Agent -eq 'codex') { $activity = 'working'; 'working' } else { 'attention' }
        }
        'Notification' {
            if ($eventData.notification_type -in @('permission_prompt', 'elicitation_dialog')) { 'attention' }
        }
        'StopFailure' { 'error' }
        'UserPromptSubmit' { $activity = 'thinking'; 'working' }
        'PreInvocation' { $activity = 'thinking'; 'working' }
        'PreToolUse' {
            $activity = switch -Regex ($toolName) {
                '^(Edit|Write|apply_patch|edit|write)$' { 'editing'; break }
                '^(Read|Glob|Grep|read_file|list_dir|search|read)$' { 'reading'; break }
                '^(Bash|PowerShell|exec_command|run_command|bash)$' { 'running'; break }
                default { 'thinking' }
            }
            'working'
        }
        'PostToolUse' {
            if ($Agent -eq 'antigravity' -and $toolName) {
                $activity = switch -Regex ($toolName) {
                    '^(write_file|edit_file|write_to_file|replace_file_content|multi_replace_file_content)$' { 'editing'; break }
                    '^(read_file|view_file|list_dir|grep_search|find_by_name|search_web|read_url_content)$' { 'reading'; break }
                    '^(run_command)$' { 'running'; break }
                    default { 'thinking' }
                }
            } else {
                $activity = 'thinking'
            }
            'working'
        }
        'PostToolUseFailure' {
            if ($eventData.is_interrupt) { 'stopped' } else { $activity = 'thinking'; 'working' }
        }
        'Interrupt' { 'stopped' }
        'SessionEnd' { 'stopped' }
    }
    if ($kind) {
        $bridge = Get-Content -LiteralPath (Join-Path $PSScriptRoot 'bridge.json') -Raw | ConvertFrom-Json
        $cwd = $eventData.cwd
        if (-not $cwd -and $eventData.workspacePaths -and $eventData.workspacePaths.Count -gt 0) {
            $cwd = $eventData.workspacePaths[0]
        }
        $project = if ($cwd) { Split-Path -Leaf ([string]$cwd -replace '[\\/]+$', '') } else { 'Agent session' }
        $session = $eventData.session_id
        if (-not $session) { $session = $eventData.thread_id }
        if (-not $session) { $session = $eventData.conversationId }
        # Antigravity leaves its tab with the shell's title. Name it, so its tab can
        # be told apart (by the user, and by Bloom when it switches to it).
        if ($Agent -eq 'antigravity') {
            try { [Console]::Title = "Antigravity - $project" } catch {}
        }
        if ($session) {
            $payload = @{ agent = $Agent; session = [string]$session; project = [string]$project; kind = $kind }
            if ($activity) { $payload.activity = $activity }
            if ($startedAt) { $payload.at = $startedAt }
            $body = $payload | ConvertTo-Json -Compress
            $bytes = [Text.Encoding]::UTF8.GetBytes($body)
            $request = [Net.HttpWebRequest]::Create("http://127.0.0.1:$($bridge.port)/agent-alert")
            $request.Proxy = $null
            $request.Method = 'POST'
            $request.ContentType = 'application/json'
            $request.ContentLength = $bytes.Length
            $request.Headers['Authorization'] = "Bearer $($bridge.token)"
            $request.Timeout = 2000
            $request.ReadWriteTimeout = 2000
            $request.KeepAlive = $false
            $stream = $request.GetRequestStream()
            try { $stream.Write($bytes, 0, $bytes.Length) } finally { $stream.Dispose() }
            $response = $request.GetResponse()
            $response.Dispose()
        }
    }
} catch {
    # Bloom closed or unavailable: the agent should continue normally.
}
# Codex & Antigravity hooks require valid JSON on stdout; {} makes no lifecycle decisions.
# Antigravity's Stop expects a decision; anything but "continue" lets the agent stop.
if ($Agent -eq 'antigravity' -and $HookEvent -eq 'Stop') { [Console]::Out.Write('{"decision":""}') }
else { [Console]::Out.Write('{}') }
exit 0
