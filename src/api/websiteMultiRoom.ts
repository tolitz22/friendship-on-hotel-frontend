import {z} from 'zod';
import {getJson,requestJson} from './http';
import {hotelPath,readSession} from './session';
const minor=z.number().int().nonnegative().max(1000000000000);
const room=z.object({roomTypeId:z.string(),roomName:z.string(),adults:z.number().int().positive(),children:z.number().int().nonnegative(),roomBaseMinor:minor,taxMinor:minor,roomTotalMinor:minor,securityDepositMinor:minor});
const guest=z.object({firstName:z.string(),lastName:z.string(),email:z.string(),phone:z.string(),occupants:z.array(z.object({firstName:z.string(),lastName:z.string()}))});
const checkout=z.object({id:z.uuid(),status:z.enum(['held','pending','confirmed','released','expired','rejected']),checkIn:z.iso.date(),checkOut:z.iso.date(),currency:z.literal('PHP'),roomTotalMinor:minor,securityDepositMinor:minor,advanceMinor:z.literal(0),dueAtHotelMinor:minor,rooms:z.array(room).min(2).max(4),paymentChoice:z.literal('hotel'),confirmationMode:z.literal('manual'),expiresAt:z.iso.datetime({offset:true}),groupReference:z.string().nullable(),inventoryHeld:z.boolean()});
const staff=checkout.extend({guest:guest.nullable(),groupId:z.string().nullable()});
const schema=z.object({data:z.object({hotelId:z.string(),enabled:z.boolean(),checkouts:z.array(staff).max(100)})});
export type MultiRoomCheckout=z.infer<typeof staff>;
function valid(c:z.infer<typeof checkout>){
 return c.checkIn<c.checkOut&&c.rooms.every(r=>r.roomBaseMinor+r.taxMinor===r.roomTotalMinor)
 &&c.rooms.reduce((s,r)=>s+r.roomTotalMinor,0)===c.roomTotalMinor
 &&c.rooms.reduce((s,r)=>s+r.securityDepositMinor,0)===c.securityDepositMinor
 &&c.roomTotalMinor+c.securityDepositMinor===c.dueAtHotelMinor
 &&c.inventoryHeld===['held','pending'].includes(c.status)
 &&(c.status==='confirmed')===(c.groupReference!==null);
}
export function parseMultiRoomCheckouts(body:unknown,hotelId:string){
 const {data}=schema.parse(body);
 if(data.hotelId!==hotelId||data.checkouts.some(c=>!valid(c)||(c.status==='confirmed')!==(c.groupId!==null)||(c.status==='pending')!==(c.guest!==null)||c.guest!==null&&c.guest.occupants.length!==c.rooms.length-1))throw new Error('Inconsistent multi-room checkout response.');
 return data;
}
function path(hotelId:string){if(readSession().hotelId!==hotelId)throw new Error('Selected hotel changed.');return hotelPath('/website-multi-room');}
export async function getMultiRoomCheckouts(hotelId:string){return parseMultiRoomCheckouts(await getJson<unknown>(path(hotelId)),hotelId);}
export async function decideMultiRoom(hotelId:string,id:string,decision:'confirm'|'reject'){
 const {data}=z.object({data:checkout}).parse(await requestJson<unknown>(path(hotelId)+'/'+encodeURIComponent(id)+'/'+decision,{method:'POST'}));
 if(data.id!==id||!valid(data)||data.status!==(decision==='confirm'?'confirmed':'rejected'))throw new Error('Unexpected checkout result. Refresh before retrying.');
 return data;
}
