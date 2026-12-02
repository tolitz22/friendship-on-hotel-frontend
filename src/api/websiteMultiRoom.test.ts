import {describe,it,expect} from 'vitest';
import {parseMultiRoomCheckouts} from './websiteMultiRoom';
const room={roomTypeId:'2',roomName:'Deluxe',adults:2,children:0,roomBaseMinor:250000,taxMinor:30000,roomTotalMinor:280000,securityDepositMinor:50000};
const checkout={id:'a8c2042a-ec3f-4dd0-8f89-a86abc83fd24',status:'held',checkIn:'2026-12-02',checkOut:'2026-12-03',currency:'PHP',roomTotalMinor:560000,securityDepositMinor:100000,advanceMinor:0,dueAtHotelMinor:660000,rooms:[room,room],paymentChoice:'hotel',confirmationMode:'manual',expiresAt:'2026-12-02T12:00:00+08:00',groupReference:null,inventoryHeld:true,guest:null,groupId:null};
describe('multi-room checkout response',()=>{
 it('accepts reconciled room totals',()=>expect(parseMultiRoomCheckouts({data:{hotelId:'1',enabled:true,checkouts:[checkout]}},'1').checkouts[0].dueAtHotelMinor).toBe(660000));
 it('rejects inconsistent totals and foreign property',()=>{
  expect(()=>parseMultiRoomCheckouts({data:{hotelId:'1',enabled:true,checkouts:[{...checkout,dueAtHotelMinor:1}]}},'1')).toThrow();
  expect(()=>parseMultiRoomCheckouts({data:{hotelId:'2',enabled:true,checkouts:[checkout]}},'1')).toThrow();
 });
});
