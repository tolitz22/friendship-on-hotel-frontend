import {test,expect,type Page,type TestInfo} from '@playwright/test';

type TestRoomType={id:string;hotelId:string;name:string;maxOccupancy:number;roomKind:string;baseOccupancy:number;baseRateId:string;baseNightlyMinor:number;photoHash:null};

async function openCatalog(page:Page,testInfo:TestInfo,types:TestRoomType[]=[]){
 const origin='http://127.0.0.1:5174';
 const hotel={id:'1',name:'Test Hotel',role:'admin'};
 const profile={id:'1',name:'Test Admin',email:'admin@example.test',hotels:[hotel,{...hotel,id:'2',name:'Second Test Hotel'}]};
 const writes:unknown[]=[];
 await page.addInitScript(()=>{sessionStorage.setItem('foh.staff.bearer.v1','mock-token');sessionStorage.setItem('foh.staff.hotel.v1','1');});
 await page.route('**/api/v1/**',async route=>{
  const req=route.request(),path=new URL(req.url()).pathname.replace('/api/v1',''),method=req.method();
  const reply=(data:unknown,status=200)=>route.fulfill({status,json:data});
  if(path==='/auth/me')return reply({data:profile});
  if(path==='/hotels/1')return reply({data:{...hotel,address:null,contactEmail:null,contactPhone:null,timeZone:'Asia/Manila',currency:'PHP'}});
  if(path==='/hotels/1/catalog-summary')return reply({data:{hotelId:'1',totalRooms:0,totalRoomTypes:types.length,roomTypes:types.map(t=>({...t,roomCount:0})),floors:[]}});
  if(path==='/hotels/1/room-types'&&method==='GET')return reply({data:types});
  if(path==='/hotels/1/room-types'&&method==='POST'){
   const body=req.postDataJSON();writes.push(body);
   const record={...body,baseOccupancy:body.maxOccupancy,id:'11',hotelId:'1',baseRateId:'21',photoHash:null};types.push(record);return reply({data:record},201);
  }
  if(path==='/hotels/1/room-types/11'&&method==='PATCH'){
   const body=req.postDataJSON();writes.push(body);Object.assign(types[0],body);return reply({data:types[0]});
  }
  if(path.endsWith('/logo')||path.endsWith('/photo'))return reply({data:null,photoHash:null});
  return reply({data:[],meta:{page:1,total:0,totalPages:1,perPage:20}});
 });
 await page.goto(origin+'/settings');
 if(testInfo.project.name.startsWith('mobile'))await page.getByRole('combobox',{name:/^Settings section/}).selectOption('rooms');
 else await page.getByRole('button',{name:'Rooms & floors',exact:true}).click();
 return writes;
}

