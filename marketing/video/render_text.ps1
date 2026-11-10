param([string]$JobFile)
Add-Type -AssemblyName System.Drawing
$jobs = Get-Content -Raw -Encoding UTF8 $JobFile | ConvertFrom-Json
foreach ($j in $jobs) {
    $style = if ($j.bold) { [System.Drawing.FontStyle]::Bold } else { [System.Drawing.FontStyle]::Regular }
    $font = New-Object System.Drawing.Font('Segoe UI', [float]$j.size, $style, [System.Drawing.GraphicsUnit]::Pixel)
    $probe = New-Object System.Drawing.Bitmap 1, 1
    $g = [System.Drawing.Graphics]::FromImage($probe)
    $fmt = [System.Drawing.StringFormat]::GenericTypographic
    $sz = $g.MeasureString($j.text, $font, 10000, $fmt)
    $g.Dispose(); $probe.Dispose()
    $w = [int][Math]::Ceiling($sz.Width) + 8
    $h = [int][Math]::Ceiling($j.size * 1.4)
    $bmp = New-Object System.Drawing.Bitmap $w, $h, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $g.Clear([System.Drawing.Color]::Transparent)
    $brush = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml($j.color))
    $g.DrawString($j.text, $font, $brush, 2, [float]($j.size * 0.1), $fmt)
    $bmp.Save($j.out, [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose(); $bmp.Dispose(); $brush.Dispose(); $font.Dispose()
}
