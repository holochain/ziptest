# Releasing ZipTest

ZipTest is distributed as a `.webhapp` referenced by the
[weave-tool-curation](https://github.com/lightningrodlabs/weave-tool-curation)
list. A release is **UI-only**. It bundles the current UI with the *exact same*
frozen happ as every previous release on the same line. So all installs stay on
the same DNA and network.

## The 0.7.x line is a new network

DNA version 0.7.0 (Holochain 0.7.1, profiles 0.702.0) starts a new network.
Holochain 0.7.1 changed the capability-grant format, so these zomes cannot start
on a 0.7.0 conductor, and 0.7.0 and 0.7.1 conductors cannot gossip with each
other. This line cannot see data from the previous 0.6.0-dev.0 release (DNA
0.3.0-dev.0 on Holochain 0.7.0), so a group has to upgrade together. It needs
Moss 0.16.0-rc.1 or later. ZipTest has no Export/Import, so its test bunches
and streams do not carry over.

The UI `version` and `dnaVersion` both start at `0.7.0`. The curation
`versionBranch` for this line is `0.7.x`.

## Why the happ is frozen (never rebuilt)

The zome wasm embeds the builder's absolute paths (`~/.cargo/...` and source
paths via the HDK macros). That makes the happ **non-reproducible** on a
different machine, user or CI runner. A rebuild produces a different DNA hash,
which means a different network. The happ is built once and those exact bytes are reused
forever.

The canonical bytes live as the `happ-v<dnaVersion>` GitHub release. The tag is
in `.happ-version`. Their sha256 is in `.happ-sha256`, and both
`scripts/release-happ.sh` and the release workflow check it.

> ⚠️ Do **not** release by uploading the output of `npm run package`. That
> rebuilds the happ locally (your paths → wrong DNA → a forked network).
> Releases must go through the tag-triggered workflow below.

## One-time per DNA version: publish the canonical happ

```bash
nix develop --command bash -c "npm run build:happ"
nix develop --command bash scripts/release-happ.sh
```

The script verifies `workdir/ziptest.happ` against `.happ-sha256` and
creates/updates the `happ-v<dnaVersion>` release. It also accepts the URL of an
already-published `.webhapp` as its first argument, to recover the exact bytes of
a line that is already live.

Do this **before the first webhapp release of a DNA line**. The local build
can differ from `.happ-sha256` after a change of machine, a `cargo clean` or a
dependency bump. Then the script refuses and tells you what to do. That
mismatch is the tripwire that stops a silent network fork. Deliberately starting a new DNA
line means bumping `dnaVersion` in `ui/package.json`, updating `.happ-version`,
and writing the new sha into `.happ-sha256`.

## Each release: cut a webhapp

1. Bump `version` in `ui/package.json` (must be higher than the installed
   version for Moss to offer it as an upgrade).
2. Commit, then:

   ```bash
   npm run release:webhapp        # tags v<version> and pushes
   ```

3. The [`release-webhapp`](.github/workflows/release-webhapp.yaml) workflow then:
   - downloads the frozen happ from `happ-v<dnaVersion>` and checks its sha256
     against `.happ-sha256`,
   - builds the UI and packs `ziptest.webhapp` (no `--recursive`, so the happ
     is embedded verbatim and never rebuilt),
   - re-verifies the embedded happ still equals the frozen DNA,
   - prints the three curation hashes to the run summary,
   - publishes a **prerelease** GitHub release named `v<version>` with
     `ziptest.webhapp` attached. It is deliberately not a draft: draft assets
     are not served at the public `releases/download/<tag>/...` URL Moss
     fetches, so they 404.
4. Nothing is live yet. Updating the curation list below is the go-live gate.

## Update the curation list

The workflow run summary (and the release body) contains:

```json
"hashes": {
  "happSha256": "60b36e75...",      // always the frozen DNA
  "webhappSha256": "<new>",
  "uiSha256": "<new>"
}
```

Add a new `versions[]` entry for `ziptest` in the 0.16 curation list with the
new `version`, the release's `ziptest.webhapp` `url`, and these hashes. Because
`happSha256` is unchanged, Moss treats it as an in-place upgrade on the same
network. To get the hashes for a locally packed webhapp: `npm run weave-hash`.
