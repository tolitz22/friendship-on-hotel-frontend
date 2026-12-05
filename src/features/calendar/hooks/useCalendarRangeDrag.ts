import { useCallback, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { addDays } from '../calendarDate';
import type { CalendarRoom } from '../calendarRecords';

type RoomRange = { roomId: string; start: string; end: string };
type RoomPointer = PointerEvent<HTMLButtonElement>;

export function useCalendarRangeDrag(
  today: string,
  openRange: (trigger: HTMLButtonElement, room: CalendarRoom, start: string, end: string) => void,
) {
  const [dragPreview, setDragPreview] = useState<RoomRange | null>(null);
  const dragOrigin = useRef<{ roomId: string; day: string } | null>(null);
  const suppressNextClick = useRef(false);

  const clearRangeDrag = useCallback(() => {
    dragOrigin.current = null;
    setDragPreview(null);
  }, []);
  function startRange(event: RoomPointer, room: CalendarRoom, day: string, occupied: boolean) {
    if (event.pointerType === 'mouse' && event.button === 0 && day >= today && !occupied) {
      dragOrigin.current = { roomId: room.id, day };
      setDragPreview({ roomId: room.id, start: day, end: day });
    }
  }
  function extendRange(event: RoomPointer, room: CalendarRoom, day: string) {
    const origin = dragOrigin.current;
    if (event.pointerType === 'mouse' && event.buttons & 1 && origin?.roomId === room.id && day >= today) {
      setDragPreview({
        roomId: room.id,
        start: day < origin.day ? day : origin.day,
        end: day > origin.day ? day : origin.day,
      });
    }
  }
  function finishRange(event: RoomPointer, room: CalendarRoom, day: string) {
    const origin = dragOrigin.current;
    clearRangeDrag();
    if (origin?.roomId === room.id && day !== origin.day && day >= today) {
      suppressNextClick.current = true;
      const start = day < origin.day ? day : origin.day;
      const end = day > origin.day ? day : origin.day;
      openRange(event.currentTarget, room, start, addDays(end, 1));
    }
  }
  function consumeRangeClick() {
    if (!suppressNextClick.current) return false;
    suppressNextClick.current = false;
    return true;
  }
  return { dragPreview, clearRangeDrag, startRange, extendRange, finishRange, consumeRangeClick };
}
