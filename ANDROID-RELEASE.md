# Cielata Android distribution

## Install and verify

Use the APK and SHA256SUMS.txt on GitHub Releases. Android 8 or later and a
current WebView are required. The production package is app.cielata.mobile.
Previews through 0.4.6 use a different key. Export data before changing builds.
Removing a development build erases local data, including offline videos.
Exported JSON cannot automatically restore the old installation.

Production signing certificate SHA-256

    8C6558D18CD5152A80832E8650127559693BCDF81806B1FA348C47A519EBB86D

In PowerShell, compare both the file checksum and the signer before installing.

    Get-FileHash ./Cielata-Android.apk
    & "$env:ANDROID_HOME/build-tools/36.0.0/apksigner.bat" verify --print-certs ./Cielata-Android.apk

## Build and promote

1. Review the changes, set versionName and increment versionCode in build.gradle.
   Keep the changelog and privacy notice current. Use preview for CI, then
   fast-forward main to the reviewed commit before tagging it.
2. Follow docs/TECH_STACK.md to run mobile/android/verify.ps1 from the root.
   Run mobile/android/emulator-test.ps1 against an isolated emulator.
   The test harness installs an offline QA package with its own application ID.
   Check the installed release separately. Track phone testing in docs/ANDROID-QA.md.
3. On the trusted signing workstation, inspect the signing scripts and run
   ./mobile/android/sign-local.ps1 with JAVA_HOME and ANDROID_HOME set.
   This checks both build hashes and the production certificate. It emits a
   fresh target/mobile/release-* directory. Keep the AAB and BUNDLE-SHA256.txt
   for a store submission. An AAB cannot be installed directly.
4. Stage only Cielata-Android.apk and SHA256SUMS.txt in a draft GitHub release
   targeting the exact tested commit. Check both asset digests before publishing.
   Run the Android release verification workflow on the published tag.
   CI test builds have temporary keys. Never promote them as production builds.

## Key custody and recovery

The signing account stores cielata.p12, certificate.der, certificate.sha256 and
password.dpapi in %LOCALAPPDATA%\CielataSigning. The password is protected by
the current Windows user. Copying password.dpapi alone is not a portable backup.
Keep this directory outside source control, CI, chat and cloud-synced folders.

Before resetting the PC or changing Windows accounts, make a portable backup on
trusted offline media. Use an encrypted drive. Run these commands in a private
PowerShell session with no active recording and a trusted JDK. Change the
destination drive to the encrypted volume. Choose a new backup password at the
keytool prompt and keep it separately in a password manager.

    $dir=Join-Path $env:LOCALAPPDATA CielataSigning
    $secret=ConvertTo-SecureString (Get-Content "$dir/password.dpapi" -Raw).Trim()
    try {
        $env:BACKUP_SOURCE=[System.Net.NetworkCredential]::new('', $secret).Password
        & "$env:JAVA_HOME/bin/keytool.exe" -importkeystore -srckeystore "$dir/cielata.p12" -srcstoretype PKCS12 -srcstorepass:env BACKUP_SOURCE -srcalias cielata -destkeystore E:\cielata-backup.p12 -deststoretype PKCS12
    } finally {
        $env:BACKUP_SOURCE=$null
        $secret.Dispose()
    }
    & "$env:JAVA_HOME/bin/keytool.exe" -list -v -keystore E:\cielata-backup.p12 -alias cielata

Verify the backup certificate against the fingerprint above and test signing a
private build before relying on it. Keep a second encrypted copy separately.
On recovery use sign-release.ps1 with the restored keystore, alias cielata and
the pinned certificate. Supply the backup password through the secure environment
described in mobile/README.md. Reprotect it for the new Windows account before
using sign-local.ps1. Never generate a replacement identity for an update.
