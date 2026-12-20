$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$voice=New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
  $voice.SelectVoiceByHints([System.Speech.Synthesis.VoiceGender]::Female,[System.Speech.Synthesis.VoiceAge]::Adult,0,[cultureinfo]'zh-CN')
  $stream=New-Object System.IO.MemoryStream
  $voice.SetOutputToWaveStream($stream)
  $voice.Speak([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::ReadLine())))
  $voice.SetOutputToNull()
  [Console]::WriteLine([Convert]::ToBase64String($stream.ToArray()))
} finally { $voice.Dispose() }
