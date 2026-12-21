# Foreground the existing main window of WeChat, Feishu or DingTalk, or report a safe hand-off state.
# NEVER launches an executable and NEVER simulates clicks or keystrokes. Read-only process/window enumeration.
# SAFETY (0.1.3): for WeChat and Feishu this helper NEVER calls ShowWindow on a tray-hidden or minimized window.
# Their raw Win32 show bypasses app-level state and produces a borderless, unresponsive ghost window. Such windows
# return activation_failed (window_hidden / window_minimized); the Node host then asks the app to reveal itself.
# DingTalk's previously working raw-restore behavior is intentionally kept unchanged (allowRawShow = dingtalk only).
# An already visible, non-minimized window is only brought to foreground (SetForegroundWindow / SwitchToThisWindow).
# Inputs (environment): DSH_SHARE_TARGET=wechat|feishu|dingtalk, DSH_SHARE_WAIT_MS=0..30000, DSH_SHARE_DRY_RUN=1|0.
# Output: one compact JSON object on stdout. No window titles or chat contents are emitted.
$ErrorActionPreference = 'Stop'

$target = $env:DSH_SHARE_TARGET
$waitMs = 0
[void][int]::TryParse($env:DSH_SHARE_WAIT_MS, [ref]$waitMs)
if ($waitMs -lt 0) { $waitMs = 0 }
if ($waitMs -gt 30000) { $waitMs = 30000 }
$dryRun = ($env:DSH_SHARE_DRY_RUN -eq '1')
# Only DingTalk keeps the old working raw-show path. Never enable this for WeChat or Feishu.
$allowRawShow = ([string]$target -eq 'dingtalk')

$profiles = @{
    'wechat' = @{
        Names = @('Weixin', 'WeChat')
        # Weixin 4.x main window is the largest Qt QWindowIcon; the small "Weixin"/multi-open helper window is < 600px wide.
        # Legacy WeChat 3.x uses WeChatMainWndForPC.
        Classes = @('^Qt5\d+QWindowIcon$', '^WeChatMainWndForPC$')
        MinW = 600; MinH = 400
    }
    'feishu' = @{
        Names = @('Feishu', 'Lark')
        Classes = @('^Chrome_WidgetWin_1$')
        MinW = 600; MinH = 400
    }
    'dingtalk' = @{
        Names = @('DingTalk')
        Classes = @('^Qt5\d+QWindowIcon$')
        MinW = 600; MinH = 400
    }
}
if (-not $profiles.ContainsKey([string]$target)) {
    [Console]::Error.WriteLine('UNKNOWN_TARGET')
    exit 2
}
$profile = $profiles[[string]$target]

Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

public sealed class DshWindowInfo
{
    public long Hwnd;
    public uint Pid;
    public string ClassName;
    public string Title;
    public bool Visible;
    public bool Iconic;
    public bool Zoomed;
    public bool Enabled;
    public bool Cloaked;
    public bool Foreground;
    public int Width;
    public int Height;
    public long Owner;
    public long ExStyle;
}

public sealed class DshActivateResult
{
    public bool Ok;
    public bool Foreground;
    public bool WasVisible;
    public bool WasMinimized;
    public bool WasMaximized;
    public string Error;
}

