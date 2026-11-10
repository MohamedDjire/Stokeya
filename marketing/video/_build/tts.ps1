Add-Type -AssemblyName System.Speech
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$v = $s.GetInstalledVoices() | Where-Object { $_.VoiceInfo.Culture.Name -like "fr*" } | Select-Object -First 1
if ($v) { $s.SelectVoice($v.VoiceInfo.Name) }
$s.Rate = 0
$s.SetOutputToWaveFile("C:\Users\Mohamed Djire\Desktop\Personnel\Stokeya\marketing\video\_build\seg-00.wav")
$s.Speak([IO.File]::ReadAllText("C:\Users\Mohamed Djire\Desktop\Personnel\Stokeya\marketing\video\_build\seg-00.txt", [Text.Encoding]::UTF8))
$s.SetOutputToWaveFile("C:\Users\Mohamed Djire\Desktop\Personnel\Stokeya\marketing\video\_build\seg-01.wav")
$s.Speak([IO.File]::ReadAllText("C:\Users\Mohamed Djire\Desktop\Personnel\Stokeya\marketing\video\_build\seg-01.txt", [Text.Encoding]::UTF8))
$s.SetOutputToWaveFile("C:\Users\Mohamed Djire\Desktop\Personnel\Stokeya\marketing\video\_build\seg-02.wav")
$s.Speak([IO.File]::ReadAllText("C:\Users\Mohamed Djire\Desktop\Personnel\Stokeya\marketing\video\_build\seg-02.txt", [Text.Encoding]::UTF8))
$s.SetOutputToWaveFile("C:\Users\Mohamed Djire\Desktop\Personnel\Stokeya\marketing\video\_build\seg-03.wav")
$s.Speak([IO.File]::ReadAllText("C:\Users\Mohamed Djire\Desktop\Personnel\Stokeya\marketing\video\_build\seg-03.txt", [Text.Encoding]::UTF8))
$s.SetOutputToWaveFile("C:\Users\Mohamed Djire\Desktop\Personnel\Stokeya\marketing\video\_build\seg-04.wav")
$s.Speak([IO.File]::ReadAllText("C:\Users\Mohamed Djire\Desktop\Personnel\Stokeya\marketing\video\_build\seg-04.txt", [Text.Encoding]::UTF8))
$s.SetOutputToWaveFile("C:\Users\Mohamed Djire\Desktop\Personnel\Stokeya\marketing\video\_build\seg-05.wav")
$s.Speak([IO.File]::ReadAllText("C:\Users\Mohamed Djire\Desktop\Personnel\Stokeya\marketing\video\_build\seg-05.txt", [Text.Encoding]::UTF8))
$s.SetOutputToWaveFile("C:\Users\Mohamed Djire\Desktop\Personnel\Stokeya\marketing\video\_build\seg-06.wav")
$s.Speak([IO.File]::ReadAllText("C:\Users\Mohamed Djire\Desktop\Personnel\Stokeya\marketing\video\_build\seg-06.txt", [Text.Encoding]::UTF8))
$s.SetOutputToWaveFile("C:\Users\Mohamed Djire\Desktop\Personnel\Stokeya\marketing\video\_build\seg-07.wav")
$s.Speak([IO.File]::ReadAllText("C:\Users\Mohamed Djire\Desktop\Personnel\Stokeya\marketing\video\_build\seg-07.txt", [Text.Encoding]::UTF8))
$s.SetOutputToWaveFile("C:\Users\Mohamed Djire\Desktop\Personnel\Stokeya\marketing\video\_build\seg-08.wav")
$s.Speak([IO.File]::ReadAllText("C:\Users\Mohamed Djire\Desktop\Personnel\Stokeya\marketing\video\_build\seg-08.txt", [Text.Encoding]::UTF8))
$s.SetOutputToWaveFile("C:\Users\Mohamed Djire\Desktop\Personnel\Stokeya\marketing\video\_build\seg-09.wav")
$s.Speak([IO.File]::ReadAllText("C:\Users\Mohamed Djire\Desktop\Personnel\Stokeya\marketing\video\_build\seg-09.txt", [Text.Encoding]::UTF8))
$s.Dispose()