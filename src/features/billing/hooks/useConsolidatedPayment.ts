import { billingAccess } from '../billingAccess';
import {cashierShiftsEnabled} from '../../../lib/cashierFeature';
import {useRef,useState} from 'react';
import {refreshPaymentQueries} from '../refreshPaymentQueries';
import {useHotelAuth} from '../../../components/AuthProvider';
import {useQueryClient} from '@tanstack/react-query';
import {parseBillingAmount} from '../../../api/billing';
import {currentCollectionShift,previewPayment,recordCollection} from '../../../api/consolidatedPayment';
import type {CollectionInput,PaymentPreview} from '../../../api/consolidatedPayment';

export type ConsolidatedPaymentOptions = {hotelId:string;bookingId:string;currency:string;outstanding:number;onRecorded:()=>void;onBusy:(busy:boolean)=>void};

export function useConsolidatedPayment({hotelId,bookingId,currency,outstanding,onRecorded,onBusy}: ConsolidatedPaymentOptions) {
 const client=useQueryClient();
 const {user}=useHotelAuth();
 const allowed=billingAccess(user?.hotels.find(h=>h.id===hotelId)).collect;
 const [amount,setAmount]=useState((outstanding/100).toFixed(2));
 const [method,setMethod]=useState<'cash'|'bank_transfer'>('cash');
 const [reference,setReference]=useState('');
 const [preview,setPreview]=useState<PaymentPreview|null>(null);
 const [attempt,setAttempt]=useState<CollectionInput|null>(null);
 const [busy,setBusy]=useState(false);
 const busyRef=useRef(false);
 const [error,setError]=useState('');
 const [done,setDone]=useState<string|null>(null);
 const minor=parseBillingAmount(amount);
 const lock=(value:boolean)=>{busyRef.current=value;setBusy(value);onBusy(value);};
 async function review(){
  if(!allowed||!minor||minor>outstanding||busyRef.current||attempt)return;
  lock(true);setError('');setPreview(null);
  try{setPreview(await previewPayment(hotelId,bookingId,minor,currency));}
  catch(e){setError(e instanceof Error?e.message:'Unable to preview payment.');}
  finally{lock(false);}
 }
 async function submit(){
  if(!allowed||busyRef.current||!preview?.data.canCollect||!preview.data.previewFingerprint||!preview.meta.collectionEnabled||done)return;
  lock(true);setError('');
  try{
   let input=attempt;
   if(!input){
    const shift=method==='cash'&&cashierShiftsEnabled?await currentCollectionShift(hotelId):null;
    if(method==='cash'&&!shift&&!preview.meta.shiftlessCashEnabled)throw new Error('Open your cashier shift before collecting cash.');
    if(shift&&shift.currency!==currency)throw new Error('Cashier shift currency differs from this bill.');
    input={requestKey:crypto.randomUUID(),method,reference:reference.trim()||'CASH-'+crypto.randomUUID(),amountMinor:preview.data.amountMinor,currency,previewFingerprint:preview.data.previewFingerprint,...(shift?{shiftId:Number(shift.id)}:{})};
    if(method==='bank_transfer'&&reference.trim().length<3)throw new Error('Enter the actual bank transfer reference.');
    setAttempt(input);
   }
   const result=await recordCollection(hotelId,bookingId,input,preview);
   setDone(result.reference);
   await refreshPaymentQueries(client,hotelId);
   onRecorded();
  }catch(e){setError(e instanceof Error?e.message:'Payment response unavailable.');}
  finally{lock(false);}
 }

 return {allowed,amount,setAmount,method,setMethod,reference,setReference,preview,setPreview,attempt,busy,error,done,minor,review,submit};
}
