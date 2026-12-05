import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { canSaveGroupMove, canSavePricedAmendment } from '../../../api/stayAmendmentPreview';
import type { RoomCalendarData } from '../../../api/liveRoomCalendar';
import { parseDay } from '../calendarDate';
import { dayText } from '../calendarPeriod';
import type { useCalendarBookingMove } from '../hooks/useCalendarBookingMove';

type CalendarMoveDialogsProps = {
  hotelId: string | null | undefined;
  today: string;
  data?: RoomCalendarData;
  canMoveDates: boolean;
  canMoveToPast: boolean;
  bookingMove: ReturnType<typeof useCalendarBookingMove>;
};

export function CalendarMoveDialogs({
  hotelId,
  today,
  data,
  canMoveDates,
  canMoveToPast,
  bookingMove,
}: CalendarMoveDialogsProps) {
  const {
    draggingBooking,
    dropPreview,
    moveError,
    move,
    setMoveError,
    manualMove,
    manualDialog,
    closeManualMove,
    reviewManualMove,
    setManualMove,
    confirmDialog,
    moveBusy,
    closeConfirmation,
    changeMovePricing,
    confirmMove,
  } = bookingMove;
  return (
    <>
      {draggingBooking && (
        <div className={'lrc-drop-feedback' + (dropPreview?.reason ? ' is-invalid' : '')} role="status">
          {dropPreview ? (
            <>
              <strong>
                {dropPreview.reason ? 'Cannot move: ' + dropPreview.reason : 'Release to review move'}
              </strong>
              <div>
                Room {data?.rooms.find((room) => room.id === dropPreview.roomId)?.number ?? dropPreview.roomId} ·{' '}
                {dropPreview.start} – {dropPreview.end} ·{' '}
                {(parseDay(dropPreview.end).getTime() - parseDay(dropPreview.start).getTime()) / 86400000} night(s)
              </div>
              {!dropPreview.reason && <small>Availability and pricing checked on review.</small>}
            </>
          ) : (
            <strong>Drag to a destination room and date.</strong>
          )}
        </div>
      )}
      {moveError && (!move || move.hotelId !== hotelId) && (
        <p role="alert" className="lrc-modal-warning">
          {moveError}{' '}
          <button type="button" className="btn-inline" onClick={() => setMoveError('')}>
            Dismiss
          </button>
        </p>
      )}
      {manualMove &&
        manualMove.hotelId === hotelId &&
        createPortal(
          <dialog
            ref={manualDialog}
            className="billing-action-modal"
            aria-label="Choose booking destination"
            style={{
              margin: 'auto',
              width: 'min(420px, calc(100% - 32px))',
              maxHeight: 'calc(100dvh - 32px)',
              overflowY: 'auto',
              background: 'var(--surface)',
              color: 'var(--text)',
            }}
            onCancel={(event) => {
              event.preventDefault();
              closeManualMove();
            }}
          >
            <form
              className="billing-payment-fields"
              onSubmit={(event) => {
                event.preventDefault();
                void reviewManualMove();
              }}
            >
              <h2>Move booking</h2>
              <p>{manualMove.booking.guestName ?? manualMove.booking.reference}</p>
              <label>
                New arrival
                <input
                  type="date"
                  className="wizard-input"
                  required
                  min={canMoveToPast ? undefined : today}
                  value={manualMove.day}
                  onChange={(event) => {
                    const day = event.target.value;
                    setManualMove((previous) =>
                      previous
                        ? {
                            ...previous,
                            day,
                            roomId:
                              previous.booking.groupId && day !== previous.booking.checkIn
                                ? previous.booking.roomId
                                : previous.roomId,
                          }
                        : null,
                    );
                  }}
                />
              </label>
              <label>
                Destination room
                <select
                  className="wizard-input"
                  value={manualMove.roomId}
                  disabled={!!manualMove.booking.groupId && manualMove.day !== manualMove.booking.checkIn}
                  onChange={(event) => {
                    const roomId = event.target.value;
                    setManualMove((previous) => (previous ? { ...previous, roomId } : null));
                  }}
                >
                  {data?.rooms
                    .filter(
                      (room) =>
                        room.roomTypeId ===
                        data.rooms.find((source) => source.id === manualMove.booking.roomId)?.roomTypeId,
                    )
                    .map((room) => (
                      <option key={room.id} value={room.id}>
                        Room {room.number}
                      </option>
                    ))}
                </select>
              </label>
              {manualMove.booking.groupId && (
                <p className="desk-muted">
                  Date changes move every linked room. Change only the room to keep the current dates.
                </p>
              )}
              <p className="desk-muted">
                Choose from the rooms currently loaded in the calendar. Stay length remains unchanged.
              </p>
              <div className="lrc-booking-actions">
                <button type="button" className="btn-inline" onClick={closeManualMove}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={
                    !canMoveDates ||
                    !manualMove.day ||
                    (!canMoveToPast && manualMove.day < today) ||
                    (manualMove.day === manualMove.booking.checkIn &&
                      manualMove.roomId === manualMove.booking.roomId)
                  }
                >
                  Review move
                </button>
              </div>
            </form>
          </dialog>,
          document.body,
        )}
      {move &&
        move.hotelId === hotelId &&
        createPortal(
          <div
            className="lrc-modal-backdrop"
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 9999,
              display: 'grid',
              placeItems: 'center',
              background: 'rgba(0,0,0,.45)',
            }}
          >
            <dialog
              ref={confirmDialog}
              aria-label="Move booking"
              onCancel={(event) => {
                event.preventDefault();
                if (!moveBusy) closeConfirmation(true);
              }}
              className="lrc-modal lrc-move-dialog"
              style={{
                background: 'var(--surface)',
                color: 'var(--text)',
                padding: 24,
                borderRadius: 12,
                margin: 'auto',
                maxHeight: 'calc(100dvh - 32px)',
                overflowY: 'auto',
                width: 'min(420px, calc(100% - 32px))',
              }}
            >
              <header className="lrc-move-header">
                <h2>{move.groupId ? 'Move all linked rooms?' : 'Move booking?'}</h2>
                <button
                  type="button"
                  className="btn-inline"
                  aria-label="Close move confirmation"
                  disabled={moveBusy}
                  onClick={() => {
                    closeConfirmation();
                  }}
                >
                  {' '}
                  <X size={18} />
                </button>
              </header>
              {!move.groupId && (
                <p>
                  Room {data?.rooms.find((r) => r.id === move.fromRoomId)?.number ?? move.fromRoomId} → Room{' '}
                  {data?.rooms.find((r) => r.id === move.roomId)?.number ?? move.roomId}
                </p>
              )}
              {move.roomOnly && <p>Room assignment only. Stay dates and room charges remain unchanged.</p>}
              <div className="lrc-move-dates">
                <small>Proposed stay</small>
                <strong>
                  {dayText(move.checkIn, { month: 'short', day: 'numeric', year: 'numeric' })} –{' '}
                  {dayText(move.checkOut, { month: 'short', day: 'numeric', year: 'numeric' })}
                </strong>
                <small>
                  {(parseDay(move.checkOut).getTime() - parseDay(move.checkIn).getTime()) / 86400000} night(s)
                </small>
              </div>
              {moveBusy && <p role="status">Checking booking…</p>}
              {!move.roomOnly && (
                <label>
                  Room pricing
                  <select
                    className="wizard-input"
                    value={move.pricingMode ?? 'reprice'}
                    disabled={moveBusy}
                    onChange={(event) =>
                      void changeMovePricing(event.target.value === 'keep_original' ? 'keep_original' : 'reprice')
                    }
                  >
                    <option value="reprice">Apply new rate</option>
                    <option
                      value="keep_original"
                      disabled={
                        !(move.groupId
                          ? move.groupReview?.rooms.every((room) => room.keepOriginalAvailable)
                          : move.review?.keepOriginalAvailable) &&
                        (move.pricingMode ?? 'reprice') !== 'keep_original'
                      }
                    >
                      Keep original price
                    </option>
                  </select>
                </label>
              )}
              {move.review && (
                <>
                  <p>
                    Original dates: {move.review.oldCheckIn} – {move.review.oldCheckOut}
                  </p>
                  <p>
                    Original room charges:{' '}
                    {new Intl.NumberFormat('en-PH', { style: 'currency', currency: move.review.currency }).format(
                      move.review.originalRoomSubtotalMinor / 100,
                    )}
                  </p>
                  <p>
                    New room charges:{' '}
                    {new Intl.NumberFormat('en-PH', { style: 'currency', currency: move.review.currency }).format(
                      move.review.proposedRoomSubtotalMinor / 100,
                    )}
                  </p>
                  {!canSavePricedAmendment(move.review) && (
                    <p role="alert">This change requires a separate financial correction or is not enabled.</p>
                  )}
                </>
              )}
              {move.groupReview && (
                <section aria-label="Consolidated room pricing">
                  <p>{move.groupReview.rooms.length} linked rooms · Existing room assignments retained</p>
                  <p>
                    Original dates: {move.groupReview.rooms[0].oldCheckIn} –{' '}
                    {move.groupReview.rooms[0].oldCheckOut}
                  </p>
                  <p>
                    Original room charges:{' '}
                    {new Intl.NumberFormat('en-PH', {
                      style: 'currency',
                      currency: move.groupReview.rooms[0].currency,
                    }).format(
                      move.groupReview.rooms.reduce((sum, room) => sum + room.originalRoomSubtotalMinor, 0) / 100,
                    )}
                  </p>
                  <p>
                    New room charges:{' '}
                    {new Intl.NumberFormat('en-PH', {
                      style: 'currency',
                      currency: move.groupReview.rooms[0].currency,
                    }).format(
                      move.groupReview.rooms.reduce((sum, room) => sum + room.proposedRoomSubtotalMinor, 0) / 100,
                    )}
                  </p>
                  {!canSaveGroupMove(move.groupReview) && (
                    <p role="alert">A linked room requires separate financial review.</p>
                  )}
                </section>
              )}
              {move.review && (
                <p className="lrc-move-difference">
                  Price difference{' '}
                  <strong>
                    {new Intl.NumberFormat('en-PH', {
                      style: 'currency',
                      currency: move.review.currency,
                      signDisplay: 'exceptZero',
                    }).format(move.review.differenceMinor / 100)}
                  </strong>
                </p>
              )}
              {move.groupReview && (
                <p className="lrc-move-difference">
                  Total price difference{' '}
                  <strong>
                    {new Intl.NumberFormat('en-PH', {
                      style: 'currency',
                      currency: move.groupReview.rooms[0].currency,
                      signDisplay: 'exceptZero',
                    }).format(move.groupReview.rooms.reduce((sum, room) => sum + room.differenceMinor, 0) / 100)}
                  </strong>
                </p>
              )}
              {moveError && (
                <p role="alert" className="lrc-move-error">
                  {moveError}
                </p>
              )}
              <div className="lrc-booking-actions">
                <button
                  type="button"
                  className="btn-inline"
                  disabled={moveBusy}
                  onClick={() => {
                    closeConfirmation();
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={
                    moveBusy ||
                    !canMoveDates ||
                    (move.checkIn < today && !canMoveToPast) ||
                    (!move.roomOnly &&
                      (move.groupId
                        ? !move.groupReview || !canSaveGroupMove(move.groupReview)
                        : !move.review || !canSavePricedAmendment(move.review)))
                  }
                  onClick={() => void confirmMove()}
                >
                  Confirm move
                </button>
              </div>
            </dialog>
          </div>,
          document.body,
        )}
    </>
  );
}
