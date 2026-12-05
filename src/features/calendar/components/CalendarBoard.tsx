import { Fragment } from 'react';
import type { CSSProperties } from 'react';
import { ArrowUpRight, AlertTriangle, ChevronDown, ChevronRight, Info, MoreHorizontal } from 'lucide-react';
import type { RoomCalendarData } from '../../../api/liveRoomCalendar';
import { parseDay } from '../calendarDate';
import { dayText, type CalendarMode, type CalendarPeriod } from '../calendarPeriod';
import {
  statusLabel,
  type CalendarBooking,
  type CalendarFloor,
  type CalendarRoom,
  type RackEntry,
} from '../calendarRecords';
import { projectRackBars } from '../roomRackLayout';
import type { useCalendarRangeDrag } from '../hooks/useCalendarRangeDrag';
import type { useCalendarBookingMove } from '../hooks/useCalendarBookingMove';
import { CalendarBookingBar, type CalendarBarActions } from './CalendarBookingBar';

type CalendarBoardActions = CalendarBarActions & {
  bookingMove: Pick<
    ReturnType<typeof useCalendarBookingMove>,
    'dropPreview' | 'dragOver' | 'dragLeave' | 'dropBooking'
  >;
  rangeDrag: ReturnType<typeof useCalendarRangeDrag>;
  openManualMove: (booking: CalendarBooking, trigger: HTMLElement) => void;
};

type CalendarBoardProps = {
  mode: CalendarMode;
  today: string;
  anchor: string;
  dates: CalendarPeriod;
  data: RoomCalendarData;
  roomFloors: CalendarFloor[];
  collapsedFloors: Set<number | null>;
  toggleFloor: (floor: number | null) => void;
  showCheckedOut: boolean;
  matchesBookingStatus: (status: string | null | undefined) => boolean;
  focusGroupId?: string;
  canExtend: boolean;
  canBlock: boolean;
  canMoveDates: boolean;
  activeTooltip?: { item: RackEntry; room: CalendarRoom } | null;
  actions: CalendarBoardActions;
};

