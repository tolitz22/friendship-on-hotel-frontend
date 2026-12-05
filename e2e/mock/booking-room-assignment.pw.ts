import { expect, test, type Page } from '@playwright/test';

const origin = 'http://127.0.0.1:5174';
const checkIn = '2026-12-08';
const checkOut = '2026-12-10';
const bookingPath = origin + '/reservations?booking=21';

async function setup(
  page: Page,
  {
    occupied = false,
    transferPermission = true,
    conflictFirst = false,
    transferResponse,
  }: {
    occupied?: boolean;
    transferPermission?: boolean;
    conflictFirst?: boolean;
    transferResponse?: Promise<void>;
  } = {},
) {
  let assignedRoomId: string | null = occupied ? '11' : null;
  let conflicted = false;
  const writes: { path: string; method: string; body: unknown }[] = [];
  const detailReads: (string | null)[] = [];

  await page.clock.setFixedTime(new Date('2026-12-08T04:00:00Z'));
  await page.addInitScript(() => {
    sessionStorage.setItem('foh.staff.bearer.v1', 'room-assignment-fixture');
    sessionStorage.setItem('foh.staff.hotel.v1', '1');
  });
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname.replace('/api/v1', '');
    const method = request.method();
    const reply = (json: unknown, status = 200) => route.fulfill({ json, status });

    if (method !== 'GET') {
      writes.push({ path, method, body: request.postDataJSON() });
      if (path === '/hotels/1/bookings/21/assign-room' && method === 'PATCH') {
        if (conflictFirst && !conflicted) {
          conflicted = true;
          return reply({ message: 'Room is no longer available.' }, 409);
        }
        assignedRoomId = String(request.postDataJSON().roomId);
        return reply({ data: { bookingId: '21', roomId: assignedRoomId, unchanged: false } });
      }
      if (path === '/hotels/1/bookings/21/transfer-room' && method === 'POST') {
        await transferResponse;
        const previousRoomId = assignedRoomId;
        assignedRoomId = String(request.postDataJSON().roomId);
        return reply({
          data: {
            bookingId: '21',
            roomId: assignedRoomId,
            previousRoomId,
            transferId: '51',
            housekeepingTaskId: '52',
            unchanged: false,
          },
        });
      }
      return reply({ message: 'Outside room assignment fixture' }, 403);
    }

    if (path === '/auth/me') {
      return reply({
        data: {
          id: '1',
          name: 'Desk Staff',
          email: 'desk@example.test',
          hotels: [
            {
              id: '1',
              name: 'Test Hotel',
              role: 'front_desk',
              permissions: [
                'reservation.read',
                'booking.assign_room',
                ...(transferPermission ? ['booking.transfer_room'] : []),
              ],
            },
          ],
        },
      });
    }
    if (path === '/hotels/1/reservation-records/21') {
      detailReads.push(assignedRoomId);
      return reply({
        data: {
          id: '21',
          hotelId: '1',
          reference: 'TEST-ROOM',
          guestName: 'Room Fixture Guest',
          roomTypeId: '5',
          roomTypeName: 'Standard',
          assignedRoomId,
          assignedRoomNumber: assignedRoomId ? String(190 + Number(assignedRoomId)) : null,
          checkIn,
          checkOut,
          lifecycleState: occupied ? 'checked_in' : 'confirmed',
        },
      });
    }
    if (path === '/hotels/1/bookings/21/room-choices') {
      const rooms = ['11', '12', '13', '14'].map((id) => {
        const reason =
          id === '14'
            ? occupied
              ? 'not_ready'
              : 'maintenance_block'
            : id === '12' && conflicted
              ? 'reservation_conflict'
              : null;
        return {
          id,
          number: String(190 + Number(id)),
          floor: 2,
          roomTypeId: '5',
          status: reason ? 'unavailable' : 'available',
          reason,
          current: assignedRoomId === id,
        };
      });
      return reply({
        data: rooms,
        meta: {
          hotelId: '1',
          bookingId: '21',
          roomTypeId: '5',
          roomTypeName: 'Standard',
          currentRoomNumber: assignedRoomId ? String(190 + Number(assignedRoomId)) : null,
          checkIn,
          checkOut,
          page: 1,
          perPage: 24,
          total: rooms.length,
          totalPages: 1,
          advisoryOnly: true,
          readinessVerified: false,
        },
      });
    }
    return reply({ message: 'Outside room assignment fixture' }, 404);
  });
  return { writes, detailReads };
}

