import { useId } from 'react';
import type { FormEvent, RefObject } from 'react';
import { Link } from '@tanstack/react-router';
import { X } from 'lucide-react';
import type { LiveRecord } from '../../../api/liveReservations';
import { readableDate } from '../../../lib/format';

type Props = {
  record: LiveRecord;
  hotelId: string | null;
  linkedRoomCount: number;
  canReadFinance: boolean;
  busy: boolean;
  saved: boolean;
  error: string;
  cancellationDialog: RefObject<HTMLDialogElement | null>;
  onSubmit: (event: FormEvent) => void;
};

export function BookingCancellationDialog({record, hotelId, linkedRoomCount, canReadFinance, busy, saved, error, cancellationDialog, onSubmit}: Props) {
  const titleId = useId();
  return (
    <dialog ref={cancellationDialog} className="bd-cancel-dialog" aria-labelledby={titleId} onCancel={event=>{event.stopPropagation();if(busy)event.preventDefault();}}>
  <header className="bd-checkin-header"><h3 id={titleId}>Cancel booking?</h3><button type="button" className="btn-inline" aria-label="Close cancellation" disabled={busy} onClick={()=>cancellationDialog.current?.close()}><X size={20}/></button></header>
  <form onSubmit={onSubmit}>
   <div className="bd-cancel-body">
    <strong>{record.guestName?.trim()||record.reference}</strong>
    <small>{record.reference} · {readableDate(record.checkIn)} – {readableDate(record.checkOut)}</small>
    <p>This cancels the booking and releases its rooms. No manager approval is required.</p>
    {linkedRoomCount>1&&<p>All linked rooms will be cancelled together. If any room cannot be cancelled, the booking remains unchanged.</p>}
    <small>Eligible unpaid charges are reversed automatically. Payments and refunds are not changed by this action. Existing financial restrictions may prevent cancellation.</small>
    {error&&<p role="alert" className="stay-feedback-error">{error}</p>}
    {error&&canReadFinance&&<Link to="/billing" search={{booking:record.id,hotel:hotelId??undefined}}>Review billing</Link>}
   </div>
   <footer className="bd-checkin-footer"><button type="button" className="btn-inline" disabled={busy} onClick={()=>cancellationDialog.current?.close()}>Keep booking</button><button type="submit" className="bd-cancel-confirm" disabled={busy||saved}>{busy?'Cancelling…':'Cancel booking'}</button></footer>
  </form>
 </dialog>
  );
}
