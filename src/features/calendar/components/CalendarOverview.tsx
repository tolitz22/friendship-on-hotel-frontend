import { Link } from '@tanstack/react-router';
import { ArrowUpRight } from 'lucide-react';
import type { RoomCalendarData } from '../../../api/liveRoomCalendar';
import { dayText } from '../calendarPeriod';
import { CalendarLegend } from './CalendarLegend';

type CalendarOverviewProps = {
  data?: RoomCalendarData;
  hotelId: string | null | undefined;
  focusGroupId?: string;
  visibleRoomCount: number;
  totalRooms: number;
  bookingStatus: string;
  showCheckedOut: boolean;
  matchesBookingStatus: (status: string | null | undefined) => boolean;
};

export function CalendarOverview({
  data,
  hotelId,
  focusGroupId,
  visibleRoomCount,
  totalRooms,
  bookingStatus,
  showCheckedOut,
  matchesBookingStatus,
}: CalendarOverviewProps) {
  const unassignedCount = focusGroupId ? (data?.unassignedGroupTotal ?? 0) : (data?.unassignedBookings ?? 0);
  return (
    <>
      <div className="lrc-status-strip">
        {data && (
          <div className="lrc-operations-summary" aria-label="Room schedule overview">
            <div title="Rooms on this page out of the total matching rooms">
              <small>Rooms</small>
              <strong>
                {visibleRoomCount}/{totalRooms}
              </strong>
            </div>
            <div title="Assigned bookings matching the status filter on the current room page">
              <small>{bookingStatus === 'all' ? 'Assigned' : 'Matching'}</small>
              <strong>
                {
                  data.bookings.filter(
                    (b) => (showCheckedOut || b.status !== 'checked_out') && matchesBookingStatus(b.status),
                  ).length
                }
              </strong>
            </div>
            <div title="In-house reservations on the current room page">
              <small>In house</small>
              <strong>{data.bookings.filter((b) => (b.roomStatus ?? b.status) === 'checked_in').length}</strong>
            </div>
            <div title="Maintenance blocks on the current room page">
              <small>Blocks</small>
              <strong>{data.blocks.length}</strong>
            </div>
            <div
              title="Unassigned bookings across the hotel or selected group for these dates"
              className={unassignedCount > 0 ? 'lrc-unassigned-attention' : ''}
            >
              <small>{focusGroupId ? 'Group unassigned' : 'Unassigned'}</small>
              <strong>{unassignedCount}</strong>
              {unassignedCount > 0 &&
                (focusGroupId ? (
                  <Link to="/group-reservations" search={{ group: focusGroupId, hotel: hotelId ?? undefined }}>
                    Review group <ArrowUpRight size={13} />
                  </Link>
                ) : (
                  <Link to="/reservations">
                    Review bookings <ArrowUpRight size={13} />
                  </Link>
                ))}
            </div>
          </div>
        )}
        <CalendarLegend {...{ showCheckedOut, bookingStatus }} />
      </div>
      {data && data.unassignedGroupTotal > 0 && (
        <section className="lrc-group-lane" aria-label="Unassigned group bookings">
          <div className="lrc-group-lane-head">
            <div>
              <strong>Unassigned group bookings</strong>
              <p>Guest reservations awaiting a physical room assignment — not occupied rooms.</p>
            </div>
            <span>{data.unassignedGroupTotal} awaiting assignment</span>
          </div>
          <div className="lrc-group-items">
            {data.unassignedGroupBookings.map((booking) => (
              <div key={booking.bookingId} className="lrc-group-item">
                <div>
                  <strong>{booking.guestName ?? 'Guest name unavailable'}</strong>
                  <small>
                    {booking.groupName} · {booking.groupReference} · {booking.reference}
                  </small>
                  <small>
                    {dayText(booking.checkIn, { month: 'short', day: 'numeric', year: 'numeric' })}
                    {' – '}
                    {dayText(booking.checkOut, { month: 'short', day: 'numeric', year: 'numeric' })}
                  </small>
                </div>
                <Link to="/reservations" search={{ booking: booking.bookingId, deskAction: 'assign' }}>
                  Assign room <ArrowUpRight size={15} />
                </Link>
              </div>
            ))}
          </div>
          {data.unassignedGroupTruncated && (
            <p className="desk-muted">
              Only the first 50 unassigned group bookings are shown. Open Group Bookings or Bookings to find the
              remaining reservations.
            </p>
          )}
        </section>
      )}
    </>
  );
}
