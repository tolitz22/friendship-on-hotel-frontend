import {beforeEach,describe,expect,it,vi} from 'vitest';
import {previewStayAmendment,previewGroupMove,saveGroupMove,savePricedAmendment} from './stayAmendmentPreview';
import {requestJson} from './http';
import {readSession} from './session';
vi.mock('./http',()=>({requestJson:vi.fn()}));
vi.mock('./session',()=>({readSession:vi.fn(),hotelPath:(path:string)=>'/hotels/1'+path}));
const data={id:'2',oldCheckIn:'2026-11-01',oldCheckOut:'2026-11-02',checkIn:'2026-12-01',checkOut:'2026-12-02',currency:'PHP',originalRoomSubtotalMinor:20000,proposedRoomSubtotalMinor:15000,differenceMinor:-5000,nightlyRates:[{date:'2026-12-01',amountMinor:15000,source:'base'}],closedPeriodAffected:true,previewOnly:true,saved:false};
beforeEach(()=>{vi.resetAllMocks();vi.mocked(readSession).mockReturnValue({hotelId:'1'} as ReturnType<typeof readSession>);vi.mocked(requestJson).mockResolvedValue({data});});
describe('priced stay preview boundary',()=>{
 it('uses only the preview endpoint and preserves reductions and closed-period warnings',async()=>{
  expect(await previewStayAmendment('1','2',data.checkIn,data.checkOut)).toMatchObject({differenceMinor:-5000,closedPeriodAffected:true,saved:false});
  expect(requestJson).toHaveBeenCalledWith('/hotels/1/bookings/2/dates/preview',{method:'POST',body:{checkIn:data.checkIn,checkOut:data.checkOut,pricingMode:'reprice'}});
 });
 it.each([{id:'3'},{checkOut:'2026-12-03'},{saved:true},{previewOnly:false},{differenceMinor:'5000'}])('rejects mismatched or unsafe responses %s',async change=>{
  vi.mocked(requestJson).mockResolvedValue({data:{...data,...change}});
  await expect(previewStayAmendment('1','2',data.checkIn,data.checkOut)).rejects.toThrow();
 });
 it('rejects a hotel switch while loading',async()=>{
  vi.mocked(requestJson).mockImplementation(async()=>{vi.mocked(readSession).mockReturnValue({hotelId:'3'} as ReturnType<typeof readSession>);return {data};});
  await expect(previewStayAmendment('1','2',data.checkIn,data.checkOut)).rejects.toThrow('context changed');
 });
});

describe('calendar move review boundary',()=>{
 const fingerprint='a'.repeat(64);
 const room={...data,closedPeriodAffected:false,pricedSaveAvailable:true,reviewFingerprint:fingerprint,pricingMode:'reprice' as const,destinationRoomId:'11'};
 const group={groupId:'8',checkIn:data.checkIn,checkOut:data.checkOut,rooms:[room,{...room,id:'3',destinationRoomId:'12'}],reviewFingerprint:fingerprint,saved:false};
 it('binds the destination room and pricing mode to the preview',async()=>{
  vi.mocked(requestJson).mockResolvedValue({data:room});
  const review=await previewStayAmendment('1','2',data.checkIn,data.checkOut,'11');
  expect(requestJson).toHaveBeenCalledWith('/hotels/1/bookings/2/calendar-move/preview',{method:'POST',body:{checkIn:data.checkIn,checkOut:data.checkOut,roomId:'11',pricingMode:'reprice'}});
  vi.mocked(requestJson).mockClear();
  await expect(savePricedAmendment('1','2',data.checkIn,data.checkOut,review,'12')).rejects.toThrow();
  await expect(savePricedAmendment('1','2',data.checkIn,data.checkOut,review,'11','keep_original')).rejects.toThrow();
  expect(requestJson).not.toHaveBeenCalled();
 });
 it('rejects duplicate group members and wrong group identity',async()=>{
  for(const change of [{rooms:[room,room]},{groupId:'9'},{saved:true}]){
   vi.mocked(requestJson).mockResolvedValue({data:{...group,...change}});
   await expect(previewGroupMove('1','2','8',data.checkIn,data.checkOut)).rejects.toThrow();
  }
 });
 it('saves linked rooms using one reviewed request',async()=>{
  vi.mocked(requestJson).mockResolvedValue({data:group});
  const review=await previewGroupMove('1','2','8',data.checkIn,data.checkOut);
  vi.mocked(requestJson).mockResolvedValue({data:{...group,saved:true}});
  await expect(saveGroupMove('1','2','8',review,'reprice')).resolves.toMatchObject({saved:true});
  expect(requestJson).toHaveBeenLastCalledWith('/hotels/1/bookings/2/calendar-group-move',{method:'PATCH',body:{checkIn:data.checkIn,checkOut:data.checkOut,pricingMode:'reprice',reviewFingerprint:fingerprint}});
 });
 it('blocks group save when any room requires financial correction',async()=>{
  vi.mocked(requestJson).mockResolvedValue({data:{...group,rooms:[room,{...room,id:'3',closedPeriodAffected:true}]}});
  const review=await previewGroupMove('1','2','8',data.checkIn,data.checkOut);
  vi.mocked(requestJson).mockClear();
  await expect(saveGroupMove('1','2','8',review,'reprice')).rejects.toThrow();
  expect(requestJson).not.toHaveBeenCalled();
 });
});
