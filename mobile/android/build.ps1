param([string]$Sdk = $env:ANDROID_HOME, [string]$Jdk = $env:JAVA_HOME)
$ErrorActionPreference = 'Stop'
if (!$Sdk -or !$Jdk) {throw 'Set ANDROID_HOME and JAVA_HOME or supply -Sdk and -Jdk.'}
$env:JAVA_HOME=$Jdk
$tools="$Sdk/build-tools/36.0.0"
$root=(Resolve-Path "$PSScriptRoot/../..").Path
$out="$root/target/mobile"
$temp="$out/$([guid]::NewGuid())"
function Invoke-BuildTool($program) {
    & $program @args
    if ($LASTEXITCODE) { throw "$program failed" }
}
New-Item -ItemType Directory -Path "$temp/classes","$temp/res/drawable-nodpi","$temp/assets" -Force | Out-Null
Copy-Item "$root/assets/cielata.png" "$temp/res/drawable-nodpi"
$deps="$out/torrent"
New-Item -ItemType Directory -Force $deps | Out-Null
$pins=@{
 'libtorrent4j'='F3CC58C318C7BCB680C9E20FD69695DD149602F33CCD953F932790DC771A4E35'
 'libtorrent4j-android-arm64'='59AA4C32C0DC62C95E24C2E3FDF805624625A1F8214E2442FAE492E381ECBBDC'
 'libtorrent4j-android-arm'='914157778F514661AABE4D3E72451C1D3004401CE6659407AB7CE94A3F273FBC'
 'libtorrent4j-android-x86_64'='07ED97A0CBFFBD8573A838E42549AA139B04D00AE2769EEEF1A6A5402ABA0CF3'
}
foreach($n in $pins.Keys){
 $file="$deps/$n.jar"
 if(!(Test-Path $file)){
   Invoke-WebRequest -Uri "https://repo.maven.apache.org/maven2/org/libtorrent4j/$n/2.1.0-39/$n-2.1.0-39.jar" -OutFile $file
 }
 if((Get-FileHash $file).Hash -ne $pins[$n]){throw "Unexpected library hash for $n"}
 if($n -ne 'libtorrent4j'){
   Push-Location $temp
   try{Invoke-BuildTool "$Jdk/bin/jar.exe" xf $file lib}finally{Pop-Location}
 }
}
Copy-Item "$root/assets/cielata.png" "$temp/assets"
Copy-Item "$root/PRIVACY.txt","$root/TERMS.txt","$root/COMMUNITY.txt" "$temp/assets"
Copy-Item "$root/mobile/web/*" "$temp/assets"
$env:ANDROID_HOME=$Sdk
$gradle=if($env:CIELATA_GRADLE){$env:CIELATA_GRADLE}else{'gradle.bat'}
Invoke-BuildTool $gradle '--project-dir' $root "-Pstage=$temp" assembleRelease bundleRelease
Set-Content "$out/stage.txt" $temp -Encoding UTF8
$unsigned="$root/target/android/outputs/apk/release/Cielata-release-unsigned.apk"
$key="$out/debug.jks"
if (!(Test-Path $key)) {
    Invoke-BuildTool "$Jdk/bin/keytool.exe" -genkeypair -alias mobile -keystore $key -storepass android -keypass android -keyalg RSA -validity 3650 -dname "CN=Cielata Development"
}
$apk="$out/Cielata-Android-test.apk"
Invoke-BuildTool "$Jdk/bin/java.exe" -jar "$tools/lib/apksigner.jar" sign --ks $key --ks-pass pass:android --out $apk $unsigned
Invoke-BuildTool "$Jdk/bin/java.exe" -jar "$tools/lib/apksigner.jar" verify --verbose $apk
Write-Output $apk