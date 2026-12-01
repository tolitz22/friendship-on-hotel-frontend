import {useId,useState} from 'react';
import {Check,ChevronDown,Search,X} from 'lucide-react';
import './StaffMultiSelect.css';

type StaffOption={id:string;name:string;detail?:string};
type Props={label:string;value:readonly string[];options:readonly StaffOption[];selectedOptions?:readonly StaffOption[];disabled?:boolean;onChange:(ids:string[])=>void};

export function StaffMultiSelect({label,value,options,selectedOptions=[],disabled=false,onChange}:Props){
 const id=useId();
 const [open,setOpen]=useState(false);
 const [search,setSearch]=useState('');
 const selected=new Set(value);
 const names=new Map([...selectedOptions,...options].map(option=>[option.id,option]));
 const filtered=options.filter(option=>option.name.toLowerCase().includes(search.trim().toLowerCase()));
 const toggle=(staffId:string)=>{
  if(disabled)return;
  if(selected.has(staffId))onChange(value.filter(item=>item!==staffId));
  else if(value.length<20)onChange([...value,staffId]);
 };
 return <div className="staff-multi" onKeyDown={event=>{if(event.key==='Escape'&&open){event.stopPropagation();setOpen(false);setSearch('');}}}>
  <span id={id+'-label'} className="staff-multi-label">{label}</span>
  <div className="staff-multi-field" role="group" aria-labelledby={id+'-label'}>
   {value.map(staffId=><span key={staffId} className="staff-multi-chip">{names.get(staffId)?.name??'Staff #'+staffId}<button type="button" disabled={disabled} aria-label={'Remove '+(names.get(staffId)?.name??'staff #'+staffId)} onClick={()=>toggle(staffId)}><X size={14}/></button></span>)}
   <button type="button" className="staff-multi-trigger" disabled={disabled} aria-expanded={open&&!disabled} aria-controls={id+'-options'} onClick={()=>{setOpen(v=>!v);setSearch('');}}>{value.length?'Add staff':'Select staff'}<ChevronDown size={15}/></button>
  </div>
  {open&&!disabled&&<div id={id+'-options'} className="staff-multi-menu">
   <div className="staff-multi-search"><Search size={16}/><input autoFocus value={search} onChange={event=>setSearch(event.target.value)} aria-label="Search staff" placeholder="Search staff…"/></div>
   <div className="staff-multi-list" role="group" aria-label="Available staff">
    {filtered.map(option=><button type="button" key={option.id} className="staff-multi-option" aria-pressed={selected.has(option.id)} disabled={!selected.has(option.id)&&value.length>=20} onClick={()=>toggle(option.id)}><span className="staff-multi-check">{selected.has(option.id)&&<Check size={14}/>}</span><span>{option.name}{option.detail&&<small>{option.detail}</small>}</span></button>)}
    {!filtered.length&&<p role="status">No staff found.</p>}
   </div>
   <button type="button" className="staff-multi-done btn-inline" onClick={()=>{setOpen(false);setSearch('');}}>Done</button>
  </div>}
  <small className="staff-multi-hint">{value.length?value.length+' selected':'Unassigned'} · Select up to 20 staff</small>
 </div>;
}
