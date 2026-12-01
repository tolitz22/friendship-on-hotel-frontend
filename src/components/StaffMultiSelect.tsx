import {useId,useRef,useState} from 'react';
import {Check,ChevronDown,X} from 'lucide-react';
import './StaffMultiSelect.css';

type StaffOption={id:string;name:string;detail?:string};
type Props={label:string;value:readonly string[];options:readonly StaffOption[];selectedOptions?:readonly StaffOption[];disabled?:boolean;onChange:(ids:string[])=>void};

export function StaffMultiSelect({label,value,options,selectedOptions=[],disabled=false,onChange}:Props){
 const id=useId();
 const input=useRef<HTMLInputElement>(null);
 const menu=useRef<HTMLDivElement>(null);
 const [open,setOpen]=useState(false);
 const [search,setSearch]=useState('');
 const selected=new Set(value);
 const names=new Map([...selectedOptions,...options].map(option=>[option.id,option]));
 const filtered=options.filter(option=>option.name.toLowerCase().includes(search.trim().toLowerCase()));
 const close=()=>{setOpen(false);setSearch('');};
 const toggle=(staffId:string)=>{
  if(disabled)return;
  if(selected.has(staffId))onChange(value.filter(item=>item!==staffId));
  else if(value.length<20)onChange([...value,staffId]);
 };
 const choose=(staffId:string)=>{toggle(staffId);setSearch('');input.current?.focus();};
 return <div className="staff-multi" onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))close();}}
  onKeyDown={event=>{if(event.key==='Escape'&&open){event.preventDefault();event.stopPropagation();input.current?.focus();close();}}}>
  <div className="staff-multi-heading"><label htmlFor={id+'-input'} className="staff-multi-label">{label}</label><small>{value.length?value.length+' selected':'Unassigned'}</small></div>
  <div className="staff-multi-field" role="group" aria-label={label}>
   <div className="staff-multi-chips">
    {value.map(staffId=><span key={staffId} className="staff-multi-chip"><span>{names.get(staffId)?.name??'Staff #'+staffId}</span><button type="button" disabled={disabled} aria-label={'Remove '+(names.get(staffId)?.name??'staff #'+staffId)} onClick={()=>toggle(staffId)}><X size={13}/></button></span>)}
    <input id={id+'-input'} ref={input} className="staff-multi-input" type="search" autoComplete="off" disabled={disabled} value={search}
     placeholder={value.length?'Add staff…':'Search and select staff…'} aria-label="Search staff" aria-expanded={open&&!disabled} aria-controls={open&&!disabled?id+'-options':undefined}
     onFocus={()=>setOpen(true)} onClick={()=>setOpen(true)} onChange={event=>{setSearch(event.target.value);setOpen(true);}}
     onKeyDown={event=>{if(event.key==='ArrowDown'){event.preventDefault();if(open)menu.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();else setOpen(true);}
      if(event.key==='Enter'){event.preventDefault();if(open&&filtered.length===1)choose(filtered[0].id);else setOpen(true);}}}/>
   </div>
   <button type="button" className="staff-multi-trigger" disabled={disabled} aria-label={open?'Close staff options':'Open staff options'} aria-expanded={open&&!disabled} aria-controls={open&&!disabled?id+'-options':undefined} onClick={()=>{if(open){close();}else{setOpen(true);input.current?.focus();}}}><ChevronDown size={17} className={open?'staff-multi-chevron-open':undefined}/></button>
  </div>
  {open&&!disabled&&<div id={id+'-options'} className="staff-multi-menu">
   <div className="staff-multi-list" ref={menu} role="group" aria-label="Available staff">
    {filtered.map(option=><button type="button" key={option.id} className="staff-multi-option" aria-pressed={selected.has(option.id)} disabled={!selected.has(option.id)&&value.length>=20} onClick={()=>choose(option.id)}><span className="staff-multi-check">{selected.has(option.id)&&<Check size={13}/>}</span><span className="staff-multi-option-text">{option.name}{option.detail&&<small>{option.detail}</small>}</span></button>)}
    {!filtered.length&&<p role="status">No staff found.</p>}
   </div>
   <div className="staff-multi-menu-footer"><small>{value.length>=20?'Selection limit reached':'Choose one or more staff'}</small><button type="button" className="staff-multi-done" onClick={()=>{input.current?.focus();close();}}>Done</button></div>
  </div>}
 </div>;
}
