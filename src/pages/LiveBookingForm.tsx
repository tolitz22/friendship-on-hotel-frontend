import {bookingSourceLabel,staffBookingSources,staffBookingSourceSchema} from '../api/bookingSource';
import {displayRatePlanName} from '../lib/ratePlanLabels';
import {useLiveProperty} from '../api/liveCatalogQueries';
import {readableDate} from '../lib/format';
import './LiveBookingForm.css';
import {RoomTypePhoto} from '../components/RoomTypePhoto';
import {plannedAmount} from '../api/bookingPaymentPlan';
import type {BookingPaymentPlan} from '../api/bookingPaymentPlan';
import {RecordGuestPayment} from '../components/RecordGuestPayment';
import {useEffect,useRef,useState} from 'react';
import {Link,useSearch} from '@tanstack/react-router';
import type {FormEvent} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {AlertTriangle,CheckCircle2,UserPlus,CalendarDays,BedDouble,ArrowRight,ArrowLeft,ShieldCheck,RefreshCw} from 'lucide-react';
import {QuickGuestDialog} from '../components/QuickGuestDialog';
import {BookingGuestPicker} from '../components/BookingGuestPicker';
import type {Guest} from '../api/types';
import {useGuests} from '../api/queries';
import {getLiveRooms} from '../api/liveCatalog';
import {useSelectedGuest} from '../api/liveSelectedGuest';
import {useLiveAvailability,useLiveRoomQuote,useLiveRatePlans,useLiveRoomTypes,validLiveStay} from '../api/liveReservations';
import {buildBookingPayload,createLiveBooking,getBookingRoomChoices,makeBookingSubmission} from '../api/liveBooking';
import type {BookingSelection,BookingSubmission,ConfirmedBooking} from '../api/liveBooking';
import {dynamicBookingEnabled,useDynamicBookingQuote} from '../api/dynamicBookingQuote';
import {readSession} from '../api/session';
import {ApiError} from '../api/http';
import {useHotelAuth} from '../components/AuthProvider';
import {QueryFeedback} from '../components/QueryFeedback';
import {addDays,hotelToday} from '../features/reservations/calendarDate';

const initialSelection=(today:string,guestId='',requestedDay?:string,requestedOut?:string):BookingSelection=>{
 const checkIn=requestedDay&&requestedDay>=today?requestedDay:today;
 const checkOut=requestedOut&&requestedOut>checkIn&&requestedOut<=addDays(checkIn,31)?requestedOut:addDays(checkIn,1);
 return {guestId,roomTypeId:'',ratePlanId:'',checkIn,checkOut,bookingSource:'direct'};
};

const displayMoney=(minor:number,currency:string)=>currency==='PHP'
 ?new Intl.NumberFormat('en-PH',{style:'currency',currency:'PHP'}).format(minor/100)
 :minor.toLocaleString()+' '+currency+' minor units';

/**
 * Submission requires an authorized hotel manager or receptionist. A pending request is immutable:
 * uncertain failures must be retried with identical body and idempotency key.
 */
function describePolicy(kind:string,value:number,currency:string){
 if(kind==='none')return 'None';
 if(kind==='fixed')return displayMoney(value,currency)+' (up to room subtotal)';
 if(kind==='percent')return (value/100)+'% of room subtotal';
 return kind==='first_night'?'First night':'Full room subtotal';
}

