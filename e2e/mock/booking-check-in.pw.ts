import { expect, test, type Page } from '@playwright/test';

const bookingUrl = 'http://127.0.0.1:5174/reservations?booking=21';
const checkIn = '2026-12-09';
const checkOut = '2026-12-12';
const guest = { id: '21', reference: 'TEST-ARRIVAL', guestName: 'Arrival Guest' };

async function setup(
  page: Page,
  {
    roomAssigned = true,
    ready = true,
    allowed = true,
    finance = false,
    checkInResponse,
    releaseAction,
    releaseAllowed = true,
    releaseEligible = true,
    releaseResponse,
    releaseConflict = false,
  }: {
    roomAssigned?: boolean;
    ready?: boolean;
    allowed?: boolean;
    finance?: boolean;
    checkInResponse?: Promise<void>;
    releaseAction?: 'cancel-direct' | 'no-show';
    releaseAllowed?: boolean;
    releaseEligible?: boolean;
    releaseResponse?: Promise<void>;
    releaseConflict?: boolean;
  } = {},
) {
  const assignedRoomId = roomAssigned ? '11' : null;
  let status = 'confirmed';
  const observedStatuses: string[] = [];
  const writes: { method: string; path: string }[] = [];
  await page.clock.setFixedTime(new Date('2026-12-09T04:00:00Z'));
  await page.addInitScript(() => {
    sessionStorage.setItem('foh.staff.bearer.v1', 'check-in-fixture');
    sessionStorage.setItem('foh.staff.hotel.v1', '1');
  });
  await page.route('**/api/v1/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace('/api/v1', '');
    const method = req.method();
    const reply = (json: unknown, code = 200) => route.fulfill({ json, status: code });

    if (method !== 'GET') {
      writes.push({ method, path });
      if (releaseAction && path === '/hotels/1/bookings/21/' + releaseAction && method === 'POST' && releaseAllowed) {
        await releaseResponse;
        if (releaseConflict) return reply({ message: 'Resolve the booking finances first.' }, 409);
        status = releaseAction === 'cancel-direct' ? 'cancelled' : 'no_show';
        return reply({ data: { id: guest.id, status, financialReviewRequired: false } });
      }
      if (path !== '/hotels/1/bookings/21/check-in' || method !== 'POST' || !allowed || !ready || !roomAssigned) {
        return reply({ message: 'Outside permitted fixture writes' }, 403);
      }
      await checkInResponse;
      status = 'checked_in';
      return reply({ data: { id: guest.id, reference: guest.reference, status, assignedRoomId } });
    }

    if (path === '/auth/me') {
      return reply({
        data: {
          id: '1',
          name: 'Reception Staff',
          email: 'desk@example.test',
          hotels: [
            {
              id: '1',
              name: 'Test Hotel',
              role: 'front_desk',
              permissions: [
                'reservation.read',
                'booking.assign_room',
                ...(allowed ? ['booking.check_in'] : []),
                ...(finance ? ['finance.read', 'finance.collect'] : []),
                ...(releaseAction && releaseAllowed ? [releaseAction === 'cancel-direct' ? 'booking.cancel' : 'booking.no_show'] : []),
              ],
            },
          ],
        },
      });
    }
    if (path === '/hotels/1/reservation-records/21') {
      observedStatuses.push(status);
      return reply({
        data: {
          ...guest,
          hotelId: '1',
          roomTypeId: '5',
          roomTypeName: 'Standard',
          assignedRoomId,
          assignedRoomNumber: roomAssigned ? '203' : null,
          checkIn,
          checkOut,
          lifecycleState: status,
          ...(releaseAction === 'no-show' ? { noShowEligibleAt: releaseEligible ? '2026-12-09T03:00:00Z' : '2026-12-10T03:00:00Z' } : {}),
        },
      });
    }
    if (path === '/hotels/1/readiness/enforcement-policy') {
      return reply({
        data: {
          hotelId: '1',
          enforceAtCheckIn: true,
          revision: 1,
          changedBy: null,
          updatedAt: null,
          requiresIndependentRoomInspection: true,
          paymentsOrIdentityVerified: false,
        },
      });
    }
    if (path === '/hotels/1/rooms/11/readiness') {
      return reply({
        data: {
          hotelId: '1',
          roomId: '11',
          advisoryReady: ready,
          enforcedAtCheckIn: true,
          inventoryGuaranteed: false,
          inspection: ready
            ? {
                id: '12',
                roomId: '11',
                revision: 1,
                status: 'approved',
                checks: { cleaningVerified: true, safetyVerified: true, amenitiesVerified: true },
                inspectorNote: '',
                inspectedBy: '3',
                reviewedBy: '4',
                reviewNote: null,
                createdAt: checkIn,
              }
            : null,
          blockers: {
            activeInventoryBlockToday: false,
            activeRoomImpactMaintenance: false,
            latestTurnoverIncomplete: false,
            newTurnoverSinceInspection: false,
            unfinishedHousekeeping: !ready,
            newRoomWorkSinceInspection: false,
          },
        },
      });
    }
    if (path === '/hotels/1/bookings/21/settlement-statement' && finance) {
      return reply({
        data: {
          hotelId: '1',
          bookingId: '21',
          folioId: '31',
          reservationReference: guest.reference,
          checkIn,
          checkOut,
          status,
          currency: 'PHP',
          charges: [
            { id: '1', type: 'room_night', description: 'Room charges', stayDate: null, amountMinor: 250000 },
          ],
          adjustments: [],
          payments: [],
          allocations: [],
          taxAllocations: [],
          refunds: [],
          verifiedRefundsMinor: 0,
          netRecordedChargesMinor: 250000,
          verifiedPaymentsMinor: 0,
          verifiedAllocatedMinor: 0,
          unallocatedVerifiedDepositsMinor: 0,
          remainingMinor: 250000,
          blockers: [],
          canSignOff: false,
          signed: false,
          signedSnapshotIntegrity: false,
          signedSnapshotSha256: null,
          signedAt: null,
          signedBy: null,
          isTaxInvoice: false,
          bankOrGatewayApiVerified: false,
          paymentEvidenceIndependentlyReviewed: true,
          settlementWorkflowEnabled: true,
        },
      });
    }
    return reply({ message: 'Outside check-in fixture' }, 404);
  });
  return {
    writes,
    observedStatuses,
    makeRoomReady: () => {
      ready = true;
    },
  };
}

