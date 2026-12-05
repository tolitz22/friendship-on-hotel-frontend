import { expect, test, type Page } from '@playwright/test';

const origin = 'http://127.0.0.1:5174';
const checkIn = '2026-12-08';
const checkOut = '2026-12-10';
const roomId = '11';
const roomNumber = '203';

async function setup(
  page: Page,
  { role = 'admin', rejectedTaskGate }: { role?: string; rejectedTaskGate?: Promise<void> } = {},
) {
  let rejectNextTask = !!rejectedTaskGate;
  const taskRequests: { hotel: string; room: string | null; queue: string | null }[] = [];
  const writes: string[] = [];

  await page.clock.setFixedTime(new Date('2026-12-08T04:00:00Z'));
  await page.addInitScript(() => {
    sessionStorage.setItem('foh.staff.bearer.v1', 'arrival-housekeeping-fixture');
    if (!sessionStorage.getItem('foh.staff.hotel.v1')) {
      sessionStorage.setItem('foh.staff.hotel.v1', '1');
    }
  });
  await page.route('**/api/v1/**', async (route) => {
    const { pathname, searchParams } = new URL(route.request().url());
    const reply = (json: unknown, status = 200) => route.fulfill({ json, status });
    if (route.request().method() !== 'GET') {
      writes.push(pathname);
      return reply({ message: 'Writes are outside this fixture' }, 403);
    }
    if (pathname.endsWith('/auth/me')) {
      return reply({
        data: {
          id: '1',
          name: 'Fixture staff',
          email: 'staff@example.test',
          hotels: ['1', '2'].map((id) => ({
            id,
            name: 'Fixture Hotel ' + id,
            role,
            permissions: ['reservation.read', 'calendar.read', 'booking.check_in'],
          })),
        },
      });
    }
    const hotel = pathname.match(/\/hotels\/([12])(?:\/|$)/)?.[1];
    if (!hotel) return reply({ message: 'Outside booking fixture' }, 404);
    if (pathname.endsWith('/hotels/' + hotel)) {
      return reply({ data: { id: hotel, name: 'Fixture Hotel ' + hotel, timeZone: 'Asia/Manila' } });
    }
    const reservation = {
      id: '21',
      hotelId: hotel,
      reference: 'ARR-' + hotel,
      guestName: 'Arrival Guest',
      roomTypeId: '5',
      assignedRoomId: roomId,
      assignedRoomNumber: roomNumber,
      checkIn,
      checkOut,
      lifecycleState: 'confirmed',
    };
    if (pathname.endsWith('/reservation-records/21')) return reply({ data: reservation });
    if (pathname.endsWith('/reservation-records')) {
      return reply({
        data: [reservation],
        meta: { page: 1, perPage: 20, total: 1, totalPages: 1, isAvailability: false },
      });
    }
    if (pathname.endsWith('/room-calendar')) {
      return reply({
        data: {
          hotelId: hotel,
          start: searchParams.get('start'),
          end: searchParams.get('end'),
          focusedGroupId: null,
          rooms: [{ id: roomId, number: roomNumber, floor: 2, roomTypeId: '5', roomTypeName: 'Standard' }],
          bookings: [
            {
              id: '21',
              reference: 'ARR-' + hotel,
              roomId,
              checkIn,
              checkOut,
              status: 'confirmed',
              guestName: 'Arrival Guest',
              groupId: null,
              groupName: null,
              groupReference: null,
            },
          ],
          blocks: [],
          unassignedBookings: 0,
          unassignedGroupBookings: [],
          unassignedGroupTotal: 0,
          unassignedGroupTruncated: false,
        },
        meta: {
          page: 1,
          perPage: 30,
          total: 1,
          totalPages: 1,
          readOnly: true,
          checkoutDateExclusive: true,
          isActualPhysicalOccupancyEvidence: false,
        },
      });
    }
    if (pathname.endsWith('/readiness/enforcement-policy')) {
      return reply({
        data: {
          hotelId: hotel,
          enforceAtCheckIn: true,
          revision: 1,
          changedBy: null,
          updatedAt: null,
          requiresIndependentRoomInspection: true,
          paymentsOrIdentityVerified: false,
        },
      });
    }
    if (pathname.endsWith('/rooms/' + roomId + '/readiness')) {
      return reply({
        data: {
          hotelId: hotel,
          roomId,
          inspection: null,
          advisoryReady: false,
          enforcedAtCheckIn: true,
          inventoryGuaranteed: false,
          blockers: {
            activeInventoryBlockToday: false,
            activeRoomImpactMaintenance: false,
            latestTurnoverIncomplete: false,
            newTurnoverSinceInspection: false,
            unfinishedHousekeeping: true,
            newRoomWorkSinceInspection: false,
          },
        },
      });
    }
    if (pathname.endsWith('/housekeeping-tasks')) {
      const queue = searchParams.get('queue');
      taskRequests.push({ hotel, room: searchParams.get('room'), queue });
      const active = queue === 'active';
      const wrongRoom = active && rejectNextTask;
      if (wrongRoom) {
        rejectNextTask = false;
        await rejectedTaskGate;
      }
      const tasks = active
        ? [
            {
              id: '41',
              hotelId: hotel,
              roomId: wrongRoom ? '99' : roomId,
              roomNumber,
              type: 'checkout_clean',
              status: 'in_progress',
              assignedTo: null,
              assignedUserId: '4',
              assignedName: wrongRoom ? 'Other room cleaner' : 'Cleaner at Hotel ' + hotel,
              dueAt: null,
              completedAt: null,
              revision: 1,
              createdAt: checkIn,
            },
          ]
        : [];
      return reply({
        data: tasks,
        meta: {
          page: 1,
          perPage: queue === 'completed' ? 1 : 100,
          total: tasks.length,
          totalPages: tasks.length,
          determinesRoomReadiness: false,
        },
      });
    }
    return reply({ message: 'Outside booking fixture' }, 404);
  });
  return { taskRequests, writes };
}

