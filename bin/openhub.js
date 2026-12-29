#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const VERSION = '0.1.0';
const HUB_DIR = '.openhub';
const INDEX_FILE = 'index.json';
const CONFIG_FILE = 'config.json';
const ACTIVITY_FILE = 'activity.jsonl';

// ---------- color / theme ----------
const THEMES = {
  dark: {
    name: 'oled-dark',
    kind: 'dark',
    // OLED: true black background feel, high-contrast but gentle accents
    bg: (s) => `\x1b[48;2;0;0;0m${s}\x1b[49m`,
    fg: (s) => `\x1b[38;2;232;234;237m${s}\x1b[39m`,
    muted: (s) => `\x1b[38;2;138;143;152m${s}\x1b[39m`,
    accent: (s) => `\x1b[38;2;124;199;255m${s}\x1b[39m`,   // calm blue
    accent2: (s) => `\x1b[38;2;166;255;203m${s}\x1b[39m`,  // mint
    good: (s) => `\x1b[38;2;126;231;135m${s}\x1b[39m`,
    warn: (s) => `\x1b[38;2;255;214;102m${s}\x1b[39m`,
    bad: (s) => `\x1b[38;2;255;138;128m${s}\x1b[39m`,
    border: (s) => `\x1b[38;2;60;64;72m${s}\x1b[39m`,
    logo: (s) => `\x1b[38;2;166;255;203m${s}\x1b[39m`,
    logo2: (s) => `\x1b[38;2;124;199;255m${s}\x1b[39m`,
    chip: (s) => `\x1b[48;2;22;24;28m\x1b[38;2;200;255;230m ${s} \x1b[39m\x1b[49m`,
  },
  light: {
    name: 'oled-light',
    kind: 'light',
    // "OLED light": clean paper white, crisp ink, calm accents
    bg: (s) => s,
    fg: (s) => `\x1b[38;2;32;33;36m${s}\x1b[39m`,
    muted: (s) => `\x1b[38;2;95;99;104m${s}\x1b[39m`,
    accent: (s) => `\x1b[38;2;26;115;232m${s}\x1b[39m`,    // Google-ish blue
    accent2: (s) => `\x1b[38;2;15;157;88m${s}\x1b[39m`,    // green
    good: (s) => `\x1b[38;2;24;128;56m${s}\x1b[39m`,
    warn: (s) => `\x1b[38;2;184;134;11m${s}\x1b[39m`,
    bad: (s) => `\x1b[38;2;217;48;37m${s}\x1b[39m`,
    border: (s) => `\x1b[38;2;210;214;220m${s}\x1b[39m`,
    logo: (s) => `\x1b[38;2;15;157;88m${s}\x1b[39m`,
    logo2: (s) => `\x1b[38;2;26;115;232m${s}\x1b[39m`,
    chip: (s) => `\x1b[48;2;232;240;254m\x1b[38;2;26;75;160m ${s} \x1b[39m\x1b[49m`,
  }
};

function noColor() {
  return process.env.NO_COLOR || process.argv.includes('--no-color');
}

function loadThemeName() {
  // priority: flag, env, global config, local config, default
  const argIdx = process.argv.indexOf('--theme');
  if (argIdx !== -1 && process.argv[argIdx + 1]) return process.argv[argIdx + 1];
  if (process.env.OPENHUB_THEME) return process.env.OPENHUB_THEME;
  const local = findHubRoot(process.cwd());
  const localCfg = local ? readJsonSafe(path.join(local, HUB_DIR, CONFIG_FILE)) : null;
  if (localCfg?.theme) return localCfg.theme;
  const globalCfg = readJsonSafe(path.join(globalDir(), 'config.json'));
  if (globalCfg?.theme) return globalCfg.theme;
  return 'dark';
}

function getTheme() {
  if (noColor()) {
    const identity = (s) => s;
    return { name: 'plain', kind: 'plain', bg: identity, fg: identity, muted: identity, accent: identity, accent2: identity, good: identity, warn: identity, bad: identity, border: identity, logo: identity, logo2: identity, chip: identity };
  }
  const name = loadThemeName().toLowerCase();
  if (name === 'light' || name === 'oled-light') return THEMES.light;
  return THEMES.dark;
}

const T = getTheme();
const QUIET = process.argv.includes('--quiet');
const FORCE = process.argv.includes('--force');
const YES = process.argv.includes('--yes');

// ---------- logo ----------
function logoLines(theme = T) {
  // Two hands shaking — OLED-friendly mark.
  const L = theme.logo;
  const A = theme.logo2;
  const M = theme.muted;
  return [
    M('      .--.                         .--.'),
    L('   .-(    )-.') + M('___________________') + A('.-(    )-.'),
    L('  (   __   )') + M('                     ') + A('(   __   )'),
    L('   \\_/  \\_/') + A('  ╭══════╦══════╮  ') + L(' \\_/  \\_/'),
    A('    )    (') + A('───╢      ║      ╟───') + L('(    ('),
    A('   /      \\') + M('  ╰══════╩══════╯  ') + L('/      \\'),
    M("  '--------'                   '--------'"),
  ];
}

function wordmark(theme = T) {
  return theme.logo2('Open') + theme.logo('Hub');
}

function printLogo(theme = T) {
  if (QUIET || isJsonMode()) return;
  console.log('');
  for (const line of logoLines(theme)) console.log('  ' + line);
  console.log('');
  console.log('  ' + wordmark(theme) + theme.muted('  — store • share • agentically share'));
  console.log(theme.muted('     A simple hub. Your data. Your hands.'));
  console.log('');
}

// ---------- utils ----------
function globalDir() {
  return path.join(os.homedir(), '.openhub');
}
function ensureDir(p) { fs.mkdirSync(p, { recursive: true }); }
function readJsonSafe(p) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; }
}
function writeJson(p, v) {
  ensureDir(path.dirname(p));
  fs.writeFileSync(p, JSON.stringify(v, null, 2) + '\n');
}
function nowIso() { return new Date().toISOString(); }
function shortId(hash) { return hash.slice(0, 10); }
function isJsonMode() { return process.argv.includes('--json'); }
function qlog(...a){ if (!QUIET && !isJsonMode()) console.log(...a); }
function die(msg, code = 1) {
  if (isJsonMode()) {
    console.log(JSON.stringify({ ok: false, error: msg }, null, 2));
  } else {
    console.error(T.bad('error: ') + msg);
  }
  process.exit(code);
}
function ok(payload, humanLines) {
  if (isJsonMode()) {
    console.log(JSON.stringify({ ok: true, ...payload }, null, 2));
  } else if (!QUIET) {
    for (const l of humanLines) console.log(l);
  }
}
function sha256(buf) { return crypto.createHash('sha256').update(buf).digest('hex'); }
function randomToken(n = 16) { return crypto.randomBytes(n).toString('base64url'); }
function humanSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  const units = ['KB','MB','GB','TB'];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return (v >= 10 ? v.toFixed(1) : v.toFixed(2)) + ' ' + units[i];
}
function pad(str, n) {
  const s = String(str);
  if (s.length >= n) return s.slice(0, n - 1) + '…';
  return s + ' '.repeat(n - s.length);
}
function relativeTime(iso) {
  const d = Date.now() - new Date(iso).getTime();
  const s = Math.floor(d / 1000);
  if (s < 60) return 'just now';
  const m = Math.floor(s / 60); if (m < 60) return m + 'm ago';
  const h = Math.floor(m / 60); if (h < 24) return h + 'h ago';
  const days = Math.floor(h / 24); if (days < 30) return days + 'd ago';
  return new Date(iso).toLocaleDateString();
}

// ---------- trust: keys / signing / verify ----------
function keyPaths() {
  const dir = globalDir();
  return { dir, priv: path.join(dir, 'id_ed25519.pem'), pub: path.join(dir, 'id_ed25519.pub.pem'), meta: path.join(dir, 'identity.json') };
}
function ensureIdentity() {
  const k = keyPaths();
  if (fs.existsSync(k.priv) && fs.existsSync(k.pub)) {
    return { ...readJsonSafe(k.meta) || {}, publicKeyPem: fs.readFileSync(k.pub, 'utf8') };
  }
  ensureDir(k.dir);
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const privPem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const pubPem = publicKey.export({ type: 'spki', format: 'pem' });
  fs.writeFileSync(k.priv, privPem, { mode: 0o600 });
  fs.writeFileSync(k.pub, pubPem);
  const meta = { id: 'key_' + sha256(pubPem).slice(0, 16), createdAt: nowIso(), algo: 'ed25519' };
  writeJson(k.meta, meta);
  return { ...meta, publicKeyPem: pubPem };
}
function loadIdentity() {
  const k = keyPaths();
  if (!fs.existsSync(k.priv) || !fs.existsSync(k.pub)) return null;
  return { ...(readJsonSafe(k.meta) || {}), publicKeyPem: fs.readFileSync(k.pub, 'utf8'), privateKeyPem: fs.readFileSync(k.priv, 'utf8') };
}
function canonicalForSigning(manifest) {
  // stable subset: exclude signature/signer to avoid circularity
  const clone = JSON.parse(JSON.stringify(manifest));
  delete clone.signature;
  delete clone.signer;
  return JSON.stringify(clone);
}
function signManifest(manifest) {
  const id = ensureIdentity();
  const priv = fs.readFileSync(keyPaths().priv, 'utf8');
  manifest.schemaVersion = manifest.schemaVersion || '1.0';
  const data = Buffer.from(canonicalForSigning(manifest));
  const sig = crypto.sign(null, data, priv).toString('base64');
  manifest.signer = { keyId: id.id, algo: 'ed25519', publicKeyPem: id.publicKeyPem };
  manifest.signature = { algo: 'ed25519', value: sig, signedAt: nowIso() };
  return manifest;
}
function verifyManifest(manifest) {
  const sig = manifest?.signature?.value;
  const pub = manifest?.signer?.publicKeyPem;
  if (!sig || !pub) return { signed: false, verified: false, reason: 'no signature' };
  try {
    const data = Buffer.from(canonicalForSigning(manifest));
    const ok = crypto.verify(null, data, pub, Buffer.from(sig, 'base64'));
    return { signed: true, verified: ok, reason: ok ? 'ok' : 'signature mismatch', keyId: manifest.signer?.keyId || null };
  } catch (e) {
    return { signed: true, verified: false, reason: e.message, keyId: manifest.signer?.keyId || null };
  }
}


function findHubRoot(start) {
  let cur = path.resolve(start);
  for (;;) {
    if (fs.existsSync(path.join(cur, HUB_DIR, INDEX_FILE))) return cur;
    const parent = path.dirname(cur);
    if (parent === cur) return null;
    cur = parent;
  }
}

function hubPaths(root) {
  const base = path.join(root, HUB_DIR);
  return {
    root,
    base,
    index: path.join(base, INDEX_FILE),
    config: path.join(base, CONFIG_FILE),
    objects: path.join(base, 'objects'),
    shares: path.join(base, 'shares'),
    outbox: path.join(base, 'outbox'),
    activity: path.join(base, ACTIVITY_FILE),
  };
}