const booking = (page: Page) => page.getByRole('dialog', { name: 'Booking details', exact: true });
async function assignmentPanel(page: Page) {
  await booking(page).getByRole('button', { name: 'Stay actions', exact: true }).click();
  return booking(page).getByRole('region', { name: 'Room assignment', exact: true });
}

test('assignment shortcut verifies the suggested room and refreshes a stale availability conflict', async ({
  page,
}) => {
  const { writes, detailReads } = await setup(page, { conflictFirst: true });
  await page.goto(bookingPath + '&deskAction=assign&room=%2212%22&roomNumber=%22202%22');

  const dialog = page.getByRole('dialog', { name: 'Select room', exact: true });
  await expect(dialog.getByText(/Calendar selection: Room 202/)).toBeVisible();
  await expect(dialog.getByRole('radio', { name: /Room 202/ })).toBeChecked();
  await expect(dialog.getByRole('radio', { name: /Room 204.*Maintenance block/ })).toBeDisabled();
  expect(writes).toEqual([]);

  await dialog.getByRole('button', { name: 'Assign room 202' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Room is no longer available.');
  await expect(dialog.getByRole('radio', { name: /Room 202.*Already booked/ })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Assign room 202' })).toBeDisabled();
  expect(writes).toEqual([{ path: '/hotels/1/bookings/21/assign-room', method: 'PATCH', body: { roomId: 12 } }]);

  await dialog.getByRole('radio', { name: /Room 203/ }).check();
  await dialog.getByRole('button', { name: 'Assign room 203' }).click();
  await expect(dialog).toBeHidden();
  await expect(booking(page)).toBeVisible();
  await expect.poll(() => detailReads.at(-1)).toBe('13');
  expect(writes.at(-1)).toEqual({
    path: '/hotels/1/bookings/21/assign-room',
    method: 'PATCH',
    body: { roomId: 13 },
  });
});

test('occupied transfer requires acknowledgement and sends one guarded write', async ({ page }) => {
  let releaseTransfer!: () => void;
  const transferResponse = new Promise<void>((resolve) => {
    releaseTransfer = resolve;
  });
  const { writes, detailReads } = await setup(page, { occupied: true, transferResponse });
  await page.goto(bookingPath);
  const panel = await assignmentPanel(page);
  await panel.getByRole('button', { name: 'Transfer room', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Transfer occupied guest' });
  await expect(dialog.getByRole('radio', { name: /Room 201.*Assigned now/ })).toBeDisabled();
  await expect(dialog.getByRole('radio', { name: /Room 204.*Not ready/ })).toBeDisabled();
  await dialog.getByRole('radio', { name: /Room 202/ }).check();
  const reason = dialog.getByLabel('Reason for transfer');
  const acknowledgement = dialog.getByRole('checkbox', { name: /guest and belongings have moved/ });
  const submit = dialog.getByRole('button', { name: 'Transfer to room 202' });
  await reason.fill('Too short');
  await acknowledgement.check();
  await expect(submit).toBeDisabled();
  await reason.fill('  Guest requested a quieter room.  ');
  await expect(acknowledgement).not.toBeChecked();
  await expect(submit).toBeDisabled();
  await acknowledgement.check();
  await submit.click();
  try {
    await expect(dialog.getByRole('button', { name: 'Saving room…' })).toBeDisabled();
    await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeVisible();
    expect(writes).toEqual([
      {
        path: '/hotels/1/bookings/21/transfer-room',
        method: 'POST',
        body: { roomId: 12, fromRoomId: 11, reason: 'Guest requested a quieter room.', guestMoved: true },
      },
    ]);
  } finally {
    releaseTransfer();
  }
  await expect(dialog).toBeHidden();
  await expect(panel.getByText('Room 202', { exact: true })).toBeVisible();
  expect(detailReads.at(-1)).toBe('12');
});

test('Escape closes an idle picker and returns to booking details', async ({ page }) => {
  const { writes } = await setup(page, { occupied: true });
  await page.goto(bookingPath);
  const trigger = (await assignmentPanel(page)).getByRole('button', { name: 'Transfer room', exact: true });
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Transfer occupied guest' });
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(booking(page)).toBeVisible();
  await expect(trigger).toBeFocused();
  expect(writes).toEqual([]);
});

test('assignment permission alone cannot transfer an occupied room', async ({ page }) => {
  const { writes } = await setup(page, { occupied: true, transferPermission: false });
  await page.goto(bookingPath);
  await expect(
    (await assignmentPanel(page)).getByRole('button', { name: 'Transfer room', exact: true }),
  ).toBeDisabled();
  await expect(page.getByRole('dialog', { name: 'Transfer occupied guest' })).toHaveCount(0);
  expect(writes).toEqual([]);
});
