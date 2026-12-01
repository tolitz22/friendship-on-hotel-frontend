import {useState,type FormEvent} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Globe,Save,RefreshCw} from 'lucide-react';
import {getPublicProfile,savePublicProfile,suggestHotelSlug,publicProfileInputSchema,type PublicHotelProfile,type PublicProfileInput} from '../api/publicHotelProfile';
import {ApiError} from '../api/http';
import './PublicHotelProfilePanel.css';

const key=(hotelId:string)=>['hotel-public-profile',hotelId];
const nullable=(value:string|null)=>value?.trim()||null;
function draftFrom(profile:PublicHotelProfile):PublicProfileInput{
 const {hotelId: _hotelId,publicAccessEnabled: _publicAccessEnabled,...input}=profile;
 return input;
}

export function PublicHotelProfilePanel({hotelId,internalName}:{hotelId:string;internalName:string}){
 const query=useQuery({queryKey:key(hotelId),queryFn:()=>getPublicProfile(hotelId),retry:false,refetchOnWindowFocus:false,refetchOnReconnect:false});
 return <section className="hotel-settings-profile public-profile" aria-labelledby="public-profile-title">
  <div className="hotel-settings-profile-heading"><div><h3 id="public-profile-title"><Globe size={19}/> Website profile</h3><p>Prepare what guests will see on your future hotel website.</p></div></div>
  {query.isPending&&<p role="status">Loading website profile…</p>}
  {query.isError&&<p role="alert">Could not load the profile. <button className="btn-inline" type="button" onClick={()=>void query.refetch()}>Retry</button></p>}
  {query.data&&<PublicProfileEditor key={hotelId+':'+query.data.revision} profile={query.data} internalName={internalName} reload={async()=>{await query.refetch();}}/>}
 </section>;
}

function PublicProfileEditor({profile,internalName,reload}:{profile:PublicHotelProfile;internalName:string;reload:()=>Promise<void>}){
 const client=useQueryClient();
 const [draft,setDraft]=useState(()=>draftFrom(profile));
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [conflict,setConflict]=useState(false);
 const edit=<K extends keyof PublicProfileInput,>(field:K,value:PublicProfileInput[K])=>{setDraft(prev=>({...prev,[field]:value}));setNotice('');setError('');};
 const changed=JSON.stringify(draft)!==JSON.stringify(draftFrom(profile));
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(busy||conflict||!changed)return;
  const payload={...draft,slug:nullable(draft.slug),publicName:nullable(draft.publicName),description:nullable(draft.description),
   address:nullable(draft.address),contactEmail:nullable(draft.contactEmail),contactPhone:nullable(draft.contactPhone)};
  const validation=publicProfileInputSchema.safeParse(payload);
  if(!validation.success){setError('Check '+validation.error.issues.map(issue=>issue.path.join(' ')).join(', ')+'.');return;}
  if(payload.publicationReady&&(!payload.slug||!payload.publicName||!payload.description||!payload.address||(!payload.contactEmail&&!payload.contactPhone))){
   setError('Complete the slug, name, description, address and at least one public contact method before marking ready.');return;
  }
  setBusy(true);setError('');setNotice('');
  try{
   const updated=await savePublicProfile(profile.hotelId,validation.data);
   client.setQueryData(key(profile.hotelId),updated);
  }catch(cause){
   if(cause instanceof ApiError&&cause.status===409)setConflict(true);
   setError(cause instanceof ApiError&&cause.fieldErrors?Object.values(cause.fieldErrors).flat().join(' '):cause instanceof Error?cause.message:'Unable to save the website profile.');
  }finally{setBusy(false);}
 }
 return <>
  <div className="pp-status"><div><strong>{profile.publicAccessEnabled?'Public access enabled':profile.publicationReady?'Ready for publication':'Draft'}</strong><p>{profile.publicAccessEnabled?'The profile is accessible to guests.':'Public access is disabled. Saving this profile will not publish your website or accept bookings.'}</p></div></div>
  {profile.revision>0&&<p className="pp-saved">Saved profile · revision {profile.revision}</p>}
  <form onSubmit={event=>void save(event)} className="pp-form">
   <fieldset disabled={busy} className="pp-fields">
    <div className="pp-grid">
     <label>Public hotel name<input className="wizard-input" maxLength={120} value={draft.publicName??''} onChange={e=>edit('publicName',e.target.value)} placeholder={internalName}/></label>
     <label>Website slug<div className="pp-slug"><input className="wizard-input" maxLength={80} value={draft.slug??''} onChange={e=>edit('slug',e.target.value.toLowerCase())} placeholder="your-hotel"/><button type="button" className="btn-inline" onClick={()=>edit('slug',suggestHotelSlug(draft.publicName||internalName))}>Suggest</button></div><small>Future booking path: /hotels/{draft.slug||'your-hotel'}</small></label>
    </div>
    <label>About the hotel<textarea className="wizard-input" rows={5} maxLength={5000} value={draft.description??''} onChange={e=>edit('description',e.target.value)} placeholder="Describe your property, location and guest experience."/><small>{(draft.description??'').length}/5000 characters</small></label>
    <label>Public address<input className="wizard-input" maxLength={300} value={draft.address??''} onChange={e=>edit('address',e.target.value)} placeholder="Address shown to guests"/></label>
    <div className="pp-grid">
     <label>Public email<input className="wizard-input" type="email" maxLength={255} value={draft.contactEmail??''} onChange={e=>edit('contactEmail',e.target.value)} placeholder="reservations@example.com"/></label>
     <label>Public phone<input className="wizard-input" type="tel" maxLength={40} value={draft.contactPhone??''} onChange={e=>edit('contactPhone',e.target.value)}/></label>
    </div>
    <small>Only enter contact information intended for guests. Internal hotel contacts are not copied automatically.</small>
    <div className="pp-grid">
     <label>Standard check-in time<input className="wizard-input" type="time" required value={draft.checkInTime} onChange={e=>edit('checkInTime',e.target.value)}/></label>
     <label>Standard check-out time<input className="wizard-input" type="time" required value={draft.checkOutTime} onChange={e=>edit('checkOutTime',e.target.value)}/></label>
    </div>
    <small>Local hotel time. These are guest-facing information, not operational enforcement rules. The existing hotel logo can be managed in General.</small>
    <label className="pp-ready"><input type="checkbox" checked={draft.publicationReady} onChange={e=>edit('publicationReady',e.target.checked)}/><span><strong>Mark profile ready for publication</strong><small>Does not enable the website or online booking.</small></span></label>
   </fieldset>
   {error&&<p role="alert" className="auth-error">{error}</p>}
   {notice&&<p role="status">{notice}</p>}
   <div className="hotel-settings-form-actions">
    {conflict?<button type="button" className="btn-inline" disabled={busy} onClick={async()=>{setBusy(true);try{await reload();}finally{setBusy(false);}}}><RefreshCw size={16}/> Reload saved profile</button>:<>
    <button type="button" className="btn-inline" disabled={busy||!changed} onClick={()=>{setDraft(draftFrom(profile));setError('');setNotice('Changes discarded.');}}>Discard changes</button>
    <button type="submit" className="btn-primary" disabled={busy||!changed}><Save size={16}/>{busy?'Saving…':'Save website profile'}</button></>}
   </div>
  </form>
 </>;
}
