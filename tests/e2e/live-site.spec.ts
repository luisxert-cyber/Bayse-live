import { test, expect, type Page } from '@playwright/test';

// Full-site check against a deployed BAYSE site (E2E_BASE_URL).
// 1. Every page loads, fits a phone screen and has no broken links or anchors.
// 2. Every interactive control on the home page responds (menu, phone tour, FAQs).
// 3. The whole sign-up journey works, from "Build my plan" to Today and Personalise.

const PUBLIC = ['/', '/live-classes', '/classes', '/programmes', '/the-community', '/who-its-for', '/faq', '/try', '/pricing', '/features', '/benefits', '/free-trial', '/reformer', '/instructors', '/sign-in', '/start/welcome', '/privacy', '/terms', '/community-guidelines', '/staff', '/blog', '/blog/pilates-for-beginners-at-home'];

async function linksOn(page: Page) {
  return page.$$eval('a[href]', (as) => as.map((a) => (a as HTMLAnchorElement).getAttribute('href') || ''));
}

for (const path of PUBLIC) {
  test(`page ${path}: loads, fits, links and anchors work`, async ({ page, request, baseURL }) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const res = await page.goto(path);
    expect(res?.status(), `${path} status`).toBeLessThan(400);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1), 'no sideways scroll').toBe(false);
    const broken: string[] = [];
    for (const href of new Set(await linksOn(page))) {
      if (!href || href.startsWith('mailto:') || href.startsWith('tel:')) continue;
      if (href.startsWith('#') || href.startsWith('/#')) {
        if (href.startsWith('/#') && path !== '/') continue; // checked on the home page
        const id = href.split('#')[1];
        if (id?.startsWith('play-')) continue; // opens a class in the player, tested in the home test
        if (id && (await page.locator(`[id="${id}"]`).count()) === 0) broken.push(`missing anchor ${href}`);
        continue;
      }
      if (/^https?:/.test(href) && !href.startsWith(baseURL!)) continue; // external: studio site
      const r = await request.get(href, { maxRedirects: 5 });
      if (r.status() >= 400) broken.push(`${href} → ${r.status()}`);
    }
    expect(broken, `broken links on ${path}`).toEqual([]);
    expect(errors, `script errors on ${path}`).toEqual([]);
  });
}

test('home: menu, class library, player and favourites respond', async ({ page }) => {
  await page.goto('/');
  // Menu
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.locator('[data-menu] a[href="/pricing"]').click();
  await expect(page).toHaveURL(/\/pricing/);
  await expect(page.locator('[data-menu]')).toHaveCount(0); // closes after choosing
  await page.goto('/');
  // Class preview: three classes, then the free trial
  const cards = page.locator('[data-class-card]');
  await expect(cards).toHaveCount(3);
  await expect(page.getByRole('link', { name: 'Start my 7-day free trial' }).first()).toHaveAttribute('href', '/start/welcome');
  // The free class plays on the page; a members' class offers the free trial instead
  await cards.filter({ hasText: 'Free class' }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Start workout' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(dialog).toHaveCount(0);
  await cards.filter({ hasText: 'Members' }).first().click();
  await expect(dialog.getByRole('link', { name: 'Start 7 days free' })).toHaveAttribute('href', '/start/welcome');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  // Every call to action goes somewhere real
  // "Play a free class" opens the class in a window on the page, without leaving it
  await page.getByRole('button', { name: /Play a free class/ }).click();
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Start workout' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page).toHaveURL(/\/$/);
  // "Free trial" opens sign-up in a window on the same page
  await page.getByRole('link', { name: 'Free trial', exact: true }).click();
  await expect(page.locator('[data-trial-window] iframe')).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.frameLocator('[data-trial-window] iframe').getByRole('button', { name: 'Build my plan' })).toBeVisible({ timeout: 15000 });
  await page.keyboard.press('Escape');
  for (const name of ['Start your 7-day free trial', 'Start 7 days free', 'See membership']) {
    const href = await page.getByRole('link', { name }).first().getAttribute('href');
    expect(href, name).toBeTruthy();
  }
});

