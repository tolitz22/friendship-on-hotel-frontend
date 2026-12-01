import {z} from 'zod';
import {getJson} from './http';
import {hotelPath,readSession} from './session';

const id=z.string().regex(/^[1-9]\d*$/);
const holdSchema=z.object({id:z.uuid(),roomTypeId:id,checkIn:z.iso.date(),checkOut:z.iso.date(),
 status:z.enum(['held','expired','released','converted']),expiresAt:z.iso.datetime({offset:true}),inventoryHeld:z.boolean(),bookingEnabled:z.literal(false)});
const responseSchema=z.object({data:z.object({hotelId:id,holds:z.array(holdSchema).max(100),limit:z.literal(100)})});
export type OnlineBookingHold=z.infer<typeof holdSchema>;
export function parseOnlineBookingHolds(body:unknown,hotelId:string){
 const data=responseSchema.parse(body).data;
 if(data.hotelId!==hotelId)throw new Error('Online holds belong to another hotel.');
 if(data.holds.some(h=>h.checkOut<=h.checkIn||h.inventoryHeld!==(h.status==='held')))throw new Error('Inconsistent online hold response.');
 return data;
}
export async function getOnlineBookingHolds(hotelId:string){
 if(readSession().hotelId!==hotelId)throw new Error('The selected hotel changed.');
 return parseOnlineBookingHolds(await getJson<unknown>(hotelPath('/online-booking-holds')),hotelId);
}
