import {useEffect,useRef,useState,type FormEvent} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {ShieldAlert,LogIn,LogOut,X} from 'lucide-react';
import {requestJson,ApiError,isCookieAuth} from '../api/http';
import {clearSession,setSessionToken} from '../api/session';
import type {PlatformHotel} from '../api/platformHotels';
import {useHotelAuth} from './AuthProvider';
import './PlatformImpersonationPanel.css';

type SupportUser={id:string;name:string;email:string;role:string};
type SupportRecord={id:string;actor_id:number;target_user_id:number;hotel_id:number;reason:string;started_at:string;expires_at:string;ended_at:string|null;end_reason:string|null};

function switchIdentity(path:string,token?:string){
 clearSession();
 if(token)setSessionToken(token);
 if(isCookieAuth()){try{localStorage.setItem('foh.support.identity',String(Date.now()));}catch{/* Browser storage may be unavailable. */}}
 window.location.replace(path);
}
type IdentityExchange={data:{authMode:'cookie'|'bearer';token?:string}};
function exchangedToken(response:IdentityExchange){
 if(!isCookieAuth()&&(response.data.authMode!=='bearer'||!response.data.token))throw new Error('Missing support session token.');
 return response.data.token;
}

export function PlatformImpersonationPanel({hotel,onClose}:{hotel:PlatformHotel;onClose:()=>void}){
 const client=useQueryClient();
 const [search,setSearch]=useState(''),[selected,setSelected]=useState<SupportUser|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState('');
 const submitting=useRef(false);
 const query=useQuery({queryKey:['platform-support-users',hotel.id],queryFn:({signal})=>requestJson<{data:SupportUser[]}>('/platform/hotels/'+hotel.id+'/impersonation-users',{signal}),retry:false,gcTime:0});
 const matches=query.data?.data.filter(u=>(u.name+' '+u.email+' '+u.role).toLowerCase().includes(search.trim().toLowerCase()))??[];
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(!selected||submitting.current)return;
  const fields=new FormData(e.currentTarget);
  submitting.current=true;setBusy(true);setError('');
  try{
   await client.cancelQueries();
   const result=await requestJson<IdentityExchange>('/platform/impersonation/start',{method:'POST',body:{hotelId:hotel.id,userId:selected.id,reason:String(fields.get('reason')??'').trim(),password:String(fields.get('password')??'')}});
   client.clear();switchIdentity('/',exchangedToken(result));
  }catch(failure){
   setError(failure instanceof ApiError&&failure.status===422?'Check your administrator password and support reason.':'Support session could not be confirmed. Refresh before retrying.');
  }finally{submitting.current=false;setBusy(false);}
 }
 return <section className="panel platform-support-panel" aria-label="Impersonate hotel staff">
  <div className="panel-title"><div><h2><ShieldAlert size={19}/> Login as user</h2><p>{hotel.name} · Read-only support access</p></div><button className="icon-btn" aria-label="Close support panel" disabled={busy} onClick={onClose}><X size={18}/></button></div>
  {!selected?<><label>Search staff<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Name, email or role"/></label>
   {query.isPending?<p role="status">Loading staff…</p>:query.isError?<p role="alert">Staff list unavailable.</p>:!matches.length?<p>No eligible staff found.</p>:<div className="platform-support-list">{matches.map(u=><div key={u.id} className="platform-support-person"><div><strong>{u.name}</strong><small>{u.email} · {u.role.replaceAll('_',' ')}</small></div><button type="button" className="btn-inline" onClick={()=>{setSelected(u);setError('');}}><LogIn size={15}/> Login as</button></div>)}</div>}</>:
   <form onSubmit={e=>void submit(e)}><fieldset disabled={busy}><p><strong>{selected.name}</strong> · {selected.role.replaceAll('_',' ')}</p><p>For authorized support only. You will have read-only access for 30 minutes. Private messages and push registration are restricted.</p><label>Support reason<textarea name="reason" required minLength={5} maxLength={500} placeholder="Support ticket or issue being investigated"/></label><label>Your Super Admin password<input name="password" type="password" autoComplete="current-password" required maxLength={72}/></label>{error&&<p className="platform-error" role="alert">{error}</p>}<div className="platform-support-actions"><button type="button" className="btn-inline" onClick={()=>{setSelected(null);setError('');}}>Back</button><button type="submit" className="btn-primary">{busy?'Starting…':'Start support session'}</button></div></fieldset></form>}
 </section>;
}