const booking = (page: Page) => page.getByRole('dialog', { name: 'Booking details', exact: true });
const roomTasks = (page: Page) => page.getByRole('dialog', { name: 'Housekeeping for room ' + roomNumber });

async function openRoomTasks(page: Page) {
  await booking(page).getByRole('button', { name: 'Stay actions', exact: true }).click();
  const trigger = booking(page)
    .getByRole('region', { name: 'Assigned room inspection and housekeeping status' })
    .getByRole('button', { name: 'View room tasks', exact: true });
  await trigger.click();
  await expect(roomTasks(page)).toBeVisible();
  return trigger;
}

test('Bookings rejects another room’s task and restores focus after retry', async ({ page }) => {
  let releaseRejectedTask!: () => void;
  const rejectedTaskGate = new Promise<void>((resolve) => {
    releaseRejectedTask = resolve;
  });
  const { taskRequests, writes } = await setup(page, { rejectedTaskGate });
  await page.goto(origin + '/reservations?booking=21');
  const trigger = await openRoomTasks(page);
  const dialog = roomTasks(page);
  try {
    await expect(dialog.getByText('Loading hotel records…')).toBeVisible();
  } finally {
    releaseRejectedTask();
  }
  const feedback = dialog.getByRole('alert');
  await expect(feedback).toContainText('Unable to load this information');
  await expect(dialog.getByText('Other room cleaner')).toHaveCount(0);
  await feedback.getByRole('button', { name: 'Retry' }).click();
  await expect(dialog.getByText('Cleaning in progress · Cleaner at Hotel 1')).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Manage this task' })).toHaveAttribute(
    'href',
    '/housekeeping?task=%2241%22',
  );
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(booking(page)).toBeVisible();
  await expect(trigger).toBeFocused();
  expect(taskRequests.every((request) => request.room === roomNumber && request.hotel === '1')).toBeTruthy();
  expect([...new Set(taskRequests.map((request) => request.queue))].sort()).toEqual([
    'active',
    'completed',
    'pending_inspection',
  ]);
  expect(writes).toEqual([]);
});

test('Calendar opens the same room task dialog with front-desk permissions', async ({ page }, info) => {
  const { writes } = await setup(page, { role: 'front_desk' });
  await page.goto(origin + '/room-calendar?date=' + checkIn);
  if (info.project.name.includes('mobile')) {
    await page.getByRole('button', { name: 'View booking', exact: true }).click();
  } else {
    await page.getByRole('button', { name: /Open booking Arrival Guest in room 203/ }).click();
  }
  await openRoomTasks(page);
  const dialog = roomTasks(page);
  await expect(dialog.getByText('Cleaning in progress · Cleaner at Hotel 1')).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Manage this task' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Back to check-in' }).click();
  await expect(dialog).toBeHidden();
  await expect(booking(page)).toBeVisible();
  expect(writes).toEqual([]);
});

test('switching property reloads room tasks for the same room and booking IDs', async ({ page }, info) => {
  test.skip(info.project.name.includes('mobile'), 'Exercises the desktop property selector');
  const { taskRequests } = await setup(page);
  await page.goto(origin + '/reservations?booking=21');
  await openRoomTasks(page);
  await expect(roomTasks(page).getByText(/Cleaner at Hotel 1/)).toBeVisible();
  await roomTasks(page).getByRole('button', { name: 'Close room housekeeping' }).click();
  await booking(page).getByRole('button', { name: 'Close booking details' }).click();
  await page.getByLabel('Selected hotel').selectOption('2');
  await expect(page.getByLabel('Selected hotel')).toHaveValue('2');
  const row = page.getByRole('row').filter({ hasText: 'Arrival Guest' });
  await expect(row).toContainText('ARR-2');
  await row.getByRole('button', { name: 'Arrival Guest' }).click();
  await openRoomTasks(page);
  await expect(roomTasks(page).getByText(/Cleaner at Hotel 2/)).toBeVisible();
  await expect(roomTasks(page).getByText(/Cleaner at Hotel 1/)).toHaveCount(0);
  expect([...new Set(taskRequests.map((request) => request.hotel))]).toEqual(['1', '2']);
});
