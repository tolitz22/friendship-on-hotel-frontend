import {cashierShiftsEnabled} from '../../../lib/cashierFeature';
import {previewPayment,recordCollection} from '../../../api/consolidatedPayment';
import type {PaymentPreview,CollectionInput} from '../../../api/consolidatedPayment';
import {useEffect,useRef,useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {AlertTriangle,ArrowRight,Banknote,CheckCircle2,CreditCard,Info,RefreshCw} from 'lucide-react';
import {Link} from '@tanstack/react-router';
import {useHotelAuth} from '../../../components/AuthProvider';
import {useCurrentCashierShift,openCashierShift,receiveCash} from '../../../api/cashierShifts';
import {parseBillingAmount,calculateCashChange,formatBillingMoney,recordBankEvidence,usePaymentSafety} from '../../../api/billing';
import {readSession} from '../../../api/session';
import {recordGroupPayment,useGroupFinancialSummary} from '../../../api/groupFinance';

type Method='cash'|'bank';
const makeReference=()=> 'CASH-'+crypto.randomUUID().replaceAll('-','').slice(0,18).toUpperCase();

/** One guest payment form: cash is always linked to THIS cashier's shift.
 * In simplified cashier mode, routine cash is staff-confirmed immediately.
 * Independent CASH SHIFT reconciliation is still required. */
export function RecordGuestPayment({bookingId,currency,signed,recordedDifferenceMinor,onDone,checkoutContext=false,onCashSaved,initialAmountMinor,compact=false,onBusyChange,onCancel,onRecorded,groupId}:{
 bookingId:string;currency:string;signed:boolean;recordedDifferenceMinor:number;groupId?:string;
 onDone?:()=>void;
 checkoutContext?:boolean;onCashSaved?:()=>void;initialAmountMinor?:number;compact?:boolean;onBusyChange?:(busy:boolean)=>void;onCancel?:()=>void;onRecorded?:()=>void;
}){
 const {hotelId,user}=useHotelAuth();
 const role=user?.hotels.find(h=>h.id===hotelId)?.role;
 const permissions=user?.hotels.find(h=>h.id===hotelId)?.permissions;
 const allowed=role==='admin'||role==='front_desk'&&permissions?.includes('finance.collect')===true;
 const canOpen=role==='admin'||permissions?.includes('cashier.open')===true;
 const manager=role==='admin';
 const client=useQueryClient();
 const [method,setMethod]=useState<Method>('cash');
 const [methodChosen,setMethodChosen]=useState(!compact);
 const [showShiftSetup,setShowShiftSetup]=useState(!compact);
 const [amount,setAmount]=useState(()=>currency==='PHP'&&(initialAmountMinor??(checkoutContext?recordedDifferenceMinor:0))>0?((initialAmountMinor??recordedDifferenceMinor)/100).toFixed(2):'');
 const [tendered,setTendered]=useState('');
 const trackTender=cashierShiftsEnabled&&!compact;
 const [bankReference,setBankReference]=useState('');
 const [openingFloat,setOpeningFloat]=useState('0.00');
 const [confirmed,setConfirmed]=useState(false);
 const [openingConfirmed,setOpeningConfirmed]=useState(false);
 const [busy,setBusy]=useState(false);
 useEffect(()=>{onBusyChange?.(busy);},[busy,onBusyChange]);
 const [notice,setNotice]=useState('');
 const [paymentSaved,setPaymentSaved]=useState(false);
 const [duplicateReason,setDuplicateReason]=useState('');
 const [duplicateConfirmed,setDuplicateConfirmed]=useState(false);
 const [error,setError]=useState('');
 const idempotencyKey=useRef(crypto.randomUUID());
 const receiptReference=useRef(makeReference());
 const shift=useCurrentCashierShift(cashierShiftsEnabled&&!!allowed&&!signed);
 const shiftlessAttempt=useRef<{preview:PaymentPreview;input:CollectionInput}|null>(null);
 const amountMinor=currency==='PHP'?parseBillingAmount(amount):null;
 const safety=usePaymentSafety(bookingId,method==='cash'?'cash':'bank_transfer',amountMinor);
 const groupSummary=useGroupFinancialSummary(groupId??'');
 const groupTotals=groupSummary.data?.currencies.length===1?groupSummary.data.currencies[0]:undefined;
 const groupDue=groupTotals?.balanceAfterRecordedPaymentsMinor??0;
 const groupReady=!!groupId&&groupSummary.isSuccess&&!groupSummary.isFetching&&!!groupTotals&&groupTotals.currency===currency&&groupSummary.data?.rooms.every(r=>r.priced)&&groupTotals.pendingReviewPaymentsMinor===0;
 const matches=groupId?[]:safety.data?.recentMatchingPaymentIds??[];
 const potentialDuplicate=amountMinor!==null&&matches.length>0;
 const allowSecond=manager&&duplicateConfirmed&&duplicateReason.trim().length>=12;
 const activePayments=safety.data?.payments.filter(p=>
  p.status==='pending_review'||p.status==='staff_confirmed')??[];
 const alreadyRecordedMinor=activePayments.reduce((sum,p)=>sum+p.amountMinor,0);
 const pendingMinor=activePayments.filter(p=>p.status==='pending_review')
  .reduce((sum,p)=>sum+p.amountMinor,0);
 // Compact entry records the net cash received. The existing shift receipt API
 // represents this as the payment amount with zero change; physical tender entry
 // remains available in the dedicated, noncompact cashier workflow.
 const tenderedMinor=trackTender?(currency==='PHP'?parseBillingAmount(tendered):null):amountMinor;
 const floatMinor=openingFloat==='0'||openingFloat==='0.00'?0:parseBillingAmount(openingFloat);
 const changeMinor=calculateCashChange(amountMinor,tenderedMinor);
 const overDifference=amountMinor!==null&&recordedDifferenceMinor>0&&amountMinor>recordedDifferenceMinor;
 const canSubmit=methodChosen&&!!hotelId&&!!allowed&&!signed&&!busy&&amountMinor!==null&&confirmed
  &&(groupId?groupReady&&amountMinor<=groupDue:safety.isSuccess&&(!potentialDuplicate||allowSecond))&&(
  method==='cash'?(!cashierShiftsEnabled|| (shift.isSuccess&&!shift.isFetching&&!!shift.data&&shift.data.status==='open'
   &&shift.data.cashTenderTrackingSupported&&changeMinor!==null)):
  manager&&bankReference.trim().length>=3
 );
 const resetAttempt=()=>{
  shiftlessAttempt.current=null;
  idempotencyKey.current=crypto.randomUUID();
  receiptReference.current=makeReference();
  setConfirmed(false);setNotice('');setPaymentSaved(false);setError('');
  setDuplicateConfirmed(false);setDuplicateReason('');
 };
 const refresh=()=>{
  void Promise.all([
   client.invalidateQueries({queryKey:['live','current-cashier-shift',hotelId]}),
   client.invalidateQueries({queryKey:['live','cashier-shifts',hotelId]}),
   client.invalidateQueries({queryKey:['live','settlement-statement',hotelId]}),
   client.invalidateQueries({queryKey:['live','group-finance',hotelId]}),
   client.invalidateQueries({queryKey:['live','payment-safety',hotelId,bookingId]}),
   client.invalidateQueries({queryKey:['live','folio-ledger',hotelId]}),
   client.invalidateQueries({queryKey:['live','billing-folios',hotelId]}),
   client.invalidateQueries({queryKey:['live','transactions',hotelId]}),
  ]).catch(()=>{});
 };
 async function startShift(){
  if(!hotelId||!allowed||!canOpen||signed||busy||!openingConfirmed||floatMinor===null)return;
  setBusy(true);setError('');setNotice('');setPaymentSaved(false);
  try{
   await openCashierShift(hotelId,floatMinor);
   if(readSession().hotelId!==hotelId)return;
   setOpeningConfirmed(false);
   setNotice('Your cash drawer is open. You can now record this guest’s cash payment.');
   void client.invalidateQueries({queryKey:['live','current-cashier-shift',hotelId]});
   void client.invalidateQueries({queryKey:['live','cashier-shifts',hotelId]});
  }catch(e){
   if(readSession().hotelId===hotelId)setError(
    (e instanceof Error?e.message:'Unable to open your cash drawer.')+
    ' Check your cashier shift before trying again.');
  }finally{setBusy(false);}
 }
 async function submitPayment(){
  if(!canSubmit||amountMinor===null||!hotelId)return;
  const requestKey=idempotencyKey.current;
  let cashConfirmed=false;
  setBusy(true);setError('');setNotice('');
  try{
   if(method==='cash'&&!cashierShiftsEnabled){
    if(potentialDuplicate)throw new Error('Review the existing matching payment before using consolidated cash collection.');
    let attempt=shiftlessAttempt.current;
    if(!attempt){
     const preview=await previewPayment(hotelId,bookingId,amountMinor,currency);
     if(!preview.meta.collectionEnabled||!preview.meta.shiftlessCashEnabled||!preview.data.canCollect||!preview.data.previewFingerprint)throw new Error(preview.data.blockers.join(' ')||'Shift-free cash collection is unavailable.');
     if(!groupId&&preview.data.rooms.length!==1)throw new Error('Use Take payment on the combined booking bill to collect cash for multiple rooms.');
     attempt={preview,input:{requestKey,reference:receiptReference.current,method:'cash',amountMinor,currency,previewFingerprint:preview.data.previewFingerprint}};
     shiftlessAttempt.current=attempt;
    }
    const result=await recordCollection(hotelId,bookingId,attempt.input,attempt.preview);
    if(readSession().hotelId!==hotelId)return;
    cashConfirmed=result.roomPayments.every(row=>row.status==='staff_confirmed');
    setNotice('Cash receipt '+result.reference+' recorded: '+formatBillingMoney(amountMinor,currency)+(cashConfirmed?'. Payment accepted.':'. Review the recorded payment before collecting again.'));
    shiftlessAttempt.current=null;
   }else if(groupId){
    if(method==='cash'&&(!shift.data||changeMinor===null))return;
    const result=await recordGroupPayment(hotelId,groupId,{requestKey,reference:method==='cash'?receiptReference.current:bankReference.trim(),method:method==='cash'?'cash':'bank_transfer',amountMinor,...(method==='cash'?{shiftId:Number(shift.data!.id),cashTenderedMinor:tenderedMinor!,changeGivenMinor:changeMinor!}:{})});
    if(readSession().hotelId!==hotelId)return;
    const accepted=result.allocations.every(row=>row.status==='staff_confirmed');
    cashConfirmed=method==='cash'&&accepted;
    setNotice('Booking receipt #'+result.id+' recorded: '+formatBillingMoney(amountMinor,currency)+' across '+result.allocations.length+' room(s). '+(accepted?'Payment accepted.':'Existing payment policy requires reconciliation. Do not collect again.'));
   }else if(method==='cash'){
    if(!shift.data||changeMinor===null)return;
    const result=await receiveCash(hotelId,shift.data.id,bookingId,{
     requestKey,reference:receiptReference.current,amountMinor,
     cashTenderedMinor:tenderedMinor!,changeGivenMinor:changeMinor,
     ...(potentialDuplicate&&allowSecond?{duplicateOverrideReason:duplicateReason.trim()}:{}),
    });
    if(readSession().hotelId!==hotelId)return;
    cashConfirmed=result.status==='staff_confirmed';
    setNotice(trackTender?'Cash receipt #'+result.paymentId+' saved. Cash handed over: '+
     formatBillingMoney(result.cashTenderedMinor??tenderedMinor!,currency)+
     '. Change to return: '+formatBillingMoney(result.changeGivenMinor??changeMinor,currency)+
     '. Net cash added to drawer: '+formatBillingMoney(result.netReceiptMinor??amountMinor,currency)+
     (result.status==='staff_confirmed'
      ?'. Cash payment accepted. The drawer still needs an independent shift reconciliation.'
      :'. Payment evidence awaits the required manager review.'):'Cash receipt #'+result.paymentId+' saved: '+formatBillingMoney(result.netReceiptMinor??amountMinor,currency)+(cashConfirmed?'. Payment accepted.':'. Payment awaits the required review.'));
   }else{
    await recordBankEvidence(bookingId,requestKey,bankReference.trim(),amountMinor,
     potentialDuplicate&&allowSecond?duplicateReason.trim():undefined);
    if(readSession().hotelId!==hotelId)return;
    setNotice('Bank-transfer evidence recorded. An authorized manager must check the actual bank credit before settlement.');
   }
   setPaymentSaved(true);
   idempotencyKey.current=crypto.randomUUID();
   receiptReference.current=makeReference();
   setAmount('');setTendered('');setBankReference('');setConfirmed(false);
   refresh();
   onRecorded?.();
  }catch(e){
   if(readSession().hotelId===hotelId)setError(
    (e instanceof Error?e.message:'The payment result could not be confirmed.')+
    ' Check the payment history before retrying. Retrying without changing the details uses the same request reference.');
  }finally{setBusy(false);}
  if(cashConfirmed&&checkoutContext&&readSession().hotelId===hotelId)onCashSaved?.();
 }
 if(!allowed||signed)return null;
 return <section className={'billing-payment-workflow'+(compact?' compact-guest-payment':'')} aria-label="Record guest payment">
  {!compact&&<div className="billing-payment-heading"><div>
   <span className="rr-eyebrow">NEXT STEP</span><h3>Record a guest payment</h3>
   <p>Select how the guest paid. The payment is linked automatically to this booking.</p>
  </div></div>}
  {compact&&!paymentSaved&&<label className="compact-payment-amount">Amount (₱)<input className="wizard-input" inputMode="decimal" disabled={busy} value={amount} placeholder="0.00" onChange={e=>{setAmount(e.target.value);resetAttempt();}}/></label>}
  {(!compact||!paymentSaved)&&<><div className="billing-payment-methods" role="group" aria-label="Payment method">
   <button type="button" className={methodChosen&&method==='cash'?'active':''} aria-pressed={methodChosen&&method==='cash'}
    disabled={busy} onClick={()=>{setMethod('cash');setMethodChosen(true);resetAttempt();}}><Banknote size={18}/> Cash</button>
   <button type="button" className={methodChosen&&method==='bank'?'active':''} aria-pressed={methodChosen&&method==='bank'}
    disabled={busy||!manager} onClick={()=>{setMethod('bank');setMethodChosen(true);resetAttempt();}}>
    <CreditCard size={18}/> Bank transfer {manager?'':'· manager only'}</button>
  </div>
  {cashierShiftsEnabled&&methodChosen&&method==='cash'&&<div className="billing-shift-status">
   {shift.isPending?<p>Checking your cash drawer…</p>:
    shift.isError?<div role="alert"><AlertTriangle size={17}/>
     <span>Unable to check your cashier shift. Cash collection is disabled until it loads.</span>
     <button type="button" className="btn-inline" onClick={()=>void shift.refetch()}><RefreshCw size={15}/> Retry</button></div>:
    shift.data?(compact?null:<p className="billing-active-shift"><CheckCircle2 size={17}/>
     Your cash drawer is open · Shift #{shift.data.id}. This receipt will be recorded under your account.</p>):
    <div className="billing-open-shift">
     {!canOpen?<p>You do not have permission to open a cashier shift.</p>:compact&&!showShiftSetup?<><p>Start your cash session before accepting cash.</p><button type="button" className="btn-inline" disabled={busy} onClick={()=>setShowShiftSetup(true)}>Start cash session <ArrowRight size={14}/></button></>:<>
     <div><strong>Open your cash drawer first</strong>
      <p>Cash payments must be recorded in your own shift. Count the money already in your drawer before opening it.</p></div>
     <label>Opening cash in drawer (₱)
      <input className="wizard-input" inputMode="decimal" value={openingFloat} disabled={busy}
       onChange={e=>{setOpeningFloat(e.target.value);setOpeningConfirmed(false);}}/>
     </label>
     <label className="billing-payment-ack"><input type="checkbox" checked={openingConfirmed}
      disabled={busy} onChange={e=>setOpeningConfirmed(e.target.checked)}/>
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
    <input className="wizard-input" disabled={busy} value={bankReference}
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
    <input className="wizard-input" inputMode="decimal" disabled={busy} value={amount}
     placeholder="0.00" onChange={e=>{setAmount(e.target.value);resetAttempt();}}/>
   </label>}
   {method==='cash'&&trackTender&&<label>Cash handed to you (₱)
    <input className="wizard-input" inputMode="decimal" disabled={busy} value={tendered}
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
      <textarea className="wizard-input" rows={2} maxLength={500} disabled={busy}
       placeholder="Describe the additional cash received or separate bank transfer."
       value={duplicateReason} onChange={e=>{setDuplicateReason(e.target.value);setDuplicateConfirmed(false);}}/>
     </label>
     <label className="billing-payment-ack">
      <input type="checkbox" checked={duplicateConfirmed} disabled={busy||duplicateReason.trim().length<12}
       onChange={e=>setDuplicateConfirmed(e.target.checked)}/>
      I independently checked that the guest made another distinct payment and authorize an audited exception.
     </label>
    </div>:<p>An authorized manager must review an additional payment. Do not collect the same money twice.</p>}
   </section>}
   <label className="billing-payment-ack"><input type="checkbox" checked={confirmed}
    disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/>
    {method==='cash'&&!trackTender?'I confirm that I received the entered payment amount in cash.':<>I checked the guest and payment amount and {method==='cash'?'received the cash':'confirmed the funds reached the hotel account'}.</>}
   </label>
   {!compact&&<button type="button" className="btn-primary" disabled={!canSubmit} onClick={()=>void submitPayment()}>
    {busy?'Recording…':method==='cash'?'Record cash payment':'Record transfer evidence'} <ArrowRight size={16}/>
   </button>}
   {(!compact||method==='bank'||trackTender)&&<p className="billing-payment-explanation"><Info size={15}/>
    {method==='cash'
     ?(cashierShiftsEnabled?'Your receipt saves the cash given, change returned and net collected amount. The guest payment is recorded immediately; cash counting and independent drawer reconciliation happen separately at shift close.':'The received payment is recorded against the guest bill under your staff account.')
     :'Recording a transfer reference does not confirm that the money reached the hotel’s bank account.'}</p>}
  </div>}
  {compact&&<div className="compact-payment-actions"><button type="button" className="btn-inline" disabled={busy} onClick={onCancel}>Cancel</button><button type="button" className="btn-primary" disabled={!canSubmit} onClick={()=>void submitPayment()}>{busy?'Recording…':'Take payment'}</button></div>}
  </>}
  {notice&&<div className="billing-payment-complete" role="status">
   <p className="billing-payment-success"><CheckCircle2 size={17}/>{notice}</p>
   {paymentSaved&&onDone&&<button type="button" className="btn-primary" onClick={onDone}>
    {compact?'Done':'Continue to payment review'} <ArrowRight size={15}/></button>}
  </div>}
  {error&&<p role="alert" className="billing-payment-error"><AlertTriangle size={17}/>{error}</p>}
 </section>;
}
