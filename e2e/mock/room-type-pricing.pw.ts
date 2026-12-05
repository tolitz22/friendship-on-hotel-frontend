import {test,expect} from '@playwright/test';

test('room type pricing can be created and edited in the catalog',async({page},testInfo)=>{
 const origin='http://127.0.0.1:5174';
 const hotel={id:'1',name:'Test Hotel',role:'admin'};
 const profile={id:'1',name:'Test Admin',email:'admin@example.test',hotels:[hotel]};
 const types:Array<{id:string;hotelId:string;name:string;maxOccupancy:number;roomKind:string;baseOccupancy:number;baseRateId:string;baseNightlyMinor:number;photoHash:null}>=[];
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
   const record={...body,id:'11',hotelId:'1',baseRateId:'21',photoHash:null};types.push(record);return reply({data:record},201);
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
 await page.getByRole('button',{name:'Room type',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Add room type'});
 await expect(dialog).toBeVisible();
 await dialog.getByLabel('Room type name').fill('Family');
 await dialog.getByLabel('Room kind').selectOption('private');
 await dialog.getByLabel('Base price per night (PHP)').fill('1500.25');
 await dialog.getByLabel('Maximum occupants').fill('4');
 await dialog.getByLabel('Base occupancy (adults)').fill('5');
 await dialog.getByRole('button',{name:'Create room type'}).click();
 await expect(dialog.getByRole('alert')).toContainText('Base occupancy');
 expect(writes).toHaveLength(0);
 await dialog.getByLabel('Base occupancy (adults)').fill('2');
 await expect(dialog.getByLabel('Bathroom type')).toHaveCount(0);
 await dialog.getByRole('button',{name:'Create room type'}).click();
 await expect(dialog).toHaveCount(0);
 expect(writes[0]).toMatchObject({name:'Family',roomKind:'private',baseOccupancy:2,maxOccupancy:4,baseNightlyMinor:150025});
 await page.getByRole('row').filter({hasText:'Family'}).getByRole('button',{name:'Edit'}).click();
 const edit=page.getByRole('dialog',{name:'Edit room type'});
 await expect(edit.getByLabel('Base price per night (PHP)')).toHaveValue('1500.25');
 await edit.getByLabel('Base price per night (PHP)').fill('1700');
 await edit.getByRole('button',{name:'Save changes'}).click();
 await expect(edit).toHaveCount(0);
 expect(writes[1]).toMatchObject({baseRateId:'21',expectedNightlyMinor:150025,baseNightlyMinor:170000});
});
