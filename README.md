# OpenHub

```
      .--.                         .--.
   .-(    )-.___________________.-(    )-.
  (   __   )                     (   __   )
   \_/  \_/  ╭══════╦══════╮   \_/  \_/
    )    (───╢      ║      ╟───(    (
   /      \  ╰══════╩══════╯  /      \
  '--------'                   '--------'

  OpenHub — store • share • agentically share
```

**OpenHub** is a simplified, local-first GitHub-meets-Google-Docs/Drive CLI.

It keeps the good parts of GitHub (named items, history, sharing, verifiable content) and drops the heaviness: no repos to wrangle, no PR ceremony, no server required. You get a calm "space" where you can **store** files/docs, **share** them with people, and **agentically share** them with AI agents using clean JSON envelopes.

## Why

- **Store** — put a file into your space. It's content-addressed (SHA-256) so duplicates are detected and integrity is verifiable.
- **Share** — hand someone a bundle or an envelope. Simple, explicit, local.
- **Agentically share** — emit a machine-readable share envelope (`--agent` / `--json`) that agents can consume directly, with the object path, hash, and instructions.
- **Google Docs/Drive calm** — spaces, docs, simple names, clean listings, no git jargon required.
- **OLED themes** — `oled-dark` (true black, mint/blue accents) and `oled-light` (clean paper, crisp ink).

## Install / run

No dependencies. Node.js 18+.

```bash
# run directly
node ./bin/openhub.js help

# or link it
npm link
openhub help
```

## Quick start

```bash
openhub init "My Space"
openhub put notes.md --note "Project notes"
openhub ls
openhub info notes.md
openhub share notes.md --out ./shared/
openhub get notes.md --out ./exported/
openhub log
```

## Agentic share

Agentic sharing produces a structured envelope an agent can read and act on. The envelope includes the item's metadata, a verified local object path (SHA-256), and explicit consume instructions.

```bash
# human-readable summary + JSON envelope
openhub share notes.md --agent --to "review-bot"

# pure JSON (for piping / tools)
openhub share notes.md --agent --to "review-bot" --json
```

Example envelope (shape):

```json
{
  "type": "openhub.share",
  "mode": "agent",
  "to": "review-bot",
  "item": { "name": "notes.md", "kind": "doc", "sha256": "..." },
  "local": { "objectPath": ".../.openhub/objects/<sha256>" },
  "agent": {
    "action": "consume_shared_item",
    "consume": { "command": "openhub get <id> --out ./", "verifySha256": "..." }
  }
}
```

Every share also writes an envelope to `.openhub/outbox/` so other local agents can pick it up.

## OLED themes

```bash
openhub theme dark    # oled-dark: true black, mint/blue accents
openhub theme light   # oled-light: clean paper, crisp ink
openhub logo
```

- **oled-dark** — designed for OLED screens: true black base, gentle high-contrast mint/blue.
- **oled-light** — clean "paper" look inspired by Google Docs/Drive, crisp and calm.

Theme is saved globally (`~/.openhub/config.json`) and per-space (`.openhub/config.json`).

## What's inside a space

```text
.openhub/
  config.json     # space name + theme
  index.json      # item metadata (the "drive" index)
  objects/        # content-addressed blobs (sha256)
  shares/         # share records
  outbox/         # agent/handoff envelopes
  activity.jsonl  # local activity log
```

Local-first. No server. No account. Your data stays on your machine.

## Commands

| Command | What it does |
|---|---|
| `openhub init [name]` | Create a new space |
| `openhub put <file>` | Store a file/doc |
| `openhub ls` | List items (Drive-like view) |
| `openhub info <ref>` | Show item details + shares |
| `openhub share <ref>` | Create a share (link/bundle) |
| `openhub share <ref> --agent` | Agentic share (JSON envelope) |
| `openhub publish <ref> --remote <name>` | Publish to a real remote (object + manifest) |
| `openhub sync --remote <name> --pull` | Sync/pull from a remote (sha256 verified) |
| `openhub remote add|ls|rm` | Manage remotes (file/HTTP) |
| `openhub serve --port 8787` | Run a real HTTP remote |
| `openhub get <ref> --out <path>` | Export an item (sha256 verified) |
| `openhub log` | Recent activity |
| `openhub status` | Space status |
| `openhub theme <dark|light>` | Set OLED theme |
| `openhub logo` | Show the mark |

