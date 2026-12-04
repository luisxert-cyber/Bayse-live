// Load test for The BAYSE Club: how many people can use the site at once before it slows down.
//
// It pretends to be a crowd, in steps (25, 50, 100, 200 people by default), and times every page they open:
//   - visitors reading the public website,
//   - members moving around the app (Today, Train, Live, Nutrition, Community, You),
//   - members sitting in a live class with the class chat open (it checks for new messages every 3 seconds).
//
// It only ever READS. It never signs anyone up, books, cancels, posts in a chat or touches payments.
// If the site starts failing, it stops instead of pushing harder.
//
// Members need an account. By default the test makes its own throwaway one, the same way the live site test
// does on every publish: it walks the real sign-up journey with an @example.com address and a random password
// that is never stored. That account has no membership, so pages that need one show as "sent elsewhere".
// To test as a member WITH a membership, set LOAD_TEST_EMAIL and LOAD_TEST_PASSWORD (GitHub → Settings →
// Secrets) to a test member's login. Never a staff login.
//
//   node scripts/load-test.mjs
//   BASE_URL=https://www.thebayseclub.com STEPS=25,50,100,200 STEP_SECONDS=60 node scripts/load-test.mjs

import { appendFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';

const BASE = (process.env.BASE_URL || 'https://www.thebayseclub.com').replace(/\/$/, '');
const STEPS = (process.env.STEPS || '25,50,100,200').split(',').map((n) => Number(n.trim())).filter((n) => n > 0 && n <= 500);
const STEP_SECONDS = Math.min(Math.max(Number(process.env.STEP_SECONDS || 60), 5), 300);
const EMAIL = process.env.LOAD_TEST_EMAIL || '';
const PASSWORD = process.env.LOAD_TEST_PASSWORD || '';
// Of the signed-in crowd, how many are in a live class (the rest are moving around the app).
const CLASS_SHARE = Math.min(Math.max(Number(process.env.CLASS_SHARE || 0.5), 0), 1);
// A real class to sit in: "<class id>_<date>" from a live class room's address. Optional.
const SESSION = process.env.SESSION || `${randomUUID()}_${new Date().toISOString().slice(0, 10)}`;
const TIMEOUT_MS = 30_000;
const CHAT_EVERY_MS = 3_000;
// One fixed "device" for the test member, so repeat runs never count as extra devices on the account.
const DEVICE = '7f0c2b1e-5a44-4c1b-9a53-b0a5e10ad7e5';

const WEBSITE = ['/', '/pricing', '/features', '/live-classes', '/classes', '/programmes', '/the-community', '/faq', '/free-trial'];
const APP = ['/today', '/train', '/live', '/nourish', '/community', '/you', '/you/progress'];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const between = (a, b) => a + Math.random() * (b - a);

/** Signs a given test member in through the real sign-in page. */
async function signInAs(page) {
  await page.goto(`${BASE}/sign-in`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await page.fill('#email', EMAIL);
  await page.fill('#password', PASSWORD);
  await page.locator('form:has(#password) button:not([type="button"])').first().click();
  await page.waitForURL((url) => !url.pathname.endsWith('/sign-in'), { timeout: 60_000 });
}

/** Makes a throwaway member by walking the real sign-up journey (the same steps as tests/e2e/live-site.spec.ts). */
async function signUpFresh(page) {
  const at = (re) => page.waitForURL(re, { timeout: 30_000 });
  const cont = () => page.getByRole('button', { name: 'Continue' }).click();
  await page.goto(`${BASE}/start/welcome`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
  await page.getByRole('button', { name: 'Build my plan' }).click();
  await at(/\/start\/name/);
  await page.getByLabel('First name').fill('Load');
  await page.getByLabel(/display name/i).fill('Load Test');
  await page.getByLabel(/18 or over/).check();
  await cont();
  await at(/\/start\/goals/);
  await page.getByText('Develop core strength').click();
  await cont();
  await at(/\/start\/experience/);
  await page.getByText('A little').click();
  await cont();
  await at(/\/start\/sessions/);
  await cont();
  await at(/\/start\/programme/);
  await page.getByRole('button', { name: 'Start this programme' }).click();
  await at(/\/start\/health/);
  for (const group of await page.locator('[data-health-form] [role="radiogroup"]').all()) await group.getByText('No').click();
  await page.locator('input[name="consent"]').check();
  await page.locator('input[name="agree"]').check();
  await page.locator('input[name="signed_name"]').fill('Load Test');
  await page.getByRole('button', { name: 'Agree and continue' }).click();
  await at(/\/start\/account/);
  await page.locator('#email').fill(`bayse.loadtest+${Date.now()}@example.com`);
  await page.locator('#password').fill(`Lt-${randomUUID()}-9a!`);
  await page.locator('input[name="terms"]').check();
  await page.getByRole('button', { name: 'Create my account' }).click();
  await at(/\/join/);
}

/** A signed-in member's cookies: the given test member, or a throwaway one made for this run. */
async function memberCookies() {
  const { chromium } = await import('@playwright/test');
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext();
    await context.addCookies([{ name: 'bayse_device', value: EMAIL ? DEVICE : randomUUID(), url: BASE }]);
    const page = await context.newPage();
    if (EMAIL && PASSWORD) await signInAs(page); else await signUpFresh(page);
    const cookies = await context.cookies(BASE);
    return cookies.map((c) => `${c.name}=${c.value}`).join('; ');
  } finally {
    await browser.close();
  }
}

function newTally() {
  return { times: [], ok: 0, moved: 0, refused: 0, failed: 0 };
}

/** One request, timed. Redirects are not followed: a member page that sends you elsewhere is counted as "moved". */
async function hit(path, cookie, tally) {
  const started = performance.now();
  try {
    const res = await fetch(BASE + path, {
      redirect: 'manual',
      headers: { 'user-agent': 'bayse-load-test', ...(cookie ? { cookie } : {}) },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    await res.arrayBuffer();
    tally.times.push(performance.now() - started);
    if (res.status >= 200 && res.status < 300) tally.ok += 1;
    else if (res.status >= 300 && res.status < 400) tally.moved += 1;
    else if (res.status === 401 || res.status === 403) tally.refused += 1;
    else tally.failed += 1;
  } catch {
    tally.times.push(performance.now() - started);
    tally.failed += 1;
  }
}

async function visitor(until, tallies) {
  await sleep(between(0, 5000));
  while (Date.now() < until) {
    await hit(pick(WEBSITE), '', tallies.website);
    await sleep(between(4000, 12000));
  }
}

async function member(until, cookie, tallies) {
  await sleep(between(0, 5000));
  while (Date.now() < until) {
    await hit(pick(APP), cookie, tallies.app);
    await sleep(between(4000, 12000));
  }
}

async function inClass(until, cookie, tallies) {
  await sleep(between(0, CHAT_EVERY_MS));
  while (Date.now() < until) {
    const started = Date.now();
    await hit(`/api/live/chat?session=${encodeURIComponent(SESSION)}`, cookie, tallies.chat);
    await sleep(Math.max(0, CHAT_EVERY_MS - (Date.now() - started)));
  }
}

function summarise(tally) {
  const n = tally.times.length;
  if (!n) return null;
  const sorted = tally.times.slice().sort((a, b) => a - b);
  const at = (p) => sorted[Math.min(n - 1, Math.floor(n * p))];
  return { n, typical: at(0.5), slow: at(0.95), worst: sorted[n - 1], failed: tally.failed, moved: tally.moved, refused: tally.refused, failRate: tally.failed / n };
}

const secs = (ms) => `${(ms / 1000).toFixed(2)}s`;
function verdict(s) {
  if (s.failRate > 0.05 || s.slow > 8000) return 'Struggling';
  if (s.failRate > 0.01 || s.slow > 3000) return 'Slow';
  if (s.slow > 1500) return 'OK, a little slow';
  return 'Fine';
}

async function main() {
  const lines = [];
  const say = (line = '') => { console.log(line); lines.push(line); };
  say(`# Load test: ${BASE}`);
  say();
  say(`${new Date().toISOString()} · steps of ${STEPS.join(', ')} people · ${STEP_SECONDS} seconds each`);
  say();

  let cookie = '';
  if (process.env.WEBSITE_ONLY === '1') {
    say('Public website only (WEBSITE_ONLY=1).');
  } else {
    try {
      cookie = await memberCookies();
      say(EMAIL ? 'Members: signed in as the saved test member.' : 'Members: a throwaway test account made for this run (no membership, so pages that need one show as "sent elsewhere").');
    } catch (e) {
      say(`**Could not get a signed-in member** (${String(e?.message || e).split('\n')[0]}). Testing the public website only.`);
    }
  }
  say();

  say('| People at once | What they are doing | Requests | Typical | Slowest 1 in 20 | Worst | Failed | Verdict |');
  say('|---|---|---|---|---|---|---|---|');

  let stopped = false;
  for (const people of STEPS) {
    const tallies = { website: newTally(), app: newTally(), chat: newTally() };
    const until = Date.now() + STEP_SECONDS * 1000;
    const crowd = [];
    // With a test member: 1 in 5 are website visitors, the rest are members (split between the app and a live class).
    const visitors = cookie ? Math.round(people * 0.2) : people;
    const members = people - visitors;
    const classCount = Math.round(members * CLASS_SHARE);
    for (let i = 0; i < visitors; i += 1) crowd.push(visitor(until, tallies));
    for (let i = 0; i < members - classCount; i += 1) crowd.push(member(until, cookie, tallies));
    for (let i = 0; i < classCount; i += 1) crowd.push(inClass(until, cookie, tallies));
    await Promise.all(crowd);

    const rows = [
      [`${visitors} on the website`, summarise(tallies.website)],
      [`${members - classCount} in the app`, summarise(tallies.app)],
      [`${classCount} in a live class chat`, summarise(tallies.chat)],
    ];
    for (const [what, s] of rows) {
      if (!s) continue;
      const notes = [s.moved ? `${s.moved} sent elsewhere` : '', s.refused ? `${s.refused} refused` : ''].filter(Boolean).join(', ');
      say(`| ${people} | ${what} | ${s.n} | ${secs(s.typical)} | ${secs(s.slow)} | ${secs(s.worst)} | ${s.failed}${notes ? ` (${notes})` : ''} | ${verdict(s)} |`);
      if (s.failRate > 0.2) stopped = true;
    }
    if (stopped) { say(); say(`**Stopped at ${people} people:** more than 1 in 5 requests were failing, so the test did not push any harder.`); break; }
    await sleep(5000);
  }

  say();
  say('How to read it: "Typical" is the middle request. "Slowest 1 in 20" is what an unlucky member feels. Under about 1.5 seconds feels quick; over 3 seconds feels slow.');
  say('"Sent elsewhere" means the page redirected (for example to the health check or the membership page) instead of showing. "Refused" in the class chat means the test member is not booked on that class, which still exercises the same sign-in and database checks.');
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
}

main().catch((e) => { console.error(e); process.exit(1); });
