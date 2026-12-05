import { Link } from '@tanstack/react-router';
import { ArrowRight, CreditCard } from 'lucide-react';
import type { LiveRecord } from '../../../api/liveReservations';
import type { useBookingRoomGroup } from '../../../api/groupReservations';
import type { useGroupFinancialSummary } from '../../../api/groupFinance';
import type { useSettlementStatement } from '../api/settlementStatement';
import { QueryFeedback } from '../../../components/QueryFeedback';
import { BookingTaxSnapshotPanel } from '../../../components/BookingTaxSnapshotPanel';
import { statusLabel } from '../../../lib/format';

type GroupFinance = ReturnType<typeof useGroupFinancialSummary>;
type CheckoutStatement = ReturnType<typeof useSettlementStatement>;
type Props = {
  record: LiveRecord;
  hotelId: string | null;
  linkedRoomCount: number;
  roomGroup: ReturnType<typeof useBookingRoomGroup>;
  groupFinance: GroupFinance;
  combined: NonNullable<GroupFinance['data']>['currencies'][number] | undefined;
  checkoutStatement: CheckoutStatement;
  bill: CheckoutStatement['data'];
  payableGroup: boolean;
  canOperate: boolean;
  canCollect: boolean;
  isFinished: boolean;
  busy: boolean;
  accommodationMinor: number;
  completeRoomTax: boolean;
  roomVatMinor: number;
  otherChargesMinor: number;
  adjustmentMinor: number;
  recordedPayments: number;
  pendingRecordedMinor: number;
  recordedBalance: number;
  pendingPayment: boolean;
  paymentDates: {isPending: boolean; isError: boolean; refetch: () => Promise<unknown>};
  paymentDate: (id: string) => string;
  billMoney: (minor: number) => string;
  onTakePayment: () => void;
  onOpenCombinedBill: () => void;
};

