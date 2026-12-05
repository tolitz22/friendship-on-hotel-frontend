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
  }: {
    roomAssigned?: boolean;
    ready?: boolean;
    allowed?: boolean;
    finance?: boolean;
    checkInResponse?: Promise<void>;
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