const booking = (page: Page) => page.getByRole('dialog', { name: 'Booking details', exact: true });
const checkInDialog = (page: Page) => page.getByRole('dialog', { name: 'Check-in', exact: true });
const identity = (page: Page) =>
  checkInDialog(page).getByRole('checkbox', { name: /verified the guest’s identity/ });
const submit = (page: Page) => checkInDialog(page).getByRole('button', { name: 'Check-in', exact: true });

test('check-in waits for readiness and identity and submits one guarded transition', async ({ page }) => {
  let releaseCheckIn!: () => void;
  const checkInResponse = new Promise<void>((resolve) => {
    releaseCheckIn = resolve;
  });
  const { writes, observedStatuses, makeRoomReady } = await setup(page, { ready: false, checkInResponse });
  await page.goto(bookingUrl + '&deskAction=check-in');
  const dialog = checkInDialog(page);
  await expect(dialog.getByRole('status')).toContainText('This room is not approved as ready');
  await identity(page).check();
  await expect(submit(page)).toBeDisabled();
  expect(writes).toEqual([]);

  await dialog.getByRole('button', { name: 'Review requirements' }).click();
  await expect(dialog).toBeHidden();
  makeRoomReady();
  const readiness = booking(page).getByRole('region', {
    name: 'Assigned room inspection and housekeeping status',
  });
  await readiness.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(readiness.getByText('Room readiness: Ready')).toBeVisible();
  await booking(page).getByRole('button', { name: 'Check in guest', exact: true }).click();
  await expect(identity(page)).not.toBeChecked();
  await expect(submit(page)).toBeDisabled();
  await identity(page).check();
  await submit(page).click();
  try {
    await expect(dialog.getByRole('button', { name: 'Checking in…' })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    expect(writes).toEqual([{ method: 'POST', path: '/hotels/1/bookings/21/check-in' }]);
  } finally {
    releaseCheckIn();
  }
  await expect(dialog).toBeHidden();
  await expect(booking(page)).toBeVisible();
  await expect.poll(() => observedStatuses.at(-1)).toBe('checked_in');
});

test('an unassigned booking blocks check-in and Escape closes only the arrival dialog', async ({ page }) => {
  const { writes } = await setup(page, { roomAssigned: false });
  await page.goto(bookingUrl);
  const trigger = booking(page).getByRole('button', { name: 'Check-in', exact: true });
  await trigger.click();
  await expect(checkInDialog(page).getByRole('status')).toContainText('Assign a room before check-in');
  await expect(checkInDialog(page).getByRole('button', { name: 'Assign room', exact: true })).toBeVisible();
  await identity(page).check();
  await expect(submit(page)).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(checkInDialog(page)).toBeHidden();
  await expect(booking(page)).toBeVisible();
  await expect(trigger).toBeFocused();
  expect(writes).toEqual([]);
});

test('arrival shortcut respects the staff check-in permission', async ({ page }) => {
  const { writes } = await setup(page, { allowed: false });
  await page.goto(bookingUrl + '&deskAction=check-in');
  await expect(booking(page).getByText('Your role does not have permission to check in.')).toBeVisible();
  await expect(checkInDialog(page)).toHaveCount(0);
  expect(writes).toEqual([]);
});

test('arrival payment shows the balance and Escape returns to check-in', async ({ page }) => {
  const { writes } = await setup(page, { finance: true });
  await page.goto(bookingUrl + '&deskAction=check-in');
  const dialog = checkInDialog(page);
  const summary = dialog.getByRole('region', { name: 'Room and payment summary' });
  await expect(summary.getByText('Balance due', { exact: true })).toBeVisible();
  await expect(summary.getByText('₱2,500.00', { exact: true }).first()).toBeVisible();
  const trigger = dialog.getByRole('button', { name: 'Take payment', exact: true });
  await trigger.click();
  const payment = page.getByRole('dialog', { name: 'Take payment', exact: true });
  await expect(payment).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(payment).toBeHidden();
  await expect(dialog).toBeVisible();
  await expect(trigger).toBeFocused();
  expect(writes).toEqual([]);
});


for (const action of ['cancel-direct', 'no-show'] as const) {
  const isCancel = action === 'cancel-direct';
  const option = isCancel ? 'Cancelled' : 'No show';
  const dialogName = isCancel ? 'Cancel booking?' : 'Confirm no-show';
  const confirm = isCancel ? 'Cancel booking' : 'Confirm no-show';

  test(`${action} preserves the booking dialog and prevents repeated writes`, async ({ page }) => {
    let finish!: () => void;
    const releaseResponse = new Promise<void>(resolve => { finish = resolve; });
    const { writes, observedStatuses } = await setup(page, { releaseAction: action, releaseResponse });
    await page.goto(bookingUrl);
    const details = booking(page);
    const dialog = page.getByRole('dialog', { name: dialogName, exact: true });
    await details.getByRole('button', { name: /^Booking status:/ }).click();
    await details.getByRole('button', { name: option, exact: true }).click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(details).toBeVisible();
    expect(writes).toEqual([]);
    await details.getByRole('button', { name: /^Booking status:/ }).click();
    await details.getByRole('button', { name: option, exact: true }).click();
    await dialog.getByRole('button', { name: confirm, exact: true }).click();
    try {
      await expect(dialog.getByRole('button', { name: isCancel ? 'Cancelling…' : 'Saving…' })).toBeDisabled();
      await page.keyboard.press('Escape');
      await expect(dialog).toBeVisible();
      await expect.poll(() => writes).toEqual([{ method: 'POST', path: '/hotels/1/bookings/21/' + action }]);
    } finally {
      finish();
    }
    await expect(dialog).toBeHidden();
    await expect.poll(() => observedStatuses.at(-1)).toBe(isCancel ? 'cancelled' : 'no_show');
  });

  test(`${action} keeps a conflict visible without changing status`, async ({ page }) => {
    const { writes, observedStatuses } = await setup(page, { releaseAction: action, releaseConflict: true });
    await page.goto(bookingUrl);
    await booking(page).getByRole('button', { name: /^Booking status:/ }).click();
    await booking(page).getByRole('button', { name: option, exact: true }).click();
    const dialog = page.getByRole('dialog', { name: dialogName, exact: true });
    await dialog.getByRole('button', { name: confirm, exact: true }).click();
    await expect(dialog.getByRole('alert')).toContainText('Resolve the booking finances first.');
    await expect(dialog).toBeVisible();
    expect(writes).toEqual([{ method: 'POST', path: '/hotels/1/bookings/21/' + action }]);
    expect(observedStatuses.at(-1)).toBe('confirmed');
  });

  test(`${action} is not offered without its permission`, async ({ page }) => {
    const { writes } = await setup(page, { releaseAction: action, releaseAllowed: false });
    await page.goto(bookingUrl);
    await booking(page).getByRole('button', { name: /^Booking status:/ }).click();
    await expect(booking(page).getByRole('button', { name: option, exact: true })).toHaveCount(0);
    expect(writes).toEqual([]);
  });
}

test('no-show is disabled before the hotel eligibility cutoff', async ({ page }) => {
  const { writes } = await setup(page, { releaseAction: 'no-show', releaseEligible: false });
  await page.goto(bookingUrl);
  await booking(page).getByRole('button', { name: /^Booking status:/ }).click();
  await expect(booking(page).getByRole('button', { name: 'No show', exact: true })).toBeDisabled();
  expect(writes).toEqual([]);
});


test('reception records bank transfer through consolidated collection and retries an uncertain receipt unchanged', async ({ page }) => {
  await setup(page, { finance: true });
  let previews = 0;
  const requests: unknown[] = [];
  const fingerprint = 'a'.repeat(64);
  await page.route('**/api/v1/hotels/1/bookings/21/payment-safety**', route => route.fulfill({
    json: { data: { currency: 'PHP', payments: [], recentMatchingPaymentIds: [], hasMore: false, provisionalOnly: true } },
  }));
  await page.route('**/api/v1/hotels/1/bookings/21/consolidated-payment-preview', async route => {
    expect(route.request().method()).toBe('POST');
    expect(route.request().postDataJSON()).toEqual({ amountMinor: 250000, currency: 'PHP' });
    previews++;
    await route.fulfill({ json: {
      data: { hotelId: '1', bookingId: '21', requestedBookingId: '21', currency: 'PHP', amountMinor: 250000,
        outstandingMinor: 250000, canCollect: true, blockers: [], previewFingerprint: fingerprint,
        rooms: [{ bookingId: '21', folioId: '31', reference: guest.reference, outstandingMinor: 250000, allocationMinor: 250000 }] },
      meta: { collectionEnabled: true, shiftlessCashEnabled: true, readOnly: true, postsTransactions: false },
    } });
  });
  await page.route('**/api/v1/hotels/1/bookings/21/consolidated-payments', async route => {
    const input: unknown = route.request().postDataJSON();
    requests.push(input);
    expect(input).toMatchObject({ method: 'bank_transfer', reference: 'QA-BANK-123', amountMinor: 250000, currency: 'PHP', previewFingerprint: fingerprint });
    if (requests.length === 1) {
      await route.fulfill({ status: 503, json: { message: 'Receipt response unavailable' } });
      return;
    }
    expect(input).toEqual(requests[0]);
    await route.fulfill({ json: { data: {
      receiptId: '41', hotelId: '1', bookingId: '21', reference: 'QA-BANK-123',
      method: 'bank_transfer', currency: 'PHP', amountMinor: 250000, replayed: true,
      independentVerificationClaimed: false,
      roomPayments: [{ bookingId: '21', folioId: '31', paymentId: '42', amountMinor: 250000, status: 'staff_confirmed' }],
    } } });
  });
  await page.goto(bookingUrl + '&deskAction=check-in');
  await checkInDialog(page).getByRole('button', { name: 'Take payment', exact: true }).click();
  const payment = page.getByRole('dialog', { name: 'Take payment', exact: true });
  await payment.getByRole('button', { name: 'Bank transfer', exact: true }).click();
  await payment.getByRole('textbox', { name: 'Bank transfer reference' }).fill('QA-BANK-123');
  await payment.getByRole('checkbox', { name: /confirmed the funds reached the hotel account/ }).check();
  await payment.getByRole('button', { name: 'Take payment', exact: true }).click();
  await expect(payment.getByText(/A payment result is unconfirmed/)).toBeVisible();
  await expect(payment.getByRole('textbox', { name: 'Bank transfer reference' })).toBeDisabled();
  await expect(payment.getByRole('button', { name: 'Retry same payment' })).toBeEnabled();
  await payment.getByRole('button', { name: 'Retry same payment' }).click();
  await expect(payment).toBeHidden();
  await expect(checkInDialog(page)).toBeVisible();
  expect(previews).toBe(1);
  expect(requests).toHaveLength(2);
  expect(requests[1]).toEqual(requests[0]);
});


test('linked room booking history shows recorded events and pages without leaking unrelated activity', async ({page})=>{
 await setup(page);
 let badPage=true;
 const event=(id:string,reservationId:string,bookingReference:string,currentRoomNumber:string)=>({id,reservationId,bookingReference,currentRoomNumber,roomTypeName:'Standard',eventType:'room_assigned',oldState:'confirmed',newState:'confirmed',actorId:'1',actorName:'Reception Staff',createdAt:'2026-12-09 10:00:00'});
 await page.route('**/api/v1/hotels/1/bookings/21/history**',async route=>{
  const current=Number(new URL(route.request().url()).searchParams.get('page')??'1');
  const rows=current===1?[event('31','22','LINKED-ROOM','204')]:[event('30',badPage?'99':'21','TEST-ARRIVAL','203')];
  await route.fulfill({json:{data:rows,meta:{page:current,perPage:20,total:2,totalPages:2,hotelId:'1',reservationId:'21',groupId:'7',memberBookingIds:['21','22']}}});
 });
 await page.goto(bookingUrl);
 const details=booking(page);
 await details.getByRole('button',{name:'History',exact:true}).click();
 const historyPanel=details.getByRole('region',{name:'Booking history'});
 await expect(historyPanel.getByText('Booking LINKED-ROOM · Current room 204 · Standard')).toBeVisible();
 await expect(historyPanel.getByText(/Reception Staff/)).toBeVisible();
 await historyPanel.getByRole('button',{name:'Next',exact:true}).click();
 await expect(historyPanel.getByRole('alert')).toContainText('Unable to load this information');
 await expect(historyPanel.getByText('Booking TEST-ARRIVAL · Current room 203 · Standard')).toHaveCount(0);
 badPage=false;
 await historyPanel.getByRole('button',{name:'Retry',exact:true}).click();
 await expect(historyPanel.getByText('Booking TEST-ARRIVAL · Current room 203 · Standard')).toBeVisible();
 await historyPanel.getByRole('button',{name:'Previous',exact:true}).click();
 await expect(historyPanel.getByText('Booking LINKED-ROOM · Current room 204 · Standard')).toBeVisible();
});
