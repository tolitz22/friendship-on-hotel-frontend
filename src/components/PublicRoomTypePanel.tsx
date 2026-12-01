import {useState,type FormEvent} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {ArrowLeft,ArrowRight,ImagePlus,Star,Trash2,BedDouble,Save,Globe} from 'lucide-react';
import {getPublicRoom,savePublicRoom,uploadPublicRoomPhoto,removePublicRoomPhoto,getPublicRoomPhoto,publicRoomInputSchema,type PublicRoomType,type PublicRoomPhoto,type PublicRoomInput} from '../api/publicRoomType';
import {prepareRoomTypePhoto} from '../api/roomTypePhoto';
import type {LiveRoomType} from '../api/liveCatalog';
import {RoomTypePhoto} from './RoomTypePhoto';
import {ApiError} from '../api/http';
import './PublicHotelProfilePanel.css';
import './PublicRoomTypePanel.css';

const key=(hotelId:string,typeId:string)=>['public-room-type',hotelId,typeId];
const nullable=(value:string|null)=>value?.trim()||null;
function fromRoom(room:PublicRoomType):PublicRoomInput{
 return {revision:room.revision,description:room.description,amenities:room.amenities,bedConfiguration:room.bedConfiguration,
 maxAdults:room.maxAdults,maxChildren:room.maxChildren,displayOrder:room.displayOrder,visible:room.visible,photoOrder:room.photos.map(p=>p.id)};
}
export function PublicRoomTypePanel({hotelId,roomTypes,loading}:{hotelId:string;roomTypes:LiveRoomType[];loading:boolean}){
 const [selected,setSelected]=useState('');
 const typeId=roomTypes.some(r=>r.id===selected)?selected:roomTypes[0]?.id;
 return <section className="hotel-settings-profile pr-panel">
  <div className="hotel-settings-profile-heading"><div><h3>Website room listings</h3><p>Manage guest-facing details without changing reservations or physical inventory.</p></div></div>
  {loading?<p role="status">Loading room types…</p>:!typeId?<p>Add a room type under Rooms & floors first.</p>:<>
   <label className="pr-select">Room type<select className="wizard-input" value={typeId} onChange={e=>setSelected(e.target.value)}>
    {roomTypes.map(room=><option key={room.id} value={room.id}>{room.name}</option>)}</select></label>
   <RoomProfile key={hotelId+':'+typeId} hotelId={hotelId} typeId={typeId}/>
  </>}
 </section>;
}
function RoomProfile({hotelId,typeId}:{hotelId:string;typeId:string}){
 const query=useQuery({queryKey:key(hotelId,typeId),queryFn:()=>getPublicRoom(hotelId,typeId),retry:false,refetchOnWindowFocus:false,refetchOnReconnect:false});
 if(query.isPending)return <p role="status">Loading room listing…</p>;
 if(query.isError)return <p role="alert">Could not load listing. <button type="button" className="btn-inline" onClick={()=>void query.refetch()}>Retry</button></p>;
 return <Editor key={query.data.revision} room={query.data} reload={()=>void query.refetch()}/>;
}
function Photo({room,photo}:{room:PublicRoomType;photo:PublicRoomPhoto}){
 const q=useQuery({queryKey:['public-room-photo',room.hotelId,room.roomTypeId,photo.id,photo.photoHash],queryFn:({signal})=>getPublicRoomPhoto(room.hotelId,room.roomTypeId,photo,signal),staleTime:Infinity,retry:false});
 return q.data?<img src={q.data} alt="Room gallery photo" loading="lazy"/>:<div className="pr-image-placeholder">{q.isError?'Unavailable':'Loading…'}</div>;
}
function Editor({room,reload}:{room:PublicRoomType;reload:()=>void}){
 const client=useQueryClient();
 const [draft,setDraft]=useState(()=>fromRoom(room));
 const [amenities,setAmenities]=useState(room.amenities.join('\n'));
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [conflict,setConflict]=useState(false);
 const edit=<K extends keyof PublicRoomInput,>(field:K,value:PublicRoomInput[K])=>{setDraft(prev=>({...prev,[field]:value}));setError('');};
 const changed=JSON.stringify(draft)!==JSON.stringify(fromRoom(room))||amenities!==room.amenities.join('\n');
 const ordered=draft.photoOrder.map(id=>room.photos.find(p=>p.id===id)!).filter(Boolean);
 const capacityValid=draft.maxAdults+draft.maxChildren<=room.maxOccupancy;
 function move(id:string,position:number){
  const order=draft.photoOrder.filter(value=>value!==id);order.splice(position,0,id);edit('photoOrder',order);
 }
 async function mutate(fn:()=>Promise<PublicRoomType>){
  if(busy||conflict)return;
  setBusy(true);setError('');
  try{
   const updated=await fn();
   if(updated.revision!==room.revision+1)throw new Error('Unexpected saved revision. Reload the room listing.');
   client.setQueryData(key(room.hotelId,room.roomTypeId),updated);
  }catch(cause){
   if(cause instanceof ApiError&&cause.status===409)setConflict(true);
   setError(cause instanceof ApiError&&cause.fieldErrors?Object.values(cause.fieldErrors).flat().join(' '):cause instanceof Error?cause.message:'Could not save room listing.');
  }finally{setBusy(false);}
 }
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!changed)return;
  const payload={...draft,description:nullable(draft.description),bedConfiguration:nullable(draft.bedConfiguration),amenities:amenities.split('\n').map(a=>a.trim()).filter(Boolean)};
  const parsed=publicRoomInputSchema.safeParse(payload);
  if(!parsed.success){setError('Check the room details and amenity limits.');return;}
  if(!capacityValid){setError('Adult and child limits together cannot exceed '+room.maxOccupancy+'.');return;}
  if(payload.visible&&(!payload.description||!payload.bedConfiguration)){setError('Add a description and bed configuration before marking visible.');return;}
  await mutate(()=>savePublicRoom(room.hotelId,room.roomTypeId,parsed.data));
 }
 async function upload(file?:File){
  if(!file||changed||busy||conflict)return;
  await mutate(async()=>uploadPublicRoomPhoto(room.hotelId,room.roomTypeId,room.revision,await prepareRoomTypePhoto(file)));
 }
 return <div className="pr-editor">
  <div className="pp-status"><strong>{room.visible?'Marked visible':'Hidden from website'}</strong><p>Public access is disabled. Visibility applies only after future website activation.</p></div>
  <form onSubmit={e=>void save(e)} className="pp-form">
   <fieldset disabled={busy||conflict} className="pp-fields">
    <div className="pr-gallery-heading"><div><h4>Room photos</h4><small>{room.photos.length}/8 · First photo is the website cover</small></div>
     <label className="pr-upload"><ImagePlus size={17}/> Add photo<input type="file" accept="image/png,image/jpeg,image/webp" disabled={changed||room.photos.length>=8||busy||conflict} onChange={e=>{void upload(e.currentTarget.files?.[0]);e.currentTarget.value='';}}/></label></div>
    {changed&&<small>Save or discard changes before uploading or removing a photo.</small>}
    <div className="pr-gallery">
     {ordered.map((photo,i)=><article key={photo.id} className="pr-photo">
      <div className="pr-image"><Photo room={room} photo={photo}/>{i===0&&<span className="pr-cover">Cover</span>}</div>
      <div className="pr-photo-actions">
       <button type="button" className="btn-inline" title="Make cover" aria-label={'Make photo '+(i+1)+' cover'} disabled={i===0} onClick={()=>move(photo.id,0)}><Star size={15}/></button>
       <button type="button" className="btn-inline" aria-label={'Move photo '+(i+1)+' left'} disabled={i===0} onClick={()=>move(photo.id,i-1)}><ArrowLeft size={15}/></button>
       <button type="button" className="btn-inline" aria-label={'Move photo '+(i+1)+' right'} disabled={i===ordered.length-1} onClick={()=>move(photo.id,i+1)}><ArrowRight size={15}/></button>
       <button type="button" className="btn-inline" aria-label={'Remove photo '+(i+1)} disabled={changed} onClick={()=>{if(window.confirm('Remove this website gallery photo?'))void mutate(()=>removePublicRoomPhoto(room.hotelId,room.roomTypeId,room.revision,photo.id));}}><Trash2 size={15}/></button>
      </div>
     </article>)}
     {ordered.length===0&&<div className="pr-empty-gallery"><RoomTypePhoto hotelId={room.hotelId} typeId={room.roomTypeId} photoHash={room.legacyPhotoHash}/><small>{room.legacyPhotoHash?'Existing room picture (fallback cover)':'No gallery images yet. Add a room photo.'}</small></div>}
    </div>
    <small>Images are optimized before upload. Original images up to 15 MB; saved photos up to 512 KB. The existing staff room picture is unchanged.</small>
    <label>Public room description<textarea rows={4} className="wizard-input" maxLength={3000} value={draft.description??''} onChange={e=>edit('description',e.target.value)}/></label>
    <label>Amenities (one per line)<textarea rows={4} className="wizard-input" value={amenities} onChange={e=>setAmenities(e.target.value)} placeholder={'Wi-Fi\nAir conditioning\nPrivate bathroom'}/><small>Up to 30 amenities, 80 characters each.</small></label>
    <label>Bed configuration<input className="wizard-input" maxLength={120} value={draft.bedConfiguration??''} onChange={e=>edit('bedConfiguration',e.target.value)} placeholder="1 queen bed"/></label>
    <div className="pp-grid">
     <label>Maximum adults<input className="wizard-input" type="number" min={1} max={room.maxOccupancy} required value={draft.maxAdults} onChange={e=>edit('maxAdults',e.target.valueAsNumber)}/></label>
     <label>Maximum children<input className="wizard-input" type="number" min={0} max={room.maxOccupancy} required value={draft.maxChildren} onChange={e=>edit('maxChildren',e.target.valueAsNumber)}/></label>
    </div>
    <small>Registered capacity: {room.maxOccupancy} total occupants. These limits together must fit that capacity.</small>
    {!capacityValid&&<p role="alert" className="auth-error">Adjust occupancy limits before saving.</p>}
    <label>Display order<input className="wizard-input" type="number" min={0} max={10000} required value={draft.displayOrder} onChange={e=>edit('displayOrder',e.target.valueAsNumber)}/><small>Smaller numbers appear first.</small></label>
    <label className="pp-ready"><input type="checkbox" checked={draft.visible} onChange={e=>edit('visible',e.target.checked)}/><span><strong>Show on future website</strong><small>Does not open the booking channel or affect staff availability.</small></span></label>
   </fieldset>
   {error&&<p role="alert" className="auth-error">{error}</p>}
   <div className="hotel-settings-form-actions">{conflict?<button type="button" className="btn-inline" onClick={reload}>Reload saved listing</button>:<>
    <button type="button" className="btn-inline" disabled={busy||!changed} onClick={()=>{setDraft(fromRoom(room));setAmenities(room.amenities.join('\n'));setError('');}}>Discard changes</button>
    <button type="submit" className="btn-primary" disabled={busy||!changed||!capacityValid}><Save size={16}/>{busy?'Saving…':'Save room listing'}</button></>}</div>
  </form>
  <div className="pr-preview"><div><Globe size={17}/> <strong>Website listing preview</strong><small>Draft · not public</small></div>
   <div className="pr-preview-image">{ordered[0]?<Photo room={room} photo={ordered[0]}/>:room.legacyPhotoHash?<RoomTypePhoto hotelId={room.hotelId} typeId={room.roomTypeId} photoHash={room.legacyPhotoHash}/>:<BedDouble size={44}/>}</div>
   <h4>{room.roomTypeName}</h4><p>{draft.description||'Add a public room description.'}</p><p>{draft.maxAdults} adults · {draft.maxChildren} children · {draft.bedConfiguration||'Bed details not set'}</p>
   <div className="pr-amenities">{amenities.split('\n').map(a=>a.trim()).filter(Boolean).slice(0,30).map((a,i)=><span key={i}>{a}</span>)}</div>
  </div>
 </div>;
}