public static class DshWindowAgent
{
    private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
    [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindowsProc cb, IntPtr lParam);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetClassName(IntPtr hWnd, StringBuilder sb, int max);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowTextLength(IntPtr hWnd);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowText(IntPtr hWnd, StringBuilder sb, int max);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern bool IsZoomed(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern bool IsWindowEnabled(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern bool IsWindow(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] private static extern IntPtr GetWindowLongPtr(IntPtr hWnd, int index);
    [DllImport("user32.dll")] private static extern IntPtr GetWindow(IntPtr hWnd, uint cmd);
    [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr hWnd, out RECT rect);
    [DllImport("user32.dll")] private static extern bool GetWindowPlacement(IntPtr hWnd, ref WINDOWPLACEMENT placement);
    [DllImport("dwmapi.dll")] private static extern int DwmGetWindowAttribute(IntPtr hWnd, int attr, out int value, int size);
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr hWnd, int cmd);
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern bool BringWindowToTop(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool fAttach);
    [DllImport("kernel32.dll")] private static extern uint GetCurrentThreadId();
    [DllImport("user32.dll")] private static extern void SwitchToThisWindow(IntPtr hWnd, bool fAltTab);

    [StructLayout(LayoutKind.Sequential)]
    private struct RECT { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)]
    private struct POINT { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)]
    private struct WINDOWPLACEMENT
    {
        public int length;
        public int flags;
        public int showCmd;
        public POINT ptMinPosition;
        public POINT ptMaxPosition;
        public RECT rcNormalPosition;
    }

    public static List<DshWindowInfo> Snapshot(uint[] pids)
    {
        var wanted = new HashSet<uint>(pids);
        var rows = new List<DshWindowInfo>();
        IntPtr foreground = GetForegroundWindow();
        EnumWindows((h, l) =>
        {
            uint pid;
            GetWindowThreadProcessId(h, out pid);
            if (!wanted.Contains(pid)) return true;
            var cls = new StringBuilder(256);
            GetClassName(h, cls, cls.Capacity);
            int len = GetWindowTextLength(h);
            var title = new StringBuilder(Math.Min(len + 2, 1024));
            GetWindowText(h, title, title.Capacity);
            RECT r;
            GetWindowRect(h, out r);
            bool iconic = IsIconic(h);
            // A minimized window reports the iconic placeholder rect (e.g. -32000,-32000,160x28). Classify it by
            // the normal (restored) placement instead, so a minimized main window still passes the size threshold.
            if (iconic)
            {
                WINDOWPLACEMENT placement = new WINDOWPLACEMENT();
                placement.length = Marshal.SizeOf(typeof(WINDOWPLACEMENT));
                if (GetWindowPlacement(h, ref placement) && placement.rcNormalPosition.Right > placement.rcNormalPosition.Left
                    && placement.rcNormalPosition.Bottom > placement.rcNormalPosition.Top)
                {
                    r = placement.rcNormalPosition;
                }
            }
            int cloaked = 0;
            try { DwmGetWindowAttribute(h, 14, out cloaked, 4); } catch { cloaked = 0; }
            rows.Add(new DshWindowInfo
            {
                Hwnd = h.ToInt64(), Pid = pid, ClassName = cls.ToString(), Title = title.ToString(),
                Visible = IsWindowVisible(h), Zoomed = IsZoomed(h),
                Enabled = IsWindowEnabled(h), Cloaked = cloaked != 0, Foreground = h == foreground, Iconic = iconic,
                Width = r.Right - r.Left, Height = r.Bottom - r.Top,
                Owner = GetWindow(h, 4).ToInt64(),
                ExStyle = GetWindowLongPtr(h, -20).ToInt64() & 0xFFFFFFFFL
            });
            return true;
        }, IntPtr.Zero);
        return rows;
    }

    private static void TryForeground(IntPtr h)
    {
        IntPtr fg = GetForegroundWindow();
        uint ignored;
        uint foregroundThread = GetWindowThreadProcessId(fg, out ignored);
        uint current = GetCurrentThreadId();
        bool attached = false;
        if (foregroundThread != 0 && foregroundThread != current)
            attached = AttachThreadInput(current, foregroundThread, true);
        try
        {
            BringWindowToTop(h);
            SetForegroundWindow(h);
        }
        finally
        {
            if (attached) AttachThreadInput(current, foregroundThread, false);
        }
    }

    public static DshActivateResult Activate(long value, bool allowRawShow)
    {
        IntPtr h = new IntPtr(value);
        var result = new DshActivateResult();
        if (!IsWindow(h)) { result.Error = "invalid_window"; return result; }
        result.WasVisible = IsWindowVisible(h);
        result.WasMinimized = IsIconic(h);
        result.WasMaximized = IsZoomed(h);

        // SAFETY: a tray-hidden Qt/Chromium window must be revealed by its own application logic. Raw Win32 show
        // makes the process believe it is still hidden, so the window has no working titlebar/interaction.
        // WeChat and Feishu therefore return a descriptive state and never call ShowWindow here.
        if (!result.WasVisible || result.WasMinimized)
        {
            if (!allowRawShow)
            {
                result.Error = !result.WasVisible ? "window_hidden" : "window_minimized";
                return result;
            }
            // Legacy DingTalk-only path (user-verified working in 0.1.2): keep the exact previous behavior.
            // SW_SHOW for a tray-hidden window, SW_RESTORE for an iconic one; never SW_HIDE / close / terminate.
            ShowWindow(h, result.WasMinimized ? 9 : 5);
            Thread.Sleep(160);
            if (!IsWindowVisible(h))
            {
                ShowWindow(h, 1);
                Thread.Sleep(160);
            }
        }
        if (!IsWindowVisible(h)) { result.Error = "window_not_shown"; return result; }

        TryForeground(h);
        Thread.Sleep(140);
        if (GetForegroundWindow() != h)
        {
            TryForeground(h);
            Thread.Sleep(140);
        }
        if (GetForegroundWindow() != h)
        {
            try { SwitchToThisWindow(h, true); } catch { }
            Thread.Sleep(180);
        }
        result.Ok = true;
        result.Foreground = GetForegroundWindow() == h;
        return result;
    }
}
'@

