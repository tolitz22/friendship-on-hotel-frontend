import { useEffect, useId, useRef } from 'react';
import { AlertTriangle, ArrowRight, CalendarDays, CreditCard, Moon, X } from 'lucide-react';
import type { LiveRecord } from '../../../api/liveReservations';
import { QueryFeedback } from '../../../shared/components/QueryFeedback';

type ArrivalBill = {
  currency: string;
  accommodationMinor: number;
  recordedBalance: number;
  recordedPayments: number;
  pendingRecordedMinor: number;
  netRecordedChargesMinor: number;
  verifiedRefundsMinor: number;
};

type ArrivalPaymentSummary = {
  loading: boolean;
  error: Error | null;
  onRetry: () => void;
  pendingPayment: boolean;
  bill?: ArrivalBill;
};

type BookingCheckInDialogProps = {
  record: Pick<
    LiveRecord,
    'guestName' | 'checkIn' | 'checkOut' | 'assignedRoomId' | 'assignedRoomNumber' | 'roomTypeName'
  >;
  linkedRoomCount: number;
  paymentSummary?: ArrivalPaymentSummary;
  warning: string | null;
  acknowledged: boolean;
  busy: boolean;
  paymentBusy: boolean;
  canCheckIn: boolean;
  paymentFetching: boolean;
  error: string;
  onAssignRoom?: () => void;
  onTakePayment?: () => void;
  onReviewRequirements: () => void;
  onAcknowledgedChange: (acknowledged: boolean) => void;
  onClose: () => void;
  onCheckIn: () => void;
};

function arrivalDate(date: string) {
  return new Intl.DateTimeFormat('en-PH', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    weekday: 'short',
    timeZone: 'UTC',
  }).format(new Date(date + 'T12:00:00Z'));
}

export function BookingCheckInDialog({
  record,
  linkedRoomCount,
  paymentSummary,
  warning,
  acknowledged,
  busy,
  paymentBusy,
  canCheckIn,
  paymentFetching,
  error,
  onAssignRoom,
  onTakePayment,
  onReviewRequirements,
  onAcknowledgedChange,
  onClose,
  onCheckIn,
}: BookingCheckInDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const nights = Math.max(
    0,
    (Date.parse(record.checkOut + 'T00:00:00Z') - Date.parse(record.checkIn + 'T00:00:00Z')) / 86400000,
  );
  const bill = paymentSummary?.bill;
  const formatMoney = (minor: number) =>
    new Intl.NumberFormat('en-PH', { style: 'currency', currency: bill?.currency ?? 'PHP' }).format(minor / 100);

  useEffect(() => {
    const modal = dialog.current;
    const previous = document.activeElement;
    if (modal && !modal.open) modal.showModal();
    return () => {
      if (modal?.open) modal.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      className="bd-checkin-dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
    >
      <header className="bd-checkin-header">
        <h3 id={titleId}>Check-in</h3>
        <button
          type="button"
          className="btn-inline"
          aria-label="Close check-in"
          disabled={busy || paymentBusy}
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </header>
      <div className="bd-checkin-body">
        <div className="bd-checkin-guest">
          <h2>{record.guestName?.trim() || 'Guest details unavailable'}</h2>
          <div className="bd-checkin-meta">
            <span>
              <Moon size={15} /> {nights} {nights === 1 ? 'night' : 'nights'}
            </span>
            <span>
              <CalendarDays size={15} /> {arrivalDate(record.checkIn)} – {arrivalDate(record.checkOut)}
            </span>
          </div>
        </div>
        {linkedRoomCount > 1 && (
          <p className="bd-checkin-note">
            Check-in applies to all {linkedRoomCount} linked rooms. Every room must pass the server's arrival
            validations.
          </p>
        )}
        <section className="bd-checkin-card" aria-label="Room and payment summary">
          <div className="bd-checkin-room">
            <div>
              <strong>
                {record.assignedRoomId
                  ? (record.assignedRoomNumber ?? 'Room #' + record.assignedRoomId)
                  : 'Room not assigned'}
              </strong>
              <span>{record.roomTypeName ?? 'Booked category'}</span>
            </div>
            {onAssignRoom ? (
              <button type="button" className="btn-inline" disabled={busy} onClick={onAssignRoom}>
                Assign room
              </button>
            ) : (
              bill && <strong>{formatMoney(bill.accommodationMinor)}</strong>
            )}
          </div>
          {paymentSummary && (
            <>
              <QueryFeedback
                loading={paymentSummary.loading}
                error={paymentSummary.error}
                onRetry={paymentSummary.onRetry}
              />
              {bill && (
                <div className="bd-checkin-financials">
                  <div>
                    <small>
                      {bill.recordedBalance < 0
                        ? 'Recorded credit'
                        : bill.pendingRecordedMinor > 0
                          ? 'Balance after recorded payments'
                          : 'Balance due'}
                    </small>
                    <strong
                      className={bill.recordedBalance > 0 ? 'bd-due' : bill.recordedBalance === 0 ? 'bd-paid' : ''}
                    >
                      {formatMoney(Math.abs(bill.recordedBalance))}
                    </strong>
                  </div>
                  <div>
                    <small>Paid (staff confirmed)</small>
                    <strong>{formatMoney(bill.recordedPayments - bill.pendingRecordedMinor)}</strong>
                    {bill.pendingRecordedMinor > 0 && (
                      <small>Pending: {formatMoney(bill.pendingRecordedMinor)}</small>
                    )}
                  </div>
                  <div>
                    <small>Booking total</small>
                    <strong>{formatMoney(bill.netRecordedChargesMinor)}</strong>
                  </div>
                </div>
              )}
              {paymentSummary.pendingPayment && (
                <p className="bd-checkin-note">Payment review pending. Do not collect the same payment again.</p>
              )}
              {bill && bill.verifiedRefundsMinor > 0 && (
                <p className="bd-checkin-note">Verified refunds: {formatMoney(bill.verifiedRefundsMinor)}</p>
              )}
            </>
          )}
        </section>
        {warning && (
          <div className="bd-checkin-warning" role="status">
            <AlertTriangle size={17} />
            <div>
              {warning}{' '}
              <button type="button" className="stay-text-button" disabled={busy} onClick={onReviewRequirements}>
                Review requirements <ArrowRight size={14} />
              </button>
            </div>
          </div>
        )}
        <label className="stay-confirm-check bd-checkin-ack">
          <input
            type="checkbox"
            checked={acknowledged}
            disabled={busy || paymentBusy}
            onChange={(event) => onAcknowledgedChange(event.target.checked)}
          />
          <span>I have verified the guest’s identity.</span>
        </label>
        {error && (
          <p role="alert" className="stay-feedback-error">
            <AlertTriangle size={16} />
            {error}
          </p>
        )}
      </div>
      <footer className="bd-checkin-footer">
        <button type="button" className="btn-inline" disabled={busy || paymentBusy} onClick={onClose}>
          Cancel
        </button>
        <div className="bd-checkin-actions">
          {onTakePayment && (
            <button
              type="button"
              className="btn-inline"
              disabled={busy || paymentBusy || paymentFetching}
              onClick={onTakePayment}
            >
              <CreditCard size={16} /> Take payment
            </button>
          )}
          <button type="button" className="btn-primary" disabled={!canCheckIn || paymentBusy} onClick={onCheckIn}>
            {busy ? 'Checking in…' : 'Check-in'}
          </button>
        </div>
      </footer>
    </dialog>
  );
}
