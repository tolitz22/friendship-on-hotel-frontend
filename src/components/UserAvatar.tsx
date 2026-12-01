import {useEffect,useRef,useState} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {Camera,ImagePlus,Trash2,X} from 'lucide-react';
import {prepareUserAvatar,saveUserAvatar,useUserAvatar} from '../api/userAvatar';
import './UserAvatar.css';

function AvatarMark({src,name,className}:{src?:string|null;name:string;className:string}){
 const [failed,setFailed]=useState(false);
 const initials=name.trim().split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]??'').join('').toUpperCase()||'U';
 return <span className={'user-avatar-mark '+className} aria-hidden="true">{src&&!failed?<img src={src} alt="" decoding="async" onError={()=>setFailed(true)}/>:initials}</span>;
}
export function UserAvatar({src,name,className=''}:{src?:string|null;name:string;className?:string}){
 return <AvatarMark key={src??'default'} src={src} name={name} className={className}/>;
}

export function UserAvatarDialog({userId,name,email,onClose}:{userId:string;name:string;email:string;onClose:()=>void}){
 const query=useUserAvatar(userId);
 const client=useQueryClient();
 const dialog=useRef<HTMLDialogElement>(null);
 const input=useRef<HTMLInputElement>(null);
 const processing=useRef(false);
 const [draft,setDraft]=useState<string|null|undefined>(undefined);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const preview=draft===undefined?query.data?.data:draft;
 useEffect(()=>{
  const node=dialog.current;
  if(node&&!node.open)node.showModal();
  return ()=>{if(node?.open)node.close();};
 },[]);
 async function choose(file?:File){
  if(!file||processing.current)return;
  processing.current=true;setBusy(true);setError('');setNotice('');
  try{setDraft(await prepareUserAvatar(file));}
  catch(cause){setError(cause instanceof Error?cause.message:'Could not prepare picture.');}
  finally{processing.current=false;setBusy(false);}
 }
 async function save(){
  if(draft===undefined||processing.current)return;
  processing.current=true;setBusy(true);setError('');setNotice('');
  try{await saveUserAvatar(client,userId,draft);setNotice(draft?'Profile picture saved.':'Profile picture removed.');setDraft(undefined);}
  catch(cause){setError(cause instanceof Error?cause.message:'Could not save profile picture.');}
  finally{processing.current=false;setBusy(false);}
 }
 return <dialog ref={dialog} className="user-avatar-dialog" aria-labelledby="user-avatar-title" onCancel={event=>{event.preventDefault();if(!busy)onClose();}}>
  <header><div><h2 id="user-avatar-title">My profile</h2><p>Manage your personal profile picture.</p></div><button className="icon-btn" type="button" aria-label="Close profile" disabled={busy} onClick={onClose}><X size={20}/></button></header>
  <div className="user-avatar-preview">
   <div className="user-avatar-preview-wrap"><UserAvatar src={preview} name={name} className="user-avatar-large"/><button className="user-avatar-camera" type="button" disabled={busy} aria-label="Choose profile picture" onClick={()=>input.current?.click()}><Camera size={17}/></button></div>
   <strong>{name}</strong><span>{email}</span>
  </div>
  <input ref={input} type="file" hidden accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={event=>{const file=event.currentTarget.files?.[0];event.currentTarget.value='';void choose(file);}}/>
  <div className="user-avatar-upload-actions">
   <button type="button" className="btn-inline" disabled={busy} onClick={()=>input.current?.click()}><ImagePlus size={16}/> {preview?'Replace picture':'Upload picture'}</button>
   {preview&&<button type="button" className="btn-inline user-avatar-remove" disabled={busy} onClick={()=>{setDraft(null);setError('');setNotice('');}}><Trash2 size={16}/> Remove</button>}
  </div>
  <p className="user-avatar-hint">JPG, PNG or WebP · up to 3 MB. Automatically cropped and optimized for small displays.</p>
  {query.isPending&&<p role="status">Loading profile picture…</p>}
  {query.isError&&<p role="alert">Could not load saved picture. <button type="button" className="btn-inline" disabled={busy} onClick={()=>void query.refetch()}>Retry</button></p>}
  {busy&&<p role="status">Processing profile picture…</p>}
  {error&&<p role="alert" className="auth-error">{error}</p>}
  {notice&&<p role="status" className="guest-info">{notice}</p>}
  <footer>
   {draft!==undefined&&<button type="button" className="btn-inline" disabled={busy} onClick={()=>{setDraft(undefined);setError('');}}>Undo</button>}
   <button type="button" className="btn-inline" disabled={busy} onClick={onClose}>{draft===undefined?'Close':'Cancel'}</button>
   <button type="button" className="btn-primary" disabled={busy||draft===undefined} onClick={()=>void save()}>Save picture</button>
  </footer>
 </dialog>;
}