export function CalendarBoard({
  mode,
  today,
  anchor,
  dates,
  data,
  roomFloors,
  collapsedFloors,
  toggleFloor,
  showCheckedOut,
  matchesBookingStatus,
  focusGroupId,
  canExtend,
  canBlock,
  canMoveDates,
  activeTooltip,
  actions,
}: CalendarBoardProps) {
  const { bookingMove, rangeDrag, openFromTrigger, openContextMenu, openManualMove } = actions;
  const { dropPreview, dragOver, dragLeave, dropBooking } = bookingMove;
  const { dragPreview, clearRangeDrag, startRange, extendRange, finishRange, consumeRangeClick } = rangeDrag;
  if (mode === 'day')
    return (
      <section className="lrc-day-list" aria-label="Daily room schedule">
        <p className="lrc-day-help">
          <Info size={16} /> Tap a room to view its schedule or select a check-out date. No assignment does not
          mean available or ready.
        </p>
        {roomFloors.map((group) => (
          <Fragment key={group.floor ?? 'unassigned'}>
            <div className="lrc-day-floor" role="heading" aria-level={3}>
              <button
                type="button"
                className="lrc-day-floor-toggle"
                aria-expanded={!collapsedFloors.has(group.floor)}
                onClick={() => toggleFloor(group.floor)}
              >
                {collapsedFloors.has(group.floor) ? (
                  <ChevronRight size={16} aria-hidden="true" />
                ) : (
                  <ChevronDown size={16} aria-hidden="true" />
                )}
                <strong>{group.label}</strong>
                <small>
                  {group.rooms.length} {group.rooms.length === 1 ? 'room' : 'rooms'}
                </small>
              </button>
            </div>
            {!collapsedFloors.has(group.floor) &&
              group.rooms.map((room) => {
                const bookings = data.bookings.filter(
                  (b) =>
                    b.roomId === room.id &&
                    (showCheckedOut || b.status !== 'checked_out') &&
                    b.checkIn <= anchor &&
                    anchor < b.checkOut,
                );
                const blocks = data.blocks.filter(
                  (b) => b.roomId === room.id && b.checkIn <= anchor && anchor < b.checkOut,
                );
                const shownBookings = bookings.filter((b) => matchesBookingStatus(b.status));
                const hiddenBookings = bookings.length - shownBookings.length;
                const overlap = bookings.length + blocks.length > 1;
                const state = blocks.length
                  ? 'Blocked'
                  : shownBookings.length
                    ? 'Assigned booking'
                    : hiddenBookings
                      ? 'Other booking status'
                      : 'No assigned booking';
                return (
                  <article key={room.id} className={'lrc-day-card' + (overlap ? ' lrc-day-overlap' : '')}>
                    <div className="lrc-day-card-head">
                      <div>
                        <strong>
                          {room.color && (
                            <span
                              className="lrc-room-color"
                              style={{ backgroundColor: room.color }}
                              aria-hidden="true"
                            />
                          )}
                          Room {room.number}
                        </strong>
                        <small>{room.roomTypeName}</small>
                      </div>
                      <span className={'lrc-day-status' + (blocks.length ? ' is-blocked' : '')}>{state}</span>
                    </div>
                    {overlap && (
                      <p className="lrc-day-warning">
                        <AlertTriangle size={15} /> Overlapping records · review required
                      </p>
                    )}
                    {hiddenBookings > 0 && (
                      <small className="lrc-filtered-note">
                        {hiddenBookings} assigned {hiddenBookings === 1 ? 'booking' : 'bookings'} with other status
                      </small>
                    )}
                    {shownBookings.map((b) => (
                      <div key={b.id} className="lrc-day-record">
                        <strong>{b.guestName ?? b.reference}</strong>
                        <small>
                          {b.reference} · {statusLabel(b.status ?? 'unknown')}
                        </small>
                        {b.groupName && (
                          <small>
                            Group: {b.groupName} · {b.groupReference}
                          </small>
                        )}
                        <small>
                          {dayText(b.checkIn, { month: 'short', day: 'numeric' })} –{' '}
                          {dayText(b.checkOut, { month: 'short', day: 'numeric' })}
                        </small>
                        <button
                          type="button"
                          className="btn-inline"
                          onClick={(event) => {
                            openFromTrigger(event.currentTarget, room, anchor, undefined, b.id);
                          }}
                        >
                          View booking <ArrowUpRight size={14} />
                        </button>
                        {canExtend && b.status === 'checked_in' && (
                          <button
                            type="button"
                            className="btn-inline"
                            onClick={(event) => {
                              openFromTrigger(event.currentTarget, room, anchor, undefined, b.id, 'extend');
                            }}
                          >
                            Extend stay
                          </button>
                        )}
                        {canMoveDates && !overlap && b.status === 'confirmed' && (
                          <button
                            type="button"
                            className="btn-inline"
                            onClick={(event) => openManualMove(b, event.currentTarget)}
                          >
                            Move booking
                          </button>
                        )}
                      </div>
                    ))}
                    {blocks.map((b) => (
                      <div key={b.id} className="lrc-day-record lrc-day-block">
                        <strong>{b.reason}</strong>
                        <small>
                          Maintenance block · {dayText(b.checkIn, { month: 'short', day: 'numeric' })} –{' '}
                          {dayText(b.checkOut, { month: 'short', day: 'numeric' })}
                        </small>
                        <button
                          type="button"
                          className="btn-inline lrc-day-action"
                          aria-label={'Actions for room ' + room.number + ' block'}
                          onClick={(event) => openContextMenu(event, room, anchor, undefined, b.id)}
                        >
                          <MoreHorizontal size={18} /> Block actions
                        </button>
                      </div>
                    ))}
                    {!bookings.length && !blocks.length && anchor >= today && canBlock && (
                      <button
                        type="button"
                        className="btn-inline lrc-day-action"
                        onClick={(event) => openContextMenu(event, room, anchor)}
                      >
                        <MoreHorizontal size={18} /> Room actions
                      </button>
                    )}
                    <button
                      type="button"
                      className={bookings.length || blocks.length || anchor < today ? 'btn-inline' : 'btn-primary'}
                      onClick={(event) => {
                        openFromTrigger(
                          event.currentTarget,
                          room,
                          anchor,
                          undefined,
                          shownBookings.length === 1 && !overlap ? shownBookings[0].id : undefined,
                        );
                      }}
                    >
                      {bookings.length || blocks.length || anchor < today
                        ? 'View room schedule'
                        : 'Choose stay dates'}{' '}
                      <ArrowUpRight size={16} />
                    </button>
                  </article>
                );
              })}
          </Fragment>
        ))}
      </section>
    );
  return (
    <div className="lrc-scroll rack-scroll" role="region" aria-label="Scrollable room rack" tabIndex={0}>
      <div
        className={'rack-timeline ' + (mode === 'month' ? 'rack-month' : 'rack-week')}
        style={
          {
            '--rack-days': dates.days.length,
            '--rack-day-width': mode === 'week' ? '116px' : '49px',
          } as CSSProperties
        }
      >
        <div className="rack-header">
          <div className="rack-room-head rack-sticky">Room / type</div>
          {dates.days.map((day) => (
            <div
              key={day}
              className={
                'rack-date-head ' +
                (day === today ? 'rack-today' : '') +
                (parseDay(day).getUTCDay() === 0 || parseDay(day).getUTCDay() === 6 ? ' rack-weekend' : '')
              }
            >
              <strong>{dayText(day, { day: 'numeric' })}</strong>
              <small>{dayText(day, { weekday: 'short' })}</small>
            </div>
          ))}
        </div>
        {roomFloors.map((group) => (
          <Fragment key={group.floor ?? 'unassigned'}>
            <div className="rack-floor-divider" role="heading" aria-level={3}>
              <button
                type="button"
                className="rack-floor-toggle"
                aria-expanded={!collapsedFloors.has(group.floor)}
                onClick={() => toggleFloor(group.floor)}
              >
                <span className="rack-floor-label rack-sticky">
                  {collapsedFloors.has(group.floor) ? (
                    <ChevronRight size={14} aria-hidden="true" />
                  ) : (
                    <ChevronDown size={14} aria-hidden="true" />
                  )}
                  <strong>{group.label}</strong>
                  <small>
                    {group.rooms.length} {group.rooms.length === 1 ? 'room' : 'rooms'}
                  </small>
                </span>
              </button>
            </div>
            {!collapsedFloors.has(group.floor) &&
              group.rooms.map((room) => {
                const entries: RackEntry[] = [
                  ...data.bookings
                    .filter((b) => b.roomId === room.id && (showCheckedOut || b.status !== 'checked_out'))
                    .map((b) => ({
                      ...b,
                      id: 'b-' + b.id,
                      kind: 'booking' as const,
                    })),
                  ...data.blocks
                    .filter((b) => b.roomId === room.id)
                    .map((b) => ({
                      ...b,
                      id: 'm-' + b.id,
                      kind: 'block' as const,
                      reference: b.reason,
                    })),
                ];
                const bars = projectRackBars(entries, { start: dates.start, end: dates.end });
                const lanes = Math.max(0, ...bars.map((b) => b.lane)) + 1;
                const rowHeight =
                  'max(var(--rack-row-min, 46px), calc(10px + ' + lanes + ' * var(--rack-lane-height, 29px)))';
                return (
                  <div className="rack-room-row" key={room.id} aria-label={'Room ' + room.number}>
                    <div
                      className="rack-room-name rack-sticky"
                      style={{ gridColumn: 1, gridRow: 1, minHeight: rowHeight }}
                    >
                      <strong>
                        {room.color && (
                          <span
                            className="lrc-room-color"
                            style={{ backgroundColor: room.color }}
                            aria-hidden="true"
                          />
                        )}
                        Room {room.number}
                      </strong>
                      <small>{room.roomTypeName}</small>
                    </div>
                    {dates.days.map((day, index) => {
                      const items = data.bookings.filter(
                        (b) =>
                          b.roomId === room.id &&
                          (showCheckedOut || b.status !== 'checked_out') &&
                          b.checkIn <= day &&
                          day < b.checkOut,
                      );
                      const blocks = data.blocks.filter(
                        (b) => b.roomId === room.id && b.checkIn <= day && day < b.checkOut,
                      );
                      const occupied = items.length > 0 || blocks.length > 0;
                      const highlighted =
                        dragPreview?.roomId === room.id && day >= dragPreview.start && day <= dragPreview.end;
                      const proposed =
                        dropPreview?.roomId === room.id && day >= dropPreview.start && day < dropPreview.end;
                      return (
                        <button
                          key={day}
                          type="button"
                          className={
                            'rack-day ' +
                            (day === today ? 'rack-current-day ' : '') +
                            (highlighted ? 'rack-range-preview ' : '') +
                            (occupied ? 'rack-occupied' : 'rack-empty') +
                            (proposed ? (dropPreview?.reason ? ' rack-drop-invalid' : ' rack-drop-valid') : '')
                          }
                          style={{ gridColumn: index + 2, gridRow: 1, minHeight: rowHeight }}
                          title={
                            occupied
                              ? 'View room ' + room.number + ' schedule on ' + day
                              : 'Choose room ' + room.number + ' on ' + day
                          }
                          aria-label={
                            'Room ' +
                            room.number +
                            ' on ' +
                            day +
                            ': ' +
                            (occupied ? 'assigned booking or maintenance block' : 'no assigned booking') +
                            '. View details'
                          }
                          onContextMenu={(event) => openContextMenu(event, room, day)}
                          onKeyDown={(event) => {
                            if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10'))
                              openContextMenu(event, room, day);
                          }}
                          onDragOver={(event) => dragOver(event, room.id, day)}
                          onDragLeave={(event) => dragLeave(event, room.id, day)}
                          onDrop={(event) => dropBooking(event, room.id, day)}
                          onPointerDown={(event) => startRange(event, room, day, occupied)}
                          onPointerEnter={(event) => extendRange(event, room, day)}
                          onPointerUp={(event) => finishRange(event, room, day)}
                          onPointerCancel={clearRangeDrag}
                          onClick={(event) => {
                            if (consumeRangeClick()) return;
                            if (window.matchMedia('(pointer: coarse)').matches) {
                              openContextMenu(event, room, day);
                              return;
                            }
                            openFromTrigger(event.currentTarget, room, day);
                          }}
                        >
                          {!occupied && <span aria-hidden="true">+</span>}
                        </button>
                      );
                    })}
                    {bars.map((bar) => {
                      const filtered = bar.item.kind === 'booking' && !matchesBookingStatus(bar.item.status);
                      const tooltipId =
                        !filtered && activeTooltip?.item.id === bar.item.id && activeTooltip.room.id === room.id
                          ? 'lrc-booking-tooltip'
                          : undefined;
                      return (
                        <CalendarBookingBar
                          key={bar.item.id + '-' + bar.item.checkIn + '-' + bar.item.checkOut}
                          bar={bar}
                          room={room}
                          start={dates.start}
                          filtered={filtered}
                          focusGroupId={focusGroupId}
                          canMoveDates={canMoveDates}
                          tooltipId={tooltipId}
                          actions={actions}
                        />
                      );
                    })}
                  </div>
                );
              })}
          </Fragment>
        ))}
      </div>
    </div>
  );
}
