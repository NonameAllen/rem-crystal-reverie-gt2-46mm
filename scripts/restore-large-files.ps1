# Reconstruct large files split into large-files/ parts.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$manifest = Get-Content (Join-Path $root 'large-files/manifest.json') -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($entry in $manifest) {
  $out = Join-Path $root ($entry.path -replace '/', '\')
  New-Item -ItemType Directory -Force -Path (Split-Path $out -Parent) | Out-Null
  $stream = [IO.File]::Create($out)
  try {
    foreach ($part in $entry.parts) {
      $bytes = [IO.File]::ReadAllBytes((Join-Path $root ("{0}/{1}" -f $entry.dir, $part)))
      $stream.Write($bytes, 0, $bytes.Length)
    }
  } finally { $stream.Dispose() }
  $hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $out).Hash
  if ($hash -ne $entry.sha256) { throw "SHA256 mismatch for $($entry.path)" }
  Write-Output "restored $($entry.path) ($($entry.size) bytes)"
}
