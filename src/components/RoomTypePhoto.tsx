import {useState} from 'react';
import {BedDouble,ImagePlus} from 'lucide-react';
import {prepareRoomTypePhoto,useRoomTypePhoto} from '../api/roomTypePhoto';
import './RoomTypePhoto.css';

type PhotoProps={hotelId:string;typeId?:string;photoHash?:string|null;draft?:string|null;className?:string};

function PhotoImage({src}:{src:string}){
 const [failed,setFailed]=useState(false);
 return failed?<BedDouble size={24} aria-hidden="true"/>:<img src={src} alt="" onError={()=>setFailed(true)} loading="lazy" decoding="async"/>;
}

export function RoomTypePhoto({hotelId,typeId,photoHash,draft,className=''}:PhotoProps){
 const query=useRoomTypePhoto(hotelId,typeId,photoHash,draft===undefined);
 const src=draft===undefined?query.data:draft;
 return <span className={'room-type-photo '+className} aria-hidden="true">
  {src?<PhotoImage key={src} src={src}/>:<BedDouble size={24}/>}
 </span>;
}

export function RoomTypePhotoPicker({hotelId,typeId,photoHash,draft,disabled,onChange,onBusyChange}:PhotoProps&{
 disabled:boolean;onChange:(photo:string|null|undefined)=>void;onBusyChange:(busy:boolean)=>void;
}){
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const hasPicture=draft===undefined?!!photoHash:!!draft;
 async function choose(file?:File){
  if(!file||disabled||busy)return;
  setBusy(true);onBusyChange(true);setError('');
  try{onChange(await prepareRoomTypePhoto(file));}
  catch(cause){setError(cause instanceof Error?cause.message:'Could not prepare room picture.');}
  finally{setBusy(false);onBusyChange(false);}
 }
 return <section className="room-photo-picker" aria-label="Room type picture">
  <div className="room-photo-picker-heading"><strong>Room type picture <small>Optional</small></strong><p>Shown in room selection when creating a booking.</p></div>
  <div className="room-photo-picker-content">
   <RoomTypePhoto hotelId={hotelId} typeId={typeId} photoHash={photoHash} draft={draft} className="room-type-photo--preview"/>
   <div className="room-photo-picker-controls">
    <label className="room-photo-upload"><ImagePlus size={16}/> {hasPicture?'Replace picture':'Choose picture'}
     <input type="file" accept="image/png,image/jpeg,image/webp" disabled={disabled||busy} onChange={event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';void choose(file);}}/>
    </label>
    {hasPicture&&<button type="button" className="btn-inline" disabled={disabled||busy} onClick={()=>{setError('');onChange(null);}}>Remove picture</button>}
    {draft!==undefined&&<button type="button" className="btn-inline" disabled={disabled||busy} onClick={()=>{setError('');onChange(undefined);}}>Undo change</button>}
    <small>JPG, PNG or WebP · automatically resized and compressed.</small>
   </div>
  </div>
  {busy&&<p role="status">Preparing room picture…</p>}
  {error&&<p className="auth-error" role="alert">{error}</p>}
 </section>;
}
