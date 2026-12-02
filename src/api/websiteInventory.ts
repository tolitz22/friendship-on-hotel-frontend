import {z} from 'zod';
import {getJson,requestJson} from './http';
import {hotelPath,readSession} from './session';

const count=z.number().int().nonnegative();
export const restrictionRules=z.object({
 websiteLimit:count.max(65535).nullable(),staffReserve:count.max(65535),stopSell:z.boolean(),
 closedArrival:z.boolean(),closedDeparture:z.boolean(),minNights:count.min(1).max(31).nullable(),
 maxNights:count.min(1).max(31).nullable(),sameDayCutoff:z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/).nullable(),
});
export type RestrictionRules=z.infer<typeof restrictionRules>;
export const defaultRestrictions:RestrictionRules={websiteLimit:null,staffReserve:0,stopSell:false,closedArrival:false,closedDeparture:false,minNights:null,maxNights:null,sameDayCutoff:null};
const day=restrictionRules.extend({date:z.iso.date(),revision:count,physicalRooms:count,reserved:count,blocked:count,groupHeld:count,websiteHeld:count,remaining:count,overcommitted:z.boolean(),websiteBooked:count,websiteCapacity:count,websiteRemaining:count});
export type WebsiteInventoryDay=z.infer<typeof day>;
const schema=z.object({data:z.object({hotelId:z.string(),roomTypeId:z.string(),from:z.iso.date(),to:z.iso.date(),days:z.array(day).min(1).max(31)})});
export function parseWebsiteInventory(body:unknown,hotelId:string,typeId:string,from:string,to:string){
 const {data}=schema.parse(body);
 const start=Date.parse(from+'T00:00:00Z'),end=Date.parse(to+'T00:00:00Z');
 if(data.hotelId!==hotelId||data.roomTypeId!==typeId||data.from!==from||data.to!==to||data.days.length!==(end-start)/86400000+1
  ||data.days.some((d,i)=>d.date!==new Date(start+i*86400000).toISOString().slice(0,10)||d.websiteRemaining>d.remaining||d.websiteRemaining>d.websiteCapacity))
  throw new Error('Inventory calendar does not match the selected property, room type or dates.');
 return data;
}
function path(hotelId:string,typeId:string){
 if(readSession().hotelId!==hotelId)throw new Error('Selected hotel changed.');
 return hotelPath('/website-inventory/room-types/'+encodeURIComponent(typeId));
}
export async function getWebsiteInventory(hotelId:string,typeId:string,from:string,to:string){
 return parseWebsiteInventory(await getJson<unknown>(path(hotelId,typeId),{from,to}),hotelId,typeId,from,to);
}
export type RestrictionUpdate={from:string;to:string;expectedRevisions:Record<string,number>;rules:RestrictionRules};
export async function saveWebsiteInventory(hotelId:string,typeId:string,body:RestrictionUpdate){
 return parseWebsiteInventory(await requestJson<unknown>(path(hotelId,typeId),{method:'PUT',body}),hotelId,typeId,body.from,body.to);
}