function loadIndex(p) { return readJsonSafe(p.index) || { version: 1, items: [] }; }
function saveIndex(p, idx) { writeJson(p.index, idx); }
function loadConfig(p) { return readJsonSafe(p.config) || { theme: 'dark' }; }
function saveConfig(p, cfg) { writeJson(p.config, cfg); }
function appendActivity(p, event) {
  ensureDir(path.dirname(p.activity));
  fs.appendFileSync(p.activity, JSON.stringify({ ts: nowIso(), ...event }) + '\n');
}

function requireHub() {
  const root = findHubRoot(process.cwd());
  if (!root) die(`No OpenHub space found. Run ${T.accent('openhub init')} to create one.`);
  return hubPaths(root);
}

function resolveItem(idx, ref) {
  if (!ref) return null;
  const lower = ref.toLowerCase();
  return idx.items.find(i => i.id === ref || i.id.startsWith(ref) || i.name.toLowerCase() === lower)
    || idx.items.find(i => i.name.toLowerCase().includes(lower));
}

// ---------- commands ----------
function cmdHelp() {
  const b = (s) => T.accent(s);
  const m = (s) => T.muted(s);
  const lines = [
    '',
    '  ' + wordmark() + m(`  v${VERSION}`),
    m('  A simple, local-first hub to store, share, and agentically share.'),
    '',
    T.fg('  USAGE'),
    `    ${b('openhub')} <command> [options]`,
    '',
    T.fg('  COMMANDS'),
    `    ${b('init')} [name]              Create a new OpenHub space here`,
    `    ${b('put')} <file>               Store a file in the hub (doc/file)`,
    `    ${b('ls')}                       List everything in your space`,
    `    ${b('info')} <ref>               Show details for an item`,
    `    ${b('share')} <ref>              Create a share (human or agent)
    ${b('publish')} <ref>            Publish a share to a remote
    ${b('sync')}                     Sync objects/index with a remote
    ${b('remote')} <add|ls|rm>       Manage remotes (file/HTTP)
    ${b('serve')}                    Run a real OpenHub HTTP remote`,
    `    ${b('get')} <ref> [--out p]      Export an item back to disk`,
    `    ${b('log')}                      Show recent activity`,
    `    ${b('status')}                   Show space status`,
    `    ${b('theme')} <dark|light>       Set OLED theme`,
    `    ${b('logo')}                     Show the OpenHub mark`,
    `    ${b('help')}                     Show this help`,
    '',
    T.fg('  SHARE OPTIONS'),
    `    ${m('--agent')}                  Agentic share: emits a JSON envelope + outbox`,
    `    ${m('--to <name>')}              Label who/what the share is for`,
    `    ${m('--out <dir>')}              Also copy the shared bundle to a directory`,
    `    ${m('--json')}                   Machine-readable output`,
    '',
    T.fg('  EXAMPLES'),
    m('    openhub init "My Space"'),
    m('    openhub put notes.md --note "Project notes"'),
    m('    openhub ls'),
    m('    openhub share notes.md --agent --to "review-bot"'),
    m('    openhub share notes.md --out ./shared'),
    m('openhub remote add origin ./my-remote'),
    m('openhub publish notes.md --remote origin'),
    m('openhub sync --remote origin --pull'),
    m('openhub serve --port 8787 --dir ./my-remote'),
    m('    openhub theme dark'),
    '',
    T.fg('  THEMES'),
    `    ${T.chip('oled-dark')}  true black, calm mint/blue accents`,
    `    ${T.chip('oled-light')} clean paper, crisp ink accents`,
    '',
  ];
  console.log(lines.join('\n'));
}

function cmdLogo() { printLogo(T); }

function cmdVersion() {
  if (isJsonMode()) return ok({ version: VERSION, name: 'openhub' }, []);
  console.log('openhub ' + VERSION);
}

function cmdInit(args) {
  const name = args[0] || path.basename(process.cwd());
  const root = process.cwd();
  const p = hubPaths(root);
  if (fs.existsSync(p.index)) {
    if (isJsonMode()) return ok({ alreadyInitialized: true, root, name: loadConfig(p).name }, []);
    console.log(T.warn('already initialized: ') + T.muted(root));
    console.log(T.muted('  space: ') + T.fg(loadConfig(p).name || name));
    return;
  }
  ensureDir(p.objects);
  ensureDir(p.shares);
  ensureDir(p.outbox);
  const config = { version: 1, name, theme: loadThemeName(), createdAt: nowIso() };
  const index = { version: 1, items: [] };
  saveConfig(p, config);
  saveIndex(p, index);
  appendActivity(p, { action: 'init', name, root });
  // global config remembers theme preference
  const gdir = globalDir();
  ensureDir(gdir);
  const gcfg = readJsonSafe(path.join(gdir, 'config.json')) || {};
  if (!gcfg.theme) { gcfg.theme = config.theme; writeJson(path.join(gdir, 'config.json'), gcfg); }

  if (isJsonMode()) return ok({ initialized: true, root, name, hubDir: p.base }, []);
  printLogo(T);
  console.log('  ' + T.good('✓') + ' Created OpenHub space ' + T.accent(name));
  console.log(T.muted('    root:    ') + root);
  console.log(T.muted('    storage: ') + path.relative(root, p.base) + '/');
  console.log('');
  console.log(T.muted('  Next: ') + T.accent('openhub put <file>') + T.muted('  to store something.'));
  console.log('');
}

function cmdPut(args, flags) {
  const p = requireHub();
  const file = args[0];
  if (!file) die('Usage: openhub put <file> [--name n] [--note "..."] [--tag t]');
  const abs = path.resolve(process.cwd(), file);
  if (!fs.existsSync(abs)) die(`File not found: ${file}`);
  const stat = fs.statSync(abs);
  if (stat.isDirectory()) die('Directories are not supported in v0.1. Put a file, or zip the folder first.');
  const buf = fs.readFileSync(abs);
  const hash = sha256(buf);
  const objectPath = path.join(p.objects, hash);
  if (!fs.existsSync(objectPath)) {
    ensureDir(p.objects);
    fs.writeFileSync(objectPath, buf);
  }
  const idx = loadIndex(p);
  const name = flagValue(flags, '--name') || path.basename(abs);
  const note = flagValue(flags, '--note') || '';
  const tag = flagValue(flags, '--tag');
  const tags = tag ? [tag] : [];
  // same content+name => dedup
  const same = idx.items.find(i => i.sha256 === hash && i.name === name);
  if (same) {
    same.updatedAt = nowIso();
    same.size = stat.size;
    if (note) same.note = note;
    if (tag && !same.tags.includes(tag)) same.tags.push(tag);
    saveIndex(p, idx);
    appendActivity(p, { action: 'put', id: same.id, name, sha256: hash, size: stat.size, dedup: true });
    return ok({ item: same, dedup: true }, [
      '  ' + T.good('✓') + ' Already stored (same content): ' + T.fg(name),
      T.muted('    id: ') + same.id + T.muted('  sha256: ') + shortId(hash),
    ]);
  }
  // same name, different content => new version
  const byName = idx.items.find(i => i.name.toLowerCase() === name.toLowerCase());
  if (byName) {
    byName.history = byName.history || [{ version: byName.version || 1, sha256: byName.sha256, size: byName.size, at: byName.storedAt || byName.updatedAt, note: byName.note || undefined }];
    const nextVersion = (byName.version || byName.history.length || 1) + 1;
    byName.history.push({ version: nextVersion, sha256: hash, size: stat.size, at: nowIso(), note: note || undefined });
    byName.version = nextVersion;
    byName.sha256 = hash;
    byName.size = stat.size;
    byName.updatedAt = nowIso();
    if (note) byName.note = note;
    if (tag && !byName.tags.includes(tag)) byName.tags.push(tag);
    byName.sourcePath = path.relative(p.root, abs);
    saveIndex(p, idx);
    appendActivity(p, { action: 'put-version', id: byName.id, name, sha256: hash, size: stat.size, version: nextVersion });
    if (isJsonMode()) return ok({ item: byName, version: nextVersion }, []);
    console.log('');
    console.log('  ' + T.good('✓') + ' New version stored: ' + T.fg(name) + '  ' + T.chip('v' + nextVersion));
    console.log(T.muted('    id:     ') + T.accent(byName.id));
    console.log(T.muted('    size:   ') + humanSize(stat.size));
    console.log(T.muted('    sha256: ') + shortId(hash));
    console.log(T.muted('    history: ') + byName.history.length + ' versions');
    console.log('');
    return;
  }

  const item = {
    id: shortId(hash) + '-' + randomToken(3).replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toLowerCase(),
    name,
    kind: kindFor(name),
    size: stat.size,
    sha256: hash,
    note,
    tags,
    sourcePath: path.relative(p.root, abs),
    storedAt: nowIso(),
    updatedAt: nowIso(),
    version: 1,
    history: [{ version: 1, sha256: hash, size: stat.size, at: nowIso(), note: note || undefined }],
  };
  idx.items.unshift(item);
  saveIndex(p, idx);
  appendActivity(p, { action: 'put', id: item.id, name, sha256: hash, size: stat.size, version: 1 });

  if (isJsonMode()) return ok({ item }, []);
  console.log('');
  console.log('  ' + T.good('✓') + ' Stored ' + T.fg(name) + '  ' + T.chip(item.kind));
  console.log(T.muted('    id:     ') + T.accent(item.id));
  console.log(T.muted('    size:   ') + humanSize(item.size));
  console.log(T.muted('    sha256: ') + shortId(hash));
  if (note) console.log(T.muted('    note:   ') + note);
  console.log('');
}

function kindFor(name) {
  const ext = path.extname(name).toLowerCase();
  const map = {
    '.md': 'doc', '.txt': 'doc', '.rtf': 'doc', '.doc': 'doc', '.docx': 'doc',
    '.pdf': 'pdf',
    '.png': 'image', '.jpg': 'image', '.jpeg': 'image', '.gif': 'image', '.svg': 'image', '.webp': 'image',
    '.mp4': 'video', '.mov': 'video',
    '.mp3': 'audio', '.wav': 'audio',
    '.js': 'code', '.ts': 'code', '.py': 'code', '.swift': 'code', '.go': 'code', '.rs': 'code', '.json': 'data', '.yaml': 'data', '.yml': 'data', '.csv': 'data',
    '.zip': 'archive', '.tar': 'archive', '.gz': 'archive',
  };
  return map[ext] || 'file';
}

function cmdLs() {
  const p = requireHub();
  const idx = loadIndex(p);
  const cfg = loadConfig(p);
  if (isJsonMode()) return ok({ space: cfg.name, count: idx.items.length, items: idx.items }, []);
  console.log('');
  console.log('  ' + wordmark() + T.muted(' / ') + T.fg(cfg.name || 'Space'));
  console.log(T.muted('  ' + '─'.repeat(62)));
  if (idx.items.length === 0) {
    console.log(T.muted('  Nothing here yet. Add something with: ') + T.accent('openhub put <file>'));
    console.log('');
    return;
  }
  const header = '  ' + T.muted(pad('NAME', 28) + pad('KIND', 8) + pad('SIZE', 10) + pad('UPDATED', 10) + 'ID');
  console.log(header);
  for (const item of idx.items) {
    const kind = colorKind(item.kind);
    const line = '  '
      + T.fg(pad(item.name, 28))
      + kind + ' '.repeat(Math.max(1, 8 - item.kind.length))
      + T.muted(pad(humanSize(item.size), 10))
      + T.muted(pad(relativeTime(item.updatedAt), 10))
      + T.muted(item.id);
    console.log(line);
  }
  console.log(T.muted('  ' + '─'.repeat(62)));
  console.log(T.muted(`  ${idx.items.length} item${idx.items.length === 1 ? '' : 's'}  •  local & private  •  theme: ${getTheme().name}`));
  console.log('');
}

