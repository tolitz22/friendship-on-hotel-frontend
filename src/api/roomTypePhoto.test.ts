import {describe,expect,it} from 'vitest';
import {validRoomTypePhotoData} from './roomTypePhoto';

describe('room type photo payload',()=>{
 it('accepts supported bounded image data URLs',()=>{
  expect(validRoomTypePhotoData('data:image/jpeg;base64,AAAA')).toBe(true);
  expect(validRoomTypePhotoData('data:image/webp;base64,AAAA')).toBe(true);
 });
 it('rejects external links, SVG, missing data and oversized payloads',()=>{
  for(const value of [null,undefined,'https://example.com/a.jpg','data:image/svg+xml;base64,AAAA','data:image/png;base64,','data:image/png;base64,'+'A'.repeat(700000)])expect(validRoomTypePhotoData(value)).toBe(false);
 });
});
