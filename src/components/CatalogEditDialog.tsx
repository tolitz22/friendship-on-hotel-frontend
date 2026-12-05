import {RoomTypeFields,validateRoomTypeFields,parseNightlyMinor} from '../features/rooms/RoomTypeFields';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {History,Pencil,X} from 'lucide-react';
import {ApiError} from '../api/http';
import {getCatalogAudit,getLiveRooms,getLiveRoomTypes,updateLiveRoom,updateLiveRoomType,type LiveRoom,type LiveRoomType,type RoomKind} from '../api/liveCatalog';
import {readSession} from '../api/session';
import {useHotelAuth} from './AuthProvider';
import {RoomTypePhotoPicker} from './RoomTypePhoto';
import {listHotelStaff} from '../api/liveStaff';
import {ReadableAuditEvent} from './ReadableAuditEvent';

import {RoomMetadataFields,roomBedNames,validateRoomMetadata,type RoomMetadataDraft} from './RoomMetadataFields';

type EditTarget={kind:'room';record:LiveRoom}|{kind:'room_type';record:LiveRoomType};
type Props={target:EditTarget;roomTypes:LiveRoomType[];onClose:()=>void;onSaved:()=>void};

export function CatalogEditDialog({target,roomTypes,onClose,onSaved}:Props){
 const {hotelId,user}=useHotelAuth();
 const admin=!!user?.hotels.some(h=>h.id===hotelId&&h.role==='admin');
 const canEdit=admin||user?.hotels.some(h=>h.id===hotelId&&h.permissions?.includes('rooms.catalog_manage')===true)===true;
 const staff=useQuery({queryKey:['hotel-staff',hotelId],queryFn:listHotelStaff,enabled:admin&&!!hotelId});
 const queryClient=useQueryClient();
 const [name,setName]=useState(target.kind==='room_type'?target.record.name:'');
 const [roomKind,setRoomKind]=useState<RoomKind>(target.kind==='room_type'?target.record.roomKind??'private':'private');
 const [basePrice,setBasePrice]=useState(target.kind==='room_type'&&target.record.baseNightlyMinor!=null?(target.record.baseNightlyMinor/100).toFixed(2):'');
 const canEditRate=!!user?.hotels.some(h=>h.id===hotelId&&(h.role==='admin'||h.permissions?.includes('rates.base_update')===true));
 const canInitializeRate=admin&&target.kind==='room_type'&&target.record.baseRateId===null;
 const [capacity,setCapacity]=useState(target.kind==='room_type'?String(target.record.maxOccupancy):'');
 const [number,setNumber]=useState(target.kind==='room'?target.record.number:'');
 const [floor,setFloor]=useState(target.kind==='room'?(target.record.floor?.toString()??''):'');
 const [roomTypeId,setRoomTypeId]=useState(target.kind==='room'?target.record.roomTypeId:'');
 const details=useQuery({queryKey:['live-rooms','edit-details',hotelId,target.record.id],queryFn:()=>getLiveRooms({search:target.kind==='room'?target.record.number:'',perPage:100}),enabled:canEdit&&target.kind==='room'&&!!hotelId});
 const existing=target.kind==='room'?details.data?.data.find(room=>room.id===target.record.id&&room.hotelId===hotelId):undefined;
 const [metadataDraft,setMetadataDraft]=useState<RoomMetadataDraft|null>(null);
 const [bedsTouched,setBedsTouched]=useState(false);
 const metadata:RoomMetadataDraft=metadataDraft??{notes:existing?.notes??'',area:existing?.areaSqm?.toString()??'',color:existing?.color??'',strategy:existing?.bedNamingStrategy??'numbers',count:String(existing?.bedNames?.length??1),custom:existing?.bedNames?.join(', ')??''};
 const changeMetadata=(patch:Partial<RoomMetadataDraft>)=>{setMetadataDraft(previous=>({...metadata,...previous,...patch}));if('count' in patch||'strategy' in patch||'custom' in patch)setBedsTouched(true);};
 const bedNames=roomBedNames(metadata);
 const [saving,setSaving]=useState(false);
 const busy=useRef(false);
 const mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
 const [rateConflict,setRateConflict]=useState<'refresh'|'review'|'blocked'|null>(null);
 const [refreshing,setRefreshing]=useState(false);
 const [reviewed,setReviewed]=useState(false);
 const [currentPrice,setCurrentPrice]=useState<number|null>(null);
 const expectedPrice=currentPrice??(target.kind==='room_type'?target.record.baseNightlyMinor:null);
 const sameHotel=()=>mounted.current&&!!hotelId&&target.record.hotelId===hotelId&&readSession().hotelId===hotelId;
 const conflictBlocksSave=rateConflict!==null&&(rateConflict!=='review'||!reviewed||!canEditRate);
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
 useEffect(()=>{setError('');setFieldErrors({});setShowHistory(false);setMetadataDraft(null);setBedsTouched(false);},[hotelId,target.record.id,target.kind]);

 async function refreshRate(){
  if(busy.current||rateConflict!=='refresh'||target.kind!=='room_type'||!sameHotel()||!canEditRate)return;
  busy.current=true;setRefreshing(true);setError('');
  try{
   const queryKey=['live-room-types',hotelId];
   // A list request started before the conflict may still contain the old price.
   await queryClient.cancelQueries({queryKey,exact:true});
   if(!sameHotel())return;
   const response=await queryClient.fetchQuery({
    queryKey,staleTime:0,retry:false,
    queryFn:async()=>{
     if(readSession().hotelId!==hotelId)throw new Error('Hotel changed.');
     const result=await getLiveRoomTypes();
     if(readSession().hotelId!==hotelId||result.data.some(type=>type.hotelId!==hotelId))throw new Error('Hotel changed.');
     return result;
    },
   });
   if(!sameHotel())return;
   const matching=response.data.filter(type=>type.id===target.record.id);
   const latest=matching[0];
   if(response.data.some(type=>type.hotelId!==hotelId)||matching.length!==1||!latest?.baseRateId||
      latest.baseRateId!==target.record.baseRateId||typeof latest.baseNightlyMinor!=='number'||
      !Number.isSafeInteger(latest.baseNightlyMinor)||latest.baseNightlyMinor<0||latest.baseNightlyMinor>100000000000){
    setRateConflict('blocked');setError('The original room type and rate could not be verified. Close this form and reopen the room type.');return;
   }
   setCurrentPrice(latest.baseNightlyMinor);setReviewed(false);setRateConflict('review');
  }catch{
   if(sameHotel())setError('Could not refresh the current rate. Try refreshing again.');
  }finally{busy.current=false;if(mounted.current)setRefreshing(false);}
 }

 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!sameHotel()||!canEdit||busy.current||conflictBlocksSave||photoBusy||(target.kind==='room'&&!existing))return;
  setError('');setFieldErrors({});
  const errors:Record<string,string[]>={};
  if(target.kind==='room_type'){
   Object.assign(errors,validateRoomTypeFields({name,roomKind,maxOccupancy:capacity,basePrice},Boolean(canInitializeRate||(canEditRate&&target.record.baseRateId))));
  }else{
   if(number.trim().length===0||number.trim().length>32)errors.number=['Enter a room number of up to 32 characters.'];
   if(!roomTypes.some(t=>t.id===roomTypeId))errors.roomTypeId=['Select a room type in this hotel.'];
   if(floor.trim()!==''&&(!/^\d+$/.test(floor.trim())||Number(floor)>65535))
    errors.floor=['Floor must be 0–65,535 or left blank.'];
  }
  if(target.kind==='room'&&metadataDraft)Object.assign(errors,validateRoomMetadata(metadata));
  if(Object.keys(errors).length){setFieldErrors(errors);return;}
  const newPrice=parseNightlyMinor(basePrice);
  const rateUpdate=target.kind==='room_type'&&canEditRate&&target.record.baseRateId&&expectedPrice!=null&&(rateConflict==='review'||newPrice!==expectedPrice)
   ?{baseRateId:target.record.baseRateId,baseNightlyMinor:newPrice,expectedNightlyMinor:expectedPrice}:undefined;
  busy.current=true;setSaving(true);
  try{
   if(target.kind==='room_type'){
    await updateLiveRoomType(target.record.id,{
     ...(name.trim()!==target.record.name?{name:name.trim()}:{}),
     ...(Number(capacity)!==target.record.maxOccupancy?{maxOccupancy:Number(capacity)}:{}),
     ...(roomKind!==(target.record.roomKind??'private')?{roomKind}:{}),
     ...(canInitializeRate?{baseNightlyMinor:parseNightlyMinor(basePrice)}:{}),
     ...rateUpdate,
     ...(photo!==undefined?{photo}:{}),
    });
   }else{
    await updateLiveRoom(target.record.id,{
     ...(number.trim()!==target.record.number?{number:number.trim()}:{}),
     ...(roomTypeId!==target.record.roomTypeId?{roomTypeId}:{}),
     ...((floor.trim()===''?null:Number(floor))!==target.record.floor?{floor:floor.trim()===''?null:Number(floor)}:{}),
     ...(metadataDraft?{notes:metadata.notes.trim()||null,areaSqm:metadata.area===''?null:Number(metadata.area),color:metadata.color||null,...(bedsTouched?{bedNamingStrategy:metadata.strategy,bedNames}:{})}:{}),
    });
   }
   if(!sameHotel())return;
   await Promise.all([
    queryClient.invalidateQueries({queryKey:['live-catalog']}),
    queryClient.invalidateQueries({queryKey:['live','room-calendar',hotelId]}),
    queryClient.invalidateQueries({queryKey:['live-room-types']}),
    queryClient.invalidateQueries({queryKey:['live','room-types',hotelId]}),

    queryClient.invalidateQueries({queryKey:['live-rooms']}),
    queryClient.invalidateQueries({queryKey:['catalog-audit']}),
   ]);
   if(sameHotel())onSaved();
  }catch(caught){
   if(!sameHotel())return;
   if(caught instanceof ApiError&&caught.status===409&&(rateUpdate||canInitializeRate)){
    setReviewed(false);setRateConflict(rateUpdate?'refresh':'blocked');
    setError(rateUpdate?'The base rate changed. Refresh the current rate to review your draft.':'The base rate changed. Close this form and reopen the room type.');
   }else if(caught instanceof ApiError){
    setFieldErrors(caught.fieldErrors??{});
    setError(caught.status===403?'Administrator permission is required.':Object.keys(caught.fieldErrors??{}).length?'':caught.message);
   }else setError(caught instanceof Error?caught.message:'Could not update the catalogue.');
  }finally{busy.current=false;if(mounted.current)setSaving(false);}
 }
 if(!canEdit)return null;
 return <div className="guest-modal-backdrop" role="presentation"><section className={target.kind==='room'?'guest-modal room-catalog-modal':'guest-modal'} role="dialog" aria-modal="true" aria-labelledby="catalog-edit-title">
  <div className="catalog-modal-heading"><h3 id="catalog-edit-title">{target.kind==='room_type'?'Edit room type':'Edit room'}</h3>
   <button className="icon-btn" type="button" disabled={saving} onClick={onClose} aria-label="Close edit form"><X size={19}/></button>
  </div>
  <p>{target.kind==='room_type'?'Update room details and future rates without changing existing reservation records.':'Update room details. Changing a physical room’s type may be restricted by existing reservations or blocks.'} All saved changes are recorded in the change history.</p>
  <form onSubmit={e=>void save(e)}>
   <div className="guest-fields">
    {target.kind==='room_type'?<>
     <RoomTypeFields name={name} onName={setName} roomKind={roomKind} onRoomKind={setRoomKind} maxOccupancy={capacity} onMaxOccupancy={setCapacity} basePrice={basePrice} onBasePrice={value=>{setBasePrice(value);setReviewed(false);}} showPrice={Boolean(canInitializeRate||(canEditRate&&target.record.baseRateId))} disabled={saving}/>
    </>:<>
     <label>Room number<input required maxLength={32} value={number} onChange={e=>setNumber(e.target.value)} disabled={saving}/></label>
     <label className="room-meta-full">Room type<select value={roomTypeId} disabled={saving} onChange={e=>setRoomTypeId(e.target.value)}>
      {roomTypes.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}
     </select></label>
     <label>Floor (optional)<input type="number" min={0} max={65535} value={floor} onChange={e=>setFloor(e.target.value)} disabled={saving} placeholder="Unassigned"/></label>
     {!existing?<p role="status">{details.isPending?'Loading room details…':'Room details unavailable. Close and reopen to retry.'}</p>:<>
      <RoomMetadataFields value={metadata} onChange={changeMetadata} disabled={saving} section="details"/>
      <RoomMetadataFields value={metadata} onChange={changeMetadata} disabled={saving} section="beds"/>
     </>}
    </>}
   </div>
   {target.kind==='room_type'&&Number(capacity)>0&&Number(capacity)<target.record.maxOccupancy&&<p className="guest-info" role="status">Reducing capacity does not change existing bookings. Review upcoming and in-house guests to ensure they still fit the new limit.</p>}
   {target.kind==='room_type'&&hotelId&&<RoomTypePhotoPicker hotelId={hotelId} typeId={target.record.id} photoHash={target.record.photoHash} draft={photo} disabled={saving} onChange={setPhoto} onBusyChange={setPhotoBusy}/>}
   {Object.entries(fieldErrors).flatMap(([field,values])=>values.map((message,index)=>
    <p key={field+'-'+index} role="alert" className="catalog-field-error">{field}: {message}</p>))}
   {error&&<p role="alert" className="auth-error">{error}</p>}
   {rateConflict==='refresh'&&<button type="button" className="btn-inline" disabled={refreshing||!canEditRate} onClick={()=>void refreshRate()}>{refreshing?'Refreshing…':'Refresh current rate'}</button>}
   {rateConflict==='review'&&currentPrice!==null&&<div>
    <p role="status">Current nightly price: PHP {(currentPrice/100).toFixed(2)}. Your draft: PHP {basePrice}.</p>
    <label><input type="checkbox" checked={reviewed} disabled={saving} onChange={e=>setReviewed(e.target.checked)}/>I reviewed the current nightly price.</label>
   </div>}
   <div className="guest-modal-actions"><button type="button" className="btn-inline" disabled={saving} onClick={onClose}>Cancel</button>
    <button type="submit" className="btn-primary" disabled={saving||refreshing||conflictBlocksSave||photoBusy||(target.kind==='room'&&!existing)}><Pencil size={15}/>{saving?'Saving…':'Save changes'}</button></div>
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
