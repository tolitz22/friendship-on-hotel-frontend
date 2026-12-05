import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link } from '@tanstack/react-router';
import { AlertTriangle, ArrowUpRight, BedDouble, CalendarDays, Info, Lock, Unlock, X } from 'lucide-react';
import type { useLiveReservationDetail } from '../../../api/liveReservations';
import type { useLiveFolioLedger } from '../../../api/liveFinance';
import { addDays } from '../calendarDate';
import { dayText } from '../calendarPeriod';
import type { CalendarBlock, CalendarBooking, CalendarSelection, OpenCalendarCell } from '../calendarRecords';

type CalendarRoomScheduleProps = {
  selected: CalendarSelection;
  hotelId: string | null | undefined;
  today: string;
  departure: string;
  selectedBookings: CalendarBooking[];
  selectedBlocks: CalendarBlock[];
  overlappingBookings: CalendarBooking[];
  reservation: ReturnType<typeof useLiveReservationDetail>;
  folio: ReturnType<typeof useLiveFolioLedger>;
  canExtend: boolean;
  canRelease: boolean;
  rangeValid: boolean;
  rangeConflict: boolean;
  extendsOutsideVisible: boolean;
  canStartBooking: boolean;
  canStartBlock: boolean;
  openBlockAction: (block?: CalendarBlock) => void;
  openCell: OpenCalendarCell;
  setDeparture: (day: string) => void;
  closeSchedule: () => void;
  restoreFocus: () => void;
};

