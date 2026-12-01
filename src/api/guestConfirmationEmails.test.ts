import {describe,it,expect} from 'vitest';
import {parseGuestEmails} from './guestConfirmationEmails';
const settings={hotelId:'2',revision:0,confirmationEmailEnabled:false,arrivalInstructions:'',deliveryEnabled:false,transportReady:false};
const row={id:'123e4567-e89b-42d3-a456-426614174000',bookingId:'1',reference:'BK-FIXTURE',status:'queued',attempts:0,outcome:null,createdAt:'2026-12-02 00:00:00',submittedAt:null};
describe('confirmation email history',()=>{it('rejects cross-hotel data and inconsistent submission claims',()=>{const body={data:{settings,deliveries:[row]}};expect(parseGuestEmails(body,'2').deliveries).toHaveLength(1);expect(()=>parseGuestEmails(body,'3')).toThrow(/another hotel/);expect(()=>parseGuestEmails({data:{settings,deliveries:[{...row,status:'submitted'}]}},'2')).toThrow(/delivery status/);});});
