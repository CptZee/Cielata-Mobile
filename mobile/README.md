# Cielata Android 0.6.0-rc.2

Development build 23 uses the local test certificate. Keep 0.5.8 installations
on the stable channel. The candidate checks for stable releases, including
the eventual 0.6.0 version. Android requires matching signing certificates
for an in-place upgrade.

## Watching together

On trusted Wi-Fi, open Party on two devices. Choose Host LAN party and Join
LAN party. Share the invitation privately, paste it on the guest device, then
return the guest reply to the host. Each viewer picks their own matching video.
The host controls the timeline. Closing the host video pauses the guest
without resetting the position. After five seconds without a timing update
the guest pauses until the host reconnects. Local WebRTC support and direct peer access
are required. No relay is configured. Leaving the room ends the connection.

Cast appears for public direct HTTPS MP4 and WebM links without query strings.
Approve the host and confirm sharing the full URL. The receiver must be able
to access and decode it. Stop casting from Settings. Google Play services and
a compatible receiver are required. For HLS and DASH use Tracks > External
display to send video to a connected presentation display, or Tracks > Audio
language to pick an available audio track for this session.

## Language, releases and community

Load subtitles under More in the regular player. Choose source and target
languages and Translate on device. Model downloads require Wi-Fi. Original
subtitles remain available. The limit is 5,000 cues and 500,000 JSON characters.

Use Remind me on movies and episodes. Adjust the local time before scheduling.
Android controls delivery and can delay reminders. Settings lists reminders
and lets you remove them. Search loaded title discussions by author or text,
show your posts, sort by likes or refresh the current channel.

## Profile restoration and cloud deletion

Import profile backup in Settings reads a JSON export under 4 MB. Review the
counts before creating a separate adult profile without a PIN. This requires
a free slot and no child profiles. Restore includes saved and removed titles,
progress, ratings, priorities, bookmarks, segment timings and selected playback
preferences. Credentials, add-ons, sharing permissions, recent searches,
downloads and media files are excluded.

Sign in and stop both sync modes to request cloud account deletion. Confirm
the password in Android. Only an explicit service confirmation is shown as
deleted. Check email for further verification if requested. Local data stays.

## Native adaptive playback

Select an HTTPS .m3u8 or .mpd source. Media3 selects a rendition automatically.
Use Tracks > Video quality to choose an available resolution or return to Auto. Data saver
limits the height to 720p. Track options depend on the stream and device.
Use PiP to leave the app during playback. Back closes the native player.
On-demand titles save positions outside private mode. Live positions are skipped.

If the manifest requests another HTTPS host for captions, keys or media,
review the hostname and choose Allow for this video or Block. Each additional
host gets a separate decision for this playback. A refusal, a 45-second
timeout, or more than eight additional hosts blocks the request. New hosts
cannot be approved while the app is hidden or in PiP. Return to the full player
and reopen the source if necessary. Redirects, custom request headers, DRM
licensing, watch parties and offline downloads remain unsupported for these
adaptive sources.

## Background account sync

Sign in under Settings, then choose Background sync. Unmetered networks are
selected by default. Allow background sync retains the encrypted session.
Use Sync now to request an immediate merge subject to network constraints.
Android schedules work after changes and periodically, including after a normal
process exit. Battery restrictions may delay it. Force-stopping the app prevents
scheduled work until relaunch. Reopen the owning profile to import merged data.
Sign out, switch profile, enter private mode or choose Stop background sync to
remove saved credentials and cancel future jobs. Expired credentials require
a new login. Removed saves stay hidden on this profile until restored or cleared.
Open Library > Review removed titles to restore one. With both sync modes
off, sign in and review a cloud save separately before removing it.
Other devices can add it again. History and playback positions remain.

## Playback recovery and battery use

Enable Retry a failed stream once under Settings to allow one extra attempt
after a connection error. Direct streams wait for connectivity and retry
after two seconds in the foreground. Tap Retry to try the approved stream
manually from the last position. Leaving the app or the sleep timer expiring
cancels pending automatic retries. Watch parties manage playback separately.

