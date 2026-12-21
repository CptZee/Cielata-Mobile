# Mobile stack registry

Check mobile/android/build.ps1, verify.ps1, AndroidManifest.xml and
mobile/ios/project.yml before changing dependencies.

| Area | Baseline and references |
| --- | --- |
| Android | [WebView](https://developer.android.com/reference/android/webkit/WebView), Java 17 source with JDK 25, API 26 minimum, compile and target 36, Build Tools 36.0.0, Gradle 9.5.1 and AGP 9.0.1 |
| Downloads | [Android foreground service](https://developer.android.com/develop/background-work/services/fgs/launch), dataSync, private partial files and HTTP If-Range. See VideoTransferTest.java. |
| Media3 | [HLS](https://developer.android.com/media/media3/exoplayer/hls) and [DASH](https://developer.android.com/media/media3/exoplayer/dash) with ExoPlayer, UI and OkHttp data source 1.6.1. AdaptiveHosts.java checks every resource before fetching. Additional grants last for one playback only. |
| Cast and displays | [Google Cast sender](https://developers.google.com/cast/docs/android_sender/integrate) 22.2.0, Android [Presentation](https://developer.android.com/reference/android/app/Presentation) |
| Translation | [ML Kit on-device translation](https://developers.google.com/ml-kit/language/translation/android) 17.0.3 |
| Local parties | [WebRTC data channels](https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/createDataChannel), no ICE servers |
| Background sync | [WorkManager](https://developer.android.com/develop/background-work/background-tasks/persistent/getting-started/define-work) 2.10.1, Android Keystore and the revisioned Neon library endpoint. |
| Instrumentation | AndroidX test runner 1.6.2, JUnit extension 1.2.1. QA package has no Internet permission. |
| Updates | [GitHub latest stable release](https://docs.github.com/en/rest/releases/releases#get-the-latest-release). ReleaseCheck.java uses a fixed public repository, signed APK filename and checksum filename. No auth token. |
| Signing | Build Tools 36.0.0 apksigner. Run sign-release.ps1 separately from tests. |
| Peer media | [libtorrent4j](https://github.com/aldenml/libtorrent4j) 2.1.0-39. Verify JAR hashes and Windows test DLL against the scripts. |
| Shared UI | Plain JS, CSS and HTML. Check [media support](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement) on device. |
| Account | Account.java connects to [Neon Auth](https://neon.com/docs/auth/overview) and the library and metrics functions over HTTPS. Keep database credentials server-side. |
| iOS | Swift 5, iOS 16, [XcodeGen](https://github.com/yonaskolb/XcodeGen), manual macOS workflow |
| Tests | Node 22, [Playwright](https://playwright.dev/docs/browsers) 1.56.1 with Chromium, FFmpeg with libvpx, Windows x64 |
| GitHub Actions | checkout, setup-node and setup-java v5, upload-artifact v6, github-script v8. Android runs on Windows and iOS stays manual. |
| Review | [Ollama](https://docs.ollama.com/api/generate) 0.12.6 and qwen2.5-coder:3b |

Use Context7 for public libraries and Neon Docs for Neon. Check installed
versions and upstream references if MCP coverage differs. Never submit project
data or secrets. Follow the Windows CI steps locally with JAVA_HOME and
ANDROID_HOME set and ffmpeg.exe and gradle.bat on PATH. CIELATA_GRADLE can also point to gradle.bat.

~~~powershell
npm.cmd install --prefix target/qa --no-save playwright@1.56.1
$env:NODE_PATH="$PWD/target/qa/node_modules"
node target/qa/node_modules/playwright/cli.js install chromium --only-shell
./mobile/android/verify.ps1
~~~

The verifier checks signatures, bundled assets, endpoint validation, loopback
peer transfer and six browser suites. After verification run
`./mobile/android/emulator-test.ps1 -Serial emulator-5580` with your actual test
emulator serial. See [release procedures](../ANDROID-RELEASE.md). Follow mobile/README.md for phone checks.
