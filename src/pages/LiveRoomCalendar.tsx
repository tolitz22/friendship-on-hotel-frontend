import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent, KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Link, useSearch } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useRoomCalendar } from '../api/liveRoomCalendar';
import { useLiveReservationDetail } from '../api/liveReservations';
import { useLiveFolioLedger } from '../api/liveFinance';
import { useLiveRoomTypes, useLiveProperty } from '../api/liveCatalogQueries';
import { GroupContextBar } from '../components/GroupContextBar';
import { Heading } from '../components/ui';
import { QueryFeedback } from '../components/QueryFeedback';
import { useHotelAuth } from '../components/AuthProvider';
import { addDays, hotelToday } from '../features/calendar/calendarDate';
import { calendarPeriod, type CalendarMode } from '../features/calendar/calendarPeriod';
import {
  groupRoomsByFloor,
  matchesStatus,
  type CalendarBlock,
  type CalendarSelection,
  type RackEntry,
} from '../features/calendar/calendarRecords';
import { roomHasConflict, validRoomStay } from '../features/calendar/roomCalendarRange';
import { CalendarBlockDialog } from '../features/calendar/components/CalendarBlockDialog';
import { CalendarBoard } from '../features/calendar/components/CalendarBoard';
import {
  CalendarBookingTooltip,
  type BookingTooltip,
} from '../features/calendar/components/CalendarBookingTooltip';
import { CalendarContextMenu, type CalendarContext } from '../features/calendar/components/CalendarContextMenu';
import { CalendarOverview } from '../features/calendar/components/CalendarOverview';
import { CalendarMoveDialogs } from '../features/calendar/components/CalendarMoveDialogs';
import { CalendarRoomSchedule } from '../features/calendar/components/CalendarRoomSchedule';
import { CalendarToolbar } from '../features/calendar/components/CalendarToolbar';
import { useCalendarBookingMove } from '../features/calendar/hooks/useCalendarBookingMove';
import { useCalendarRangeDrag } from '../features/calendar/hooks/useCalendarRangeDrag';
import { useCalendarRoomBlock } from '../features/calendar/hooks/useCalendarRoomBlock';
import { BookingDetailsDialog } from './LiveReservations';
import { LiveReservationOperations } from './LiveReservationOperations';
import '../features/calendar/LiveRoomCalendar.css';

