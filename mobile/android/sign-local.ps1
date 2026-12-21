param([string]$Sdk=$env:ANDROID_HOME,[string]$Jdk=$env:JAVA_HOME)
$ErrorActionPreference='Stop'
if($env:CI){throw 'Local Windows signing only.'}
$dir=Join-Path $env:LOCALAPPDATA 'CielataSigning'
$expected=(Get-Content "$dir/certificate.sha256" -Raw).Trim()
if($expected -ne '8C6558D18CD5152A80832E8650127559693BCDF81806B1FA348C47A519EBB86D'){throw 'Unexpected signing identity.'}
$secret=Get-Content "$dir/password.dpapi" -Raw | ForEach-Object {ConvertTo-SecureString $_.Trim()}
$store=$env:CIELATA_STORE_PASS
$key=$env:CIELATA_KEY_PASS
try {
    $env:CIELATA_STORE_PASS=[System.Net.NetworkCredential]::new('', $secret).Password
    $env:CIELATA_KEY_PASS=$env:CIELATA_STORE_PASS
    & "$PSScriptRoot/sign-release.ps1" -Sdk $Sdk -Jdk $Jdk -Keystore "$dir/cielata.p12" -Alias cielata -Certificate $expected
} finally {
    $env:CIELATA_STORE_PASS=$store
    $env:CIELATA_KEY_PASS=$key
    $secret.Dispose()
}
