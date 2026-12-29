# Changes node's .exe with Windows' own functions, before it becomes recall.exe: Recall's icon, and no
# console window when nobody starts it from a terminal. Used by scripts/build-exe.mjs
param($exe, $ico)
$ErrorActionPreference = 'Stop'
Add-Type -Namespace W -Name Res -MemberDefinition @'
[DllImport("kernel32", CharSet=CharSet.Unicode, SetLastError=true)] public static extern IntPtr LoadLibraryEx(string file, IntPtr h, uint flags);
[DllImport("kernel32", SetLastError=true)] public static extern bool FreeLibrary(IntPtr h);
[DllImport("kernel32", SetLastError=true)] public static extern IntPtr FindResource(IntPtr h, IntPtr name, IntPtr type);
[DllImport("kernel32")] public static extern int SizeofResource(IntPtr h, IntPtr r);
[DllImport("kernel32")] public static extern IntPtr LoadResource(IntPtr h, IntPtr r);
[DllImport("kernel32")] public static extern IntPtr LockResource(IntPtr r);
[DllImport("kernel32", CharSet=CharSet.Unicode, SetLastError=true)] public static extern IntPtr BeginUpdateResource(string file, bool deleteAll);
[DllImport("kernel32", SetLastError=true)] public static extern bool UpdateResource(IntPtr h, IntPtr type, IntPtr name, ushort lang, byte[] data, int size);
[DllImport("kernel32", SetLastError=true)] public static extern bool EndUpdateResource(IntPtr h, bool discard);
'@
function Check($ok) { if (-not $ok) { throw "Windows error $([Runtime.InteropServices.Marshal]::GetLastWin32Error())" } }
# Node's own manifest plus one line. Windows before 11 24H2 does not know it and shows the window for a moment
$m = [W.Res]::LoadLibraryEx($exe, [IntPtr]::Zero, 2); Check ($m -ne [IntPtr]::Zero)
$r = [W.Res]::FindResource($m, [IntPtr]1, [IntPtr]24); Check ($r -ne [IntPtr]::Zero)
$old = New-Object byte[] ([W.Res]::SizeofResource($m, $r))
[Runtime.InteropServices.Marshal]::Copy([W.Res]::LockResource([W.Res]::LoadResource($m, $r)), $old, 0, $old.Length)
[void][W.Res]::FreeLibrary($m)
$text = [Text.Encoding]::UTF8.GetString($old)
$end = $text.LastIndexOf('</assembly>')
if ($end -lt 0) { throw 'node.exe has no manifest' }
$manifest = [Text.Encoding]::UTF8.GetBytes($text.Insert($end, '<application xmlns="urn:schemas-microsoft-com:asm.v3"><windowsSettings><consoleAllocationPolicy xmlns="http://schemas.microsoft.com/SMI/2024/WindowsSettings">detached</consoleAllocationPolicy></windowsSettings></application>'))

$b = [IO.File]::ReadAllBytes($ico)
$n = [BitConverter]::ToUInt16($b, 4)
$h = [W.Res]::BeginUpdateResource($exe, $false); Check ($h -ne [IntPtr]::Zero)
# The group is the icon file's own index, with a 2-byte id in place of each 4-byte offset
$group = New-Object byte[] (6 + 14 * $n); [Array]::Copy($b, $group, 6)
for ($i = 0; $i -lt $n; $i++) {
  $p = 6 + 16 * $i; $size = [BitConverter]::ToInt32($b, $p + 8); $img = New-Object byte[] $size
  [Array]::Copy($b, [BitConverter]::ToInt32($b, $p + 12), $img, 0, $size)
  Check ([W.Res]::UpdateResource($h, [IntPtr]3, [IntPtr]($i + 1), 1033, $img, $size))
  [Array]::Copy($b, $p, $group, 6 + 14 * $i, 12); $group[6 + 14 * $i + 12] = $i + 1
}
Check ([W.Res]::UpdateResource($h, [IntPtr]24, [IntPtr]1, 1033, $manifest, $manifest.Length))
Check ([W.Res]::UpdateResource($h, [IntPtr]14, [IntPtr]1, 1033, $group, $group.Length))
Check ([W.Res]::EndUpdateResource($h, $false))
