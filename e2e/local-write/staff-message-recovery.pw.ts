import {readFile} from 'node:fs/promises';
import {expect,test,type Page} from '@playwright/test';

const web='http://127.0.0.1:5186';
const api='http://127.0.0.1:8186/api/v1';

async function signIn(page:Page,path:string,email:string,password:string){
 await page.route('**/api/v1/**',route=>new URL(route.request().url()).origin===new URL(api).origin
  ?route.continue():route.abort());
 await page.goto(web+path);
 await page.getByRole('textbox',{name:'Email address'}).fill(email);
 await page.getByLabel('Password',{exact:true}).fill(password);
 const profile=page.waitForResponse(response=>response.url()===api+'/auth/me'&&response.ok(),{timeout:12_000});
 await page.getByRole('button',{name:'Sign in',exact:true}).click();
 const hotels=(await (await profile).json()).data.hotels;
 expect(hotels).toHaveLength(1);
 expect(hotels[0]).toMatchObject({id:'1',name:'QA-20261130-01 Property A'});
}

test('recovers a committed message after a lost response and an offline recipient',async({browser,page})=>{
 const {FOH_QA_MESSAGE_RUN:run,FOH_QA_MESSAGE_PASSWORD:password,FOH_QA_MESSAGE_CONVERSATION:conversation}=process.env;
 test.skip(!run&&!password&&!conversation,'Requires the dedicated message recovery fixture.');
 if(!run||!password||!conversation||!/^\d+$/.test(conversation))throw new Error('Provision a message-recovery fixture first.');
 const context=await browser.newContext({viewport:{width:390,height:844},acceptDownloads:true});
 try{
  const recipient=await context.newPage();
  await signIn(recipient,'/front-desk',`${run}-recipient@example.test`,password);
  const inbox=api+'/hotels/1/staff-messaging/conversations';
  const profile=await recipient.evaluate(async url=>(await fetch(url,{credentials:'include',headers:{Accept:'application/json'}})).json(),inbox);
  expect(profile.data.find((item:{id:number})=>String(item.id)===conversation).unread).toBe(0);
  await expect(recipient.getByRole('navigation',{name:'Front desk mobile navigation'})).toBeVisible();
  await recipient.waitForResponse(response=>response.url()===inbox&&response.ok(),{timeout:15_000});
  await context.setOffline(true);

  await signIn(page,`/messages?conversation=${conversation}`,`${run}-sender@example.test`,password);
  const history=page.getByLabel('Message history');
  await expect(history.getByText('Synthetic attachment recovery drill',{exact:true})).toBeVisible();
  await page.route(`${inbox}/${conversation}/messages`,async route=>{
   const committed=await route.fetch();
   expect(committed.status()).toBe(200);
   await route.abort('connectionreset');
  },{times:1});
  const draft=page.getByRole('textbox',{name:'Write a message'});
  const message='Browser retry '+run;
  const content=Buffer.from('%PDF-1.4\n% Synthetic Playwright evidence\n%%EOF\n');
  await draft.fill(message);
  await page.locator('input[type=file]').setInputFiles({name:'qa-browser.pdf',mimeType:'application/pdf',buffer:content});
  const send=page.getByRole('button',{name:'Send',exact:true});
  const failed=page.waitForEvent('requestfailed',request=>request.url()===`${inbox}/${conversation}/messages`);
  await send.click();
  const original=await failed;
  await expect(draft).toHaveValue(message);
  await expect(send).toBeEnabled();
  const replay=page.waitForResponse(response=>response.url()===original.url()&&response.ok());
  await send.click();
  expect((await replay).request().postDataJSON().client_id).toBe(original.postDataJSON().client_id);
  await expect(history.getByText(message,{exact:true})).toHaveCount(1);

  await recipient.bringToFront();
  await context.setOffline(false);
  const arrival=recipient.getByLabel('Incoming staff messages');
  await expect(arrival.getByText('New staff message',{exact:true})).toBeVisible({timeout:15_000});
  const read=recipient.waitForResponse(response=>response.url()===`${inbox}/${conversation}/read`&&response.ok());
  await arrival.getByRole('link',{name:'Open conversation'}).click();
  await expect(recipient.getByLabel('Message history').getByText(message,{exact:true})).toHaveCount(1);
  await read;
  const [download]=await Promise.all([
   recipient.waitForEvent('download'),recipient.getByRole('button',{name:/qa-browser\.pdf/}).click(),
  ]);
  expect(download.suggestedFilename()).toBe('qa-browser.pdf');
  expect(await readFile(await download.path())).toEqual(content);
  await expect.poll(()=>recipient.evaluate(async ({url,id})=>{
   const result=await (await fetch(url,{credentials:'include',headers:{Accept:'application/json'}})).json();
   return result.data.find((item:{id:number})=>String(item.id)===id).unread;
  },{url:inbox,id:conversation})).toBe(0);
 }finally{
  await context.close();
 }
});