function colorKind(kind) {
  const k = kind.toLowerCase();
  if (k === 'doc') return T.accent2(kind);
  if (k === 'code' || k === 'data') return T.accent(kind);
  if (k === 'image' || k === 'video' || k === 'audio') return T.warn(kind);
  if (k === 'archive') return T.muted(kind);
  return T.fg(kind);
}

function cmdInfo(args) {
  const p = requireHub();
  const ref = args[0];
  if (!ref) die('Usage: openhub info <id|name>');
  const idx = loadIndex(p);
  const item = resolveItem(idx, ref);
  if (!item) die(`Not found: ${ref}`);
  const shares = listSharesFor(p, item.id);
  if (isJsonMode()) return ok({ item, shares }, []);
  console.log('');
  console.log('  ' + T.fg(item.name) + '  ' + T.chip(item.kind));
  console.log(T.muted('  ' + '─'.repeat(50)));
  field('id', item.id);
  field('size', humanSize(item.size) + T.muted(` (${item.size} bytes)`));
  field('sha256', item.sha256);
  field('stored', item.storedAt);
  field('updated', item.updatedAt);
  if (item.sourcePath) field('source', item.sourcePath);
  if (item.note) field('note', item.note);
  if (item.tags && item.tags.length) field('tags', item.tags.join(', '));
  field('shares', shares.length ? String(shares.length) : T.muted('none'));
  for (const s of shares) {
    console.log(T.muted('    - ') + T.accent(s.shareId || s.id) + T.muted(` (${s.mode}) → ${s.to || 'anyone'}  ${relativeTime(s.createdAt)}`));
  }
  console.log('');
}

function field(k, v) { console.log(T.muted('  ' + pad(k + ':', 10)) + v); }

function listSharesFor(p, itemId) {
  ensureDir(p.shares);
  const files = fs.readdirSync(p.shares).filter(f => f.endsWith('.json'));
  const out = [];
  for (const f of files) {
    const s = readJsonSafe(path.join(p.shares, f));
    if (s && s.itemId === itemId) out.push(s);
  }
  return out.sort((a,b) => (a.createdAt < b.createdAt ? 1 : -1));
}

function cmdShare(args, flags) {
  const p = requireHub();
  const ref = args[0];
  if (!ref) die('Usage: openhub share <id|name> [--agent] [--to name] [--out dir]');
  const idx = loadIndex(p);
  const item = resolveItem(idx, ref);
  if (!item) die(`Not found: ${ref}`);

  const agent = flags.includes('--agent') || flagValue(flags, '--to') === 'agent';
  const to = flagValue(flags, '--to') || (agent ? 'agent' : 'anyone');
  const outDir = flagValue(flags, '--out');
  const mode = agent ? 'agent' : 'link';

  const shareId = 'sh_' + randomToken(8);
  const token = randomToken(18);
  const createdAt = nowIso();

  // Build the share manifest (the "doc" of the share)
  const handle = `openhub://share/${shareId}`;
  const manifest = {
    openhub: VERSION,
    type: 'openhub.share',
    shareId,
    handle,
    token,
    mode,
    to,
    createdAt,
    space: loadConfig(p).name || path.basename(p.root),
    item: {
      id: item.id,
      name: item.name,
      kind: item.kind,
      size: item.size,
      sha256: item.sha256,
      storedAt: item.storedAt,
      updatedAt: item.updatedAt,
      note: item.note || undefined,
      tags: item.tags && item.tags.length ? item.tags : undefined,
    },
    // local handles (honest, local-first)
    local: {
      objectPath: path.join(p.objects, item.sha256),
      hubRoot: p.root,
    },
    // agent-friendly action block
    agent: agent ? {
      action: 'consume_shared_item',
      instructions: [
        `Read the object at local.objectPath (sha256 verified).`,
        `Use item.name/kind/note as context.`,
        `Report back by writing a receipt to the outbox or calling 'openhub status --json'.`
      ],
      consume: {
        command: `openhub get ${item.id} --out ./`,
        verifySha256: item.sha256,
      }
    } : undefined,
  };

  // sign (additive; keeps share format compatible)
  signManifest(manifest);

  // write share record
  ensureDir(p.shares);
  const shareRecord = { ...manifest, itemId: item.id };
  writeJson(path.join(p.shares, shareId + '.json'), shareRecord);

  // always write an outbox envelope (useful for agents / handoffs)
  ensureDir(p.outbox);
  const envelopeName = `${shareId}-${slug(item.name)}.share.json`;
  const envelopePath = path.join(p.outbox, envelopeName);
  writeJson(envelopePath, manifest);

  // optionally copy bundle to --out
  let bundleDir = null;
  if (outDir) {
    bundleDir = path.resolve(process.cwd(), outDir);
    ensureDir(bundleDir);
    // copy the actual content with a friendly name
    const destFile = path.join(bundleDir, item.name);
    fs.copyFileSync(path.join(p.objects, item.sha256), destFile);
    writeJson(path.join(bundleDir, item.name + '.openhub-share.json'), manifest);
  }

  appendActivity(p, { action: 'share', shareId, itemId: item.id, name: item.name, mode, to, out: bundleDir || undefined });

  // Agentic share: primary output is the JSON envelope (even without --json, print it clearly)
  if (isJsonMode() || agent) {
    const payload = {
      shared: true,
      shareId,
      mode,
      to,
      envelopePath,
      bundleDir,
      manifest,
    };
    if (isJsonMode()) return ok(payload, []);
    // agent mode: human summary + JSON envelope (so an agent piping stdout gets structured data)
    console.log('');
    console.log('  ' + T.good('✓') + ' Agentic share created for ' + T.fg(item.name));
    console.log(T.muted('    share:    ') + T.accent(shareId));
    console.log(T.muted('    to:       ') + to);
    console.log(T.muted('    envelope: ') + envelopePath);
    if (bundleDir) console.log(T.muted('    bundle:   ') + bundleDir);
    console.log(T.muted('    verify:   ') + 'sha256:' + shortId(item.sha256));
    console.log('');
    console.log(T.muted('  --- agent envelope ---'));
    console.log(JSON.stringify(manifest, null, 2));
    console.log('');
    return;
  }

  // human share
  console.log('');
  console.log('  ' + T.good('✓') + ' Share ready for ' + T.fg(item.name));
  console.log(T.muted('  ' + '─'.repeat(50)));
  field('share', T.accent(shareId));
  field('handle', T.muted(handle));
  field('to', to);
  field('item', item.name + T.muted(' (' + humanSize(item.size) + ')'));
  field('verify', 'sha256:' + shortId(item.sha256));
  field('envelope', envelopePath);
  if (bundleDir) field('bundle', bundleDir);
  console.log('');
  console.log(T.muted('  Hand off the envelope or bundle. The receiver can run:'));
  console.log('    ' + T.accent(`openhub get ${item.id} --out ./`));
  console.log('');
}

function slug(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32) || 'item';
}

function cmdGet(args, flags) {
  const p = requireHub();
  const ref = args[0];
  if (!ref) die('Usage: openhub get <id|name> [--out path] [--version n]');
  const idx = loadIndex(p);
  const item = resolveItem(idx, ref);
  if (!item) die(`Not found: ${ref}`);
  const ver = flagValue(flags, '--version');
  let targetSha = item.sha256;
  let targetSize = item.size;
  let targetVersion = item.version || 1;
  if (ver) {
    const n = parseInt(ver, 10);
    const h = (item.history || []).find(v => v.version === n);
    if (!h) die(`Version v${n} not found for ${item.name}`);
    targetSha = h.sha256; targetSize = h.size; targetVersion = n;
  }
  const obj = path.join(p.objects, targetSha);
  if (!fs.existsSync(obj)) die(`Stored object missing for ${item.name} v${targetVersion} (sha256 ${targetSha}).`);

  const out = flagValue(flags, '--out');
  let dest;
  if (out) {
    const resolved = path.resolve(process.cwd(), out);
    const outLooksDir = out.endsWith('/') || out.endsWith(path.sep);
    if ((fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) || outLooksDir) {
      ensureDir(resolved);
      dest = path.join(resolved, item.name);
    } else if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
      dest = resolved; // explicit file overwrite path (we'll still de-dupe below)
    } else {
      // If parent exists as dir and out has no extension-like target, treat as file path.
      // Default: treat as file path.
      dest = resolved;
    }
  } else {
    dest = path.resolve(process.cwd(), item.name);
  }

  if (fs.existsSync(dest)) {
    if (!FORCE) die(`Destination exists: ${dest}\nUse --force to overwrite.`);
    // --force: allow overwrite (logged)
  }
  ensureDir(path.dirname(dest));
  fs.copyFileSync(obj, dest);

  // verify
  const written = sha256(fs.readFileSync(dest));
  const verified = written === targetSha;
  if (!verified) {
    try { fs.rmSync(dest, { force: true }); } catch {}
    die(`Integrity check failed after export (expected ${targetSha}, got ${written}).`);
  }
  appendActivity(p, { action: 'get', id: item.id, name: item.name, dest, verified, version: targetVersion, sha256: targetSha, force: FORCE || undefined });

  if (isJsonMode()) return ok({ item, dest, verified, version: targetVersion, sha256: targetSha }, []);
  console.log('');
  console.log('  ' + (verified ? T.good('✓') : T.bad('!')) + ' Exported ' + T.fg(item.name) + T.muted(targetVersion ? ` (v${targetVersion})` : ''));
  console.log(T.muted('    to:     ') + dest);
  console.log(T.muted('    verify: ') + (verified ? T.good('sha256 ok') : T.bad('MISMATCH')));
  console.log('');
}

