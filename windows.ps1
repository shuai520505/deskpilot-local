param([string]$Payload)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -Path "$PSScriptRoot/Native.cs"
function Reply($obj) {
  $obj | ConvertTo-Json -Compress
  exit
}
try {
  [void][Native]::SetProcessDPIAware()
  $bounds = [Windows.Forms.Screen]::PrimaryScreen.Bounds
  $result = @{width=$bounds.Width; height=$bounds.Height}
  if ($Payload -eq 'check') {
    $result.inputSize = [Runtime.InteropServices.Marshal]::SizeOf([type][Native+Input])
    $result.scan = [Native]::Build([string][char]0x4e2d,0)[0].data.keyboard.scan
    Reply $result
  }
  $req = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($Payload)) | ConvertFrom-Json
  $target = [Native]::GetForegroundWindow()
  $keys = @{Enter=13; Tab=9; Escape=27; Backspace=8; Left=37; Up=38; Right=39; Down=40}
  switch ($req.action) {
    screenshot { $prompt = 'Share the entire primary screen with the calling client?' }
    click {
      if (!$bounds.Contains([int]$req.x,[int]$req.y)) { throw 'Outside screen' }
      $prompt = "Left click at ($($req.x), $($req.y))?"
    }
    type_text { $prompt = "Type into the foreground app? Text follows below." + [Environment]::NewLine + $req.text }
    press {
      if (!$keys.ContainsKey($req.key)) { throw 'Unknown key' }
      $prompt = "Press $($req.key) in the foreground app?"
    }
    default { throw 'Unknown operation' }
  }
  $answer = [Windows.Forms.MessageBox]::Show($prompt,'DeskPilot | Allow once?', 'YesNo','Warning','Button2','DefaultDesktopOnly')
  if ($answer -ne 'Yes') { Reply @{error='Denied'} }
  Start-Sleep -Milliseconds 300
  if ($req.action -eq 'screenshot') {
    $bmp = New-Object Drawing.Bitmap($bounds.Width,$bounds.Height)
    $graphics = [Drawing.Graphics]::FromImage($bmp)
    $graphics.CopyFromScreen($bounds.Location,[Drawing.Point]::Empty,$bounds.Size)
    $stream = New-Object IO.MemoryStream
    $bmp.Save($stream,[Drawing.Imaging.ImageFormat]::Png)
    $result.data = [Convert]::ToBase64String($stream.ToArray())
    Reply $result
  }
  if ($target -eq [IntPtr]::Zero -or [Native]::GetForegroundWindow() -ne $target) {
    Reply @{error='Foreground changed. Retry after focusing the target.'}
  }
  foreach ($vk in 16,17,18,91,92) {
    if ([Native]::GetAsyncKeyState($vk) -lt 0) { Reply @{error='Release modifier keys'} }
  }
  switch ($req.action) {
    click { [Native]::Click($req.x,$req.y) }
    press { [Native]::Type(' ',$keys[$req.key]) }
    type_text { [Native]::Type($req.text,0) }
  }
  $result.sent = $true
  Reply $result
} catch { Reply @{error='Windows operation failed. Check desktop permissions and coordinates.'} }
