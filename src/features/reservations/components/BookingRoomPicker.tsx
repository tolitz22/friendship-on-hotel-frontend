import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import type { LiveRecord } from '../../../api/liveReservations';
import { useLiveRoomChoices } from '../../../api/liveReservationOperations';
import { QueryFeedback } from '../../../shared/components/QueryFeedback';
import { dateLabel } from '../../../shared/utils/format';

export type RoomAssignmentSelection = { roomId: string; transferReason: string | null };

type BookingRoomPickerProps = {
  record: LiveRecord;
  preferredRoomId?: string | null;
  preferredRoomNumber?: string | null;
  canChooseRoom: boolean;
  busy: boolean;
  error: string;
  isWritePending: () => boolean;
  onClose: () => void;
  onClearMessages: () => void;
  onAssign: (selection: RoomAssignmentSelection) => Promise<void>;
};

export function BookingRoomPicker({
  record,
  preferredRoomId,
  preferredRoomNumber,
  canChooseRoom,
  busy,
  error,
  isWritePending,
  onClose,
  onClearMessages,
  onAssign,
}: BookingRoomPickerProps) {
  const [roomPage, setRoomPage] = useState(1);
  const [roomId, setRoomId] = useState('');
  const [transferReason, setTransferReason] = useState('');
  const [transferConfirmed, setTransferConfirmed] = useState(false);
  const roomDialog = useRef<HTMLDialogElement>(null);
  const movingRoom = record.lifecycleState === 'checked_in';
  const roomAssigned = !!record.assignedRoomId;
  const roomChoices = useLiveRoomChoices(record, roomPage, canChooseRoom);
  const selectedRoom = roomChoices.data?.data.find((r) => r.id === roomId);
  const canAssign =
    canChooseRoom &&
    (record.lifecycleState === 'confirmed' ||
      (movingRoom && !!record.assignedRoomId && transferReason.trim().length >= 10 && transferConfirmed)) &&
    !!selectedRoom &&
    selectedRoom.status === 'available' &&
    roomId !== record.assignedRoomId &&
    !busy;
  const choiceStatus =
    selectedRoom?.reason === 'maintenance_block'
      ? 'Blocked by maintenance for the selected nights.'
      : selectedRoom?.reason === 'reservation_conflict'
        ? 'Already assigned to another reservation during this stay.'
        : selectedRoom?.reason === 'not_ready'
          ? 'Complete housekeeping and a current physical inspection before transferring.'
          : selectedRoom?.current
            ? 'This is already the assigned room.'
            : selectedRoom
              ? 'No listed conflicts. We’ll check availability again when you assign the room.'
              : 'Select an available room to proceed.';

  useEffect(() => {
    const modal = roomDialog.current;
    const previous = document.activeElement;
    if (modal && !modal.open) modal.showModal();
    return () => {
      if (modal?.open) modal.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);
  useEffect(() => {
    if (!preferredRoomId || !preferredRoomNumber || !roomChoices.data || roomId) return;
    const verified = roomChoices.data.data.find(
      (item) =>
        item.id === preferredRoomId &&
        item.number === preferredRoomNumber &&
        item.roomTypeId === record.roomTypeId,
    );
    if (verified && verified.status === 'available') setRoomId(verified.id);
  }, [preferredRoomId, preferredRoomNumber, roomChoices.data, record.roomTypeId, roomId]);

  return (
    <dialog
      ref={roomDialog}
      className="billing-action-modal"
      style={{ margin: 'auto', width: 'min(670px, calc(100% - 32px))', color: 'var(--text)' }}
      aria-labelledby="stay-room-picker-title"
      onCancel={(event) => {
        // The booking detail dialog also handles Escape.
        event.preventDefault();
        event.stopPropagation();
        if (!isWritePending()) onClose();
      }}
    >
      <header className="billing-action-modal-header">
        <div>
          <h3 id="stay-room-picker-title">
            {movingRoom ? 'Transfer occupied guest' : roomAssigned ? 'Change room' : 'Select room'}
          </h3>
          <p>
            {record.reference} · {dateLabel(record.checkIn)} – {dateLabel(record.checkOut)}
          </p>
        </div>
        <button className="btn-inline" type="button" disabled={busy} onClick={onClose}>
          Close
        </button>
      </header>
      {preferredRoomId && (
        <p className="stay-entry-note">
          Calendar selection: Room {preferredRoomNumber ?? preferredRoomId}. Choose it below if currently
          available.
        </p>
      )}
      <div className="stay-picker-caption">
        <span>
          Rooms matching {roomChoices.data?.meta.roomTypeName ?? record.roomTypeName ?? 'booked category'}
        </span>
        <button
          type="button"
          className="stay-text-button"
          onClick={() => void roomChoices.refetch()}
          disabled={roomChoices.isFetching || busy}
        >
          <RefreshCw size={14} /> Refresh availability
        </button>
      </div>
      <QueryFeedback
        loading={roomChoices.isPending}
        error={roomChoices.error}
        onRetry={() => void roomChoices.refetch()}
      />
      {roomChoices.isSuccess && (
        <div className="stay-room-choices" role="radiogroup" aria-label="Available physical rooms">
          {roomChoices.data.data.length === 0 && (
            <p>No matching rooms on this page. Browse another page or ask a manager to review inventory.</p>
          )}
          {roomChoices.data.data.map((room) => (
            <label
              key={room.id}
              className={
                'stay-room-choice' +
                (roomId === room.id ? ' selected' : '') +
                (room.status === 'unavailable' || room.current ? ' unavailable' : '')
              }
            >
              <input
                type="radio"
                name={'room-choice-' + record.id}
                value={room.id}
                checked={roomId === room.id}
                disabled={busy || room.status !== 'available' || room.current}
                onChange={() => {
                  setRoomId(room.id);
                  setTransferConfirmed(false);
                  onClearMessages();
                }}
              />
              <span>
                <strong>Room {room.number}</strong>
                <small>Floor {room.floor ?? '—'}</small>
              </span>
              <em>
                {room.current
                  ? 'Assigned now'
                  : room.reason === 'maintenance_block'
                    ? 'Maintenance block'
                    : room.reason === 'reservation_conflict'
                      ? 'Already booked'
                      : room.reason === 'not_ready'
                        ? 'Not ready'
                        : 'Available'}
              </em>
            </label>
          ))}
        </div>
      )}
      {roomChoices.isSuccess && (
        <div className="stay-room-pagination">
          <span>
            Page {roomChoices.data.meta.page} of {Math.max(1, roomChoices.data.meta.totalPages)} ·{' '}
            {roomChoices.data.meta.total} rooms
          </span>
          <div>
            <button
              className="btn-inline"
              type="button"
              disabled={roomPage <= 1 || busy}
              onClick={() => {
                setRoomPage((p) => p - 1);
                setRoomId('');
              }}
            >
              Previous
            </button>
            <button
              className="btn-inline"
              type="button"
              disabled={roomPage >= roomChoices.data.meta.totalPages || busy}
              onClick={() => {
                setRoomPage((p) => p + 1);
                setRoomId('');
              }}
            >
              Next
            </button>
          </div>
        </div>
      )}
      {movingRoom && (
        <div className="billing-payment-fields">
          <p>
            The guest stays checked in, the original room is queued for cleaning, and all existing charges and
            payments remain unchanged. Handle physical keys separately.
          </p>
          <label>
            Reason for transfer
            <textarea
              className="wizard-input"
              rows={2}
              maxLength={300}
              value={transferReason}
              disabled={busy}
              onChange={(e) => {
                setTransferReason(e.target.value);
                setTransferConfirmed(false);
              }}
              placeholder="Explain the room issue or guest request"
            />
          </label>
          <label className="cash-shift-confirm">
            <input
              type="checkbox"
              checked={transferConfirmed}
              disabled={busy}
              onChange={(e) => setTransferConfirmed(e.target.checked)}
            />{' '}
            I confirmed the guest and belongings have moved out of the original room.
          </label>
        </div>
      )}
      <div className="stay-room-save">
        <span>{choiceStatus}</span>
        <button
          className="btn-primary"
          type="button"
          disabled={!canAssign}
          onClick={() => {
            if (canAssign) void onAssign({ roomId, transferReason: movingRoom ? transferReason : null });
          }}
        >
          {busy
            ? 'Saving room…'
            : selectedRoom
              ? (movingRoom ? 'Transfer to room ' : 'Assign room ') + selectedRoom.number
              : 'Select an available room'}
        </button>
      </div>
      {error && (
        <p role="alert" className="stay-feedback-error">
          <AlertTriangle size={16} />
          {error}
        </p>
      )}
      <p className="stay-security-note">
        This preview does not hold the room. We’ll check availability again when you assign the room.
      </p>
    </dialog>
  );
}