function cmdLog() {
  const p = requireHub();
  if (!fs.existsSync(p.activity)) {
    if (isJsonMode()) return ok({ events: [] }, []);
    console.log(T.muted('  No activity yet.'));
    return;
  }
  const lines = fs.readFileSync(p.activity, 'utf8').trim().split('\n').filter(Boolean);
  const events = lines.map(l => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  const last = events.slice(-20).reverse();
  if (isJsonMode()) return ok({ events: last }, []);
  console.log('');
  console.log('  ' + T.fg('Recent activity'));
  console.log(T.muted('  ' + '─'.repeat(56)));
  for (const e of last) {
    const icon = e.action === 'init' ? '✦' : e.action === 'put' ? '+' : e.action === 'share' ? '↗' : e.action === 'get' ? '↓' : '•';
    const color = e.action === 'share' ? T.accent : e.action === 'put' ? T.good : T.muted;
    const name = e.name || e.space || '';
    const extra = e.mode ? T.muted(` (${e.mode} → ${e.to || ''})`) : '';
    console.log('  ' + color(icon) + ' ' + T.muted(pad(relativeTime(e.ts), 10)) + T.fg(pad(e.action, 8)) + T.muted(name) + extra);
  }
  console.log('');
}

function cmdStatus() {
  const root = findHubRoot(process.cwd());
  if (!root) {
    if (isJsonMode()) return ok({ initialized: false }, []);
    console.log('');
    console.log('  ' + wordmark() + T.muted('  not initialized here'));
    console.log(T.muted('  Run: ') + T.accent('openhub init'));
    console.log('');
    return;
  }
  const p = hubPaths(root);
  const idx = loadIndex(p);
  const cfg = loadConfig(p);
  const shareCount = fs.existsSync(p.shares) ? fs.readdirSync(p.shares).filter(f => f.endsWith('.json')).length : 0;
  const publishCount = fs.existsSync(path.join(p.base, 'publishes')) ? fs.readdirSync(path.join(p.base, 'publishes')).filter(f => f.endsWith('.json')).length : 0;
  const remotes = cfg.remotes || {};
  const totalBytes = idx.items.reduce((a, i) => a + (i.size || 0), 0);
  const payload = {
    initialized: true,
    name: cfg.name,
    root,
    theme: cfg.theme || loadThemeName(),
    items: idx.items.length,
    shares: shareCount,
    publishes: publishCount,
    remotes: Object.keys(remotes).length,
    totalBytes,
    version: VERSION,
  };
  if (isJsonMode()) return ok(payload, []);
  console.log('');
  console.log('  ' + wordmark() + T.muted('  status'));
  console.log(T.muted('  ' + '─'.repeat(50)));
  field('space', T.fg(cfg.name || path.basename(root)));
  field('root', root);
  field('items', String(idx.items.length));
  field('shares', String(shareCount));
  field('publishes', String(publishCount));
  field('remotes', String(Object.keys(remotes).length));
  field('storage', humanSize(totalBytes) + T.muted(' (content-addressed)'));
  field('theme', (cfg.theme || loadThemeName()));
  field('version', VERSION);
  console.log('');
  console.log(T.muted('  Your hub is local, private, and agent-ready.'));
  console.log('');
}

function cmdTheme(args) {
  const choice = (args[0] === 'set' ? args[1] : args[0] || '').toLowerCase();
  if (!choice || !['dark', 'light', 'oled-dark', 'oled-light'].includes(choice)) {
    if (isJsonMode()) return ok({ theme: loadThemeName(), available: ['dark', 'light'] }, []);
    console.log('');
    console.log('  ' + T.fg('Theme'));
    console.log(T.muted('  current: ') + T.accent(loadThemeName()));
    console.log(T.muted('  available: ') + T.chip('dark') + '  ' + T.chip('light'));
    console.log(T.muted('  set: ') + T.accent('openhub theme dark') + T.muted('  or  ') + T.accent('openhub theme light'));
    console.log('');
    return;
  }
  const normalized = choice.startsWith('oled-') ? choice.replace('oled-', '') : choice;
  // save globally
  const gdir = globalDir();
  ensureDir(gdir);
  const gcfg = readJsonSafe(path.join(gdir, 'config.json')) || {};
  gcfg.theme = normalized;
  gcfg.updatedAt = nowIso();
  writeJson(path.join(gdir, 'config.json'), gcfg);
  // save locally if in hub
  const root = findHubRoot(process.cwd());
  if (root) {
    const p = hubPaths(root);
    const cfg = loadConfig(p);
    cfg.theme = normalized;
    saveConfig(p, cfg);
  }
  const newTheme = THEMES[normalized] || THEMES.dark;
  if (isJsonMode()) return ok({ theme: normalized, oled: true, scope: root ? 'local+global' : 'global' }, []);
  console.log('');
  console.log('  ' + newTheme.good('✓') + ' Theme set to ' + newTheme.chip('oled-' + normalized));
  if (normalized === 'dark') {
    console.log(newTheme.muted('    True black background, mint/blue accents — easy on OLED.'));
  } else {
    console.log(newTheme.muted('    Clean paper white, crisp ink accents — bright and calm.'));
  }
  console.log('');
}

function flagValue(args, name) {
  const i = args.indexOf(name);
  if (i === -1) return null;
  return args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : null;
}
function hasFlag(args, name) { return args.includes(name); }

// ---------- history / find / tags ----------
function cmdHistory(args) {
  const p = requireHub();
  const ref = args[0];
  if (!ref) die('Usage: openhub history <id|name>');
  const idx = loadIndex(p);
  const item = resolveItem(idx, ref);
  if (!item) die(`Not found: ${ref}`);
  const hist = item.history && item.history.length ? item.history : [{ version: item.version || 1, sha256: item.sha256, size: item.size, at: item.updatedAt, note: item.note }];
  if (isJsonMode()) return ok({ item: { id: item.id, name: item.name }, versions: hist }, []);
  console.log('');
  console.log('  ' + T.fg('History') + T.muted(' — ') + T.fg(item.name));
  console.log(T.muted('  ' + '─'.repeat(56)));
  for (const v of [...hist].reverse()) {
    const marker = v.version === (item.version || hist.length) ? T.good('*') : T.muted('•');
    console.log(`  ${marker} ${T.accent('v' + v.version)}  ${T.muted(shortId(v.sha256))}  ${T.muted(humanSize(v.size || 0))}  ${T.muted(relativeTime(v.at || item.updatedAt))}${v.note ? T.muted('  ' + v.note) : ''}${v.action ? T.muted('  ('+v.action+')') : ''}`);
  }
  console.log('');
}

function cmdFind(args) {
  const p = requireHub();
  const q = (args.join(' ') || '').toLowerCase().trim();
  if (!q) die('Usage: openhub find <query>  (matches name, note, tags)');
  const idx = loadIndex(p);
  const hits = idx.items.filter(i => {
    const hay = [i.name, i.note || '', ...(i.tags||[]), i.kind || ''].join(' ').toLowerCase();
    return hay.includes(q);
  });
  if (isJsonMode()) return ok({ query: q, count: hits.length, items: hits }, []);
  console.log('');
  console.log('  ' + T.fg('Find') + T.muted(` — "${q}" (${hits.length})`));
  console.log(T.muted('  ' + '─'.repeat(56)));
  for (const item of hits) {
    console.log('  ' + T.fg(pad(item.name, 28)) + colorKind(item.kind) + ' '.repeat(Math.max(1,8-item.kind.length)) + T.muted(pad(relativeTime(item.updatedAt),10)) + T.muted(item.id));
  }
  if (!hits.length) console.log(T.muted('  No matches.'));
  console.log('');
}

function cmdTag(args) {
  const p = requireHub();
  const ref = args[0];
  const tag = args[1];
  if (!ref || !tag) die('Usage: openhub tag <id|name> <tag>');
  const idx = loadIndex(p);
  const item = resolveItem(idx, ref);
  if (!item) die(`Not found: ${ref}`);
  item.tags = item.tags || [];
  if (!item.tags.includes(tag)) item.tags.push(tag);
  item.updatedAt = nowIso();
  saveIndex(p, idx);
  appendActivity(p, { action: 'tag', id: item.id, name: item.name, tag });
  if (isJsonMode()) return ok({ item }, []);
  console.log('  ' + T.good('✓') + ' Tagged ' + T.fg(item.name) + '  ' + T.chip(tag));
}

// ---------- key / verify / consume / receipt ----------

function cmdKey(args) {
  const sub = (args[0] || 'show').toLowerCase();
  if (sub === 'init') {
    const id = ensureIdentity();
    if (isJsonMode()) return ok({ identity: { keyId: id.id, algo: id.algo, createdAt: id.createdAt, publicKeyPem: id.publicKeyPem } }, []);
    console.log('');
    console.log('  ' + T.good('✓') + ' Identity key ready');
    field('key', T.accent(id.id));
    field('algo', id.algo || 'ed25519');
    field('public', keyPaths().pub);
    console.log('');
    return;
  }
  if (sub === 'show') {
    const id = loadIdentity() || ensureIdentity();
    if (isJsonMode()) return ok({ identity: { keyId: id.id, algo: id.algo, createdAt: id.createdAt, publicKeyPem: id.publicKeyPem } }, []);
    console.log('');
    console.log('  ' + T.fg('Identity'));
    field('key', T.accent(id.id));
    field('algo', id.algo || 'ed25519');
    field('created', id.createdAt || '(unknown)');
    field('public', keyPaths().pub);
    console.log('');
    return;
  }
  die('Usage: openhub key <init|show>');
}

function normalizeManifest(obj) {
  if (!obj) return null;
  if (obj.type === 'openhub.share') return obj;
  if (obj.manifest && obj.manifest.type === 'openhub.share') return obj.manifest;
  // receipt or other
  if (obj.type === 'openhub.receipt') return obj;
  return obj;
}
function loadManifestFromRef(p, ref) {
  // ref can be path to envelope/json, shareId, or share file
  const asPath = path.resolve(process.cwd(), ref);
  if (fs.existsSync(asPath)) return normalizeManifest(readJsonSafe(asPath));
  const shareFile = path.join(p.shares, ref + '.json');
  if (fs.existsSync(shareFile)) return normalizeManifest(readJsonSafe(shareFile));
  // try prefix match
  if (fs.existsSync(p.shares)) {
    const f = fs.readdirSync(p.shares).find(x => x.startsWith(ref) && x.endsWith('.json'));
    if (f) return normalizeManifest(readJsonSafe(path.join(p.shares, f)));
  }
  return null;
}

function cmdVerify(args) {
  const p = requireHub();
  const ref = args[0];
  if (!ref) die('Usage: openhub verify <share-id|envelope.json>');
  let manifest = loadManifestFromRef(p, ref);
  if (!manifest) {
    // try resolving as item name -> latest share
    const idx = loadIndex(p);
    const item = resolveItem(idx, ref);
    if (item) {
      const shares = listSharesFor(p, item.id);
      if (shares.length) manifest = shares[0];
    }
  }
  if (!manifest) die(`Share/envelope not found: ${ref}`);
  const sig = verifyManifest(manifest);
  let hashOk = null;
  if (manifest.item?.sha256) {
    const obj = path.join(p.objects, manifest.item.sha256);
    if (fs.existsSync(obj)) hashOk = sha256(fs.readFileSync(obj)) === manifest.item.sha256;
  }
  const okAll = (sig.verified === true) && (hashOk !== false);
  appendActivity(p, { action: 'verify', shareId: manifest.shareId, name: manifest.item?.name, sha256: manifest.item?.sha256, signatureOk: sig.verified, hashOk });
  if (isJsonMode()) return ok({ verified: okAll, signature: sig, hashOk, shareId: manifest.shareId, item: manifest.item }, []);
  console.log('');
  console.log('  ' + (okAll ? T.good('✓') : T.warn('!')) + ' Verify ' + T.fg(manifest.item?.name || manifest.shareId || ref));
  field('signature', sig.signed ? (sig.verified ? T.good('valid') : T.bad('INVALID')) : T.warn('unsigned'));
  if (sig.keyId) field('key', sig.keyId);
  field('hash', hashOk === null ? T.muted('object not local') : (hashOk ? T.good('ok') : T.bad('MISMATCH')));
  field('share', manifest.shareId || '(none)');
  console.log('');
}

function cmdReceipt(args, flags) {
  const p = requireHub();
  const sub = (args[0] === 'create' ? args[1] : args[0]);
  const shareRef = sub;
  if (!shareRef) die('Usage: openhub receipt <share-id> --status accepted|rejected --by <name> [--note "..."]');
  const manifest = loadManifestFromRef(p, shareRef);
  if (!manifest) die(`Share/envelope not found: ${shareRef}`);
  const status = flagValue(flags, '--status') || 'accepted';
  const by = flagValue(flags, '--by') || os.userInfo().username;
  const note = flagValue(flags, '--note') || '';
  const receipt = {
    type: 'openhub.receipt',
    schemaVersion: '1.0',
    receiptId: 'rcpt_' + randomToken(8),
    shareId: manifest.shareId,
    handle: manifest.handle,
    item: manifest.item ? { id: manifest.item.id, name: manifest.item.name, sha256: manifest.item.sha256 } : undefined,
    status,
    by,
    note: note || undefined,
    at: nowIso(),
  };
  signManifest(receipt);
  ensureDir(path.join(p.base, 'receipts'));
  const rpath = path.join(p.base, 'receipts', receipt.receiptId + '.json');
  writeJson(rpath, receipt);
  appendActivity(p, { action: 'receipt', receiptId: receipt.receiptId, shareId: manifest.shareId, status, by });
  if (isJsonMode()) return ok({ receipt, path: rpath }, []);
  console.log('');
  console.log('  ' + T.good('✓') + ' Receipt recorded');
  field('receipt', T.accent(receipt.receiptId));
  field('share', manifest.shareId || '(none)');
  field('status', status === 'accepted' ? T.good(status) : T.warn(status));
  field('by', by);
  field('file', rpath);
  console.log('');
}

async function cmdAgent(args, flags) {
  const sub = (args[0] || '').toLowerCase();
  if (sub === 'share') return cmdShare(args.slice(1), [...flags, '--agent']);
  if (sub === 'consume') return await cmdAgentConsume(args.slice(1), flags);
  // fallback: treat as agent share ref
  return cmdShare(args, [...flags, '--agent']);
}

async function cmdAgentConsume(args, flags) {
  const ref = args[0];
  if (!ref) die('Usage: openhub agent consume <envelope.json|share-id> [--out dir]');
  // find hub or create? require hub
  const p = requireHub();
  let manifest = null;
  const asPath = path.resolve(process.cwd(), ref);
  if (fs.existsSync(asPath)) manifest = normalizeManifest(readJsonSafe(asPath));
  if (!manifest) manifest = loadManifestFromRef(p, ref);
  // also try remote fetch by share id if looks like sh_
  if (!manifest && ref.startsWith('sh_')) {
    // try configured remotes
    for (const [name, r] of Object.entries(hubRemotes(p))) {
      try {
        const remote = { name, ...r };
        const m = await remoteGetJson(remote, `manifests/${ref}.json`);
        if (m) { manifest = m; break; }
      } catch {}
    }
  }
  if (!manifest || manifest.type !== 'openhub.share') die(`Not a valid OpenHub share envelope: ${ref}`);
  const sig = verifyManifest(manifest);
  const item = manifest.item;
  if (!item?.sha256 || !item?.name) die('Envelope missing item metadata.');

  // locate object: local object path, envelope local path, or remote
  let buf = null;
  const localObj = path.join(p.objects, item.sha256);
  if (fs.existsSync(localObj)) buf = fs.readFileSync(localObj);
  if (!buf && manifest.local?.objectPath && fs.existsSync(manifest.local.objectPath)) buf = fs.readFileSync(manifest.local.objectPath);
  if (!buf) {
    // try remotes
    for (const [name, r] of Object.entries(hubRemotes(p))) {
      try { const remote = { name, ...r }; const b = await remoteGetObject(remote, item.sha256); if (b) { buf = b; break; } } catch {}
    }
  }
  // allow --object <path>
  const objArg = flagValue(flags, '--object');
  if (!buf && objArg) {
    const op = path.resolve(process.cwd(), objArg);
    if (fs.existsSync(op)) buf = fs.readFileSync(op);
  }
  if (!buf) die(`Object not found locally or on remotes for sha256 ${item.sha256}. Provide --object <path> or sync first.`);

  const got = sha256(buf);
  if (got !== item.sha256) die(`Integrity check failed: expected ${item.sha256} got ${got}`);

  // import into hub (store object + index entry)
  ensureDir(p.objects);
  const objPath = path.join(p.objects, item.sha256);
  if (!fs.existsSync(objPath)) fs.writeFileSync(objPath, buf);
  const idx = loadIndex(p);
  let existing = idx.items.find(i => i.sha256 === item.sha256 && i.name === item.name);
  if (!existing) {
    existing = {
      id: item.id || (shortId(item.sha256) + '-' + randomToken(3).replace(/[^a-zA-Z0-9]/g,'').slice(0,4).toLowerCase()),
      name: item.name,
      kind: item.kind || kindFor(item.name),
      size: item.size || buf.length,
      sha256: item.sha256,
      note: item.note || '',
      tags: item.tags || [],
      sourcePath: `consumed:${manifest.shareId || 'envelope'}`,
      storedAt: nowIso(),
      updatedAt: nowIso(),
      version: 1,
      history: [{ version: 1, sha256: item.sha256, size: item.size || buf.length, at: nowIso(), action: 'consume' }],
    };
    idx.items.unshift(existing);
    saveIndex(p, idx);
  }
  // store share record locally
  ensureDir(p.shares);
  if (manifest.shareId) writeJson(path.join(p.shares, manifest.shareId + '.json'), { ...manifest, itemId: existing.id });

  // write receipt
  const receipt = {
    type: 'openhub.receipt',
    schemaVersion: '1.0',
    receiptId: 'rcpt_' + randomToken(8),
    shareId: manifest.shareId,
    handle: manifest.handle,
    item: { id: existing.id, name: existing.name, sha256: existing.sha256 },
    status: 'accepted',
    by: os.userInfo().username,
    at: nowIso(),
    verification: { signature: sig, hashOk: true },
  };
  signManifest(receipt);
  ensureDir(path.join(p.base, 'receipts'));
  const rpath = path.join(p.base, 'receipts', receipt.receiptId + '.json');
  writeJson(rpath, receipt);
  appendActivity(p, { action: 'consume', shareId: manifest.shareId, name: item.name, sha256: item.sha256, receiptId: receipt.receiptId });

  if (isJsonMode()) return ok({ consumed: true, item: existing, receipt, signature: sig }, []);
  console.log('');
  console.log('  ' + T.good('✓') + ' Consumed share: ' + T.fg(item.name));
  field('share', manifest.shareId || '(envelope)');
  field('signature', sig.signed ? (sig.verified ? T.good('valid') : T.bad('INVALID')) : T.warn('unsigned'));
  field('hash', T.good('sha256 ok'));
  field('item', existing.id);
  field('receipt', T.accent(receipt.receiptId));
  console.log('');
}

// ---------- remotes / publish / sync ----------

function hubRemotes(p) {
  const cfg = loadConfig(p);
  return cfg.remotes || {};
}
function saveRemotes(p, remotes) {
  const cfg = loadConfig(p);
  cfg.remotes = remotes;
  saveConfig(p, cfg);
}
function parseRemote(nameOrUrl) {
  // returns {type, url, root}
  if (!nameOrUrl) return null;
  if (nameOrUrl.startsWith('http://') || nameOrUrl.startsWith('https://')) {
    return { type: 'http', url: nameOrUrl.replace(/\/$/, '') };
  }
  if (nameOrUrl.startsWith('file://')) {
    const root = path.resolve(nameOrUrl.slice('file://'.length));
    return { type: 'file', url: 'file://' + root, root };
  }
  // treat as local path
  const root = path.resolve(process.cwd(), nameOrUrl);
  return { type: 'file', url: 'file://' + root, root };
}
function resolveRemote(p, nameOrUrl) {
  if (!nameOrUrl) {
    const remotes = hubRemotes(p);
    const names = Object.keys(remotes);
    if (names.length === 1) return { name: names[0], ...remotes[names[0]] };
    if (names.length === 0) die('No remote configured. Add one with: openhub remote add origin <path-or-url>');
    die('Multiple remotes configured. Specify --remote <name>.');
  }
  const remotes = hubRemotes(p);
  if (remotes[nameOrUrl]) return { name: nameOrUrl, ...remotes[nameOrUrl] };
  // allow direct url/path
  const parsed = parseRemote(nameOrUrl);
  return { name: nameOrUrl, ...parsed };
}

// ---------- encryption / auth ----------
function deriveKey(passphrase, salt) {
  return crypto.scryptSync(passphrase, salt, 32);
}
function encryptBuf(buf, passphrase) {
  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const key = deriveKey(passphrase, salt);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(buf), cipher.final()]);
  const tag = cipher.getAuthTag();
  // header: OPENHUB-ENC1 + jsonlen(4) + json + ciphertext
  const meta = Buffer.from(JSON.stringify({ v: 1, alg: 'aes-256-gcm', salt: salt.toString('base64'), iv: iv.toString('base64'), tag: tag.toString('base64') }));
  const len = Buffer.alloc(4); len.writeUInt32BE(meta.length);
  return Buffer.concat([Buffer.from('OPENHUB-ENC1\n'), len, meta, enc]);
}
function decryptBuf(buf, passphrase) {
  const prefix = Buffer.from('OPENHUB-ENC1\n');
  if (buf.length < prefix.length || !buf.subarray(0, prefix.length).equals(prefix)) return buf; // not encrypted
  const len = buf.readUInt32BE(prefix.length);
  const meta = JSON.parse(buf.subarray(prefix.length + 4, prefix.length + 4 + len).toString('utf8'));
  const enc = buf.subarray(prefix.length + 4 + len);
  const key = deriveKey(passphrase, Buffer.from(meta.salt, 'base64'));
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(meta.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(meta.tag, 'base64'));
  return Buffer.concat([decipher.update(enc), decipher.final()]);
}
function maybeEncrypt(buf, remote) {
  if (remote && remote.encrypt && remote.passphrase) return encryptBuf(buf, remote.passphrase);
  return buf;
}
function maybeDecrypt(buf, remote) {
  if (!buf) return buf;
  if (remote && remote.encrypt && remote.passphrase) return decryptBuf(buf, remote.passphrase);
  // also try to detect encrypted blob without passphrase -> error
  const prefix = Buffer.from('OPENHUB-ENC1\n');
  if (buf.length > prefix.length && buf.subarray(0,prefix.length).equals(prefix)) {
    throw new Error('Remote object is encrypted but no passphrase is configured for this remote.');
  }
  return buf;
}
function remoteHeaders(remote) {
  const h = {};
  if (remote && remote.token) h['x-openhub-token'] = remote.token;
  return h;
}

