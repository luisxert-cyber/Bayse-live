import { test, expect, type Page } from '@playwright/test';

// Refer a friend, checked on the live site with two throwaway accounts. It never enters card details
// and never pays. The memberships are stood in for in the database by whoever runs the check, so
// everything is exercised except Stripe itself moving the payment date.
// Read the lines starting with RESULT.

async function signUp(page: Page, email: string, firstName: string) {
  const cont = () => page.getByRole('button', { name: 'Continue' }).click();
  await page.goto('/start/welcome');
  await page.getByRole('button', { name: 'Build my plan' }).click();
  await page.waitForURL(/\/start\/name/, { timeout: 20000 });
  await page.getByLabel('First name').fill(firstName);
  await page.getByLabel(/display name/i).fill(`${firstName} Check`);
  await page.getByLabel(/18 or over/).check();
  await cont(); await page.waitForURL(/\/start\/goals/);
  await page.getByText('Develop core strength').click();
  await cont(); await page.waitForURL(/\/start\/experience/);
  await page.getByText('A little').click();
  await cont(); await page.waitForURL(/\/start\/sessions/);
  await cont(); await page.waitForURL(/\/start\/programme/, { timeout: 20000 });
  await page.getByRole('button', { name: 'Start this programme' }).click();
  await page.waitForURL(/\/start\/health/);
  for (const g of await page.locator('[data-health-form] [role="radiogroup"]').all()) await g.getByText('No').click();
  await page.locator('input[name="consent"]').check();
  await page.locator('input[name="agree"]').check();
  await page.locator('input[name="signed_name"]').fill(`${firstName} Check`);
  await page.getByRole('button', { name: 'Agree and continue' }).click();
  await page.waitForURL(/\/start\/account/, { timeout: 20000 });
  await page.locator('#email').fill(email);
  await page.locator('#password').fill(`Check-${Date.now()}-${Math.random().toString(36).slice(2)}-Aa!`);
  await page.locator('input[name="terms"]').check();
  await page.getByRole('button', { name: 'Create my account' }).click();
  await page.waitForURL(/\/join/, { timeout: 20000 });
}

/** Reloads the member's Membership page until something shows, for up to `minutes`. */
async function waitOnMembership(page: Page, selector: string, minutes: number) {
  const until = Date.now() + minutes * 60_000;
  while (Date.now() < until) {
    await page.goto('/you/membership');
    if (await page.locator(selector).count()) return true;
    await page.waitForTimeout(10_000);
  }
  return false;
}

test('refer a friend: link, invite, sign-up and the friends list', async ({ browser }) => {
  test.setTimeout(1_200_000);
  const stamp = Date.now();

  // 1. A member-to-be signs up. With no membership there is no link to share.
  const memberCtx = await browser.newContext();
  const member = await memberCtx.newPage();
  await signUp(member, `bayse.reftest+a${stamp}@example.com`, 'Refa');
  await member.goto('/you/membership');
  await expect(member.getByRole('heading', { name: 'Membership and billing' })).toBeVisible();
  expect(await member.locator('[data-refer-friend]').count(), 'no link without a membership').toBe(0);
  console.log(`RESULT step1 member account ready, no link yet: bayse.reftest+a${stamp}@example.com`);

  // 2. Once they have a running membership, their personal link appears.
  expect(await waitOnMembership(member, '[data-refer-friend]', 6), 'link shows once there is a membership').toBe(true);
  const link = await member.locator('[data-refer-friend] input').inputValue();
  console.log(`RESULT step2 link shown: ${link}`);
  expect(link).toMatch(/^https:\/\/www\.thebayseclub\.com\/r\/[A-Z0-9]{8}$/);
  await member.reload();
  expect(await member.locator('[data-refer-friend] input').inputValue(), 'the link never changes').toBe(link);

  // 3. A friend opens the link, sees they were invited, signs up and reaches the payment form.
  const friendCtx = await browser.newContext();
  const friend = await friendCtx.newPage();
  await friend.goto(link);
  await expect(friend).toHaveURL(/\/free-trial\?invited=1$/);
  await expect(friend.locator('[data-invited]')).toBeVisible();
  await signUp(friend, `bayse.reftest+b${stamp}@example.com`, 'Friendb');
  await friend.locator('a[href*="/join?price="]').first().waitFor({ timeout: 20000 });
  await friend.goto((await friend.locator('a[href*="/join?price="]').first().getAttribute('href'))!);
  const frame = friend.locator('iframe[name^="embedded-checkout"], iframe[src*="checkout.stripe.com"], iframe[src*="js.stripe.com"]');
  await frame.first().waitFor({ state: 'attached', timeout: 40000 });
  console.log(`RESULT step3 friend invited, signed up and payment form opened: bayse.reftest+b${stamp}@example.com`);

  // 4. Once the friend's membership has started, the member sees them in their list.
  expect(await waitOnMembership(member, '[data-referrals]', 8), 'the friend shows on the member\'s list').toBe(true);
  const list = (await member.locator('[data-referrals]').innerText()).replace(/\s+/g, ' ');
  console.log(`RESULT step4 member sees: ${list}`);
  expect(list).toContain('1 friend has joined');
  expect(list).toContain('Friendb joined');
  expect(list).not.toContain('@'); // first name only, never the friend's email
  // The page still works around it.
  await expect(member.getByRole('button', { name: 'Billing and card' })).toBeVisible();
});
