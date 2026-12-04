import './HotelSettings.css';
import {WebsiteSettings} from '../components/WebsiteSettings';
import {initialSettingsSection,visibleSettingsGroups,websiteSectionFor,type SettingsSection} from '../features/settings/settingsNavigation';
import {prepareHotelLogo,saveHotelLogo,useHotelLogo} from '../api/hotelLogo';
import {useEffect,useState,type FormEvent} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {Link,useSearch} from '@tanstack/react-router';
import {Building2,BedDouble,Plus,Save,X,Pencil,CalendarClock,Users,ReceiptText,ArrowRight} from 'lucide-react';
import {useLiveCatalogSummary,useLiveProperty,useLiveRoomTypes} from '../api/liveCatalogQueries';
import {CatalogCreateDialog,type CatalogCreateMode} from '../components/CatalogCreateDialog';
import {CatalogEditDialog} from '../components/CatalogEditDialog';
import {RoomTypePhoto} from '../components/RoomTypePhoto';
import {updateLiveProperty,type LiveRoomType,type UpdateHotelProfileInput} from '../api/liveCatalog';
import {useHotelAuth} from '../components/AuthProvider';
import {Heading,Panel} from '../components/ui';
import {RateBookingPolicyManager} from '../components/RateBookingPolicyManager';
import {SeasonalRateManager} from '../components/SeasonalRateManager';
import {QueryFeedback} from '../components/QueryFeedback';

