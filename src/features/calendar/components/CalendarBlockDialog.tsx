import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { validRoomStay } from '../roomCalendarRange';
import type { useCalendarRoomBlock } from '../hooks/useCalendarRoomBlock';

type CalendarBlockDialogProps = {
  hotelId: string | null | undefined;
  today: string;
  canBlock: boolean;
  canRelease: boolean;
  roomBlock: ReturnType<typeof useCalendarRoomBlock>;
};

export function CalendarBlockDialog({
  hotelId,
  today,
  canBlock,
  canRelease,
  roomBlock,
}: CalendarBlockDialogProps) {
  const { blockAction, setBlockAction, blockBusy, blockError, blockDialog, closeBlock, saveBlockAction } =
    roomBlock;
  if (!blockAction || blockAction.hotelId !== hotelId) return null;
  return createPortal(
    <dialog
      ref={blockDialog}
      aria-label={blockAction.blockId ? 'Release room block' : 'Block room'}
      className="lrc-modal lrc-move-dialog lrc-block-dialog"
      onCancel={(event) => {
        event.preventDefault();
        if (!blockBusy) {
          closeBlock();
        }
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void saveBlockAction();
        }}
      >
        <header className="lrc-move-header">
          <h2>{blockAction.blockId ? 'Release room block?' : 'Block room'}</h2>
          <button
            type="button"
            className="btn-inline"
            aria-label="Close block dialog"
            disabled={blockBusy}
            onClick={() => {
              closeBlock();
            }}
          >
            <X size={18} />
          </button>
        </header>
        <p>Room {blockAction.roomNumber}</p>
        <div className="lrc-block-dates">
          <label>
            From
            <input
              type="date"
              required
              min={today}
              disabled={blockBusy || !!blockAction.blockId}
              value={blockAction.checkIn}
              onChange={(event) => setBlockAction((p) => (p ? { ...p, checkIn: event.target.value } : null))}
            />
          </label>
          <label>
            Available again on
            <input
              type="date"
              required
              min={blockAction.checkIn || today}
              disabled={blockBusy || !!blockAction.blockId}
              value={blockAction.checkOut}
              onChange={(event) => setBlockAction((p) => (p ? { ...p, checkOut: event.target.value } : null))}
            />
          </label>
        </div>
        {blockAction.blockId ? (
          <p>
            Reason: {blockAction.reason}. Releasing this block restores availability subject to existing bookings.
          </p>
        ) : (
          <>
            <label>
              Reason
              <input
                required
                minLength={3}
                maxLength={300}
                placeholder="Maintenance, renovation, or private use"
                value={blockAction.reason}
                disabled={blockBusy}
                onChange={(event) => setBlockAction((p) => (p ? { ...p, reason: event.target.value } : null))}
              />
            </label>
            <p className="desk-muted">
              The room cannot be booked for the selected nights. The end date is exclusive.
            </p>
          </>
        )}
        {blockError && (
          <p role="alert" className="lrc-move-error">
            {blockError}
          </p>
        )}
        <div className="lrc-booking-actions">
          <button
            type="button"
            className="btn-inline"
            disabled={blockBusy}
            onClick={() => {
              closeBlock();
            }}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={
              blockBusy ||
              (blockAction.blockId
                ? !canRelease
                : !canBlock ||
                  blockAction.checkIn < today ||
                  !validRoomStay(blockAction.checkIn, blockAction.checkOut) ||
                  blockAction.reason.trim().length < 3)
            }
          >
            {blockBusy ? 'Saving…' : blockAction.blockId ? 'Release block' : 'Block room'}
          </button>
        </div>
      </form>
    </dialog>,
    document.body,
  );
}
