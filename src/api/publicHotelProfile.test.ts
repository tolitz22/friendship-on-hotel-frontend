import {describe,expect,it} from 'vitest';
import {parsePublicProfile,publicProfileInputSchema,suggestHotelSlug} from './publicHotelProfile';

const profile={hotelId:'2',slug:'demo-hotel',publicName:'Demo Hotel',description:null,address:null,contactEmail:null,contactPhone:null,
 checkInTime:'14:00',checkOutTime:'12:00',publicationReady:false,publicAccessEnabled:false,revision:0};
describe('public hotel profile contract',()=>{
 it('verifies the hotel scope and keeps publication readiness separate',()=>{
  expect(parsePublicProfile({data:profile},'2').publicAccessEnabled).toBe(false);
  expect(()=>parsePublicProfile({data:profile},'3')).toThrow(/another hotel/);
 });
 it('validates slugs and local times',()=>{
  expect(suggestHotelSlug('Hôtel Demo & Suites')).toBe('hotel-demo-suites');
  expect(publicProfileInputSchema.safeParse({...profile,slug:'Bad slug'}).success).toBe(false);
  expect(publicProfileInputSchema.safeParse({...profile,checkInTime:'25:00'}).success).toBe(false);
 });
});
