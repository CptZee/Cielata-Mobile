# Android release history

## 0.6.0-rc.2 (development build 23)

- Remember torrent approval per adult profile until revoked or cleared.
- Read public torrent file lists locally without using embedded trackers or web seeds.
- Retry peer discovery during metadata lookup and show specific timeout guidance with a retry button.

## 0.6.0-rc.1 (development build 22)

- Preserve guest playback position when a LAN host closes the video. Pause guests after five seconds without timing updates.
- Confirm Android accepted scheduled reminders before saving them in the profile.
- Recognize installed release candidates when checking for stable updates.
- Verify bilingual DASH audio switching and actual notification delivery on Android.

### Features introduced in the 0.6.0 preview

- Cast eligible direct videos, select adaptive audio tracks and play on presentation displays.
- Pair two local players for LAN watch parties and translate regular player subtitles on device.
- Schedule release reminders and filter title discussions.
- Import JSON into a new local profile and request cloud deletion with password confirmation.

## 0.5.8

- Recover direct streams at the previous position and retry eligible HLS and DASH connection failures once when enabled.
- Reduce repeated progress writes, background status checks and subtitle updates.
- Queue download requests offline and open Library from failed catalog pages.

## 0.5.7 (included in 0.5.8)

- Retry library merges once against the latest cloud revision after a conflict.
- Show queue failures accurately when requesting background sync.

## 0.5.6 (included in 0.5.8)

- Use the profile's double-tap and swipe setting for seekable on-demand HLS and DASH playback.

## 0.5.5 (included in 0.5.8)

- Enable double-tap seeking and horizontal swipe previews per profile in the regular player.
- Check device features and estimated codec support locally in Settings.

## 0.5.4 (included in 0.5.8)

- Keep removed saves out of local sync imports and review cloud removals individually.
- Set a sleep timer during regular, HLS and DASH playback.

## 0.5.3 (included in 0.5.8)

- Approve additional HLS and DASH hosts individually for the current playback.
- Choose how many days to keep finished offline videos. Cleanup is off by default.
- Review scheduled removal dates in Library and keep individual files.

## 0.5.2 (included in 0.5.8)

- Enter a custom download budget per profile in MiB or GiB. See remaining space and remove the limit at any time.
- Refresh expired direct links in place, manually or once automatically with opt-in.

## 0.5.1 (included in 0.5.8)

- Queue direct downloads, move an item up next and remove waiting items.
- Set a storage limit per profile. See separate messages for unavailable links,
  profile limits and insufficient device space.
- Check for stable Android releases on demand from Settings.

## 0.5.0

- Play same-host HLS and DASH with Media3. Choose Auto or a supported resolution.
- Opt into encrypted library sync that can run after process termination.
- Build Android APK and App Bundle outputs with Gradle. Sign outside CI.
- First production certificate. See the migration warning in README.md.

## 0.4.6 preview

Recover interrupted transfers after fresh host approval. Register completed downloads outside Library.

## 0.4.5

Background downloads, range recovery, optional session sync and direct-file quality fallback.

## 0.4.4

Search and sort offline episodes.

## 0.4.3 preview

Rename and sort bookmarks. Added Android CI and automated review.
