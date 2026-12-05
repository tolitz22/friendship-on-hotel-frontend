import { Link } from '@tanstack/react-router';
import { ArrowRight, RefreshCw } from 'lucide-react';
import type { LiveRecord } from '../../../api/liveReservations';
import type { useGroupFinancialSummary } from '../../../api/groupFinance';
import type { useSettlementStatement } from '../../../components/SettlementPanel';
import { QueryFeedback } from '../../../components/QueryFeedback';

type GroupFinance = ReturnType<typeof useGroupFinancialSummary>;
type CheckoutStatement = ReturnType<typeof useSettlementStatement>;
type CheckoutBillProps = {
  record: LiveRecord;
  hotelId: string | null;
  linkedRoomCount: number;
  combined: NonNullable<GroupFinance['data']>['currencies'][number] | undefined;
  groupFinance: GroupFinance;
  checkoutStatement: CheckoutStatement;
  bill: CheckoutStatement['data'];
  billStatus: string;
  canReadFinance: boolean;
  canCollectFinance: boolean;
  payableGroup: boolean;
  canOperate: boolean;
  isFinished: boolean;
  busy: boolean;
  comp: boolean;
  compFinancialBlock: string | null;
  financialBlock: string | null;
  earlyDepartureWindow: boolean;
  accommodationMinor: number;
  otherChargesMinor: number;
  adjustmentMinor: number;
  recordedPayments: number;
  pendingRecordedMinor: number;
  recordedBalance: number;
  billMoney: (minor: number) => string;
  onOpenCombinedBill: () => void;
};

export function BookingCheckoutBill({
  record, hotelId, linkedRoomCount, combined, groupFinance, checkoutStatement,
  bill, billStatus, canReadFinance, canCollectFinance, payableGroup, canOperate,
  isFinished, busy, comp, compFinancialBlock, financialBlock, earlyDepartureWindow,
  accommodationMinor, otherChargesMinor, adjustmentMinor, recordedPayments,
  pendingRecordedMinor, recordedBalance, billMoney, onOpenCombinedBill,
}: CheckoutBillProps) {
  return (
    <section className="stay-operation-impact" aria-label="Guest bill and payment status">
      <div className="stay-section-heading">
       <div><h3>Guest bill</h3>{bill&&<p role="status"><strong>{linkedRoomCount>1?(combined?combined.balanceAfterRecordedPaymentsMinor>0?'Balance due':combined.pendingReviewPaymentsMinor>0?'Payment pending':'No recorded balance':'Loading combined bill'):billStatus}</strong></p>}</div>
       {canReadFinance&&(linkedRoomCount>1?<button type="button" className="stay-text-button" onClick={onOpenCombinedBill}>View bill <ArrowRight size={15}/></button>:<Link to="/billing" search={{booking:record.id,hotel:hotelId??undefined}} className="stay-text-button">{recordedBalance>0?'Collect payment':'View bill'} <ArrowRight size={15}/></Link>)}
      </div>
      {linkedRoomCount>1&&combined?<><div className="stay-facts-item"><small>Total bill</small><strong>{billMoney(combined.netRecordedChargesMinor)}</strong></div><div className="stay-facts-item"><small>Payments recorded</small><strong>{billMoney(combined.recordedPaymentsMinor)}</strong></div><div className="stay-facts-item"><small>Balance due</small><strong>{billMoney(combined.balanceAfterRecordedPaymentsMinor)}</strong></div>{payableGroup&&canOperate&&canCollectFinance&&!isFinished&&<button type="button" className="btn-inline" disabled={busy||groupFinance.isFetching} onClick={onOpenCombinedBill}>Take payment</button>}{combined.pendingReviewPaymentsMinor>0&&<p className="stay-security-note">Existing payments require reconciliation. Do not collect them again.</p>}</>:linkedRoomCount>1?<QueryFeedback loading={groupFinance.isPending} error={groupFinance.error} onRetry={()=>void groupFinance.refetch()}/>:bill?<>{comp&&<><div className="stay-facts-item"><small>Complimentary accommodation (current room)</small><strong>{billMoney(accommodationMinor)}</strong></div><div className="stay-facts-item"><small>Other charges and adjustments</small><strong>{billMoney(otherChargesMinor+adjustmentMinor)}</strong></div>{record.paymentPlan&&record.paymentPlan.securityMinor>0&&<div className="stay-facts-item"><small>Planned refundable security deposit (not proof of receipt)</small><strong>{billMoney(record.paymentPlan.securityMinor)}</strong></div>}<div className="stay-facts-item"><small>Verified funds received</small><strong>{billMoney(bill.verifiedPaymentsMinor)}</strong></div><div className="stay-facts-item"><small>Verified funds applied to charges</small><strong>{billMoney(bill.verifiedAllocatedMinor)}</strong></div><div className="stay-facts-item"><small>Verified funds awaiting disposition</small><strong>{billMoney(bill.unallocatedVerifiedDepositsMinor)}</strong></div>{compFinancialBlock?<p role="status" className="stay-blocked-hint">{compFinancialBlock}</p>:<p className="stay-security-note">No additional payment is required for this reviewed room account. All linked rooms are checked by the server before departure.</p>}</>}<div className="stay-facts-item"><small>Total bill</small><strong>{billMoney(bill.netRecordedChargesMinor)}</strong></div>
       <div className="stay-facts-item"><small>Payments recorded</small><strong>{billMoney(recordedPayments)}</strong></div>
       {pendingRecordedMinor>0&&<div className="stay-facts-item"><small>Awaiting confirmation (do not collect again)</small><strong>{billMoney(pendingRecordedMinor)}</strong></div>}
       {bill.verifiedRefundsMinor>0&&<div className="stay-facts-item"><small>Refunds</small><strong>{billMoney(bill.verifiedRefundsMinor)}</strong></div>}
       <div className="stay-facts-item"><small>{recordedBalance<0?'Credit':'Balance'}</small><strong>{billMoney(Math.abs(recordedBalance))}</strong></div>
       {financialBlock&&recordedBalance<=0&&<p className="stay-security-note">Do not collect the recorded payment again.</p>}
       {bill.payments.some(p=>p.status==='pending_review'||p.status==='rejected'||p.verificationStatus==='rejected')&&<p className="stay-security-note">An existing payment needs reconciliation in Billing. Do not collect it again.</p>}
       {earlyDepartureWindow&&financialBlock&&<p className="stay-blocked-hint" role="status">{financialBlock}</p>}
       {checkoutStatement.isFetching&&<small role="status">Refreshing bill…</small>}
      </>:<p role="status">{!canReadFinance?'Billing is checked at checkout.':checkoutStatement.isFetching?'Loading bill…':'Bill unavailable. Billing is checked at checkout.'}</p>}
      {canReadFinance&&checkoutStatement.isError&&<button type="button" className="stay-text-button" disabled={checkoutStatement.isFetching||busy} onClick={()=>void checkoutStatement.refetch()}><RefreshCw size={14}/> Retry</button>}
     </section>
  );
}