HLS and DASH can retry one connection failure or timeout while playing in
the foreground. HTTP errors and decoding failures require a source review.
The native player stops periodic progress reports when playback stops.
Download and sync panels suspend status checks while the app is hidden.
Android background work still follows your selected network settings.

## Device diagnostics

In an adult profile outside private mode, open Settings > Show diagnostics.
The local report lists the app version, available native controls, touch input
and estimated MP4 and WebM support. It does not test individual streams or
permissions. Hide diagnostics or leave Settings to discard the report.

## Touch controls

Enable Double-tap and swipe to seek in Settings for this profile. Double-tap
the left or right side of a video to go back or forward ten seconds. Drag
horizontally to preview a time and lift to seek. The middle is reserved for
showing controls. Gestures are off by default and excluded from watch parties,
mini player and picture-in-picture. Native HLS and DASH support these gestures
for seekable on-demand videos. Live streams keep their standard controls.

## Sleep timer

Choose More during regular playback or Sleep during adaptive playback.
Choose 15, 30 or 60 minutes. Regular playback also supports End of video
and skips autoplay with a timer set. Torrent playback stops at expiry.
Timers apply to the current player only and are unavailable during parties.

## Background downloads

When offline, use Open library on a failed catalog page to reach downloads.
If an already loaded source is selected for download offline, its encrypted
link waits in Library. Reconnecting with the owning profile visible allows
one attempt through normal host approval. If declined, use Resume download.
Private sessions, hidden profiles and manually paused jobs stay paused.

Tap Download on direct MP4 or WebM sources to start a transfer or queue another
title. Library shows the active transfer and the waiting list. Use Move up next
to prioritize an episode or Remove from queue to forget it. Only one transfer
runs at a time. Completing or cancelling the active item advances the queue.
A failed or paused item holds its place. The owning profile must be visible to
start the next transfer and confirm host access. Queued links are encrypted.

In Settings > Download limit, enter a positive amount, choose MiB or GiB and
tap Save limit. For example, enter 750 MiB or 3.5 GiB. Both comma and period
decimal separators work. Existing limits carry over. Remove limit clears the
profile budget. Each new or resumed transfer checks completed files plus the
full size of the incoming video. Lowering the limit preserves existing files
and active transfers. A separate device reserve keeps 256 MiB free.

A foreground service keeps
working after you leave the screen. Open Library to check progress or pause.
After pausing, choose Resume or Cancel to discard the incomplete file. A failed
transfer offers Retry. Switching profiles or entering private mode pauses the
transfer. Enable **Settings > Recover interrupted downloads** to request fresh
host approval on return to the owning profile after Android ends the process.
The setting defaults to off. Declined requests, manual pauses and failed
downloads require Resume or Retry in Library. Download recovery does not restore host approval.
A strong ETag and matching byte range allow resuming. A full server
response restarts from zero.

For new direct downloads whose links expire, choose Refresh link in Library.
Settings > Refresh expired download links allows one automatic attempt per
download while the profile is active. This is off by default. Only the original
enabled provider can supply the replacement, and exactly one direct source
must match the original HTTPS host and path with a changed query. Existing
host approvals still apply. Older jobs and ambiguous matches may require
cancelling the download and choosing a fresh source.
Completed files are registered when the owning adult profile is active, even outside Library.

## Automatic cleanup

In Settings, choose 1 to 365 days under Automatic cleanup and tap Enable cleanup.
The default is off. Only videos that reach the end during offline playback
in this adult profile after enabling cleanup are scheduled. Cloud history and
marking a title watched do not schedule files. When you next open Library
after the deadline, the app removes eligible files from this device.
Private sessions, kids profiles, shared videos and active playback are excluded.

Choose Keep download before the deadline to cancel a scheduled removal.
Replaying an offline video cancels its previous schedule. Finishing it starts
a new countdown. Changing the period, disabling cleanup or clearing history
cancels all pending cleanup dates for this profile.

## Stable updates

In adult profiles outside private mode, Settings > Check for updates contacts
the public GitHub Releases API once per tap. Only a newer stable release with
a published APK and matching checksum filename offers a browser link. No
automatic download or installation occurs. Verify the downloaded checksum
and signing certificate as described in ../ANDROID-RELEASE.md.

## Optional sync and playback

