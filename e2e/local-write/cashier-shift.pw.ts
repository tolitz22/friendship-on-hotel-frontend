import {expect,test} from '@playwright/test';

const localApi='http://127.0.0.1:8186';
const hotelPath='/api/v1/hotels/1';

test('manager opens and reconciles a balanced cash drawer on a real mobile session',async({page},info)=>{
 const password=process.env.FOH_QA_BROWSER_PASSWORD;
 if(!password)throw new Error('Set FOH_QA_BROWSER_PASSWORD for the synthetic QA account.');

 await page.route('**/api/v1/**',route=>{
  if(new URL(route.request().url()).origin!==localApi)return route.abort();
  return route.continue();
 });
 await page.goto('/cashier-shifts');
 await page.getByRole('textbox',{name:'Email address'}).fill('qa-a@example.test');
 await page.getByLabel('Password',{exact:true}).fill(password);
 await page.getByRole('button',{name:'Sign in',exact:true}).click();
 const drawer=page.getByRole('region',{name:'My cash drawer'});
 await expect(drawer).toBeVisible();
 const property=await page.evaluate(async url=>{
  const response=await fetch(url,{credentials:'include',headers:{Accept:'application/json'}});
  if(!response.ok)throw new Error('Unable to verify the disposable property.');
  return (await response.json()).data.name;
 },localApi+hotelPath);
 expect(property).toBe('QA-20261130-01 Property A');

 await drawer.getByLabel(/Opening cash in drawer/).fill('512.34');
 const opening=page.waitForResponse(response=>response.url()===localApi+hotelPath+'/cashier-shifts'
  &&response.request().method()==='POST');
 await drawer.getByRole('button',{name:'Open my cashier shift'}).click();
 const opened=await opening;
 expect(opened.status()).toBe(201);
 const shift=(await opened.json()).data;
 expect(shift).toMatchObject({status:'open',openingFloatMinor:51234,expectedCashMinor:null});
 await expect(drawer.getByText('Ready to accept guest cash payments')).toBeVisible();
 await expect(drawer.getByText('Expected cash',{exact:true})).toHaveCount(0);
 await drawer.getByRole('button',{name:/End cashier shift/}).click();
 const dialog=page.getByRole('dialog',{name:'End cashier shift'});
 await expect(dialog).toBeVisible();
 const submit=dialog.getByRole('button',{name:'Submit count and end shift'});
 await dialog.getByLabel(/Actual cash counted/).fill('512.34');
 await expect(submit).toBeDisabled();
 await dialog.getByRole('checkbox',{name:/I counted the physical cash/}).check();
 const closing=page.waitForResponse(response=>response.url()===localApi+hotelPath+'/cashier-shifts/'+shift.id+'/close'
  &&response.request().method()==='POST');
 await submit.click();
 const closed=await closing;
 expect(closed.status()).toBe(200);
 expect((await closed.json()).data).toMatchObject({
  status:'reconciled',expectedCashMinor:51234,countedCashMinor:51234,varianceMinor:0,
 });
 await expect(dialog).toHaveCount(0);
 await expect(drawer.getByRole('button',{name:'Open my cashier shift'})).toBeVisible();
 await expect.poll(()=>page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:info.outputPath('reconciled-mobile-drawer.png')});
});