## Design notes

- **GitHub spirit, simplified:** items, integrity, history, sharing — without repo/branch/PR overhead.
- **Google Docs/Drive feel:** spaces, clear names, calm listing, "just put it here and share it".
- **Agent-native:** `--json` everywhere, deterministic envelopes, verifiable hashes, local outbox.
- **Own your data:** content-addressed local storage, no network, no lock-in.

## License

MIT

## Real remote sync / publishing

OpenHub supports real remotes without changing the share format. A remote can be:

- **File remote** — a directory (local disk, mounted share, network drive). Real sync.
- **HTTP remote** — an OpenHub remote server (`openhub serve`). Real network transport.

```bash
# add a file remote (or an HTTP remote URL)
openhub remote add origin ./my-remote
openhub remote ls

# publish an item (uploads object + share manifest; writes a local publish record)
openhub publish notes.md --remote origin
openhub publish notes.md --remote origin --agent --to "review-bot"

# sync (push missing objects + share records + merged index)
openhub sync --remote origin --push
openhub sync --remote origin --pull

# run a real HTTP remote
openhub serve --port 8787 --host 127.0.0.1 --dir ./my-remote
# then from another space:
openhub remote add origin http://127.0.0.1:8787
openhub sync --remote origin --pull
```

**What gets synced/published:** content-addressed objects (`sha256` verified), share manifests (unchanged format), and a merged item index. Pull verifies object hashes before accepting them.

## Trust (signed manifests + consume/receipt)

```bash
openhub key init                         # local Ed25519 identity (~/.openhub/)
openhub share notes.md --agent --json    # manifest is signed (additive: signer + signature + schemaVersion)
openhub verify <share-id|envelope.json>  # verifies signature + local hash
openhub agent consume envelope.json      # verifies, imports object, writes receipt
openhub receipt <share-id> --status accepted --by "reviewer" --note "ok"
```

Share format remains backward-compatible (original fields unchanged); signing adds optional `schemaVersion`, `signer`, and `signature`.

## Version history + find/tags

```bash
openhub put notes.md                     # v1
openhub put notes.md                     # same name, changed content => v2 (history kept)
openhub history notes.md
openhub get notes.md --version 1 --out ./old/
openhub tag notes.md docs
openhub find docs
```

## Authed/encrypted remotes + conflict handling

```bash
openhub serve --port 8787 --dir ./remote --token sekrit
openhub remote add origin http://127.0.0.1:8787 --token sekrit --encrypt "passphrase"
openhub publish notes.md --remote origin
openhub sync --remote origin --pull
```

- **Auth:** `--token` (HTTP header `x-openhub-token` / Bearer). 
- **Encryption:** `--encrypt <passphrase>` encrypts objects/manifests at rest on the remote (AES-256-GCM, scrypt key). Client verifies sha256 after decrypt.
- **Conflicts:** same-name divergent edits on pull are kept as both copies (`name (conflict-<sha>)`) and recorded under `.openhub/conflicts/` (no silent overwrite).

## Visual identity assets

Terminal logo is the canonical mark. SVG exports (OLED dark + light) live in `assets/`:

```bash
openhub brand export --out ./openhub-brand
```

Assets: `openhub-logo.svg` (canonical), `openhub-logo-oled-{dark,light}.svg`, `openhub-icon-oled-{dark,light}.svg`.

## CLI ergonomics & safety

```bash
openhub doctor                 # storage integrity, broken objects, remote health
openhub completions zsh        # also: bash, fish
openhub get notes.md --out ./  # refuses overwrite unless --force
openhub remote rm origin --yes # destructive ops require confirmation
```

Flags: `--quiet`, `--json`, `--no-color`, `--force`, `--yes`. Activity log keeps verifiable hashes for actions.
