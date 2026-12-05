import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowRight, RefreshCw, ShieldCheck } from 'lucide-react';
import { listHousekeepingTasks, parseLiveHousekeeping } from '../../../api/liveHousekeeping';
import { useLiveReadiness } from '../../../api/liveRoomReadiness';
import { readSession } from '../../../api/session';
import { QueryFeedback } from '../../../shared/components/QueryFeedback';
import { readableDateTime } from '../../../shared/utils/format';
import { taskNames } from '../../housekeeping/taskDisplay';

export function ArrivalHousekeepingDialog({
  hotelId,
  roomId,
  roomNumber,
  roomType,
  manager,
  onClose,
}: {
  hotelId: string;
  roomId: string;
  roomNumber: string | null;
  roomType: string | null;
  manager: boolean;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const readiness = useLiveReadiness(roomId);
  const tasks = useQuery({
    queryKey: ['live', 'arrival-housekeeping', hotelId, roomId, roomNumber],
    enabled: !!roomNumber,
    retry: false,
    refetchInterval: 15000,
    queryFn: async () => {
      if (!roomNumber || readSession().hotelId !== hotelId) throw new Error('Selected room or hotel changed.');
      const queues = ['active', 'pending_inspection', 'completed'] as const;
      const results = await Promise.all(
        queues.map((queue) =>
          listHousekeepingTasks(1, queue === 'completed' ? 1 : 100, { room: roomNumber, queue }),
        ),
      );
      if (readSession().hotelId !== hotelId) throw new Error('Selected hotel changed.');
      const [active, pending, completed] = results.map((raw) => {
        const parsed = parseLiveHousekeeping(raw, hotelId);
        if (parsed.data.some((task) => task.roomId !== roomId))
          throw new Error('Task response belongs to another room.');
        return parsed;
      });
      return { active, pending, completed };
    },
  });
  useEffect(() => {
    const modal = dialog.current;
    const previous = document.activeElement;
    modal?.showModal();
    return () => {
      modal?.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);
  const latest = readiness.data?.inspection;
  const current =
    latest?.status === 'approved' &&
    !readiness.data?.blockers.newTurnoverSinceInspection &&
    !readiness.data?.blockers.newRoomWorkSinceInspection;
  const active = tasks.data?.active.data ?? [];
  const pending = tasks.data?.pending.data ?? [];
  const latestCompleted = tasks.data?.completed.data[0];
  const outstanding = [...active, ...pending.filter((task) => !active.some((item) => item.id === task.id))];
  return (
    <dialog
      ref={dialog}
      className="billing-action-modal"
      style={{
        position: 'fixed',
        inset: 0,
        margin: 'auto',
        width: 'min(520px, calc(100% - 24px))',
        maxHeight: 'calc(100dvh - 24px)',
        overflowY: 'auto',
        color: 'var(--text)',
      }}
      aria-label={'Housekeeping for room ' + (roomNumber ?? roomId)}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
    >
      <div className="billing-payment-fields">
        <header className="billing-action-modal-header">
          <div>
            <h3>Room {roomNumber ?? '#' + roomId} · Housekeeping</h3>
            <p>{roomType ?? 'Assigned room'}</p>
          </div>
          <button type="button" className="btn-inline" onClick={onClose} aria-label="Close room housekeeping">
            Close
          </button>
        </header>
        <div className="stay-requirement">
          <span className={'stay-requirement-mark' + (readiness.data?.advisoryReady ? ' done' : '')}>
            <ShieldCheck size={17} />
          </span>
          <div>
            <strong>
              {readiness.isError
                ? 'Readiness unavailable'
                : readiness.isPending
                  ? 'Checking readiness…'
                  : readiness.data?.advisoryReady
                    ? 'Room ready'
                    : 'Room needs attention'}
            </strong>
            <small>
              {readiness.isSuccess
                ? current
                  ? 'Physical inspection is current'
                  : latest
                    ? 'Physical inspection needs attention'
                    : 'No physical inspection recorded'
                : 'Room status is being verified.'}
            </small>
          </div>
        </div>
        {readiness.isError && <p role="alert">Could not verify room readiness.</p>}
        {readiness.isSuccess && latest && (
          <details>
            <summary>Inspection checklist</summary>
            <ul style={{ paddingLeft: 20 }}>
              <li>Cleanliness: {latest.checks.cleaningVerified ? 'Checked' : 'Not checked'}</li>
              <li>Safety: {latest.checks.safetyVerified ? 'Checked' : 'Not checked'}</li>
              <li>Amenities: {latest.checks.amenitiesVerified ? 'Checked' : 'Not checked'}</li>
            </ul>
            <p>Recorded {readableDateTime(latest.createdAt)}</p>
          </details>
        )}
        <h4>Cleaning tasks</h4>
        {!roomNumber ? (
          <p>Room number is unavailable. Refresh the booking to look up its tasks.</p>
        ) : (
          <QueryFeedback loading={tasks.isPending} error={tasks.error} onRetry={() => void tasks.refetch()} />
        )}
        {tasks.isSuccess && (
          <>
            {outstanding.length === 0 && (
              <p role="status">No outstanding cleaning or final inspection tasks for this room.</p>
            )}
            {outstanding.map((task) => (
              <article
                key={task.id}
                style={{
                  border: '1px solid var(--border, #dce0e5)',
                  borderRadius: 12,
                  padding: 12,
                  display: 'grid',
                  gap: 8,
                }}
              >
                <strong>{taskNames[task.type]}</strong>
                <span>
                  {task.status === 'done'
                    ? 'Awaiting final inspection'
                    : task.status === 'in_progress'
                      ? 'Cleaning in progress'
                      : 'To do'}{' '}
                  ·{' '}
                  {task.assignedName ||
                    task.assignedTo ||
                    (task.assignedUserId ? 'Assigned employee' : 'Unassigned')}
                </span>
                {!!task.checklist?.length && (
                  <small>
                    {task.checklist.filter((item) => item.checkedAt !== null).length} of {task.checklist.length}{' '}
                    checklist items completed
                  </small>
                )}
                {task.dueAt && <small>Due: {readableDateTime(task.dueAt)}</small>}
                {manager && (
                  <Link to="/housekeeping" search={{ task: task.id }} className="btn-inline">
                    {task.status === 'done' ? 'Open final inspection' : 'Manage this task'}{' '}
                    <ArrowRight size={14} />
                  </Link>
                )}
              </article>
            ))}
            {latestCompleted && (
              <details>
                <summary>Latest completed task</summary>
                <p>
                  {taskNames[latestCompleted.type]}
                  {latestCompleted.completedAt ? ' · ' + readableDateTime(latestCompleted.completedAt) : ''}
                </p>
                {manager && (
                  <Link to="/housekeeping" search={{ task: latestCompleted.id }} className="btn-inline">
                    View task history <ArrowRight size={14} />
                  </Link>
                )}
              </details>
            )}
            {(tasks.data.active.meta.total > active.length || tasks.data.pending.meta.total > pending.length) && (
              <p role="status">Additional tasks exist; only the first 100 of each outstanding queue are shown.</p>
            )}
          </>
        )}
        {!manager && outstanding.length > 0 && (
          <small>Housekeeping staff or a manager can update these tasks.</small>
        )}
        <button
          type="button"
          className="btn-inline"
          disabled={readiness.isFetching || tasks.isFetching}
          onClick={() => {
            void readiness.refetch();
            if (roomNumber) void tasks.refetch();
          }}
        >
          <RefreshCw size={15} /> Refresh room status
        </button>
        <button type="button" className="btn-primary" onClick={onClose}>
          Back to check-in <ArrowRight size={15} />
        </button>
      </div>
    </dialog>
  );
}
