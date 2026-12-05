import { useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { canSavePricedAmendment, type AmendmentPreview } from '../../../api/stayAmendmentPreview';
import type { LiveRecord } from '../../../api/liveReservations';
import { dateLabel } from '../../../shared/utils/format';
import { addDays } from '../calendarDate';

export type StayDateDraft = { checkIn: string; checkOut: string };

type StayAmendmentDialogProps = {
  record: Pick<LiveRecord, 'reference' | 'guestName' | 'checkOut'>;
  hotelDate: string;
  expiredStay: boolean;
  busy: boolean;
  isWritePending: () => boolean;
  onReview: (dates: StayDateDraft) => Promise<AmendmentPreview | undefined>;
  onSave: (dates: StayDateDraft, preview: AmendmentPreview | null) => Promise<boolean>;
};

export function StayAmendmentDialog({
  record,
  hotelDate,
  expiredStay,
  busy,
  isWritePending,
  onReview,
  onSave,
}: StayAmendmentDialogProps) {
  const trigger = useRef<HTMLButtonElement>(null);
  const amendDialog = useRef<HTMLDialogElement>(null);
  const [newArrival, setNewArrival] = useState(hotelDate);
  const [newDeparture, setNewDeparture] = useState(addDays(hotelDate, 1));
  const [amendPreview, setAmendPreview] = useState<AmendmentPreview | null>(null);
  const [amendError, setAmendError] = useState('');
  const validDates = !!newArrival && newArrival >= hotelDate && newDeparture > newArrival;

  function clearReview() {
    setAmendError('');
    setAmendPreview(null);
  }
  function open() {
    setNewArrival(hotelDate);
    setNewDeparture(expiredStay ? addDays(hotelDate, 1) : record.checkOut);
    clearReview();
    amendDialog.current?.showModal();
  }
  async function review() {
    if (!validDates || isWritePending()) return;
    clearReview();
    try {
      const preview = await onReview({ checkIn: newArrival, checkOut: newDeparture });
      if (preview) setAmendPreview(preview);
    } catch (cause) {
      setAmendError(cause instanceof Error ? cause.message : 'Could not review these dates.');
    }
  }
  async function save() {
    if (!validDates || isWritePending() || (amendPreview && !canSavePricedAmendment(amendPreview))) return;
    setAmendError('');
    try {
      if (await onSave({ checkIn: newArrival, checkOut: newDeparture }, amendPreview)) {
        amendDialog.current?.close();
        setAmendPreview(null);
      }
    } catch (cause) {
      setAmendPreview(null);
      setAmendError(
        (cause instanceof Error ? cause.message : 'Could not update stay dates.') +
          ' Review the dates again before retrying.',
      );
    }
  }

  return (
    <>
      <div style={{ display: 'grid', gap: 10, marginTop: 16 }}>
        <button ref={trigger} type="button" className="btn-primary" disabled={busy} onClick={open}>
          Modify stay dates <ArrowRight size={16} />
        </button>
      </div>
      <dialog
        ref={amendDialog}
        className="billing-action-modal"
        style={{
          position: 'fixed',
          inset: 0,
          margin: 'auto',
          width: 'min(480px, calc(100% - 32px))',
          maxHeight: 'calc(100dvh - 32px)',
          overflowY: 'auto',
          color: 'var(--text)',
        }}
        aria-label="Modify stay dates"
        onCancel={(event) => {
          event.stopPropagation();
          if (isWritePending()) event.preventDefault();
        }}
        onClose={() => trigger.current?.focus()}
      >
        <form
          className="billing-payment-fields"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <header className="billing-action-modal-header">
            <div>
              <h3>Modify stay dates</h3>
              <p>
                {record.reference} · {record.guestName}
              </p>
            </div>
          </header>
          <p>
            Choose a new arrival and departure. Room availability is checked when saving. Bookings with existing
            folios require financial review.
          </p>
          <label className="night-audit-date">
            Arrival
            <input
              type="date"
              className="wizard-input"
              required
              min={hotelDate}
              value={newArrival}
              disabled={busy}
              onChange={(event) => {
                clearReview();
                setNewArrival(event.target.value);
                if (newDeparture <= event.target.value) setNewDeparture(addDays(event.target.value, 1));
              }}
            />
          </label>
          <label className="night-audit-date">
            Departure
            <input
              type="date"
              className="wizard-input"
              required
              min={addDays(newArrival || hotelDate, 1)}
              value={newDeparture}
              disabled={busy}
              onChange={(event) => {
                clearReview();
                setNewDeparture(event.target.value);
              }}
            />
          </label>
          <button
            type="button"
            className="btn-inline"
            disabled={busy || !validDates}
            onClick={() => void review()}
          >
            {busy ? 'Working…' : 'Preview priced stay change'}
          </button>
          {amendPreview && (
            <section aria-label="Stay change price comparison" aria-live="polite">
              <h4>Room charge comparison</h4>
              <p>
                {dateLabel(amendPreview.oldCheckIn)} – {dateLabel(amendPreview.oldCheckOut)} →{' '}
                {dateLabel(amendPreview.checkIn)} – {dateLabel(amendPreview.checkOut)}
              </p>
              {(
                [
                  ['Original room charges', amendPreview.originalRoomSubtotalMinor],
                  ['Proposed room charges', amendPreview.proposedRoomSubtotalMinor],
                  ['Difference', amendPreview.differenceMinor],
                ] as const
              ).map(([label, amount]) => (
                <div className="rb-summary-row" key={label}>
                  <span>{label}</span>
                  <strong>
                    {new Intl.NumberFormat('en-PH', { style: 'currency', currency: amendPreview.currency }).format(
                      amount / 100,
                    )}
                  </strong>
                </div>
              ))}
              {amendPreview.taxAmendmentPlan && (
                <section className="booking-tax-snapshot-body" aria-label="Tax-aware date change">
                  <strong>Room-night changes</strong>
                  <p>
                    {amendPreview.taxAmendmentPlan.retained.length} retained ·{' '}
                    {amendPreview.taxAmendmentPlan.removed.length} removed ·{' '}
                    {amendPreview.taxAmendmentPlan.added.length} added
                  </p>
                  {(
                    [
                      ['Removed gross charges', amendPreview.taxAmendmentPlan.removedGrossMinor],
                      ['Added gross charges', amendPreview.taxAmendmentPlan.addedGrossMinor],
                      ['Proposed net room revenue', amendPreview.taxAmendmentPlan.proposedNetMinor],
                      ['Proposed VAT', amendPreview.taxAmendmentPlan.proposedVatMinor],
                    ] as const
                  ).map(([label, amount]) => (
                    <div className="rb-summary-row" key={label}>
                      <span>{label}</span>
                      <strong>
                        {new Intl.NumberFormat('en-PH', {
                          style: 'currency',
                          currency: amendPreview.currency,
                        }).format(amount / 100)}
                      </strong>
                    </div>
                  ))}
                  <p className="desk-muted">
                    Retained nights use their original tax evidence. Only added nights use the current applicable
                    policy.
                  </p>
                </section>
              )}
              <details>
                <summary>Proposed nightly rates</summary>
                {amendPreview.nightlyRates.map((night) => (
                  <div className="rb-summary-row" key={night.date}>
                    <span>
                      {dateLabel(night.date)} · {night.source.replaceAll('_', ' ')}
                    </span>
                    <strong>
                      {new Intl.NumberFormat('en-PH', {
                        style: 'currency',
                        currency: amendPreview.currency,
                      }).format(night.amountMinor / 100)}
                    </strong>
                  </div>
                ))}
              </details>
              {amendPreview.closedPeriodAffected && (
                <p role="alert" className="stay-feedback-error">
                  This change affects a closed financial period. An audited financial correction is required.
                </p>
              )}
              {amendPreview.taxAmendmentWriteBlocked && (
                <p role="status" className="desk-muted">
                  {amendPreview.requiresFinancialCorrection
                    ? 'Existing payments, adjustments or accounting need an independent financial correction.'
                    : 'Tax-aware changes cannot be saved until the hotel and financial ledger are ready.'}{' '}
                  No guest charges have changed.
                </p>
              )}
              {!amendPreview.taxAmendmentWriteBlocked &&
                !amendPreview.closedPeriodAffected &&
                amendPreview.requiresFinancialCorrection && (
                  <p role="alert" className="stay-feedback-error">
                    Existing accounting requires a reviewed financial correction.
                  </p>
                )}
              {!canSavePricedAmendment(amendPreview) &&
                !amendPreview.requiresFinancialCorrection &&
                !amendPreview.closedPeriodAffected && (
                  <p className="desk-muted">Priced saving is unavailable for this booking.</p>
                )}
              <p className="desk-muted">
                Dates and charges have not changed yet. This comparison covers room charges, not the final bill or
                refund. Existing payments are not changed.
              </p>
            </section>
          )}
          {amendError && (
            <p role="alert" className="stay-feedback-error">
              {amendError}
            </p>
          )}
          <button
            type="submit"
            className="btn-primary"
            disabled={busy || !!(amendPreview && !canSavePricedAmendment(amendPreview)) || !validDates}
          >
            {busy ? 'Saving…' : amendPreview ? 'Confirm priced stay changes' : 'Save unpriced stay dates'}
          </button>
          <button
            type="button"
            className="btn-inline"
            disabled={busy}
            onClick={() => amendDialog.current?.close()}
          >
            Cancel
          </button>
        </form>
      </dialog>
    </>
  );
}
