import { useCallback, useEffect, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { RoomCalendarData } from '../../../api/liveRoomCalendar';
import {
  previewStayAmendment,
  savePricedAmendment,
  canSavePricedAmendment,
  type AmendmentPreview,
  type AmendmentPricingMode,
  previewGroupMove,
  saveGroupMove,
  canSaveGroupMove,
  type GroupMoveReview,
} from '../../../api/stayAmendmentPreview';
import { readSession, hotelPath } from '../../../api/session';
import { requestJson } from '../../../api/http';
import { parseAssignment } from '../../../api/liveReservationOperations';
import { addDays, parseDay } from '../calendarDate';
import { roomHasConflict, validRoomStay } from '../roomCalendarRange';
import type { CalendarBooking, RackEntry } from '../calendarRecords';

type CalendarBookingMoveOptions = {
  hotelId: string | null | undefined;
  today: string;
  data?: RoomCalendarData;
  canMoveDates: boolean;
  canMoveToPast: boolean;
};

export function useCalendarBookingMove({
  hotelId,
  today,
  data,
  canMoveDates,
  canMoveToPast,
}: CalendarBookingMoveOptions) {
  const client = useQueryClient();
  const [draggingBooking, setDraggingBooking] = useState<{ id: string; roomId: string } | null>(null);
  const [dropPreview, setDropPreview] = useState<{
    roomId: string;
    start: string;
    end: string;
    reason: string | null;
  } | null>(null);
  const moving = useRef<{ id: string; roomId: string; checkIn: string; checkOut: string; hotelId: string } | null>(
    null,
  );
  const [move, setMove] = useState<{
    hotelId: string;
    id: string;
    roomId: string;
    fromRoomId: string;
    roomOnly: boolean;
    groupId?: string;
    groupReview?: GroupMoveReview;
    pricingMode?: AmendmentPricingMode;
    checkIn: string;
    checkOut: string;
    review: AmendmentPreview | null;
  } | null>(null);
  const [manualMove, setManualMove] = useState<{
    booking: RoomCalendarData['bookings'][number];
    hotelId: string;
    roomId: string;
    day: string;
  } | null>(null);
  const manualDialog = useRef<HTMLDialogElement>(null);
  const confirmDialog = useRef<HTMLDialogElement>(null);
  const manualTrigger = useRef<HTMLElement | null>(null);
  const [moveBusy, setMoveBusy] = useState(false);
  const [moveError, setMoveError] = useState('');
  const moveLock = useRef(false);
  const clearBookingDrag = useCallback(() => {
    moving.current = null;
    setDraggingBooking(null);
    setDropPreview(null);
  }, []);
  function beginBookingDrag(event: DragEvent<HTMLButtonElement>, item: RackEntry, allowed: boolean) {
    if (!canMoveDates || !hotelId || moveLock.current || !allowed) {
      event.preventDefault();
      return false;
    }
    setMoveError('');
    setDropPreview(null);
    const id = item.id.slice(2);
    setDraggingBooking({ id, roomId: item.roomId });
    moving.current = { id, roomId: item.roomId, checkIn: item.checkIn, checkOut: item.checkOut, hotelId };
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', item.id);
    return true;
  }
  function dragOver(event: DragEvent<HTMLButtonElement>, roomId: string, day: string) {
    if (!moving.current) return;
    event.preventDefault();
    const preview = previewDrop(roomId, day);
    event.dataTransfer.dropEffect = preview && !preview.reason ? 'move' : 'none';
  }
  function dragLeave(event: DragEvent<HTMLButtonElement>, roomId: string, day: string) {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setDropPreview((previous) => (previous?.roomId === roomId && previous.start === day ? null : previous));
    }
  }
  function dropBooking(event: DragEvent<HTMLButtonElement>, roomId: string, day: string) {
    if (!moving.current) return;
    event.preventDefault();
    const preview = previewDrop(roomId, day);
    if (!preview || preview.reason) {
      clearBookingDrag();
      if (preview?.reason && preview.reason !== 'Original position') setMoveError(preview.reason);
      return;
    }
    void reviewMove(roomId, day);
  }
  function openManualMove(booking: CalendarBooking, trigger: HTMLElement) {
    if (!canMoveDates || !hotelId || booking.status !== 'confirmed' || moveLock.current) return;
    manualTrigger.current = trigger;
    setMoveError('');
    setManualMove({ booking, hotelId, roomId: booking.roomId, day: booking.checkIn });
  }
  useEffect(() => {
    const dialog = manualDialog.current;
    if (manualMove && dialog && !dialog.open) dialog.showModal();
  }, [manualMove]);
  useEffect(() => {
    const dialog = confirmDialog.current;
    if (move && dialog && !dialog.open) dialog.showModal();
  }, [move]);
  function closeManualMove() {
    setManualMove(null);
    manualTrigger.current?.focus();
  }
  async function reviewManualMove() {
    if (
      !manualMove ||
      manualMove.hotelId !== hotelId ||
      !validRoomStay(manualMove.day, addDays(manualMove.day, 1))
    )
      return;
    const { booking, roomId, day } = manualMove;
    moving.current = {
      id: booking.id,
      roomId: booking.roomId,
      checkIn: booking.checkIn,
      checkOut: booking.checkOut,
      hotelId: manualMove.hotelId,
    };
    setManualMove(null);
    await reviewMove(roomId, day);
  }
  function previewDrop(roomId: string, day: string) {
    const origin = moving.current;
    if (!origin || !data) return null;
    const end = addDays(
      day,
      (parseDay(origin.checkOut).getTime() - parseDay(origin.checkIn).getTime()) / 86400000,
    );
    const source = data.rooms.find((r) => r.id === origin.roomId),
      target = data.rooms.find((r) => r.id === roomId);
    const booking = data.bookings.find((b) => b.id === origin.id && b.roomId === origin.roomId);
    const reason =
      !canMoveDates || origin.hotelId !== hotelId || moveLock.current
        ? 'Booking movement is not permitted'
        : !booking ||
            booking.status !== 'confirmed' ||
            booking.checkIn !== origin.checkIn ||
            booking.checkOut !== origin.checkOut
          ? 'Booking changed; refresh the calendar'
          : !source || !target || source.roomTypeId !== target.roomTypeId
            ? 'Different room category'
            : day < today && !canMoveToPast
              ? 'Past dates require owner or admin access'
              : day === origin.checkIn && roomId === origin.roomId
                ? 'Original position'
                : day === origin.checkIn && day < today
                  ? 'Historical room reassignment unavailable'
                  : booking?.groupId && day !== origin.checkIn && roomId !== origin.roomId
                    ? 'Move linked dates horizontally'
                    : roomHasConflict(
                          roomId,
                          day,
                          end,
                          data.bookings.filter(
                            (b) =>
                              b.id !== origin.id &&
                              !['cancelled', 'checked_out', 'no_show'].includes(b.status ?? ''),
                          ),
                          data.blocks,
                        )
                      ? 'Booking or maintenance conflict'
                      : null;
    const next = { roomId, start: day, end, reason };
    setDropPreview((previous) =>
      previous?.roomId === roomId && previous.start === day && previous.reason === reason ? previous : next,
    );
    return next;
  }
  async function reviewMove(roomId: string, day: string) {
    const origin = moving.current;
    clearBookingDrag();
    if (
      !origin ||
      !canMoveDates ||
      !hotelId ||
      origin.hotelId !== hotelId ||
      readSession().hotelId !== hotelId ||
      moveLock.current
    )
      return;
    if (day < today && !canMoveToPast) {
      setMoveError('Only hotel owners and administrators may move a reservation to a past date.');
      return;
    }
    if (origin.roomId === roomId && origin.checkIn === day) return;
    const source = data?.rooms.find((r) => r.id === origin.roomId),
      target = data?.rooms.find((r) => r.id === roomId);
    if (!source || !target || source.roomTypeId !== target.roomTypeId) {
      setMoveError('Choose a room in the same room category.');
      return;
    }
    const roomOnly = origin.checkIn === day;
    const sourceBooking = data?.bookings.find((b) => b.id === origin.id && b.roomId === origin.roomId);
    if (
      !sourceBooking ||
      sourceBooking.status !== 'confirmed' ||
      sourceBooking.checkIn !== origin.checkIn ||
      sourceBooking.checkOut !== origin.checkOut
    ) {
      setMoveError('The booking changed. Refresh the calendar before moving it.');
      return;
    }
    const groupId = !roomOnly ? (sourceBooking.groupId ?? undefined) : undefined;
    if (groupId && origin.roomId !== roomId) {
      setMoveError('Move the linked booking dates horizontally, then reassign individual rooms if needed.');
      return;
    }
    if (roomOnly && day < today) {
      setMoveError('Historical room-only changes are not supported.');
      return;
    }
    const checkOut = addDays(
      day,
      (parseDay(origin.checkOut).getTime() - parseDay(origin.checkIn).getTime()) / 86400000,
    );
    if (
      !data ||
      roomHasConflict(
        roomId,
        day,
        checkOut,
        data.bookings.filter(
          (b) => b.id !== origin.id && !['cancelled', 'checked_out', 'no_show'].includes(b.status ?? ''),
        ),
        data.blocks,
      )
    ) {
      setMoveError('The destination dates overlap another booking or room block.');
      return;
    }
    moveLock.current = true;
    setMoveBusy(true);
    setMoveError('');
    setMove({
      hotelId,
      id: origin.id,
      roomId,
      fromRoomId: origin.roomId,
      roomOnly,
      groupId,
      checkIn: day,
      checkOut,
      review: null,
    });
    try {
      if (groupId) {
        const groupReview = await previewGroupMove(hotelId, origin.id, groupId, day, checkOut);
        if (readSession().hotelId === hotelId)
          setMove({
            hotelId,
            id: origin.id,
            roomId,
            fromRoomId: origin.roomId,
            roomOnly,
            groupId,
            checkIn: day,
            checkOut,
            review: null,
            groupReview,
          });
      } else if (!roomOnly) {
        const review = await previewStayAmendment(hotelId, origin.id, day, checkOut, roomId);
        if (readSession().hotelId === hotelId)
          setMove({
            hotelId,
            id: origin.id,
            roomId,
            fromRoomId: origin.roomId,
            roomOnly,
            checkIn: day,
            checkOut,
            review,
          });
      }
    } catch (error) {
      if (readSession().hotelId === hotelId)
        setMoveError(error instanceof Error ? error.message : 'Unable to review the move.');
    } finally {
      moveLock.current = false;
      setMoveBusy(false);
    }
  }
  async function changeMovePricing(pricingMode: AmendmentPricingMode) {
    if (
      !move ||
      !canMoveDates ||
      (move.checkIn < today && !canMoveToPast) ||
      move.roomOnly ||
      move.hotelId !== hotelId ||
      readSession().hotelId !== hotelId ||
      moveLock.current
    )
      return;
    const pending = { ...move, pricingMode, review: null, groupReview: undefined };
    moveLock.current = true;
    setMoveBusy(true);
    setMoveError('');
    setMove(pending);
    try {
      if (pending.groupId) {
        const groupReview = await previewGroupMove(
          pending.hotelId,
          pending.id,
          pending.groupId,
          pending.checkIn,
          pending.checkOut,
          pricingMode,
        );
        if (readSession().hotelId === pending.hotelId) setMove({ ...pending, groupReview });
      } else {
        const review = await previewStayAmendment(
          pending.hotelId,
          pending.id,
          pending.checkIn,
          pending.checkOut,
          pending.roomId,
          pricingMode,
        );
        if (readSession().hotelId === pending.hotelId) setMove({ ...pending, review });
      }
    } catch (error) {
      if (readSession().hotelId === pending.hotelId)
        setMoveError(error instanceof Error ? error.message : 'Unable to review pricing.');
    } finally {
      moveLock.current = false;
      setMoveBusy(false);
    }
  }
  async function confirmMove() {
    if (
      !move ||
      (!move.roomOnly &&
        (move.groupId
          ? !move.groupReview || !canSaveGroupMove(move.groupReview)
          : !move.review || !canSavePricedAmendment(move.review))) ||
      !canMoveDates ||
      (move.checkIn < today && !canMoveToPast) ||
      move.hotelId !== hotelId ||
      readSession().hotelId !== hotelId ||
      moveLock.current
    )
      return;
    moveLock.current = true;
    setMoveBusy(true);
    setMoveError('');
    try {
      if (move.roomOnly) {
        parseAssignment(
          await requestJson<unknown>(hotelPath('/bookings/' + encodeURIComponent(move.id) + '/assign-room'), {
            method: 'PATCH',
            body: { roomId: move.roomId },
          }),
          { id: move.id },
          move.roomId,
        );
      } else if (move.groupId && move.groupReview) {
        await saveGroupMove(move.hotelId, move.id, move.groupId, move.groupReview, move.pricingMode ?? 'reprice');
      } else if (move.review) {
        await savePricedAmendment(
          move.hotelId,
          move.id,
          move.checkIn,
          move.checkOut,
          move.review,
          move.roomId,
          move.pricingMode ?? 'reprice',
        );
      }
      if (readSession().hotelId === move.hotelId) setMove(null);
    } catch (error) {
      setMove(null);
      setMoveError(
        error instanceof Error ? error.message : 'Move not confirmed. Refresh the calendar before retrying.',
      );
    } finally {
      moveLock.current = false;
      setMoveBusy(false);
      await client.invalidateQueries({
        predicate: (q) => q.queryKey[0] === 'live' && q.queryKey.includes(move.hotelId),
      });
    }
  }
  useEffect(() => {
    clearBookingDrag();
    setManualMove(null);
    setMove(null);
    setMoveError('');
  }, [hotelId, clearBookingDrag]);

  function closeConfirmation(restoreFocus = false) {
    setMove(null);
    setMoveError('');
    if (restoreFocus) manualTrigger.current?.focus();
  }

  return {
    draggingBooking,
    dropPreview,
    manualMove,
    move,
    manualDialog,
    confirmDialog,
    moveBusy,
    moveError,
    setMoveError,
    setManualMove,
    openManualMove,
    closeManualMove,
    reviewManualMove,
    changeMovePricing,
    confirmMove,
    closeConfirmation,
    clearBookingDrag,
    beginBookingDrag,
    dragOver,
    dragLeave,
    dropBooking,
    hasDragOrigin: () => moving.current !== null,
  };
}