export function LiveRoomCalendar() {
  const { hotelId, user } = useHotelAuth();
  const membership = user?.hotels.find((h) => h.id === hotelId);
  const canBlock =
    !!hotelId &&
    !user?.impersonation &&
    (membership?.isOwner === true ||
      membership?.role === 'admin' ||
      membership?.permissions?.includes('inventory.block') === true);
  const canRelease =
    !!hotelId &&
    !user?.impersonation &&
    (membership?.isOwner === true ||
      membership?.role === 'admin' ||
      membership?.permissions?.includes('inventory.release') === true);
  const canExtend =
    !!hotelId &&
    !user?.impersonation &&
    (membership?.role === 'admin' ||
      (membership?.role === 'front_desk' &&
        (!membership.permissions || membership.permissions.includes('booking.extend'))));
  const canMoveToPast = membership?.isOwner === true || membership?.role === 'admin';
  const canMoveDates =
    !!hotelId &&
    !user?.impersonation &&
    (canMoveToPast ||
      ['booking.extend', 'booking.assign_room', 'calendar.read', 'reservation.read'].every(
        (permission) => membership?.permissions?.includes(permission) === true,
      ));
  const focus = useSearch({ from: '/room-calendar' });
  const contextMatches = !focus.hotel || focus.hotel === hotelId;
  const focusGroupId = contextMatches ? focus.group : undefined;
  const [mode, setMode] = useState<CalendarMode>(() =>
    !focus.group && typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches
      ? 'day'
      : 'week',
  );
  const [anchor, setAnchor] = useState(() => focus.date ?? hotelToday());
  const property = useLiveProperty();
  const today = hotelToday(new Date(), property.data?.data.timeZone ?? 'Asia/Manila');
  const [page, setPage] = useState(1);
  const [floor, setFloor] = useState('all');
  const [collapsedFloors, setCollapsedFloors] = useState<Set<number | null>>(() => new Set());
  const toggleFloor = (value: number | null) =>
    setCollapsedFloors((previous) => {
      const next = new Set(previous);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });
  const [roomTypeId, setRoomTypeId] = useState('');
  const [search, setSearch] = useState('');
  const [showCheckedOut, setShowCheckedOut] = useState(true);
  const [bookingStatus, setBookingStatus] = useState('all');
  const matchesBookingStatus = (status: string | null | undefined) => matchesStatus(bookingStatus, status);
  const changeBookingStatus = (status: string) => {
    setBookingStatus(status);
    setPage(1);
    setCollapsedFloors(new Set());
    if (status === 'checked_out') setShowCheckedOut(true);
  };
  const [filtersExpanded, setFiltersExpanded] = useState(() => !!(contextMatches && focus.room));
  const [selected, setSelected] = useState<CalendarSelection | null>(null);
  const [departure, setDeparture] = useState('');
  const [bookingTooltip, setBookingTooltip] = useState<BookingTooltip | null>(null);
  const [contextMenu, setContextMenu] = useState<CalendarContext | null>(null);
  const contextDialog = useRef<HTMLDivElement>(null);
  const contextTrigger = useRef<HTMLButtonElement | null>(null);
  function openContextMenu(
    event: MouseEvent<HTMLButtonElement> | ReactKeyboardEvent<HTMLButtonElement>,
    room: CalendarSelection['room'],
    day: string,
    bookingId?: string,
    blockId?: string,
    allowMove = false,
  ) {
    if (!hotelId) return;
    event.preventDefault();
    setBookingTooltip(null);
    const trigger = event.currentTarget,
      rect = trigger.getBoundingClientRect();
    contextTrigger.current = trigger;
    const x = event.type === 'contextmenu' && 'clientX' in event && event.clientX ? event.clientX : rect.left;
    const y = event.type === 'contextmenu' && 'clientY' in event && event.clientY ? event.clientY : rect.bottom;
    setContextMenu({
      hotelId,
      room,
      day,
      bookingId,
      blockId,
      allowMove,
      x: Math.max(8, Math.min(x, window.innerWidth - 232)),
      y: Math.max(8, Math.min(y, window.innerHeight - 180)),
    });
  }
  function closeContextMenu(restore = true) {
    setContextMenu(null);
    if (restore) contextTrigger.current?.focus();
  }
  useEffect(() => {
    setContextMenu(null);
    setBookingTooltip(null);
  }, [hotelId, mode, anchor, page, floor, roomTypeId, search, bookingStatus, collapsedFloors, showCheckedOut]);
  useEffect(() => {
    if (!bookingTooltip) return;
    const dismiss = () => setBookingTooltip(null);
    const key = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') dismiss();
    };
    window.addEventListener('scroll', dismiss, true);
    window.addEventListener('resize', dismiss);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('scroll', dismiss, true);
      window.removeEventListener('resize', dismiss);
      window.removeEventListener('keydown', key);
    };
  }, [bookingTooltip]);
  function showBookingTooltip(
    trigger: HTMLButtonElement,
    room: CalendarSelection['room'],
    item: RackEntry,
    overlap: boolean,
  ) {
    if (!hotelId || contextMenu || bookingMove.hasDragOrigin() || window.matchMedia('(pointer: coarse)').matches)
      return;
    const rect = trigger.getBoundingClientRect();
    setBookingTooltip({
      hotelId,
      room,
      item,
      overlap,
      x: Math.max(8, Math.min(rect.left, window.innerWidth - 288)),
      y: rect.bottom + 220 > window.innerHeight ? Math.max(8, rect.top - 220) : rect.bottom + 6,
    });
  }
  useEffect(() => {
    if (!contextMenu) return;
    contextDialog.current?.querySelector('button')?.focus();
    const dismiss = (event: PointerEvent) => {
      if (!contextDialog.current?.contains(event.target as Node)) setContextMenu(null);
    };
    const key = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setContextMenu(null);
        contextTrigger.current?.focus();
      }
    };
    window.addEventListener('pointerdown', dismiss);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointerdown', dismiss);
      window.removeEventListener('keydown', key);
    };
  }, [contextMenu]);
  const client = useQueryClient();

  const lastTriggerRef = useRef<HTMLButtonElement | null>(null);

  const dates = useMemo(() => calendarPeriod(anchor, mode), [anchor, mode]);
  const openCell = (
    room: CalendarSelection['room'],
    day: string,
    end?: string,
    bookingId?: string,
    deskAction?: 'extend',
  ) => {
    setSelected({ room, day, bookingId, deskAction });
    setDeparture(end ?? addDays(day, 1));
  };
  const roomTypes = useLiveRoomTypes();
  const calendar = useRoomCalendar({
    start: dates.start,
    end: dates.end,
    page,
    floor,
    roomTypeId,
    search,
    groupId: focusGroupId,
    bookingStatus: bookingStatus === 'all' ? undefined : bookingStatus,
  });
  const hasFilters = floor !== 'all' || roomTypeId !== '' || search.trim().length > 0;
  // Reveal matching rooms when changing property, group, or room filters.
  useEffect(() => {
    setCollapsedFloors(new Set());
  }, [hotelId, focusGroupId, focus.room, floor, roomTypeId, search]);
  const clearFilters = () => {
    setFloor('all');
    setRoomTypeId('');
    setSearch('');
    setPage(1);
  };
  useEffect(() => {
    setPage(1);
    setFloor('all');
    setRoomTypeId('');
    setSearch(contextMatches ? (focus.room ?? '') : '');
    setSelected(null);
    if (contextMatches && focus.room) setFiltersExpanded(true);
  }, [hotelId, focusGroupId, focus.room, contextMatches]);
  useEffect(() => {
    setAnchor(contextMatches && focus.date ? focus.date : today);
  }, [hotelId, property.data?.data.timeZone, focus.date, contextMatches]);

  const data = calendar.data?.data;
  const bookingMove = useCalendarBookingMove({ hotelId, today, data, canMoveDates, canMoveToPast });
  const restoreFocus = useCallback(() => lastTriggerRef.current?.focus(), []);
  const closeSchedule = useCallback(() => setSelected(null), []);
  const openFromTrigger = (trigger: HTMLButtonElement, ...args: Parameters<typeof openCell>) => {
    lastTriggerRef.current = trigger;
    openCell(...args);
  };
  const rangeDrag = useCalendarRangeDrag(today, openFromTrigger);
  const { clearRangeDrag } = rangeDrag;
  const { clearBookingDrag, openManualMove } = bookingMove;
  const roomBlock = useCalendarRoomBlock({
    hotelId,
    today,
    canBlock,
    canRelease,
    refreshCalendar: calendar.refetch,
    restoreFocus,
  });
  const { blockAction, openBlock } = roomBlock;
  useEffect(() => {
    closeSchedule();
    clearRangeDrag();
    clearBookingDrag();
  }, [
    mode,
    anchor,
    page,
    floor,
    roomTypeId,
    search,
    focusGroupId,
    bookingStatus,
    collapsedFloors,
    showCheckedOut,
    closeSchedule,
    clearRangeDrag,
    clearBookingDrag,
  ]);

  function openManualMoveById(event: ReactKeyboardEvent<HTMLButtonElement>, bookingId: string, roomId: string) {
    const record = data?.bookings.find((b) => b.id === bookingId && b.roomId === roomId);
    if (record) {
      event.preventDefault();
      openManualMove(record, event.currentTarget);
    }
  }
  const statusOptions = Array.from(
    new Set([
      'pending',
      'confirmed',
      'checked_in',
      'checked_out',
      ...(data?.bookings ?? []).map((b) => b.status ?? 'unknown'),
    ]),
  );
  if (bookingStatus !== 'all' && !statusOptions.includes(bookingStatus)) statusOptions.push(bookingStatus);
  const visibleRooms = useMemo(() => {
    const rooms = data?.rooms ?? [];
    if (bookingStatus === 'all') return rooms;
    const matchingRoomIds = new Set(
      (data?.bookings ?? [])
        .filter((b) => (showCheckedOut || b.status !== 'checked_out') && (b.status ?? 'unknown') === bookingStatus)
        .map((b) => b.roomId),
    );
    return rooms.filter((room) => matchingRoomIds.has(room.id));
  }, [data?.rooms, data?.bookings, bookingStatus, showCheckedOut]);
  const roomFloors = useMemo(() => groupRoomsByFloor(visibleRooms), [visibleRooms]);
  const selectedBookings =
    selected && data
      ? data.bookings.filter(
          (b) =>
            b.roomId === selected.room.id &&
            (showCheckedOut || b.status !== 'checked_out' || bookingStatus !== 'all') &&
            (selected.bookingId
              ? b.id === selected.bookingId
              : b.checkIn <= selected.day && selected.day < b.checkOut),
        )
      : [];
  const activeBooking =
    selected?.bookingId && data
      ? data.bookings.find((b) => b.id === selected.bookingId && b.roomId === selected.room.id)
      : undefined;
  const selectedBlocks =
    selected && data
      ? data.blocks.filter(
          (b) =>
            b.roomId === selected.room.id &&
            (activeBooking
              ? b.checkIn < activeBooking.checkOut && b.checkOut > activeBooking.checkIn
              : b.checkIn <= selected.day && selected.day < b.checkOut),
        )
      : [];
  const overlappingBookings =
    activeBooking && data
      ? data.bookings.filter(
          (b) =>
            b.roomId === activeBooking.roomId &&
            b.id !== activeBooking.id &&
            b.checkIn < activeBooking.checkOut &&
            b.checkOut > activeBooking.checkIn,
        )
      : [];
  const reservation = useLiveReservationDetail(
    selected?.bookingId ?? (selectedBookings.length === 1 ? selectedBookings[0].id : null),
  );
  const folio = useLiveFolioLedger(selectedBookings.length === 1 ? selectedBookings[0].id : '');
  const meta = calendar.data?.meta;
  const rangeValid = !!selected && validRoomStay(selected.day, departure);
  const rangeConflict =
    !!selected &&
    rangeValid &&
    !!data &&
    roomHasConflict(selected.room.id, selected.day, departure, data.bookings, data.blocks);
  const extendsOutsideVisible = !!selected && departure > dates.end;
  const canStartBooking =
    !!selected &&
    selected.day >= today &&
    selectedBookings.length === 0 &&
    selectedBlocks.length === 0 &&
    rangeValid &&
    !rangeConflict;
  const canStartBlock = canBlock && canStartBooking;
  function openBlockAction(block?: CalendarBlock) {
    if (!selected || !hotelId || (block ? !canRelease : !canStartBlock)) return;
    if (
      openBlock({
        roomId: selected.room.id,
        roomNumber: selected.room.number,
        checkIn: block?.checkIn ?? selected.day,
        checkOut: block?.checkOut ?? departure,
        blockId: block?.id,
        reason: block?.reason ?? '',
      })
    )
      closeSchedule();
  }
  const activeTooltip =
    bookingTooltip &&
    bookingTooltip.hotelId === hotelId &&
    !contextMenu &&
    !bookingMove.draggingBooking &&
    !selected &&
    !bookingMove.move &&
    !bookingMove.manualMove &&
    !blockAction
      ? bookingTooltip
      : null;
  return (
    <>
      {activeTooltip && <CalendarBookingTooltip bookingTooltip={activeTooltip} />}
      <CalendarBlockDialog {...{ hotelId, today, canBlock, canRelease, roomBlock }} />
      <CalendarMoveDialogs {...{ hotelId, today, data, canMoveDates, canMoveToPast, bookingMove }} />
      {contextMenu?.hotelId === hotelId && contextMenu && (
        <CalendarContextMenu
          {...{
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
          }}
          dismissContextMenu={() => setContextMenu(null)}
          rememberTrigger={(trigger) => {
            lastTriggerRef.current = trigger;
          }}
        />
      )}
      <div className="lrc-page-heading">
        <Heading title="Calendar" description="View and manage room bookings across nights." />
      </div>
      {!contextMatches && (
        <div className="gb-workflow-notice" role="alert">
          The saved link belongs to a different property. Select the original hotel to view its group bookings.
        </div>
      )}
      {contextMatches && focus.room && (
        <div role="status" className="lrc-focus-banner">
          <strong>Inspecting Room {focus.room} inventory restrictions</strong>
          <span>Showing the selected room and its recorded calendar blocks for this period.</span>
          <Link to="/room-calendar" search={{ date: focus.date }} className="btn-inline">
            Show all rooms
          </Link>
        </div>
      )}
      {focusGroupId && (
        <>
          <GroupContextBar groupId={focusGroupId} originHotel={hotelId ?? undefined} selectedTab="rooms" />
          <p className="desk-muted">
            Only rooms assigned to this group are displayed. Unassigned group bookings remain in the queue below.
          </p>
        </>
      )}
      <section className="live-room-calendar" aria-label="Room inventory calendar">
        <CalendarToolbar
          {...{
            mode,
            anchor,
            today,
            dates,
            bookingStatus,
            statusOptions,
            filtersExpanded,
            hasFilters,
            showCheckedOut,
            roomTypeId,
            floor,
            search,
            setAnchor,
            setMode,
            setPage,
            changeBookingStatus,
            setFiltersExpanded,
            setRoomTypeId,
            setFloor,
            setSearch,
            setShowCheckedOut,
            clearFilters,
          }}
          roomTypes={roomTypes.data?.data ?? []}
          rooms={data?.rooms ?? []}
          isFetching={calendar.isFetching}
          refresh={() =>
            void Promise.all([
              calendar.refetch(),
              client.invalidateQueries({ queryKey: ['live', 'reservation-detail', hotelId] }),
            ])
          }
        />
        <CalendarOverview
          data={calendar.isSuccess ? data : undefined}
          {...{ hotelId, focusGroupId, bookingStatus, showCheckedOut, matchesBookingStatus }}
          visibleRoomCount={visibleRooms.length}
          totalRooms={meta?.total ?? visibleRooms.length}
        />
        <QueryFeedback
          loading={calendar.isPending}
          error={calendar.error}
          onRetry={() => void calendar.refetch()}
          empty={calendar.isSuccess && visibleRooms.length === 0}
          emptyMessage={
            bookingStatus !== 'all'
              ? 'No rooms match the selected booking status for these dates.'
              : focusGroupId
                ? 'No rooms are physically assigned to this group yet. Its unassigned bookings remain in the queue above.'
                : hasFilters
                  ? 'No rooms match these filters. Clear filters to show the full rack.'
                  : 'No rooms are registered yet. Add rooms in Rooms & readiness.'
          }
        />
        {calendar.isSuccess && visibleRooms.length === 0 && bookingStatus !== 'all' && (
          <div className="lrc-empty-action">
            <button type="button" className="btn-inline" onClick={() => changeBookingStatus('all')}>
              Show all statuses
            </button>
          </div>
        )}
        {calendar.isSuccess && visibleRooms.length === 0 && hasFilters && (
          <div className="lrc-empty-action">
            <button type="button" className="btn-inline" onClick={clearFilters}>
              Clear filters
            </button>
          </div>
        )}
        {calendar.isSuccess && data && visibleRooms.length > 0 && (
          <CalendarBoard
            {...{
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
            }}
            actions={{
              bookingMove,
              rangeDrag,
              openContextMenu,
              openManualMove,
              openManualMoveById,
              openFromTrigger,
              showBookingTooltip,
              dismissTooltip: () => setBookingTooltip(null),
            }}
          />
        )}
        {calendar.isSuccess && meta && meta.totalPages > 1 && (
          <div className="lrc-pagination">
            <span>
              Rooms page {meta.page} of {meta.totalPages}
            </span>
            <button className="btn-inline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
              Previous rooms
            </button>
            <button
              className="btn-inline"
              disabled={page >= meta.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next rooms
            </button>
          </div>
        )}
      </section>
      {selected?.bookingId && (
        <BookingDetailsDialog
          key={hotelId + '-' + selected.bookingId}
          loading={!reservation.data}
          onClose={() => {
            setSelected(null);
            void calendar.refetch();
          }}
        >
          <QueryFeedback
            loading={reservation.isPending}
            error={reservation.error}
            onRetry={() => void reservation.refetch()}
          />
          {reservation.data && (
            <LiveReservationOperations
              key={hotelId + '-' + reservation.data.id}
              record={reservation.data}
              preferredRoomId={selected.room.id}
              preferredRoomNumber={selected.room.number}
              deskAction={selected.deskAction}
              onClose={() => {
                setSelected(null);
                void calendar.refetch();
              }}
            />
          )}
        </BookingDetailsDialog>
      )}
      {selected && !selected.bookingId && (
        <CalendarRoomSchedule
          {...{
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
          }}
        />
      )}
    </>
  );
}
