# Mobile stack registry

Check mobile/android/build.ps1, verify.ps1, AndroidManifest.xml and
mobile/ios/project.yml before changing dependencies.

| Area | Baseline and references |
| --- | --- |
| Android | [WebView](https://developer.android.com/reference/android/webkit/WebView), Java 11, API 26 minimum, compile and target 33, Build Tools 32.0.0, D8 8.3.37 |
| Downloads | [Android foreground service](https://developer.android.com/develop/background-work/services/fgs/launch), dataSync, private partial files and HTTP If-Range. See VideoTransferTest.java. |
| Signing | Build Tools 32.0.0 apksigner. Run sign-release.ps1 separately from tests. |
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
ANDROID_HOME set and ffmpeg.exe on PATH.

~~~powershell
npm.cmd install --prefix target/qa --no-save playwright@1.56.1
$env:NODE_PATH="$PWD/target/qa/node_modules"
node target/qa/node_modules/playwright/cli.js install chromium --only-shell
./mobile/android/verify.ps1
~~~

The verifier checks signatures, bundled assets, endpoint validation, loopback
peer transfer and five browser suites. Follow mobile/README.md for phone checks.
