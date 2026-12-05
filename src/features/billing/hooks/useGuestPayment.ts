import { billingAccess } from '../billingAccess';
import { refreshPaymentQueries } from '../refreshPaymentQueries';
import {cashierShiftsEnabled} from '../../../lib/cashierFeature';
import {previewPayment,recordCollection} from '../../../api/consolidatedPayment';
import type {PaymentPreview,CollectionInput} from '../../../api/consolidatedPayment';
import {useEffect,useRef,useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {useHotelAuth} from '../../../components/AuthProvider';
import {useCurrentCashierShift,openCashierShift,receiveCash} from '../../../api/cashierShifts';
import {parseBillingAmount,calculateCashChange,formatBillingMoney,recordBankEvidence,usePaymentSafety} from '../../../api/billing';
import {readSession} from '../../../api/session';
import {recordGroupPayment,useGroupFinancialSummary} from '../../../api/groupFinance';

type Method='cash'|'bank';
const makeReference=()=> 'CASH-'+crypto.randomUUID().replaceAll('-','').slice(0,18).toUpperCase();

/** Collect net cash or bank payments using the consolidated endpoint in shift-free mode. Retain legacy drawer and authorized duplicate paths. */
export function useGuestPayment({bookingId,currency,signed,recordedDifferenceMinor,checkoutContext=false,onCashSaved,initialAmountMinor,compact=false,onBusyChange,onRecorded,groupId}:{
 bookingId:string;currency:string;signed:boolean;recordedDifferenceMinor:number;groupId?:string;
 onDone?:()=>void;
 checkoutContext?:boolean;onCashSaved?:()=>void;initialAmountMinor?:number;compact?:boolean;onBusyChange?:(busy:boolean)=>void;onCancel?:()=>void;onRecorded?:()=>void;
}){
 const {hotelId,user}=useHotelAuth();
 const role=user?.hotels.find(h=>h.id===hotelId)?.role;
 const permissions=user?.hotels.find(h=>h.id===hotelId)?.permissions;
 const allowed=billingAccess(user?.hotels.find(h=>h.id===hotelId)).collect;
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
 const busyRef=useRef(false);
 const [frozen,setFrozen]=useState(false);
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
 const canSubmit=frozen?!busy&&!!hotelId&&!!allowed&&!signed:methodChosen&&!!hotelId&&!!allowed&&!signed&&!busy&&amountMinor!==null&&confirmed
  &&(groupId?groupReady&&amountMinor<=groupDue:safety.isSuccess&&(!potentialDuplicate||allowSecond))&&(
  method==='cash'?(!cashierShiftsEnabled|| (shift.isSuccess&&!shift.isFetching&&!!shift.data&&shift.data.status==='open'
   &&shift.data.cashTenderTrackingSupported&&changeMinor!==null)):
  (!cashierShiftsEnabled&&!potentialDuplicate||manager)&&bankReference.trim().length>=3
 );
 const resetAttempt=()=>{
  if(shiftlessAttempt.current)return;
  idempotencyKey.current=crypto.randomUUID();
  receiptReference.current=makeReference();
  setConfirmed(false);setNotice('');setPaymentSaved(false);setError('');
  setDuplicateConfirmed(false);setDuplicateReason('');
 };
 const refresh=()=>{void refreshPaymentQueries(client,hotelId).catch(()=>{});};
 async function startShift(){
  if(!hotelId||!allowed||!canOpen||signed||busyRef.current||!openingConfirmed||floatMinor===null)return;
  busyRef.current=true;setBusy(true);setError('');setNotice('');setPaymentSaved(false);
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
  }finally{busyRef.current=false;setBusy(false);}
 }
 async function submitPayment(){
  if(!canSubmit||busyRef.current||amountMinor===null||!hotelId||readSession().hotelId!==hotelId)return;
  const requestKey=idempotencyKey.current;
  let cashConfirmed=false;
  busyRef.current=true;setBusy(true);setError('');setNotice('');
  try{
   if(shiftlessAttempt.current||!cashierShiftsEnabled&&(method==='cash'||!potentialDuplicate)){
    if(!shiftlessAttempt.current&&potentialDuplicate)throw new Error('Review the existing matching payment before using consolidated collection.');
    let attempt=shiftlessAttempt.current;
    if(!attempt){
     const preview=await previewPayment(hotelId,bookingId,amountMinor,currency);
     if(!preview.meta.collectionEnabled||(method==='cash'&&!preview.meta.shiftlessCashEnabled)||!preview.data.canCollect||!preview.data.previewFingerprint)throw new Error(preview.data.blockers.join(' ')||'Shift-free cash collection is unavailable.');
     if(!groupId&&preview.data.rooms.length!==1)throw new Error('Use Take payment on the combined booking bill to collect for multiple rooms.');
     attempt={preview,input:{requestKey,reference:method==='cash'?receiptReference.current:bankReference.trim(),method:method==='cash'?'cash':'bank_transfer',amountMinor,currency,previewFingerprint:preview.data.previewFingerprint}};
     shiftlessAttempt.current=attempt;
     setFrozen(true);
    }
    const result=await recordCollection(hotelId,bookingId,attempt.input,attempt.preview);
    if(readSession().hotelId!==hotelId)return;
    const accepted=result.roomPayments.every(row=>row.status==='staff_confirmed');
    cashConfirmed=accepted;
    setNotice((method==='cash'?'Cash receipt ':'Bank transfer ')+result.reference+' recorded: '+formatBillingMoney(result.amountMinor,currency)+(accepted?'. Payment accepted.':'. Review the recorded payment before collecting again.'));
    shiftlessAttempt.current=null;
    setFrozen(false);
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
    setNotice('Bank transfer recorded. Check the refreshed bill for any remaining financial obligations.');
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
  }finally{busyRef.current=false;setBusy(false);}
  if(cashConfirmed&&checkoutContext&&readSession().hotelId===hotelId)onCashSaved?.();
 }
 return {hotelId,allowed,canOpen,manager,method,setMethod,methodChosen,setMethodChosen,showShiftSetup,setShowShiftSetup,amount,setAmount,tendered,setTendered,trackTender,bankReference,setBankReference,openingFloat,setOpeningFloat,confirmed,setConfirmed,openingConfirmed,setOpeningConfirmed,busy,notice,paymentSaved,duplicateReason,setDuplicateReason,duplicateConfirmed,setDuplicateConfirmed,error,shift,amountMinor,safety,groupSummary,groupTotals,groupDue,potentialDuplicate,activePayments,alreadyRecordedMinor,pendingMinor,tenderedMinor,floatMinor,changeMinor,overDifference,canSubmit,resetAttempt,startShift,submitPayment,frozen};
}