const hotelProfile=(hotel:{name:string;address:string|null;contactEmail:string|null;contactPhone:string|null;requireIndependentPaymentReview?:boolean}):UpdateHotelProfileInput=>({
 name:hotel.name,address:hotel.address??'',contactEmail:hotel.contactEmail??'',contactPhone:hotel.contactPhone??'',
 requireIndependentPaymentReview:hotel.requireIndependentPaymentReview??true,
});
const normalizeProfile=(draft:UpdateHotelProfileInput):UpdateHotelProfileInput=>({
 name:draft.name.trim(),address:draft.address?.trim()||null,
 contactEmail:draft.contactEmail?.trim()||null,contactPhone:draft.contactPhone?.trim()||null,
 requireIndependentPaymentReview:draft.requireIndependentPaymentReview??true,
});
export function LiveSettings(){
 const {hotelId,user}=useHotelAuth();
 const {request:websiteRequest,hotel:requestedHotel,section:requestedSection}=useSearch({from:'/settings'});
 const focusedRequest=requestedHotel===hotelId?websiteRequest:undefined;
 const focusedCancellation=focusedRequest&&requestedSection==='cancellations'?focusedRequest:undefined;
 const queryClient=useQueryClient();
 const [chosenSection,setSection]=useState<SettingsSection>(()=>initialSettingsSection(focusedRequest,focusedCancellation));
 const membership=user?.hotels.find(h=>h.id===hotelId);
 const admin=membership?.role==='admin';
 const may=(key:string)=>admin||membership?.permissions?.includes(key)===true;
 const canEditProfile=may('settings.general_edit'),canBrand=may('settings.branding'),canCatalog=may('rooms.catalog_manage');
 const groups=visibleSettingsGroups(admin,membership?.permissions);
 const sections=groups.flatMap(group=>group.items.map(item=>item.id));
 const section=sections.includes(chosenSection)?chosenSection:sections[0]??'general';
 const websiteSection=websiteSectionFor(section);
 const tab=websiteSection?'website':section;
 const [editingProfile,setEditingProfile]=useState(false);
 const [profile,setProfile]=useState<UpdateHotelProfileInput|null>(null);
 const [saving,setSaving]=useState(false);
 const [profileError,setProfileError]=useState('');
 const [profileNotice,setProfileNotice]=useState('');
 const [createMode,setCreateMode]=useState<CatalogCreateMode|null>(null);
 const [editingType,setEditingType]=useState<LiveRoomType|null>(null);
 useEffect(()=>{setSection(initialSettingsSection(focusedRequest,focusedCancellation));setCreateMode(null);setEditingType(null);setEditingProfile(false);setProfile(null);setProfileError('');setProfileNotice('');},[hotelId,focusedRequest,focusedCancellation]);
 const roomTypes=useLiveRoomTypes();
 const property=useLiveProperty();
 const catalog=useLiveCatalogSummary();
 const hotel=property.data?.data;
 const data=catalog.data?.data;
 const startEditing=()=>{
  if(!hotel||!canEditProfile)return;
  setProfile(hotelProfile(hotel));setProfileError('');setProfileNotice('');setEditingProfile(true);
 };
 const cancelEditing=()=>{if(saving)return;setEditingProfile(false);setProfile(null);setProfileError('');};
 const changed=!!profile&&!!hotel&&JSON.stringify(normalizeProfile(profile))!==JSON.stringify(normalizeProfile(hotelProfile(hotel)));
 async function saveProfile(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  if(!canEditProfile||!hotelId||!profile||saving||!changed)return;
  const payload=normalizeProfile(profile);
  if(!admin)delete payload.requireIndependentPaymentReview;
  if(payload.name.length<2||payload.name.length>120){
   setProfileError('Hotel name must contain 2–120 characters.');return;
  }
  if((payload.address?.length??0)>300||(payload.contactEmail?.length??0)>255||(payload.contactPhone?.length??0)>40){
   setProfileError('Check the maximum length of the property information.');return;
  }
  const currentHotel=hotelId;
  setSaving(true);setProfileError('');setProfileNotice('');
  try{
   await updateLiveProperty(payload);
   if(currentHotel!==hotelId)return;
   await Promise.all([
    queryClient.invalidateQueries({queryKey:['live-property',currentHotel]}),
    queryClient.invalidateQueries({queryKey:['live-catalog',currentHotel]}),
    queryClient.invalidateQueries({queryKey:['live','folio-ledger',currentHotel]}),
    queryClient.invalidateQueries({queryKey:['live','settlement-statement',currentHotel]}),
   ]);
   setEditingProfile(false);setProfile(null);
   setProfileNotice('Hotel details saved successfully.');
  }catch(cause){
   if(currentHotel===hotelId)setProfileError(cause instanceof Error?cause.message:'Could not save hotel details.');
  }finally{setSaving(false);}
 }
 if(!sections.length)return <Heading title="Hotel settings" description="You do not have access to hotel settings."/>;
 return <div className="hotel-settings-workspace">
 <aside className="hs-sidebar" aria-label="Hotel settings navigation">
  <div className="hs-sidebar-title"><strong>Settings</strong><small>{hotel?.name??'Hotel workspace'}</small></div>
  <nav className="hs-sidebar-nav" aria-label="Hotel settings sections">
   {groups.map(group=><div className="hs-nav-group" key={group.label}><p>{group.label}</p>{group.items.map(item=><button type="button" key={item.id} aria-current={section===item.id?'page':undefined} onClick={()=>setSection(item.id)}>{item.label}</button>)}</div>)}
  </nav>
  <label className="hs-mobile-selector">Settings section<select value={section} onChange={event=>setSection(event.target.value as SettingsSection)}>{groups.map(group=><optgroup label={group.label} key={group.label}>{group.items.map(item=><option key={item.id} value={item.id}>{item.label}</option>)}</optgroup>)}</select></label>
 </aside>
 <div className="hs-content">
 <Heading title="Hotel settings" description="Manage your property, rooms and operating policies." action={canCatalog&&tab==='rooms'?<div className="catalog-actions"><button type="button" className="btn-inline" onClick={()=>setCreateMode('type')}><Plus size={16}/> Room type</button><button type="button" className="btn-primary" onClick={()=>setCreateMode('room')}><Plus size={16}/> Add room</button></div>:undefined}/>
 <QueryFeedback loading={property.isPending||catalog.isPending} error={property.error??catalog.error??roomTypes.error}/>
 {hotel&&data&&<>
 {tab==='general'&&<div className="hs-property-context"><span><Building2 size={15}/> {hotel.name}</span><span><BedDouble size={15}/> {data.totalRooms} registered rooms</span><span>{hotel.currency}</span></div>}
 {tab==='general'&&<div className="hs-general">
 {hotelId&&canBrand&&<HotelBranding key={hotelId} hotelId={hotelId} admin={canBrand}/>}
 {canEditProfile&&<section className="hotel-settings-profile" aria-labelledby="hotel-profile-title">
  <div className="hotel-settings-profile-heading">
   <div><h3 id="hotel-profile-title">Property information</h3>
    <p>Details staff use to identify and contact your hotel.</p></div>
   {canEditProfile&&!editingProfile&&<button type="button" className="btn-inline" onClick={startEditing}>
    <Pencil size={16}/> Edit details
   </button>}
  </div>
  {profileNotice&&<p className="guest-info" role="status">{profileNotice}</p>}
  {editingProfile&&profile?<form className="hotel-settings-profile-form" onSubmit={event=>void saveProfile(event)}>
    <label>Hotel name<input type="text" required minLength={2} maxLength={120}
     value={profile.name} disabled={saving}
     onChange={event=>setProfile(prev=>prev?{...prev,name:event.target.value}:prev)}/></label>
    <label>Address<textarea rows={2} maxLength={300} disabled={saving}
     placeholder="Street address, city, province" value={profile.address??''}
     onChange={event=>setProfile(prev=>prev?{...prev,address:event.target.value}:prev)}/></label>
    <label>Contact email<input type="email" maxLength={255} disabled={saving}
     placeholder="frontdesk@example.com" value={profile.contactEmail??''}
     onChange={event=>setProfile(prev=>prev?{...prev,contactEmail:event.target.value}:prev)}/></label>
    <label>Contact phone<input type="tel" maxLength={40} disabled={saving}
     placeholder="Hotel contact number" value={profile.contactPhone??''}
     onChange={event=>setProfile(prev=>prev?{...prev,contactPhone:event.target.value}:prev)}/></label>
    {admin&&<><label className="billing-payment-ack"><input type="checkbox" checked={profile.requireIndependentPaymentReview??true}
     disabled={saving} onChange={event=>setProfile(prev=>prev?{...prev,requireIndependentPaymentReview:event.target.checked}:prev)}/>
     Require a second administrator for routine bank payment review</label>
    <p className="desk-muted">When off, one authorized administrator may confirm and verify actual bank receipts. Refunds, voids, exceptional bookings and cash reconciliation keep their existing safeguards.</p></>}
    {profileError&&<p className="auth-error" role="alert">{profileError}</p>}
    <div className="hotel-settings-form-actions">
     <button type="button" className="btn-inline" onClick={cancelEditing} disabled={saving}><X size={15}/> Cancel</button>
     <button type="submit" className="btn-primary" disabled={!changed||saving}>
      <Save size={15}/> {saving?'Saving…':'Save changes'}
     </button>
    </div>
   </form>:<dl className="hotel-settings-profile-summary">
    <div><dt>Hotel name</dt><dd>{hotel.name}</dd></div>
    <div><dt>Address</dt><dd>{hotel.address||'Not provided'}</dd></div>
    <div><dt>Contact email</dt><dd>{hotel.contactEmail||'Not provided'}</dd></div>
    <div><dt>Contact phone</dt><dd>{hotel.contactPhone||'Not provided'}</dd></div>
    {admin&&<div><dt>Routine payment review</dt><dd>{hotel.requireIndependentPaymentReview===false?'One authorized administrator':'Independent administrator required'}</dd></div>}
   </dl>}
  <div className="hotel-settings-fixed">
   <span><strong>Timezone</strong> {hotel.timeZone}</span>
   <span><strong>Currency</strong> {hotel.currency}</span>
   <small>Timezone and currency are protected because changing them could affect business dates, reservations and accounting records.</small>
  </div>
 </section>}
 </div>}
 {websiteSection&&hotelId&&sections.includes(section)&&<WebsiteSettings section={websiteSection} key={hotelId+':'+(focusedRequest??'')+':'+(focusedCancellation??'')} requestId={focusedCancellation?undefined:focusedRequest} cancellationId={focusedCancellation} hotelId={hotelId} internalName={hotel.name} roomTypes={roomTypes.data?.data??[]} roomsLoading={roomTypes.isPending}/>}
 {tab==='policies'&&<div className="hs-section">
 <section className="hotel-settings-links" aria-label="Operational settings">
  <h3>Operational settings</h3>
  <p>Use the dedicated settings pages for policies that affect bookings and financial records.</p>
  <div className="hotel-settings-link-grid">
   <Link to="/rate-calendar"><CalendarClock size={19}/><span><strong>Rate calendar</strong><small>View nightly prices and update date ranges</small></span><ArrowRight size={16}/></Link>
   {admin&&<Link to="/reservation-policy"><CalendarClock size={19}/><span><strong>Reservation policies</strong><small>Booking rules and exceptions</small></span><ArrowRight size={16}/></Link>}
   {admin&&<Link to="/tax-policies"><ReceiptText size={19}/><span><strong>Taxes & charges</strong><small>Finance and tax configuration</small></span><ArrowRight size={16}/></Link>}
   {admin&&<Link to="/staff"><Users size={19}/><span><strong>Staff & permissions</strong><small>Accounts, roles, and access</small></span><ArrowRight size={16}/></Link>}
  </div>
 </section>
 {hotelId&&may('rates.calendar')&&<SeasonalRateManager key={hotelId} hotelId={hotelId} canBase={may('rates.base_update')} canSeasonal={may('rates.seasonal_manage')} canDaily={may('rates.daily_update')}/>}
 {hotelId&&may('rates.restrictions_manage')&&<RateBookingPolicyManager key={hotelId} hotelId={hotelId}/>}
 </div>}
 {tab==='rooms'&&<div className="hs-section">
 <Panel title="Registered room types"><div className="table-scroll"><table><thead><tr><th>Type</th><th>Capacity</th><th>Rooms</th>{canCatalog&&<th>Action</th>}</tr></thead><tbody>
  {data.roomTypes.map(t=><tr key={t.id}><td><span className="room-type-photo-table">{tab==='rooms'&&hotelId&&<RoomTypePhoto hotelId={hotelId} typeId={t.id} photoHash={roomTypes.data?.data.find(rt=>rt.id===t.id)?.photoHash}/>}<span>{t.name}</span></span></td><td>{t.maxOccupancy}</td><td>{t.roomCount}</td>{canCatalog&&<td><button className="guest-edit-button" type="button" onClick={()=>{const record=roomTypes.data?.data.find(rt=>rt.id===t.id);if(record)setEditingType(record);}}>Edit</button></td>}</tr>)}
  </tbody></table></div></Panel>
  <Panel title="Registered floors"><div className="settings-floor-grid">{data.floors.map((floor,i)=><div key={floor.number??'unknown-'+i}><span>{floor.number===null?'Unassigned floor':'Floor '+floor.number}</span><strong>{floor.roomCount} room(s)</strong></div>)}
  {data.floors.length===0&&<p>No rooms registered yet.</p>}</div></Panel>
  {canCatalog&&<p className="guest-info">Add and edit room types above, including the optional room picture shown during booking. Edit individual rooms from the Rooms dashboard.</p>}
 </div>}
 </>}
 {editingType&&canCatalog&&<CatalogEditDialog key={'edit-'+hotelId+'-'+editingType.id} target={{kind:'room_type',record:editingType}} roomTypes={roomTypes.data?.data??[]} onClose={()=>setEditingType(null)} onSaved={()=>setEditingType(null)}/>}
 {createMode&&canCatalog&&<CatalogCreateDialog key={hotelId+'-'+createMode} mode={createMode} roomTypes={roomTypes.data?.data??[]} onClose={()=>setCreateMode(null)} onCreated={()=>setCreateMode(null)}/>}
 </div>
 </div>;
}