export function LiveBookingForm({onBack}:{onBack?:()=>void}={}){
 const {user,hotelId}=useHotelAuth();
 const property=useLiveProperty();
 const today=hotelToday(new Date(),property.data?.data.timeZone??'Asia/Manila');
 const {guest:requestedGuest,room:requestedRoomId,roomNumber:requestedRoomNumber,checkIn:requestedDay,checkOut:requestedOut}=useSearch({from:'/reservations'});
 const canRegisterGuest=!!hotelId&&!!user?.hotels.some(h=>h.id===hotelId&&(h.role==='admin'||h.role==='front_desk'&&h.permissions?.includes('guest.create')===true&&h.permissions.includes('guest.read')));
 const canBook=!!hotelId&&!!user?.hotels.some(h=>h.id===hotelId&&(h.role==='admin'||h.role==='front_desk')
  &&(h.role==='admin'||h.permissions?.includes('booking.create')!==false));
 const canAssign=!!hotelId&&!!user?.hotels.some(h=>h.id===hotelId&&(h.role==='admin'||h.role==='front_desk'&&h.permissions?.includes('booking.assign_room')!==false));
 const [selection,setSelection]=useState<BookingSelection>(()=>initialSelection(today,requestedGuest,requestedDay,requestedOut));
 const [step,setStep]=useState(1);
 const [summaryExpanded,setSummaryExpanded]=useState(false);
 const [complimentary,setComplimentary]=useState(false);
 const [compReason,setCompReason]=useState('');
 const [compRemarks,setCompRemarks]=useState('');
 const [advance,setAdvance]=useState('');
 const [advanceTiming,setAdvanceTiming]=useState<BookingPaymentPlan['advanceTiming']>('after_booking');
 const [security,setSecurity]=useState('');
 const [codeKind,setCodeKind]=useState<'none'|'corporate'|'promotion'>('none');
 const [code,setCode]=useState('');
 const [reviewVersion,setReviewVersion]=useState(0);
 const [acceptedToken,setAcceptedToken]=useState('');
 const [acceptedTaxToken,setAcceptedTaxToken]=useState('');
 const [checked,setChecked]=useState<BookingSelection|null>(null);
 const [pending,setPending]=useState<BookingSubmission|null>(null);
 const [result,setResult]=useState<ConfirmedBooking|null>(null);
 const [error,setError]=useState<Error|null>(null);
 const [busy,setBusy]=useState(false);
 const [showQuickGuest,setShowQuickGuest]=useState(false);
 const [createdGuest,setCreatedGuest]=useState<Guest|null>(null);
 const inFlight=useRef(false);
 const reviewHeadingRef=useRef<HTMLHeadingElement>(null);
 const completeHeadingRef=useRef<HTMLHeadingElement>(null);
 const pendingByHotel=useRef(new Map<string,BookingSubmission>());
 const client=useQueryClient();
 const guests=useGuests({perPage:100});
 const linkedGuest=useSelectedGuest(selection.guestId||null);
 const types=useLiveRoomTypes();
 const rates=useLiveRatePlans();
 // Treat URL hints as untrusted. Verify the physical room and property against
 // Laravel before prefilling the room type or proposing an assignment.
 const selectedRoomQuery=useQuery({
  queryKey:['live','calendar-booking-room',hotelId,requestedRoomId,requestedRoomNumber],
  enabled:!!hotelId&&!!requestedRoomId&&!!requestedRoomNumber,
  retry:false,
  queryFn:async()=>{
   const response=await getLiveRooms({search:requestedRoomNumber!,page:1,perPage:100});
   const match=response.data.find(room=>room.id===requestedRoomId
    &&room.number===requestedRoomNumber&&room.hotelId===hotelId);
   if(!match)throw new Error('Selected room no longer matches this hotel. Reopen it from the room calendar.');
   return match;
  },
 });
 const suggestedRoom=selectedRoomQuery.data??null;
 const roomChoices=useQuery({queryKey:['live','booking-room-choices',hotelId,selection.roomTypeId,selection.checkIn,selection.checkOut],enabled:canBook&&canAssign&&!!hotelId&&validLiveStay(selection),queryFn:()=>getBookingRoomChoices(hotelId!,selection),retry:false,staleTime:0});
 const chosenRoom=roomChoices.data?.find(room=>room.id===selection.assignedRoomId);
 const roomChoiceValid=!selection.assignedRoomId||(canAssign&&roomChoices.isSuccess&&!roomChoices.isFetching&&chosenRoom?.status==='available');
 const roomLabel=selection.assignedRoomId?`Room ${chosenRoom?.number??(suggestedRoom?.id===selection.assignedRoomId?suggestedRoom.number:selection.assignedRoomId)}`:'Assign later';
 const availability=useLiveAvailability(checked);
 const quote=useLiveRoomQuote(dynamicBookingEnabled?null:checked,checked?.ratePlanId??'',true);
 const codes=codeKind==='corporate'?{corporateCode:code.trim().toUpperCase()}:codeKind==='promotion'?{promoCode:code.trim().toUpperCase()}:{};
 const dynamicQuote=useDynamicBookingQuote(checked,codes,reviewVersion);
 const reviewed=dynamicQuote.data;
 const validCode=!dynamicBookingEnabled||codeKind==='none'||/^[A-Z0-9_-]{1,40}$/.test(code.trim().toUpperCase());
 const policy=reviewed?.policyTerms;
 const taxPreview=dynamicBookingEnabled?reviewed?.taxPreview:quote.data?.data.taxPreview;
 const taxCharge=dynamicBookingEnabled?reviewed?.taxChargePlan:quote.data?.data.taxChargePlan;
 const canComp=import.meta.env.VITE_BOOKING_COMPLIMENTARY_ENABLED==='true'&&!!user?.hotels.some(h=>h.id===hotelId&&h.role==='admin')&&!taxCharge?.requiresReview&&codeKind==='none';
 const compValid=!complimentary||(canComp&&!!compReason.trim()&&compReason.length<=120&&compRemarks.length<=1000);
 const taxReady=!taxCharge?.requiresReview||(taxCharge.writesEnabled&&!!taxCharge.reviewToken&&acceptedTaxToken===taxCharge.reviewToken);

 useEffect(()=>{
  setSelection(initialSelection(today,requestedGuest,requestedDay,requestedOut));setStep(1);setComplimentary(false);setCompReason('');setCompRemarks('');setAdvance('');setSecurity('');setAdvanceTiming('after_booking');setChecked(null);setCodeKind('none');setCode('');setAcceptedToken('');setAcceptedTaxToken('');
  // Retain an uncertain booking request when switching away and back to its
  // hotel. Replaying the original key is safer than generating a duplicate.
  setPending(hotelId?pendingByHotel.current.get(hotelId)??null:null);
  setResult(null);setError(null);
 },[hotelId,requestedGuest,requestedDay,requestedOut,requestedRoomId,today]);
 useEffect(()=>{
  if(!suggestedRoom||pending||result||busy)return;
  setSelection(previous=>previous.roomTypeId===suggestedRoom.roomTypeId?previous:{
   ...previous,roomTypeId:suggestedRoom.roomTypeId,ratePlanId:'',assignedRoomId:'',
  });
  setChecked(null);setStep(previous=>Math.min(previous,2));
 },[suggestedRoom?.id,hotelId]);
 const activeRates=(rates.data?.data??[]).filter(rate=>rate.roomTypeId===selection.roomTypeId&&rate.active);
 useEffect(()=>{
  if(pending||result||busy||!selection.roomTypeId||selection.ratePlanId)return;
  const available=(rates.data?.data??[]).filter(item=>item.roomTypeId===selection.roomTypeId&&item.active);
  if(available.length===1){
   setSelection(previous=>previous.roomTypeId===selection.roomTypeId&&!previous.ratePlanId
    ?{...previous,ratePlanId:available[0].id}:previous);
  }
 },[selection.roomTypeId,selection.ratePlanId,rates.data,hotelId,pending,result,busy]);
 const usingLinkedGuest=!!selection.guestId;
 const guest=guests.data?.data.find(item=>item.id===selection.guestId)
  ??(createdGuest?.id===selection.guestId?createdGuest:undefined)
  ??(linkedGuest.isSuccess&&usingLinkedGuest?linkedGuest.data:undefined);
 const rate=activeRates.find(item=>item.id===selection.ratePlanId);
 const valid=!!guest&&!!rate&&validLiveStay(selection)&&selection.checkIn>=today&&validCode;
 const samePreview=checked!==null&&checked.guestId===selection.guestId
  &&checked.roomTypeId===selection.roomTypeId&&checked.ratePlanId===selection.ratePlanId
  &&checked.checkIn===selection.checkIn&&checked.checkOut===selection.checkOut&&checked.assignedRoomId===selection.assignedRoomId;
 const advanceMinor=complimentary?0:plannedAmount(advance);
 const securityMinor=plannedAmount(security);
 const originalRoomTotal=taxCharge?.writesEnabled&&taxPreview?.status==='available'?taxPreview.totalMinor:dynamicBookingEnabled?reviewed?.roomSubtotalMinor:quote.data?.data.roomSubtotalMinor;
 const roomTotal=complimentary&&originalRoomTotal!==undefined?0:originalRoomTotal;
 const currency=dynamicBookingEnabled?reviewed?.currency:quote.data?.data.currency;
 const planValid=compValid&&advanceMinor!==null&&securityMinor!==null&&roomTotal!==undefined&&advanceMinor<=roomTotal&&((advanceMinor===0&&securityMinor===0)||currency==='PHP');
 const paymentPlan:BookingPaymentPlan|undefined=planValid&&advanceMinor!==null&&securityMinor!==null&&(advanceMinor>0||securityMinor>0)?{advanceMinor,advanceTiming,securityMinor}:undefined;
 const quoteReady=availability.isSuccess&&availability.data.data.canBook&&!availability.isFetching&&(dynamicBookingEnabled?dynamicQuote.isSuccess&&!dynamicQuote.isFetching:quote.isSuccess&&!quote.isFetching);
 const guestReady=!!guest&&validLiveStay({...selection,roomTypeId:'1'})&&selection.checkIn>=today;
 const ready=planValid&&quoteReady&&canBook&&valid&&samePreview&&taxReady
  &&availability.isSuccess&&availability.data.data.canBook
  &&(dynamicBookingEnabled?dynamicQuote.isSuccess&&!dynamicQuote.isFetching&&!!reviewed&&acceptedToken===reviewed.quoteToken:
  quote.isSuccess&&quote.data.data.roomTypeId===selection.roomTypeId&&quote.data.data.ratePlanId===selection.ratePlanId)&&!pending&&!result&&!busy;
 const locked=!!pending||!!result||busy;
 const stage=result?'complete':pending?'review':step===1?'guest':step===2?'room':step===3?'payment':'review';
 useEffect(()=>{
  if(stage==='review'||stage==='payment')reviewHeadingRef.current?.scrollIntoView({behavior:'smooth',block:'start'});
  if(stage==='complete')completeHeadingRef.current?.scrollIntoView({behavior:'smooth',block:'start'});
 },[stage]);
 const stayLength=(Date.parse(selection.checkOut+'T00:00:00Z')-Date.parse(selection.checkIn+'T00:00:00Z'))/86400000;
 const nights=stayLength>=1&&stayLength<=31?stayLength:0;
 const canReview=valid&&roomChoiceValid&&!locked;
 const subtotal=dynamicBookingEnabled?(reviewed?displayMoney(reviewed.roomSubtotalMinor,reviewed.currency):'—'):quote.isSuccess?displayMoney(quote.data.data.roomSubtotalMinor,quote.data.data.currency):'—';
 const grossReviewed=taxCharge?.writesEnabled&&taxPreview?.status==='available';
 const confirmHint=busy?'Saving your booking…':pending?'Resolve the existing booking request first.':!availability.isSuccess||!availability.data.data.canBook?'Confirm availability before continuing.':dynamicBookingEnabled&&(!reviewed||acceptedToken!==reviewed.quoteToken||dynamicQuote.isFetching)?'Review the nightly prices and booking terms.':!taxReady?'Review the required tax charges.':!ready?'Waiting for a verified quote and valid booking details.':'Confirm the booking, then record any advance payment through the cashier workflow.';
 const estimate=rate&&nights>0?rate.nightlyMinor*nights:null;

 const edit=(field:keyof BookingSelection,value:string)=>{
  if(locked)return;
  setSelection(previous=>({...previous,[field]:value,...(field==='roomTypeId'?{ratePlanId:'',assignedRoomId:''}:field==='checkIn'||field==='checkOut'?{assignedRoomId:''}:{})}));
  setChecked(null);setError(null);
 };
 const check=(event:FormEvent<HTMLFormElement>)=>{
  event.preventDefault();
  if(locked||!canBook)return;
  if(step===1){if(guestReady)setStep(2);return;}
  if(!valid||!roomChoiceValid)return;
  setError(null);
  setAcceptedToken('');setAcceptedTaxToken('');setReviewVersion(v=>v+1);setChecked({...selection});setStep(3);
 };

 async function send(submission:BookingSubmission){
  if(inFlight.current)return;
  inFlight.current=true;setBusy(true);setError(null);
  try{
   const confirmed=await createLiveBooking(submission);
   // A property switch may occur while the network request is in flight.
   // Never show another property's confirmation in the newly selected hotel.
   if(readSession().hotelId!==submission.hotelId)return;
   pendingByHotel.current.delete(submission.hotelId);
   setResult(confirmed);setPending(null);
   // The backend has already confirmed this booking. Cache refresh failures
   // must not turn a successful submission into an ambiguous retry.
   void Promise.all([
    client.invalidateQueries({queryKey:['live','reservation-records',submission.hotelId]}),
    client.invalidateQueries({queryKey:['live','room-calendar',submission.hotelId]}),
    client.invalidateQueries({queryKey:['live','availability',submission.hotelId]}),
    client.invalidateQueries({queryKey:['live','booking-room-choices',submission.hotelId]}),
    client.invalidateQueries({queryKey:['live','front-desk','manifest',submission.hotelId]}),
    client.invalidateQueries({queryKey:['live','readiness-dashboard',submission.hotelId]}),
   ]).catch(()=>{});
  }catch(cause){
   // An explicit client validation/permission rejection means this attempt did
   // not create a booking. Only uncertain outcomes retain a retryable key.
   const definitelyRejected=cause instanceof ApiError&&[400,401,403,404,422].includes(cause.status);
   if(definitelyRejected)pendingByHotel.current.delete(submission.hotelId);
   // A late response from the previous property must not label the current
   // hotel's new booking form as failed.
   if(readSession().hotelId===submission.hotelId){
    if(definitelyRejected){setPending(null);setChecked(null);setStep(2);void roomChoices.refetch();}
    setError(cause instanceof Error?cause:new Error('The booking result could not be confirmed.'));
   }
   // Network failures, timeouts, server errors and conflicts keep the same
   // idempotency key for safe reconciliation; never silently start another booking.
  }finally{inFlight.current=false;setBusy(false);}
 }
 const submit=()=>{
  if(!ready||!hotelId)return;
  const submission=makeBookingSubmission(hotelId,{...selection,...(complimentary?{complimentary:{reason:compReason.trim(),remarks:compRemarks.trim()}}:{})},crypto.randomUUID(),dynamicBookingEnabled&&reviewed?{dynamicQuoteToken:reviewed.quoteToken,...codes}:undefined,taxCharge?.writesEnabled?taxCharge.reviewToken:undefined,paymentPlan);
  try{buildBookingPayload(submission);}catch(cause){
   setError(cause instanceof Error?cause:new Error('Invalid booking inputs.'));return;
  }
  pendingByHotel.current.set(hotelId,submission);
  setPending(submission);
  void send(submission);
 };
 const retry=()=>{if(pending&&!busy)void send(pending);};
 const reset=()=>{
  if(busy)return;
  if(hotelId)pendingByHotel.current.delete(hotelId);
  setPending(null);setResult(null);setError(null);setStep(1);setComplimentary(false);setCompReason('');setCompRemarks('');setAdvance('');setSecurity('');setAdvanceTiming('after_booking');setChecked(null);setCodeKind('none');setCode('');setAcceptedToken('');setAcceptedTaxToken('');
  setSelection(initialSelection(today,requestedGuest,requestedDay,requestedOut));
 };
 return <section className="reservation-booking-panel rb-flow" aria-label="Create booking">
  <div className="rb-top">
   <div className="rb-title-group">
    {onBack&&<button type="button" className="rb-back-link" onClick={onBack}><ArrowLeft size={17}/><span>Back to bookings</span></button>}
    <h3>New booking</h3>
   </div>
   <Link className="rb-calendar-link" to="/room-calendar"><CalendarDays size={16}/> Room calendar</Link>
  </div>
  <nav className="rb-steps" aria-label="Booking progress">
   {['Guest & stay','Room selection','Payments & deposits','Review & confirm'].map((label,i)=>{
    const active=stage==='complete'?5:stage==='guest'?1:stage==='room'?2:stage==='payment'?3:4;
    return <span key={label} aria-current={active===i+1?'step':undefined} className={'rb-step'+(active===i+1?' active':active>i+1?' done':'')}><b>{active>i+1?<CheckCircle2 size={17}/>:i+1}</b>{label}</span>;
   })}
  </nav>
  {requestedRoomId&&<div className="rb-calendar-context" role="status">
   <BedDouble size={18}/><div>
    {selectedRoomQuery.isPending&&<span>Finding your selected room…</span>}
    {selectedRoomQuery.isError&&<span>Selected room could not be verified. Choose a room type below or return to the calendar.</span>}
    {suggestedRoom&&<span><strong>Preferred room {suggestedRoom.number}</strong> · {suggestedRoom.roomTypeName} · {readableDate(selection.checkIn)} – {readableDate(selection.checkOut)}</span>}
    <small>Select this room in Step 2 if you want to assign it at confirmation.</small>
   </div>
  </div>}
  {!canBook&&<p role="status" className="rb-notice">An authorized hotel receptionist or manager is required to create reservations.</p>}
  {canBook&&<>
   <QueryFeedback loading={guests.isPending||types.isPending||rates.isPending||(usingLinkedGuest&&linkedGuest.isPending)}
    error={guests.error??types.error??rates.error??(usingLinkedGuest?linkedGuest.error:null)}
    onRetry={()=>{void guests.refetch();void types.refetch();void rates.refetch();if(usingLinkedGuest)void linkedGuest.refetch();}}/>
   {guests.isSuccess&&types.isSuccess&&rates.isSuccess&&(stage==='guest'||stage==='room')&&<div className={`rb-layout rb-layout--${stage}`}>
    <div className="rb-main">
     <form onSubmit={check} id="reservation-booking-form">
      <fieldset disabled={locked} className="rb-fieldset">
       {stage==='guest'&&<><div className="rb-section">
        <div className="rb-section-heading"><div><span className="rb-section-number">1</span><h4>Guest</h4></div>
         {canRegisterGuest&&canBook&&<button type="button" className="rb-add-guest" disabled={locked} onClick={()=>setShowQuickGuest(true)}><UserPlus size={15}/> Add new guest</button>}</div>
        <div className="rb-guest-fields"><div className="rb-guest-field">
        <span className="rb-label" id="book-guest-label">Select a guest</span>
        <BookingGuestPicker key={hotelId??'none'} value={selection.guestId}
         selectedGuest={guest} disabled={locked} onChange={id=>edit('guestId',id)}/>
        {usingLinkedGuest&&linkedGuest.isError&&<small role="alert">Could not verify this guest. Select another guest.</small>}
        </div><div className="rb-source-field"><label htmlFor="booking-source" className="rb-label">Booking source</label>
         <select id="booking-source" className="wizard-input" value={selection.bookingSource??'direct'} disabled={locked} onChange={event=>{if(!locked)setSelection(previous=>({...previous,bookingSource:staffBookingSourceSchema.parse(event.target.value)}));}}>
          {staffBookingSources.map(source=><option key={source} value={source}>{bookingSourceLabel(source)}</option>)}
         </select></div></div>
        <p className="rb-hint rb-guest-hint">Don't see the guest? <Link to="/guests">Search guest directory</Link>{canRegisterGuest?' or register a new guest above.':' or ask an authorized staff member to register the guest.'}</p>
       </div>
       <div className="rb-section">
        <div className="rb-section-heading"><div><span className="rb-section-number">2</span><h4>Stay dates</h4></div>
         {nights>0&&<span className="rb-night-count">{nights} {nights===1?'night':'nights'}</span>}</div>
        <div className="rb-grid">
         <div><label htmlFor="book-checkin" className="rb-label">Check-in</label>
          <input id="book-checkin" type="date" required min={today} className="wizard-input"
           value={selection.checkIn} onChange={event=>{
            const incoming=event.target.value;
            if(locked)return;
            setSelection(previous=>({...previous,checkIn:incoming,assignedRoomId:'',
             checkOut:incoming&&previous.checkOut<=incoming?addDays(incoming,1):previous.checkOut}));
            setChecked(null);setError(null);
           }}/></div>
         <div><label htmlFor="book-checkout" className="rb-label">Check-out</label>
          <input id="book-checkout" type="date" required min={addDays(selection.checkIn||today,1)}
           max={addDays(selection.checkIn||today,31)} className="wizard-input"
           value={selection.checkOut} onChange={event=>edit('checkOut',event.target.value)}/></div>
        </div>
       </div>
       </>}
       {stage==='room'&&<div className="rb-section rb-section-last">
        <div className="rb-section-heading"><div><span className="rb-section-number">2</span><h4>Room & rate</h4></div></div>
        <div className="rb-room-options" role="group" aria-label="Room type">
         {types.data.data.map(item=>{
          const itemRates=(rates.data?.data??[]).filter(r=>r.roomTypeId===item.id&&r.active);
          const firstRate=itemRates.reduce<(typeof itemRates)[number]|undefined>((lowest,r)=>!lowest||r.nightlyMinor<lowest.nightlyMinor?r:lowest,undefined);
          return <label key={item.id} className={'rb-room-option'+(selection.roomTypeId===item.id?' selected':'')}>
           <input type="radio" name="book-roomtype" value={item.id} checked={selection.roomTypeId===item.id} disabled={locked||!firstRate} onChange={()=>edit('roomTypeId',item.id)}/>
           <RoomTypePhoto hotelId={item.hotelId} typeId={item.id} photoHash={item.photoHash} className="room-type-photo--booking"/>
           <span className="rb-room-description"><strong>{item.name}</strong><small>Up to {item.maxOccupancy} guests · {firstRate?'Rate available':'No active rate'}</small></span>
           <span className="rb-room-price">{firstRate?displayMoney(firstRate.nightlyMinor,firstRate.currency):'—'}<small>{firstRate?' / night · base rate':''}</small></span>
          </label>;
         })}
        </div>
        <div className="rb-assignment">
         <div><label htmlFor="book-physical-room" className="rb-label">Room assignment <small>Optional</small></label>
          <select id="book-physical-room" className="wizard-input" value={selection.assignedRoomId??''} disabled={locked||!canAssign||!selection.roomTypeId} onChange={event=>edit('assignedRoomId',event.target.value)}>
           <option value="">Assign later (recommended for flexible bookings)</option>
           {selection.assignedRoomId&&!chosenRoom&&<option value={selection.assignedRoomId} disabled>Previously selected room — unavailable</option>}
           {(roomChoices.data??[]).map(room=><option key={room.id} value={room.id} disabled={room.status!=='available'}>Room {room.number}{room.floor!==null?' · Floor '+room.floor:''}{room.id===suggestedRoom?.id?' · Calendar selection':''}{room.status==='unavailable'?(room.reason==='maintenance_block'?' · Blocked':' · Reserved'):''}</option>)}
          </select>
         </div>
         <p className="rb-hint">{!canAssign?'Your role can create bookings without assigning a room.':!selection.roomTypeId?'Select a room type to see physical rooms.':roomChoices.isFetching?'Checking rooms for the full stay…':roomChoices.isError?'Room choices could not load. You can assign later.':selection.assignedRoomId&&!roomChoiceValid?'Selected room is unavailable. Choose another or assign later.':roomChoices.data&&!roomChoices.data.some(room=>room.status==='available')?'No individual rooms available for the full stay. You can still check room-type availability and assign later.':'The room is assigned when the booking is confirmed. Availability is rechecked on save.'}
          {roomChoices.isError&&<button type="button" className="btn-inline" onClick={()=>void roomChoices.refetch()}>Retry</button>}</p>
        </div>
        <div className="rb-rate-fields">
        <div>
         <div><label htmlFor="book-rate" className="rb-label">Nightly rate</label>
          <select id="book-rate" className="wizard-input" required value={selection.ratePlanId}
           onChange={event=>edit('ratePlanId',event.target.value)}>
           <option value="">Choose a rate…</option>
           {activeRates.map(item=><option key={item.id} value={item.id}>
            {displayRatePlanName(item,activeRates)} · {displayMoney(item.nightlyMinor,item.currency)}
           </option>)}
          </select></div>
        </div>
        {dynamicBookingEnabled&&<div className="rb-grid rb-rate-eligibility">
         <div><label className="rb-label" htmlFor="booking-code-kind">Rate eligibility (optional)</label><select id="booking-code-kind" className="wizard-input" value={codeKind} onChange={event=>{setCodeKind(event.target.value as typeof codeKind);setCode('');setChecked(null);setAcceptedToken('');setAcceptedTaxToken('');}}><option value="none">Standard rate</option><option value="corporate">Corporate code</option><option value="promotion">Promo code</option></select></div>
         {codeKind!=='none'&&<div><label className="rb-label" htmlFor="booking-code">Eligibility code</label><input id="booking-code" className="wizard-input" value={code} required maxLength={40} pattern="[A-Za-z0-9_\\-]+" onChange={event=>{setCode(event.target.value.toUpperCase());setChecked(null);setAcceptedToken('');setAcceptedTaxToken('');}}/></div>}
        </div>}
        </div>
       </div>}
      </fieldset>
      {!samePreview&&checked&&<p className="rb-hint" role="status">Details changed. Check availability again to refresh the quote.</p>}
      <div className="rb-form-footer rb-wizard-footer">
       {stage==='room'&&<button className="btn-inline" type="button" disabled={locked} onClick={()=>setStep(1)}><ArrowLeft size={16}/> Back</button>}
       <button className="btn-primary rb-main-action" type="submit" disabled={stage==='guest'?!guestReady||locked:!canReview}>
        {stage==='guest'?'Next: Room selection':'Next: Payments & deposits'} <ArrowRight size={16}/>
       </button>
       <small>{stage==='guest'?'Select a guest and valid stay dates.':'Availability and final pricing are verified before confirmation.'}</small>
      </div>
     </form>
    </div>
    <aside className="rb-summary" aria-label="Booking summary">
     <h4 className="rb-summary-heading">Booking summary</h4>
     <button type="button" className="rb-summary-toggle" aria-expanded={summaryExpanded} aria-controls="rb-summary-details" onClick={()=>setSummaryExpanded(v=>!v)}><span>Booking summary · {nights?`${nights} ${nights===1?'night':'nights'}`:'No dates'}</span><span>{summaryExpanded?'Hide':'Show'}</span></button>
     <div id="rb-summary-details" className={summaryExpanded?'rb-summary-details is-expanded':'rb-summary-details'}>
     <div className="rb-summary-row"><span>Booking source</span><strong>{bookingSourceLabel(selection.bookingSource)}</strong></div>
      <div className="rb-summary-row"><span>Guest</span><strong>{guest?guest.firstName+' '+guest.lastName:'Not selected'}</strong></div>
     <div className="rb-summary-row"><span>Dates</span><strong>{readableDate(selection.checkIn)} – {readableDate(selection.checkOut)}</strong></div>
     <div className="rb-summary-row"><span>Duration</span><strong>{nights?`${nights} ${nights===1?'night':'nights'}`:'—'}</strong></div>
     <div className="rb-summary-row"><span>Room</span><strong>{types.data.data.find(item=>item.id===selection.roomTypeId)?.name??'Not selected'}</strong></div>
     <div className="rb-summary-row"><span>Assignment</span><strong>{roomLabel}</strong></div>
     <div className="rb-summary-total"><small>Estimated room subtotal</small><strong>{estimate!==null&&rate?displayMoney(estimate,rate.currency):'—'}</strong></div>
     <p>{dynamicBookingEnabled?'Base-rate estimate only. Actual nightly rates and policy terms are shown during review.':'Based on the selected nightly rate. Taxes, fees and deposits are not included.'}</p>
     </div>
    </aside>
   </div>}
   {checked&&samePreview&&!result&&(stage==='payment'||stage==='review')&&<section className="rb-review" aria-label="Review and confirm reservation" aria-live="polite">
    <div className="rb-review-heading"><div><h4 ref={reviewHeadingRef} tabIndex={-1}>{stage==='payment'?'Payments & deposits':'Review & confirm booking'}</h4>
     <p>{stage==='payment'?'Set the optional advance payment and refundable security deposit requirement.':'Verify the stay, charges and collection plan before confirming.'}</p></div>
     <span className={'rb-availability '+(availability.isSuccess&&availability.data.data.canBook?'available':'')}>
      {availability.isPending?'Checking…':availability.isSuccess?(availability.data.data.canBook?'Available':'Unavailable'):'Not verified'}
     </span></div>
    <QueryFeedback loading={availability.isPending||(dynamicBookingEnabled?dynamicQuote.isPending:quote.isPending)} error={availability.error??(dynamicBookingEnabled?dynamicQuote.error:quote.error)} onRetry={()=>{setAcceptedToken('');setAcceptedTaxToken('');void availability.refetch();if(dynamicBookingEnabled)void dynamicQuote.refetch();else void quote.refetch();}}/>
    <div className="rb-review-layout">
     <div className="rb-review-content">
      {stage==='payment'&&<section className="rb-review-card rb-payment-plan">
       {(canComp||complimentary)&&<><h4>Booking type</h4><label className="rb-label">Accommodation pricing<select className="wizard-input" disabled={locked} value={complimentary?'comp':'regular'} onChange={e=>{setComplimentary(e.target.value==='comp');setAdvance('');}}><option value="regular">Regular booking</option><option value="comp" disabled={!canComp}>Complimentary booking (free stay)</option></select></label>{complimentary&&<><label className="rb-label">Reason<input className="wizard-input" required maxLength={120} value={compReason} disabled={locked} onChange={e=>setCompReason(e.target.value)} placeholder="Owner’s guest"/></label><label className="rb-label">Remarks (optional)<textarea className="wizard-input" maxLength={1000} value={compRemarks} disabled={locked} onChange={e=>setCompRemarks(e.target.value)}/></label><p className="rb-hint">Accommodation is waived. Security deposit remains optional.</p>{!compValid&&<p role="status" className="rb-hint">Enter a reason and ensure complimentary pricing is permitted.</p>}</>}<hr/></>}
       {!complimentary&&<><h4>Advance payment <small>Optional</small></h4>
       <p className="rb-hint">Applied to the room bill only after a valid payment is recorded.</p>
       <div className="rb-grid">
        <label className="rb-label">Amount (₱)<input className="wizard-input" inputMode="decimal" placeholder="0.00" disabled={locked||currency!=='PHP'} value={advance} onChange={e=>setAdvance(e.target.value)}/></label>
        <label className="rb-label" htmlFor="booking-advance-timing">When to collect<select id="booking-advance-timing" className="wizard-input" disabled={locked} value={advanceTiming} onChange={e=>setAdvanceTiming(e.target.value as BookingPaymentPlan['advanceTiming'])}><option value="after_booking">After confirming booking</option><option value="check_in">At check-in</option></select><small className="rb-hint">Applies only when an advance payment amount is entered.</small></label>
       </div>
       </>}
       <hr/>
       <h4>Security deposit <small>Refundable · at check-in</small></h4>
       <p className="rb-hint">A separate refundable requirement, not a room payment. Collection and refund accounting are not available in this wizard.</p>
       <label className="rb-label">Required amount (₱)<input className="wizard-input" inputMode="decimal" placeholder="0.00" disabled={locked||currency!=='PHP'} value={security} onChange={e=>setSecurity(e.target.value)}/></label>
       {currency&&currency!=='PHP'&&<p className="rb-hint">Collection plans currently support PHP bookings only.</p>}
       {!planValid&&quoteReady&&<p className="rb-unavailable" role="alert">Enter valid amounts. Advance payment cannot exceed booked room charges.</p>}
       <p className="rb-hint">No money is recorded at this step. Both amounts may be left blank.</p>
      </section>}
      {stage==='review'&&<>{complimentary&&<section className="rb-review-card"><h4>Complimentary booking</h4><p>{compReason}</p>{compRemarks&&<p>{compRemarks}</p>}</section>}<section className="rb-review-card">
       <div className="rb-review-card-head"><h4>Guest & stay</h4><button type="button" className="btn-inline" disabled={locked} onClick={()=>{setChecked(null);setStep(1);}}>Edit details</button></div>
       <div className="rb-guest-line"><span className="rb-review-symbol"><UserPlus size={19} aria-hidden="true"/></span><div><small>Guest</small><strong>{guest?.firstName} {guest?.lastName}</strong></div></div>
       <div className="rb-stay-dates"><div><small>Check-in</small><strong>{readableDate(selection.checkIn)}</strong></div><div className="rb-stay-duration"><CalendarDays size={16} aria-hidden="true"/><span>{nights} {nights===1?'night':'nights'}</span></div><div><small>Check-out</small><strong>{readableDate(selection.checkOut)}</strong></div></div>
       <div className="rb-review-room"><BedDouble size={19} aria-hidden="true"/><div><small>Room type</small><strong>{types.data?.data.find(t=>t.id===selection.roomTypeId)?.name??'—'}</strong><small>{rate?displayRatePlanName(rate,activeRates):'Selected rate'}{' · '+roomLabel}</small></div></div>
      </section>
    {dynamicBookingEnabled&&reviewed&&<section className="rb-review-card rb-review-prices">
     <div className="rb-review-card-head"><h4>Nightly rates</h4><small>{nights} {nights===1?'night':'nights'}</small></div>
     {reviewed.nightlyRates.map(night=><div className="rb-summary-row" key={night.date}><span>{readableDate(night.date)} <small>· {night.source.replaceAll('_',' ')}</small></span><strong>{displayMoney(night.amountMinor,reviewed.currency)}</strong></div>)}
     <div className="rb-review-subtotal"><span>Room subtotal</span><strong>{subtotal}</strong></div>
    </section>}
    {dynamicBookingEnabled&&reviewed&&<section className="rb-review-card rb-review-policy"><div className="rb-review-card-head"><h4>Booking terms</h4>{policy&&<small>Version {policy.version}</small>}</div>
     {policy?<>
      <div className="rb-summary-row"><span>Deposit requirement</span><strong>{describePolicy(policy.depositKind,policy.depositValue,reviewed.currency)}</strong></div>
      <div className="rb-summary-row"><span>Free cancellation</span><strong>{Math.max(1,policy.freeCancelDays)} day(s) before arrival</strong></div>
      <div className="rb-summary-row"><span>Late cancellation</span><strong>{describePolicy(policy.lateCancelKind,policy.lateCancelValue,reviewed.currency)}</strong></div>
      <div className="rb-summary-row"><span>No-show</span><strong>{describePolicy(policy.noShowKind,policy.noShowValue,reviewed.currency)}</strong></div>
     </>:<p className="rb-hint">No rate-specific policy has been configured.</p>}
     <p className="rb-hint">Policy terms are saved with the booking. No deposit or penalty is automatically collected.</p>
    </section>}
    {!complimentary&&(dynamicBookingEnabled?dynamicQuote.isSuccess:quote.isSuccess)&&<section className="rb-review-card rb-review-tax" aria-label="Estimated tax breakdown">
     <div className="rb-review-card-head"><h4>{taxCharge?.writesEnabled?'Reviewed tax charges':'Tax estimate'}</h4><small>{taxCharge?.writesEnabled?'Included in saved booking':'Preview only'}</small></div>
     {taxPreview?.status==='available'?<>
      <div className="rb-summary-row"><span>Room revenue before tax</span><strong>{displayMoney(taxPreview.baseMinor,taxPreview.currency)}</strong></div>
      <div className="rb-summary-row"><span>Estimated tax</span><strong>{displayMoney(taxPreview.taxMinor,taxPreview.currency)}</strong></div>
      <div className="rb-summary-total"><small>Estimated total with tax</small><strong>{displayMoney(taxPreview.totalMinor,taxPreview.currency)}</strong></div>
      <details><summary>Nightly tax details</summary>{taxPreview.nights.map(n=><div key={n.date} className="rb-summary-row"><span>{readableDate(n.date)} · {n.rateBps/100}% {n.priceMode}</span><strong>{displayMoney(n.taxMinor,taxPreview.currency)}</strong></div>)}</details>
      {taxCharge?.writesEnabled?<label className="stay-confirm-check"><input type="checkbox" disabled={locked||quote.isFetching||dynamicQuote.isFetching} checked={acceptedTaxToken===taxCharge.reviewToken} onChange={event=>setAcceptedTaxToken(event.target.checked?taxCharge.reviewToken??'':'')}/><span>I reviewed the gross room charges of {displayMoney(taxPreview.totalMinor,taxPreview.currency)}. These will be recorded in the folio; VAT journals are separate.</span></label>:<p className="rb-hint">Estimate only. Tax is not added to actual booking charges.</p>}
     </>:<p className="rb-hint" role="status">{taxPreview?.status==='unavailable'&&taxPreview.reason==='missing_policy'?'No approved tax policy covers '+(taxPreview.date?readableDate(taxPreview.date):'the entire stay')+'.':taxPreview?.status==='unavailable'&&taxPreview.reason==='overlapping_policies'?'Multiple approved policies cover a stay date. Ask an administrator to resolve the overlap.':'Tax estimate unavailable.'} Booking charges remain unchanged.</p>}
     {taxCharge?.requiresReview&&!taxCharge.writesEnabled&&<p className="rb-unavailable" role="alert">Tax charging is configured but not ready for this stay. Contact your administrator before confirming.</p>}
    </section>}
    <section className="rb-review-card"><div className="rb-review-card-head"><h4>Payments & deposits</h4><button type="button" className="btn-inline" disabled={locked} onClick={()=>setStep(3)}>Edit</button></div><div className="rb-summary-row"><span>Planned advance</span><strong>{advanceMinor?displayMoney(advanceMinor,'PHP')+' · '+(advanceTiming==='after_booking'?'after booking':'at check-in'):'No advance payment'}</strong></div><div className="rb-summary-row"><span>Refundable security deposit requirement</span><strong>{displayMoney(securityMinor??0,'PHP')}</strong></div><p className="rb-hint">Unpaid collection plan, not recorded receipts. Security deposit collection is separate from the room bill.</p></section></>}
    {availability.isSuccess&&!availability.data.data.canBook&&<p className="rb-unavailable" role="alert">No rooms are available for every night of this stay. Change the dates or room type.</p>}
     </div>
     <aside className="rb-review-confirm" aria-label="Booking charges and confirmation">
      <h4>Booking summary</h4>
      <div className="rb-summary-row"><span>Stay duration</span><strong>{nights} {nights===1?'night':'nights'}</strong></div>
      <div className="rb-summary-row"><span>Room subtotal</span><strong>{subtotal}</strong></div>
      {!complimentary&&taxPreview?.status==='available'&&<div className="rb-summary-row"><span>{grossReviewed?'Reviewed tax':'Tax estimate (preview)'}</span><strong>{displayMoney(taxPreview.taxMinor,taxPreview.currency)}</strong></div>}
      {complimentary&&<div className="rb-summary-row"><span>Complimentary waiver</span><strong>−{subtotal}</strong></div>}
      <div className="rb-review-grand"><small>{complimentary?'Accommodation due':grossReviewed?'Reviewed gross room charges':'Room subtotal'}</small><strong>{complimentary?displayMoney(0,currency??'PHP'):grossReviewed&&taxPreview?.status==='available'?displayMoney(taxPreview.totalMinor,taxPreview.currency):subtotal}</strong><span>{complimentary?'No accommodation payment required.':grossReviewed?'Reviewed charges will be recorded in the folio.':'Tax previews are not added to booked charges.'}</span></div>
      {planValid&&paymentPlan&&<><div className="rb-summary-row"><span>Planned advance (not yet paid)</span><strong>{displayMoney(paymentPlan.advanceMinor,'PHP')}</strong></div><div className="rb-summary-row"><span>Projected room balance after advance</span><strong>{displayMoney((roomTotal??0)-paymentPlan.advanceMinor,'PHP')}</strong></div><div className="rb-summary-row"><span>Security deposit requirement (separate)</span><strong>{displayMoney(paymentPlan.securityMinor,'PHP')}</strong></div><div className="rb-summary-total"><small>Projected remaining room balance + security deposit</small><strong>{displayMoney((roomTotal??0)-(paymentPlan.advanceTiming==='after_booking'?paymentPlan.advanceMinor:0)+paymentPlan.securityMinor,'PHP')}</strong></div></>}
      {stage==='review'&&dynamicBookingEnabled&&reviewed&&<label className="stay-confirm-check rb-review-check"><input type="checkbox" disabled={locked||dynamicQuote.isFetching} checked={acceptedToken===reviewed.quoteToken} onChange={event=>setAcceptedToken(event.target.checked?reviewed.quoteToken:'')}/> <span>I reviewed the nightly prices and booking terms.</span></label>}
      <div className="rb-review-actions">{stage==='payment'?<button type="button" className="btn-primary rb-main-action" disabled={locked||!quoteReady||!planValid} onClick={()=>setStep(4)}>Next: Review & confirm <ArrowRight size={16}/></button>:<button type="button" className="btn-primary rb-main-action" disabled={!ready} onClick={submit}>{busy?'Creating booking…':'Confirm booking'} <ArrowRight size={16}/></button>}<button type="button" className="btn-inline" disabled={locked} onClick={()=>{if(stage==='payment'){setChecked(null);setStep(2);}else setStep(3);}}><ArrowLeft size={15}/> Back</button></div>
      {stage==='review'&&<p className="rb-confirm-hint" role="status">{confirmHint}</p>}
      <p className="rb-review-footnote"><ShieldCheck size={17}/> Room assignment, identity checks and payment receipts remain separate from booking confirmation. {dynamicBookingEnabled?'The server revalidates the reviewed price and terms before saving.':'The quote is provisional.'}</p>
     </aside>
    </div>
   </section>}
   {error&&<div role="alert" className="auth-error rb-booking-error">
    {error instanceof ApiError&&error.status===409?'Availability changed. Review your stay and try again. '+error.message:
     error instanceof ApiError&&error.status===403?'Your account cannot create bookings for this hotel.':error.message}
   </div>}
   {pending&&!result&&busy&&<div className="rb-pending" role="status" aria-live="polite">
    <RefreshCw size={20} aria-hidden="true"/><div>
     <strong>Creating booking…</strong>
     <p>Saving the booking and confirming its reference. Please don't submit another request.</p>
    </div>
   </div>}
   {pending&&!result&&!busy&&<div className="rb-pending" role="alert"><AlertTriangle size={20}/><div>
    <strong>Booking confirmation needs verification</strong>
    <p>The original request has not returned a confirmed booking. It may already have been saved. Retry the same request rather than creating a duplicate.</p>
    <button type="button" className="btn-primary" onClick={retry}><RefreshCw size={15}/> Retry safely</button>
    <button type="button" className="btn-inline" onClick={reset}>Discard only after checking records</button>
   </div></div>}
   {result&&<section className="rb-complete" role="status">
    <CheckCircle2 size={36}/><span className="rb-eyebrow">BOOKING CREATED</span>
    <h4 ref={completeHeadingRef} tabIndex={-1}>Reservation confirmed</h4><p><strong>{result.reference}</strong> · {readableDate(result.checkIn)} to {readableDate(result.checkOut)}</p>
    {result.isComplimentary&&<p className="rb-hint">Complimentary stay · {result.complimentaryReason} · No accommodation payment required.</p>}
    <p>Next, assign a physical room and complete the arrival process.</p>
    <p className="rb-hint">{result.assignedRoomId?'Room assigned: '+(chosenRoom?.id===result.assignedRoomId?chosenRoom.number:roomChoices.data?.find(room=>room.id===result.assignedRoomId)?.number??result.assignedRoomId):'No physical room assigned yet. You can assign one from the booking details.'}</p>
    {result.paymentPlan&&result.paymentPlan.securityMinor>0&&<p className="rb-hint">Security deposit requirement: {displayMoney(result.paymentPlan.securityMinor,'PHP')} at check-in. Not collected; separate deposit accounting is required.</p>}
    {result.paymentPlan&&result.paymentPlan.advanceMinor>0&&result.paymentPlan.advanceTiming==='after_booking'&&<RecordGuestPayment key={result.id} bookingId={result.id} currency="PHP" signed={false} recordedDifferenceMinor={roomTotal??0} initialAmountMinor={result.paymentPlan.advanceMinor}/>}
    {result.paymentPlan&&result.paymentPlan.advanceMinor>0&&result.paymentPlan.advanceTiming==='check_in'&&<p>Planned advance at check-in: {displayMoney(result.paymentPlan.advanceMinor,'PHP')}.</p>}
    <div className="rb-complete-actions">
     <Link className="btn-primary" to="/reservations" search={{booking:result.id}}>{result.assignedRoomId?'Manage booking':'Manage booking · Assign room'} <ArrowRight size={16}/></Link>
     <button type="button" className="btn-inline" onClick={reset}>New booking</button>
    </div>
   </section>}
  </>}
  {showQuickGuest&&canRegisterGuest&&canBook&&<QuickGuestDialog key={hotelId} onClose={()=>setShowQuickGuest(false)}
   onCreated={newGuest=>{setShowQuickGuest(false);setCreatedGuest(newGuest);edit('guestId',newGuest.id);}}/>}
 </section>;
}