async function httpRequest(method, url, body, headers = {}) {
  const opts = { method, headers: { ...headers } };
  if (body !== undefined && body !== null) {
    opts.body = Buffer.isBuffer(body) ? body : (typeof body === 'string' ? body : JSON.stringify(body));
    if (!opts.headers['content-type']) opts.headers['content-type'] = typeof body === 'string' || Buffer.isBuffer(body) ? 'application/octet-stream' : 'application/json';
  }
  const res = await fetch(url, opts);
  const buf = Buffer.from(await res.arrayBuffer());
  let json = null;
  try { json = JSON.parse(buf.toString('utf8')); } catch {}
  return { status: res.status, ok: res.ok, buf, json, headers: res.headers };
}

function ensureRemoteLayout(root) {
  ensureDir(path.join(root, 'objects'));
  ensureDir(path.join(root, 'shares'));
  ensureDir(path.join(root, 'manifests'));
  ensureDir(path.join(root, 'publishes'));
  const idx = path.join(root, 'index.json');
  if (!fs.existsSync(idx)) writeJson(idx, { version: 1, items: [] });
}

async function remoteHasObject(remote, sha256) {
  if (remote.type === 'file') return fs.existsSync(path.join(remote.root, 'objects', sha256));
  const r = await httpRequest('HEAD', `${remote.url}/objects/${sha256}`, null, remoteHeaders(remote));
  return r.status === 200;
}
async function remotePutObject(remote, sha256, buf) {
  const payload = maybeEncrypt(buf, remote);
  if (remote.type === 'file') {
    ensureRemoteLayout(remote.root);
    const dest = path.join(remote.root, 'objects', sha256);
    if (!fs.existsSync(dest)) fs.writeFileSync(dest, payload);
    return { uploaded: true, sha256, encrypted: !!(remote.encrypt && remote.passphrase) };
  }
  const r = await httpRequest('PUT', `${remote.url}/objects/${sha256}`, payload, { 'content-type': 'application/octet-stream', ...remoteHeaders(remote) });
  if (!r.ok) throw new Error(`remote object upload failed (${r.status}): ${r.json?.error || buf.length + ' bytes'}`);
  return r.json || { ok: true };
}
async function remoteGetObject(remote, sha256) {
  let buf;
  if (remote.type === 'file') {
    const pth = path.join(remote.root, 'objects', sha256);
    if (!fs.existsSync(pth)) return null;
    buf = fs.readFileSync(pth);
  } else {
    const r = await httpRequest('GET', `${remote.url}/objects/${sha256}`, null, remoteHeaders(remote));
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`remote object fetch failed (${r.status})`);
    buf = r.buf;
  }
  return maybeDecrypt(buf, remote);
}
async function remotePutJson(remote, rel, data) {
  const body = maybeEncrypt(Buffer.from(JSON.stringify(data, null, 2)), remote);
  if (remote.type === 'file') {
    ensureRemoteLayout(remote.root);
    const pth = path.join(remote.root, rel);
    ensureDir(path.dirname(pth));
    // store encrypted remotes as .enc json? simpler: write bytes
    if (remote.encrypt && remote.passphrase) fs.writeFileSync(pth, body);
    else writeJson(pth, data);
    return { ok: true };
  }
  const r = await httpRequest('PUT', `${remote.url}/${rel.replace(/^\//,'')}`, body, { 'content-type': 'application/octet-stream', ...remoteHeaders(remote) });
  if (!r.ok) throw new Error(`remote PUT ${rel} failed (${r.status}): ${r.json?.error || 'unknown'}`);
  return r.json || { ok: true };
}
async function remoteGetJson(remote, rel) {
  if (remote.type === 'file') {
    const pth = path.join(remote.root, rel);
    if (!fs.existsSync(pth)) return null;
    const raw = fs.readFileSync(pth);
    const dec = maybeDecrypt(raw, remote);
    try { return JSON.parse(dec.toString('utf8')); } catch { return readJsonSafe(pth); }
  }
  const r = await httpRequest('GET', `${remote.url}/${rel.replace(/^\//,'')}`, null, remoteHeaders(remote));
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`remote GET ${rel} failed (${r.status})`);
  const dec = maybeDecrypt(r.buf, remote);
  try { return JSON.parse(dec.toString('utf8')); } catch { return r.json; }
}

