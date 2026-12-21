# Put ONE existing local file on the Windows clipboard as CF_HDROP (copy semantics).
# The file path is read from DSH_SHARE_PATH_B64 (UTF-8, base64) so spaces and non-ASCII names survive intact.
# This helper only writes the clipboard. It never opens an application or sends anything.
$ErrorActionPreference = 'Stop'

$b64 = $env:DSH_SHARE_PATH_B64
if ([string]::IsNullOrEmpty($b64)) { [Console]::Error.WriteLine('MISSING_PATH'); exit 2 }
try {
    $path = [System.Text.Encoding]::UTF8.GetString([System.Convert]::FromBase64String($b64))
} catch {
    [Console]::Error.WriteLine('BAD_PATH_ENCODING'); exit 2
}
if (-not [System.IO.File]::Exists($path)) { [Console]::Error.WriteLine('FILE_NOT_FOUND'); exit 2 }

Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

public static class DshFileDropClipboard
{
    [DllImport("user32.dll", SetLastError = true)] private static extern bool OpenClipboard(IntPtr hWndNewOwner);
    [DllImport("user32.dll", SetLastError = true)] private static extern bool CloseClipboard();
    [DllImport("user32.dll", SetLastError = true)] private static extern bool EmptyClipboard();
    [DllImport("user32.dll", SetLastError = true)] private static extern IntPtr SetClipboardData(uint uFormat, IntPtr hMem);
    [DllImport("user32.dll", SetLastError = true, CharSet = CharSet.Unicode)] private static extern uint RegisterClipboardFormat(string format);
    [DllImport("kernel32.dll", SetLastError = true)] private static extern IntPtr GlobalAlloc(uint uFlags, UIntPtr dwBytes);
    [DllImport("kernel32.dll", SetLastError = true)] private static extern IntPtr GlobalLock(IntPtr hMem);
    [DllImport("kernel32.dll", SetLastError = true)] private static extern bool GlobalUnlock(IntPtr hMem);
    [DllImport("kernel32.dll", SetLastError = true)] private static extern IntPtr GlobalFree(IntPtr hMem);

    private const uint CF_HDROP = 15;
    private const uint GMEM_MOVEABLE = 0x0002;

    private static IOException Win32(string what)
    {
        return new IOException(what + " failed (Win32 error " + Marshal.GetLastWin32Error() + ")");
    }

    private static IntPtr AllocBytes(byte[] bytes)
    {
        IntPtr h = GlobalAlloc(GMEM_MOVEABLE, (UIntPtr)(uint)bytes.Length);
        if (h == IntPtr.Zero) throw Win32("GlobalAlloc");
        IntPtr p = GlobalLock(h);
        if (p == IntPtr.Zero)
        {
            int err = Marshal.GetLastWin32Error();
            GlobalFree(h);
            throw new IOException("GlobalLock failed (Win32 error " + err + ")");
        }
        try { Marshal.Copy(bytes, 0, p, bytes.Length); }
        finally { GlobalUnlock(h); }
        return h;
    }

    private static void Put(uint format, byte[] bytes, string name)
    {
        IntPtr h = AllocBytes(bytes);
        if (SetClipboardData(format, h) == IntPtr.Zero)
        {
            int err = Marshal.GetLastWin32Error();
            GlobalFree(h);
            throw new IOException("SetClipboardData(" + name + ") failed (Win32 error " + err + ")");
        }
        // Ownership passed to the clipboard; do not free h here.
    }

    public static void SetFile(string path)
    {
        if (String.IsNullOrEmpty(path) || path.IndexOf('\0') >= 0) throw new ArgumentException("Bad path");
        byte[] name = System.Text.Encoding.Unicode.GetBytes(path);
        byte[] payload = new byte[20 + name.Length + 4];
        // DROPFILES: pFiles (20), pt.x (0), pt.y (0), fNC (0), fWide (1)
        BitConverter.GetBytes((uint)20).CopyTo(payload, 0);
        BitConverter.GetBytes((uint)1).CopyTo(payload, 16);
        name.CopyTo(payload, 20);
        // Two trailing UTF-16 NULs: terminal NUL of the name plus the list's extra NUL.
        byte[] effect = BitConverter.GetBytes((uint)1); // DROPEFFECT_COPY

        bool opened = false;
        for (int attempt = 0; attempt < 20 && !opened; attempt++)
        {
            opened = OpenClipboard(IntPtr.Zero);
            if (!opened) Thread.Sleep(50);
        }
        if (!opened) throw Win32("OpenClipboard");

        try
        {
            if (!EmptyClipboard()) throw Win32("EmptyClipboard");
            Put(CF_HDROP, payload, "CF_HDROP");
            uint fmt = RegisterClipboardFormat("Preferred DropEffect");
            if (fmt == 0) throw Win32("RegisterClipboardFormat");
            Put(fmt, effect, "Preferred DropEffect");
        }
        finally
        {
            CloseClipboard();
        }
    }
}
'@

try {
    [DshFileDropClipboard]::SetFile($path)
    [Console]::Out.WriteLine('OK')
    exit 0
} catch {
    [Console]::Error.WriteLine($_.Exception.Message)
    exit 1
}
