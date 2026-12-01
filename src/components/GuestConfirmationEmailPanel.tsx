import {useState,useRef,type FormEvent} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Mail,RefreshCw,Save} from 'lucide-react';
import {getGuestEmails,saveGuestEmailSettings,type GuestEmailSettings,type GuestEmailDelivery} from '../api/guestConfirmationEmails';
import './PublicHotelProfilePanel.css';
import './OnlineBookingPaymentsPanel.css';
const labels:Record<GuestEmailDelivery['status'],string>={queued:'Queued',retry:'Retry scheduled',sending:'Sending',submitted:'Submitted to mail server',uncertain:'Needs review',suppressed:'Not sent',expired:'Expired'};
export function GuestConfirmationEmailPanel({hotelId}:{hotelId:string}){
 const client=useQueryClient(),key=['guest-confirmation-emails',hotelId];
 const q=useQuery({queryKey:key,queryFn:()=>getGuestEmails(hotelId),retry:false,refetchInterval:30000});
 const [history,setHistory]=useState(false);
 const d=q.data;
 return <section className="hotel-settings-profile public-profile ob-panel" aria-labelledby="guest-confirmation-title">
 <div className="hotel-settings-profile-heading"><div><h3 id="guest-confirmation-title"><Mail size={19}/> Guest confirmation emails</h3><p>Send a branded confirmation after an online booking is confirmed.</p></div><button className="btn-inline" type="button" disabled={q.isFetching} onClick={()=>void q.refetch()}><RefreshCw size={16}/> Refresh</button></div>
 {q.isPending&&<p role="status">Loading email settings…</p>}{q.isError&&<p role="alert">{q.error.message}</p>}
 {d&&<><EmailEditor key={hotelId+':'+d.settings.revision} saved={d.settings} onSave={async()=>{await client.invalidateQueries({queryKey:key});}}/>
 <div className="ob-section"><button type="button" className="btn-inline" aria-expanded={history} onClick={()=>setHistory(!history)}>{history?'Hide delivery history':'Show delivery history'} ({d.deliveries.length})</button>
 {history&&<div className="oh-list">{d.deliveries.length===0&&<p>No confirmation emails queued yet.</p>}{d.deliveries.map(r=><article className="obpay-row" key={r.id}><div className="obpay-head"><div><strong>{r.reference}</strong><small>{r.createdAt}</small></div><span className="oh-status">{labels[r.status]}</span></div>{r.outcome&&<small>{r.outcome.replaceAll('_',' ')}</small>}{r.submittedAt&&<small>Submitted {r.submittedAt}</small>}{r.status==='uncertain'&&<small>Check the mail provider before contacting the guest again. Automatic resend is disabled.</small>}</article>)}</div>}
 <small>Latest 100 records. Submitted does not guarantee inbox delivery.</small></div></>}
 </section>;
}
function EmailEditor({saved,onSave}:{saved:GuestEmailSettings;onSave:()=>Promise<void>}){
 const [enabled,setEnabled]=useState(saved.confirmationEmailEnabled),[instructions,setInstructions]=useState(saved.arrivalInstructions),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const lock=useRef(false),changed=enabled!==saved.confirmationEmailEnabled||instructions!==saved.arrivalInstructions;
 async function submit(e:FormEvent){e.preventDefault();if(lock.current||!changed)return;lock.current=true;setBusy(true);setError('');try{await saveGuestEmailSettings(saved.hotelId,{revision:saved.revision,confirmationEmailEnabled:enabled,arrivalInstructions:instructions.trim()});await onSave();}catch(e){setError(e instanceof Error?e.message:'Unable to save email settings.');}finally{lock.current=false;setBusy(false);}}
 return <><div className="pp-status"><strong>{!saved.deliveryEnabled?'Delivery not released':!saved.transportReady?'Mail transport not configured':'Mail configuration available'}</strong><p>Delivery also requires the hotel preference below. Configure sender and SMTP on the backend; no mail credentials are stored in the portal.</p></div><form className="pp-form" onSubmit={submit}><fieldset className="pp-fields" disabled={busy}><label className="pp-ready"><input type="checkbox" checked={enabled} onChange={e=>setEnabled(e.target.checked)}/><span><strong>Send guest booking confirmations</strong><small>Applies to newly confirmed website bookings only. Pending requests and expired holds do not trigger email.</small></span></label><label>Arrival instructions<textarea className="wizard-input" rows={4} maxLength={1200} value={instructions} onChange={e=>setInstructions(e.target.value)} placeholder="Example: Present your booking reference and valid ID at the front desk."/><small>{instructions.length}/1200 · Hotel name, address, contact details, stay dates and original payment summary are included automatically.</small></label></fieldset>{error&&<p role="alert" className="auth-error">{error}</p>}<div className="hotel-settings-form-actions"><button type="button" className="btn-inline" disabled={busy||!changed} onClick={()=>{setEnabled(saved.confirmationEmailEnabled);setInstructions(saved.arrivalInstructions);}}>Discard changes</button><button className="btn-primary" type="submit" disabled={busy||!changed}><Save size={16}/>{busy?'Saving…':'Save email settings'}</button></div></form></>;
}
