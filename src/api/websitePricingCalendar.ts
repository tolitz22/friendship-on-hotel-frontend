import {z} from 'zod';
import {getJson} from './http';
import {hotelPath,readSession} from './session';
const id=z.string().regex(/^[1-9]\d*$/);
const date=z.iso.date(),minor=z.number().int().positive().max(1000000000000).nullable();
const query=z.object({from:date,to:date,roomTypeId:id,nights:z.number().int().min(1).max(31),adults:z.number().int().min(1).max(65535),children:z.number().int().min(0).max(65535),websitePromoCode:z.string().regex(/^[A-Za-z0-9_-]{3,32}$/).optional()});
export type PricingCalendarInput=z.infer<typeof query>;
const day=z.object({date,checkOut:date,available:z.boolean(),status:z.enum(['available','unavailable','price_unavailable']),regularStayTotalMinor:minor,promotionalStayTotalMinor:minor,stayTotalMinor:minor,firstNightMinor:minor,promotionApplied:z.boolean()});
const schema=z.object({data:z.object({hotelId:id,roomTypeId:id,roomName:z.string(),currency:z.string().regex(/^[A-Z]{3}$/),timeZone:z.string(),hotelToday:date,from:date,to:date,nights:z.number().int(),adults:z.number().int(),children:z.number().int(),promotionRequested:z.boolean(),days:z.array(day).min(1).max(31),advisoryOnly:z.literal(true),inventoryHeld:z.literal(false)})});
export type PricingCalendarDay=z.infer<typeof day>;
const stamp=(value:string)=>Date.parse(value+'T00:00:00Z');
const iso=(time:number)=>new Date(time).toISOString().slice(0,10);
export function parsePricingCalendar(body:unknown,hotelId:string,input:PricingCalendarInput){
 const {data}=schema.parse(body);
 if(data.hotelId!==hotelId||data.roomTypeId!==input.roomTypeId||data.from!==input.from||data.to!==input.to||data.nights!==input.nights||data.adults!==input.adults||data.children!==input.children||data.promotionRequested!==!!input.websitePromoCode||data.days.length!==(stamp(input.to)-stamp(input.from))/86400000+1)throw new Error('Calendar does not match the requested search.');
 for(const [i,d] of data.days.entries()){
  if(d.date!==iso(stamp(input.from)+i*86400000)||d.checkOut!==iso(stamp(d.date)+input.nights*86400000)||d.available!==(d.status==='available')||d.available!==(d.stayTotalMinor!==null)||d.available!==(d.firstNightMinor!==null)||d.promotionApplied!==(d.promotionalStayTotalMinor!==null)||d.stayTotalMinor!==(d.promotionalStayTotalMinor??d.regularStayTotalMinor)||(!input.websitePromoCode&&d.promotionApplied)||(d.firstNightMinor!==null&&d.stayTotalMinor!==null&&d.firstNightMinor>d.stayTotalMinor))throw new Error('Inconsistent calendar availability or pricing.');
 }
 return data;
}
export async function getPricingCalendar(hotelId:string,input:PricingCalendarInput){
 if(readSession().hotelId!==hotelId)throw new Error('Selected hotel changed.');
 return parsePricingCalendar(await getJson<unknown>(hotelPath('/online-booking-preview/availability-calendar'),query.parse(input)),hotelId,input);
}
