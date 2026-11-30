param(
  [Parameter(Mandatory=$true)][string]$Content,
  [Parameter(Mandatory=$true)][string]$Out,
  [string]$Template = "release-notes/DVT-Screen-Release-Notes.docx"
)
# Line prefixes: "# " title, "## " section heading, "### " sub heading, "- " bullet, otherwise a plain meta line.
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem

function Esc([string]$s) {
  return $s.Replace('&','&amp;').Replace('<','&lt;').Replace('>','&gt;')
}
function Run([string]$text, [int]$size, [bool]$bold) {
  $b = ''
  if ($bold) { $b = '<w:b />' }
  return '<w:r><w:rPr>' + $b + '<w:sz w:val="' + $size + '" /></w:rPr><w:t xml:space="preserve">' + (Esc $text) + '</w:t></w:r>'
}

$sb = New-Object System.Text.StringBuilder
foreach ($raw in [IO.File]::ReadAllLines((Resolve-Path $Content), [Text.Encoding]::UTF8)) {
  $line = $raw.TrimEnd()
  if ($line.Length -eq 0) { continue }
  if ($line.StartsWith('### ')) {
    [void]$sb.Append('<w:p><w:pPr><w:spacing w:after="80" /></w:pPr>' + (Run $line.Substring(4) 24 $true) + '</w:p>')
  } elseif ($line.StartsWith('## ')) {
    [void]$sb.Append('<w:p><w:pPr><w:pStyle w:val="Heading2" /></w:pPr>' + (Run $line.Substring(3) 28 $true) + '</w:p>')
  } elseif ($line.StartsWith('# ')) {
    [void]$sb.Append('<w:p><w:pPr><w:pStyle w:val="Heading1" /><w:spacing w:after="120" /></w:pPr>' + (Run $line.Substring(2) 44 $true) + '</w:p>')
  } elseif ($line.StartsWith('- ')) {
    [void]$sb.Append('<w:p><w:pPr><w:numPr><w:ilvl w:val="0" /><w:numId w:val="1" /></w:numPr></w:pPr>' + (Run $line.Substring(2) 22 $false) + '</w:p>')
  } else {
    [void]$sb.Append('<w:p><w:pPr><w:spacing w:after="40" /></w:pPr>' + (Run $line 22 $false) + '</w:p>')
  }
}

$tplPath = (Resolve-Path $Template).Path
$outPath = Join-Path (Get-Location) $Out
Copy-Item $tplPath $outPath -Force

$zip = [IO.Compression.ZipFile]::Open($outPath, 'Update')
try {
  $entry = $zip.GetEntry('word/document.xml')
  $reader = New-Object IO.StreamReader($entry.Open(), [Text.Encoding]::UTF8)
  $xml = $reader.ReadToEnd()
  $reader.Close()
  $start = $xml.IndexOf('<w:body>') + 8
  $end = $xml.IndexOf('<w:sectPr>')
  $newXml = $xml.Substring(0, $start) + $sb.ToString() + $xml.Substring($end)
  $entry.Delete()
  $newEntry = $zip.CreateEntry('word/document.xml')
  $writer = New-Object IO.StreamWriter($newEntry.Open(), (New-Object Text.UTF8Encoding($false)))
  $writer.Write($newXml)
  $writer.Close()
} finally {
  $zip.Dispose()
}
Write-Output "Wrote $outPath"
