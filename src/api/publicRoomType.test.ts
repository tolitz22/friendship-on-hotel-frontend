import {describe,it,expect} from 'vitest';
import {parsePublicRoom,publicRoomInputSchema} from './publicRoomType';
const room={hotelId:'2',roomTypeId:'4',roomTypeName:'Deluxe',maxOccupancy:3,description:null,amenities:[],bedConfiguration:null,
 maxAdults:3,maxChildren:0,displayOrder:0,visible:false,capacityValid:true,legacyPhotoHash:null,photos:[],coverPhotoId:null,revision:0,publicAccessEnabled:false};
describe('website room listings',()=>{
 it('rejects wrong property and invalid cover photo order',()=>{
  expect(parsePublicRoom({data:room},'2','4').visible).toBe(false);
  expect(()=>parsePublicRoom({data:room},'3','4')).toThrow(/another property/);
  expect(()=>parsePublicRoom({data:{...room,coverPhotoId:'1'}},'2','4')).toThrow(/gallery order/);
 });
 it('limits gallery size',()=>expect(publicRoomInputSchema.safeParse({...room,photoOrder:Array.from({length:9},(_,i)=>String(i+1))}).success).toBe(false));
});
