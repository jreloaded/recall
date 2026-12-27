# Puts an .ico inside an .exe with Windows' own functions. Used by scripts/build-exe.mjs
param($exe, $ico)
$ErrorActionPreference = 'Stop'
Add-Type -Namespace W -Name Res -MemberDefinition @'
[DllImport("kernel32", CharSet=CharSet.Unicode, SetLastError=true)] public static extern IntPtr BeginUpdateResource(string file, bool deleteAll);
[DllImport("kernel32", SetLastError=true)] public static extern bool UpdateResource(IntPtr h, IntPtr type, IntPtr name, ushort lang, byte[] data, int size);
[DllImport("kernel32", SetLastError=true)] public static extern bool EndUpdateResource(IntPtr h, bool discard);
'@
function Check($ok) { if (-not $ok) { throw "Windows error $([Runtime.InteropServices.Marshal]::GetLastWin32Error())" } }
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
Check ([W.Res]::UpdateResource($h, [IntPtr]14, [IntPtr]1, 1033, $group, $group.Length))
Check ([W.Res]::EndUpdateResource($h, $false))