function HotelBranding({hotelId,admin}:{hotelId:string;admin:boolean}){
 const client=useQueryClient();
 const query=useHotelLogo(hotelId);
 const [draft,setDraft]=useState<string|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 async function choose(file:File|undefined){
  if(!file)return;
  setError('');setNotice('');setDraft(null);
  setBusy(true);
  try{setDraft(await prepareHotelLogo(file));}
  catch(cause){setError(cause instanceof Error?cause.message:'Could not prepare logo.');}finally{setBusy(false);}
 }
 async function save(logo:string|null){
  if(!admin||busy)return;
  setBusy(true);setError('');setNotice('');
  try{await saveHotelLogo(client,hotelId,logo);setDraft(null);setNotice(logo?'Hotel logo saved.':'Hotel logo removed.');}
  catch(cause){setError(cause instanceof Error?cause.message:'Unable to save logo.');}finally{setBusy(false);}
 }
 const preview=draft??query.data?.data;
 return <section className="hotel-settings-profile" aria-label="Hotel branding">
  <div className="hotel-settings-profile-heading"><div><h3>Hotel branding</h3><p>Upload your property's logo.</p></div></div>
  {query.isPending&&<p role="status">Loading logo…</p>}
  {query.isError&&<p role="alert">Could not load logo. <button type="button" className="btn-inline" onClick={()=>void query.refetch()}>Retry</button></p>}
  <div className="hs-branding-body">
   <div className="hs-logo-preview">
    {preview?<img src={preview} alt="Hotel logo preview" style={{maxWidth:100,maxHeight:100,objectFit:'contain'}}/>:<Building2 size={40}/>}
   </div>
   {admin&&<div className="hs-logo-controls">
    <label className="hs-upload">Choose logo <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy||!query.isSuccess} onChange={e=>{void choose(e.currentTarget.files?.[0]);e.currentTarget.value='';}} style={{maxWidth:'100%'}}/></label>
    <small>PNG, JPG or WebP · up to 3 MB · automatically optimized for display</small>
    <div style={{display:'flex',flexWrap:'wrap',gap:8}}>
     {draft&&<><button type="button" className="btn-primary" disabled={busy} onClick={()=>void save(draft)}>Save logo</button><button type="button" className="btn-inline" disabled={busy} onClick={()=>setDraft(null)}>Cancel</button></>}
     {!draft&&query.data?.data&&<button type="button" className="btn-inline" disabled={busy} onClick={()=>{if(window.confirm('Remove the hotel logo?'))void save(null);}}>Remove logo</button>}
    </div>
   </div>}
  </div>
  {busy&&<p role="status">Preparing or saving optimized logo…</p>}{error&&<p role="alert" className="auth-error">{error}</p>}{notice&&<p role="status">{notice}</p>}
 </section>;
}
