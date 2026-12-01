import {useState,useRef,type FormEvent} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Search,Lock,Calculator,Save} from 'lucide-react';
import {getPreviewCatalog,setPreviewRate,searchPreview,getPreviewQuote,type PreviewSearch,type PreviewAvailability,type PreviewQuote,type PreviewCatalog} from '../api/onlineBookingPreview';
import {ApiError} from '../api/http';
import './PublicHotelProfilePanel.css';
import './OnlineBookingPreviewPanel.css';

const key=(hotelId:string)=>['online-booking-preview',hotelId];
const errorText=(e:unknown)=>e instanceof ApiError&&e.fieldErrors?Object.values(e.fieldErrors).flat().join(' '):e instanceof Error?e.message:'Could not complete the preview.';
const localDay=(zone:string)=>new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
const nextDay=(day:string)=>new Date(Date.parse(day+'T00:00:00Z')+86400000).toISOString().slice(0,10);
export function OnlineBookingPreviewPanel({hotelId}:{hotelId:string}){
 const q=useQuery({queryKey:key(hotelId),queryFn:()=>getPreviewCatalog(hotelId),retry:false,refetchOnWindowFocus:false});
 return <section className="hotel-settings-profile public-profile obp-panel">
  <div className="hotel-settings-profile-heading"><div><h3><Calculator size={19}/> Booking preview</h3><p>Test the real availability and pricing engine before launching a website.</p></div></div>
  <div className="pp-status"><strong><Lock size={15}/> Preview only</strong><p>No booking, payment or inventory hold will be created.</p></div>
  {q.isPending&&<p role="status">Loading website rates…</p>}
  {q.isError&&<p role="alert">{errorText(q.error)} <button className="btn-inline" type="button" onClick={()=>void q.refetch()}>Retry</button></p>}
  {q.data&&<Preview key={hotelId} catalog={q.data}/>}
 </section>;
}
function Preview({catalog}:{catalog:PreviewCatalog}){
 const client=useQueryClient();
 const hotelId=catalog.hotelId;
 const [type,setType]=useState(catalog.types[0]?.id??'');
 const selected=catalog.types.find(r=>r.id===type);
 const [rate,setRate]=useState(selected?.ratePlanId??'');
 const [input,setInput]=useState<PreviewSearch>(()=>{const day=localDay(catalog.profile.timeZone);return {checkIn:day,checkOut:nextDay(day),adults:2,children:0};});
 const [availability,setAvailability]=useState<PreviewAvailability|null>(null);
 const [room,setRoom]=useState('');
 const [choice,setChoice]=useState<'hotel'|'online'>(catalog.policy.paymentMode==='online_required'?'online':'hotel');
 const [quote,setQuote]=useState<PreviewQuote|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const running=useRef(false);
 function clear(){setAvailability(null);setRoom('');setQuote(null);setError('');setNotice('');}
 function edit<K extends keyof PreviewSearch>(field:K,value:PreviewSearch[K]){setInput(prev=>({...prev,[field]:value}));clear();}
 async function run(action:()=>Promise<void>){if(running.current)return;running.current=true;setBusy(true);setError('');setNotice('');try{await action();}catch(e){setError(errorText(e));}finally{running.current=false;setBusy(false);}}
 async function saveRate(){await run(async()=>{const data=await setPreviewRate(hotelId,type,rate||null);client.setQueryData(key(hotelId),data);clear();setNotice('Website rate saved.');});}
 async function search(e:FormEvent){e.preventDefault();clear();await run(async()=>{const data=await searchPreview(hotelId,input);setAvailability(data);setRoom(data.rooms.find(r=>r.available)?.roomTypeId??'');});}
 async function price(){setQuote(null);await run(async()=>setQuote(await getPreviewQuote(hotelId,{...input,roomTypeId:room,paymentChoice:choice})));}
 const money=(n:number)=>new Intl.NumberFormat('en-PH',{style:'currency',currency:quote?.currency??catalog.profile.currency}).format(n/100);
 return <div className="pp-form">
  <section className="obp-section pp-fields"><h4>1. Select website rates</h4><small>Only the explicitly selected active rate is eligible. Other staff or corporate rates are not published.</small>
   {!catalog.types.length?<p>Add a room type and rate plan first.</p>:<>
   <div className="pp-grid"><label>Room type<select className="wizard-input" value={type} disabled={busy} onChange={e=>{setType(e.target.value);setRate(catalog.types.find(r=>r.id===e.target.value)?.ratePlanId??'');clear();}}>{catalog.types.map(r=><option key={r.id} value={r.id}>{r.name}{r.visible?'':' (hidden)'}</option>)}</select></label>
   <label>Website rate plan<select className="wizard-input" value={rate} disabled={busy} onChange={e=>setRate(e.target.value)}><option value="">Not published</option>{selected?.rates.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label></div>
   <button className="btn-inline" type="button" disabled={busy||!selected||rate===(selected.ratePlanId??'')} onClick={()=>void saveRate()}><Save size={15}/> Save website rate</button>
   {selected&&!selected.visible&&<small>Mark this room visible in Room listings before searching.</small>}</>}
  </section>
  <form className="obp-section pp-fields" onSubmit={e=>void search(e)}><h4>2. Search availability</h4>
   <div className="pp-grid">
    <label>Check-in<input type="date" className="wizard-input" required min={localDay(catalog.profile.timeZone)} value={input.checkIn} disabled={busy} onChange={e=>edit('checkIn',e.target.value)}/></label>
    <label>Check-out<input type="date" className="wizard-input" required min={input.checkIn?nextDay(input.checkIn):undefined} value={input.checkOut} disabled={busy} onChange={e=>edit('checkOut',e.target.value)}/></label>
    <label>Adults<input type="number" className="wizard-input" required min={1} max={65535} value={Number.isFinite(input.adults)?input.adults:''} disabled={busy} onChange={e=>edit('adults',e.target.valueAsNumber)}/></label>
    <label>Children<input type="number" className="wizard-input" required min={0} max={65535} value={Number.isFinite(input.children)?input.children:''} disabled={busy} onChange={e=>edit('children',e.target.valueAsNumber)}/></label>
   </div>
   <button type="submit" className="btn-primary" disabled={busy}><Search size={16}/> Search rooms</button>
  </form>
  {availability&&<section className="obp-section pp-fields"><h4>3. Select an available room</h4>
   {availability.rooms.length===0&&<p>No eligible published room types. Check room visibility, occupancy and website rates.</p>}
   {availability.rooms.map(r=><label className="pp-ready" key={r.roomTypeId}><input type="radio" name="preview-room" disabled={!r.available||busy} checked={room===r.roomTypeId} onChange={()=>{setRoom(r.roomTypeId);setQuote(null);}}/><span><strong>{r.name}</strong><small>{r.available?'Available':'Unavailable'}</small></span></label>)}
   {room&&<><label>Payment choice<select className="wizard-input" disabled={busy} value={choice} onChange={e=>{setChoice(e.target.value as 'hotel'|'online');setQuote(null);}}>
    {catalog.policy.paymentMode!=='online_required'&&<option value="hotel">Pay at hotel</option>}
    {catalog.policy.paymentMode!=='pay_at_hotel'&&<option value="online">Online advance</option>}</select></label>
    <button type="button" className="btn-primary" disabled={busy} onClick={()=>void price()}>Calculate quote</button></>}
  </section>}
  {quote&&<section className="obp-section"><h4>{quote.roomName} · {quote.nights.length} night(s)</h4>
   <small>Quote expires {new Date(quote.expiresAt).toLocaleString('en-PH',{timeZone:catalog.profile.timeZone})}. No inventory held.</small>
   <div className="obp-night-list">{quote.nights.map(n=><div key={n.date}><span>{n.date}</span><strong>{money(n.totalMinor)}</strong></div>)}</div>
   <dl className="obp-totals">{[['Room charges before tax',quote.roomBaseMinor],['Tax',quote.taxMinor],['Total room charges',quote.roomTotalMinor],['Online advance',quote.advanceMinor],['Remaining room balance',quote.remainingRoomMinor],['Refundable security deposit',quote.securityDepositMinor],['Due at hotel',quote.dueAtHotelMinor]].map(([label,amount])=><div key={label}><dt>{label}</dt><dd>{money(Number(amount))}</dd></div>)}</dl>
   <small>Channel policy revision {quote.policyRevision} · Rate policy version {quote.ratePolicyVersion}. This is not a payment request or final booking.</small>
  </section>}
  {busy&&<p role="status">Working…</p>}{error&&<p role="alert" className="auth-error">{error}</p>}{notice&&<p role="status">{notice}</p>}
 </div>;
}
