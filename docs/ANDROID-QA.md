# Android 0.5.0 validation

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
