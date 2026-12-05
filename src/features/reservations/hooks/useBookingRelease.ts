import { useEffect, useRef, useState } from 'react';
import type { FormEvent, RefObject } from 'react';
import { z } from 'zod';
import { requestJson } from '../../../api/http';
import { hotelPath, readSession } from '../../../api/session';
import type { LiveRecord } from '../../../api/liveReservations';

type Options = {
  hotelId: string | null;
  record: LiveRecord;
  canCancel: boolean;
  canMarkNoShow: boolean;
  inFlight: RefObject<boolean>;
  setBusy: (busy: boolean) => void;
  setSuccess: (message: string) => void;
  onCancelled: () => void;
  refresh: (hotel: string) => Promise<void>;
};

// Both release actions share the page's existing write lock and refresh contract.
export function useBookingRelease({hotelId, record, canCancel, canMarkNoShow, inFlight, setBusy, setSuccess, onCancelled, refresh}: Options) {
  const cancellationDialog = useRef<HTMLDialogElement>(null);
  const noShowDialog = useRef<HTMLDialogElement>(null);
  const [cancelError, setCancelError] = useState('');
  const [cancelSaved, setCancelSaved] = useState(false);
  const [noShowError, setNoShowError] = useState('');

  useEffect(() => {
    cancellationDialog.current?.close();
    noShowDialog.current?.close();
    setCancelSaved(false);
    setCancelError('');
    setNoShowError('');
  }, [hotelId, record.id]);

 async function cancelBooking(event:FormEvent){
  event.preventDefault();
  if(!hotelId||!canCancel||record.lifecycleState!=='confirmed'||cancelSaved||inFlight.current||readSession().hotelId!==hotelId)return;
  inFlight.current=true;setBusy(true);setCancelError('');
  try{
   const result=z.object({data:z.object({id:z.string(),status:z.literal('cancelled')})}).parse(await requestJson<unknown>(hotelPath('/bookings/'+record.id+'/cancel-direct'),{method:'POST'}));
   if(readSession().hotelId!==hotelId)return;
   if(result.data.id!==record.id)throw new Error('Unexpected cancellation response. Refresh the booking before retrying.');
   setCancelSaved(true);
   cancellationDialog.current?.close();
   await refresh(hotelId);
   onCancelled();
  }catch(cause){
   setCancelError(cause instanceof Error?cause.message:'Unable to cancel. Try again.');
   if(readSession().hotelId===hotelId)void refresh(hotelId).catch(()=>{});
  }finally{inFlight.current=false;setBusy(false);}
 }
 async function markNoShow(event:FormEvent){
  event.preventDefault();
  if(!hotelId||!canMarkNoShow||inFlight.current||readSession().hotelId!==hotelId)return;
  inFlight.current=true;setBusy(true);setNoShowError('');
  try{
   const result=await requestJson<{data:{status:string;financialReviewRequired?:boolean}}>(hotelPath('/bookings/'+record.id+'/no-show'),{method:'POST'});
   if(readSession().hotelId!==hotelId)return;
   noShowDialog.current?.close();setSuccess(result.data.financialReviewRequired?'Guest marked as no-show. Review charges and deposits in Billing.':'Guest marked as no-show.');void refresh(hotelId).catch(()=>{});
  }catch(cause){setNoShowError(cause instanceof Error?cause.message:'Could not mark this booking as no-show.');}
  finally{inFlight.current=false;setBusy(false);}
 }

  function openCancellation() {
    setCancelError('');
    cancellationDialog.current?.showModal();
  }

  function openNoShow() {
    setNoShowError('');
    noShowDialog.current?.showModal();
  }

  return { cancellationDialog, noShowDialog, cancelError, cancelSaved, noShowError, cancelBooking, markNoShow, openCancellation, openNoShow };
}
