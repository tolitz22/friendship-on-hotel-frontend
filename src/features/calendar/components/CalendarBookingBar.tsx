import type { CalendarRoom, RackEntry } from '../calendarRecords';
import type { RackBar } from '../roomRackLayout';
import type { KeyboardEvent, MouseEvent } from 'react';
import type { useCalendarBookingMove } from '../hooks/useCalendarBookingMove';
import type { OpenCalendarCell } from '../calendarRecords';

export type CalendarBarActions = {
  bookingMove: Pick<
    ReturnType<typeof useCalendarBookingMove>,
    'draggingBooking' | 'moveBusy' | 'beginBookingDrag' | 'clearBookingDrag'
  >;
  openContextMenu: (
    event: MouseEvent<HTMLButtonElement> | KeyboardEvent<HTMLButtonElement>,
    room: CalendarRoom,
    day: string,
    bookingId?: string,
    blockId?: string,
    allowMove?: boolean,
  ) => void;
  openManualMoveById: (event: KeyboardEvent<HTMLButtonElement>, bookingId: string, roomId: string) => void;
  openFromTrigger: (trigger: HTMLButtonElement, ...args: Parameters<OpenCalendarCell>) => void;
  showBookingTooltip: (trigger: HTMLButtonElement, room: CalendarRoom, item: RackEntry, overlap: boolean) => void;
  dismissTooltip: () => void;
};

type CalendarBookingBarProps = {
  bar: RackBar<RackEntry>;
  room: CalendarRoom;
  start: string;
  filtered: boolean;
  focusGroupId?: string;
  canMoveDates: boolean;
  tooltipId?: string;
  actions: CalendarBarActions;
};

export function CalendarBookingBar({
  bar,
  room,
  start,
  filtered,
  focusGroupId,
  canMoveDates,
  tooltipId,
  actions,
}: CalendarBookingBarProps) {
  const { bookingMove, openContextMenu, openFromTrigger, showBookingTooltip, dismissTooltip, openManualMoveById } =
    actions;
  const { draggingBooking, moveBusy, beginBookingDrag, clearBookingDrag } = bookingMove;
  const booking = bar.item.kind === 'booking';
  const canDragBar = booking && !filtered && !bar.overlap && !bar.clippedStart && bar.item.status === 'confirmed';
  const label = filtered
    ? 'Other status'
    : (booking && bar.item.isComplimentary ? 'COMP · ' : '') +
      (booking
        ? bar.item.groupName
          ? bar.item.groupName +
            ' (' +
            (bar.item.groupReference ?? 'group') +
            ') · ' +
            (bar.item.guestName || bar.item.reference)
          : bar.item.guestName || bar.item.reference
        : bar.item.reason || 'Maintenance');
  const visibleDay = bar.item.checkIn < start ? start : bar.item.checkIn;
  return (
    <button
      type="button"
      className={
        'rack-booking-bar ' +
        (filtered
          ? 'rack-bar-filtered'
          : booking
            ? bar.item.status === 'needs_review'
              ? 'rack-bar-conflict'
              : bar.item.status === 'checked_out'
                ? 'rack-bar-history'
                : bar.item.status === 'checked_in'
                  ? 'rack-bar-inhouse'
                  : bar.item.status === 'pending'
                    ? 'rack-bar-pending'
                    : 'rack-bar-reserved'
            : 'rack-bar-block') +
        (bar.overlap ? ' rack-bar-conflict' : '') +
        (booking && draggingBooking?.id === bar.item.id.slice(2) && draggingBooking.roomId === room.id
          ? ' rack-drag-source'
          : '') +
        (booking && focusGroupId && bar.item.groupId === focusGroupId ? ' rack-bar-group-focused' : '') +
        (booking && focusGroupId && bar.item.groupId !== focusGroupId ? ' rack-bar-group-muted' : '')
      }
      style={{
        gridColumn: bar.startColumn + ' / span ' + bar.span,
        gridRow: 1,
        alignSelf: 'start',
        marginTop: 'calc(var(--rack-bar-inset, 5px) + ' + bar.lane + ' * var(--rack-lane-height, 29px))',
      }}
      draggable={canMoveDates && !moveBusy && canDragBar}
      onDragStart={(event) => {
        if (beginBookingDrag(event, bar.item, canDragBar)) dismissTooltip();
      }}
      onDragEnd={clearBookingDrag}
      onKeyDown={(event) => {
        if (!filtered && (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))) {
          openContextMenu(
            event,
            room,
            visibleDay,
            booking ? bar.item.id.slice(2) : undefined,
            booking ? undefined : bar.item.id.slice(2),
            !bar.overlap,
          );
          return;
        }
        if (
          event.key.toLowerCase() === 'm' &&
          canMoveDates &&
          booking &&
          !filtered &&
          !bar.overlap &&
          bar.item.status === 'confirmed'
        )
          openManualMoveById(event, bar.item.id.slice(2), room.id);
      }}
      onContextMenu={(event) => {
        if (!filtered)
          openContextMenu(
            event,
            room,
            visibleDay,
            booking ? bar.item.id.slice(2) : undefined,
            booking ? undefined : bar.item.id.slice(2),
            !bar.overlap,
          );
      }}
      onMouseEnter={(event) => {
        if (!filtered) showBookingTooltip(event.currentTarget, room, bar.item, bar.overlap);
      }}
      onMouseLeave={dismissTooltip}
      onFocus={(event) => {
        if (!filtered && event.currentTarget.matches(':focus-visible'))
          showBookingTooltip(event.currentTarget, room, bar.item, bar.overlap);
      }}
      onBlur={dismissTooltip}
      aria-describedby={tooltipId}
      title={filtered ? 'Other status' : undefined}
      aria-keyshortcuts={
        canMoveDates && booking && !filtered && !bar.overlap && bar.item.status === 'confirmed' ? 'M' : undefined
      }
      aria-label={
        (booking ? 'Open booking ' : 'Inspect maintenance ') +
        label +
        ' in room ' +
        room.number +
        ' from ' +
        bar.item.checkIn +
        ' to ' +
        bar.item.checkOut
      }
      onClick={(event) => {
        dismissTooltip();
        if (!filtered && window.matchMedia('(pointer: coarse)').matches) {
          openContextMenu(
            event,
            room,
            visibleDay,
            booking ? bar.item.id.slice(2) : undefined,
            booking ? undefined : bar.item.id.slice(2),
            !bar.overlap,
          );
          return;
        }
        openFromTrigger(
          event.currentTarget,
          room,
          visibleDay,
          undefined,
          booking ? bar.item.id.slice(2) : undefined,
        );
      }}
    >
      <span className="rack-bar-label">
        {bar.clippedStart ? '‹ ' : ''}
        {label}
        {bar.clippedEnd ? ' ›' : ''}
      </span>
      {bar.overlap && (
        <span className="rack-bar-warning" aria-label="Overlapping records">
          !
        </span>
      )}
    </button>
  );
}
