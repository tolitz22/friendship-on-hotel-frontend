import {describe,expect,it} from 'vitest';
import {buildBookingPayload,makeBookingSubmission,parseBookingResult} from './liveBooking';

const selection={
 guestId:'23',roomTypeId:'9',ratePlanId:'7',
 checkIn:'2026-12-10',checkOut:'2026-12-12',
};
const submission=makeBookingSubmission('4',selection,'booking-uuid-00000001');
const booking={
 data:{
  id:'101',reference:'BK-EXAMPLE1234567890',
  hotelId:'4',guestId:'23',roomTypeId:'9',assignedRoomId:null,
  checkIn:'2026-12-10',checkOut:'2026-12-12',
  status:'confirmed',idempotentReplay:false,
 },
};

describe('Phase 31 live booking creation contract',()=>{
 it('builds the exact Laravel booking request in integer IDs',()=>{
  expect(buildBookingPayload(submission)).toEqual({
   idempotencyKey:'booking-uuid-00000001',
   guestId:23,roomTypeId:9,ratePlanId:7,
   checkIn:'2026-12-10',checkOut:'2026-12-12',
  });
 });
 it('freezes the selected guest, rate and stay in a retryable submission',()=>{
  const source={...selection};
  const attempt=makeBookingSubmission('4',source,'retry-key-000001');
  source.checkOut='2026-12-15';
  expect(buildBookingPayload(attempt).checkOut).toBe('2026-12-12');
  expect(buildBookingPayload(attempt).idempotencyKey).toBe('retry-key-000001');
 });
 it('accepts the actual confirmed booking response and safe replay',()=>{
  expect(parseBookingResult(booking,submission).status).toBe('confirmed');
  expect(parseBookingResult({
   data:{...booking.data,idempotentReplay:true},
  },submission).idempotentReplay).toBe(true);
 });
 it('rejects a success response for another hotel, guest or stay',()=>{
  expect(()=>parseBookingResult({
   data:{...booking.data,hotelId:'5'},
  },submission)).toThrow(/does not match/);
  expect(()=>parseBookingResult({
   data:{...booking.data,guestId:'99'},
  },submission)).toThrow(/does not match/);
  expect(()=>parseBookingResult({
   data:{...booking.data,checkOut:'2026-12-15'},
  },submission)).toThrow(/does not match/);
 });
 it('never treats an unsupported booking state as confirmation',()=>{
  expect(()=>parseBookingResult({
   data:{...booking.data,status:'pending'},
  },submission)).toThrow();
 });
 it('rejects invalid stay periods and absent rate plans before POST',()=>{
  expect(()=>buildBookingPayload(makeBookingSubmission('4',{
   ...selection,checkOut:selection.checkIn,
  },'idempotency-00000001'))).toThrow(/valid stay/);
  expect(()=>buildBookingPayload(makeBookingSubmission('4',{
   ...selection,ratePlanId:'',
  },'idempotency-00000001'))).toThrow(/Select a valid/);
 });
 it('rejects unsafe numeric identifiers and short request keys',()=>{
  expect(()=>buildBookingPayload(makeBookingSubmission('4',{
   ...selection,guestId:'9007199254740995',
  },'idempotency-00000001'))).toThrow(/supported integer range/);
  expect(()=>buildBookingPayload(makeBookingSubmission('4',selection,'short'))).toThrow(/request key/);
 });
});


describe('Phase 66G.2 reviewed pricing payload',()=>{
 it('keeps the reviewed quote and code unchanged during safe retry',()=>{
  const pricing={dynamicQuoteToken:'a'.repeat(64),corporateCode:'CORP'};
  const attempt=makeBookingSubmission('4',selection,'dynamic-key-0001',pricing);
  pricing.corporateCode='OTHER';
  expect(buildBookingPayload(attempt)).toMatchObject({dynamicQuoteToken:'a'.repeat(64),corporateCode:'CORP'});
 });
 it('rejects invalid tokens and simultaneous eligibility codes',()=>{
  expect(()=>buildBookingPayload(makeBookingSubmission('4',selection,'dynamic-key-0002',{dynamicQuoteToken:'bad'}))).toThrow(/Invalid reviewed pricing/);
  expect(()=>buildBookingPayload(makeBookingSubmission('4',selection,'dynamic-key-0003',{dynamicQuoteToken:'a'.repeat(64),corporateCode:'CORP',promoCode:'SALE'}))).toThrow(/Invalid reviewed pricing/);
 });
});


