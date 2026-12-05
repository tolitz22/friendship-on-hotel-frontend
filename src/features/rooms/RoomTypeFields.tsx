import type {RoomKind} from '../../api/liveCatalog';

type Draft={name:string;roomKind:RoomKind;baseOccupancy:string;maxOccupancy:string;basePrice:string};
type Props=Draft&{onName:(v:string)=>void;onRoomKind:(v:RoomKind)=>void;onBaseOccupancy:(v:string)=>void;onMaxOccupancy:(v:string)=>void;onBasePrice:(v:string)=>void;showPrice:boolean;disabled:boolean};

export function parseNightlyMinor(value:string):number {
 const [whole,fraction='']=value.trim().split('.');
 return Number(whole)*100+Number(fraction.padEnd(2,'0'));
}

export function validateRoomTypeFields(draft:Draft,showPrice:boolean):Record<string,string[]> {
 const errors:Record<string,string[]>={};
 const max=Number(draft.maxOccupancy),base=Number(draft.baseOccupancy);
 if(!draft.name.trim()||draft.name.trim().length>120)errors.name=['Enter a room type name (1–120 characters).'];
 if(!Number.isInteger(max)||max<1||max>65535)errors.maxOccupancy=['Maximum occupancy must be between 1 and 65,535.'];
 if(!Number.isInteger(base)||base<1||base>max)errors.baseOccupancy=['Base occupancy must be at least 1 and cannot exceed maximum occupancy.'];
 if(showPrice&&(!/^\d+(?:\.\d{1,2})?$/.test(draft.basePrice.trim())||parseNightlyMinor(draft.basePrice)>100000000000))errors.baseNightlyMinor=['Enter a valid nightly price with up to two decimal places.'];
 return errors;
}

export function RoomTypeFields(p:Props){
 return <>
  <h4 style={{gridColumn:'1 / -1'}}>Room Details</h4>
  <label>Room type name<input autoFocus required maxLength={120} value={p.name} onChange={e=>p.onName(e.target.value)} disabled={p.disabled} placeholder="Standard"/></label>
  <label>Room kind<select value={p.roomKind} onChange={e=>p.onRoomKind(e.target.value==='shared'?'shared':'private')} disabled={p.disabled}><option value="private">Private</option><option value="shared">Shared</option></select></label>
  <h4 style={{gridColumn:'1 / -1'}}>Pricing &amp; Occupancy</h4>
  {p.showPrice&&<label>Base price per night (PHP)<input inputMode="decimal" required value={p.basePrice} onChange={e=>p.onBasePrice(e.target.value)} disabled={p.disabled} placeholder="1500.00"/></label>}
  <label>Base occupancy (adults)<input type="number" required min={1} max={65535} step={1} value={p.baseOccupancy} onChange={e=>p.onBaseOccupancy(e.target.value)} disabled={p.disabled}/></label>
  <label>Maximum occupants<input type="number" required min={1} max={65535} step={1} value={p.maxOccupancy} onChange={e=>p.onMaxOccupancy(e.target.value)} disabled={p.disabled}/></label>
 </>;
}
