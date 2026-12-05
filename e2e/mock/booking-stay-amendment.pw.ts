import { expect, test, type Page } from '@playwright/test';

const bookingUrl = 'http://127.0.0.1:5174/reservations?booking=21';
const arrival = '2026-12-09';
const originalCheckIn = '2026-12-10';
const originalCheckOut = '2026-12-12';
const nextCheckOut = '2026-12-13';
const fingerprint = (departure: string) => (departure === originalCheckOut ? 'a' : 'b').repeat(64);

async function setup(page: Page, closedPeriodAffected = false) {
  let checkIn = originalCheckIn;
  let checkOut = originalCheckOut;
  const writes: { path: string; method: string; body: unknown }[] = [];
  const detailReads: { checkIn: string; checkOut: string }[] = [];
  await page.clock.setFixedTime(new Date('2026-12-09T04:00:00Z'));
  await page.addInitScript(() => {
    sessionStorage.setItem('foh.staff.bearer.v1', 'stay-amendment-fixture');
    sessionStorage.setItem('foh.staff.hotel.v1', '1');
  });
  await page.route('**/api/v1/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace('/api/v1', '');
    const method = req.method();
    const reply = (json: unknown, status = 200) => route.fulfill({ json, status });

    if (path === '/auth/me' && method === 'GET') {
      return reply({
        data: {
          id: '1',
          name: 'Admin Staff',
          email: 'admin@example.test',
          hotels: [{ id: '1', name: 'Test Hotel', role: 'admin' }],
        },
      });
    }
    if (path === '/hotels/1/reservation-records/21' && method === 'GET') {
      detailReads.push({ checkIn, checkOut });
      return reply({
        data: {
          id: '21',
          hotelId: '1',
          reference: 'TEST-STAY',
          guestName: 'Stay Fixture Guest',
          roomTypeId: '5',
          assignedRoomId: null,
          checkIn,
          checkOut,
          lifecycleState: 'confirmed',
        },
      });
    }
    if (method === 'GET') return reply({ message: 'Outside stay amendment fixture' }, 404);

    const body = req.postDataJSON();
    writes.push({ path, method, body });
    if (path === '/hotels/1/bookings/21/dates/preview' && method === 'POST') {
      return reply({
        data: {
          id: '21',
          oldCheckIn: checkIn,
          oldCheckOut: checkOut,
          checkIn: body.checkIn,
          checkOut: body.checkOut,
          currency: 'PHP',
          originalRoomSubtotalMinor: 200000,
          proposedRoomSubtotalMinor: 300000,
          differenceMinor: 100000,
          nightlyRates: [{ date: body.checkIn, amountMinor: 100000, source: 'base' }],
          closedPeriodAffected,
          pricedSaveAvailable: !closedPeriodAffected,
          reviewFingerprint: fingerprint(body.checkOut),
          previewOnly: true,
          saved: false,
        },
      });
    }
    if (path === '/hotels/1/bookings/21/dates' && method === 'PATCH') {
      if (
        closedPeriodAffected ||
        (body.reviewFingerprint && body.reviewFingerprint !== fingerprint(body.checkOut))
      ) {
        return reply({ message: 'The stay prices must be reviewed again.' }, 409);
      }
      checkIn = body.checkIn;
      checkOut = body.checkOut;
      return reply({
        data: {
          id: '21',
          checkIn,
          checkOut,
          saved: true,
          ...(body.reviewFingerprint ? { pricingRevisionId: '9' } : {}),
        },
      });
    }
    return reply({ message: 'Outside stay amendment fixture' }, 403);
  });
  return { writes, detailReads };
}

const booking = (page: Page) => page.getByRole('dialog', { name: 'Booking details', exact: true });
async function enterStayActions(page: Page) {
  await page.goto(bookingUrl);
  await booking(page).getByRole('button', { name: 'Stay actions', exact: true }).click();
  return booking(page).getByRole('button', { name: 'Modify stay dates', exact: true });
}

test('reviews revised stay dates and saves only the fingerprint for the new dates', async ({ page }) => {
  const { writes, detailReads } = await setup(page);
  await (await enterStayActions(page)).click();
  const dialog = page.getByRole('dialog', { name: 'Modify stay dates', exact: true });
  const review = dialog.getByRole('button', { name: 'Preview priced stay change' });
  const comparison = dialog.getByRole('region', { name: 'Stay change price comparison' });
  await review.click();
  await expect(comparison).toContainText('₱3,000.00');
  await dialog.getByLabel('Departure').fill(nextCheckOut);
  await expect(comparison).toBeHidden();
  await review.click();
  await expect(comparison).toBeVisible();
  expect(writes).toEqual([
    {
      method: 'POST',
      path: '/hotels/1/bookings/21/dates/preview',
      body: { checkIn: arrival, checkOut: originalCheckOut, pricingMode: 'reprice' },
    },
    {
      method: 'POST',
      path: '/hotels/1/bookings/21/dates/preview',
      body: { checkIn: arrival, checkOut: nextCheckOut, pricingMode: 'reprice' },
    },
  ]);
  await dialog.getByRole('button', { name: 'Confirm priced stay changes' }).click();
  await expect(dialog).toBeHidden();
  await expect(booking(page)).toBeVisible();
  expect(writes.at(-1)).toEqual({
    method: 'PATCH',
    path: '/hotels/1/bookings/21/dates',
    body: {
      checkIn: arrival,
      checkOut: nextCheckOut,
      reviewFingerprint: fingerprint(nextCheckOut),
      pricingMode: 'reprice',
    },
  });
  await expect.poll(() => detailReads.at(-1)).toEqual({ checkIn: arrival, checkOut: nextCheckOut });
});

test('Escape returns to booking details and reopening allows the existing unpriced save', async ({ page }) => {
  const { writes, detailReads } = await setup(page);
  const trigger = await enterStayActions(page);
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Modify stay dates', exact: true });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(booking(page)).toBeVisible();
  await expect(trigger).toBeFocused();
  expect(writes).toEqual([]);
  await trigger.click();
  await dialog.getByRole('button', { name: 'Save unpriced stay dates' }).click();
  await expect(dialog).toBeHidden();
  expect(writes).toEqual([
    {
      method: 'PATCH',
      path: '/hotels/1/bookings/21/dates',
      body: { checkIn: arrival, checkOut: originalCheckOut },
    },
  ]);
  await expect.poll(() => detailReads.at(-1)).toEqual({ checkIn: arrival, checkOut: originalCheckOut });
});

test('a preview affecting a closed financial period cannot be confirmed', async ({ page }) => {
  const { writes } = await setup(page, true);
  await (await enterStayActions(page)).click();
  const dialog = page.getByRole('dialog', { name: 'Modify stay dates', exact: true });
  await dialog.getByRole('button', { name: 'Preview priced stay change' }).click();
  await expect(dialog.getByRole('alert')).toContainText('closed financial period');
  await expect(dialog.getByRole('button', { name: 'Confirm priced stay changes' })).toBeDisabled();
  expect(writes.map((write) => write.method)).toEqual(['POST']);
});
