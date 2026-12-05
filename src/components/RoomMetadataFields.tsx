import type {BedNamingStrategy} from '../api/liveCatalog';
import './RoomMetadataFields.css';

export type RoomMetadataDraft={notes:string;area:string;color:string;strategy:BedNamingStrategy;count:string;custom:string};
export function roomBedNames(draft:RoomMetadataDraft):string[]{
 const count=Number(draft.count);
 return draft.strategy==='custom'?draft.custom.split(',').map(n=>n.trim()):Array.from({length:Number.isInteger(count)&&count>=1&&count<=26?count:0},(_,i)=>'Bed '+(draft.strategy==='numbers'?String(i+1):String.fromCharCode(65+i)));
}
export function validateRoomMetadata(draft:RoomMetadataDraft):Record<string,string[]>{
 const errors:Record<string,string[]>={};
 const count=Number(draft.count),names=roomBedNames(draft);
 if(draft.area!==''&&(!/^\d+(\.\d{1,2})?$/.test(draft.area)||Number(draft.area)<0.01||Number(draft.area)>99999999.99))errors.areaSqm=['Enter a positive area with up to two decimal places.'];
 if(draft.color&&!/^#[0-9a-fA-F]{6}$/.test(draft.color))errors.color=['Choose a valid HEX color.'];
 if(!Number.isInteger(count)||count<1||count>26||names.length!==count||names.some(n=>!n||n.length>64)||new Set(names.map(n=>n.toLowerCase())).size!==names.length)errors.bedNames=['Enter one unique name per bed (1–26 beds, up to 64 characters each).'];
 return errors;
}
const palette=['','#FF626B','#FF921C','#FFB800','#F4CE00','#96DF00','#00D879','#00C992','#00C8BB','#00CDE3','#00B5EF','#509AF3','#8580EF','#A280EF','#B976EE','#E66BE7','#F568B2','#FF5B84','#FFC5D0','#FFDAA5','#FFE58D','#D7F99E','#A7EFD6','#B1E4F5','#DCD4FF','#D4D4D4','#B55408','#9C9DA4'];
export function RoomMetadataFields({value,onChange,disabled,section}:{value:RoomMetadataDraft;onChange:(patch:Partial<RoomMetadataDraft>)=>void;disabled:boolean;section:'details'|'beds'}){
 const selected=value.color.toUpperCase();
 const colors=selected&&!palette.includes(selected)?[...palette,selected]:palette;
 if(section==='details')return <>
  <label className="room-meta-full">Notes<textarea rows={2} maxLength={4000} value={value.notes} onChange={e=>onChange({notes:e.target.value})} disabled={disabled} placeholder="Optional room information"/></label>
  <label>Area (m²)<input type="number" min={0.01} max={99999999.99} step={0.01} value={value.area} onChange={e=>onChange({area:e.target.value})} disabled={disabled}/></label>
  <fieldset className="room-meta-full room-meta-colors"><legend>Room color</legend><div className="room-meta-palette">
   {colors.map(color=><button key={color||'none'} type="button" aria-label={color?'Room color '+color:'No room color'} aria-pressed={selected===color} disabled={disabled} onClick={()=>onChange({color})} className="room-meta-swatch" style={{backgroundColor:color||'transparent',color:color?'#202020':undefined}}>{selected===color?'✓':!color?'∕':''}</button>)}
  </div></fieldset>
 </>;
 return <>
  <h4 className="room-meta-full room-meta-heading">Beds</h4>
  <label>Number of beds<input type="number" min={1} max={26} step={1} value={value.count} onChange={e=>onChange({count:e.target.value})} disabled={disabled} required/></label>
  <label>Naming strategy<select value={value.strategy} onChange={e=>{const strategy=e.target.value;if(strategy==='numbers'||strategy==='letters'||strategy==='custom')onChange({strategy});}} disabled={disabled}><option value="numbers">Numbers</option><option value="letters">Letters</option><option value="custom">Custom</option></select></label>
  {value.strategy==='custom'&&<label className="room-meta-full">Custom bed names<input value={value.custom} onChange={e=>onChange({custom:e.target.value})} disabled={disabled} placeholder="Window bed, Door bed" required/></label>}
  <div className="room-meta-full room-meta-preview" aria-live="polite"><span>Preview</span><div>{roomBedNames(value).filter(Boolean).map((name,i)=><span className="room-meta-bed" key={i}>{name}</span>)}</div></div>
 </>;
}
