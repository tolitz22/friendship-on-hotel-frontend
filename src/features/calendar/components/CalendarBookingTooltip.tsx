import { createPortal } from 'react-dom';
import { parseDay } from '../calendarDate';
import { dayText } from '../calendarPeriod';
import { statusLabel, type CalendarRoom, type RackEntry } from '../calendarRecords';

export type BookingTooltip = {
  hotelId: string;
  room: CalendarRoom;
  item: RackEntry;
  overlap: boolean;
  x: number;
  y: number;
};

export function CalendarBookingTooltip({ bookingTooltip }: { bookingTooltip: BookingTooltip }) {
  return createPortal(
    <div
      id="lrc-booking-tooltip"
      role="tooltip"
      className="lrc-booking-tooltip"
      style={{
        position: 'fixed',
        left: bookingTooltip.x,
        top: bookingTooltip.y,
        zIndex: 1000,
        width: 280,
        maxWidth: 'calc(100vw - 16px)',
        pointerEvents: 'none',
        background: 'var(--surface)',
        color: 'var(--text)',
        border: '1px solid var(--border)',
        borderRadius: 10,
        padding: 12,
        boxShadow: '0 8px 24px rgba(0,0,0,.18)',
        fontSize: 12,
        display: 'grid',
        gap: 6,
      }}
    >
      <strong>
        {bookingTooltip.item.kind === 'booking'
          ? (bookingTooltip.item.guestName ?? bookingTooltip.item.reference)
          : 'Room block'}
      </strong>
      <span>
        {bookingTooltip.item.kind === 'booking'
          ? bookingTooltip.item.reference + ' · ' + statusLabel(bookingTooltip.item.status ?? 'unknown')
          : (bookingTooltip.item.reason ?? 'Maintenance')}
      </span>
      <span>
        Room {bookingTooltip.room.number} · {bookingTooltip.room.roomTypeName}
      </span>
      <span>
        {dayText(bookingTooltip.item.checkIn, { month: 'short', day: 'numeric', year: 'numeric' })} –{' '}
        {dayText(bookingTooltip.item.checkOut, { month: 'short', day: 'numeric', year: 'numeric' })}
      </span>
      <span>
        {(parseDay(bookingTooltip.item.checkOut).getTime() - parseDay(bookingTooltip.item.checkIn).getTime()) /
          86400000}{' '}
        night(s){bookingTooltip.item.isComplimentary ? ' · Complimentary' : ''}
      </span>
      {bookingTooltip.item.groupName && (
        <span>
          {bookingTooltip.item.groupName}
          {bookingTooltip.item.groupReference ? ' · ' + bookingTooltip.item.groupReference : ''}
        </span>
      )}
      {bookingTooltip.overlap && <strong>Overlapping records — review required</strong>}
    </div>,
    document.body,
  );
}