test('room type pricing can be created and edited in the catalog',async({page},testInfo)=>{
 const writes=await openCatalog(page,testInfo);
 await page.getByRole('button',{name:'Room type',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Add room type'});
 await expect(dialog).toBeVisible();
 await dialog.getByLabel('Room type name').fill('Family');
 await dialog.getByLabel('Room kind').selectOption('private');
 await dialog.getByLabel('Base price per night (PHP)').fill('1500.25');
 await dialog.getByLabel('Maximum occupants').fill('4');
 await expect(dialog.getByLabel('Base occupancy (adults)')).toHaveCount(0);
 await expect(dialog.getByLabel('Bathroom type')).toHaveCount(0);
 await dialog.getByRole('button',{name:'Create room type'}).click();
 await expect(dialog).toHaveCount(0);
 expect(writes[0]).toMatchObject({name:'Family',roomKind:'private',maxOccupancy:4,baseNightlyMinor:150025});
 expect(writes[0]).not.toHaveProperty('baseOccupancy');
 await page.getByRole('row').filter({hasText:'Family'}).getByRole('button',{name:'Edit'}).click();
 const edit=page.getByRole('dialog',{name:'Edit room type'});
 await expect(edit.getByLabel('Base price per night (PHP)')).toHaveValue('1500.25');
 await expect(edit.getByLabel('Base occupancy (adults)')).toHaveCount(0);
 await edit.getByLabel('Maximum occupants').fill('1');
 await edit.getByLabel('Base price per night (PHP)').fill('1700');
 await edit.getByRole('button',{name:'Save changes'}).click();
 await expect(edit).toHaveCount(0);
 expect(writes[1]).toMatchObject({maxOccupancy:1,baseRateId:'21',expectedNightlyMinor:150025,baseNightlyMinor:170000});
});

for(const scenario of ['recover','replaced rate','missing room type','wrong hotel','switch hotel'] as const){
 test('conflicting room type price: '+scenario,async({page},testInfo)=>{
  const original={id:'11',hotelId:'1',name:'Family',maxOccupancy:4,roomKind:'private',baseOccupancy:4,baseRateId:'21',baseNightlyMinor:150025,photoHash:null};
  await openCatalog(page,testInfo,[original]);
  await page.getByRole('row').filter({hasText:'Family'}).getByRole('button',{name:'Edit'}).click();
  const dialog=page.getByRole('dialog',{name:'Edit room type'});
  const save=dialog.getByRole('button',{name:'Save changes'});
  const price=dialog.getByLabel('Base price per night (PHP)');
  const name=dialog.getByLabel('Room type name');
  const attempts:unknown[]=[];
  await page.route('**/hotels/*/room-types/11',async route=>{
   const body=route.request().postDataJSON();attempts.push(body);
   if(body.expectedNightlyMinor!==160000)return route.fulfill({status:409,json:{message:'The base rate has changed. Reload the current rate and try again.'}});
   Object.assign(original,body);
   return route.fulfill({json:{data:original}});
  });
  let reads=0;
  let releaseRead!:()=>void;
  const held=new Promise<void>(resolve=>{releaseRead=resolve;});
  await page.route('**/hotels/1/room-types',async route=>{
   reads++;
   if(reads===1)await held;
   if(scenario==='recover'&&reads===1)return route.fulfill({status:503,json:{message:'Unavailable'}});
   const current={...original,baseNightlyMinor:160000};
   if(scenario==='replaced rate')current.baseRateId='99';
   if(scenario==='wrong hotel')current.hotelId='2';
   if(scenario==='missing room type')current.id='12';
   return route.fulfill({json:{data:[current]}});
  });
  await name.fill('Family suite');await price.fill('1700');
  await save.click();
  await expect(save).toBeDisabled();
  const refresh=dialog.getByRole('button',{name:'Refresh current rate'});
  await refresh.click();
  await expect.poll(()=>reads).toBe(1);
  await expect(dialog.getByRole('button',{name:'Refreshing…'})).toBeDisabled();
  await expect(save).toBeDisabled();
  expect(attempts).toHaveLength(1);
  if(scenario==='switch hotel'){
   // Trigger the application's real property selector while the old response is in flight.
   const selected=page.locator('select[aria-label="Selected hotel"]');
   await selected.selectOption('2',{force:true});
   await expect(dialog).toHaveCount(0);
   const finished=page.waitForResponse(response=>response.url().endsWith('/hotels/1/room-types'));
   releaseRead();
   await finished;
   await expect(selected).toHaveValue('2');
   expect(attempts).toHaveLength(1);return;
  }
  releaseRead();
  if(scenario!=='recover'){
   await expect(dialog.getByRole('alert')).toContainText(scenario==='wrong hotel'?'Could not refresh':'could not be verified');
   await expect(save).toBeDisabled();
   await expect(price).toHaveValue('1700');
   expect(attempts).toHaveLength(1);return;
  }
  await expect(dialog.getByRole('alert')).toContainText('Could not refresh');
  await expect(save).toBeDisabled();
  await refresh.click();
  await expect(dialog.getByRole('status').filter({hasText:'Current nightly price'})).toHaveText('Current nightly price: PHP 1600.00. Your draft: PHP 1700.');
  await expect(name).toHaveValue('Family suite');
  await expect(price).toHaveValue('1700');
  await expect(save).toBeDisabled();
  const review=dialog.getByLabel('I reviewed the current nightly price.');
  await review.check();
  await price.fill('1700.50');
  await expect(save).toBeDisabled();
  await review.check();
  expect(attempts).toHaveLength(1);
  await save.click();
  await expect(dialog).toHaveCount(0);
  expect(attempts).toEqual([
   {name:'Family suite',baseRateId:'21',baseNightlyMinor:170000,expectedNightlyMinor:150025},
   {name:'Family suite',baseRateId:'21',baseNightlyMinor:170050,expectedNightlyMinor:160000},
  ]);
 });
}
