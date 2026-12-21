# Cielata Mobile

Browse movies and shows, manage separate household libraries and resume local
videos or downloads on Android. Filter provider results by language, quality
and size, or use Data saver to limit high-resolution streams.

The stable 0.5.8 release adds download queues and storage limits, recovery
after interruptions, sleep timers and touch seeking.

The 0.6.0-rc.1 development build includes Cast and presentation displays, two-viewer LAN
parties, subtitle translation, release reminders, discussion filters, audio
tracks, profile import and cloud account deletion requests. See the
[preview guide](mobile/README.md) for limits and setup.

[Download the Android release](https://github.com/CptZee/Cielata-Mobile/releases/latest) · [Desktop](https://github.com/CptZee/Cielata) · [Privacy](PRIVACY.txt)

## Install on Android

Use Android 8 or newer with a current Android System WebView. Download the APK
and compare its SHA-256 with SHA256SUMS.txt before opening it. On Windows run
`Get-FileHash .\Cielata-Android.apk`. The 0.5.0 release starts a new signing identity.
Earlier development builds cannot update in place. Export your profile first.
Uninstalling deletes local records and downloads. The 0.6.0 preview can import
selected JSON records into a separate profile. Future production updates use
the same certificate.

[Release notes](CHANGELOG.md) and [certificate and verification](ANDROID-RELEASE.md).

Peer playback shares your IP address and uploads pieces even while paused.
Only share media you have permission to distribute. Stop playback to end sharing.

## Development

See the [build and phone tests](mobile/README.md), [tool versions and automated
checks](docs/TECH_STACK.md) and [contribution rules](AGENTS.md). The iOS host
is experimental and has no binary in this release.