Under Settings, sign in and choose Automatic sync for this session. It merges
saved titles and playback history every five minutes, on reconnect and when
leaving the app while the signed-in WebView is running. Android suspension may
delay it. Sign-out, private mode, profile change and process exit end consent.
Merging adds records and cannot propagate deletions. If another device
updates the library during a merge, Android fetches it again and retries once.
A second conflict ends a manual merge. Session and background sync retry
later. Removing a cloud save always requires another review after a conflict.

Enable Lower Smart Play quality when buffering to try a lower direct stream
after eight seconds without progress. Candidates must match the provider,
origin, title after stripping quality labels and active filters. Manual choices,
watch parties, downloads and torrents do not switch. This is a file change,
so it may rebuffer. HLS and DASH use the separate native player.

## Production signing

Run mobile/android/verify.ps1 first without release secrets. In a separate
trusted environment use the verified APK and its checksum. Set
CIELATA_RELEASE_KEYSTORE to an external keystore path, CIELATA_RELEASE_ALIAS
to the signing alias and CIELATA_RELEASE_CERT_SHA256 to the expected 64 hex
digits without separators. Supply CIELATA_STORE_PASS and CIELATA_KEY_PASS
through a secret manager for the signing process only. Run
mobile/android/sign-release.ps1 with the same SDK and JDK arguments.
Distribute only Cielata-Android.apk with its matching SHA256SUMS.txt from
the returned directory. A production signature cannot upgrade the development
build in place. Keep an offline backup of the production key.

## Find downloads

With multiple downloads in Library, search by title, episode name or episode
number (for example S1 E2). Choose Title A-Z for season and episode order.
Newest first restores download order. Search and sorting stay local to this
view and leave the child profile sharing list unchanged.

## Playback bookmarks

Open More during playback to bookmark the current position. Bookmarks appear
in time order. Tap a time to seek or Rename to edit its label. Saving an empty
label keeps the timestamp. Bookmarks stay on this device in the current profile
and are hidden in private sessions and child profiles.

## Source filtering
Open Sources and tap an installed provider to load its results. More → Change source opens the same controls in the player. Filter by quality, type, provider, codec, language, minimum seeders, maximum size, HDR and exclusions. Settings → Data saver hides 4K and 1080p independently of Clear filters. Results stay in provider order and load 20 at a time after filtering. Smart Play chooses among loaded playable matches. Prioritize reliable torrents is optional. Popular marks the provider's highest reported seeder count of at least ten. Last used is saved as a fingerprint per title or episode after playback starts. Private sessions skip filter and source history writes. Clear history removes those fingerprints.

External HTTPS offers open with confirmation outside the app. HTTPS .torrent links require separate host approval in addition to the profile torrent setting.

## Peer playback

Use Files in the player to browse a multi-video torrent. Common S01E02 and 1x02 names are grouped by season. Switching stops the previous transfer and uses your existing torrent approval. The picker is disabled during watch parties. Buffer statistics optionally includes peer count and upload/download rates. New Library torrent history entries keep a local info hash and file index for resume, excluding tracker URLs. They are excluded from account sync. Private sessions skip history updates. Clear watch history to remove saved progress.
Open Library and paste a public BitTorrent v1 magnet or hex info hash, or choose a .torrent file up to 2 MB. Enabled stream add-ons can also provide infoHash, fileIdx or magnet results. Choose **Allow** to remember torrent permission for the current adult profile, including private mode and future launches. Settings > Revoke torrent approval stops playback and clears this permission. Clearing profile data also clears it. Only use media you have permission to distribute. Your IP address and torrent identifier are visible to other participants. Playback uploads pieces, including while paused, and can download the full selected file. Close or stop the player to end sharing. Temporary files are cleared on shutdown or next launch after a crash.

Discovery uses DHT, ignoring embedded trackers and web seeds. For .torrent files the validated info dictionary supplies the file list without a network lookup. Magnets need peers to provide metadata. The app retries discovery after 30 and 60 seconds and offers Retry torrent after 90 seconds. A file list does not guarantee downloadable pieces. Private torrents, tracker-only swarms and v2-only links are unsupported. MP4, M4V, WebM and MKV depend on WebView codecs. Multi-file results show up to 500 choices. One session at a time, no kids profiles. The build pins libtorrent4j 2.1.0-39 and the Android Gradle plugin 9.0.1. Initial builds require access to Maven Central and Google's Android Maven repository.

