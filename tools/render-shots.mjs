// tools/render-shots.mjs — capture the four bounty screenshots from the
// real game in headless Chromium (DevTools protocol over a pipe), and
// report any console errors on a plain load.
//
// Prerequisites: the game served locally (node serve.ts 8931) and a
// SOCKS shim on $HOME/temporary/proxy-aurora.sock mapping *.local to
// 127.0.0.1, so the sandboxed browser can reach the local server.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOME = homedir();
const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const profile = join(HOME, 'workspace/browser/signal-shots-profile');
mkdirSync(profile, { recursive: true });
mkdirSync(join(repo, 'screenshots'), { recursive: true });

const chrome = spawn(
  '/opt/hatch/bin/hatch-chromium-sandbox',
  [
    `--hatch-sandbox-proxy=socks5:${join(HOME, 'temporary/proxy-aurora.sock')}`,
    `--user-data-dir=${profile}`,
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--window-size=1280,720',
    '--remote-debugging-pipe',
    'about:blank',
  ],
  { stdio: ['ignore', 'pipe', 'pipe', 'pipe', 'pipe'] },
);

const writeFd = chrome.stdio[3];
const readFd = chrome.stdio[4];
let buffer = Buffer.alloc(0);
let nextId = 1;
const pending = new Map();
const waiters = [];
const consoleProblems = [];

readFd.on('data', (chunk) => {
  buffer = Buffer.concat([buffer, chunk]);
  let at;
  while ((at = buffer.indexOf(0)) >= 0) {
    const raw = buffer.subarray(0, at).toString('utf8');
    buffer = buffer.subarray(at + 1);
    if (!raw) continue;
    const msg = JSON.parse(raw);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      consoleProblems.push(`exception: ${msg.params.exceptionDetails?.text ?? 'unknown'}`);
    } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      consoleProblems.push(`log: ${msg.params.entry.text}`);
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleProblems.push('console.error call');
    }
    for (let i = waiters.length - 1; i >= 0; i--) {
      if (waiters[i].method === msg.method && waiters[i].sessionId === msg.sessionId) {
        waiters[i].resolve(msg);
        waiters.splice(i, 1);
      }
    }
  }
});

function send(method, params = {}, sessionId = undefined) {
  const id = nextId++;
  const msg = { id, method, params };
  if (sessionId) msg.sessionId = sessionId;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    writeFd.write(`${JSON.stringify(msg)}\0`);
  });
}
const waitEvent = (method, sessionId) =>
  new Promise((resolve) => waiters.push({ method, sessionId, resolve }));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const targets = await send('Target.getTargets');
let targetId = targets.result.targetInfos.find((t) => t.type === 'page')?.targetId;
if (!targetId) {
  const created = await send('Target.createTarget', { url: 'about:blank' });
  targetId = created.result.targetId;
}
const attached = await send('Target.attachToTarget', { targetId, flatten: true });
const sessionId = attached.result.sessionId;
await send('Page.enable', {}, sessionId);
await send('Runtime.enable', {}, sessionId);
await send('Log.enable', {}, sessionId);
await send(
  'Emulation.setDeviceMetricsOverride',
  { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false },
  sessionId,
);

const shots = [
  ['1-cover.jpg', 'cover'],
  ['2-play.jpg', 'play'],
  ['3-upgrade.jpg', 'upgrade'],
  ['4-end.jpg', 'end'],
];
for (const [name, shot] of shots) {
  await send('Page.navigate', { url: 'about:blank' }, sessionId);
  await sleep(200);
  const loaded = waitEvent('Page.loadEventFired', sessionId);
  await send('Page.navigate', { url: `http://signal.local:8941/index.html?shot=${shot}` }, sessionId);
  await Promise.race([loaded, sleep(10000)]);
  await sleep(900);
  const info = await send(
    'Runtime.evaluate',
    {
      expression:
        "JSON.stringify({title: document.title, w: innerWidth, h: innerHeight, status: document.getElementById('status')?.textContent})",
      returnByValue: true,
    },
    sessionId,
  );
  const capture = await send(
    'Page.captureScreenshot',
    { format: 'jpeg', quality: 87, captureBeyondViewport: false },
    sessionId,
  );
  const data = capture.result?.data;
  if (!data) throw new Error(`no screenshot data for ${name}`);
  const bytes = Buffer.from(data, 'base64');
  writeFileSync(join(repo, 'screenshots', name), bytes);
  console.log(name, bytes.length, 'bytes', info.result?.result?.value ?? '');
}

// Plain load as a console-error check.
const loaded = waitEvent('Page.loadEventFired', sessionId);
await send('Page.navigate', { url: 'http://signal.local:8941/index.html' }, sessionId);
await Promise.race([loaded, sleep(10000)]);
await sleep(1200);
console.log(
  consoleProblems.length === 0
    ? 'CONSOLE: no errors'
    : `CONSOLE ERRORS:\n${consoleProblems.join('\n')}`,
);
await send('Browser.close');
await sleep(400);
chrome.kill('SIGTERM');
if (consoleProblems.length > 0) process.exit(1);
