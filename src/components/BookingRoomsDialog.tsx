import {useEffect,useRef,useState} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Link} from '@tanstack/react-router';
import {Plus,X,Pencil,BedDouble} from 'lucide-react';
import {z} from 'zod';
import {getJson,ApiError} from '../api/http';
import {hotelPath,readSession} from '../api/session';
import {useLiveRoomTypes,useLiveRatePlans,useLiveAvailability,useLiveRoomQuote,validLiveStay} from '../api/liveReservations';
import type {LiveRecord} from '../api/liveReservations';
import {dynamicBookingEnabled,useDynamicBookingQuote} from '../api/dynamicBookingQuote';
import {getBookingRoomChoices} from '../api/liveBooking';
import {addBookingRoom} from '../api/groupReservations';
import type {AdditionalRoomInput,GroupBooking} from '../api/groupReservations';
import {useHotelAuth} from './AuthProvider';
import {QueryFeedback} from './QueryFeedback';
import {hotelToday} from '../features/reservations/calendarDate';
import {readableDate} from '../lib/format';

const money=(n:number,currency:string)=>new Intl.NumberFormat('en-PH',{style:'currency',currency}).format(n/100);
type Props={record:LiveRecord;group:GroupBooking|null|undefined;hotelId:string|null;finance:boolean;canAssign:boolean;canAdd:boolean;onEdit:()=>void};
const financeSchema=z.object({data:z.object({hotelId:z.string(),groupId:z.string(),rooms:z.array(z.object({bookingId:z.string(),priced:z.boolean(),currency:z.string().nullish(),netRecordedChargesMinor:z.number().int().nullish()}))})});
export function BookingRoomList({record,group,hotelId,finance,canAssign,onEdit,edit=false,amount,currency='PHP'}:Props&{edit?:boolean;amount?:number;currency?:string}){
 const summary=useQuery({queryKey:['live','group-room-amounts',hotelId,group?.id],enabled:finance&&!!group&&!!hotelId,retry:false,queryFn:async()=>{
  const result=financeSchema.parse(await getJson<unknown>(hotelPath('/group-reservations/'+group!.id+'/financial-summary'))).data;
  if(result.hotelId!==hotelId||result.groupId!==group?.id||readSession().hotelId!==hotelId)throw new Error('Unexpected group billing.');
  return result.rooms;
 }});
 const rooms=group?.rooms??[{bookingId:record.id,reference:record.reference,guestName:record.guestName??null,roomTypeName:record.roomTypeName??'Booked category',roomNumber:record.assignedRoomNumber??null,roomId:record.assignedRoomId,checkIn:record.checkIn,checkOut:record.checkOut,status:record.lifecycleState}];
 return <div className="bd-room-list">{rooms.map(r=>{
  const financial=summary.data?.find(x=>x.bookingId===r.bookingId);
  const price=group?financial?.netRecordedChargesMinor:amount;
  const code=group?financial?.currency:currency;
  return <div className="bd-room-entry" key={r.bookingId}>
   <BedDouble size={20}/><div className="bd-room-entry-label"><strong>{r.roomNumber??(r.roomId?'Room #'+r.roomId:'Not assigned')}</strong><small>{r.roomTypeName} · {r.guestName??'Guest unavailable'}</small><small>{readableDate(r.checkIn)} – {readableDate(r.checkOut)}</small></div>
   {finance&&<strong className="bd-room-entry-price">{price!=null&&code?money(price,code):'—'}</strong>}
   {edit&&r.bookingId===record.id&&canAssign&&['confirmed','checked_in'].includes(r.status??'')&&<button type="button" className="btn-inline" aria-label="Edit assigned room" onClick={onEdit}><Pencil size={15}/></button>}
   {edit&&r.bookingId!==record.id&&canAssign&&<Link className="btn-inline" to="/reservations" search={{booking:r.bookingId}}>Manage</Link>}
  </div>;
 })}{group&&finance&&summary.isError&&<small role="status">Group amounts unavailable. <button className="btn-inline" type="button" onClick={()=>void summary.refetch()}>Retry</button></small>}</div>;
}
export function BookingRoomsDialog(props:Props&{onClose:()=>void;onSaved:()=>void;amount?:number;currency?:string}){
 const {record,group,hotelId,canAdd,canAssign,onClose,onSaved}=props;
 const {user}=useHotelAuth();
 const comp=record.isComplimentary===true;
 const canAuthorize=!comp||!!user?.hotels.some(h=>h.id===hotelId&&h.role==='admin');
 const dialog=useRef<HTMLDialogElement>(null);
 const client=useQueryClient();
 const [adding,setAdding]=useState(false);
 const [type,setType]=useState('');
 const [rate,setRate]=useState('');
 const [room,setRoom]=useState('');
 const [arrival,setArrival]=useState(record.checkIn>hotelToday()?record.checkIn:hotelToday());
 const [departure,setDeparture]=useState(record.checkOut);
 const [accepted,setAccepted]=useState('');
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [pending,setPending]=useState<AdditionalRoomInput|null>(null);
 const lock=useRef(false);
 const types=useLiveRoomTypes(),rates=useLiveRatePlans();
 const stay={roomTypeId:type,checkIn:arrival,checkOut:departure};
 const valid=adding&&validLiveStay(stay)&&arrival>=hotelToday()&&arrival>=record.checkIn&&departure<=record.checkOut;
 const checked=valid&&rate?{...stay,ratePlanId:rate,guestId:''}:null;
 const availability=useLiveAvailability(valid?stay:null);
 const quote=useLiveRoomQuote(dynamicBookingEnabled?null:checked,rate,true);
 const dynamic=useDynamicBookingQuote(checked,{});
 const choices=useQuery({queryKey:['live','booking-room-choices',hotelId,type,arrival,departure],enabled:valid&&canAssign&&!!hotelId,retry:false,queryFn:()=>getBookingRoomChoices(hotelId!,stay)});
 const pricing=dynamicBookingEnabled?dynamic.data:quote.data?.data;
 const tax=pricing?.taxChargePlan,preview=pricing?.taxPreview;
 const originalTotal=tax?.writesEnabled&&preview?.status==='available'?preview.totalMinor:pricing?.roomSubtotalMinor;
 const total=comp&&originalTotal!==undefined?0:originalTotal;
 const dynamicToken=dynamicBookingEnabled?dynamic.data?.quoteToken:undefined;
 const token=JSON.stringify([type,rate,arrival,departure,room,total,dynamicToken,tax?.reviewToken]);
 const ready=!!hotelId&&!!checked&&canAdd&&canAuthorize&&(!comp||!tax?.requiresReview)&&availability.isSuccess&&availability.data.data.canBook&&!availability.isFetching&&pricing?.currency==='PHP'&&total!==undefined
  &&(dynamicBookingEnabled?dynamic.isSuccess&&!dynamic.isFetching:quote.isSuccess&&!quote.isFetching)
  &&(!tax?.requiresReview||(tax.writesEnabled&&!!tax.reviewToken&&preview?.status==='available'))
  &&(!room||(canAssign&&choices.isSuccess&&!choices.isFetching&&choices.data.some(r=>r.id===room&&r.status==='available')))&&accepted===token;
 useEffect(()=>{const d=dialog.current;if(d&&!d.open)d.showModal();return()=>{if(d?.open)d.close();};},[]);
 const close=()=>{if(!lock.current&&!pending)onClose();};
 const reset=()=>{setAccepted('');setRoom('');setError('');};
 async function save(){
  if(!hotelId||!canAdd||lock.current||(!pending&&!ready))return;
  const input=pending??{idempotencyKey:crypto.randomUUID(),roomTypeId:Number(type),ratePlanId:Number(rate),checkIn:arrival,checkOut:departure,expectedMinor:total!,currency:'PHP' as const,...(room?{assignedRoomId:Number(room)}:{}),...(dynamicToken?{dynamicQuoteToken:dynamicToken}:{}),...(tax?.writesEnabled&&tax.reviewToken?{taxReviewToken:tax.reviewToken}:{})};
  setPending(input);lock.current=true;setBusy(true);setError('');
  try{
   const result=await addBookingRoom(hotelId,record.id,input);
   client.setQueryData(['live','booking-room-group',hotelId,record.id],result);
   setPending(null);setAdding(false);setAccepted('');setType('');setRate('');setRoom('');
   void Promise.all(['booking-room-group','group-room-amounts','group-reservations','group-reservation','group-finance','reservation-records','reservation-detail','room-calendar','room-rack','availability','booking-room-choices','billing-folios','front-desk'].map(k=>client.invalidateQueries({queryKey:['live',k,hotelId]}))).catch(()=>{});
   onSaved();
  }catch(e){const rejected=e instanceof ApiError&&[400,401,403,404,409,422].includes(e.status);if(rejected){setPending(null);setAccepted('');void availability.refetch();if(dynamicBookingEnabled)void dynamic.refetch();else void quote.refetch();}
   setError((e instanceof Error?e.message:'Unable to confirm room addition.')+(rejected?' Review the room and price again.':' Retry the same request to avoid duplicate rooms.'));
  }finally{lock.current=false;setBusy(false);}
 }
 const locked=busy||!!pending;
 return <dialog ref={dialog} className="bd-edit-rooms-dialog" aria-label="Edit rooms" onCancel={e=>{e.preventDefault();close();}}>
  <header className="bd-checkin-header"><h3>{adding?'Add room':'Edit rooms'}</h3><button type="button" className="btn-inline" aria-label="Close edit rooms" disabled={locked} onClick={close}><X size={20}/></button></header>
  <div className="bd-edit-rooms-body">
   {!adding?<><BookingRoomList {...props} edit/>{canAdd&&canAuthorize&&<button type="button" className="btn-inline bd-add-room" onClick={()=>setAdding(true)}><Plus size={18}/> Add room</button>}
    {group&&<p className="bd-rooms-hint">Linked rooms are managed through this booking.</p>}{comp&&!canAuthorize&&<p className="bd-rooms-hint">An administrator must authorize additional complimentary rooms.</p>}</>:<>
    <div className="bd-room-fields"><label>Check-in<input className="wizard-input" type="date" min={record.checkIn>hotelToday()?record.checkIn:hotelToday()} max={record.checkOut} value={arrival} disabled={locked} onChange={e=>{setArrival(e.target.value);reset();}}/></label><label>Check-out<input className="wizard-input" type="date" min={arrival} max={record.checkOut} value={departure} disabled={locked} onChange={e=>{setDeparture(e.target.value);reset();}}/></label></div>
    <QueryFeedback loading={types.isPending||rates.isPending} error={types.error??rates.error} onRetry={()=>{void types.refetch();void rates.refetch();}}/>
    <label>Room type<select className="wizard-input" value={type} disabled={locked} onChange={e=>{setType(e.target.value);setRate('');reset();}}><option value="">Select room type</option>{types.data?.data.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
    <label>Nightly rate<select className="wizard-input" value={rate} disabled={locked||!type} onChange={e=>{setRate(e.target.value);setAccepted('');}}><option value="">Select rate</option>{rates.data?.data.filter(r=>r.active&&r.roomTypeId===type&&r.currency==='PHP').map(r=><option key={r.id} value={r.id}>{r.name} · {money(r.nightlyMinor,r.currency)}</option>)}</select></label>
    {canAssign&&<label>Room (optional)<select className="wizard-input" value={room} disabled={locked||!valid} onChange={e=>{setRoom(e.target.value);setAccepted('');}}><option value="">Assign later</option>{choices.data?.map(r=><option key={r.id} value={r.id} disabled={r.status!=='available'}>Room {r.number}{r.status!=='available'?' · Unavailable':''}</option>)}</select></label>}
    {valid&&<QueryFeedback loading={availability.isPending||(!!rate&&(dynamicBookingEnabled?dynamic.isPending:quote.isPending))} error={availability.error??(dynamicBookingEnabled?dynamic.error:quote.error)} onRetry={()=>{setAccepted('');void availability.refetch();if(rate){if(dynamicBookingEnabled)void dynamic.refetch();else void quote.refetch();}}}/>}
    {availability.isSuccess&&!availability.data.data.canBook&&<p role="alert">No availability for the selected stay.</p>}
    {tax?.requiresReview&&!tax.writesEnabled&&<p role="alert">Tax charge configuration requires review before booking.</p>}
    {pricing&&total!==undefined&&<><div className="bd-room-quote"><span>{comp?'Complimentary accommodation due':'Additional room charges'}</span><strong>{money(total,pricing.currency)}</strong></div>
     {comp&&originalTotal!==undefined&&<p className="bd-rooms-hint">Original value {money(originalTotal,pricing.currency)} · Fully waived</p>}{dynamicBookingEnabled&&dynamic.data&&<details><summary>Nightly pricing and terms</summary>{dynamic.data.nightlyRates.map(n=><div className="bd-payment-row" key={n.date}><span>{readableDate(n.date)}</span><strong>{money(n.amountMinor,pricing.currency)}</strong></div>)}{dynamic.data.policyTerms&&<p>Free cancellation days: {dynamic.data.policyTerms.freeCancelDays}. Deposit: {dynamic.data.policyTerms.depositKind} · {dynamic.data.policyTerms.depositValue}. Late cancellation: {dynamic.data.policyTerms.lateCancelKind} · {dynamic.data.policyTerms.lateCancelValue}. No-show: {dynamic.data.policyTerms.noShowKind} · {dynamic.data.policyTerms.noShowValue}.</p>}</details>}
     <label className="stay-confirm-check"><input type="checkbox" checked={accepted===token} disabled={locked} onChange={e=>setAccepted(e.target.checked?token:'')}/> {comp?'I authorize the complimentary waiver for this additional room.':'I reviewed the room charges and booking terms.'}</label></>}
    <small className="bd-rooms-hint">Uses the current guest and a separate room folio. Existing payments will not be moved.</small>
   </>}
   {error&&<p role="alert" className="stay-feedback-error">{error}</p>}
  </div>
  <footer className="bd-checkin-footer">{adding?<><button type="button" className="btn-inline" disabled={locked} onClick={()=>{setAdding(false);setError('');}}>Back</button><button type="button" className="btn-primary" disabled={busy||(!pending&&!ready)} onClick={()=>void save()}>{busy?'Saving…':pending?'Retry request':'Add room'}</button></>:<button type="button" className="btn-primary" onClick={close}>Close</button>}</footer>
 </dialog>;
}
