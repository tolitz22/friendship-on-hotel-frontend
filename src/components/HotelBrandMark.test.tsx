import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {describe,expect,it} from 'vitest';
import {HotelBrandMark} from './HotelBrandMark';
import {hotelLogoKey} from '../api/hotelLogo';
import shellSource from './AppShell.tsx?raw';
import settingsSource from '../pages/LiveSettings.tsx?raw';

describe('hotel branding in the workspace',()=>{
 it('renders the selected hotel logo in desktop and mobile marks',()=>{
  const logo='data:image/png;base64,AAAA';
  for(const mobile of [false,true]){
   const html=renderToStaticMarkup(createElement(HotelBrandMark,{logo,hotelName:'Demo Hotel',mobile}));
   expect(html).toContain('src="'+logo+'"');
   expect(html).toContain('alt="Demo Hotel logo"');
   expect(html).toContain('has-hotel-logo');
  }
 });
 it('keeps the default mark when there is no saved logo',()=>{
  const html=renderToStaticMarkup(createElement(HotelBrandMark,{logo:null,hotelName:'Demo Hotel'}));
  expect(html).toContain('FO');
  expect(html).not.toContain('<img');
 });
 it('shares the same hotel-scoped query and save path',()=>{
  expect(hotelLogoKey('1')).not.toEqual(hotelLogoKey('2'));
  expect(shellSource).toContain('useHotelLogo(hotelId,');
  expect(settingsSource).toContain('useHotelLogo(hotelId)');
  expect(settingsSource).toContain('saveHotelLogo(client,hotelId,logo)');
 });
});
