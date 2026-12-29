param([string]$Payload)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -Path "$PSScriptRoot/Native.cs"

function Reply($obj) {
  [Console]::Out.WriteLine(($obj | ConvertTo-Json -Compress))
  [Console]::Out.Flush()
}
try {
  [void][Native]::SetProcessDPIAware()
  $bounds = [Windows.Forms.Screen]::PrimaryScreen.Bounds
  $result = @{width=$bounds.Width; height=$bounds.Height}
  if ($Payload -eq 'check') {
    $result.inputSize = [Runtime.InteropServices.Marshal]::SizeOf([type][Native+Input])
    $result.scan = [Native]::Build([string][char]0x4e2d,0)[0].data.keyboard.scan
    Reply $result
    exit
  }
  $line = [Console]::ReadLine()
  $req = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($line)) | ConvertFrom-Json
  $target = [Native]::GetForegroundWindow()
  $keys = @{Enter=13; Tab=9; Escape=27; Backspace=8; Left=37; Up=38; Right=39; Down=40}
  switch ($req.action) {
    capture {
      $prompt = "Share your entire primary screen with $($req.destination)?"
      $prompt += [Environment]::NewLine + "Limit: $($req.frames) frame(s), $($req.seconds) seconds. Close private windows first."
    }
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
  if ($answer -ne 'Yes') { Reply @{error='Denied'}; exit }
  if ($req.action -eq 'capture') {
    $duration = [Math]::Min(60000, [int]$req.seconds * 1000)
    if ($req.frames -eq 1) {
      Reply @{sharing=$true}
      Start-Sleep -Milliseconds $duration
      exit
    }
    $form = New-Object Windows.Forms.Form
    $form.Text = 'DeskPilot'
    $form.StartPosition = 'Manual'
    $form.Location = New-Object Drawing.Point(10,10)
    $form.ClientSize = New-Object Drawing.Size(220,42)
    $form.FormBorderStyle = 'None'
    $form.TopMost = $true
    $form.KeyPreview = $true
    $stop = New-Object Windows.Forms.Button
    $stop.Text = 'DeskPilot  |  Stop sharing'
    $stop.Dock = 'Fill'
    $stop.BackColor = [Drawing.Color]::DarkRed
    $stop.ForeColor = [Drawing.Color]::White
    $stop.Add_Click({$form.Close()})
    $form.Controls.Add($stop)
    $form.Add_KeyDown({if ($_.KeyCode -eq 'Escape') { $form.Close() }})
    $timer = New-Object Windows.Forms.Timer
    $timer.Interval = $duration
    $timer.Add_Tick({$form.Close()})
    $form.Add_Shown({$timer.Start(); Reply @{sharing=$true}})
    [Windows.Forms.Application]::Run($form)
    exit
  }
  Start-Sleep -Milliseconds 300
  if ($target -eq [IntPtr]::Zero -or [Native]::GetForegroundWindow() -ne $target) {
    Reply @{error='Foreground changed. Retry after focusing the target.'}
    exit
  }
  foreach ($vk in 16,17,18,91,92) {
    if ([Native]::GetAsyncKeyState($vk) -lt 0) { Reply @{error='Release modifier keys'}; exit }
  }
  switch ($req.action) {
    click { [Native]::Click($req.x,$req.y) }
    press { [Native]::Type(' ',$keys[$req.key]) }
    type_text { [Native]::Type($req.text,0) }
  }
  $result.sent = $true
  Reply $result
} catch { Reply @{error='Windows operation failed. Check desktop permissions and coordinates.'} }
