# Optional release check. The normal test suite never downloads weights.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') {
    throw 'This test requires a disposable GitHub-hosted Windows runner.'
}
$directory = Join-Path $PWD '.local\ci-inference'
New-Item -ItemType Directory -Path $directory | Out-Null
function Get-VerifiedTestDownload([string]$Source, [string]$Name, [string]$Expected) {
    $path = Join-Path $directory $Name
    Invoke-WebRequest -Uri $Source -OutFile $path -MaximumRetryCount 3 -RetryIntervalSec 5
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $path).Hash -ne $Expected) {
        throw "Unverified test download $Name"
    }
}
Get-VerifiedTestDownload 'https://github.com/ggml-org/llama.cpp/releases/download/b13810/llama-b13810-bin-win-cpu-x64.zip' 'llama.zip' '569042e4175c4c478a426aed1d6493c658fe41ae4217b60791125d998faa8e88'
Get-VerifiedTestDownload 'https://huggingface.co/unsloth/Qwen3.5-0.8B-GGUF/resolve/6ab461498e2023f6e3c1baea90a8f0fe38ab64d0/Qwen3.5-0.8B-Q5_K_M.gguf' 'model.gguf' 'c3ef5827b322c4be08a3a26ce424460d8b37daf593356c2cc1f4e40a7ab0581b'
Expand-Archive -LiteralPath (Join-Path $directory 'llama.zip') -DestinationPath (Join-Path $directory 'engine')
node tools/windows-smoke.js --model
exit $LASTEXITCODE