export function BookingBillingPanel({
  record, hotelId, linkedRoomCount, roomGroup, groupFinance, combined, checkoutStatement,
  bill, payableGroup, canOperate, canCollect, isFinished, busy, accommodationMinor, completeRoomTax,
  roomVatMinor, otherChargesMinor, adjustmentMinor, recordedPayments, pendingRecordedMinor,
  recordedBalance, pendingPayment, paymentDates, paymentDate, billMoney, onTakePayment, onOpenCombinedBill,
}: Props) {
  return (
    <div className="bd-panel bd-billing-panel">
    <QueryFeedback loading={checkoutStatement.isPending} error={checkoutStatement.error} onRetry={()=>void checkoutStatement.refetch()}/>
    {linkedRoomCount>1?<section aria-label="Combined financial summary">
      <h3 className="bd-billing-label">Booking financial summary</h3>
      {combined?<div className="bd-card bd-financial-summary">
       {groupFinance.data?.rooms.map(room=>room.priced&&<div className="bd-payment-row" key={room.bookingId}><span>Room {roomGroup.data?.rooms.find(r=>r.bookingId===room.bookingId)?.roomNumber??room.reference}</span><strong>{billMoney(room.netRecordedChargesMinor)}</strong></div>)}
       <div className="bd-payment-row bd-payment-total"><strong>Booking total</strong><strong>{billMoney(combined.netRecordedChargesMinor)}</strong></div>
       <div className="bd-payment-row"><span>Recorded payments</span><strong>{billMoney(combined.recordedPaymentsMinor)}</strong></div>
       <div className="bd-payment-row"><span>Balance due</span><strong>{billMoney(combined.balanceAfterRecordedPaymentsMinor)}</strong></div>
       {payableGroup&&canOperate&&canCollect&&!isFinished&&<button type="button" className="btn-inline" disabled={busy||groupFinance.isFetching} onClick={onOpenCombinedBill}>Take payment</button>}
      </div>:<QueryFeedback loading={groupFinance.isPending} error={groupFinance.error} onRetry={()=>void groupFinance.refetch()}/>}
      <p className="bd-billing-note">Individual room transactions remain available in the room folios.</p>
     </section>:checkoutStatement.isSuccess&&bill&&<>
     <section aria-label="Financial summary">
      <h3 className="bd-billing-label">Financial summary</h3>
      <div className="bd-card bd-financial-summary">
       <div className="bd-payment-row"><span>Accommodation</span><strong>{billMoney(accommodationMinor)}</strong></div>
       {completeRoomTax&&<div className="bd-payment-row bd-tax-line"><span>Recorded accommodation VAT</span><span>{billMoney(roomVatMinor)}</span></div>}
       {otherChargesMinor!==0&&<div className="bd-payment-row"><span>Other charges</span><strong>{billMoney(otherChargesMinor)}</strong></div>}
       {adjustmentMinor!==0&&<div className="bd-payment-row"><span>Net adjustments</span><strong>{billMoney(adjustmentMinor)}</strong></div>}
       <div className="bd-payment-row bd-payment-total"><strong>Booking total</strong><strong>{billMoney(bill.netRecordedChargesMinor)}</strong></div>
       <div className="bd-payment-row"><span>Paid (staff confirmed)</span><strong>{billMoney(recordedPayments-pendingRecordedMinor)}</strong></div>
       {pendingRecordedMinor>0&&<div className="bd-payment-row"><span>Payment awaiting review</span><strong>{billMoney(pendingRecordedMinor)}</strong></div>}
       {bill.verifiedRefundsMinor>0&&<div className="bd-payment-row"><span>Verified refunds</span><strong>{billMoney(bill.verifiedRefundsMinor)}</strong></div>}
       <div className="bd-payment-row"><span>{recordedBalance<0?'Recorded credit':pendingRecordedMinor>0?'Balance after recorded payments':'Balance due'}</span><strong className={recordedBalance>0?'bd-due':recordedBalance===0?'bd-paid':''}>{billMoney(Math.abs(recordedBalance))}</strong></div>
       {pendingPayment&&<small role="status">Payment review pending. Check existing payments before collecting again.</small>}
      </div>
     </section>
     <section aria-label="Booking payments">
      <div className="bd-billing-table-heading"><h3 className="bd-billing-label">Payments</h3>
       {recordedBalance>0&&!isFinished&&canOperate&&canCollect&&!bill.signed&&!pendingPayment&&bill.currency==='PHP'&&<button type="button" className="btn-inline" disabled={busy||checkoutStatement.isFetching} onClick={onTakePayment}><CreditCard size={15}/> Take payment</button>}
      </div>
      <div className="bd-billing-table-wrap"><table className="bd-billing-table">
       <thead><tr><th>Account</th><th>Transaction type</th><th>Date</th><th>Amount</th><th><span className="bd-sr-only">Details</span></th></tr></thead>
       <tbody>{[...bill.payments].reverse().map(p=><tr key={p.id}>
        <td>{p.method==='cash'?'Cash':p.method==='bank_transfer'?'Bank transfer':p.method==='paymongo'?'PayMongo':statusLabel(p.method)}</td>
        <td>Booking payment{p.status!=='staff_confirmed'&&<small>{statusLabel(p.status)}</small>}{p.status==='staff_confirmed'&&bill.settlementWorkflowEnabled&&p.verificationStatus!=='verified'&&<small>Verification pending</small>}</td>
        <td>{paymentDates.isPending?'—':paymentDate(p.id)}</td>
        <td className={['voided','rejected'].includes(p.status)?'bd-inactive-payment':''}>{billMoney(p.amountMinor)}</td>
        <td><Link to="/billing" search={{booking:record.id,payment:p.id,hotel:hotelId??undefined}} className="btn-inline bd-payment-details" aria-label={'View payment '+p.reference} title="View payment details"><span aria-hidden="true">···</span></Link></td>
       </tr>)}
       {bill.payments.length===0&&<tr><td colSpan={5} className="bd-billing-empty">No payments recorded yet.</td></tr>}
       </tbody></table></div>
       {paymentDates.isError&&<p className="bd-billing-note">Payment dates unavailable. <button type="button" className="btn-inline" onClick={()=>void paymentDates.refetch()}>Retry dates</button></p>}
     </section>
    </>}
    <details className="bd-billing-advanced">
     <summary>Advanced billing details</summary>
     <div>
      {record.paymentPlan&&(record.paymentPlan.advanceMinor>0||record.paymentPlan.securityMinor>0)&&<section aria-label="Original booking collection plan">
       <h3>Booking collection plan</h3>
       {record.paymentPlan.advanceMinor>0&&<p>Planned advance: {billMoney(record.paymentPlan.advanceMinor)} · {record.paymentPlan.advanceTiming==='check_in'?'at check-in':'after booking'}.</p>}
       {record.paymentPlan.securityMinor>0&&<p>Refundable security deposit requirement: {billMoney(record.paymentPlan.securityMinor)} at check-in.</p>}
       <small>Requirements only, not proof of collection.</small>
      </section>}
      <BookingTaxSnapshotPanel key={hotelId+'-tax-'+record.id} hotelId={hotelId} bookingId={record.id} checkIn={record.checkIn} checkOut={record.checkOut}/>
      <Link to="/billing" search={{booking:record.id,hotel:hotelId??undefined}} className="btn-inline">Open full billing &amp; adjustments <ArrowRight size={15}/></Link>
     </div>
    </details>
   </div>
  );
}
