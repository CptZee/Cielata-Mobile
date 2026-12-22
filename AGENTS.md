# Working on Cielata Mobile

These instructions apply throughout this repository. Check for more specific
instructions in the directory you are editing.

## Start with the working tree

- Run `git status --short` and inspect existing changes in the files you need.
  Preserve unrelated edits and untracked work. Avoid repository-wide formatting.
- Keep generated builds, local tools, credentials and personal playback data
  out of patches.

## Human approval

Before EACH destructive operation, stop and get explicit human approval for
that specific action and target. State the environment, expected loss, scope
and recovery plan. This includes file deletion, overwriting unrelated work,
Git clean/reset that discards edits, force pushes, dropping or truncating data,
destructive migrations and deleting cloud resources. Prefer a read-only preview.
Prior approvals, automation and agent reviews never authorize another operation.
If approval is unavailable, skip the operation and report it.

## Version-aware documentation

At the start of every task, read the full [stack documentation registry](docs/TECH_STACK.md) and apply the relevant guidance.
Check lockfiles and runtime versions. Query the relevant documentation MCP
with public names and versions only. If coverage is missing or mismatched,
verify against the linked upstream references and exact installed source.
Never guess API signatures or send private code, credentials or user data.
Validate changes with the relevant build and tests. Report documentation
gaps and update the registry when dependencies or integrations change.

## Mobile development

- Read mobile/README.md for behavior. Start in mobile/web for shared UI,
  mobile/android/MainActivity.java for the Android bridge and mobile/ios
  for the separate Swift host. Feature-detect native methods on both platforms.
- Reuse the theme variables and controls in style.css and player.css. Align
  headings, artwork and actions to shared gutters. Let parents own gaps.
  Keep touch targets stable, focus visible and motion optional. Check narrow
  phones, landscape, safe areas, long labels and enlarged text.
- Treat provider data as untrusted. Preserve HTTPS validation, host confirmation
  and explicit, revocable per-profile torrent consent. Keep account secrets off the web bridge.
  Redact tokens, private URLs and playback details from logs and reports.
- Check profile isolation, private history, child restrictions and analytics
  consent against PRIVACY.txt. Test resume, data saver, manual source selection
  and watch party behavior when touching playback. Add regression tests.

## Review guidelines

Review every PR for introduced defects. Give the changed file, line, trigger,
impact and fix. Prioritize data loss, bridge access, consent, playback,
accessibility and build failures. Report incomplete coverage. Never approve,
merge, deploy or perform destructive actions during review.

Keep pr-ci.yml read-only. The privileged agent-review.yml reads trusted base
instructions and processes the diff as text with runner-local Ollama. Never
check out or execute PR code in that workflow.

## Verification and release

Run mobile/android/verify.ps1 as described in docs/TECH_STACK.md. Report any
skipped device tests. Keep iOS manual. Use main for tagged versions and preview
for testing. Set versionName in build.gradle, increment versionCode for updates,
and publish only the verified APK and SHA256SUMS.txt. Keep the local signing
key for upgrades. Mark development builds as prereleases. Follow ANDROID-RELEASE.md
for production signing. Never load the production key in CI or a test build.

## Hand off

- Review the diff and run `git status --short` again. Summarize what changed,
  checks run, failures and anything still unverified.
- Leave changes local unless the user requests a push, deployment or release.
  Get explicit approval before applying migrations to a live database.
