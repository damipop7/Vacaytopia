# Free, offline AI voiceover (Windows System.Speech). One WAV per script line + durations.json.
# Videos using it must carry an "AI voice" label.
param([string]$Voice = 'Microsoft Zira Desktop', [int]$Rate = 1)
Add-Type -AssemblyName System.Speech
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$scripts = Get-Content "$root/scripts.json" -Raw | ConvertFrom-Json
$out = "$root/public/vo"; New-Item -ItemType Directory -Force $out | Out-Null
$fmt = New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(44100, [System.Speech.AudioFormat.AudioBitsPerSample]::Sixteen, [System.Speech.AudioFormat.AudioChannel]::Mono)
$durations = @{}
foreach ($v in $scripts.videos) {
  $list = @()
  for ($i = 0; $i -lt $v.lines.Count; $i++) {
    $file = "$out/$($v.id)-$i.wav"
    $s = New-Object System.Speech.Synthesis.SpeechSynthesizer
    $s.SelectVoice($Voice); $s.Rate = $Rate
    $s.SetOutputToWaveFile($file, $fmt); $s.Speak($v.lines[$i].say); $s.Dispose()
    $bytes = (Get-Item $file).Length
    $list += [math]::Round(($bytes - 44) / (44100 * 2), 3)
  }
  $durations[$v.id] = $list
}
$durations | ConvertTo-Json | Set-Content -Encoding utf8 "$root/src/durations.json"
$durations.GetEnumerator() | % { "$($_.Key): $($_.Value -join ', ') s" }
