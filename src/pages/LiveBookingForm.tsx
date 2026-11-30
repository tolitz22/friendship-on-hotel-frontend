import {useLiveProperty} from '../api/liveCatalogQueries';
import {readableDate} from '../lib/format';
import './LiveBookingForm.css';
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
import {buildBookingPayload,createLiveBooking,makeBookingSubmission} from '../api/liveBooking';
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
 return {guestId,roomTypeId:'',ratePlanId:'',checkIn,checkOut};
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

export function LiveBookingForm(){
 const {user,hotelId}=useHotelAuth();
 const property=useLiveProperty();
 const today=hotelToday(new Date(),property.data?.data.timeZone??'Asia/Manila');
 const {guest:requestedGuest,room:requestedRoomId,roomNumber:requestedRoomNumber,checkIn:requestedDay,checkOut:requestedOut}=useSearch({from:'/reservations'});
 const canRegisterGuest=!!hotelId&&!!user?.hotels.some(h=>h.id===hotelId&&(h.role==='admin'||h.role==='front_desk'&&h.permissions?.includes('guest.create')===true&&h.permissions.includes('guest.read')));
 const canBook=!!hotelId&&!!user?.hotels.some(h=>h.id===hotelId&&(h.role==='admin'||h.role==='front_desk')
  &&(h.role==='admin'||h.permissions?.includes('booking.create')!==false));
 const [selection,setSelection]=useState<BookingSelection>(()=>initialSelection(today,requestedGuest,requestedDay,requestedOut));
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
 const availability=useLiveAvailability(checked);
 const quote=useLiveRoomQuote(dynamicBookingEnabled?null:checked,checked?.ratePlanId??'',true);
 const codes=codeKind==='corporate'?{corporateCode:code.trim().toUpperCase()}:codeKind==='promotion'?{promoCode:code.trim().toUpperCase()}:{};
 const dynamicQuote=useDynamicBookingQuote(checked,codes,reviewVersion);
 const reviewed=dynamicQuote.data;
 const validCode=!dynamicBookingEnabled||codeKind==='none'||/^[A-Z0-9_-]{1,40}$/.test(code.trim().toUpperCase());
 const policy=reviewed?.policyTerms;
 const taxPreview=dynamicBookingEnabled?reviewed?.taxPreview:quote.data?.data.taxPreview;
 const taxCharge=dynamicBookingEnabled?reviewed?.taxChargePlan:quote.data?.data.taxChargePlan;
 const taxReady=!taxCharge?.requiresReview||(taxCharge.writesEnabled&&!!taxCharge.reviewToken&&acceptedTaxToken===taxCharge.reviewToken);

 useEffect(()=>{
  setSelection(initialSelection(today,requestedGuest,requestedDay,requestedOut));setChecked(null);setCodeKind('none');setCode('');setAcceptedToken('');setAcceptedTaxToken('');
  // Retain an uncertain booking request when switching away and back to its
  // hotel. Replaying the original key is safer than generating a duplicate.
  setPending(hotelId?pendingByHotel.current.get(hotelId)??null:null);
  setResult(null);setError(null);
 },[hotelId,requestedGuest,requestedDay,requestedOut,requestedRoomId,today]);
 useEffect(()=>{
  if(!suggestedRoom||pending||result||busy)return;
  setSelection(previous=>previous.roomTypeId===suggestedRoom.roomTypeId?previous:{
   ...previous,roomTypeId:suggestedRoom.roomTypeId,ratePlanId:'',
  });
  setChecked(null);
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
  &&checked.checkIn===selection.checkIn&&checked.checkOut===selection.checkOut;
 const ready=canBook&&valid&&samePreview&&taxReady
  &&availability.isSuccess&&availability.data.data.canBook
  &&(dynamicBookingEnabled?dynamicQuote.isSuccess&&!dynamicQuote.isFetching&&!!reviewed&&acceptedToken===reviewed.quoteToken:
  quote.isSuccess&&quote.data.data.roomTypeId===selection.roomTypeId&&quote.data.data.ratePlanId===selection.ratePlanId)&&!pending&&!result&&!busy;
 const locked=!!pending||!!result||busy;
 const stage=result?'complete':checked&&samePreview?'review':'details';
 useEffect(()=>{
  if(stage==='review')reviewHeadingRef.current?.scrollIntoView({behavior:'smooth',block:'start'});
  if(stage==='complete')completeHeadingRef.current?.scrollIntoView({behavior:'smooth',block:'start'});
 },[stage]);
 const stayLength=(Date.parse(selection.checkOut+'T00:00:00Z')-Date.parse(selection.checkIn+'T00:00:00Z'))/86400000;
 const nights=stayLength>=1&&stayLength<=31?stayLength:0;
 const canReview=valid&&!locked;
 const subtotal=dynamicBookingEnabled?(reviewed?displayMoney(reviewed.roomSubtotalMinor,reviewed.currency):'—'):quote.isSuccess?displayMoney(quote.data.data.roomSubtotalMinor,quote.data.data.currency):'—';
 const grossReviewed=taxCharge?.writesEnabled&&taxPreview?.status==='available';
 const confirmHint=busy?'Saving your booking…':pending?'Resolve the existing booking request first.':!availability.isSuccess||!availability.data.data.canBook?'Confirm availability before continuing.':dynamicBookingEnabled&&(!reviewed||acceptedToken!==reviewed.quoteToken||dynamicQuote.isFetching)?'Review the nightly prices and booking terms.':!taxReady?'Review the required tax charges.':!ready?'Waiting for a verified quote and valid booking details.':'Room assignment and payment follow confirmation.';
 const estimate=rate&&nights>0?rate.nightlyMinor*nights:null;

 const edit=(field:keyof BookingSelection,value:string)=>{
  if(locked)return;
  setSelection(previous=>({...previous,[field]:value,...(field==='roomTypeId'?{ratePlanId:''}:{})}));
  setChecked(null);setError(null);
 };
 const check=(event:FormEvent<HTMLFormElement>)=>{
  event.preventDefault();
  if(!valid||!canBook||locked)return;
  setError(null);
  setAcceptedToken('');setAcceptedTaxToken('');setReviewVersion(v=>v+1);setChecked({...selection});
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
    if(definitelyRejected){setPending(null);setChecked(null);}
    setError(cause instanceof Error?cause:new Error('The booking result could not be confirmed.'));
   }
   // Network failures, timeouts, server errors and conflicts keep the same
   // idempotency key for safe reconciliation; never silently start another booking.
  }finally{inFlight.current=false;setBusy(false);}
 }
 const submit=()=>{
  if(!ready||!hotelId)return;
  const submission=makeBookingSubmission(hotelId,selection,crypto.randomUUID(),dynamicBookingEnabled&&reviewed?{dynamicQuoteToken:reviewed.quoteToken,...codes}:undefined,taxCharge?.writesEnabled?taxCharge.reviewToken:undefined);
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
  setPending(null);setResult(null);setError(null);setChecked(null);setCodeKind('none');setCode('');setAcceptedToken('');setAcceptedTaxToken('');
  setSelection(initialSelection(today,requestedGuest,requestedDay,requestedOut));
 };
 return <section className="reservation-booking-panel rb-flow" aria-label="Create booking">
  <div className="rb-top">
   <div><h3>New booking</h3>
    <p>Choose a guest and stay, review charges, then confirm.</p></div>
   <Link className="rb-calendar-link" to="/room-calendar"><CalendarDays size={16}/> Room calendar</Link>
  </div>
  <nav className="rb-steps" aria-label="Booking progress">
   <span aria-current={stage==='details'?'step':undefined} className={stage==='details'?'rb-step active':'rb-step done'}><b>{stage==='details'?1:<CheckCircle2 size={17}/>}</b> Stay details</span>
   <span aria-current={stage==='review'?'step':undefined} className={stage==='review'?'rb-step active':stage==='complete'?'rb-step done':'rb-step'}><b>{stage==='complete'?<CheckCircle2 size={17}/>:2}</b> Review & confirm</span>
   <span aria-current={stage==='complete'?'step':undefined} className={stage==='complete'?'rb-step active':'rb-step'}><b>3</b> Confirmed</span>
  </nav>
  {requestedRoomId&&<div className="rb-calendar-context" role="status">
   <BedDouble size={18}/><div>
    {selectedRoomQuery.isPending&&<span>Finding your selected room…</span>}
    {selectedRoomQuery.isError&&<span>Selected room could not be verified. Choose a room type below or return to the calendar.</span>}
    {suggestedRoom&&<span><strong>Preferred room {suggestedRoom.number}</strong> · {suggestedRoom.roomTypeName} · {readableDate(selection.checkIn)} – {readableDate(selection.checkOut)}</span>}
    <small>Room preference only. Physical assignment happens after booking.</small>
   </div>
  </div>}
  {!canBook&&<p role="status" className="rb-notice">An authorized hotel receptionist or manager is required to create reservations.</p>}
  {canBook&&<>
   <QueryFeedback loading={guests.isPending||types.isPending||rates.isPending||(usingLinkedGuest&&linkedGuest.isPending)}
    error={guests.error??types.error??rates.error??(usingLinkedGuest?linkedGuest.error:null)}
    onRetry={()=>{void guests.refetch();void types.refetch();void rates.refetch();if(usingLinkedGuest)void linkedGuest.refetch();}}/>
   {guests.isSuccess&&types.isSuccess&&rates.isSuccess&&stage==='details'&&<div className="rb-layout">
    <div className="rb-main">
     <form onSubmit={check} id="reservation-booking-form">
      <fieldset disabled={locked} className="rb-fieldset">
       <div className="rb-section">
        <div className="rb-section-heading"><div><span className="rb-section-number">1</span><h4>Guest</h4></div>
         {canRegisterGuest&&canBook&&<button type="button" className="rb-add-guest" disabled={locked} onClick={()=>setShowQuickGuest(true)}><UserPlus size={15}/> Add new guest</button>}</div>
        <span className="rb-label" id="book-guest-label">Select a guest</span>
        <BookingGuestPicker key={hotelId??'none'} value={selection.guestId}
         selectedGuest={guest} disabled={locked} onChange={id=>edit('guestId',id)}/>
        {usingLinkedGuest&&linkedGuest.isError&&<small role="alert">Could not verify this guest. Select another guest.</small>}
        <p className="rb-hint">Don't see the guest? <Link to="/guests">Search guest directory</Link>{canRegisterGuest?' or register a new guest above.':' or ask an authorized staff member to register the guest.'}</p>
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
            setSelection(previous=>({...previous,checkIn:incoming,
             checkOut:incoming&&previous.checkOut<=incoming?addDays(incoming,1):previous.checkOut}));
            setChecked(null);setError(null);
           }}/></div>
         <div><label htmlFor="book-checkout" className="rb-label">Check-out</label>
          <input id="book-checkout" type="date" required min={addDays(selection.checkIn||today,1)}
           max={addDays(selection.checkIn||today,31)} className="wizard-input"
           value={selection.checkOut} onChange={event=>edit('checkOut',event.target.value)}/></div>
        </div>
       </div>
       <div className="rb-section rb-section-last">
        <div className="rb-section-heading"><div><span className="rb-section-number">3</span><h4>Room & rate</h4></div></div>
        <div className="rb-grid">
         <div><label htmlFor="book-roomtype" className="rb-label">Room type</label>
          <select id="book-roomtype" className="wizard-input" required value={selection.roomTypeId}
           onChange={event=>edit('roomTypeId',event.target.value)}>
           <option value="">Choose room type…</option>
           {types.data.data.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
          </select></div>
         <div><label htmlFor="book-rate" className="rb-label">Nightly rate</label>
          <select id="book-rate" className="wizard-input" required value={selection.ratePlanId}
           onChange={event=>edit('ratePlanId',event.target.value)}>
           <option value="">Choose a rate…</option>
           {activeRates.map(item=><option key={item.id} value={item.id}>
            {item.name} · {displayMoney(item.nightlyMinor,item.currency)}
           </option>)}
          </select></div>
        </div>
        {dynamicBookingEnabled&&<div className="rb-grid" style={{marginTop:12}}>
         <div><label className="rb-label" htmlFor="booking-code-kind">Rate eligibility (optional)</label><select id="booking-code-kind" className="wizard-input" value={codeKind} onChange={event=>{setCodeKind(event.target.value as typeof codeKind);setCode('');setChecked(null);setAcceptedToken('');setAcceptedTaxToken('');}}><option value="none">Standard rate</option><option value="corporate">Corporate code</option><option value="promotion">Promo code</option></select></div>
         {codeKind!=='none'&&<div><label className="rb-label" htmlFor="booking-code">Eligibility code</label><input id="booking-code" className="wizard-input" value={code} required maxLength={40} pattern="[A-Za-z0-9_\\-]+" onChange={event=>{setCode(event.target.value.toUpperCase());setChecked(null);setAcceptedToken('');setAcceptedTaxToken('');}}/></div>}
        </div>}
       </div>
      </fieldset>
      {!samePreview&&checked&&<p className="rb-hint" role="status">Details changed. Check availability again to refresh the quote.</p>}
      <div className="rb-form-footer">
       <button className="btn-primary rb-main-action" type="submit" disabled={!canReview}>
        <ShieldCheck size={17}/> Check availability <ArrowRight size={16}/>
       </button>
       <small>{locked?'Finish the current booking request.'
        :!guest?'Select a guest.'
        :!selection.roomTypeId?'Choose a room type.'
        :!rate?'Choose an available nightly rate.'
        :!valid?'Choose valid stay dates, starting today or later.'
        :'Final inventory checks happen again when you confirm.'}</small>
      </div>
     </form>
    </div>
    <aside className="rb-summary" aria-label="Booking summary">
     <h4>Stay summary</h4>
     <div className="rb-summary-row"><span>Guest</span><strong>{guest?guest.firstName+' '+guest.lastName:'Not selected'}</strong></div>
     <div className="rb-summary-row"><span>Dates</span><strong>{readableDate(selection.checkIn)} – {readableDate(selection.checkOut)}</strong></div>
     <div className="rb-summary-row"><span>Duration</span><strong>{nights?`${nights} ${nights===1?'night':'nights'}`:'—'}</strong></div>
     <div className="rb-summary-row"><span>Room</span><strong>{suggestedRoom&&suggestedRoom.roomTypeId===selection.roomTypeId?'Preferred '+suggestedRoom.number:types.data.data.find(item=>item.id===selection.roomTypeId)?.name??'Not selected'}</strong></div>
     <div className="rb-summary-total"><small>Estimated room subtotal</small><strong>{estimate!==null&&rate?displayMoney(estimate,rate.currency):'—'}</strong></div>
     <p>{dynamicBookingEnabled?'Base-rate estimate only. Actual nightly rates and policy terms are shown during review.':'Based on the selected nightly rate. Taxes, fees and deposits are not included.'}</p>
    </aside>
   </div>}
   {checked&&samePreview&&!result&&<section className="rb-review" aria-label="Review and confirm reservation" aria-live="polite">
    <div className="rb-review-heading"><div><h4 ref={reviewHeadingRef} tabIndex={-1}>Review booking</h4>
     <p>Verify the stay and charges before confirming.</p></div>
     <span className={'rb-availability '+(availability.isSuccess&&availability.data.data.canBook?'available':'')}>
      {availability.isPending?'Checking…':availability.isSuccess?(availability.data.data.canBook?'Available':'Unavailable'):'Not verified'}
     </span></div>
    <QueryFeedback loading={availability.isPending||(dynamicBookingEnabled?dynamicQuote.isPending:quote.isPending)} error={availability.error??(dynamicBookingEnabled?dynamicQuote.error:quote.error)} onRetry={()=>{setAcceptedToken('');setAcceptedTaxToken('');void availability.refetch();if(dynamicBookingEnabled)void dynamicQuote.refetch();else void quote.refetch();}}/>
    <div className="rb-review-layout">
     <div className="rb-review-content">
      <section className="rb-review-card">
       <div className="rb-review-card-head"><h4>Guest & stay</h4><button type="button" className="btn-inline" disabled={locked} onClick={()=>setChecked(null)}>Edit details</button></div>
       <div className="rb-guest-line"><span className="rb-review-symbol"><UserPlus size={19} aria-hidden="true"/></span><div><small>Guest</small><strong>{guest?.firstName} {guest?.lastName}</strong></div></div>
       <div className="rb-stay-dates"><div><small>Check-in</small><strong>{readableDate(selection.checkIn)}</strong></div><div className="rb-stay-duration"><CalendarDays size={16} aria-hidden="true"/><span>{nights} {nights===1?'night':'nights'}</span></div><div><small>Check-out</small><strong>{readableDate(selection.checkOut)}</strong></div></div>
       <div className="rb-review-room"><BedDouble size={19} aria-hidden="true"/><div><small>Room type</small><strong>{types.data?.data.find(t=>t.id===selection.roomTypeId)?.name??'—'}</strong><small>{rate?.name??'Selected rate'}{suggestedRoom&&suggestedRoom.roomTypeId===selection.roomTypeId?' · Preferred room '+suggestedRoom.number:''}</small></div></div>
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
    {(dynamicBookingEnabled?dynamicQuote.isSuccess:quote.isSuccess)&&<section className="rb-review-card rb-review-tax" aria-label="Estimated tax breakdown">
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
    {availability.isSuccess&&!availability.data.data.canBook&&<p className="rb-unavailable" role="alert">No rooms are available for every night of this stay. Change the dates or room type.</p>}
     </div>
     <aside className="rb-review-confirm" aria-label="Booking charges and confirmation">
      <h4>Booking summary</h4>
      <div className="rb-summary-row"><span>Stay duration</span><strong>{nights} {nights===1?'night':'nights'}</strong></div>
      <div className="rb-summary-row"><span>Room subtotal</span><strong>{subtotal}</strong></div>
      {taxPreview?.status==='available'&&<div className="rb-summary-row"><span>{grossReviewed?'Reviewed tax':'Tax estimate (preview)'}</span><strong>{displayMoney(taxPreview.taxMinor,taxPreview.currency)}</strong></div>}
      <div className="rb-review-grand"><small>{grossReviewed?'Reviewed gross room charges':'Room subtotal'}</small><strong>{grossReviewed&&taxPreview?.status==='available'?displayMoney(taxPreview.totalMinor,taxPreview.currency):subtotal}</strong><span>{grossReviewed?'Reviewed charges will be recorded in the folio.':'Tax previews are not added to booked charges.'}</span></div>
      {dynamicBookingEnabled&&reviewed&&<label className="stay-confirm-check rb-review-check"><input type="checkbox" disabled={locked||dynamicQuote.isFetching} checked={acceptedToken===reviewed.quoteToken} onChange={event=>setAcceptedToken(event.target.checked?reviewed.quoteToken:'')}/> <span>I reviewed the nightly prices and booking terms.</span></label>}
      <div className="rb-review-actions"><button type="button" className="btn-primary rb-main-action" disabled={!ready} onClick={submit}>{busy?'Creating booking…':'Confirm booking'} <ArrowRight size={16}/></button><button type="button" className="btn-inline" disabled={locked} onClick={()=>setChecked(null)}><ArrowLeft size={15}/> Edit details</button></div>
      <p className="rb-confirm-hint" role="status">{confirmHint}</p>
      <p className="rb-review-footnote"><ShieldCheck size={17}/> Room assignment, identity checks and payments happen separately. {dynamicBookingEnabled?'The server revalidates the reviewed price and terms before saving.':'The quote is provisional.'}</p>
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
    <p>Next, assign a physical room and complete the arrival process.</p>
    <div className="rb-complete-actions">
     <Link className="btn-primary" to="/reservations" search={{booking:result.id,...(suggestedRoom&&result.roomTypeId===suggestedRoom.roomTypeId?{room:suggestedRoom.id,roomNumber:suggestedRoom.number}:{})}}>Manage booking · Assign room <ArrowRight size={16}/></Link>
     <button type="button" className="btn-inline" onClick={reset}>New booking</button>
    </div>
   </section>}
  </>}
  {showQuickGuest&&canRegisterGuest&&canBook&&<QuickGuestDialog key={hotelId} onClose={()=>setShowQuickGuest(false)}
   onCreated={newGuest=>{setShowQuickGuest(false);setCreatedGuest(newGuest);edit('guestId',newGuest.id);}}/>}
 </section>;
}
