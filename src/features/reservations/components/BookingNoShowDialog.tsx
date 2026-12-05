import type { FormEvent, RefObject } from 'react';
import type { LiveRecord } from '../../../api/liveReservations';

type Props = {
  record: LiveRecord;
  busy: boolean;
  error: string;
  noShowDialog: RefObject<HTMLDialogElement | null>;
  onSubmit: (event: FormEvent) => void;
};

export function BookingNoShowDialog({record, busy, error, noShowDialog, onSubmit}: Props) {
  return (
    <dialog ref={noShowDialog} className="billing-action-modal no-show-dialog" aria-label="Confirm no-show" onCancel={event=>{event.stopPropagation();if(busy)event.preventDefault();}}>
       <header className="billing-action-modal-header"><div><h3>Mark as no-show?</h3><p>{record.reference} · {record.guestName}</p></div></header>
       <form className="billing-payment-fields" onSubmit={onSubmit}>
        <p>Use this when the guest never checked in. All linked rooms are marked no-show together. Billing handles any penalty or deposit separately.</p>
        {error&&<p role="alert" className="stay-feedback-error">{error}</p>}
        <button type="submit" className="btn-primary" disabled={busy}>{busy?'Saving…':'Confirm no-show'}</button>
        <button type="button" className="btn-inline" disabled={busy} onClick={()=>noShowDialog.current?.close()}>Keep booking</button>
       </form>
      </dialog>
  );
}
