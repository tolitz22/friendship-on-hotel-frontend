import {z} from 'zod';
import {getJson} from './http';
import {hotelPath,readSession} from './session';

const count=z.number().int().nonnegative();
const rate=z.number().min(0).max(100).nullable();
const code=z.string().regex(/^[a-z0-9_-]+$/);
const schema=z.object({data:z.object({
 hotelId:z.string(),from:z.iso.date(),to:z.iso.date(),trackingEnabled:z.boolean(),
 retentionDays:count,rangeMayBePruned:z.boolean(),sessions:count,availabilitySearches:count,
 roomSelections:count,checkoutSessions:count,submittedSessions:count,confirmedSessions:count,
 abandonedCheckoutSessions:count,sessionConversionRate:rate,campaignsTruncated:z.boolean(),
 campaigns:z.array(z.object({source:code,medium:code,campaign:code,sessions:count,confirmedSessions:count,conversionRate:rate})).max(20),
})});

export function parseWebsiteConversion(body:unknown,hotelId:string,from:string,to:string){
 const {data}=schema.parse(body);
 if(data.hotelId!==hotelId||data.from!==from||data.to!==to)throw new Error('Website conversion does not match the selected hotel or dates.');
 if([data.availabilitySearches,data.roomSelections,data.checkoutSessions].some(n=>n>data.sessions)
  ||data.submittedSessions>data.checkoutSessions||data.confirmedSessions>data.submittedSessions
  ||data.abandonedCheckoutSessions+data.confirmedSessions>data.checkoutSessions
  ||data.campaigns.some(c=>c.confirmedSessions>c.sessions)
  ||data.campaigns.reduce((n,c)=>n+c.sessions,0)>data.sessions
  ||(data.sessions===0)!==(data.sessionConversionRate===null))
  throw new Error('Website conversion totals are inconsistent.');
 return data;
}
export async function getWebsiteConversion(hotelId:string,from:string,to:string){
 if(readSession().hotelId!==hotelId)throw new Error('Selected hotel changed.');
 return parseWebsiteConversion(await getJson<unknown>(hotelPath('/reports/website-conversion')+'?'+new URLSearchParams({from,to})),hotelId,from,to);
}