function Write-Result($obj) {
    [Console]::Out.WriteLine(($obj | ConvertTo-Json -Compress))
}
$timer = [System.Diagnostics.Stopwatch]::StartNew()

while ($true) {
    $pids = @()
    foreach ($n in $profile.Names) {
        try {
            $pids += @([System.Diagnostics.Process]::GetProcessesByName($n) | ForEach-Object { [uint32]$_.Id })
        } catch { }
    }
    $pids = @($pids | Sort-Object -Unique)
    $best = $null
    $candidateCount = 0
    $totalWindows = 0
    if ($pids.Count -gt 0) {
        try {
            $wins = [DshWindowAgent]::Snapshot([uint32[]]$pids)
            $totalWindows = @($wins).Count
            foreach ($w in $wins) {
                if ($w.Owner -ne 0) { continue }
                if (($w.ExStyle -band 0x80) -ne 0) { continue }   # WS_EX_TOOLWINDOW: tray/tooltip helpers
                if (-not $w.Enabled) { continue }
                $classOk = $false
                foreach ($rx in $profile.Classes) { if ($w.ClassName -match $rx) { $classOk = $true; break } }
                if (-not $classOk) { continue }
                if ($w.Width -lt $profile.MinW -or $w.Height -lt $profile.MinH) { continue }
                $candidateCount++
                if ($null -eq $best -or ([int64]$w.Width * [int64]$w.Height) -gt ([int64]$best.Width * [int64]$best.Height)) {
                    $best = $w
                }
            }
        } catch {
            Write-Result (@{ status = 'helper_error'; message = $_.Exception.Message })
            exit 1
        }
    }

    if ($null -ne $best) {
        $info = @{
            pid = $best.Pid; className = $best.ClassName; width = $best.Width; height = $best.Height
            visible = $best.Visible; minimized = $best.Iconic; maximized = $best.Zoomed
            candidates = $candidateCount; processCount = $pids.Count
        }
        if ($dryRun) {
            $info.status = 'found'
            Write-Result $info
            exit 0
        }
        $activation = [DshWindowAgent]::Activate($best.Hwnd, $allowRawShow)
        $info.status = if ($activation.Ok) { 'activated' } else { 'activation_failed' }
        $info.foreground = $activation.Foreground
        $info.wasVisible = $activation.WasVisible
        $info.wasMinimized = $activation.WasMinimized
        $info.wasMaximized = $activation.WasMaximized
        if ($activation.Error) { $info.error = $activation.Error }
        # WeChat/Feishu hidden or minimized main window: wait (when requested) for the application's own reveal
        # logic (protocol/second instance) to make it genuinely visible. Never raw-show in this loop.
        if (-not $activation.Ok -and ($activation.Error -eq 'window_hidden' -or $activation.Error -eq 'window_minimized') -and (-not $dryRun) -and $timer.ElapsedMilliseconds -lt $waitMs) {
            Start-Sleep -Milliseconds 200
            continue
        }
        Write-Result $info
        exit 0
    }

    if ($timer.ElapsedMilliseconds -ge $waitMs) {
        Write-Result (@{ status = $(if ($pids.Count -eq 0) { 'not_running' } else { 'no_main_window' }); processCount = $pids.Count; topLevelWindows = $totalWindows })
        exit 0
    }
    Start-Sleep -Milliseconds 200
}