function mergeIndexes(local, remote) {
  // merge by sha256+name identity; prefer newer updatedAt
  // conflict: same name, different sha256 on both sides -> keep both (remote as conflict copy)
  const out = { version: 1, items: [...(local.items || [])] };
  const conflicts = [];
  const key = (it) => `${it.sha256}::${it.name}`;
  const byName = (name) => out.items.find(i => i.name.toLowerCase() === name.toLowerCase());
  const map = new Map(out.items.map(it => [key(it), it]));
  for (const it of (remote.items || [])) {
    const k = key(it);
    const existing = map.get(k);
    if (existing) {
      if ((it.updatedAt || '') > (existing.updatedAt || '')) Object.assign(existing, it);
      continue;
    }
    const nameMatch = byName(it.name);
    if (nameMatch && nameMatch.sha256 !== it.sha256) {
      // conflict: diverged same name
      const conflictName = `${it.name} (conflict-${shortId(it.sha256)})`;
      const conflictItem = { ...it, name: conflictName, conflictOf: nameMatch.id, conflict: true, note: it.note || `Conflict from remote (${shortId(it.sha256)})` };
      if (!map.has(`${conflictItem.sha256}::${conflictItem.name}`) && !byName(conflictName)) {
        out.items.push(conflictItem);
        map.set(`${conflictItem.sha256}::${conflictItem.name}`, conflictItem);
        conflicts.push({ name: it.name, localSha: nameMatch.sha256, remoteSha: it.sha256, keptAs: conflictName });
      }
      continue;
    }
    out.items.push(it);
    map.set(k, it);
  }
  out.items.sort((a,b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  out.conflicts = conflicts;
  return out;
}

async function cmdRemote(args) {
  const p = requireHub();
  const sub = (args[0] || 'ls').toLowerCase();
  const remotes = hubRemotes(p);
  if (sub === 'ls' || sub === 'list') {
    const list = Object.entries(remotes).map(([name, r]) => ({ name, ...r }));
    if (isJsonMode()) return ok({ remotes: list }, []);
    console.log('');
    console.log('  ' + T.fg('Remotes'));
    console.log(T.muted('  ' + '─'.repeat(56)));
    if (!list.length) {
      console.log(T.muted('  No remotes. Add one: ') + T.accent('openhub remote add origin ./my-remote'));
    } else {
      for (const r of list) {
        console.log('  ' + T.accent(pad(r.name, 14)) + T.muted(r.type + '  ') + T.fg(r.url || r.root));
      }
    }
    console.log('');
    return;
  }
  if (sub === 'add') {
    const name = args[1];
    const url = args[2];
    if (!name || !url) die('Usage: openhub remote add <name> <path-or-url> [--token t] [--encrypt passphrase]');
    const parsed = parseRemote(url);
    const token = flagValue(process.argv, '--token') || undefined;
    const passphrase = flagValue(process.argv, '--encrypt') || undefined;
    remotes[name] = { ...parsed, addedAt: nowIso(), ...(token ? { token } : {}), ...(passphrase ? { encrypt: true, passphrase } : {}) };
    if (parsed.type === 'file') ensureRemoteLayout(parsed.root);
    saveRemotes(p, remotes);
    appendActivity(p, { action: 'remote-add', name, type: parsed.type, url: parsed.url, encrypted: !!passphrase, authed: !!token });
    return ok({ remote: { name, ...remotes[name], passphrase: passphrase ? '***' : undefined } }, [
      '',
      '  ' + T.good('✓') + ' Remote added: ' + T.accent(name),
      T.muted('    type:    ') + parsed.type,
      T.muted('    url:     ') + (parsed.url || parsed.root),
      token ? T.muted('    auth:    ') + 'token configured' : '',
      passphrase ? T.muted('    encrypt: ') + 'aes-256-gcm (passphrase stored locally)' : '',
      '',
    ].filter(Boolean));
  }
  if (sub === 'rm' || sub === 'remove') {
    const name = args[1];
    if (!name || !remotes[name]) die(`Remote not found: ${name || '(missing name)'}`);
    if (!FORCE && !YES) die(`Removing remote '${name}' requires --yes (or --force).`);
    const removed = remotes[name];
    delete remotes[name];
    saveRemotes(p, remotes);
    appendActivity(p, { action: 'remote-rm', name, url: removed.url || removed.root });
    return ok({ removed: { name, ...removed } }, ['  ' + T.good('✓') + ' Removed remote ' + T.accent(name)]);
  }
  die(`Unknown remote subcommand: ${sub} (use add|ls|rm)`);
}

function positionalArgs(args, valueFlags = ['--remote','--to','--out','--name','--note','--tag','--port','--host','--dir','--theme']) {
  const out = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--')) { if (valueFlags.includes(a)) i++; continue; }
    if (i > 0 && valueFlags.includes(args[i-1])) continue;
    out.push(a);
  }
  return out;
}

async function cmdPublish(args, flags) {
  const p = requireHub();
  const pos = positionalArgs(args);
  const ref = pos[0];
  if (!ref) die('Usage: openhub publish <id|name> [--remote name] [--agent] [--to name]');
  const idx = loadIndex(p);
  const item = resolveItem(idx, ref);
  if (!item) die(`Not found: ${ref}`);
  const remote = resolveRemote(p, flagValue(flags, '--remote'));
  if (remote.type === 'file') ensureRemoteLayout(remote.root);

  // Build share manifest (same format as share command) without changing format.
  const shareId = 'sh_' + randomToken(8);
  const token = randomToken(18);
  const createdAt = nowIso();
  const agent = flags.includes('--agent');
  const to = flagValue(flags, '--to') || (agent ? 'agent' : 'remote');
  const handle = `openhub://share/${shareId}`;
  const manifest = {
    openhub: VERSION,
    type: 'openhub.share',
    shareId,
    handle,
    token,
    mode: agent ? 'agent' : 'link',
    to,
    createdAt,
    space: loadConfig(p).name || path.basename(p.root),
    item: {
      id: item.id,
      name: item.name,
      kind: item.kind,
      size: item.size,
      sha256: item.sha256,
      storedAt: item.storedAt,
      updatedAt: item.updatedAt,
      note: item.note || undefined,
      tags: item.tags && item.tags.length ? item.tags : undefined,
    },
    local: {
      objectPath: path.join(p.objects, item.sha256),
      hubRoot: p.root,
    },
    agent: agent ? {
      action: 'consume_shared_item',
      instructions: [
        `Read the object at local.objectPath (sha256 verified).`,
        `Use item.name/kind/note as context.`,
        `Report back by writing a receipt to the outbox or calling 'openhub status --json'.`
      ],
      consume: { command: `openhub get ${item.id} --out ./`, verifySha256: item.sha256 }
    } : undefined,
  };

  // sign (additive; keeps share format compatible)
  signManifest(manifest);

  // Save local share record + outbox envelope (same as share flow)
  ensureDir(p.shares);
  const shareRecord = { ...manifest, itemId: item.id };
  writeJson(path.join(p.shares, shareId + '.json'), shareRecord);
  ensureDir(p.outbox);
  const envelopeName = `${shareId}-${slug(item.name)}.share.json`;
  const envelopePath = path.join(p.outbox, envelopeName);
  writeJson(envelopePath, manifest);

  // Upload object + manifest to remote
  const objBuf = fs.readFileSync(path.join(p.objects, item.sha256));
  const objHash = sha256(objBuf);
  if (objHash !== item.sha256) die(`Local object integrity check failed for ${item.name}`);
  await remotePutObject(remote, item.sha256, objBuf);
  await remotePutJson(remote, `manifests/${shareId}.json`, manifest);
  await remotePutJson(remote, `shares/${shareId}.json`, shareRecord);

  // Update remote index
  const remoteIndex = (await remoteGetJson(remote, 'index.json')) || { version: 1, items: [] };
  const mergedRemote = mergeIndexes(remoteIndex, { version: 1, items: [item] }); delete mergedRemote.conflicts;
  await remotePutJson(remote, 'index.json', mergedRemote);
  // update share index for HTTP pull
  const remoteShareIndex = (await remoteGetJson(remote, 'shares/_index.json')) || { version: 1, files: [] };
  const shareFile = `${shareId}.json`;
  if (!remoteShareIndex.files.includes(shareFile)) remoteShareIndex.files.push(shareFile);
  await remotePutJson(remote, 'shares/_index.json', remoteShareIndex);

  // Publish record (local)
  ensureDir(path.join(p.base, 'publishes'));
  const publishRecord = {
    type: 'openhub.publish',
    publishId: 'pub_' + randomToken(8),
    shareId,
    handle,
    remote: { name: remote.name, type: remote.type, url: remote.url || remote.root },
    item: { id: item.id, name: item.name, sha256: item.sha256, size: item.size },
    publishedAt: createdAt,
    envelopePath,
  };
  writeJson(path.join(p.base, 'publishes', publishRecord.publishId + '.json'), publishRecord);
  appendActivity(p, { action: 'publish', publishId: publishRecord.publishId, shareId, itemId: item.id, name: item.name, remote: remote.name, type: remote.type });

  if (isJsonMode()) return ok({ published: true, publish: publishRecord, manifest }, []);
  console.log('');
  console.log('  ' + T.good('✓') + ' Published ' + T.fg(item.name) + '  ' + T.muted('→') + ' ' + T.accent(remote.name || remote.url));
  console.log(T.muted('  ' + '─'.repeat(56)));
  field('publish', T.accent(publishRecord.publishId));
  field('share', T.accent(shareId));
  field('handle', T.muted(handle));
  field('remote', (remote.name || '') + T.muted(remote.name ? ` (${remote.type})` : '') + (remote.url ? T.muted(' ' + remote.url) : ''));
  field('verify', 'sha256:' + shortId(item.sha256));
  field('envelope', envelopePath);
  console.log('');
  console.log(T.muted('  Remote now has the object + share manifest. Pull/sync from another space:'));
  console.log('    ' + T.accent(`openhub sync --remote ${remote.name || remote.url} --pull`));
  console.log('');
}

async function cmdSync(args, flags) {
  const p = requireHub();
  const remote = resolveRemote(p, flagValue(flags, '--remote'));
  if (remote.type === 'file') ensureRemoteLayout(remote.root);
  const mode = flags.includes('--pull') ? 'pull' : 'push';
  const idx = loadIndex(p);
  let pushedShares = 0, pulledShares = 0, objectsPushed = 0, objectsPulled = 0;

  if (mode === 'push') {
    for (const item of idx.items) {
      const objPath = path.join(p.objects, item.sha256);
      if (!fs.existsSync(objPath)) continue;
      const exists = await remoteHasObject(remote, item.sha256);
      if (!exists) {
        await remotePutObject(remote, item.sha256, fs.readFileSync(objPath));
        objectsPushed++;
      }
    }
    ensureDir(p.shares);
    for (const f of fs.readdirSync(p.shares).filter(x => x.endsWith('.json'))) {
      const rec = readJsonSafe(path.join(p.shares, f));
      if (!rec) continue;
      await remotePutJson(remote, `shares/${f}`, rec);
      if (rec.shareId) await remotePutJson(remote, `manifests/${rec.shareId}.json`, { ...rec });
      pushedShares++;
    }
    // share index for HTTP remotes (no dir listing)
    const shareFiles = fs.existsSync(p.shares) ? fs.readdirSync(p.shares).filter(x => x.endsWith('.json')) : [];
    await remotePutJson(remote, 'shares/_index.json', { version: 1, files: shareFiles });
    const remoteIndex = (await remoteGetJson(remote, 'index.json')) || { version: 1, items: [] };
    await remotePutJson(remote, 'index.json', mergeIndexes(remoteIndex, idx));
    appendActivity(p, { action: 'sync-push', remote: remote.name, objectsPushed, sharesPushed: pushedShares });
    if (isJsonMode()) return ok({ synced: true, mode: 'push', remote: remote.name || remote.url, objectsPushed, sharesPushed: pushedShares }, []);
    console.log('');
    console.log('  ' + T.good('✓') + ' Sync pushed to ' + T.accent(remote.name || remote.url));
    field('objects', String(objectsPushed) + T.muted(' uploaded (missing only)'));
    field('shares', String(pushedShares) + T.muted(' synced'));
    field('remote', remote.url || remote.root || remote.name);
    console.log('');
    return;
  }

  // pull
  const remoteIndex = (await remoteGetJson(remote, 'index.json')) || { version: 1, items: [] };
  for (const item of (remoteIndex.items || [])) {
    const localObj = path.join(p.objects, item.sha256);
    if (!fs.existsSync(localObj)) {
      const buf = await remoteGetObject(remote, item.sha256);
      if (buf) {
        ensureDir(p.objects);
        fs.writeFileSync(localObj, buf);
        const got = sha256(buf);
        if (got !== item.sha256) { fs.rmSync(localObj, { force: true }); throw new Error(`Integrity check failed pulling ${item.name}: expected ${item.sha256} got ${got}`); }
        objectsPulled++;
      }
    }
  }
  if (remote.type === 'file') {
    const rshares = path.join(remote.root, 'shares');
    if (fs.existsSync(rshares)) {
      for (const f of fs.readdirSync(rshares).filter(x => x.endsWith('.json'))) {
        const rec = readJsonSafe(path.join(rshares, f));
        if (!rec) continue;
        ensureDir(p.shares);
        const dest = path.join(p.shares, f);
        if (!fs.existsSync(dest)) { writeJson(dest, rec); pulledShares++; }
      }
    }
  } else {
    const shareIndex = await remoteGetJson(remote, 'shares/_index.json');
    const files = (shareIndex && shareIndex.files) || [];
    for (const f of files) {
      if (!f.endsWith('.json')) continue;
      const rec = await remoteGetJson(remote, `shares/${f}`);
      if (!rec) continue;
      ensureDir(p.shares);
      const dest = path.join(p.shares, f);
      if (!fs.existsSync(dest)) { writeJson(dest, rec); pulledShares++; }
    }
  }
  const merged = mergeIndexes(idx, remoteIndex);
  const conflicts = merged.conflicts || [];
  delete merged.conflicts;
  saveIndex(p, merged);
  if (conflicts.length) {
    ensureDir(path.join(p.base, 'conflicts'));
    writeJson(path.join(p.base, 'conflicts', `sync-${Date.now()}.json`), { at: nowIso(), remote: remote.name || remote.url, conflicts });
  }
  appendActivity(p, { action: 'sync-pull', remote: remote.name, objectsPulled, sharesPulled: pulledShares, items: merged.items.length, conflicts: conflicts.length });
  if (isJsonMode()) return ok({ synced: true, mode: 'pull', remote: remote.name || remote.url, objectsPulled, sharesPulled: pulledShares, items: merged.items.length, conflicts }, []);
  console.log('');
  console.log('  ' + T.good('✓') + ' Sync pulled from ' + T.accent(remote.name || remote.url));
  field('objects', String(objectsPulled) + T.muted(' downloaded (verified)'));
  field('shares', String(pulledShares) + T.muted(' new share records'));
  field('items', String(merged.items.length) + T.muted(' in local index'));
  if (conflicts.length) {
    field('conflicts', T.warn(String(conflicts.length) + ' (kept both copies)'));
    for (const c of conflicts) console.log(T.muted('    - ') + c.name + T.muted(' -> ') + c.keptAs);
  }
  console.log('');
}

async function cmdServe(args, flags) {
  const http = await import('node:http');
  const port = parseInt(flagValue(flags, '--port') || '8787', 10);
  const host = flagValue(flags, '--host') || '127.0.0.1';
  const dirFlag = flagValue(flags, '--dir');
  const serveToken = flagValue(flags, '--token') || process.env.OPENHUB_REMOTE_TOKEN || null;
  let root;
  if (dirFlag) root = path.resolve(process.cwd(), dirFlag);
  else {
    const hubRoot = findHubRoot(process.cwd());
    root = hubRoot ? path.join(hubPaths(hubRoot).base, 'remote-store') : path.resolve(process.cwd(), 'openhub-remote');
  }
  ensureRemoteLayout(root);

  const server = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url, `http://${host}:${port}`);
      const pth = decodeURIComponent(u.pathname);
      const send = (code, body, headers = {}) => {
        const buf = Buffer.isBuffer(body) ? body : (typeof body === 'string' ? Buffer.from(body) : Buffer.from(JSON.stringify(body)));
        res.writeHead(code, { 'content-type': headers['content-type'] || (typeof body === 'object' && !Buffer.isBuffer(body) ? 'application/json' : 'text/plain'), 'content-length': buf.length, ...headers });
        res.end(buf);
      };
      const readBody = () => new Promise((resolve, reject) => { const chunks=[]; req.on('data',c=>chunks.push(c)); req.on('end',()=>resolve(Buffer.concat(chunks))); req.on('error',reject); });

      if (req.method === 'GET' && (pth === '/health' || pth === '/')) {
        const index = readJsonSafe(path.join(root, 'index.json')) || { items: [] };
        return send(200, { ok: true, name: 'openhub-remote', version: VERSION, root, items: (index.items||[]).length, authed: !!serveToken });
      }
      if (serveToken) {
        const got = req.headers['x-openhub-token'] || (req.headers['authorization'] || '').replace(/^Bearer\s+/i,'');
        if (got !== serveToken) return send(401, { ok: false, error: 'unauthorized' });
      }

      const objMatch = pth.match(/^\/objects\/([a-f0-9]{64})$/);
      if (objMatch) {
        const sha = objMatch[1];
        const file = path.join(root, 'objects', sha);
        if (req.method === 'HEAD') return send(fs.existsSync(file) ? 200 : 404, fs.existsSync(file) ? 'ok' : 'not found');
        if (req.method === 'GET') {
          if (!fs.existsSync(file)) return send(404, { ok: false, error: 'not found' });
          return send(200, fs.readFileSync(file), { 'content-type': 'application/octet-stream' });
        }
        if (req.method === 'PUT') {
          const body = await readBody();
          const encPrefix = Buffer.from('OPENHUB-ENC1\n');
          const isEncrypted = body.length > encPrefix.length && body.subarray(0, encPrefix.length).equals(encPrefix);
          if (!isEncrypted) {
            const got = sha256(body);
            if (got !== sha) return send(400, { ok: false, error: `sha256 mismatch: expected ${sha} got ${got}` });
          }
          ensureDir(path.dirname(file));
          if (!fs.existsSync(file)) fs.writeFileSync(file, body);
          return send(200, { ok: true, sha256: sha, size: body.length, encrypted: isEncrypted });
        }
      }

      const jsonMatch = pth.match(/^\/(index\.json|shares\/[A-Za-z0-9._-]+|manifests\/[A-Za-z0-9._-]+|publishes\/[A-Za-z0-9._-]+)$/);
      if (jsonMatch) {
        const rel = jsonMatch[1];
        const file = path.join(root, rel);
        if (req.method === 'GET') {
          if (!fs.existsSync(file)) return send(404, { ok: false, error: 'not found' });
          return send(200, fs.readFileSync(file), { 'content-type': 'application/octet-stream' });
        }
        if (req.method === 'PUT') {
          const body = await readBody();
          ensureDir(path.dirname(file));
          // store raw bytes (supports both plain JSON and encrypted blobs)
          fs.writeFileSync(file, body);
          // validate it's either encrypted or JSON
          const prefix = Buffer.from('OPENHUB-ENC1\n');
          if (!(body.length > prefix.length && body.subarray(0,prefix.length).equals(prefix))) {
            try { JSON.parse(body.toString('utf8')); } catch { return send(400, { ok: false, error: 'invalid json' }); }
          }
          return send(200, { ok: true, path: rel });
        }
      }
      return send(404, { ok: false, error: 'not found', path: pth });
    } catch (err) {
      res.writeHead(500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ ok: false, error: err.message }));
    }
  });

  await new Promise((resolve) => server.listen(port, host, resolve));
  const url = `http://${host}:${port}`;
  if (isJsonMode()) console.log(JSON.stringify({ ok: true, serving: true, url, root, version: VERSION }, null, 2));
  else {
    console.log('');
    console.log('  ' + T.good('●') + ' OpenHub remote serving');
    console.log(T.muted('  ' + '─'.repeat(56)));
    field('url', T.accent(url));
    field('root', root);
    field('health', url + '/health');
    field('auth', serveToken ? T.good('token required') : T.muted('none (local only)'));
    console.log('');
    console.log(T.muted('  Add it from another space:'));
    console.log('    ' + T.accent(`openhub remote add origin ${url}${serveToken ? ' --token <token>' : ''}`));
    console.log(T.muted('  Press Ctrl+C to stop.'));
    console.log('');
  }
  await new Promise(() => {});
}

