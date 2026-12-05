import { cashierShiftsEnabled } from '../../../lib/cashierFeature';
import { AlertTriangle, ArrowRight, Banknote, CheckCircle2, CreditCard, Info, RefreshCw } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { formatBillingMoney } from '../../../api/billing';
import { useGuestPayment } from '../hooks/useGuestPayment';

export function RecordGuestPayment(props: Parameters<typeof useGuestPayment>[0]) {
 const {bookingId,currency,signed,groupId,checkoutContext=false,compact=false,onCancel,onDone}=props;
 const {hotelId,allowed,canOpen,manager,method,setMethod,methodChosen,setMethodChosen,showShiftSetup,setShowShiftSetup,amount,setAmount,tendered,setTendered,trackTender,bankReference,setBankReference,openingFloat,setOpeningFloat,confirmed,setConfirmed,openingConfirmed,setOpeningConfirmed,busy,notice,paymentSaved,duplicateReason,setDuplicateReason,duplicateConfirmed,setDuplicateConfirmed,error,shift,amountMinor,safety,groupSummary,groupTotals,groupDue,potentialDuplicate,activePayments,alreadyRecordedMinor,pendingMinor,tenderedMinor,floatMinor,changeMinor,overDifference,canSubmit,resetAttempt,startShift,submitPayment,frozen}=useGuestPayment(props);
 if(!allowed||signed)return null;
 return <section className={'billing-payment-workflow'+(compact?' compact-guest-payment':'')} aria-label="Record guest payment">
  {!compact&&<div className="billing-payment-heading"><div>
   <span className="rr-eyebrow">NEXT STEP</span><h3>Record a guest payment</h3>
   <p>Select how the guest paid. The payment is linked automatically to this booking.</p>
  </div></div>}
  {compact&&!paymentSaved&&<label className="compact-payment-amount">Amount (₱)<input className="wizard-input" inputMode="decimal" disabled={busy||frozen} value={amount} placeholder="0.00" onChange={e=>{setAmount(e.target.value);resetAttempt();}}/></label>}
  {(!compact||!paymentSaved)&&<><div className="billing-payment-methods" role="group" aria-label="Payment method">
   <button type="button" className={methodChosen&&method==='cash'?'active':''} aria-pressed={methodChosen&&method==='cash'}
    disabled={busy||frozen} onClick={()=>{setMethod('cash');setMethodChosen(true);resetAttempt();}}><Banknote size={18}/> Cash</button>
   <button type="button" className={methodChosen&&method==='bank'?'active':''} aria-pressed={methodChosen&&method==='bank'}
    disabled={busy||frozen||(cashierShiftsEnabled&&!manager)} onClick={()=>{setMethod('bank');setMethodChosen(true);resetAttempt();}}>
    <CreditCard size={18}/> Bank transfer {cashierShiftsEnabled&&!manager?'· manager only':''}</button>
  </div>
  {cashierShiftsEnabled&&methodChosen&&method==='cash'&&<div className="billing-shift-status">
   {shift.isPending?<p>Checking your cash drawer…</p>:
    shift.isError?<div role="alert"><AlertTriangle size={17}/>
     <span>Unable to check your cashier shift. Cash collection is disabled until it loads.</span>
     <button type="button" className="btn-inline" onClick={()=>void shift.refetch()}><RefreshCw size={15}/> Retry</button></div>:
    shift.data?(compact?null:<p className="billing-active-shift"><CheckCircle2 size={17}/>
     Your cash drawer is open · Shift #{shift.data.id}. This receipt will be recorded under your account.</p>):
    <div className="billing-open-shift">
     {!canOpen?<p>You do not have permission to open a cashier shift.</p>:compact&&!showShiftSetup?<><p>Start your cash session before accepting cash.</p><button type="button" className="btn-inline" disabled={busy||frozen} onClick={()=>setShowShiftSetup(true)}>Start cash session <ArrowRight size={14}/></button></>:<>
     <div><strong>Open your cash drawer first</strong>
      <p>Cash payments must be recorded in your own shift. Count the money already in your drawer before opening it.</p></div>
     <label>Opening cash in drawer (₱)
      <input className="wizard-input" inputMode="decimal" value={openingFloat} disabled={busy||frozen}
       onChange={e=>{setOpeningFloat(e.target.value);setOpeningConfirmed(false);}}/>
     </label>
     <label className="billing-payment-ack"><input type="checkbox" checked={openingConfirmed}
      disabled={busy||frozen} onChange={e=>setOpeningConfirmed(e.target.checked)}/>
      I counted the opening cash in my drawer.</label>
     <button type="button" className="btn-primary" onClick={()=>void startShift()}
      disabled={busy||floatMinor===null||!openingConfirmed}>{busy?'Opening…':'Open my cash drawer'}</button>
     <Link to="/cashier-shifts" search={{booking:bookingId,hotel:hotelId??undefined,action:checkoutContext?'checkout':undefined}}>
      View cashier shifts <ArrowRight size={14}/></Link>
     </>}
    </div>}
  </div>}
  {cashierShiftsEnabled&&methodChosen&&method==='cash'&&shift.data&&!shift.data.cashTenderTrackingSupported&&
   <p role="alert" className="billing-payment-caution"><AlertTriangle size={16}/>
    Cash payment entry is paused while the hotel backend deploys tender-and-change tracking.
    Refresh after the backend migration has completed; do not submit the receipt again until it confirms support.
   </p>}
  {methodChosen&&(method!=='cash'||!cashierShiftsEnabled||!!shift.data)&&<div className="billing-payment-fields">
   {method==='bank'&&<label>Bank transfer reference
    <input className="wizard-input" disabled={busy||frozen} value={bankReference}
     placeholder="Reference shown on the transfer evidence" maxLength={120}
     onChange={e=>{setBankReference(e.target.value);resetAttempt();}}/>
   </label>}
   {groupId?<section className="billing-payment-existing" aria-label="Combined booking balance">
    <div className="billing-payment-existing-heading"><strong>Combined booking balance</strong><button type="button" className="btn-inline" disabled={groupSummary.isFetching} onClick={()=>void groupSummary.refetch()}>Refresh</button></div>
    {groupTotals?<><p>Recorded payments: {formatBillingMoney(groupTotals.recordedPaymentsMinor,currency)}</p><p>Remaining balance: <strong>{formatBillingMoney(groupDue,currency)}</strong></p>{groupTotals.pendingReviewPaymentsMinor>0&&<p role="alert">Existing payments need reconciliation. Do not collect them again.</p>}</>:<p>{groupSummary.isError?'Unable to load combined bill. Retry before collecting.':'Loading combined bill…'}</p>}
    <small>Payment is automatically distributed across outstanding room folios.</small>
   </section>:<section className={'billing-payment-existing'+(compact&&safety.isSuccess&&activePayments.length===0?' compact-empty-payments':'')} aria-label="Existing guest payments">
    <div className="billing-payment-existing-heading"><strong>Before collecting another payment</strong>
     <button type="button" className="btn-inline" disabled={safety.isFetching}
      onClick={()=>void safety.refetch()}><RefreshCw size={14}/> Refresh payments</button></div>
    {safety.isPending&&<p>Checking existing payment records…</p>}
    {safety.isError&&<p role="alert">Could not verify existing records. Payment entry is paused until this check succeeds.</p>}
    {safety.isSuccess&&<>
     <div className="billing-payment-existing-totals">
      <span>Already recorded (not necessarily verified): <strong>{formatBillingMoney(alreadyRecordedMinor,currency)}</strong></span>
      <span>Awaiting review: <strong>{formatBillingMoney(pendingMinor,currency)}</strong></span>
     </div>
     {activePayments.length>0&&<details>
      <summary>Review {activePayments.length} existing payment record{activePayments.length===1?'':'s'}</summary>
      <div className="billing-payment-existing-list">
       {activePayments.slice(0,15).map(p=><div key={p.id}>
        <strong>{p.reference} · {formatBillingMoney(p.amountMinor,currency)}</strong>
        <small>{p.method==='cash'?'Cash':'Bank transfer'} · {p.status==='pending_review'?'Awaiting review':'Staff-confirmed'}
         {' · '}Recorded by {p.recordedByName??'Employee name unavailable'}</small>
        {p.duplicateExceptionReason&&<small>
         Separately authorized by {p.duplicateApprovedByName??'An administrator'}:
         {' '}{p.duplicateExceptionReason}
        </small>}
       </div>)}
      </div>
     </details>}
     {safety.data.hasMore&&<p>There are older records not shown here. Review the full folio history before recording another payment.</p>}
    </>}
   </section>}
   {!compact&&<label>Payment amount (₱)
    <input className="wizard-input" inputMode="decimal" disabled={busy||frozen} value={amount}
     placeholder="0.00" onChange={e=>{setAmount(e.target.value);resetAttempt();}}/>
   </label>}
   {method==='cash'&&trackTender&&<label>Cash handed to you (₱)
    <input className="wizard-input" inputMode="decimal" disabled={busy||frozen} value={tendered}
     placeholder="0.00" onChange={e=>{setTendered(e.target.value);resetAttempt();}}/>
   </label>}
   {method==='cash'&&trackTender&&<div className="billing-change-summary" role="status">
    <span>Change to return to the guest</span>
    <strong>{changeMinor===null?'—':formatBillingMoney(changeMinor,currency)}</strong>
    {changeMinor!==null&&amountMinor!==null&&tenderedMinor!==null&&
     <small>Cash handed over: {formatBillingMoney(tenderedMinor,currency)}.
      Net cash added to drawer: {formatBillingMoney(amountMinor,currency)}.
      The change is not hotel revenue.</small>}
    {amountMinor!==null&&tenderedMinor!==null&&tenderedMinor<amountMinor&&
     <small>Cash received must be at least the payment amount.</small>}
   </div>}
   {overDifference&&<p className="billing-payment-caution"><AlertTriangle size={16}/>
    This payment exceeds the current recorded difference. Check the guest's bill and any deposits before proceeding.</p>}
   {potentialDuplicate&&<section className="billing-payment-duplicate" role="alert">
    <div><AlertTriangle size={19}/><strong>Possible duplicate payment — recording is blocked</strong></div>
    <p>The same payment method and amount were recorded within the last 24 hours on this guest folio.
     Review the existing record and confirm whether the guest actually paid again.</p>
    {manager?<div className="billing-payment-duplicate-override">
     <label>Why is this a separate payment?
      <textarea className="wizard-input" rows={2} maxLength={500} disabled={busy||frozen}
       placeholder="Describe the additional cash received or separate bank transfer."
       value={duplicateReason} onChange={e=>{setDuplicateReason(e.target.value);setDuplicateConfirmed(false);}}/>
     </label>
     <label className="billing-payment-ack">
      <input type="checkbox" checked={duplicateConfirmed} disabled={busy||frozen||duplicateReason.trim().length<12}
       onChange={e=>setDuplicateConfirmed(e.target.checked)}/>
      I independently checked that the guest made another distinct payment and authorize an audited exception.
     </label>
    </div>:<p>An authorized manager must review an additional payment. Do not collect the same money twice.</p>}
   </section>}
   <label className="billing-payment-ack"><input type="checkbox" checked={confirmed}
    disabled={busy||frozen} onChange={e=>setConfirmed(e.target.checked)}/>
    {method==='cash'&&!trackTender?'I confirm that I received the entered payment amount in cash.':<>I checked the guest and payment amount and {method==='cash'?'received the cash':'confirmed the funds reached the hotel account'}.</>}
   </label>
   {!compact&&<button type="button" className="btn-primary" disabled={!canSubmit} onClick={()=>void submitPayment()}>
    {busy?'Recording…':frozen?'Retry same payment':method==='cash'?'Record cash payment':'Record bank transfer'} <ArrowRight size={16}/>
   </button>}
   {(!compact||method==='bank'||trackTender)&&<p className="billing-payment-explanation"><Info size={15}/>
    {method==='cash'
     ?(cashierShiftsEnabled?'Your receipt saves the cash given, change returned and net collected amount. The guest payment is recorded immediately; cash counting and independent drawer reconciliation happen separately at shift close.':'The received payment is recorded against the guest bill under your staff account.')
     :'Recording a transfer reference does not confirm that the money reached the hotel’s bank account.'}</p>}
  </div>}
  {compact&&<div className="compact-payment-actions"><button type="button" className="btn-inline" disabled={busy} onClick={onCancel}>Cancel</button><button type="button" className="btn-primary" disabled={!canSubmit} onClick={()=>void submitPayment()}>{busy?'Recording…':frozen?'Retry same payment':'Take payment'}</button></div>}
  </>}
  {notice&&<div className="billing-payment-complete" role="status">
   <p className="billing-payment-success"><CheckCircle2 size={17}/>{notice}</p>
   {paymentSaved&&onDone&&<button type="button" className="btn-primary" onClick={onDone}>
    {compact?'Done':'Continue to guest bill'} <ArrowRight size={15}/></button>}
  </div>}
  {frozen&&<p role="status">A payment result is unconfirmed. Retry the same receipt without collecting again.</p>}
  {error&&<p role="alert" className="billing-payment-error"><AlertTriangle size={17}/>{error}</p>}
 </section>;
}
