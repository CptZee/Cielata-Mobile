# Android 0.6.0-rc.2 validation

Build 23 passed six browser suites and fifteen emulator checks. It installed
over RC1 on CielataQA with the same signing certificate and first-install time.

- Offline Android instrumentation tapped Allow with an invalid test hash,
  verified a new process skipped the prompt for the same profile, confirmed
  a different profile had no approval and verified revocation. These checks
  run separately from the encrypted library restart fixture.
- Android loaded the native torrent library and created a loopback-only handle.
  Windows fixtures verified tracker stripping, file listing without peers,
  loopback metadata exchange, piece verification, seeking and shutdown.
- A browser fixture simulated a metadata timeout and started a fresh attempt.
  No public swarm or user torrent was contacted. Live peer availability,
  discovery on restricted networks and physical phones remain unverified.

## Android 0.6.0-rc.1 validation

Build 22 passed six browser suites and twelve Android instrumentation checks.
It upgraded the development preview (build 21) in place on the isolated
Android 13 emulator, retained the first-install timestamp and launched cold.
The production version remains 0.5.8.

- Android 13 offline emulator played the DASH fixture with two video resolutions
  and AAC tracks tagged English and Spanish. Media3 selected Spanish, then
  English. The test cleared the manual override afterward.
- The QA package started with notification permission denied. A separate
  delivery check temporarily enabled it, scheduled a one-second WorkManager
  job, checked the active notification title and private visibility and then
  restored the denied permission. The queue test also verifies cancellation.
- Two Chromium peers exercised host video closure, retained guest position,
  resumption with a reopened host file, a five-second timing outage and guest pause after leaving.
- The update checker rejects nonstable remote tags. The installed candidate
  recognizes a stable 0.6.0 as newer and rejects a downgrade to 0.5.8.

The preview's live service, receiver and hardware gaps still apply.

## Android 0.6.0 preview validation

Build 21 passed six browser suites and ten Android emulator checks. Two local
Chromium peers paired without signaling or relay services, exchanged a message
and synchronized playback, pause and seek. The QA emulator passed Cast URL
eligibility, reminder enqueue and cancellation, encrypted restart, sync,
adaptive playback and gesture checks. The Android QA package has no Internet
permission. Native status in this build does not establish live connectivity.

Browser tests used mock services for subtitle translation, scheduling,
account deletion responses and discussion data. Profile import was exercised
with an exported JSON file. No real account was deleted. Verify with a receiver,
an external display, multiple audio languages, notifications on a locked device,
a downloaded language model and two separate Wi-Fi devices before promoting.

## Android 0.5.8 validation

Build 20 passed the Windows verifier and eight Android emulator tests.
Production signing verified the pinned APK and AAB certificate. The installed
APK SHA-256 was 727FC48885007295CE49EFD2925D65FA32062B2F12F5D074201ED0D83CBCBD96.

| Scenario | Result |
| --- | --- |
| Upgrade from the GitHub 0.5.0 APK, matched by SHA-256 | In-place install and cold start passed. UID, first installation time, avatar, Data saver and Reduce motion retained. |
| Reboot | Enqueued on the offline QA package, rebooted Android, confirmed encrypted test session and pending unique work after boot. |
| Interruption and expiry | Mock 503 retained the session and library. Mock 401 invalidated the session without replacing the local library. |
| Offline playback and transfers | Browser fixtures covered reconnect, manual retry, approval refusal, private mode and queue recovery. |
| HLS and DASH | Local two-resolution fixtures exercised playback, gestures and cancellation. |
| Concurrent changes | Revision conflict fixtures covered fresh merges, retry limits and cancellation. |

No live accounts, physical devices or real receivers were used. Live multi-device
delivery, production session expiry, downloaded file and PIN retention during
upgrade, battery measurements and the hardware checks below remain unverified.

## Android 0.5.0 validation

Build 12 was tested on Windows with Android 13 x86_64 emulators, SDK 36,
JDK 25 and Gradle 9.5.1.

| Check | Result |
| --- | --- |
| Production APK installation, cold launch and Home/resume | Passed |
| Landscape rotation and return to portrait | Passed on the launch screen |
| Force-stop and cold restart | Passed |
| Reinstall same signed version and reopen | Passed |
| HLS and DASH with two video resolutions | Local Media3 fixtures reached playback and advanced |
| Keystore separation and newest progress wins | Passed |
| Encrypted session and queued work across two process IDs | Passed in offline QA app |
| Browser bridge, profiles, recovery, playback and mock accounts | Passed |
| Java endpoint, resume and loopback peer tests | Passed |

The QA application lacks Internet permission. Its queue test verifies durability,
not a live cloud transfer. Repeat on a physical Android phone with dedicated test
accounts and authorized media before claiming device coverage.

- Check adaptive video, manual track selection, captions and PiP on a real
  network. Throttle bandwidth, switch networks and try a disallowed segment host.
- Verify a save made offline arrives on a second device after reconnecting.
  Repeat after normal process exit, reboot, token expiry, sign-out and cancellation.
- Test calls, audio focus, headphones, lock and unlock, low storage, battery
  restrictions, interruptions during a download and recovery under the owning PIN.
- Verify a future version upgrade retains data. Measure memory, battery and
  thermal behavior on low-end hardware and test devices with 16 KB pages.
