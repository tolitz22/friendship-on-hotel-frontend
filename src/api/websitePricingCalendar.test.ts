import {describe,it,expect} from 'vitest';
import {parsePricingCalendar} from './websitePricingCalendar';
const input={roomTypeId:'2',from:'2026-12-02',to:'2026-12-02',nights:2,adults:2,children:0};
const day={date:input.from,checkOut:'2026-12-04',available:true,status:'available',regularStayTotalMinor:560000,promotionalStayTotalMinor:null,stayTotalMinor:560000,firstNightMinor:280000,promotionApplied:false};
const data={...input,hotelId:'1',roomName:'Deluxe',currency:'PHP',timeZone:'Asia/Manila',hotelToday:input.from,promotionRequested:false,days:[day],advisoryOnly:true,inventoryHeld:false};
describe('website pricing calendar',()=>{
 it('accepts a scoped multi-night calendar',()=>expect(parsePricingCalendar({data},'1',input).days[0].stayTotalMinor).toBe(560000));
 it('rejects a mismatched stay and unavailable price',()=>{
  expect(()=>parsePricingCalendar({data:{...data,days:[{...day,checkOut:'2026-12-03'}]}},'1',input)).toThrow();
  expect(()=>parsePricingCalendar({data:{...data,days:[{...day,available:false,status:'unavailable'}]}},'1',input)).toThrow();
 });
});
