import {describe,it,expect} from 'vitest';
import {parseLiveGatewayPayments} from './liveGatewayPayments';
describe('live gateway payments',()=>{it('keeps merchant state scoped to the hotel',()=>{const body={data:{hotelId:'2',merchantConfigured:false,checkoutEnabled:false,retrievalEnabled:false,sessions:[]}};expect(parseLiveGatewayPayments(body,'2').checkoutEnabled).toBe(false);expect(()=>parseLiveGatewayPayments(body,'3')).toThrow(/another hotel/);});});