describe('booking payment collection plan',()=>{
 it('preserves the original plan in retries and verifies the saved plan',()=>{
  const plan={advanceMinor:200000,advanceTiming:'after_booking' as const,securityMinor:100000};
  const attempt=makeBookingSubmission('4',selection,'booking-plan-key',undefined,undefined,plan);
  plan.advanceMinor=0;
  expect(buildBookingPayload(attempt).paymentPlan?.advanceMinor).toBe(200000);
  expect(()=>parseBookingResult(booking,attempt)).toThrow(/payment plan/);
  expect(parseBookingResult({data:{...booking.data,paymentPlan:attempt.paymentPlan}},attempt).paymentPlan?.securityMinor).toBe(100000);
 });
});


it('preserves and verifies the selected staff booking source in the immutable request',()=>{
 const attempt=makeBookingSubmission('4',{...selection,bookingSource:'phone'},'booking-source-key');
 expect(buildBookingPayload(attempt).bookingSource).toBe('phone');
 expect(parseBookingResult({data:{...booking.data,bookingSource:'phone'}},attempt).bookingSource).toBe('phone');
 expect(()=>parseBookingResult({data:{...booking.data,bookingSource:'walk_in'}},attempt)).toThrow(/source/);
});


describe('complimentary booking request contract',()=>{
 const complimentary={reason:'Owner guest',remarks:'Approved courtesy stay'};
 const plan={advanceMinor:0,advanceTiming:'check_in' as const,securityMinor:100000};
 const attempt=()=>makeBookingSubmission('4',{...selection,complimentary:{...complimentary}},'comp-request-key',undefined,undefined,plan);
 it('preserves authorization and optional deposit without advance accommodation payment',()=>{
  const request=attempt();
  expect(buildBookingPayload(request)).toMatchObject({complimentary,paymentPlan:plan});
  expect(buildBookingPayload(submission)).not.toHaveProperty('complimentary');
 });
 it('snapshots the authorization reason and trims it on submission',()=>{
  const source={reason:' Owner guest ',remarks:'Original'};
  const request=makeBookingSubmission('4',{...selection,complimentary:source},'comp-retry-key');
  source.reason='Changed';
  expect(buildBookingPayload(request).complimentary).toEqual({reason:'Owner guest',remarks:'Original'});
  expect(buildBookingPayload(request).idempotencyKey).toBe('comp-retry-key');
 });
 it('rejects blank reasons, oversized remarks, advance payments and combined discounts',()=>{
  for(const details of [{reason:' '},{reason:'x'.repeat(121)},{reason:'Owner guest',remarks:'x'.repeat(1001)}]){
   expect(()=>buildBookingPayload(makeBookingSubmission('4',{...selection,complimentary:details},'comp-invalid-key'))).toThrow(/Invalid complimentary/);
  }
  expect(()=>buildBookingPayload(makeBookingSubmission('4',{...selection,complimentary},'comp-invalid-key',undefined,undefined,{...plan,advanceMinor:1}))).toThrow(/Invalid complimentary/);
  expect(()=>buildBookingPayload(makeBookingSubmission('4',{...selection,complimentary},'comp-invalid-key',{dynamicQuoteToken:'a'.repeat(64),promoCode:'SALE'}))).toThrow(/Invalid complimentary/);
 });
 it('requires matching complimentary classification, reason and deposit in the response',()=>{
  const request=attempt();
  const response={data:{...booking.data,isComplimentary:true,complimentaryReason:'Owner guest',complimentaryRoomValueMinor:500000,paymentPlan:plan}};
  expect(parseBookingResult(response,request).complimentaryRoomValueMinor).toBe(500000);
  expect(()=>parseBookingResult({data:{...response.data,isComplimentary:false}},request)).toThrow(/authorization/);
  expect(()=>parseBookingResult({data:{...response.data,complimentaryReason:'Other'}},request)).toThrow(/authorization/);
  expect(()=>parseBookingResult({data:{...response.data,paymentPlan:{...plan,securityMinor:0}}},request)).toThrow(/payment plan/);
 });
});
