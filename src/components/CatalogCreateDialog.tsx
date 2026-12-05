import {useEffect,useState,type FormEvent} from 'react';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {Plus,X} from 'lucide-react';
import {ApiError} from '../api/http';
import {fetchSubscriptionCapacity,capacityBlocked} from '../api/subscriptionCapacity';
import {SubscriptionCapacityMeter} from './SubscriptionCapacityMeter';
import {createLiveRoom,createLiveRoomType,type LiveRoomType,type BedNamingStrategy} from '../api/liveCatalog';
import {useHotelAuth} from './AuthProvider';
import {RoomTypePhotoPicker} from './RoomTypePhoto';

export type CatalogCreateMode='room'|'type';

interface Props{
 mode:CatalogCreateMode;
 roomTypes:LiveRoomType[];
 onClose:()=>void;
 onCreated:()=>void;
}

export function CatalogCreateDialog({mode,roomTypes,onClose,onCreated}:Props){
 const {hotelId,user}=useHotelAuth();
 const queryClient=useQueryClient();
 const authorized=!!user?.hotels.some(h=>h.id===hotelId&&(h.role==='admin'||h.permissions?.includes('rooms.catalog_manage')===true));
 const capacity=useQuery({queryKey:['subscription-capacity',hotelId],queryFn:({signal})=>fetchSubscriptionCapacity(hotelId!,signal),enabled:authorized&&!!hotelId&&mode==='room',retry:false,staleTime:0});
 const usage=capacity.isError?undefined:capacity.data?.data;
 const roomFull=mode==='room'&&capacityBlocked(usage,'rooms');
 const [name,setName]=useState('');
 const [occupancy,setOccupancy]=useState('2');
 const [number,setNumber]=useState('');
 const [roomTypeId,setRoomTypeId]=useState(roomTypes[0]?.id??'');
 const [floor,setFloor]=useState('');
 const [notes,setNotes]=useState('');
 const [area,setArea]=useState('');
 const [color,setColor]=useState<string|null>(null);
 const [bedCount,setBedCount]=useState('1');
 const [strategy,setStrategy]=useState<BedNamingStrategy>('numbers');
 const [customNames,setCustomNames]=useState('');
 const count=Number(bedCount);
 const bedNames=strategy==='custom'?customNames.split(',').map(value=>value.trim()):Array.from({length:Number.isInteger(count)&&count>=1&&count<=26?count:0},(_,i)=>'Bed '+(strategy==='numbers'?String(i+1):String.fromCharCode(65+i)));
 const [pending,setPending]=useState(false);
 const [photo,setPhoto]=useState<string|null|undefined>(undefined);
 const [photoBusy,setPhotoBusy]=useState(false);
 const [error,setError]=useState('');
 const [fieldErrors,setFieldErrors]=useState<Record<string,string[]>>({});
 // Keep a selection valid if the room types arrive after opening the dialog.
 useEffect(()=>{
  if(!roomTypes.some(t=>t.id===roomTypeId))setRoomTypeId(roomTypes[0]?.id??'');
 },[roomTypes,roomTypeId]);

 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(!authorized||pending||photoBusy||roomFull)return;
  setError('');setFieldErrors({});
  const errors:Record<string,string[]>={};
  if(mode==='type'){
   if(!name.trim()||name.trim().length>120)errors.name=['Enter a room type name (1–120 characters).'];
   const cap=Number(occupancy);
   if(!Number.isInteger(cap)||cap<1||cap>65535)errors.maxOccupancy=['Capacity must be between 1 and 65,535.'];
  }else{
   if(!roomTypeId||!roomTypes.some(type=>type.id===roomTypeId))errors.roomTypeId=['Choose a registered room type.'];
   if(!number.trim()||number.trim().length>32)errors.number=['Enter a room number (1–32 characters).'];
   if(floor.trim()!==''&&(!/^\d+$/.test(floor.trim())||Number(floor)>65535))errors.floor=['Floor must be a whole number from 0 to 65,535.'];
  }
  if(mode==='room'){
   if(area!==''&&(!/^\d+(\.\d{1,2})?$/.test(area)||Number(area)<0.01||Number(area)>99999999.99))errors.areaSqm=['Enter a positive area with up to two decimal places.'];
   if(!Number.isInteger(count)||count<1||count>26)errors.bedNames=['Choose between 1 and 26 beds.'];
   else if(bedNames.length!==count||bedNames.some(n=>!n||n.length>64)||new Set(bedNames.map(n=>n.toLowerCase())).size!==bedNames.length)errors.bedNames=['Enter one unique name per bed (up to 64 characters).'];
  }
  if(Object.keys(errors).length){setFieldErrors(errors);return;}
  setPending(true);
  try{
   if(mode==='type')await createLiveRoomType({name:name.trim(),maxOccupancy:Number(occupancy),...(photo!==undefined?{photo}:{})});
   else await createLiveRoom({roomTypeId,number:number.trim(),floor:floor.trim()===''?null:Number(floor),notes:notes.trim()||null,areaSqm:area===''?null:Number(area),color,bedNamingStrategy:strategy,bedNames});
   // Refresh every catalogue view. No live cache may retain old counts.
   await Promise.all([
    queryClient.invalidateQueries({queryKey:['subscription-capacity',hotelId]}),
    queryClient.invalidateQueries({queryKey:['live-catalog']}),
    queryClient.invalidateQueries({queryKey:['live','room-calendar',hotelId]}),
    queryClient.invalidateQueries({queryKey:['live-rooms']}),
    queryClient.invalidateQueries({queryKey:['live-room-types']}),
    queryClient.invalidateQueries({queryKey:['live','room-types',hotelId]}),
   ]);
   onCreated();
  }catch(caught){
   if(caught instanceof ApiError){
    setFieldErrors(caught.fieldErrors??{});
    setError(caught.status===403?'Your account is not authorized to manage the selected hotel.':caught.message);
   }else setError(caught instanceof Error?caught.message:'Could not save the catalogue entry.');
  }finally{setPending(false);}
 }

 if(!authorized)return null;
 return <div className="guest-modal-backdrop" role="presentation">
  <section className="guest-modal" role="dialog" aria-modal="true" aria-labelledby="catalog-create-title">
   <div className="catalog-modal-heading"><h3 id="catalog-create-title">{mode==='type'?'Add room type':'Create room'}</h3><button type="button" className="icon-btn" aria-label="Close form" disabled={pending} onClick={onClose}><X size={19}/></button></div>
   {mode==='type'&&<p>Create a room category for this hotel.</p>}
   <form onSubmit={e=>void submit(e)}>
    <div className="guest-fields">
     {mode==='type'?<>
      <label>Room type name<input autoFocus maxLength={120} value={name} onChange={e=>setName(e.target.value)} disabled={pending} required placeholder="Standard"/></label>
      <label>Maximum occupants<input type="number" min={1} max={65535} step={1} value={occupancy} onChange={e=>setOccupancy(e.target.value)} disabled={pending} required/></label>
     </>:<>
      <div style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:16,gridColumn:'1 / -1'}}>
       <label>Room name / number<input autoFocus maxLength={32} value={number} onChange={e=>setNumber(e.target.value)} disabled={pending} required placeholder="201"/></label>
       <label>Floor (optional)<input type="number" min={0} max={65535} step={1} value={floor} onChange={e=>setFloor(e.target.value)} disabled={pending} placeholder="Unassigned"/></label>
      </div>
      <label style={{gridColumn:'1 / -1'}}>Notes<textarea maxLength={4000} rows={3} value={notes} onChange={e=>setNotes(e.target.value)} disabled={pending}/></label>
      <label>Area (m²)<input type="number" min={0.01} max={99999999.99} step={0.01} value={area} onChange={e=>setArea(e.target.value)} disabled={pending}/></label>
      <fieldset style={{gridColumn:'1 / -1',minWidth:0,border:0,padding:0,margin:0}}>
       <legend>Color</legend>
       <div style={{display:'flex',flexWrap:'wrap',gap:8,marginTop:8}}>
        {[null,'#FF626B','#FF921C','#FFB800','#F4CE00','#96DF00','#00D879','#00C992','#00C8BB','#00CDE3','#00B5EF','#509AF3','#8580EF','#A280EF','#B976EE','#E66BE7','#F568B2','#FF5B84','#FFC5D0','#FFDAA5','#FFE58D','#D7F99E','#A7EFD6','#B1E4F5','#DCD4FF','#D4D4D4','#B55408','#9C9DA4'].map(value=><button key={value??'none'} type="button" aria-label={value?'Room color '+value:'No room color'} aria-pressed={color===value} disabled={pending} onClick={()=>setColor(value)} style={{width:36,height:36,borderRadius:'50%',background:value??'transparent',border:'1px solid currentColor',outline:color===value?'2px solid currentColor':undefined,outlineOffset:2,color:value?'#202020':undefined}}>{color===value?'✓':value===null?'∕':''}</button>)}
       </div>
      </fieldset>
      <label style={{gridColumn:'1 / -1'}}>Room type<select value={roomTypeId} disabled={pending||roomTypes.length===0} onChange={e=>setRoomTypeId(e.target.value)} required>
       {roomTypes.length===0?<option value="">Create a room type first</option>:roomTypes.map(type=><option key={type.id} value={type.id}>{type.name}</option>)}
      </select></label>
      <div style={{gridColumn:'1 / -1',borderTop:'1px solid currentColor',paddingTop:12}}>Beds</div>
      <label>Number of beds<input type="number" min={1} max={26} step={1} value={bedCount} onChange={e=>setBedCount(e.target.value)} disabled={pending} required/></label>
      <label>Naming strategy<select value={strategy} onChange={e=>{const value=e.target.value;if(value==='numbers'||value==='letters'||value==='custom')setStrategy(value);}} disabled={pending}><option value="numbers">Numbers</option><option value="letters">Letters</option><option value="custom">Custom</option></select></label>
      {strategy==='custom'&&<label style={{gridColumn:'1 / -1'}}>Custom bed names<input value={customNames} onChange={e=>setCustomNames(e.target.value)} disabled={pending} placeholder="Window bed, Door bed" required/></label>}
      <div style={{gridColumn:'1 / -1',overflowWrap:'anywhere'}} aria-live="polite">Preview: {bedNames.filter(Boolean).join(', ')||'—'}</div>
     </>}
    </div>
    {mode==='type'&&hotelId&&<RoomTypePhotoPicker hotelId={hotelId} draft={photo} disabled={pending} onChange={setPhoto} onBusyChange={setPhotoBusy}/>}
    {mode==='room'&&usage?.assigned&&<div className="hotel-capacity-notice"><SubscriptionCapacityMeter label="Registered rooms" resource={usage.rooms} enforced={usage.enforced}/>{roomFull&&<p>Room limit reached. Contact your PMS provider to increase capacity.</p>}</div>}
    {Object.entries(fieldErrors).map(([field,messages])=>messages.map((message,i)=><p key={field+'-'+i} className="catalog-field-error" role="alert">{field}: {message}</p>))}
    {error&&<p className="auth-error" role="alert">{error}</p>}
    <div className="guest-modal-actions"><button type="button" className="btn-inline" disabled={pending} onClick={onClose}>Cancel</button>
     <button className="btn-primary" type="submit" disabled={pending||photoBusy||roomFull||(mode==='room'&&roomTypes.length===0)}>{mode==='type'&&<Plus size={16}/>} {pending?'Saving…':mode==='type'?'Create room type':'Create room'}</button>
    </div>
   </form>
  </section>
 </div>;
}
