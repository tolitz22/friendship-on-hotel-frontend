import {test,expect,type Page} from '@playwright/test';

const origin='http://127.0.0.1:5174';
const start='2026-12-08',end='2026-12-10',target='2026-12-11',targetEnd='2026-12-13';
const permissions=['calendar.read','reservation.read','booking.extend','booking.assign_room'];
async function setup(page:Page,role='admin'){
 const writes:Array<{method:string;path:string;body:Record<string,unknown>}>= [];
 let booking={id:'21',reference:'CAL-21',roomId:'11',checkIn:start,checkOut:end,status:'confirmed',guestName:'Calendar Guest',groupId:null,groupName:null,groupReference:null};
 await page.clock.setFixedTime(new Date('2026-12-07T04:00:00Z'));
 await page.addInitScript(()=>{sessionStorage.setItem('foh.staff.bearer.v1','calendar-test-token');sessionStorage.setItem('foh.staff.hotel.v1','1');});
 await page.route('**/api/v1/**',async route=>{
  const req=route.request(),url=new URL(req.url()),path=url.pathname.replace('/api/v1',''),method=req.method();
  const reply=(data:unknown,status=200)=>route.fulfill({status,json:data});
  if(path==='/auth/me')return reply({data:{id:'1',name:'Calendar Staff',email:'calendar@example.test',hotels:[{id:'1',name:'Test Hotel',role,permissions}]}});
  if(path==='/hotels/1')return reply({data:{id:'1',name:'Test Hotel',timeZone:'Asia/Manila',currency:'PHP',address:null,contactEmail:null,contactPhone:null}});
  if(path==='/hotels/1/room-types')return reply({data:[{id:'5',hotelId:'1',name:'Standard',maxOccupancy:2}]});
  if(path==='/hotels/1/room-calendar')return reply({data:{hotelId:'1',start:url.searchParams.get('start'),end:url.searchParams.get('end'),focusedGroupId:null,
   rooms:[{id:'11',number:'101',floor:1,roomTypeId:'5',roomTypeName:'Standard'},{id:'12',number:'102',floor:1,roomTypeId:'5',roomTypeName:'Standard'}],
   bookings:[booking],blocks:[],unassignedBookings:0,unassignedGroupBookings:[],unassignedGroupTotal:0,unassignedGroupTruncated:false},
   meta:{page:1,perPage:30,total:2,totalPages:1,readOnly:true,checkoutDateExclusive:true,isActualPhysicalOccupancyEvidence:false}});
  if(path.endsWith('/calendar-move/preview')&&method==='POST'){
   const body=req.postDataJSON();writes.push({method,path,body});
   return reply({data:{id:'21',oldCheckIn:booking.checkIn,oldCheckOut:booking.checkOut,checkIn:body.checkIn,checkOut:body.checkOut,destinationRoomId:String(body.roomId),pricingMode:body.pricingMode,keepOriginalAvailable:true,currency:'PHP',originalRoomSubtotalMinor:200000,proposedRoomSubtotalMinor:240000,differenceMinor:40000,nightlyRates:[{date:body.checkIn,amountMinor:120000,source:'base'}],closedPeriodAffected:false,pricedSaveAvailable:true,reviewFingerprint:'a'.repeat(64),previewOnly:true,saved:false}});
  }
  if(path.endsWith('/calendar-move')&&method==='PATCH'){
   const body=req.postDataJSON();writes.push({method,path,body});
   booking={...booking,checkIn:body.checkIn,checkOut:body.checkOut,roomId:String(body.roomId)};
   return reply({data:{id:'21',checkIn:body.checkIn,checkOut:body.checkOut,saved:true,pricingRevisionId:'9'}});
  }
  if(method==='GET')return reply({data:[],meta:{page:1,total:0,perPage:30,totalPages:0}});
  return reply({message:'Unexpected mutation blocked by test'},403);
 });
 await page.goto(origin+'/room-calendar?date='+start);
 return writes;
}

test('desktop drag reviews before saving and cancel never writes',async({page},info)=>{
 test.skip(info.project.name.includes('mobile'),'Native HTML drag is desktop-only');
 const writes=await setup(page);
 const bar=page.getByRole('button',{name:/Open booking .* in room 101/});
 const destination=page.getByRole('button',{name:new RegExp('Room 102 on '+target)});
 await expect(bar).toBeVisible();
 await bar.dragTo(destination);
 const dialog=page.getByRole('dialog',{name:'Move booking',exact:true});
 await expect(dialog).toBeVisible();
 await expect(dialog.getByRole('button',{name:'Confirm move'})).toBeEnabled();
 expect(writes.map(w=>w.method)).toEqual(['POST']);
 await dialog.getByRole('button',{name:'Cancel',exact:true}).click();
 await expect(dialog).not.toBeVisible();
 expect(writes.map(w=>w.method)).toEqual(['POST']);
 await bar.dragTo(destination);
 await dialog.getByRole('button',{name:'Confirm move'}).click();
 await expect(dialog).not.toBeVisible();
 expect(writes.at(-1)).toMatchObject({method:'PATCH',body:{checkIn:target,checkOut:targetEnd,roomId:'12',reviewFingerprint:'a'.repeat(64)}});
});

test('manual mobile or keyboard move requires explicit confirmation',async({page},info)=>{
 const writes=await setup(page);
 if(info.project.name.includes('mobile')){
  await page.getByRole('button',{name:'Move booking',exact:true}).click();
 }else{
  const bar=page.getByRole('button',{name:/Open booking .* in room 101/});
  await bar.focus();await bar.press('m');
 }
 const manual=page.getByRole('dialog',{name:'Choose booking destination'});
 await expect(manual).toBeVisible();
 await manual.getByLabel('New arrival').fill(target);
 await manual.getByLabel('Destination room').selectOption('12');
 await manual.getByRole('button',{name:'Review move'}).click();
 const dialog=page.getByRole('dialog',{name:'Move booking',exact:true});
 await expect(dialog.getByRole('button',{name:'Confirm move'})).toBeEnabled();
 expect(writes.map(w=>w.method)).toEqual(['POST']);
 await dialog.getByRole('button',{name:'Confirm move'}).click();
 await expect(dialog).not.toBeVisible();
 expect(writes.at(-1)).toMatchObject({method:'PATCH',body:{checkIn:target,checkOut:targetEnd,roomId:'12'}});
});

test('receptionist cannot review past dates using manual movement',async({page},info)=>{
 const writes=await setup(page,'front_desk');
 if(info.project.name.includes('mobile'))await page.getByRole('button',{name:'Move booking',exact:true}).click();
 else{const bar=page.getByRole('button',{name:/Open booking .* in room 101/});await bar.focus();await bar.press('m');}
 const manual=page.getByRole('dialog',{name:'Choose booking destination'});
 await manual.getByLabel('New arrival').fill('2026-12-06');
 await expect(manual.getByRole('button',{name:'Review move'})).toBeDisabled();
 expect(writes).toEqual([]);
});
