param(
    [string]$Sdk=$env:ANDROID_HOME,
    [string]$Jdk=$env:JAVA_HOME,
    [string]$Keystore=$env:CIELATA_RELEASE_KEYSTORE,
    [string]$Alias=$env:CIELATA_RELEASE_ALIAS,
    [string]$Certificate=$env:CIELATA_RELEASE_CERT_SHA256
)
$ErrorActionPreference='Stop'
if(!$Keystore -or !$Alias -or $Certificate -notmatch '^[a-fA-F0-9]{64}$' -or
   !$env:CIELATA_STORE_PASS -or !$env:CIELATA_KEY_PASS){
    throw 'Missing release keystore, alias, certificate fingerprint or signing credentials.'
}
$root=(Resolve-Path "$PSScriptRoot/../..").Path
$out="$root/target/mobile"
$key=(Resolve-Path -LiteralPath $Keystore).Path
if($key.StartsWith("$root\",[StringComparison]::OrdinalIgnoreCase)){throw 'Use a keystore outside the project.'}
$inputApk="$out/Cielata-Android-test.apk"
$hash=(Get-FileHash -LiteralPath $inputApk).Hash
if((Get-Content "$out/SHA256SUMS.txt" -Raw).Trim() -ne "$hash  Cielata-Android-test.apk"){
    throw 'Run verify.ps1 before signing.'
}
$signer="$Sdk/build-tools/36.0.0/lib/apksigner.jar"
function Get-ApkCertificate([string]$File){
    $details=& "$Jdk/bin/java.exe" -jar $signer verify --print-certs $File
    if($LASTEXITCODE){throw 'APK verification failed.'}
    $certs=@($details | Select-String '^Signer #\d+ certificate SHA-256 digest: ([a-fA-F0-9]{64})$')
    if($certs.Count -ne 1){throw 'Expected exactly one signer.'}
    return $certs[0].Matches[0].Groups[1].Value
}
if((Get-ApkCertificate $inputApk) -eq $Certificate){throw 'Development certificate is not allowed.'}
$folder=New-Item -ItemType Directory -Path "$out/release-$([guid]::NewGuid())"
$candidate=Join-Path $folder.FullName 'candidate.apk'
& "$Jdk/bin/java.exe" -jar $signer sign --ks $key --ks-key-alias $Alias --ks-pass env:CIELATA_STORE_PASS --key-pass env:CIELATA_KEY_PASS --v4-signing-enabled false --out $candidate $inputApk
if($LASTEXITCODE){throw 'Signing failed.'}
if((Get-ApkCertificate $candidate) -ne $Certificate){throw 'Unexpected release signer.'}
$apk=Join-Path $folder.FullName 'Cielata-Android.apk'
Move-Item -LiteralPath $candidate -Destination $apk
"$((Get-FileHash -LiteralPath $apk).Hash)  Cielata-Android.apk" | Set-Content (Join-Path $folder.FullName 'SHA256SUMS.txt') -Encoding ascii
$bundle="$root/target/android/outputs/bundle/release/Cielata-release.aab"
if((Get-FileHash $bundle).Hash -ne (Get-Content "$out/bundle.sha256" -Raw).Trim()){throw 'Bundle changed after verification.'}
$aab=Join-Path $folder.FullName 'Cielata-Android.aab'
& "$Jdk/bin/jarsigner.exe" -keystore $key -storepass:env CIELATA_STORE_PASS -keypass:env CIELATA_KEY_PASS -signedjar $aab $bundle $Alias
if($LASTEXITCODE){throw 'Bundle signing failed.'}
& "$Jdk/bin/jarsigner.exe" -verify -keystore $key -storepass:env CIELATA_STORE_PASS $aab $Alias
if($LASTEXITCODE){throw 'Bundle verification failed.'}
$public=& "$Jdk/bin/keytool.exe" "-J-Duser.language=en" -printcert -jarfile $aab
if($LASTEXITCODE -or !(($public -join '').Replace(':','').Contains($Certificate.ToUpperInvariant()))){throw 'Bundle signer mismatch.'}
"$((Get-FileHash -LiteralPath $aab).Hash)  Cielata-Android.aab" | Set-Content (Join-Path $folder.FullName 'BUNDLE-SHA256.txt') -Encoding ascii
$Certificate.ToUpperInvariant() | Set-Content (Join-Path $folder.FullName 'SHA256-CERT.txt') -Encoding ascii
Write-Output $apk
