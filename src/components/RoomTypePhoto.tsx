import {useId,useRef,useState} from 'react';
import {BedDouble,CheckCircle2,ImagePlus,LoaderCircle,Trash2,Undo2,UploadCloud} from 'lucide-react';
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
 const [dragging,setDragging]=useState(false);
 const [filename,setFilename]=useState('');
 const fileInput=useRef<HTMLInputElement>(null);
 const processing=useRef(false);
 const dragDepth=useRef(0);
 const descriptionId=useId();
 const hasPicture=draft===undefined?!!photoHash:!!draft;
 const inactive=disabled||busy;
 const existing=useRoomTypePhoto(hotelId,typeId,photoHash,draft===undefined);
 const existingUnavailable=draft===undefined&&hasPicture&&existing.isError;
 async function choose(file?:File){
  if(!file||disabled||processing.current)return;
  processing.current=true;setBusy(true);onBusyChange(true);setError('');
  try{
   const prepared=await prepareRoomTypePhoto(file);
   setFilename(file.name);
   onChange(prepared);
  }catch(cause){setError(cause instanceof Error?cause.message:'Could not prepare room picture.');}
  finally{processing.current=false;setBusy(false);onBusyChange(false);}
 }
 function chooseFiles(files:FileList|null){
  if(inactive||processing.current||!files?.length)return;
  if(files.length!==1){setError('Choose one room picture at a time.');return;}
  void choose(files[0]);
 }
 function clearDrag(){dragDepth.current=0;setDragging(false);}
 function reset(value:null|undefined){setError('');setFilename('');onChange(value);}
 return <section className="room-photo-picker" aria-label="Room type picture" aria-busy={busy}>
  <div className="room-photo-picker-heading">
   <div><strong>Room picture</strong><span className="room-photo-optional">Optional</span></div>
   <p id={descriptionId}>Shown to staff when selecting a room for a booking.</p>
  </div>
  <input ref={fileInput} hidden type="file" accept="image/png,image/jpeg,image/webp" disabled={inactive} aria-label="Upload room picture" onChange={event=>{chooseFiles(event.currentTarget.files);event.currentTarget.value='';}}/>
  <div className={'room-photo-droparea'+(dragging&&!inactive?' is-dragging':'')+(hasPicture?' has-picture':'')}
   onDragEnter={event=>{event.preventDefault();if(!inactive&&Array.from(event.dataTransfer.types).includes('Files')){dragDepth.current++;setDragging(true);}}}
   onDragOver={event=>{event.preventDefault();event.dataTransfer.dropEffect=inactive?'none':'copy';}}
   onDragLeave={event=>{event.preventDefault();dragDepth.current=Math.max(0,dragDepth.current-1);if(!dragDepth.current)setDragging(false);}}
   onDrop={event=>{event.preventDefault();clearDrag();chooseFiles(event.dataTransfer.files);}}>
   {hasPicture?<div className="room-photo-preview-row">
    <div className="room-photo-preview-frame">
     <RoomTypePhoto hotelId={hotelId} typeId={typeId} photoHash={photoHash} draft={draft} className="room-type-photo--preview"/>
     {busy&&<span className="room-photo-preview-overlay"><LoaderCircle size={20} className="room-photo-spinner" aria-hidden="true"/></span>}
    </div>
    <div className="room-photo-preview-info">
     <div className="room-photo-file-state">{(!!draft||existing.isSuccess)&&<CheckCircle2 size={16} aria-hidden="true"/>}<strong>{draft?'Picture ready':existingUnavailable?'Picture unavailable':existing.isPending?'Loading picture…':'Current picture'}</strong></div>
     {draft&&filename?<span className="room-photo-filename" title={filename}>{filename}</span>:<span>{existingUnavailable?'Replace the picture or try loading it again.':'Preview of your booking room picture.'}</span>}
     {existingUnavailable&&<button type="button" className="btn-inline" disabled={inactive} onClick={()=>void existing.refetch()}>Retry loading</button>}
     <div className="room-photo-actions">
      <button type="button" className="btn-inline room-photo-replace" disabled={inactive} onClick={()=>fileInput.current?.click()}><ImagePlus size={15}/> Replace</button>
      <button type="button" className="btn-inline room-photo-remove" disabled={inactive} onClick={()=>reset(null)}><Trash2 size={15}/> Remove</button>
     </div>
    </div>
   </div>:<button type="button" className="room-photo-empty" disabled={inactive} aria-describedby={descriptionId} onClick={()=>fileInput.current?.click()}>
    <span className="room-photo-upload-icon">{busy?<LoaderCircle size={24} className="room-photo-spinner" aria-hidden="true"/>:<UploadCloud size={25} aria-hidden="true"/>}</span>
    <strong>{busy?'Preparing picture…':'Click to upload or drag and drop'}</strong>
    <small>JPG, PNG or WebP · up to 15 MB</small>
   </button>}
  </div>
  <div className="room-photo-bottom">
   <small>{draft===null?'Picture will be removed when you save.':draft?'Ready to save with your room type.':hasPicture?'Replace with a new image or remove it.':'No picture? A default room icon will be used.'}</small>
   {draft!==undefined&&<button type="button" className="btn-inline room-photo-undo" disabled={inactive} onClick={()=>reset(undefined)}><Undo2 size={14}/> Undo</button>}
  </div>
  {busy&&<p className="room-photo-status" role="status"><LoaderCircle size={15} className="room-photo-spinner" aria-hidden="true"/> Resizing and compressing your picture…</p>}
  {error&&<p className="auth-error" role="alert">{error}</p>}
 </section>;
}
