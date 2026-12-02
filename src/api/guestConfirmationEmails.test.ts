import {describe,it,expect} from 'vitest';
import {parseGuestEmails} from './guestConfirmationEmails';
const settings={hotelId:'2',revision:0,confirmationEmailEnabled:false,lifecycleEmailEnabled:false,arrivalInstructions:'',deliveryEnabled:false,transportReady:false,guestLookupEnabled:false};
const row={id:'123e4567-e89b-42d3-a456-426614174000',bookingId:'1',kind:'confirmation',reference:'BK-FIXTURE',status:'queued',attempts:0,outcome:null,createdAt:'2026-12-02 00:00:00',submittedAt:null};
describe('confirmation email history',()=>{it('rejects cross-hotel data and inconsistent submission claims',()=>{const body={data:{settings,deliveries:[row]}};expect(parseGuestEmails(body,'2').deliveries).toHaveLength(1);expect(()=>parseGuestEmails(body,'3')).toThrow(/another hotel/);expect(()=>parseGuestEmails({data:{settings,deliveries:[{...row,status:'submitted'}]}},'2')).toThrow(/delivery status/);});});

it('allows rejected request history without a reservation and rejects other missing booking IDs',()=>{const rejected={...row,kind:'rejected',bookingId:null};expect(parseGuestEmails({data:{settings,deliveries:[rejected]}},'2').deliveries[0].kind).toBe('rejected');expect(()=>parseGuestEmails({data:{settings,deliveries:[{...row,bookingId:null}]}},'2')).toThrow(/delivery status/);});

it('requires an explicit boolean guest lookup release status',()=>{expect(parseGuestEmails({data:{settings,deliveries:[]}},'2').settings.guestLookupEnabled).toBe(false);expect(()=>parseGuestEmails({data:{settings:{...settings,guestLookupEnabled:'true'},deliveries:[]}},'2')).toThrow();});