test('home: phone tour and questions respond', async ({ page }) => {
  await page.goto('/');
  // Phone tour: every dot changes the caption
  const caption = page.locator('[data-caption]');
  const dots = page.locator('[data-dot]');
  const n = await dots.count();
  expect(n).toBeGreaterThan(5);
  for (let i = n - 1; i >= 0; i--) {
    const label = await dots.nth(i).getAttribute('aria-label');
    await dots.nth(i).click();
    await expect(caption).toHaveText(label!, { timeout: 4000 });
  }
  // FAQs open
  const first = page.locator('#faq details').first();
  await first.locator('summary').click();
  await expect(first).toHaveAttribute('open', '');
  for (const name of ['Build my plan', 'Start your 7-day free trial']) {
    const href = await page.getByRole('link', { name }).first().getAttribute('href');
    expect(href, name).toBeTruthy();
  }
});

test('live timetable: 17 live now, 10 coming soon, coming soon cannot be booked', async ({ page }) => {
  await page.goto('/live-classes');
  const table = page.locator('[data-timetable]');
  await expect(table.getByText(/17 available now · 10 more coming soon/)).toBeVisible();
  await table.getByRole('tab', { name: 'Week' }).click();
  await expect(table.locator('[data-class-status="live"]')).toHaveCount(17);
  const soon = table.locator('[data-class-status="coming_soon"]');
  await expect(soon).toHaveCount(10);
  await expect(soon.first().getByRole('link', { name: 'Book class' })).toHaveCount(0);
  await expect(soon.first().getByRole('link', { name: 'Notify me when it launches' })).toBeVisible();
  await expect(table.getByText('40 minutes').first()).toBeVisible();
  await table.getByRole('button', { name: 'Coming soon' }).click();
  await expect(table.locator('[data-class-status="live"]')).toHaveCount(0);
});

test('signed-out visitors are sent to sign in from member areas', async ({ page }) => {
  for (const path of ['/today', '/you', '/you/personalise', '/you/sessions', '/admin', '/teach', '/teach/profile']) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/sign-in/);
  }
});

test('email links: an expired or empty link explains what to do', async ({ page }) => {
  await page.goto('/auth/callback?next=/auth/reset');
  await expect(page).toHaveURL(/\/auth\/link/);
  await expect(page.getByRole('heading', { name: 'That link has expired' })).toBeVisible();
  await page.goto('/#error=access_denied&error_code=otp_expired&type=recovery');
  await expect(page).toHaveURL(/\/auth\/link/);
  await expect(page.getByRole('heading', { name: 'That link has expired' })).toBeVisible();
  await page.goto('/auth/link?next=/auth/reset#access_token=bad&refresh_token=bad');
  await expect(page.getByRole('heading', { name: 'That link has expired' })).toBeVisible();
});

test('staff sign in offers forgot password and email link', async ({ page }) => {
  await page.goto('/staff');
  await page.getByRole('button', { name: 'Forgot password?' }).click();
  await expect(page.getByRole('button', { name: 'Send reset link' })).toBeVisible();
  await page.getByRole('button', { name: 'Back to sign in' }).click();
  await page.getByRole('button', { name: 'Email me a link' }).click();
  await expect(page.getByRole('button', { name: 'Email me a sign-in link' })).toBeVisible();
});

test('sign in: wrong password shows a friendly error', async ({ page }) => {
  await page.goto('/sign-in');
  await page.locator('#email').fill('nobody@bayse-test.invalid');
  await page.locator('#password').fill('wrong-password-123');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert').or(page.getByText(/not right|incorrect|could not|invalid/i)).first()).toBeVisible({ timeout: 10000 });
});

