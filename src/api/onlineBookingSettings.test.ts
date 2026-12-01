import {describe,it,expect} from 'vitest';
import {parseOnlineBookingSettings,validateOnlineBookingPolicy,type OnlineBookingSettings} from './onlineBookingSettings';
const settings:OnlineBookingSettings={hotelId:'2',currency:'PHP',revision:0,activationRequested:false,confirmationMode:'manual',
 paymentMode:'pay_at_hotel',advanceKind:'rate_plan',advanceValue:0,securityDepositMinor:0,
 minimumLeadDays:0,maximumLeadDays:365,minimumNights:1,maximumNights:31,paymentHoldMinutes:15,
 cancellationMode:'staff_only',notifyStaff:true,publicBookingEnabled:false,activationBlockers:['public_booking_engine_not_released'],engineMaximumNights:31};
describe('online booking policy',()=>{
 it('verifies hotel scope and does not treat intent as activation',()=>{
  expect(parseOnlineBookingSettings({data:{...settings,activationRequested:true}},'2').publicBookingEnabled).toBe(false);
  expect(()=>parseOnlineBookingSettings({data:settings},'3')).toThrow(/another hotel/);
 });
 it('rejects invalid limits and incompatible payment modes',()=>{
  expect(validateOnlineBookingPolicy(settings,'PHP',31)).toBeNull();
  expect(validateOnlineBookingPolicy({...settings,maximumNights:32},'PHP',31)).not.toBeNull();
  expect(validateOnlineBookingPolicy({...settings,paymentMode:'online_required'},'PHP',31)).not.toBeNull();
  expect(validateOnlineBookingPolicy({...settings,paymentMode:'online_required',advanceKind:'percent',advanceValue:2500},'PHP',31)).toBeNull();
  expect(validateOnlineBookingPolicy({...settings,securityDepositMinor:50000},'USD',31)).not.toBeNull();
 });
});