function cmdBrand(args, flags) {
  const sub = (args[0] || 'export').toLowerCase();
  if (sub !== 'export') die('Usage: openhub brand export [--out dir]');
  const out = flagValue(flags, '--out') || path.resolve(process.cwd(), 'openhub-brand');
  ensureDir(out);
  // package assets live relative to this script
  const pkgAssets = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets');
  const files = [
    'openhub-logo-oled-dark.svg',
    'openhub-logo-oled-light.svg',
    'openhub-icon-oled-dark.svg',
    'openhub-icon-oled-light.svg',
    'openhub-logo-oled-dark.png',
    'openhub-logo-oled-light.png',
    'openhub-icon-oled-dark.png',
    'openhub-icon-oled-light.png',
  ];
  const copied = [];
  for (const f of files) {
    const src = path.join(pkgAssets, f);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(out, f));
      copied.push(f);
    }
  }
  if (isJsonMode()) return ok({ exported: true, out, files: copied }, []);
  console.log('');
  console.log('  ' + T.good('✓') + ' Brand assets exported');
  field('out', out);
  for (const f of copied) console.log(T.muted('    - ') + f);
  console.log('');
}

async function cmdDoctor(args, flags) {
  const root = findHubRoot(process.cwd());
  const report = { ok: true, checks: [], version: VERSION };
  const add = (name, okv, detail, extra={}) => { report.checks.push({ name, ok: okv, detail, ...extra }); if (!okv) report.ok = false; };

  // node/version
  add('node', true, process.version);

  // hub
  if (!root) {
    add('hub', false, 'No OpenHub space found in current directory tree.');
    if (isJsonMode()) return ok(report, []);
    console.log(''); console.log('  ' + T.fg('OpenHub doctor')); console.log(T.muted('  ' + '─'.repeat(56)));
    for (const c of report.checks) console.log('  ' + (c.ok ? T.good('✓') : T.bad('✗')) + ' ' + pad(c.name+':', 14) + c.detail);
    console.log(''); return;
  }
  const p = hubPaths(root);
  add('hub', true, root);

  const idx = loadIndex(p);
  const cfg = loadConfig(p);
  add('index', Array.isArray(idx.items), `items=${(idx.items||[]).length}`);
  add('config', !!cfg, `name=${cfg?.name || '(none)'} theme=${cfg?.theme || '(none)'}`);

  // object integrity
  let missing = 0, badHash = 0, okObjs = 0;
  for (const item of (idx.items || [])) {
    const obj = path.join(p.objects, item.sha256);
    if (!fs.existsSync(obj)) { missing++; report.checks.push({ name: 'object', ok: false, detail: `missing ${item.name} ${shortId(item.sha256)}`, id: item.id }); continue; }
    const got = sha256(fs.readFileSync(obj));
    if (got !== item.sha256) { badHash++; report.checks.push({ name: 'object', ok: false, detail: `hash mismatch ${item.name} expected ${shortId(item.sha256)} got ${shortId(got)}`, id: item.id }); }
    else okObjs++;
  }
  add('objects', missing === 0 && badHash === 0, `ok=${okObjs} missing=${missing} bad=${badHash}`, { okObjs, missing, badHash });

  // share records
  let badShares = 0;
  ensureDir(p.shares);
  for (const f of fs.readdirSync(p.shares).filter(x => x.endsWith('.json'))) {
    const rec = readJsonSafe(path.join(p.shares, f));
    if (!rec || rec.type !== 'openhub.share') { badShares++; report.checks.push({ name: 'share', ok: false, detail: `invalid share record ${f}` }); }
    else if (rec.signature) {
      const v = verifyManifest(rec);
      if (!v.verified) report.checks.push({ name: 'signature', ok: false, detail: `share ${rec.shareId} signature invalid`, shareId: rec.shareId });
    }
  }
  add('shares', badShares === 0, `files=${fs.readdirSync(p.shares).filter(x=>x.endsWith('.json')).length} invalid=${badShares}`);

  // remotes health
  const remotes = cfg.remotes || {};
  for (const [name, r] of Object.entries(remotes)) {
    const remote = { name, ...r };
    try {
      if (remote.type === 'file') {
        const exists = fs.existsSync(remote.root);
        add(`remote:${name}`, exists, exists ? `file ${remote.root}` : `missing ${remote.root}`);
      } else {
        const res = await httpRequest('GET', `${remote.url}/health`, null, remoteHeaders(remote));
        add(`remote:${name}`, res.ok, res.ok ? `http ${remote.url} (${res.json?.items ?? '?'} items)` : `http ${remote.url} status=${res.status}`);
      }
    } catch (e) {
      add(`remote:${name}`, false, `${remote.url || remote.root} ${e.message}`);
    }
  }
  if (!Object.keys(remotes).length) add('remotes', true, 'none configured');

  appendActivity(p, { action: 'doctor', ok: report.ok, missing, badHash });
  if (isJsonMode()) return ok(report, []);
  console.log('');
  console.log('  ' + wordmark() + T.muted('  doctor'));
  console.log(T.muted('  ' + '─'.repeat(56)));
  for (const c of report.checks) {
    console.log('  ' + (c.ok ? T.good('✓') : T.bad('✗')) + ' ' + T.fg(pad(c.name + ':', 16)) + T.muted(c.detail));
  }
  console.log(T.muted('  ' + '─'.repeat(56)));
  console.log('  ' + (report.ok ? T.good('Healthy') : T.bad('Issues found')) + T.muted(`  (${report.checks.filter(c=>c.ok).length}/${report.checks.length} checks ok)`));
  console.log('');
}