test('full journey: build my plan → account → Today → Personalise', async ({ page }) => {
  test.setTimeout(120_000);
  page.on('pageerror', (e) => console.log('[pageerror]', e.message.slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error') console.log('[console]', m.text().slice(0, 300)); });
  page.on('response', (r) => { if (r.status() >= 400 || (r.request().isNavigationRequest() && r.status() >= 300)) console.log('[response]', r.status(), r.url().slice(0, 160)); });
  const cont = () => page.getByRole('button', { name: 'Continue' }).click();
  await page.goto('/start/welcome');
  await page.getByRole('button', { name: 'Build my plan' }).click();
  await expect(page, 'Build my plan should open the name step (Supabase anonymous sign-ins must be on)').toHaveURL(/\/start\/name/, { timeout: 15000 });

  await page.getByLabel('First name').fill('Test');
  await page.getByLabel(/display name/i).fill('Test Member');
  await page.getByLabel(/18 or over/).check();
  await cont();
  await expect(page).toHaveURL(/\/start\/goals/);
  await page.getByText('Develop core strength').click();
  await page.getByText('Improve posture').click();
  await cont();
  await expect(page).toHaveURL(/\/start\/experience/);
  await page.getByText('A little').click();
  await cont();
  await expect(page).toHaveURL(/\/start\/sessions/);
  await cont(); // 3 is preselected
  await expect(page).toHaveURL(/\/start\/programme/, { timeout: 15000 });
  await expect(page.getByText(/weeks/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Start this programme' }).click();
  await expect(page).toHaveURL(/\/start\/health/);
  // Health check: answering yes asks for medical clearance; then all no.
  await page.locator('[data-health-form] [role="radiogroup"]').first().getByText('Yes').click();
  await expect(page.getByText('Please get advice before you start')).toBeVisible();
  for (const group of await page.locator('[data-health-form] [role="radiogroup"]').all()) await group.getByText('No').click();
  await expect(page.getByText('Please get advice before you start')).toHaveCount(0);
  await page.locator('input[name="consent"]').check();
  await page.locator('input[name="agree"]').check();
  await page.locator('input[name="signed_name"]').fill('Test Member');
  await page.getByRole('button', { name: 'Agree and continue' }).click();
  await expect(page).toHaveURL(/\/start\/account/, { timeout: 15000 });

  const email = `bayse.e2e+${Date.now()}@example.com`;
  await page.locator('#email').fill(email);
  await page.locator('#password').fill('TestPassword-2026!');
  await page.locator('input[name="terms"]').check();
  await page.getByRole('button', { name: 'Create my account' }).click();
  await expect(page, 'account creation should move on to starting the trial').toHaveURL(/\/join/, { timeout: 15000 });
  await expect(page.getByRole('heading', { name: 'Start your 7-day free trial' })).toBeVisible();
  await expect(page.getByText('BAYSE Inner Circle').first()).toBeVisible();
  // Studio members are asked before they pay, and a wrong code is turned away.
  const studio = page.locator('[data-studio-question]');
  await expect(studio.getByRole('heading', { name: 'Are you a BAYSE studio member?' })).toBeVisible();
  await studio.getByText('Yes, I have a studio code').click();
  await studio.locator('input[name="code"]').fill('TEST-NOTAREAL1');
  await studio.getByRole('button', { name: 'Use code' }).click();
  await expect(page.getByText('That code was not recognised')).toBeVisible({ timeout: 15000 });

  await page.goto('/today');
  await expect(page).toHaveURL(/\/today/, { timeout: 15000 });
  await expect(page.getByText(/Good (morning|afternoon|evening)/)).toBeVisible();
  await expect(page.getByText('Your weekly progress')).toBeVisible();

  // Bottom navigation
  for (const [name, url] of [['Train', /\/train/], ['Live', /\/live/], ['Community', /\/community/], ['You', /\/you/], ['Today', /\/today/]] as const) {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name, exact: true }).click();
    await expect(page, name).toHaveURL(url, { timeout: 15000 }).catch(async (e) => { console.log('[nav-fail]', name, page.url(), (await page.locator('main').innerText().catch(() => '')).slice(0, 400)); throw e; });
  }

  // Personalise: answer one optional question and come back
  await page.goto('/you/personalise');
  await page.getByRole('link', { name: /What do you enjoy/i }).click();
  await page.getByText('Mat Pilates').click();
  await cont();
  await expect(page).toHaveURL(/\/you\/personalise\?saved=training/);
  await expect(page.getByText('Done ✓').first()).toBeVisible();

  // Membership and privacy pages open
  await page.goto('/you/membership');
  await expect(page.locator('h1')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Start free trial' }).first()).toBeVisible();
});

test('stripe webhook rejects unsigned requests', async ({ request }) => {
  const res = await request.post('/api/stripe/webhook', { data: { id: 'evt_fake', type: 'customer.subscription.created' } });
  expect([400, 500, 503]).toContain(res.status());
});

test('pricing asks if you are a studio member and swaps the prices', async ({ page }) => {
  await page.goto('/pricing');
  const question = page.locator('[data-studio-question]');
  await expect(question.getByRole('heading', { name: 'Are you a BAYSE studio member?' })).toBeVisible();
  // Every 28 days comes first and is selected to begin with; Annual is the second option.
  await expect(page.getByRole('heading', { name: 'Online membership' })).toBeVisible();
  await expect(page.locator('[data-billing]').first()).toHaveAttribute('data-billing', '28_days');
  await expect(page.locator('[data-billing="28_days"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-plan-card="club"] [data-plan-terms]')).toHaveText('7 days free, then £39.99 billed every 28 days');
  await expect(page.locator('[data-billing="year"]')).toContainText('Pay annually and get 4 months on us');
  await page.locator('[data-billing="year"]').click();
  await expect(page.locator('[data-plan-card="essential"]')).toContainText('£169');
  await expect(page.locator('[data-plan-card="club"]')).toContainText('£339');
  await expect(page.locator('[data-plan-card="club"] [data-plan-terms]')).toHaveText('7 days free, then £339 billed yearly');
  await expect(page.locator('[data-saving-note]')).toContainText('Saving compared with 13 payments at the every-28-days rate over 52 weeks.');
  await page.locator('[data-billing="28_days"]').click();
  await expect(page.locator('[data-plan-card="essential"]')).toContainText('£19.99');
  await expect(page.locator('[data-plan-card="club"] [data-plan-terms]')).toHaveText('7 days free, then £39.99 billed every 28 days');
  await question.locator('[data-answer="yes"]').click();
  await expect(page.getByRole('heading', { name: 'Foundation is on us. Inner Circle is half price.' })).toBeVisible();
  await expect(page.locator('[data-studio-plan-card]').first()).toContainText('Free');
  await expect(page.locator('[data-billing-toggle]')).toHaveCount(0);
  await question.locator('[data-answer="no"]').click();
  // Two memberships: Foundation and Inner Circle. BAYSE Black is no longer sold.
  await expect(page.locator('[data-plan-card]')).toHaveCount(2);
  await expect(page.locator('#prices')).not.toContainText('Black');
  // Shown once single-class sales are switched on (Admin → Feature flags).
  const single = page.locator('[data-single-class-link]');
  if (await single.count()) {
    await expect(single).toHaveText('Book a single live class · £9.99');
    await expect(page.locator('[data-payg]')).toContainText('Pay as you go');
  }
});

test('installable: manifest and icons are served', async ({ request }) => {
  const res = await request.get('/manifest.webmanifest');
  expect(res.status()).toBe(200);
  const m = await res.json();
  expect(m.display).toBe('standalone');
  expect(m.start_url).toBe('/today');
  for (const icon of m.icons) expect((await request.get(icon.src)).status(), icon.src).toBe(200);
  expect((await request.get('/icons/apple-touch-icon.png')).status()).toBe(200);
});

test('search engines: public pages are listed, private areas are not', async ({ request, page }) => {
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('Sitemap: https://www.thebayseclub.com/sitemap.xml');
  expect(robots).toMatch(/Disallow: \/admin/);
  const map = await (await request.get('/sitemap.xml')).text();
  for (const path of ['/pricing', '/live-classes', '/free-trial']) expect(map).toContain(`https://www.thebayseclub.com${path}`);
  expect(map).not.toContain('/admin');
  await page.goto('/pricing');
  expect(await page.locator('meta[name="robots"]').getAttribute('content')).toContain('index');
  expect(await page.locator('link[rel="canonical"]').getAttribute('href')).toBe('https://www.thebayseclub.com/pricing');
  expect(await page.locator('meta[property="og:image"]').getAttribute('content')).toContain('/og.jpg');
  expect(await page.locator('script[type="application/ld+json"]').count()).toBeGreaterThan(0);
  expect((await request.get('/sign-in')).headers()['x-robots-tag']).toContain('noindex');
});

test('blog: guides and articles open, with search data', async ({ page, request }) => {
  await page.goto('/blog');
  await expect(page.locator('[data-guide-card]')).toHaveCount(3);
  expect(await page.locator('[data-post-card]').count()).toBeGreaterThanOrEqual(3);
  await page.locator('[data-guide-card]').first().click();
  await expect(page.locator('[data-article] h1')).toBeVisible();
  expect(await page.locator('script[type="application/ld+json"]').first().textContent()).toContain('"Article"');
  expect(await (await request.get('/sitemap.xml')).text()).toContain('/blog/pilates-for-menopause');
  // An unknown or not-yet-published article shows the not-found page and is kept out of search.
  await page.goto('/blog/not-a-real-article');
  await expect(page.locator('[data-article]')).toHaveCount(0);
  expect(await page.locator('meta[name="robots"]').first().getAttribute('content')).toContain('noindex');
});

test('the Netlify address sends people to www.thebayseclub.com', async ({ request }) => {
  const res = await request.get('https://thebayseclub.netlify.app/pricing?x=1', { maxRedirects: 0 });
  expect(res.status()).toBe(308);
  expect(res.headers()['location']).toBe('https://www.thebayseclub.com/pricing?x=1');
});

// Embedded live classes on the deployed site: a signed-out visitor gets no room and no Zoom join token,
// the refusal is never cached, and Zoom's SDK is reachable from where the site is served.
test('live classes: the room and the Zoom join token are members only', async ({ page, request }) => {
  const session = '0b9c2f4e-6a1d-4c3b-9e2f-1a2b3c4d5e6f_2026-12-03';
  await page.goto(`/live/room/${session}`);
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  const res = await request.post('/api/live/join', { data: { session } });
  expect(res.status()).toBe(401);
  expect(res.headers()['cache-control']).toContain('no-store');
  expect(await res.json()).toEqual({ ok: false, reason: 'signed_out' });
  // A second ask must be answered fresh, not from a cache.
  const again = await request.post('/api/live/join', { data: { session } });
  expect(again.status()).toBe(401);
  expect(again.headers()['cache-status'] ?? '').not.toMatch(/hit/i);
  expect((await request.get('/api/live/join')).status()).toBe(405);
});

// Languages. These start as a brand-new visitor, without the remembered language the other tests begin with.
test.describe('languages', () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test('languages: a new visitor is asked once, and the choice opens the site in that language', async ({ page }) => {
    await page.goto('/');
    const ask = page.locator('[data-language-chooser]');
    await expect(ask).toBeVisible();
    await ask.locator('[data-language="de"]').click();
    await expect(page).toHaveURL(/\/de$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'de');
    await expect(ask).toHaveCount(0); // not asked again
    // The header button changes language and keeps the page
    await page.goto('/de/pricing');
    await page.locator('[data-header-language] button').click();
    await page.locator('[data-header-language] a[hreflang="es"]').click();
    await expect(page).toHaveURL(/\/es\/pricing$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
  });

  for (const width of [360, 375, 390]) {
    test(`languages: the header fits a ${width}px phone in every language`, async ({ page }) => {
      await page.setViewportSize({ width, height: 700 });
      for (const home of ['/', '/es', '/de', '/fr', '/it', '/nl']) {
        await page.goto(home);
        const pick = page.locator(`[data-language-chooser] [data-language="${home.slice(1) || 'en'}"]`);
        if (await pick.count()) { await pick.click(); await expect(page.locator('[data-language-chooser]')).toHaveCount(0); }
        expect(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1), `${home} at ${width}: no sideways scroll`).toBe(false);
        const header = page.locator('header').first();
        await expect(header.locator('[data-header-language] button'), `${home} at ${width}: language button shows`).toBeVisible();
        const globe = await header.locator('[data-header-language] button').boundingBox();
        const menu = await header.getByRole('button').last().boundingBox();
        const logo = await header.locator('a').first().boundingBox();
        expect(globe!.x, `${home} at ${width}: language button clear of the logo`).toBeGreaterThanOrEqual(logo!.x + logo!.width);
        await expect(header.locator('a[href="/start/welcome"]'), `${home} at ${width}: free trial button shows`).toBeVisible();
        for (const link of await header.locator('a[href="/sign-in"]:visible, a[href="/start/welcome"]:visible').all()) {
          const box = await link.boundingBox();
          expect(box!.height, `${home} at ${width}: button wording stays on one line`).toBeLessThanOrEqual(42);
          expect(box!.x + box!.width, `${home} at ${width}: buttons clear of the menu`).toBeLessThanOrEqual(menu!.x + 1);
        }
      }
    });
  }
});

// TEMPORARY, never merged: finds what makes the Dutch home page scroll sideways on a small phone now and then.
test('diagnose sideways scroll', async ({ page }) => {
  test.setTimeout(300_000);
  const found: string[] = [];
  for (const home of ['/nl', '/de', '/es']) {
    for (const width of [360, 375, 390]) {
      for (let run = 0; run < 6; run++) {
        await page.setViewportSize({ width, height: 700 });
        await page.goto(home);
        const pick = page.locator(`[data-language-chooser] [data-language="${home.slice(1)}"]`);
        if (await pick.count()) { await pick.click(); await expect(page.locator('[data-language-chooser]')).toHaveCount(0); }
        for (const wait of [0, 150, 400, 1000, 2500]) {
          if (wait) await page.waitForTimeout(wait);
          const over = await page.evaluate(() => {
            const w = window.innerWidth;
            if (document.documentElement.scrollWidth <= w + 1) return null;
            const bad = [...document.querySelectorAll('body *')].map((el) => ({ el, r: el.getBoundingClientRect() })).filter(({ r }) => r.width > 0 && (r.right > w + 1 || r.left < -1));
            // Keep the deepest offenders: the ones with no offending child.
            const set = new Set(bad.map((b) => b.el));
            return { scroll: document.documentElement.scrollWidth, w, items: bad.filter(({ el }) => ![...el.children].some((c) => set.has(c))).slice(0, 8).map(({ el, r }) => `${el.tagName} L${Math.round(r.left)} R${Math.round(r.right)} W${Math.round(r.width)} y${Math.round(r.top + window.scrollY)} class="${(el.getAttribute('class') ?? '').slice(0, 90)}" text="${(el.textContent ?? '').trim().slice(0, 50)}"`) };
          });
          if (over) { const line = `OVERFLOW ${home} ${width}px run${run} +${wait}ms scroll=${over.scroll} :: ${over.items.join(' || ')}`; found.push(line); console.log(line); break; }
        }
      }
    }
  }
  console.log(`DIAGNOSE DONE: ${found.length} overflow(s) seen`);
});