Downloaded episodes offer Play next in More and at the end of playback. Only the immediately following episode in the same season qualifies. Adults can enable an eight-second autoplay countdown under Settings or More. Kids always choose manually from shared downloads. Watch parties skip this feature.

The Android app bundles a touch interface in Android System WebView. Native components handle the document picker, app-private downloads, Android Keystore, picture-in-picture and access to Cielata's existing API. The local test APK uses a separate development certificate. iOS cloud builds are paused.

## Test on a phone

1. Use Android 8 or newer with a current Android System WebView. Install the test APK from target/mobile. Updates require the same test key. Export local data before replacing a build signed with another key. Uninstalling removes local data.
2. Use **Library → Open video from device** to test a local MP4. Drag the timeline to preview local videos or downloads and release to seek. Streams show the target time only. Try seeking, subtitles, bookmarks, dialogue boost and the equalizer under **More**. Reopen the same file to test resume. Enable **Keep playing while browsing** and tap Back. Use PiP during active playback to test Android picture-in-picture.
3. Enable Cinemeta for movie and series discovery. Open a series, choose a season and mark an episode watched. Open a local file from the episode to associate progress with it. Current release dates come from the loaded catalog.
4. Under Settings, install a trusted HTTPS manifest ending in /manifest.json. The configuration is protected with a device key. Tap Sources on a movie or episode, choose a provider, and approve each host before using it. Try refusing a host first. Profile switching or restarting clears approvals. Providers and media hosts receive network requests. Use only sources you have permission to access.
5. Direct HTTPS MP4 and WebM files depend on Android codec support. Redirects, custom headers, and playlist streams are unsupported. Seekable streams need byte ranges. Downloads need a known content length and supported video MIME type. Keep the app open until complete. Find completed files in Library. Open an SRT or VTT file or select a subtitle provider under More.
6. Use the avatar to add or switch profiles. Local profiles separate preferences and history. Set a 4–8 digit PIN in Settings under Household. PINs control profile switching and cannot be recovered. They do not encrypt files. Add adult viewers and set all adult PINs before adding kids. Approve titles on their details page and share individual downloads in Library. Kids can only play shared downloads. Private sessions pause history and recent searches. They do not hide your network activity.
7. Accounts are optional. Sign-in uses the live Cielata service. Test with a dedicated account. The manual merge in Settings exchanges library metadata and playback progress with this account. Saved and watched sets are combined. Progress uses the latest timestamp. Local files, bookmarks and provider configurations stay on the phone.
8. Use Party for online invites or start a party from a title. Everyone brings their own source. Test host and guest synchronization with separate accounts. Use Explore for news, discussions, shared picks and messaging. News is an optional setting.

## Build and regression

From the Cielata Mobile root with JDK 25, Gradle 9.5.1, SDK platform 36 and Build Tools 36.0.0 installed, run

    ./mobile/android/build.ps1 -Sdk $env:ANDROID_HOME -Jdk $env:JAVA_HOME

The output is target/mobile/Cielata-Android-test.apk. Keep target/mobile/debug.jks local. The test key has a public development password and must never be used for store distribution.

For regression testing, install FFmpeg and make Playwright with Chromium available to Node, then run

    ./mobile/android/verify.ps1 -Sdk $env:ANDROID_HOME -Jdk $env:JAVA_HOME

The suite checks APK assets and signatures, Java endpoint validation, layout, catalog navigation, playback, profiles and simulated bridges. It does not exercise Android lifecycle behavior, real credentials, live watch parties or real third-party media servers.

## Remaining Windows differences

Desktop integrations remain separate. The regular player exposes audio languages only when supported by the WebView. Local clearing preserves downloaded videos and the profile name.

## iOS source

On macOS with Xcode and XcodeGen, run xcodegen generate in mobile/ios and open Cielata.xcodeproj. Native Android bridge features need iOS implementations. The private iOS repository still holds the earlier preview. It has not been updated or built by the Android work.
