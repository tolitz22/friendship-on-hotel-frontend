import {z} from 'zod';
import {getJson} from './http';
import {hotelPath,readSession} from './session';

const count=z.number().int().nonnegative();
const minor=z.number().int();
const rate=z.number().finite().nullable();
const channel=z.object({
 channel:z.enum(['direct','walk_in','website','ota','other','unknown']),
 bookings:count,cancelled:count,noShows:count,eligibleForValue:count,pricedBookings:count,
 bookingValueMinor:minor,postedRoomRevenueMinor:minor.nullable(),
 cancellationRate:rate,averageBookingValueMinor:minor.nullable(),revenueShare:rate,
});
const schema=z.object({data:z.object({
 hotelId:z.string(),from:z.iso.date(),to:z.iso.date(),currency:z.string().regex(/^[A-Z]{3}$/),
 complimentary:z.object({
  roomReservations:count,bookedRoomNights:count,checkedOutScheduledRoomNights:count,
  arrivalRoomReservations:count,arrivalCohortWaivedValueMinor:count.nullable(),
  arrivalCohortMissingValueCount:count,
 }).optional(),
 channels:z.array(channel).length(6),sources:z.array(z.object({source:z.string(),channel:channel.shape.channel,bookings:count,cancelled:count,cancellationRate:rate})),
 postedRoomRevenueMinor:minor.nullable(),unattributedRevenueMinor:minor.nullable(),
 website:z.object({checkoutStarts:count,confirmedCheckouts:count,checkoutConversionRate:rate,visitorConversionRate:z.null()}),
})});
export async function getBookingChannelAnalytics(hotelId:string,from:string,to:string){
 if(readSession().hotelId!==hotelId)throw new Error('Selected hotel changed.');
 const params=new URLSearchParams({from,to});
 const {data}=schema.parse(await getJson<unknown>(hotelPath('/reports/booking-channel-analytics')+'?'+params));
 if(data.hotelId!==hotelId||data.from!==from||data.to!==to||new Set(data.channels.map(r=>r.channel)).size!==6)
  throw new Error('Channel analytics do not match the requested hotel or dates.');
 return data;
}
