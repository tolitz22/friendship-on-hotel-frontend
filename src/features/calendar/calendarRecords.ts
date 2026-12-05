import type { RoomCalendarData } from '../../api/liveRoomCalendar';

export type CalendarRoom = RoomCalendarData['rooms'][number];
export type CalendarBooking = RoomCalendarData['bookings'][number];
export type CalendarBlock = RoomCalendarData['blocks'][number];
export type CalendarSelection = { room: CalendarRoom; day: string; bookingId?: string; deskAction?: 'extend' };
export type OpenCalendarCell = (
  room: CalendarRoom,
  day: string,
  end?: string,
  bookingId?: string,
  deskAction?: 'extend',
) => void;
export type RackEntry = {
  id: string;
  roomId: string;
  checkIn: string;
  checkOut: string;
  kind: 'booking' | 'block';
  reference: string;
  status?: string | null;
  guestName?: string | null;
  reason?: string;
  isComplimentary?: boolean;
  groupId?: string | null;
  groupName?: string | null;
  groupReference?: string | null;
};

export const statusLabel = (status: string) =>
  (
    ({
      pending: 'Pending',
      confirmed: 'Confirmed',
      checked_in: 'Checked in',
      checked_out: 'Checked out',
      needs_review: 'Needs review',
      unknown: 'Unknown status',
    }) as Record<string, string>
  )[status] ?? status.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());

export function groupRoomsByFloor(visibleRooms: CalendarRoom[]) {
  const groups = new Map<number | null, RoomCalendarData['rooms']>();
  for (const room of visibleRooms) {
    const rooms = groups.get(room.floor) ?? [];
    rooms.push(room);
    groups.set(room.floor, rooms);
  }
  return Array.from(groups, ([floor, rooms]) => ({
    floor,
    rooms,
    label: floor === null ? 'Unassigned floor' : 'Floor ' + floor,
  })).sort((a, b) => (a.floor === null ? (b.floor === null ? 0 : 1) : b.floor === null ? -1 : a.floor - b.floor));
}
export type CalendarFloor = ReturnType<typeof groupRoomsByFloor>[number];

export const matchesStatus = (filter: string, status: string | null | undefined) =>
  filter === 'all' || (status ?? 'unknown') === filter;
