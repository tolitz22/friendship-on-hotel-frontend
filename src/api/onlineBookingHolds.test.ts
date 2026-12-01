import {describe,it,expect} from 'vitest';
import {parseOnlineBookingHolds} from './onlineBookingHolds';
const hold={id:'123e4567-e89b-42d3-a456-426614174000',roomTypeId:'1',checkIn:'2026-12-04',checkOut:'2026-12-05',status:'held',expiresAt:'2026-12-02T01:15:00+08:00',inventoryHeld:true,bookingEnabled:false};
describe('online hold list',()=>{it('validates tenant and hold status',()=>{const body={data:{hotelId:'2',holds:[hold],limit:100}};expect(parseOnlineBookingHolds(body,'2').holds).toHaveLength(1);expect(()=>parseOnlineBookingHolds(body,'3')).toThrow(/another hotel/);expect(()=>parseOnlineBookingHolds({data:{...body.data,holds:[{...hold,status:'expired'}]}},'2')).toThrow(/Inconsistent/);});});
