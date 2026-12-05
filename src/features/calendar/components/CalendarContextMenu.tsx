import type { RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { RoomCalendarData } from '../../../api/liveRoomCalendar';
import { addDays } from '../calendarDate';
import { dayText } from '../calendarPeriod';
import { roomHasConflict } from '../roomCalendarRange';
import type { CalendarBooking, CalendarRoom, OpenCalendarCell } from '../calendarRecords';
import type { useCalendarRoomBlock } from '../hooks/useCalendarRoomBlock';

export type CalendarContext = {
  hotelId: string;
  room: CalendarRoom;
  day: string;
  bookingId?: string;
  blockId?: string;
  allowMove: boolean;
  x: number;
  y: number;
};

type CalendarContextMenuProps = {
  contextMenu: CalendarContext;
  contextDialog: RefObject<HTMLDivElement | null>;
  contextTrigger: RefObject<HTMLButtonElement | null>;
  data?: RoomCalendarData;
  today: string;
  canBlock: boolean;
  canMoveDates: boolean;
  canExtend: boolean;
  canRelease: boolean;
  openCell: OpenCalendarCell;
  openBlock: ReturnType<typeof useCalendarRoomBlock>['openBlock'];
  openManualMove: (booking: CalendarBooking, trigger: HTMLElement) => void;
  closeContextMenu: (restore?: boolean) => void;
  dismissContextMenu: () => void;
  rememberTrigger: (trigger: HTMLButtonElement | null) => void;
};

export function CalendarContextMenu({
  contextMenu,
  contextDialog,
  contextTrigger,
  data,
  today,
  canBlock,
  canMoveDates,
  canExtend,
  canRelease,
  openCell,
  openBlock,
  openManualMove,
  closeContextMenu,
  dismissContextMenu,
  rememberTrigger,
}: CalendarContextMenuProps) {
  const menuBooking = contextMenu.bookingId
    ? data?.bookings.find((b) => b.id === contextMenu.bookingId && b.roomId === contextMenu.room.id)
    : undefined;
  const menuBlock = contextMenu.blockId
    ? data?.blocks.find((b) => b.id === contextMenu.blockId && b.roomId === contextMenu.room.id)
    : undefined;
  const menuVacant =
    !!data &&
    !contextMenu.bookingId &&
    !contextMenu.blockId &&
    contextMenu.day >= today &&
    !roomHasConflict(
      contextMenu.room.id,
      contextMenu.day,
      addDays(contextMenu.day, 1),
      data.bookings,
      data.blocks,
    );
  return createPortal(
    <div
      ref={contextDialog}
      role="group"
      aria-label="Calendar actions"
      className="lrc-context-menu"
      style={{
        position: 'fixed',
        left: contextMenu.x,
        top: contextMenu.y,
        zIndex: 10000,
        width: 224,
        maxWidth: 'calc(100vw - 16px)',
        maxHeight: 'calc(100dvh - 16px)',
        overflowY: 'auto',
        background: 'var(--surface)',
        color: 'var(--text)',
        border: '1px solid var(--border)',
        borderRadius: 8,
        padding: 6,
        boxShadow: '0 8px 24px rgba(0,0,0,.18)',
        display: 'grid',
        gap: 4,
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) dismissContextMenu();
      }}
    >
      <div className="lrc-context-heading">
        <strong>Room {contextMenu.room.number}</strong>
        <small>{dayText(contextMenu.day, { month: 'short', day: 'numeric', year: 'numeric' })}</small>
      </div>
      <button
        type="button"
        className="btn-inline"
        onClick={() => {
          rememberTrigger(contextTrigger.current);
          closeContextMenu(false);
          openCell(contextMenu.room, contextMenu.day, undefined, menuBooking?.id);
        }}
      >
        {menuBooking ? 'View booking' : menuBlock ? 'View room block' : 'View room schedule'}
      </button>
      {menuVacant && (
        <button
          type="button"
          className="btn-inline"
          onClick={() => {
            rememberTrigger(contextTrigger.current);
            closeContextMenu(false);
            openCell(contextMenu.room, contextMenu.day);
          }}
        >
          Choose booking dates
        </button>
      )}
      {menuVacant && canBlock && (
        <button
          type="button"
          className="btn-inline"
          onClick={() => {
            if (
              !openBlock({
                roomId: contextMenu.room.id,
                roomNumber: contextMenu.room.number,
                checkIn: contextMenu.day,
                checkOut: addDays(contextMenu.day, 1),
                reason: '',
              })
            )
              return;
            rememberTrigger(contextTrigger.current);
            closeContextMenu(false);
          }}
        >
          Block room
        </button>
      )}
      {menuBooking && contextMenu.allowMove && canMoveDates && menuBooking.status === 'confirmed' && (
        <button
          type="button"
          className="btn-inline"
          onClick={() => {
            const trigger = contextTrigger.current;
            if (!trigger) return;
            closeContextMenu(false);
            openManualMove(menuBooking, trigger);
          }}
        >
          Move booking
        </button>
      )}
      {menuBooking && canExtend && menuBooking.status === 'checked_in' && (
        <button
          type="button"
          className="btn-inline"
          onClick={() => {
            rememberTrigger(contextTrigger.current);
            closeContextMenu(false);
            openCell(contextMenu.room, contextMenu.day, undefined, menuBooking.id, 'extend');
          }}
        >
          Extend stay
        </button>
      )}
      {menuBlock && canRelease && (
        <button
          type="button"
          className="btn-inline"
          onClick={() => {
            if (
              !openBlock({
                roomId: contextMenu.room.id,
                roomNumber: contextMenu.room.number,
                checkIn: menuBlock.checkIn,
                checkOut: menuBlock.checkOut,
                blockId: menuBlock.id,
                reason: menuBlock.reason ?? '',
              })
            )
              return;
            rememberTrigger(contextTrigger.current);
            closeContextMenu(false);
          }}
        >
          Release block
        </button>
      )}
      <button type="button" className="btn-inline" onClick={() => closeContextMenu()}>
        Close
      </button>
    </div>,
    document.body,
  );
}
