import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { readSession, hotelPath } from '../../../api/session';
import { requestJson } from '../../../api/http';
import { validRoomStay } from '../roomCalendarRange';

type RoomBlockOptions = {
  hotelId: string | null | undefined;
  today: string;
  canBlock: boolean;
  canRelease: boolean;
  refreshCalendar: () => Promise<unknown>;
  restoreFocus: () => void;
};

type RoomBlockAction = {
  roomId: string;
  roomNumber: string;
  checkIn: string;
  checkOut: string;
  blockId?: string;
  reason: string;
};

export function useCalendarRoomBlock({
  hotelId,
  today,
  canBlock,
  canRelease,
  refreshCalendar,
  restoreFocus,
}: RoomBlockOptions) {
  const client = useQueryClient();
  const [blockAction, setBlockAction] = useState<(RoomBlockAction & { hotelId: string }) | null>(null);
  const [blockBusy, setBlockBusy] = useState(false);
  const [blockError, setBlockError] = useState('');
  const blockLock = useRef(false);
  const blockDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = blockDialog.current;
    if (blockAction && dialog && !dialog.open) dialog.showModal();
  }, [blockAction]);
  useEffect(() => {
    setBlockAction(null);
    setBlockError('');
  }, [hotelId]);

  function openBlock(action: RoomBlockAction) {
    if (!hotelId || blockLock.current) return false;
    setBlockError('');
    setBlockAction({ ...action, hotelId });
    return true;
  }
  function closeBlock() {
    setBlockAction(null);
    restoreFocus();
  }
  async function saveBlockAction() {
    const action = blockAction;
    if (!action || action.hotelId !== hotelId || readSession().hotelId !== hotelId || blockLock.current) return;
    if (
      action.blockId
        ? !canRelease
        : !canBlock ||
          action.checkIn < today ||
          !validRoomStay(action.checkIn, action.checkOut) ||
          action.reason.trim().length < 3 ||
          action.reason.trim().length > 300
    )
      return;
    blockLock.current = true;
    setBlockBusy(true);
    setBlockError('');
    try {
      const response = await requestJson<{ data: { id: string; roomId?: string; active: boolean } }>(
        hotelPath(
          action.blockId
            ? '/inventory-blocks/' + encodeURIComponent(action.blockId) + '/release'
            : '/inventory-blocks',
        ),
        {
          method: 'POST',
          ...(action.blockId
            ? {}
            : {
                body: {
                  roomId: action.roomId,
                  checkIn: action.checkIn,
                  checkOut: action.checkOut,
                  reason: action.reason.trim(),
                },
              }),
        },
      );
      if (readSession().hotelId !== action.hotelId) return;
      if (
        !response.data ||
        typeof response.data.id !== 'string' ||
        !/^\d+$/.test(response.data.id) ||
        response.data.active !== !action.blockId ||
        (action.blockId ? response.data.id !== action.blockId : response.data.roomId !== action.roomId)
      )
        throw new Error('The server response could not be verified. Refresh the calendar before retrying.');
      setBlockAction(null);
      await client.invalidateQueries({ predicate: (q) => q.queryKey.includes(action.hotelId) });
      await refreshCalendar();
      restoreFocus();
    } catch (error) {
      if (readSession().hotelId === action.hotelId)
        setBlockError(error instanceof Error ? error.message : 'Unable to update room availability.');
    } finally {
      blockLock.current = false;
      setBlockBusy(false);
    }
  }
  return {
    blockAction,
    setBlockAction,
    blockBusy,
    blockError,
    blockDialog,
    openBlock,
    closeBlock,
    saveBlockAction,
  };
}