export function CalendarRoomSchedule({
  selected,
  hotelId,
  today,
  departure,
  selectedBookings,
  selectedBlocks,
  overlappingBookings,
  reservation,
  folio,
  canExtend,
  canRelease,
  rangeValid,
  rangeConflict,
  extendsOutsideVisible,
  canStartBooking,
  canStartBlock,
  openBlockAction,
  openCell,
  setDeparture,
  closeSchedule,
  restoreFocus,
}: CalendarRoomScheduleProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeSchedule();
      }
      if (event.key === 'Tab') {
        const root = document.getElementById('lrc-room-dialog');
        if (!root) return;
        const focusable = Array.from(
          root.querySelectorAll<HTMLElement>(
            'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled])',
          ),
        );
        if (!focusable.length) return;
        const first = focusable[0],
          last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', close);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', close);
      restoreFocus();
    };
  }, [selected, closeSchedule, restoreFocus]);
  return createPortal(
    <div
      className="lrc-modal-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(8,12,22,.76)',
        display: 'flex',
        alignItems: 'stretch',
        justifyContent: 'flex-end',
        padding: 0,
        backdropFilter: 'blur(3px)',
      }}
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeSchedule();
      }}
    >
      <section
        id="lrc-room-dialog"
        className="lrc-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="lrc-details-title"
        aria-describedby="lrc-details-context"
        style={{
          width: 'min(100%,460px)',
          height: '100%',
          maxHeight: '100vh',
          overflowY: 'auto',
          borderRadius: 0,
          background: 'var(--surface)',
          color: 'var(--text)',
          border: '1px solid var(--border)',
          boxShadow: '0 24px 70px rgba(0,0,0,.42)',
        }}
      >
        <header
          className="lrc-modal-header"
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 15,
            padding: '22px 24px 18px',
            borderBottom: '1px solid var(--border)',
          }}
        >
          <div>
            <span className="lrc-modal-eyebrow">ROOM SCHEDULE · {selected.day}</span>
            <h2 id="lrc-details-title" style={{ fontSize: 24, margin: '6px 0' }}>
              Room {selected.room.number}
            </h2>
            <p
              id="lrc-details-context"
              style={{ fontSize: 12, margin: 0, color: 'var(--muted)', lineHeight: 1.6 }}
            >
              {selected.room.roomTypeName}
              {selected.room.floor === null ? '' : ' · Floor ' + selected.room.floor}
              <br />
              {dayText(selected.day, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="btn-inline lrc-modal-close"
            aria-label="Close room details"
            onClick={() => closeSchedule()}
          >
            <X size={18} />
          </button>
        </header>
        <div className="lrc-modal-body" style={{ display: 'grid', gap: 16, padding: '20px 24px' }}>
          {selectedBookings.length === 0 && selectedBlocks.length === 0 && (
            <div className="lrc-modal-state">
              <BedDouble size={22} />
              <div>
                <strong>No assigned booking</strong>
                <p>
                  This room has no recorded assignment for this date. Check housekeeping readiness and availability
                  before accepting a guest.
                </p>
              </div>
            </div>
          )}
          {selectedBookings.length > 0 && (
            <div className="lrc-modal-section">
              <h3>Bookings ({selectedBookings.length})</h3>
              {selectedBookings.map((booking) => (
                <div key={booking.id + '-' + booking.checkIn} className="lrc-modal-booking">
                  <div className="lrc-modal-line">
                    <strong>{booking.guestName ?? booking.reference}</strong>
                    <span>{booking.status?.replaceAll('_', ' ') ?? 'Status unknown'}</span>
                  </div>
                  {booking.guestName && <p className="lrc-modal-guest-ref">Booking: {booking.reference}</p>}
                  {booking.groupId && (
                    <p className="lrc-modal-guest-ref">
                      Group:{' '}
                      <strong>
                        {booking.groupName} · {booking.groupReference}
                      </strong>
                    </p>
                  )}
                  <p>
                    <strong>Arrival:</strong>{' '}
                    {dayText(booking.checkIn, { month: 'short', day: 'numeric', year: 'numeric' })}
                  </p>
                  <p>
                    <strong>Departure:</strong>{' '}
                    {dayText(booking.checkOut, { month: 'short', day: 'numeric', year: 'numeric' })}
                  </p>
                  <p>
                    <strong>Stay:</strong>{' '}
                    {(Date.parse(booking.checkOut + 'T00:00:00Z') - Date.parse(booking.checkIn + 'T00:00:00Z')) /
                      86400000}{' '}
                    night(s)
                  </p>
                  <div className="lrc-booking-actions">
                    <button
                      type="button"
                      className="lrc-modal-action"
                      onClick={() => openCell(selected.room, selected.day, undefined, booking.id)}
                    >
                      Manage booking <ArrowUpRight size={15} />
                    </button>
                    <Link
                      to="/billing"
                      search={{
                        booking: booking.id,
                        group: booking.groupId ?? undefined,
                        hotel: hotelId ?? undefined,
                        checkIn: booking.checkIn,
                        checkOut: booking.checkOut,
                      }}
                      className="lrc-modal-action"
                      onClick={() => closeSchedule()}
                    >
                      View folio <ArrowUpRight size={15} />
                    </Link>
                    {canExtend && booking.status === 'checked_in' && (
                      <button
                        type="button"
                        className="lrc-modal-action"
                        onClick={() => openCell(selected.room, selected.day, undefined, booking.id, 'extend')}
                      >
                        Extend stay <ArrowUpRight size={15} />
                      </button>
                    )}
                    {booking.groupId && (
                      <Link
                        to="/group-reservations"
                        search={{ group: booking.groupId, hotel: hotelId ?? undefined }}
                        className="lrc-modal-action"
                        onClick={() => closeSchedule()}
                      >
                        Open group <ArrowUpRight size={15} />
                      </Link>
                    )}
                  </div>
                </div>
              ))}
              {selectedBookings.length === 1 && (
                <div className="lrc-modal-extra" aria-live="polite">
                  {reservation.isPending && <p>Refreshing reservation status…</p>}
                  {reservation.isError && (
                    <p>Current status could not be verified. Open the reservation for the latest details.</p>
                  )}
                  {reservation.data && (
                    <p>
                      Verified status:{' '}
                      <strong>{reservation.data.lifecycleState?.replaceAll('_', ' ') ?? 'Unknown'}</strong> · Room{' '}
                      {selected.room.number}
                    </p>
                  )}
                </div>
              )}
              {selectedBookings.length === 1 && folio.isSuccess && (
                <div className="lrc-folio-preview">
                  <strong>Recorded billing summary</strong>
                  <div>
                    <span>Staff-confirmed payment evidence</span>
                    <b>
                      {new Intl.NumberFormat('en-PH', {
                        style: 'currency',
                        currency: folio.data.data.summary.currency,
                      }).format(folio.data.data.summary.staffConfirmedPaymentsMinor / 100)}
                    </b>
                  </div>
                  <div>
                    <span>Pending payment evidence</span>
                    <b>
                      {new Intl.NumberFormat('en-PH', {
                        style: 'currency',
                        currency: folio.data.data.summary.currency,
                      }).format(folio.data.data.summary.pendingReviewPaymentsMinor / 100)}
                    </b>
                  </div>
                  <p>
                    This is not a final bill, a settled balance, or independently verified cash. Review the folio
                    for details.
                  </p>
                </div>
              )}
              {selectedBookings.length === 1 && folio.isError && (
                <p className="lrc-modal-extra">
                  Billing details could not be loaded for this reservation. Use View folio to investigate.
                </p>
              )}
            </div>
          )}
          {selectedBlocks.length > 0 && (
            <div className="lrc-modal-section">
              <h3>Room blocks ({selectedBlocks.length})</h3>
              {selectedBlocks.map((block) => (
                <div className="lrc-modal-block" key={block.id}>
                  <strong>{block.reason}</strong>
                  <p>
                    {dayText(block.checkIn, { month: 'short', day: 'numeric' })} –{' '}
                    {dayText(block.checkOut, { month: 'short', day: 'numeric' })}
                  </p>
                  {canRelease && (
                    <button type="button" className="btn-inline" onClick={() => openBlockAction(block)}>
                      <Unlock size={15} /> Release block
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          {(selectedBookings.length + selectedBlocks.length > 1 || overlappingBookings.length > 0) && (
            <div className="lrc-modal-warning" role="alert">
              <AlertTriangle size={17} />
              <div>
                Overlapping booking or maintenance records detected. Review before changing inventory.
                {overlappingBookings.map((b) => (
                  <p key={b.id + '-' + b.checkIn}>
                    {b.reference}: {b.checkIn} – {b.checkOut}
                  </p>
                ))}
              </div>
            </div>
          )}
          {selected.day >= today && selectedBookings.length === 0 && selectedBlocks.length === 0 && (
            <div className="lrc-stay-picker">
              <label htmlFor="room-departure">Check-out date</label>
              <input
                id="room-departure"
                type="date"
                value={departure}
                min={addDays(selected.day, 1)}
                max={addDays(selected.day, 31)}
                onChange={(event) => setDeparture(event.target.value)}
              />
              <small>
                {rangeValid
                  ? (Date.parse(departure + 'T00:00:00Z') - Date.parse(selected.day + 'T00:00:00Z')) / 86400000 +
                    ' night(s)'
                  : 'Choose 1–31 nights after arrival'}
              </small>
              <div className="lrc-stay-presets" role="group" aria-label="Stay length">
                {[1, 2, 3, 7].map((n) => (
                  <button
                    type="button"
                    className="btn-inline"
                    key={n}
                    aria-pressed={departure === addDays(selected.day, n)}
                    onClick={() => setDeparture(addDays(selected.day, n))}
                  >
                    {n} {n === 1 ? 'night' : 'nights'}
                  </button>
                ))}
              </div>
              {rangeConflict && (
                <p role="alert" className="lrc-modal-warning">
                  This room already has a booking or maintenance block overlapping your chosen dates. Choose
                  another range.
                </p>
              )}
              {extendsOutsideVisible && (
                <p className="help-copy">
                  Part of this stay is outside the displayed calendar. Final availability must be checked when
                  booking.
                </p>
              )}
            </div>
          )}
          {canStartBlock && (
            <button type="button" className="lrc-block-action" onClick={() => openBlockAction()}>
              <Lock size={18} />
              <span>
                <strong>Block room</strong>
                <small>Make this room unavailable for the selected nights</small>
              </span>
            </button>
          )}
          {canStartBooking && (
            <div className="lrc-modal-tip">
              <CalendarDays size={18} />
              <div>
                <strong>Start a booking for this date</strong>
                <p>
                  We'll carry this room and check-in date to the booking form. You'll choose a guest and rate
                  before confirming.
                </p>
              </div>
            </div>
          )}
          {selectedBookings.length === 0 && selectedBlocks.length === 0 && selected.day < today && (
            <p className="lrc-modal-warning">
              This date has passed. Select today or a future night to create a booking.
            </p>
          )}
          <p className="lrc-modal-hint">
            <Info size={16} /> The schedule is informational. Empty cells do not guarantee a room is clean,
            unoccupied, or sellable.
          </p>
        </div>
        <footer
          className="lrc-modal-footer"
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            alignItems: 'center',
            gap: 10,
            padding: '16px 24px',
            borderTop: '1px solid var(--border)',
            flexWrap: 'wrap',
          }}
        >
          <button type="button" className="btn-inline" onClick={() => closeSchedule()}>
            Close
          </button>
          {canStartBooking ? (
            <Link
              to="/reservations"
              search={{
                room: selected.room.id,
                roomNumber: selected.room.number,
                checkIn: selected.day,
                checkOut: departure,
              }}
              className="btn-primary"
              onClick={() => closeSchedule()}
            >
              New booking <ArrowUpRight size={16} />
            </Link>
          ) : (
            <Link to="/reservations" className="btn-primary" onClick={() => closeSchedule()}>
              View bookings <ArrowUpRight size={16} />
            </Link>
          )}
        </footer>
      </section>
    </div>,
    document.body,
  );
}
