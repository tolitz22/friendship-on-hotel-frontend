import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import type { LiveRecord } from '../../../api/liveReservations';
import { EarlyCheckOutRequest } from '../../../components/EarlyCheckOutRequest';

type DepartureProps = {
  record: LiveRecord;
  hotelId: string | null;
  hotelDate: string;
  earlyDepartureWindow: boolean;
  busy: boolean;
  acknowledged: boolean;
  confirmedDepartureAt: string;
  canCheckOut: boolean;
  blockedReason: string | null;
  onDepartureTimeChange: (value: string) => void;
  onAcknowledgedChange: (value: boolean) => void;
  onCheckout: () => void;
};

export function BookingDepartureControls({
  record, hotelId, hotelDate, earlyDepartureWindow, busy, acknowledged,
  confirmedDepartureAt, canCheckOut, blockedReason, onDepartureTimeChange,
  onAcknowledgedChange, onCheckout,
}: DepartureProps) {
  if (earlyDepartureWindow) {
    return <EarlyCheckOutRequest key={'checkout-'+record.id+'-'+hotelId} record={record} today={hotelDate}/>;
  }
  return <>
    <label className="night-audit-date">
      Departure time (optional)
      <input className="wizard-input" type="datetime-local" value={confirmedDepartureAt}
        disabled={busy} onChange={event=>onDepartureTimeChange(event.target.value)}/>
    </label>
    <label className="stay-confirm-check">
      <input type="checkbox" checked={acknowledged} disabled={busy}
        onChange={event=>onAcknowledgedChange(event.target.checked)}/>
      <span>I confirm the guest has departed and I have reviewed the bill.</span>
    </label>
    <div className="stay-action-footer">
      <button type="button" className="btn-primary stay-submit-btn" disabled={!canCheckOut} onClick={onCheckout}>
        {busy?'Saving…':'Complete checkout'} <ArrowRight size={17}/>
      </button>
      {blockedReason&&<span className="stay-blocked-hint">{blockedReason}</span>}
    </div>
  </>;
}

export function BookingStayHandoff({bookingId, message}: {bookingId: string; message: string}) {
  return <>
    <p role="status" className="stay-feedback-success"><CheckCircle2 size={17}/>{message}</p>
    <div className="stay-operation-next-links">
      <Link to="/housekeeping" search={{}}>View housekeeping queue <ArrowRight size={14}/></Link>
      <Link to="/billing" search={{booking:bookingId}}>Review guest bill <ArrowRight size={14}/></Link>
    </div>
  </>;
}

export function BookingCheckoutHandoffNote() {
  return <p className="stay-security-note">Checkout applies to all linked rooms and creates a cleaning task for each departing room. It does not change payments or issue refunds.</p>;
}
