param([Parameter(Mandatory)][string]$Serial)
$ErrorActionPreference='Stop'
if($Serial -notmatch '^emulator-\d+$'){throw 'Use a dedicated Android test emulator.'}
$adb="$env:ANDROID_HOME/platform-tools/adb.exe"
$gradle=if($env:CIELATA_GRADLE){$env:CIELATA_GRADLE}else{'gradle.bat'}
$stage=(Get-Content target/mobile/stage.txt -Raw).Trim()
$dir='target/stream-tests/streams'
New-Item -ItemType Directory -Path $dir -Force | Out-Null
Push-Location $dir
try{
    $inputs=@('-loglevel','error','-y','-f','lavfi','-i','testsrc2=size=640x360:rate=24')
    $video=@('-t','24','-map','0:v','-map','0:v','-c:v','libx264','-pix_fmt','yuv420p','-preset','ultrafast','-g','48','-b:v:0','700k','-s:v:1','320x180','-b:v:1','200k')
    & ffmpeg.exe @inputs @video -f hls -hls_time 2 -hls_list_size 0 -var_stream_map 'v:0 v:1' -master_pl_name master.m3u8 'level%v.m3u8'
    if($LASTEXITCODE){throw 'HLS fixture'}
    # Two distinct tones with language metadata for real Media3 track switching.
    $audioInputs=@('-f','lavfi','-i','sine=frequency=440:duration=24','-f','lavfi','-i','sine=frequency=660:duration=24')
    & ffmpeg.exe @inputs @audioInputs @video -map 1:a -map 2:a -c:a aac -metadata:s:a:0 language=eng -metadata:s:a:1 language=spa -f dash -adaptation_sets 'id=0,streams=v id=1,streams=2 id=2,streams=3' -seg_duration 2 test.mpd
    if($LASTEXITCODE){throw 'DASH fixture'}
}finally{Pop-Location}
& $gradle "-Pstage=$stage" assembleDebug assembleDebugAndroidTest
if($LASTEXITCODE){throw 'Instrumentation build failed'}
foreach($file in @('debug/Cielata-debug.apk','androidTest/debug/Cielata-debug-androidTest.apk')){
    & $adb -s $Serial install --no-incremental -r "target/android/outputs/apk/$file"
    if($LASTEXITCODE){throw 'Emulator install failed'}
}
$runner='app.cielata.mobile.qa.test/androidx.test.runner.AndroidJUnitRunner'
foreach($phase in 'enqueue','restore','approve','remember'){
    $run=& $adb -s $Serial shell am instrument -w -e phase $phase -e class app.cielata.mobile.RestartTest $runner
    $run
    if($LASTEXITCODE -or !($run -match '^OK \(1 test\)')){throw "Restart test failed in $phase"}
}
$result=& $adb -s $Serial shell am instrument -w -e class app.cielata.mobile.NativeTest $runner
$result
if($LASTEXITCODE -or !($result -match '^OK \(\d+ tests\)')){throw 'Device tests failed'}
