import {expect,test} from '@playwright/test';

test.beforeEach(async({page})=>{
 await page.addInitScript(()=>{sessionStorage.setItem('foh.staff.bearer.v1','mobile-calendar-fixture');sessionStorage.setItem('foh.staff.hotel.v1','1');});
 await page.route('**/api/v1/**',async route=>{
  const url=new URL(route.request().url());
  if(url.pathname.endsWith('/auth/me'))return route.fulfill({json:{data:{id:'1',name:'Demo manager',email:'manager@example.test',hotels:[{id:'1',name:'Demo hotel',role:'admin'}]}}});
  if(url.pathname.endsWith('/room-calendar'))return route.fulfill({json:{data:{hotelId:'1',start:url.searchParams.get('start'),end:url.searchParams.get('end'),focusedGroupId:null,rooms:[],bookings:[],blocks:[],unassignedBookings:0,unassignedGroupBookings:[],unassignedGroupTotal:0,unassignedGroupTruncated:false},meta:{page:1,perPage:30,total:0,totalPages:0,readOnly:true,checkoutDateExclusive:true,isActualPhysicalOccupancyEvidence:false}}});
  return route.fulfill({status:404,json:{message:'Outside mobile calendar fixture'}});
 });
});

for(const width of [320,390,760]){
 test('mobile room calendar uses day navigation at '+width+'px',async({page},testInfo)=>{
  test.skip(testInfo.project.name!=='mobile-chromium','Mobile layout regression');
  await page.setViewportSize({width,height:740});
  await page.goto('http://127.0.0.1:5174/room-calendar');
  const periods=page.getByRole('group',{name:'Calendar period'});
  const day=periods.getByRole('button',{name:'Day',exact:true});
  await expect(day).toHaveAttribute('aria-pressed','true');
  const date=page.getByLabel('Jump to calendar date');
  await date.fill('2026-11-27');
  await page.getByRole('button',{name:'Next period'}).click();
  await expect(date).toHaveValue('2026-11-28');
  await page.getByRole('button',{name:'Previous period'}).click();
  await expect(date).toHaveValue('2026-11-27');
  const filters=page.getByRole('button',{name:'Room filters',exact:true});
  await expect(filters).toHaveAttribute('aria-expanded','false');
  await filters.click();
  await expect(page.getByLabel('Search room number')).toBeVisible();
  await page.getByRole('button',{name:'Hide filters'}).click();
  await expect(page.getByLabel('Search room number')).toBeHidden();
  await periods.getByRole('button',{name:'Week',exact:true}).click();
  await expect(periods.getByRole('button',{name:'Week',exact:true})).toHaveAttribute('aria-pressed','true');
  await periods.getByRole('button',{name:'Month',exact:true}).click();
  await expect(periods.getByRole('button',{name:'Month',exact:true})).toHaveAttribute('aria-pressed','true');
  for(const name of ['Previous period','Next period']){
   const bounds=await page.getByRole('button',{name}).boundingBox();
   expect(bounds?.height).toBeGreaterThanOrEqual(44);
  }
  expect(await page.locator('.lrc-toolbar').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
  await expect(page.getByRole('button',{name:'Refresh calendar'})).toBeVisible();
  await expect(page.getByRole('group',{name:'Booking status legend'})).toBeVisible();
  expect(await page.locator('.lrc-status-strip').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
 });
}
test('desktop room calendar starts with compact controls and expandable filters',async({page},testInfo)=>{
 test.skip(testInfo.project.name!=='desktop-chromium','Desktop layout regression');
 await page.goto('http://127.0.0.1:5174/room-calendar');
 await expect(page.getByRole('group',{name:'Calendar period'}).getByRole('button',{name:'Week',exact:true})).toHaveAttribute('aria-pressed','true');
 const filters=page.locator('.lrc-filter-toggle');
 await expect(filters).toHaveAttribute('aria-expanded','false');
 await expect(page.getByLabel('Search room number')).toBeHidden();
 await expect(page.getByRole('button',{name:'Refresh calendar'})).toBeVisible();
 await expect(page.getByRole('group',{name:'Booking status legend'})).toBeVisible();
 await filters.click();
 await expect(page.getByLabel('Search room number')).toBeVisible();
 await page.getByLabel('Show checked-out stays').uncheck();
 await expect(filters).toContainText('Active');
 await filters.click();
 await expect(page.getByLabel('Search room number')).toBeHidden();
 await expect(filters).toHaveAttribute('aria-expanded','false');
 await expect(filters).toContainText('Active');
 await expect(page.getByRole('group',{name:'Booking status legend'}).getByText('Checked out (historical)')).toBeHidden();
 await expect(page.locator('.lrc-scroll-hint')).toHaveCount(0);
 expect(await page.locator('.lrc-status-strip').evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBeTruthy();
});

test('room calendar groups visible rooms by floor in every period',async({page},testInfo)=>{
 test.skip(testInfo.project.name!=='desktop-chromium','Floor grouping regression');
 const rooms=[
  {id:'1',number:'401',floor:4,roomTypeId:'1',roomTypeName:'1 Bedroom'},
  {id:'2',number:'201',floor:2,roomTypeId:'2',roomTypeName:'Studio'},
  {id:'3',number:'301',floor:3,roomTypeId:'3',roomTypeName:'2 Bedroom'},
  {id:'4',number:'202',floor:2,roomTypeId:'2',roomTypeName:'Studio'},
  {id:'5',number:'A',floor:null,roomTypeId:'2',roomTypeName:'Studio'},
 ];
 await page.route('**/api/v1/**/room-calendar?*',async route=>{
  const url=new URL(route.request().url());
  const checkIn=url.searchParams.get('start')!;
  const checkOut=url.searchParams.get('end')!;
  const bookings=['10','11'].map(id=>({id,reference:'BK-'+id,roomId:'1',checkIn,checkOut,status:id==='10'?'confirmed':'pending',guestName:'Guest '+id,groupId:null,groupName:null,groupReference:null}));
  await route.fulfill({json:{data:{hotelId:'1',start:checkIn,end:checkOut,focusedGroupId:null,rooms,bookings,blocks:[],unassignedBookings:0,unassignedGroupBookings:[],unassignedGroupTotal:0,unassignedGroupTruncated:false},meta:{page:1,perPage:30,total:rooms.length,totalPages:1,readOnly:true,checkoutDateExclusive:true,isActualPhysicalOccupancyEvidence:false}}});
 });
 await page.goto('http://127.0.0.1:5174/room-calendar');
 const periods=page.getByRole('group',{name:'Calendar period'});
 for(const period of ['Week','Month','Day']){
  await periods.getByRole('button',{name:period,exact:true}).click();
  const headers=page.locator(period==='Day'?'.lrc-day-floor':'.rack-floor-label');
  await expect(headers.locator('strong')).toHaveText(['Floor 2','Floor 3','Floor 4','Unassigned floor']);
  await expect(headers.locator('small')).toHaveText(['2 rooms','1 room','1 room','1 room']);
  const roomLabels=page.locator(period==='Day'?'.lrc-day-card-head strong':'.rack-room-name strong');
  await expect(roomLabels).toHaveText(['Room 201','Room 202','Room 301','Room 401','Room A']);
  if(period==='Week'){
   const emptyRow=page.locator('.rack-room-row').filter({has:page.locator('.rack-room-name strong',{hasText:/^Room 201$/})});
   const conflictRow=page.locator('.rack-room-row').filter({has:page.locator('.rack-room-name strong',{hasText:/^Room 401$/})});
   const normal=await emptyRow.boundingBox();
   const overlap=await conflictRow.boundingBox();
   expect(normal?.height).toBeGreaterThanOrEqual(44);
   expect(normal?.height).toBeLessThanOrEqual(54);
   expect(overlap!.height).toBeGreaterThan(normal!.height);
   const cell=emptyRow.locator('.rack-day').first();
   await expect(cell).toHaveCSS('padding-top','0px');
   await expect(cell).toHaveCSS('border-radius','0px');
   const bars=conflictRow.locator('.rack-booking-bar');
   await expect(bars).toHaveCount(2);
   const first=(await bars.nth(0).boundingBox())!;
   const second=(await bars.nth(1).boundingBox())!;
   expect(Math.abs(first.y-second.y)).toBeGreaterThanOrEqual(first.height);
   expect(Math.max(first.y+first.height,second.y+second.height)).toBeLessThanOrEqual(overlap!.y+overlap!.height);
   const status=page.getByRole('combobox',{name:'Booking status'});
   await expect(status).toHaveValue('all');
   await status.selectOption('pending');
   await expect(roomLabels).toHaveText(['Room 401']);
   await expect(headers.locator('strong')).toHaveText(['Floor 4']);
   await expect(conflictRow.locator('.rack-bar-pending')).toContainText('Guest 11');
   await expect(conflictRow.locator('.rack-bar-filtered')).toHaveText(/Other status/);
   await expect(conflictRow.getByText('Guest 10')).toHaveCount(0);
   await expect(conflictRow.locator('.rack-day.rack-occupied')).toHaveCount(7);
   await status.selectOption('confirmed');
   await expect(conflictRow.locator('.rack-bar-reserved')).toContainText('Guest 10');
   await expect(conflictRow.getByText('Guest 11')).toHaveCount(0);
   await periods.getByRole('button',{name:'Day',exact:true}).click();
   await expect(status).toHaveValue('confirmed');
   await expect(page.locator('.lrc-day-card-head strong')).toHaveText(['Room 401']);
   await expect(page.locator('.lrc-day-record').getByText('Guest 10')).toBeVisible();
   await expect(page.locator('.lrc-day-record').getByText('Guest 11')).toHaveCount(0);
   await expect(page.getByText('1 assigned booking with other status')).toBeVisible();
   await status.selectOption('checked_in');
   await expect(page.getByText('No rooms match the selected booking status for these dates.')).toBeVisible();
   await expect(page.locator('.lrc-day-card')).toHaveCount(0);
   await page.getByRole('button',{name:'Show all statuses'}).click();
   await expect(status).toHaveValue('all');
   await periods.getByRole('button',{name:'Week',exact:true}).click();
   await expect(roomLabels).toHaveText(['Room 201','Room 202','Room 301','Room 401','Room A']);
   await expect(conflictRow.locator('.rack-bar-filtered')).toHaveCount(0);

  }
  const secondFloor=page.getByRole('button',{name:'Floor 2 2 rooms',exact:true});
  await expect(secondFloor).toHaveAttribute('aria-expanded','true');
  await secondFloor.click();
  await expect(secondFloor).toHaveAttribute('aria-expanded','false');
  await expect(roomLabels).toHaveText(['Room 301','Room 401','Room A']);
  await expect(page.getByRole('button',{name:'Floor 3 1 room',exact:true})).toHaveAttribute('aria-expanded','true');
  await secondFloor.press('Enter');
  await expect(secondFloor).toHaveAttribute('aria-expanded','true');
  await expect(roomLabels).toHaveText(['Room 201','Room 202','Room 301','Room 401','Room A']);
 }
 await page.getByRole('button',{name:'Floor 2 2 rooms',exact:true}).click();
 await periods.getByRole('button',{name:'Week',exact:true}).click();
 await expect(page.getByRole('button',{name:'Floor 2 2 rooms',exact:true})).toHaveAttribute('aria-expanded','false');
 await expect(page.locator('.rack-room-name strong')).toHaveText(['Room 301','Room 401','Room A']);
});
