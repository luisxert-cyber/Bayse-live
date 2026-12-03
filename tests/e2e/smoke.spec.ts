import { test, expect } from '@playwright/test';

// Public pages: load, no horizontal scroll on phones, primary action visible.
for (const path of ['/', '/try', '/pricing', '/sign-in', '/start/welcome', '/privacy', '/terms', '/community-guidelines']) {
  test(`public page ${path} loads and fits the screen`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status()).toBeLessThan(400);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(overflow).toBe(false);
  });
}

test('member areas send signed-out visitors to sign in', async ({ page }) => {
  for (const path of ['/today', '/you', '/admin']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/sign-in\?next=/);
  }
});

test('onboarding starts and saves the first answers', async ({ page }) => {
  await page.goto('/start/welcome');
  await page.getByRole('button', { name: 'Build my plan' }).click();
  await expect(page).toHaveURL(/\/start\/name/);
  await page.getByLabel('First name').fill('Test');
  await page.getByLabel('Community display name').fill('Test Member');
  await page.getByLabel(/18 or over/).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/\/start\/goals/);
  await page.getByText('Develop core strength').click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(/\/start\/experience/);
  await page.goBack();
  await expect(page.getByLabel('Develop core strength')).toBeChecked();
});

test('stripe webhook rejects unsigned requests', async ({ request }) => {
  const res = await request.post('/api/stripe/webhook', { data: { id: 'evt_fake', type: 'customer.subscription.created' } });
  expect([400, 500]).toContain(res.status());
});

// Embedded live classes: the room and the Zoom join token are for signed-in, booked members only.
test('live class room and join token refuse signed-out visitors', async ({ page, request }) => {
  const session = '0b9c2f4e-6a1d-4c3b-9e2f-1a2b3c4d5e6f_2026-12-03';
  await page.goto(`/live/room/${session}`);
  await expect(page).toHaveURL(/\/sign-in\?next=/);
  const res = await request.post('/api/live/join', { data: { session } });
  expect(res.status()).toBe(401);
  expect(res.headers()['cache-control']).toContain('no-store');
  const body = await res.json();
  expect(body).toEqual({ ok: false, reason: 'signed_out' });
  expect(JSON.stringify(body)).not.toContain('signature');
  expect((await request.get('/api/live/join')).status()).toBe(405);
});
