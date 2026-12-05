import {useEffect,useState,type FormEvent} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {History,Pencil,X} from 'lucide-react';
import {ApiError} from '../api/http';
import {getCatalogAudit,getLiveRooms,updateLiveRoom,updateLiveRoomType,type LiveRoom,type LiveRoomType,type BedNamingStrategy} from '../api/liveCatalog';
import {useHotelAuth} from './AuthProvider';
import {RoomTypePhotoPicker} from './RoomTypePhoto';
import {listHotelStaff} from '../api/liveStaff';
import {ReadableAuditEvent} from './ReadableAuditEvent';

type EditTarget={kind:'room';record:LiveRoom}|{kind:'room_type';record:LiveRoomType};
type Props={target:EditTarget;roomTypes:LiveRoomType[];onClose:()=>void;onSaved:()=>void};

export function CatalogEditDialog({target,roomTypes,onClose,onSaved}:Props){
 const {hotelId,user}=useHotelAuth();
 const admin=!!user?.hotels.some(h=>h.id===hotelId&&h.role==='admin');
 const canEdit=admin||user?.hotels.some(h=>h.id===hotelId&&h.permissions?.includes('rooms.catalog_manage')===true)===true;
 const staff=useQuery({queryKey:['hotel-staff',hotelId],queryFn:listHotelStaff,enabled:admin&&!!hotelId});
 const queryClient=useQueryClient();
 const [name,setName]=useState(target.kind==='room_type'?target.record.name:'');
 const [capacity,setCapacity]=useState(target.kind==='room_type'?String(target.record.maxOccupancy):'');
 const [number,setNumber]=useState(target.kind==='room'?target.record.number:'');
 const [floor,setFloor]=useState(target.kind==='room'?(target.record.floor?.toString()??''):'');
 const [roomTypeId,setRoomTypeId]=useState(target.kind==='room'?target.record.roomTypeId:'');
 const details=useQuery({queryKey:['live-rooms','edit-details',hotelId,target.record.id],queryFn:()=>getLiveRooms({search:target.kind==='room'?target.record.number:'',perPage:100}),enabled:canEdit&&target.kind==='room'&&!!hotelId});
 const existing=target.kind==='room'?details.data?.data.find(room=>room.id===target.record.id):undefined;
 type Draft={notes:string;area:string;color:string;strategy:BedNamingStrategy;count:string;custom:string};
 const [metadataDraft,setMetadataDraft]=useState<Draft|null>(null);
 const metadata:Draft=metadataDraft??{notes:existing?.notes??'',area:existing?.areaSqm?.toString()??'',color:existing?.color??'',strategy:existing?.bedNamingStrategy??'numbers',count:String(existing?.bedNames?.length??1),custom:existing?.bedNames?.join(', ')??''};
 const changeMetadata=(patch:Partial<Draft>)=>setMetadataDraft({...metadata,...patch});
 const count=Number(metadata.count);
 const bedNames=metadata.strategy==='custom'?metadata.custom.split(',').map(n=>n.trim()):Array.from({length:Number.isInteger(count)&&count>=1&&count<=26?count:0},(_,i)=>'Bed '+(metadata.strategy==='numbers'?String(i+1):String.fromCharCode(65+i)));
 const [saving,setSaving]=useState(false);
 const [photo,setPhoto]=useState<string|null|undefined>(undefined);
 const [photoBusy,setPhotoBusy]=useState(false);
 const [error,setError]=useState('');
 const [fieldErrors,setFieldErrors]=useState<Record<string,string[]>>({});
 const [showHistory,setShowHistory]=useState(false);
 const audit=useQuery({
  queryKey:['catalog-audit',hotelId,target.kind,target.record.id],
  queryFn:()=>getCatalogAudit(target.kind,target.record.id),
  enabled:admin&&showHistory,
 });
 useEffect(()=>{setError('');setFieldErrors({});setShowHistory(false);setMetadataDraft(null);},[hotelId,target.record.id,target.kind]);

 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!canEdit||saving||photoBusy||(target.kind==='room'&&!existing))return;
  setError('');setFieldErrors({});
  const errors:Record<string,string[]>={};
  if(target.kind==='room_type'){
   if(name.trim().length===0||name.trim().length>120)errors.name=['Enter a name of up to 120 characters.'];
   if(!Number.isInteger(Number(capacity))||Number(capacity)<1||Number(capacity)>65535)
    errors.maxOccupancy=['Capacity must be a whole number between 1 and 65,535.'];
  }else{
   if(number.trim().length===0||number.trim().length>32)errors.number=['Enter a room number of up to 32 characters.'];
   if(!roomTypes.some(t=>t.id===roomTypeId))errors.roomTypeId=['Select a room type in this hotel.'];
   if(floor.trim()!==''&&(!/^\d+$/.test(floor.trim())||Number(floor)>65535))
    errors.floor=['Floor must be 0–65,535 or left blank.'];
  }
  if(target.kind==='room'&&metadataDraft){
   if(metadata.area!==''&&(!/^\d+(\.\d{1,2})?$/.test(metadata.area)||Number(metadata.area)<0.01||Number(metadata.area)>99999999.99))errors.areaSqm=['Enter a positive area with up to two decimal places.'];
   if(metadata.color&&!/^#[0-9a-fA-F]{6}$/.test(metadata.color))errors.color=['Choose a valid HEX color.'];
   if(!Number.isInteger(count)||count<1||count>26||bedNames.length!==count||bedNames.some(n=>!n||n.length>64)||new Set(bedNames.map(n=>n.toLowerCase())).size!==bedNames.length)errors.bedNames=['Enter one unique name per bed (1–26 beds, up to 64 characters each).'];
  }
  if(Object.keys(errors).length){setFieldErrors(errors);return;}
  setSaving(true);
  try{
   if(target.kind==='room_type'){
    await updateLiveRoomType(target.record.id,{
     ...(name.trim()!==target.record.name?{name:name.trim()}:{}),
     ...(Number(capacity)!==target.record.maxOccupancy?{maxOccupancy:Number(capacity)}:{}),
     ...(photo!==undefined?{photo}:{}),
    });
   }else{
    await updateLiveRoom(target.record.id,{
     number:number.trim(),roomTypeId,floor:floor.trim()===''?null:Number(floor),
     ...(metadataDraft?{notes:metadata.notes.trim()||null,areaSqm:metadata.area===''?null:Number(metadata.area),color:metadata.color||null,...(existing?.bedNames||metadata.count!=='1'||metadata.strategy!=='numbers'||metadata.custom?{bedNamingStrategy:metadata.strategy,bedNames}:{})}:{}),
    });
   }
   await Promise.all([
    queryClient.invalidateQueries({queryKey:['live-catalog']}),
    queryClient.invalidateQueries({queryKey:['live','room-calendar',hotelId]}),
    queryClient.invalidateQueries({queryKey:['live-room-types']}),
    queryClient.invalidateQueries({queryKey:['live','room-types',hotelId]}),

    queryClient.invalidateQueries({queryKey:['live-rooms']}),
    queryClient.invalidateQueries({queryKey:['catalog-audit']}),
   ]);
   onSaved();
  }catch(caught){
   if(caught instanceof ApiError){
    setFieldErrors(caught.fieldErrors??{});
    setError(caught.status===403?'Administrator permission is required.':Object.keys(caught.fieldErrors??{}).length?'':caught.message);
   }else setError(caught instanceof Error?caught.message:'Could not update the catalogue.');
  }finally{setSaving(false);}
 }
 if(!canEdit)return null;
 return <div className="guest-modal-backdrop" role="presentation"><section className="guest-modal" role="dialog" aria-modal="true" aria-labelledby="catalog-edit-title">
  <div className="catalog-modal-heading"><h3 id="catalog-edit-title">{target.kind==='room_type'?'Edit room type':'Edit room'}</h3>
   <button className="icon-btn" type="button" disabled={saving} onClick={onClose} aria-label="Close edit form"><X size={19}/></button>
  </div>
  <p>{target.kind==='room_type'?'Update the name, maximum occupants or picture without changing existing reservation records.':'Update room details. Changing a physical room’s type may be restricted by existing reservations or blocks.'} All saved changes are recorded in the change history.</p>
  <form onSubmit={e=>void save(e)}>
   <div className="guest-fields">
    {target.kind==='room_type'?<>
     <label>Room type name<input required maxLength={120} value={name} onChange={e=>setName(e.target.value)} disabled={saving}/></label>
     <label>Max occupants<input type="number" required min={1} max={65535} value={capacity} onChange={e=>setCapacity(e.target.value)} disabled={saving}/></label>
    </>:<>
     <label>Room number<input required maxLength={32} value={number} onChange={e=>setNumber(e.target.value)} disabled={saving}/></label>
     <label>Room type<select value={roomTypeId} disabled={saving} onChange={e=>setRoomTypeId(e.target.value)}>
      {roomTypes.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
     </select></label>
     <label>Floor (optional)<input type="number" min={0} max={65535} value={floor} onChange={e=>setFloor(e.target.value)} disabled={saving} placeholder="Unassigned"/></label>
     {!existing?<p role="status">{details.isPending?'Loading room details…':'Room details unavailable. Close and reopen to retry.'}</p>:<>
      <label style={{gridColumn:'1 / -1'}}>Notes<textarea rows={3} maxLength={4000} value={metadata.notes} onChange={e=>changeMetadata({notes:e.target.value})} disabled={saving}/></label>
      <label>Area (m²)<input type="number" min={0.01} max={99999999.99} step={0.01} value={metadata.area} onChange={e=>changeMetadata({area:e.target.value})} disabled={saving}/></label>
      <fieldset style={{gridColumn:'1 / -1',border:0,padding:0,margin:0,minWidth:0}}><legend>Color</legend><div style={{display:'flex',flexWrap:'wrap',gap:8,marginTop:8}}>
       {['','#FF626B','#FF921C','#FFB800','#F4CE00','#96DF00','#00D879','#00C992','#00C8BB','#00CDE3','#00B5EF','#509AF3','#8580EF','#A280EF','#B976EE','#E66BE7','#F568B2','#FF5B84','#FFC5D0','#FFDAA5','#FFE58D','#D7F99E','#A7EFD6','#B1E4F5','#DCD4FF','#D4D4D4','#B55408','#9C9DA4'].map(value=><button key={value||'none'} type="button" aria-label={value?'Room color '+value:'No room color'} aria-pressed={metadata.color===value} onClick={()=>changeMetadata({color:value})} disabled={saving} style={{width:36,height:36,borderRadius:'50%',background:value||'transparent',border:'1px solid currentColor',outline:metadata.color===value?'2px solid currentColor':undefined,outlineOffset:2,color:value?'#202020':undefined}}>{metadata.color===value?'✓':!value?'∕':''}</button>)}
      </div></fieldset>
      <label>Number of beds<input type="number" min={1} max={26} step={1} value={metadata.count} onChange={e=>changeMetadata({count:e.target.value})} disabled={saving}/></label>
      <label>Naming strategy<select value={metadata.strategy} onChange={e=>{const value=e.target.value;if(value==='numbers'||value==='letters'||value==='custom')changeMetadata({strategy:value});}} disabled={saving}><option value="numbers">Numbers</option><option value="letters">Letters</option><option value="custom">Custom</option></select></label>
      {metadata.strategy==='custom'&&<label style={{gridColumn:'1 / -1'}}>Custom bed names<input value={metadata.custom} onChange={e=>changeMetadata({custom:e.target.value})} disabled={saving}/></label>}
      <div style={{gridColumn:'1 / -1',overflowWrap:'anywhere'}} aria-live="polite">Preview: {bedNames.filter(Boolean).join(', ')||'—'}</div>
     </>}
    </>}
   </div>
   {target.kind==='room_type'&&Number(capacity)>0&&Number(capacity)<target.record.maxOccupancy&&<p className="guest-info" role="status">Reducing capacity does not change existing bookings. Review upcoming and in-house guests to ensure they still fit the new limit.</p>}
   {target.kind==='room_type'&&hotelId&&<RoomTypePhotoPicker hotelId={hotelId} typeId={target.record.id} photoHash={target.record.photoHash} draft={photo} disabled={saving} onChange={setPhoto} onBusyChange={setPhotoBusy}/>}
   {Object.entries(fieldErrors).flatMap(([field,values])=>values.map((message,index)=>
    <p key={field+'-'+index} role="alert" className="catalog-field-error">{field}: {message}</p>))}
   {error&&<p role="alert" className="auth-error">{error}</p>}
   <div className="guest-modal-actions"><button type="button" className="btn-inline" disabled={saving} onClick={onClose}>Cancel</button>
    <button type="submit" className="btn-primary" disabled={saving||photoBusy||(target.kind==='room'&&!existing)}><Pencil size={15}/>{saving?'Saving…':'Save changes'}</button></div>
  </form>
  <div className="catalog-audit-section">
   {admin&&<button type="button" className="btn-inline" onClick={()=>setShowHistory(!showHistory)}><History size={15}/>{showHistory?'Hide history':'View edit history'}</button>}
   {admin&&showHistory&&<div className="catalog-audit-events">
    {audit.isPending&&<p>Loading history…</p>}
    {audit.error&&<p className="auth-error">{audit.error.message}</p>}
    {audit.data?.data.length===0&&<p>No changes recorded yet.</p>}
    {audit.data?.data.map(event=><ReadableAuditEvent key={event.id} event={{
     id:event.id,actorId:event.actorId,action:'updated',
     before:Object.fromEntries(Object.entries(event.before).map(([key,value])=>[
      key,key==='roomTypeId'?roomTypes.find(type=>type.id===String(value))?.name??'Previous room category':value,
     ])),
     after:Object.fromEntries(Object.entries(event.after).map(([key,value])=>[
      key,key==='roomTypeId'?roomTypes.find(type=>type.id===String(value))?.name??'Room category changed':value,
     ])),
     note:null,createdAt:event.createdAt,
    }} actorName={event.actorName??staff.data?.data.find(member=>member.userId===event.actorId)?.name}
     currentUserId={user?.id} currentUserName={user?.name}/>)}
   </div>}
  </div>
 </section></div>;
}
