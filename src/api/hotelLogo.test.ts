import {describe,expect,it} from 'vitest';
import {HOTEL_LOGO_MAX_INPUT_BYTES,hotelLogoDimensions,validateHotelLogoFile} from './hotelLogo';
describe('hotel logo optimization',()=>{
 it('accepts original files up to 3 MiB and rejects larger or unsupported files',()=>{
  expect(()=>validateHotelLogoFile({type:'image/png',size:HOTEL_LOGO_MAX_INPUT_BYTES})).not.toThrow();
  expect(()=>validateHotelLogoFile({type:'image/png',size:HOTEL_LOGO_MAX_INPUT_BYTES+1})).toThrow();
  expect(()=>validateHotelLogoFile({type:'image/svg+xml',size:100})).toThrow();
 });
 it('preserves aspect ratio and avoids upscaling',()=>{
  expect(hotelLogoDimensions(2000,1000)).toEqual({width:512,height:256});
  expect(hotelLogoDimensions(800,1600)).toEqual({width:256,height:512});
  expect(hotelLogoDimensions(120,80)).toEqual({width:120,height:80});
  expect(()=>hotelLogoDimensions(10000,10000)).toThrow();
 });
});