export function PlatformImpersonationHistory(){
 const [page,setPage]=useState(1);
 const query=useQuery({queryKey:['platform-support-history',page],queryFn:({signal})=>requestJson<{data:SupportRecord[];current_page:number;last_page:number}>('/platform/impersonation/history',{params:{page},signal}),retry:false,gcTime:0});
 return <section className="panel platform-support-panel"><h2>Impersonation history</h2>
 {query.isPending?<p role="status">Loading history…</p>:query.isError?<p role="alert">History unavailable.</p>:!query.data?.data.length?<p>No support sessions recorded.</p>:<div className="platform-support-list">{query.data.data.map(row=><div className="platform-support-person" key={row.id}><div><strong>Operator #{row.actor_id} → staff #{row.target_user_id}</strong><small>Hotel #{row.hotel_id} · {row.started_at}</small><p>{row.reason}</p></div><small>{row.end_reason??(Date.parse(row.expires_at)<=Date.now()?'Expired':'Active')}</small></div>)}</div>}
 {query.data&&<div className="platform-support-actions"><button className="btn-inline" disabled={page<=1} onClick={()=>setPage(p=>p-1)}>Previous</button><span>Page {page}</span><button className="btn-inline" disabled={page>=query.data.last_page} onClick={()=>setPage(p=>p+1)}>Next</button></div>}
 </section>;
}

export function ImpersonationBanner(){
 const {user,hotelId}=useHotelAuth();
 const client=useQueryClient();
 const [now,setNow]=useState(Date.now),[busy,setBusy]=useState(false),[error,setError]=useState(''),[confirmExit,setConfirmExit]=useState(false);
 const session=user?.impersonation;
 useEffect(()=>{
  if(!session)return;
  const timer=window.setInterval(()=>setNow(Date.now()),1000);
  return ()=>window.clearInterval(timer);
 },[session?.id]);
 if(!session)return null;
 const remaining=Math.max(0,Math.ceil((Date.parse(session.expiresAt)-now)/60000));
 const hotel=user?.hotels.find(h=>h.id===hotelId);
 async function stop(password?:string){
  setBusy(true);setError('');
  try{await client.cancelQueries();const result=await requestJson<IdentityExchange>('/auth/impersonation/stop',{method:'POST',...(password?{body:{password}}:{})});client.clear();switchIdentity('/super-admin',exchangedToken(result));}
  catch(failure){if(failure instanceof ApiError&&failure.status===401){client.clear();switchIdentity('/');return;}setError('Unable to exit safely. Reload or sign out.');setBusy(false);}
 }
 return <aside className="support-session-banner" aria-label="Impersonation mode"><ShieldAlert size={19}/><div><strong>Impersonation · Read-only</strong><span>{user?.name} · {hotel?.name} · {remaining} min left</span>{error&&<span role="alert">{error}</span>}</div><button type="button" disabled={busy} onClick={()=>{if(session.authMode==='bearer'||!isCookieAuth()){setConfirmExit(true);setError('');}else void stop();}}><LogOut size={16}/> {busy?'Exiting…':'Exit impersonation'}</button>{confirmExit&&<form className="support-exit-form" onSubmit={e=>{e.preventDefault();const fields=new FormData(e.currentTarget);void stop(String(fields.get('password')??''));}}><label>Super Admin password<input type="password" name="password" autoComplete="current-password" required maxLength={72} disabled={busy}/></label><button type="submit" disabled={busy}>{busy?'Restoring…':'Restore Super Admin'}</button><button type="button" disabled={busy} onClick={()=>{setConfirmExit(false);setError('');}}>Cancel</button></form>}</aside>;
}