function cmdCompletions(args) {
  const shell = (args[0] || 'zsh').toLowerCase();
  const cmds = 'init put save add ls list info show share publish sync remote remotes serve get export log activity history find search tag key verify agent agent-share receipt receipts status theme logo doctor completions version help';
  if (shell === 'bash') {
    console.log(`_openhub(){ COMPREPLY=( $(compgen -W "${cmds} --json --quiet --force --yes --no-color --agent --remote --out --version --token --encrypt --to --name --note --tag --port --host --dir" -- "\${COMP_WORDS[COMP_CWORD]}") ); }; complete -F _openhub openhub`);
    return;
  }
  if (shell === 'fish') {
    const words = cmds.split(' ');
    console.log(`complete -c openhub -f`);
    for (const w of words) console.log(`complete -c openhub -n "__fish_use_subcommand" -a "${w}"`);
    console.log(`complete -c openhub -l json -d "JSON output"`);
    console.log(`complete -c openhub -l quiet -d "Quiet output"`);
    console.log(`complete -c openhub -l force -d "Allow overwrite"`);
    console.log(`complete -c openhub -l yes -d "Confirm destructive op"`);
    return;
  }
  // zsh default
  console.log(`#compdef openhub`);
  console.log(`_openhub() {`);
  console.log(`  local -a cmds; cmds=(${cmds.split(' ').map(c=>`'${c}:${c}'`).join(' ')})`);
  console.log(`  _arguments -C '1:command:->cmds' '*::arg:->args'`);
  console.log(`  case $state in`);
  console.log(`    cmds) _describe 'command' cmds ;;`);
  console.log(`    args) _values 'options' --json --quiet --force --yes --no-color --agent --remote --out --version --token --encrypt --to --name --note --tag --port --host --dir ;;`);
  console.log(`  esac`);
  console.log(`}`);
  console.log(`_openhub "$@"`);
}

async function main() {
  const argv = process.argv.slice(2);
  // extract --theme early (already handled) but keep rest
  const args = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--theme') { i++; continue; } // consumed
    if (['--json','--no-color','--quiet','--force','--yes'].includes(argv[i])) continue; // handled globally
    args.push(argv[i]);
  }
  const cmd = (args[0] || 'help').toLowerCase();
  const rest = args.slice(1);
  // collect flags for subcommands
  const flags = argv;

  switch (cmd) {
    case 'init': return cmdInit(rest);
    case 'put': case 'save': case 'add': return cmdPut(rest, flags);
    case 'ls': case 'list': return cmdLs();
    case 'info': case 'show': return cmdInfo(rest);
    case 'share': return cmdShare(rest, flags);
    case 'publish': return await cmdPublish(rest, flags);
    case 'sync': return await cmdSync(rest, flags);
    case 'remote': case 'remotes': return await cmdRemote(rest);
    case 'serve': return await cmdServe(rest, flags);
    case 'key': return cmdKey(rest);
    case 'verify': return cmdVerify(rest);
    case 'receipt': case 'receipts': return cmdReceipt(rest, flags);
    case 'agent-share': return cmdShare(rest, [...flags, '--agent']);
    case 'agent': return await cmdAgent(rest, flags);
    case 'get': case 'export': return cmdGet(rest, flags);
    case 'history': return cmdHistory(rest);
    case 'find': case 'search': return cmdFind(rest);
    case 'tag': return cmdTag(rest);
    case 'log': case 'activity': return cmdLog();
    case 'status': return cmdStatus();
    case 'theme': return cmdTheme(rest);
    case 'logo': return cmdLogo();
    case 'doctor': return await cmdDoctor(rest, flags);
    case 'completions': return cmdCompletions(rest);
    case 'brand': return cmdBrand(rest, flags);
    case 'version': case '--version': case '-v': return cmdVersion();
    case 'help': case '--help': case '-h': return cmdHelp();
    default:
      // convenience: `openhub <file>` => put
      if (fs.existsSync(path.resolve(process.cwd(), cmd))) {
        return cmdPut([cmd, ...rest], flags);
      }
      die(`Unknown command: ${cmd}\nRun ${T.accent('openhub help')} for usage.`);
  }
}

main().catch(err => {
  if (isJsonMode()) {
    console.log(JSON.stringify({ ok: false, error: err.message }, null, 2));
  } else {
    console.error(T.bad('error: ') + err.message);
  }
  process.exit(1);
});
