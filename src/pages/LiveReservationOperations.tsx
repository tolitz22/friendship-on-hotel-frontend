import './LiveBookingDetails.css';
import {BookingRoomList,BookingRoomsDialog} from '../components/BookingRoomsDialog';
import {useBookingRoomGroup} from '../api/groupReservations';
import {useGroupFinancialSummary} from '../api/groupFinance';
import {ConsolidatedBillModal} from '../components/ConsolidatedBillModal';
import {useConsolidatedBill} from '../api/consolidatedBill';
import {RecordGuestPayment} from '../components/RecordGuestPayment';
import {bookingSourceLabel} from '../api/bookingSource';
import {BookingTaxSnapshotPanel} from '../components/BookingTaxSnapshotPanel';
import {useEffect,useRef,useState} from 'react';
import type {FormEvent} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {Link} from '@tanstack/react-router';
import {AlertTriangle,CheckCircle2,ArrowRight,UserRound,Clock3,BedDouble,ShieldCheck,RefreshCw,X,CreditCard,CalendarDays,Moon,ChevronDown,Check} from 'lucide-react';
import type {LiveRecord} from '../api/liveReservations';
import {
 allowedOperation,assignLiveRoom,transferLiveRoom,transitionLiveStay,
 useLiveRoomChoices,useLiveReservationHistory,
} from '../api/liveReservationOperations';
import type {Operation} from '../api/liveReservationOperations';
import {hotelPath,readSession} from '../api/session';
import {getJson,requestJson} from '../api/http';
import {z} from 'zod';
import {addDays} from '../features/reservations/calendarDate';
import {ApiError} from '../api/http';
import {financialCheckoutBlock,getSettlementStatement,useSettlementStatement} from '../components/SettlementPanel';
import {isGuestBillSettled} from '../features/billing/reviewedPaymentSettlement';
import {previewStayAmendment,canSavePricedAmendment,savePricedAmendment,type AmendmentPreview} from '../api/stayAmendmentPreview';
import {StayExtensionModal} from '../components/StayExtensionModal';
import {useReadinessPolicy} from '../api/readinessEnforcementPolicy';
import {useLiveReadiness} from '../api/liveRoomReadiness';
import {useBookingTurnover} from '../api/liveBookingTurnover';
import {listHousekeepingTasks,parseLiveHousekeeping} from '../api/liveHousekeeping';
import {taskNames} from '../features/housekeeping/taskDisplay';
import {useHotelAuth} from '../components/AuthProvider';
import {ReservationApprovalRequests} from '../components/ReservationApprovalRequests';
import {EarlyCheckInRequest} from '../components/EarlyCheckInRequest';
import {EarlyCheckOutRequest} from '../components/EarlyCheckOutRequest';
import {ReservationSpecialRequests} from '../components/ReservationSpecialRequests';
import {QueryFeedback} from '../components/QueryFeedback';
import {hotelToday} from '../features/reservations/calendarDate';
import {dateLabel,statusLabel,readableDateTime,readableDate} from '../lib/format';
import {auditActorName} from '../components/ReadableAuditEvent';
import {listHotelStaff} from '../api/liveStaff';
import {useQueries,useQuery} from '@tanstack/react-query';

export function LiveReservationOperations({record,onClose,preferredRoomId,preferredRoomNumber,deskAction}:{
 record:LiveRecord;onClose:()=>void;preferredRoomId?:string|null;preferredRoomNumber?:string|null;
 deskAction?:'assign'|'check-in'|'check-out'|'extend'|null;
}){
 const {hotelId,user}=useHotelAuth();
 const canOperate=!!hotelId&&!!user?.hotels.some(h=>h.id===hotelId&&(h.role==='admin'||h.role==='front_desk'));
 const manager=!!hotelId&&!!user?.hotels.some(h=>h.id===hotelId&&h.role==='admin');
 const canDo=(permission:string)=>!!user?.hotels.some(h=>h.id===hotelId
  &&(h.role==='admin'||h.permissions?.includes(permission)===true||h.role==='front_desk'&&!h.permissions));
 const staff=useQuery({queryKey:['hotel-staff',hotelId],queryFn:listHotelStaff,enabled:manager});
 const [tab,setTab]=useState<'rooms'|'actions'|'guests'|'billing'|'notes'|'history'>(deskAction==='check-in'||deskAction==='check-out'||deskAction==='extend'?'actions':'rooms');
 const [editRoomsOpen,setEditRoomsOpen]=useState(false);
 const roomGroup=useBookingRoomGroup(record.id,canDo('reservation.read'));
 const groupFinance=useGroupFinancialSummary(canDo('finance.read')?roomGroup.data?.id??'':'');
 const combined=groupFinance.data?.currencies.length===1&&groupFinance.data.rooms.every(r=>r.priced)?groupFinance.data.currencies[0]:undefined;
 const payableGroup=!!combined&&combined.currency==='PHP'&&combined.balanceAfterRecordedPaymentsMinor>0&&combined.pendingReviewPaymentsMinor===0&&!!groupFinance.data?.rooms.some(r=>r.priced&&!r.signed&&r.balanceAfterRecordedPaymentsMinor>0);
 const [checkInOpen,setCheckInOpen]=useState(false);
 const checkInDialog=useRef<HTMLDialogElement>(null);
 const openedArrivalShortcut=useRef<string|null>(null);
 const [paymentOpen,setPaymentOpen]=useState(false);
 const [combinedBillOpen,setCombinedBillOpen]=useState(false);
 const consolidated=useConsolidatedBill(hotelId??'',record.id,canDo('finance.read')&&record.lifecycleState==='checked_in');
 const combinedReadiness=consolidated.data?.checkout;
 const [paymentBusy,setPaymentBusy]=useState(false);
 const paymentDialog=useRef<HTMLDialogElement>(null);
 const [roomPage,setRoomPage]=useState(1);
 const [showRoomPicker,setShowRoomPicker]=useState(false);
 const [housekeepingOpen,setHousekeepingOpen]=useState(false);
 const [historyPage,setHistoryPage]=useState(1);
 const [roomId,setRoomId]=useState('');
 const [transferReason,setTransferReason]=useState('');
 const [transferConfirmed,setTransferConfirmed]=useState(false);
 const movingRoom=record.lifecycleState==='checked_in';
 const canChooseRoom=canDo('booking.assign_room')&&(!movingRoom||canDo('booking.transfer_room'));
 const [confirmedDepartureAt,setConfirmedDepartureAt]=useState('');
 const [acknowledged,setAcknowledged]=useState(false);
 const [busy,setBusy]=useState(false);
 const [success,setSuccess]=useState('');
 const [error,setError]=useState('');
 const [lastOperation,setLastOperation]=useState<'assign'|Operation|null>(null);
 const inFlight=useRef(false);
 const roomDialog=useRef<HTMLDialogElement>(null);
 const lifecycleRef=useRef<HTMLElement>(null);
 const cancellationDialog=useRef<HTMLDialogElement>(null);
 const [cancelError,setCancelError]=useState('');
 const [cancelSaved,setCancelSaved]=useState(false);
 const statusMenuRef=useRef<HTMLDivElement>(null);
 const statusButtonRef=useRef<HTMLButtonElement>(null);
 const [statusMenuOpen,setStatusMenuOpen]=useState(false);
 useEffect(()=>{
  if(!statusMenuOpen)return;
  const outside=(event:PointerEvent)=>{if(event.target instanceof Node&&!statusMenuRef.current?.contains(event.target))setStatusMenuOpen(false);};
  document.addEventListener('pointerdown',outside);
  return ()=>document.removeEventListener('pointerdown',outside);
 },[statusMenuOpen]);
 useEffect(()=>{setStatusMenuOpen(false);},[record.id,record.lifecycleState,hotelId]);
 const client=useQueryClient();
 const roomChoices=useLiveRoomChoices(record,roomPage,canChooseRoom&&showRoomPicker);
 const history=useLiveReservationHistory(record,historyPage);
 const readinessPolicy=useReadinessPolicy();
 const readiness=useLiveReadiness(record.assignedRoomId);
 const turnover=useBookingTurnover(record.id,record.lifecycleState==='checked_out');
 const earlyCheckoutEvent=history.data?.data.find(event=>event.eventType==='early_check_out');
 const selectedRoom=roomChoices.data?.data.find(r=>r.id===roomId);
 const canAssign=canChooseRoom&&(record.lifecycleState==='confirmed'||movingRoom&&!!record.assignedRoomId&&transferReason.trim().length>=10&&transferConfirmed)
  &&!!selectedRoom&&selectedRoom.status==='available'
  &&roomId!==record.assignedRoomId&&!busy;
 const choiceStatus=selectedRoom?.reason==='maintenance_block'
  ?'Blocked by maintenance for the selected nights.'
  :selectedRoom?.reason==='reservation_conflict'
  ?'Already assigned to another reservation during this stay.'
  :selectedRoom?.reason==='not_ready'?'Complete housekeeping and a current physical inspection before transferring.':selectedRoom?.current?'This is already the assigned room.'
  :selectedRoom?'No listed conflicts. We’ll check availability again when you assign the room.'
  :'Select an available room to proceed.';
 const hotelDate=hotelToday();
 const expiredStay=record.lifecycleState==='confirmed'&&hotelDate>=record.checkOut;
 const noShowDate=record.noShowEligibleAt?new Date(record.noShowEligibleAt):null;
 const canMarkNoShow=record.lifecycleState==='confirmed'&&canDo('booking.no_show')
  &&(noShowDate?Date.now()>=noShowDate.getTime():expiredStay&&manager);
 const lateArrival=record.lifecycleState==='confirmed'&&record.checkIn<hotelDate&&hotelDate<record.checkOut;
 const [newArrival,setNewArrival]=useState(hotelDate);
 const [newDeparture,setNewDeparture]=useState(addDays(hotelDate,1));
 const amendDialog=useRef<HTMLDialogElement>(null);
 const [amendError,setAmendError]=useState('');
 const [amendPreview,setAmendPreview]=useState<AmendmentPreview|null>(null);
 async function reviewAmendment(){
  if(!hotelId||!manager||inFlight.current)return;
  inFlight.current=true;setBusy(true);setAmendError('');setAmendPreview(null);
  try{setAmendPreview(await previewStayAmendment(hotelId,record.id,newArrival,newDeparture));}
  catch(cause){setAmendError(cause instanceof Error?cause.message:'Could not review these dates.');}
  finally{inFlight.current=false;setBusy(false);}
 }
 const noShowDialog=useRef<HTMLDialogElement>(null);
 const [noShowError,setNoShowError]=useState('');
 const roomRestricted=readiness.isSuccess&&(readiness.data.blockers.activeInventoryBlockToday||readiness.data.blockers.activeRoomImpactMaintenance);
 const readyForEnforcedCheckin=readinessPolicy.isSuccess&&(
  !readinessPolicy.data.enforceAtCheckIn || (readiness.isSuccess&&readiness.data.advisoryReady)
 );
 const canCheckIn=canDo('booking.check_in')&&allowedOperation(record,'check-in',hotelDate)
  &&readyForEnforcedCheckin&&!roomRestricted&&acknowledged&&!busy;
 const checkoutStatement=useSettlementStatement(hotelId,record.id,canDo('finance.read'));
 const comp=record.isComplimentary===true;
 const compStatement=checkoutStatement.data;
 const compHasActivity=!!compStatement&&(compStatement.charges.length>0||compStatement.adjustments.length>0||compStatement.payments.length>0||compStatement.refunds.length>0||compStatement.allocations.length>0);
 const compFinancialBlock=comp&&compStatement?(!compStatement.canSignOff||!compStatement.signedSnapshotIntegrity?compStatement.blockers[0]??'Resolve complimentary booking financial obligations.':compHasActivity&&!compStatement.signed?'Complete reviewed settlement before checkout.':null):null;
 const financialBlock=comp?compFinancialBlock:combinedReadiness?combinedReadiness.financiallyEligible?null:combinedReadiness.rooms.find(r=>!r.financiallyEligible)?.reason??'Resolve the combined bill before checkout.':checkoutStatement.isSuccess?financialCheckoutBlock(checkoutStatement.data):null;
 const paymentCovered=checkoutStatement.isSuccess&&isGuestBillSettled(checkoutStatement.data);
 const paymentReady=(combinedReadiness?.financiallyEligible??paymentCovered)&&!financialBlock;

 // Checkout permission is independent of permission to view the financial statement.
 // Billing preview is advisory for submission; the lifecycle endpoint validates billing under lock.
 const checkoutBlockReason=!canDo('booking.check_out')?'Your role does not have permission to complete checkout.'
  :!allowedOperation(record,'check-out',hotelDate)?'Normal checkout opens '+dateLabel(record.checkOut)+'. Use early checkout if the guest is leaving sooner.'
  :comp&&canDo('finance.read')&&(!checkoutStatement.isSuccess||checkoutStatement.isFetching)?'Refresh the guest bill before complimentary checkout.'
  :roomGroup.data&&roomGroup.data.roomCount>1&&canDo('finance.read')&&(!combined||groupFinance.isFetching)?'Refresh the combined booking bill before checkout.'
  :roomGroup.data&&roomGroup.data.roomCount>1&&canDo('finance.read')&&(!combinedReadiness||consolidated.isFetching||consolidated.isError)?'Refresh the consolidated financial checks before checkout.'
  :combinedReadiness&&!combinedReadiness.financiallyEligible?financialBlock??'Review the combined bill before checkout.'
  :combined&&!combinedReadiness&&combined.balanceAfterRecordedPaymentsMinor>0?'Collect the remaining booking balance before checkout.'
  :combined&&!combinedReadiness&&combined.pendingReviewPaymentsMinor>0?'Resolve recorded payments before checkout.'
  :comp&&compFinancialBlock?compFinancialBlock
  :checkoutStatement.data?.payments.some(p=>p.status==='pending_review'||p.status==='rejected'||(p.status==='staff_confirmed'&&p.verificationStatus==='rejected'))?'Resolve unconfirmed or rejected payments before checkout.'
  :!acknowledged?'Confirm the departure checklist to continue.':busy?'Saving checkout…':null;
 const canCheckOut=checkoutBlockReason===null;
 const bill=canDo('finance.read')?checkoutStatement.data:undefined;
 const paymentDates=useQuery({queryKey:['live','folio-ledger',hotelId,record.id,'booking-payment-dates'],enabled:tab==='billing'&&canDo('finance.read')&&!!hotelId&&!!bill?.payments.length,retry:false,queryFn:async()=>{
  if(readSession().hotelId!==hotelId)throw new Error('Hotel changed.');
  const result=z.object({data:z.object({summary:z.object({folioId:z.string()}),payments:z.array(z.object({id:z.string(),createdAt:z.string().nullable()}))})}).parse(await getJson<unknown>(hotelPath('/bookings/'+record.id+'/folio-ledger'))).data;
  if(readSession().hotelId!==hotelId||result.summary.folioId!==bill?.folioId)throw new Error('Payment details do not match this booking.');
  return result.payments;
 }});
 const roomCharges=bill?.charges.filter(c=>c.type==='room_night')??[];
 const accommodationMinor=roomCharges.reduce((sum,c)=>sum+c.amountMinor,0);
 const otherChargesMinor=bill?.charges.filter(c=>c.type!=='room_night').reduce((sum,c)=>sum+c.amountMinor,0)??0;
 const adjustmentMinor=bill?bill.netRecordedChargesMinor-accommodationMinor-otherChargesMinor:0;
 const roomTax=bill?.taxAllocations.filter(t=>roomCharges.some(c=>c.id===t.folioEntryId))??[];
 const completeRoomTax=roomCharges.length>0&&roomCharges.every(c=>roomTax.filter(t=>t.folioEntryId===c.id).length===1);
 const roomVatMinor=roomTax.reduce((sum,t)=>sum+t.vatMinor,0);
 const paymentDate=(id:string)=>{const value=paymentDates.data?.find(p=>p.id===id)?.createdAt;if(!value)return '—';return readableDateTime(/^\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}:\\d{2}(?:\\.\\d+)?$/.test(value)?value.replace(' ','T')+'Z':value);};
 const activePayments=bill?.payments.filter(p=>p.status==='pending_review'||p.status==='staff_confirmed')??[];
 const recordedPayments=activePayments.reduce((sum,p)=>sum+p.amountMinor,0);
 const pendingPayment=activePayments.some(p=>p.status==='pending_review'||(bill?.settlementWorkflowEnabled&&p.verificationStatus!=='verified'));
 const billMoney=(minor:number)=>new Intl.NumberFormat('en-PH',{style:'currency',currency:bill?.currency??'PHP'}).format(minor/100);
 const recordedBalance=bill?bill.netRecordedChargesMinor-recordedPayments+bill.verifiedRefundsMinor:0;
 const pendingRecordedMinor=activePayments.filter(p=>p.status==='pending_review').reduce((sum,p)=>sum+p.amountMinor,0);
 const billStatus=!bill?'Unavailable':financialBlock
  ?pendingPayment?'Review pending':recordedBalance>0?'Unpaid balance':'Needs attention'
  :comp&&!compHasActivity&&bill.netRecordedChargesMinor===0?'No payment required'
  :paymentReady||bill.routineCashCheckoutEligible?'Paid'
  :recordedBalance>0?'Unpaid balance':pendingPayment?'Review pending'
  :recordedBalance<0?'Credit / overpayment':recordedBalance===0?'No recorded balance':'Review bill';

 useEffect(()=>{
  setRoomPage(1);setHistoryPage(1);setRoomId('');setAcknowledged(false);setConfirmedDepartureAt('');
  setShowRoomPicker(false);setHousekeepingOpen(false);setAmendPreview(null);
  setSuccess('');setError('');
 },[hotelId,record.id,record.lifecycleState]);
 useEffect(()=>{setCancelSaved(false);setCancelError('');},[hotelId,record.id]);
 useEffect(()=>{setHousekeepingOpen(false);},[record.assignedRoomId]);
 useEffect(()=>{
  if(!preferredRoomId||!preferredRoomNumber||!roomChoices.data||roomId)return;
  const verified=roomChoices.data.data.find(item=>item.id===preferredRoomId
   &&item.number===preferredRoomNumber&&item.roomTypeId===record.roomTypeId);
  if(verified&&verified.status==='available')setRoomId(verified.id);
 },[preferredRoomId,preferredRoomNumber,roomChoices.data,record.roomTypeId,roomId]);
 useEffect(()=>{
  // A front desk shortcut highlights the relevant guarded operation;
  // never execute an assignment or lifecycle transition on navigation.
  if(deskAction!=='check-in')openedArrivalShortcut.current=null;
  if(!deskAction||deskAction==='extend')return;
  setTab(deskAction==='assign'?'rooms':'actions');
  if(deskAction==='assign'){
   if(canChooseRoom&&record.lifecycleState==='confirmed'&&!record.assignedRoomId)setShowRoomPicker(true);
   return;
  }
  const eligible=deskAction==='check-in'?record.lifecycleState==='confirmed'
   :record.lifecycleState==='checked_in';
  if(!eligible)return;
  if(deskAction==='check-in'&&canDo('booking.check_in')){
   const key=hotelId+'-'+record.id;
   if(openedArrivalShortcut.current!==key){openedArrivalShortcut.current=key;setAcknowledged(false);setCheckInOpen(true);}
   return;
  }
  lifecycleRef.current?.scrollIntoView({behavior:'smooth',block:'start'});
 },[deskAction,hotelId,canOperate,record.id,record.lifecycleState,record.assignedRoomId]);
 useEffect(()=>{
  const dialog=roomDialog.current;
  if(showRoomPicker&&dialog&&!dialog.open)dialog.showModal();
 },[showRoomPicker]);
 async function amendDates(event:FormEvent){
  event.preventDefault();
  if(!hotelId||!manager||(amendPreview&&!canSavePricedAmendment(amendPreview))||inFlight.current||newArrival<hotelDate||newDeparture<=newArrival||readSession().hotelId!==hotelId)return;
  inFlight.current=true;setBusy(true);setAmendError('');
  try{
   if(amendPreview)await savePricedAmendment(hotelId,record.id,newArrival,newDeparture,amendPreview);
   else await requestJson(hotelPath('/bookings/'+record.id+'/dates'),{method:'PATCH',body:{checkIn:newArrival,checkOut:newDeparture}});
   if(readSession().hotelId!==hotelId)return;
   amendDialog.current?.close();setAcknowledged(false);setAmendPreview(null);setSuccess('Stay dates updated.');void refresh(hotelId).catch(()=>{});
  }catch(cause){setAmendPreview(null);setAmendError((cause instanceof Error?cause.message:'Could not update stay dates.')+' Review the dates again before retrying.');void refresh(hotelId).catch(()=>{});}
  finally{inFlight.current=false;setBusy(false);}
 }
 async function cancelBooking(event:FormEvent){
  event.preventDefault();
  if(!hotelId||!canOperate||!canDo('booking.cancel')||record.lifecycleState!=='confirmed'||cancelSaved||inFlight.current||readSession().hotelId!==hotelId)return;
  inFlight.current=true;setBusy(true);setCancelError('');
  try{
   const result=z.object({data:z.object({id:z.string(),status:z.literal('cancelled')})}).parse(await requestJson<unknown>(hotelPath('/bookings/'+record.id+'/cancel-direct'),{method:'POST'}));
   if(readSession().hotelId!==hotelId)return;
   if(result.data.id!==record.id)throw new Error('Unexpected cancellation response. Refresh the booking before retrying.');
   setCancelSaved(true);
   cancellationDialog.current?.close();
   await refresh(hotelId);
   setTab('rooms');
  }catch(cause){
   setCancelError(cause instanceof Error?cause.message:'Unable to cancel. Try again.');
   if(readSession().hotelId===hotelId)void refresh(hotelId).catch(()=>{});
  }finally{inFlight.current=false;setBusy(false);}
 }
 async function markNoShow(event:FormEvent){
  event.preventDefault();
  if(!hotelId||!canMarkNoShow||inFlight.current||readSession().hotelId!==hotelId)return;
  inFlight.current=true;setBusy(true);setNoShowError('');
  try{
   const result=await requestJson<{data:{status:string;financialReviewRequired?:boolean}}>(hotelPath('/bookings/'+record.id+'/no-show'),{method:'POST'});
   if(readSession().hotelId!==hotelId)return;
   noShowDialog.current?.close();setSuccess(result.data.financialReviewRequired?'Guest marked as no-show. Review charges and deposits in Billing.':'Guest marked as no-show.');void refresh(hotelId).catch(()=>{});
  }catch(cause){setNoShowError(cause instanceof Error?cause.message:'Could not mark this booking as no-show.');}
  finally{inFlight.current=false;setBusy(false);}
 }
 function openRoomPicker(){
  if(!canChooseRoom)return;
  setRoomPage(1);setRoomId('');setTransferReason('');setTransferConfirmed(false);setError('');setShowRoomPicker(true);
 }
 async function refresh(hotel:string){
  await Promise.all([
   client.invalidateQueries({queryKey:['live','reservation-records',hotel]}),
   client.invalidateQueries({queryKey:['live','room-calendar',hotel]}),
   client.invalidateQueries({queryKey:['live','housekeeping',hotel]}),
   client.invalidateQueries({queryKey:['live','room-rack',hotel]}),
   client.invalidateQueries({queryKey:['live','reservation-detail',hotel]}),
   client.invalidateQueries({queryKey:['live','booking-room-group',hotel]}),
   client.invalidateQueries({queryKey:['live','group-room-amounts',hotel]}),
   client.invalidateQueries({queryKey:['live','group-finance',hotel]}),
   client.invalidateQueries({queryKey:['live','booking-turnover',hotel]}),
   client.invalidateQueries({queryKey:['live','front-desk','manifest',hotel]}),
   client.invalidateQueries({queryKey:['live','availability',hotel]}),
   client.invalidateQueries({queryKey:['live','assignable-rooms',hotel]}),
   client.invalidateQueries({queryKey:['live','room-choices',hotel]}),
   client.invalidateQueries({queryKey:['live','room-blocks',hotel]}),
   client.invalidateQueries({queryKey:['live','room-readiness',hotel]}),
   client.invalidateQueries({queryKey:['live','readiness-policy',hotel]}),
   client.invalidateQueries({queryKey:['live','readiness-dashboard',hotel]}),
   client.invalidateQueries({queryKey:['live','reservation-history',hotel]}),
   client.invalidateQueries({queryKey:['live','billing-folios',hotel]}),
   client.invalidateQueries({queryKey:['live','consolidated-bill',hotel]}),
   client.invalidateQueries({queryKey:['live','financial-business-day',hotel]}),
   client.invalidateQueries({queryKey:['live','night-audit-preview',hotel]}),
   client.invalidateQueries({queryKey:['live','night-audit-reconciliation',hotel]}),
   client.invalidateQueries({queryKey:['live','folio-ledger',hotel]}),
   client.invalidateQueries({queryKey:['live','settlement-statement',hotel]}),
   client.invalidateQueries({queryKey:['live','booking-forecast',hotel]}),
  ]);
 }
 async function perform(action:'assign'|Operation,event?:FormEvent){
  event?.preventDefault();
  if(!hotelId||!canOperate||inFlight.current)return;
  if(action==='assign'&&!canAssign)return;
  if(action==='check-in'&&!canCheckIn)return;
  if(action==='check-out'&&!canCheckOut)return;
  const targetHotel=hotelId;
  inFlight.current=true;setBusy(true);setError('');setSuccess('');setLastOperation(action);
  try{
   if(action==='assign'){
    const data=movingRoom?await transferLiveRoom(targetHotel,record,roomId,transferReason):await assignLiveRoom(targetHotel,record,roomId);
    if(readSession().hotelId!==targetHotel)return;
    setSuccess(movingRoom?'Guest transferred. A cleaning task was created for the vacated room; booking and bill remain unchanged.':data.unchanged?'Room assignment was already recorded.':'Room assigned successfully.');
    roomDialog.current?.close();
    setShowRoomPicker(false);
   }else{
    const data=await transitionLiveStay(targetHotel,record,action,action==='check-out'?confirmedDepartureAt:undefined);
    if(readSession().hotelId!==targetHotel)return;
    setSuccess(data.status==='checked_in'?'Guest checked in successfully.':'Checkout recorded. Laravel creates a checkout-clean housekeeping task.');
    if(action==='check-in')checkInDialog.current?.close();
   }
   setAcknowledged(false);
   // Do not misreport a committed write as failed because a cache refresh failed.
   void refresh(targetHotel).catch(()=>{});
  }catch(cause){
   if(cause instanceof ApiError&&cause.status===409){
    // Display new room conflicts after another staff member acts.
    void Promise.all([
     client.invalidateQueries({queryKey:['live','room-choices',targetHotel,record.id]}),
     client.invalidateQueries({queryKey:['live','reservation-detail',targetHotel,record.id]}),
     client.invalidateQueries({queryKey:['live','settlement-statement',targetHotel,record.id]}),
    ]).catch(()=>{});
   }
   if(readSession().hotelId===targetHotel)
    setError(cause instanceof Error?cause.message:'The operation result could not be confirmed. Refresh hotel records before retrying.');
  }finally{inFlight.current=false;setBusy(false);}
 }

 useEffect(()=>{
  const dialog=checkInDialog.current;
  if(checkInOpen&&dialog&&!dialog.open)dialog.showModal();
 },[checkInOpen]);
 useEffect(()=>{
  const dialog=paymentDialog.current;
  if(paymentOpen&&dialog&&!dialog.open)dialog.showModal();
 },[paymentOpen]);
 const isConfirmed=record.lifecycleState==='confirmed';
 const isInHouse=record.lifecycleState==='checked_in';
 const earlyDepartureWindow=isInHouse&&hotelDate>=record.checkIn&&hotelDate<record.checkOut;
 const isFinished=record.lifecycleState==='checked_out'||record.lifecycleState==='cancelled'||record.lifecycleState==='no_show';
 const roomAssigned=!!record.assignedRoomId;
 const linkedRooms=roomGroup.data?.rooms??[];
 const extraRoomStatements=useQueries({queries:linkedRooms.filter(r=>r.bookingId!==record.id).map(r=>({queryKey:['live','settlement-statement',hotelId,r.bookingId],enabled:tab==='rooms'&&canDo('finance.read')&&!!hotelId,queryFn:()=>getSettlementStatement(hotelId!,r.bookingId),retry:false,staleTime:0}))});
 const priceStatements=[...(bill?[bill]:[]),...extraRoomStatements.flatMap(q=>q.data?[q.data]:[])];
 const priceRows=priceStatements.flatMap(s=>s.charges.filter(c=>c.type==='room_night').map(c=>({key:s.bookingId+'-'+c.id,roomType:linkedRooms.find(r=>r.bookingId===s.bookingId)?.roomTypeName??record.roomTypeName??'—',room:linkedRooms.find(r=>r.bookingId===s.bookingId)?.roomNumber??(s.bookingId===record.id?record.assignedRoomNumber:null)??'Not assigned',date:c.stayDate,amount:c.amountMinor,currency:s.currency})));
 const priceReady=roomGroup.isSuccess&&!!bill&&extraRoomStatements.every(q=>q.isSuccess);
 const priceCurrencies=[...new Set(priceStatements.map(s=>s.currency))];
 const nonCancelledRooms=linkedRooms.filter(r=>r.status!=='cancelled'&&r.status!=='no_show');
 const overviewRooms=nonCancelledRooms.length?nonCancelledRooms:linkedRooms;
 const overviewArrival=overviewRooms.length?overviewRooms.map(r=>r.checkIn).sort()[0]:record.checkIn;
 const overviewDeparture=overviewRooms.length?overviewRooms.map(r=>r.checkOut).sort().at(-1)??record.checkOut:record.checkOut;
 const overviewNights=Math.max(0,(Date.parse(overviewDeparture+'T00:00:00Z')-Date.parse(overviewArrival+'T00:00:00Z'))/86400000);
 const variedDates=overviewRooms.some(r=>r.checkIn!==overviewArrival||r.checkOut!==overviewDeparture);
 const knownGuestIds=new Set(overviewRooms.flatMap(r=>r.guestId?[r.guestId]:[]));
 const currentGuestId=linkedRooms.find(r=>r.bookingId===record.id)?.guestId;
 const additionalGuests=currentGuestId?[...knownGuestIds].filter(id=>id!==currentGuestId).length:0;
 const nationality=overviewRooms.find(r=>r.bookingId===record.id)?.nationality?.trim();
 const groupSources=new Set(overviewRooms.flatMap(r=>r.bookingSource?[r.bookingSource]:[]));
 const overviewSource=groupSources.size>1?'Multiple sources':bookingSourceLabel(record.bookingSource);
 const overviewGuestCount=overviewRooms.length&&overviewRooms.every(r=>r.guestId)?knownGuestIds.size:null;
 const canAddRoom=canDo('booking.create')&&canDo('booking.add_room')&&(isConfirmed||isInHouse)&&hotelDate<record.checkOut&&roomGroup.isSuccess&&(roomGroup.data?.roomCount??1)<10;
 const roomListProps={record,group:roomGroup.data,hotelId,finance:canDo('finance.read'),canAssign:canChooseRoom,canAdd:canAddRoom,onEdit:()=>{setEditRoomsOpen(false);openRoomPicker();},amount:bill?.netRecordedChargesMinor,currency:bill?.currency};
 const allowStayAction=canOperate&&(isConfirmed||isInHouse);
 const linkedStates=new Set(linkedRooms.map(room=>room.status??'unknown'));
 const needsStatusReview=linkedStates.size>1;
 const currentStatus=needsStatusReview?'unknown':linkedRooms.length?Array.from(linkedStates)[0]:record.lifecycleState??'unknown';
 const statusOptions=[
  {value:'pending',label:'Pending',hint:'Pending transitions are not supported.',allowed:false},
  {value:'confirmed',label:'Confirmed',hint:'Reopening or reverting a stay is not supported.',allowed:false},
  {value:'checked_in',label:'Checked in',hint:'Only confirmed bookings can check in.',allowed:canOperate&&isConfirmed&&canDo('booking.check_in')},
  {value:'checked_out',label:'Checked out',hint:'Only checked-in bookings can check out.',allowed:canOperate&&isInHouse&&canDo('booking.check_out')},
  {value:'cancelled',label:'Cancelled',hint:'Only confirmed bookings can be cancelled by authorized booking staff.',allowed:canOperate&&isConfirmed&&canDo('booking.cancel')&&!cancelSaved},
  {value:'no_show',label:'No show',hint:'Available once the hotel no-show policy permits.',allowed:canOperate&&canMarkNoShow},
 ];
 const statusLabelText=needsStatusReview?'Needs review':statusOptions.find(option=>option.value===currentStatus)?.label??statusLabel(currentStatus);
 function chooseBookingStatus(value:string){
  if(busy||paymentBusy||!statusOptions.some(option=>option.value===value&&option.allowed))return;
  setStatusMenuOpen(false);
  if(value==='checked_in'){openCheckIn();return;}
  if(value==='checked_out'){setAcknowledged(false);setTab('actions');requestAnimationFrame(()=>lifecycleRef.current?.scrollIntoView({behavior:'smooth',block:'start'}));return;}
  if(value==='cancelled'){setCancelError('');cancellationDialog.current?.showModal();return;}
  if(value==='no_show'){setTab('actions');setNoShowError('');noShowDialog.current?.showModal();}
 }
 const actionLabel=isConfirmed?'Check in guest':isInHouse?'Complete checkout':'View stay history';
 const readinessNeeded=isConfirmed&&readinessPolicy.data?.enforceAtCheckIn===true;
 const canProceed=isConfirmed?canCheckIn:canCheckOut;
 const nights=Math.max(0,(Date.parse(record.checkOut+'T00:00:00Z')-Date.parse(record.checkIn+'T00:00:00Z'))/86400000);
 const canTakeArrivalPayment=canDo('finance.collect')&&!!bill&&checkoutStatement.isSuccess&&recordedBalance>0&&canOperate&&!bill.signed&&!pendingPayment&&bill.currency==='PHP';
 const arrivalDate=(date:string)=>new Intl.DateTimeFormat('en-PH',{month:'short',day:'numeric',year:'numeric',weekday:'short',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'));
 function openCheckIn(){if(!canDo('booking.check_in'))return;setError('');setLastOperation(null);setAcknowledged(false);setCheckInOpen(true);}
 function closeCheckIn(){if(!inFlight.current&&!paymentBusy)checkInDialog.current?.close();}
 function reviewArrivalRequirements(){closeCheckIn();setTab('actions');requestAnimationFrame(()=>lifecycleRef.current?.scrollIntoView({behavior:'smooth',block:'start'}));}
 const blockedReason=isConfirmed&&!canDo('booking.check_in')?'Your role does not have permission to check in.'
  :isConfirmed&&roomRestricted?'The assigned room has an active inventory or maintenance restriction.'
  :!roomAssigned&&isConfirmed?'Assign a room before check-in.'
  :isConfirmed&&readinessPolicy.isPending?'Checking the hotel readiness policy…'
  :isConfirmed&&readinessPolicy.isError?'Could not verify the hotel readiness policy. Retry before proceeding.'
  :readinessNeeded&&readiness.isPending?'Checking approved room readiness…'
  :readinessNeeded&&(!readiness.isSuccess||!readiness.data.advisoryReady)
   ?'This room is not approved as ready. Ask housekeeping to complete readiness review.'
  :isConfirmed&&!allowedOperation(record,'check-in',hotelDate)
   ?'Check-in is not available for this stay date.'
  :isInHouse?checkoutBlockReason
  :!acknowledged?'Confirm the guest’s identity to continue.':null;

 return <div className="stay-detail-page">
  {editRoomsOpen&&<BookingRoomsDialog {...roomListProps} onClose={()=>setEditRoomsOpen(false)} onSaved={()=>{if(hotelId)void refresh(hotelId).catch(()=>{});}}/>}
  {housekeepingOpen&&hotelId&&record.assignedRoomId&&<ArrivalHousekeepingDialog
   key={hotelId+'-'+record.assignedRoomId} hotelId={hotelId} roomId={record.assignedRoomId}
   roomNumber={record.assignedRoomNumber??null} roomType={record.roomTypeName??null}
   manager={manager} onClose={()=>setHousekeepingOpen(false)}/>}

      {showRoomPicker&&<dialog ref={roomDialog} className="billing-action-modal"
      style={{margin:'auto',width:'min(670px, calc(100% - 32px))',color:'var(--text)'}}
      aria-labelledby="stay-room-picker-title" onClose={()=>setShowRoomPicker(false)}
      onCancel={event=>{if(inFlight.current)event.preventDefault();}}>
      <header className="billing-action-modal-header">
       <div><h3 id="stay-room-picker-title">{movingRoom?'Transfer occupied guest':roomAssigned?'Change room':'Select room'}</h3>
        <p>{record.reference} · {dateLabel(record.checkIn)} – {dateLabel(record.checkOut)}</p></div>
       <button className="btn-inline" type="button" disabled={busy} onClick={()=>roomDialog.current?.close()}>Close</button>
      </header>
      {preferredRoomId&&<p className="stay-entry-note">
       Calendar selection: Room {preferredRoomNumber??preferredRoomId}. Choose it below if currently available.
      </p>}
      <div className="stay-picker-caption">
       <span>Rooms matching {roomChoices.data?.meta.roomTypeName??record.roomTypeName??'booked category'}</span>
       <button type="button" className="stay-text-button" onClick={()=>void roomChoices.refetch()}
        disabled={roomChoices.isFetching||busy}><RefreshCw size={14}/> Refresh availability</button>
      </div>
      <QueryFeedback loading={roomChoices.isPending} error={roomChoices.error}
       onRetry={()=>void roomChoices.refetch()}/>
      {roomChoices.isSuccess&&<div className="stay-room-choices" role="radiogroup" aria-label="Available physical rooms">
       {roomChoices.data.data.length===0&&<p>No matching rooms on this page. Browse another page or ask a manager to review inventory.</p>}
       {roomChoices.data.data.map(room=><label key={room.id}
        className={'stay-room-choice'+(roomId===room.id?' selected':'')+
         (room.status==='unavailable'||room.current?' unavailable':'')}>
        <input type="radio" name={'room-choice-'+record.id} value={room.id}
         checked={roomId===room.id} disabled={busy||room.status!=='available'||room.current}
         onChange={()=>{setRoomId(room.id);setTransferConfirmed(false);setError('');setSuccess('');}}/>
        <span><strong>Room {room.number}</strong><small>Floor {room.floor??'—'}</small></span>
        <em>{room.current?'Assigned now':room.reason==='maintenance_block'?'Maintenance block':
         room.reason==='reservation_conflict'?'Already booked':room.reason==='not_ready'?'Not ready':'Available'}</em>
       </label>)}
      </div>}
      {roomChoices.isSuccess&&<div className="stay-room-pagination">
       <span>Page {roomChoices.data.meta.page} of {Math.max(1,roomChoices.data.meta.totalPages)} · {roomChoices.data.meta.total} rooms</span>
       <div>
        <button className="btn-inline" type="button" disabled={roomPage<=1||busy}
         onClick={()=>{setRoomPage(p=>p-1);setRoomId('');}}>Previous</button>
        <button className="btn-inline" type="button" disabled={roomPage>=roomChoices.data.meta.totalPages||busy}
         onClick={()=>{setRoomPage(p=>p+1);setRoomId('');}}>Next</button>
       </div>
      </div>}
      {movingRoom&&<div className="billing-payment-fields">
       <p>The guest stays checked in, the original room is queued for cleaning, and all existing charges and payments remain unchanged. Handle physical keys separately.</p>
       <label>Reason for transfer<textarea className="wizard-input" rows={2} maxLength={300} value={transferReason} disabled={busy} onChange={e=>{setTransferReason(e.target.value);setTransferConfirmed(false);}} placeholder="Explain the room issue or guest request"/></label>
       <label className="cash-shift-confirm"><input type="checkbox" checked={transferConfirmed} disabled={busy} onChange={e=>setTransferConfirmed(e.target.checked)}/> I confirmed the guest and belongings have moved out of the original room.</label>
      </div>}
      <div className="stay-room-save">
       <span>{choiceStatus}</span>
       <button className="btn-primary" type="button" disabled={!canAssign}
        onClick={()=>void perform('assign')}>
        {busy?'Saving room…':selectedRoom?(movingRoom?'Transfer to room ':'Assign room ')+selectedRoom.number:'Select an available room'}
       </button>
      </div>
      {lastOperation==='assign'&&error&&<p role="alert" className="stay-feedback-error">
       <AlertTriangle size={16}/>{error}</p>}
      <p className="stay-security-note">This preview does not hold the room. We’ll check availability again when you assign the room.</p>
     </dialog>}

 {checkInOpen&&isConfirmed&&<dialog ref={checkInDialog} className="bd-checkin-dialog" aria-labelledby="bd-checkin-title"
  onCancel={event=>{event.preventDefault();closeCheckIn();}} onClose={()=>{setCheckInOpen(false);setAcknowledged(false);}}>
  <header className="bd-checkin-header"><h3 id="bd-checkin-title">Check-in</h3><button type="button" className="btn-inline" aria-label="Close check-in" disabled={busy||paymentBusy} onClick={closeCheckIn}><X size={20}/></button></header>
  <div className="bd-checkin-body">
   <div className="bd-checkin-guest">
    <h2>{record.guestName?.trim()||'Guest details unavailable'}</h2>
    <div className="bd-checkin-meta"><span><Moon size={15}/> {nights} {nights===1?'night':'nights'}</span><span><CalendarDays size={15}/> {arrivalDate(record.checkIn)} – {arrivalDate(record.checkOut)}</span></div>
   </div>
   {linkedRooms.length>1&&<p className="bd-checkin-note">Check-in applies to all {linkedRooms.length} linked rooms. Every room must pass the server's arrival validations.</p>}
   <section className="bd-checkin-card" aria-label="Room and payment summary">
    <div className="bd-checkin-room"><div><strong>{roomAssigned?record.assignedRoomNumber??'Room #'+record.assignedRoomId:'Room not assigned'}</strong><span>{record.roomTypeName??'Booked category'}</span></div>
     {!roomAssigned&&canDo('booking.assign_room')?<button type="button" className="btn-inline" disabled={busy} onClick={openRoomPicker}>Assign room</button>:bill&&<strong>{billMoney(accommodationMinor)}</strong>}
    </div>
    {canDo('finance.read')&&<><QueryFeedback loading={checkoutStatement.isPending} error={checkoutStatement.error} onRetry={()=>void checkoutStatement.refetch()}/>
     {bill&&<div className="bd-checkin-financials">
      <div><small>{recordedBalance<0?'Recorded credit':pendingRecordedMinor>0?'Balance after recorded payments':'Balance due'}</small><strong className={recordedBalance>0?'bd-due':recordedBalance===0?'bd-paid':''}>{billMoney(Math.abs(recordedBalance))}</strong></div>
      <div><small>Paid (staff confirmed)</small><strong>{billMoney(recordedPayments-pendingRecordedMinor)}</strong>{pendingRecordedMinor>0&&<small>Pending: {billMoney(pendingRecordedMinor)}</small>}</div>
      <div><small>Booking total</small><strong>{billMoney(bill.netRecordedChargesMinor)}</strong></div>
     </div>}
     {pendingPayment&&<p className="bd-checkin-note">Payment review pending. Do not collect the same payment again.</p>}
     {bill&&bill.verifiedRefundsMinor>0&&<p className="bd-checkin-note">Verified refunds: {billMoney(bill.verifiedRefundsMinor)}</p>}
    </>}
   </section>
   {blockedReason&&blockedReason!=='Confirm the guest’s identity to continue.'&&<div className="bd-checkin-warning" role="status"><AlertTriangle size={17}/><div>{record.checkIn>hotelDate?'Normal check-in opens '+dateLabel(record.checkIn)+'.':blockedReason} <button type="button" className="stay-text-button" disabled={busy} onClick={reviewArrivalRequirements}>Review requirements <ArrowRight size={14}/></button></div></div>}
   <label className="stay-confirm-check bd-checkin-ack"><input type="checkbox" checked={acknowledged} disabled={busy||paymentBusy} onChange={e=>setAcknowledged(e.target.checked)}/><span>I have verified the guest’s identity.</span></label>
   {lastOperation==='check-in'&&error&&<p role="alert" className="stay-feedback-error"><AlertTriangle size={16}/>{error}</p>}
  </div>
  <footer className="bd-checkin-footer">
   <button type="button" className="btn-inline" disabled={busy||paymentBusy} onClick={closeCheckIn}>Cancel</button>
   <div className="bd-checkin-actions">
    {canTakeArrivalPayment&&<button type="button" className="btn-inline" disabled={busy||paymentBusy||checkoutStatement.isFetching} onClick={()=>setPaymentOpen(true)}><CreditCard size={16}/> Take payment</button>}
    <button type="button" className="btn-primary" disabled={!canCheckIn||paymentBusy} onClick={()=>void perform('check-in')}>{busy?'Checking in…':'Check-in'}</button>
   </div>
  </footer>
 </dialog>}

 {combinedBillOpen&&hotelId&&<ConsolidatedBillModal hotelId={hotelId} bookingId={record.id}
  onClose={()=>{setCombinedBillOpen(false);if(record.lifecycleState==='checked_in')setTab('actions');void refresh(hotelId).catch(()=>{});}}
  onRoomAccount={()=>{setCombinedBillOpen(false);setTab('billing');}}/>}
 {paymentOpen&&bill&&<dialog ref={paymentDialog} className="bd-take-payment-dialog" aria-labelledby="bd-take-payment-title"
  onCancel={event=>{event.preventDefault();if(!paymentBusy)paymentDialog.current?.close();}} onClose={()=>{setPaymentOpen(false);setPaymentBusy(false);}}>
  <header className="bd-take-payment-header"><h3 id="bd-take-payment-title">Take payment</h3><button type="button" className="btn-inline" aria-label="Close payment" disabled={paymentBusy} onClick={()=>paymentDialog.current?.close()}><X size={20}/></button></header>
  <div className="bd-take-payment-body">
   <RecordGuestPayment key={hotelId+'-'+record.id} groupId={linkedRooms.length>1?roomGroup.data?.id:undefined} bookingId={record.id} currency={combined?.currency??bill.currency} signed={linkedRooms.length>1?!payableGroup:bill.signed} recordedDifferenceMinor={combined?.balanceAfterRecordedPaymentsMinor??recordedBalance} initialAmountMinor={Math.max(0,combined?.balanceAfterRecordedPaymentsMinor??recordedBalance)} compact onBusyChange={setPaymentBusy} onCancel={()=>paymentDialog.current?.close()}
    onRecorded={checkInOpen?()=>{paymentDialog.current?.close();if(hotelId)void refresh(hotelId).catch(()=>{});}:undefined}
    onDone={()=>{paymentDialog.current?.close();if(hotelId)void refresh(hotelId).catch(()=>{});}}/>
  </div>
 </dialog>}

 {isConfirmed&&<dialog ref={noShowDialog} className="billing-action-modal no-show-dialog" aria-label="Confirm no-show" onCancel={event=>{if(busy)event.preventDefault();}}>
       <header className="billing-action-modal-header"><div><h3>Mark as no-show?</h3><p>{record.reference} · {record.guestName}</p></div></header>
       <form className="billing-payment-fields" onSubmit={markNoShow}>
        <p>Use this when the guest never checked in. All linked rooms are marked no-show together. Billing handles any penalty or deposit separately.</p>
        {noShowError&&<p role="alert" className="stay-feedback-error">{noShowError}</p>}
        <button type="submit" className="btn-primary" disabled={busy}>{busy?'Saving…':'Confirm no-show'}</button>
        <button type="button" className="btn-inline" disabled={busy} onClick={()=>noShowDialog.current?.close()}>Keep booking</button>
       </form>
      </dialog>}

 {isConfirmed&&canOperate&&canDo('booking.cancel')&&<dialog ref={cancellationDialog} className="bd-cancel-dialog" aria-labelledby="bd-cancel-title" onCancel={event=>{if(busy)event.preventDefault();}}>
  <header className="bd-checkin-header"><h3 id="bd-cancel-title">Cancel booking?</h3><button type="button" className="btn-inline" aria-label="Close cancellation" disabled={busy} onClick={()=>cancellationDialog.current?.close()}><X size={20}/></button></header>
  <form onSubmit={cancelBooking}>
   <div className="bd-cancel-body">
    <strong>{record.guestName?.trim()||record.reference}</strong>
    <small>{record.reference} · {readableDate(record.checkIn)} – {readableDate(record.checkOut)}</small>
    <p>This cancels the booking and releases its rooms. No manager approval is required.</p>
    {linkedRooms.length>1&&<p>All linked rooms will be cancelled together. If any room cannot be cancelled, the booking remains unchanged.</p>}
    <small>Eligible unpaid charges are reversed automatically. Payments and refunds are not changed by this action. Existing financial restrictions may prevent cancellation.</small>
    {cancelError&&<p role="alert" className="stay-feedback-error">{cancelError}</p>}
    {cancelError&&canDo('finance.read')&&<Link to="/billing" search={{booking:record.id,hotel:hotelId??undefined}}>Review billing</Link>}
   </div>
   <footer className="bd-checkin-footer"><button type="button" className="btn-inline" disabled={busy} onClick={()=>cancellationDialog.current?.close()}>Keep booking</button><button type="submit" className="bd-cancel-confirm" disabled={busy||cancelSaved}>{busy?'Cancelling…':'Cancel booking'}</button></footer>
  </form>
 </dialog>}
 {needsStatusReview&&<p role="alert" className="stay-feedback-error">Linked room records need reconciliation. The booking status cannot be verified as uniform; existing room occupancy and financial records have not been changed.</p>}
 {cancelSaved&&<p role="status" className="stay-feedback-success"><CheckCircle2 size={16}/> Booking cancelled.</p>}

 <header className="stay-detail-header bd-header">
   <div className="stay-header-identity">
    <div className="stay-header-eyebrow">{record.reference}</div>{record.isComplimentary&&record.complimentaryReason&&<small>Complimentary reason: {record.complimentaryReason}</small>}
    <div className="stay-heading-line">
     <h2>{record.guestName?.trim()||'Guest details unavailable'}</h2>
     {additionalGuests>0&&<span className="bd-more-guests" title="Additional distinct registered guests">+{additionalGuests} more</span>}
     {overviewRooms.length>1&&<span className="bd-more-guests">{overviewRooms.length} rooms</span>}
     {record.isComplimentary&&<span className="bd-more-guests" title={record.complimentaryReason??'Complimentary accommodation'}>Complimentary</span>}
     {record.earlyCheckIn&&<span className="stay-early-chip">Early check-in recorded</span>}
    </div>

   </div>
   <div className="desk-tools">
    {allowStayAction&&canDo(isConfirmed?'booking.check_in':'booking.check_out')&&<button type="button" className="btn-primary" disabled={busy} onClick={()=>isConfirmed?openCheckIn():setTab('actions')}>{isConfirmed?'Check-in':'Checkout'}</button>}
     <div className="bd-status-menu" ref={statusMenuRef} onBlur={event=>{if(!event.currentTarget.contains(event.relatedTarget))setStatusMenuOpen(false);}} onKeyDown={event=>{if(event.key==='Escape'&&statusMenuOpen){event.preventDefault();event.stopPropagation();setStatusMenuOpen(false);statusButtonRef.current?.focus();}}}>
      <button type="button" ref={statusButtonRef} className="bd-status-trigger" data-status={currentStatus} aria-expanded={statusMenuOpen} aria-controls={statusMenuOpen?'bd-status-options':undefined} aria-label={'Booking status: '+statusLabelText} disabled={busy||paymentBusy} onClick={()=>setStatusMenuOpen(v=>!v)}>{statusLabelText}<ChevronDown size={15} className={statusMenuOpen?'bd-status-chevron-open':''}/></button>
      {statusMenuOpen&&<div className="bd-status-options" id="bd-status-options" role="group" aria-label="Change booking status">
       {linkedRooms.length>1&&<small className="bd-status-scope">Applies to all linked rooms</small>}
       {statusOptions.filter(option=>option.value===currentStatus||option.value==='checked_in'&&canDo('booking.check_in')||option.value==='checked_out'&&canDo('booking.check_out')||option.value==='cancelled'&&canDo('booking.cancel')||option.value==='no_show'&&canDo('booking.no_show')).map(option=><button type="button" key={option.value} className="bd-status-option" data-status={option.value} disabled={option.value===currentStatus||!option.allowed||busy} aria-current={option.value===currentStatus?'true':undefined} title={option.value===currentStatus?'Current status':option.allowed?option.value==='cancelled'?'Cancel booking':option.label:option.hint} onClick={()=>chooseBookingStatus(option.value)}>
        <span className="bd-status-dot" aria-hidden="true"/><span>{option.label}</span>{option.value===currentStatus&&<Check size={16} className="bd-status-selected"/>}
       </button>)}
       <small className="bd-status-scope">Unavailable changes are disabled.</small>
      </div>}
     </div>
    {isInHouse&&canOperate&&canDo('booking.extend')&&hotelId&&record.assignedRoomId&&
     <StayExtensionModal key={hotelId+'-'+record.id} hotelId={hotelId} record={record} today={hotelDate}
      openOnEntry={deskAction==='extend'} disabled={busy} onSaved={()=>refresh(hotelId)}/>}
   <button type="button" className="stay-close-btn bd-close" data-booking-close aria-label="Close booking details" title="Close booking details" onClick={onClose} disabled={busy}>
    <X size={20}/>
   </button>
   </div>
  </header>

  <div className="bd-overview">
   <section className="bd-card bd-stay-overview" aria-label="Stay details">
    <div className="bd-card-heading"><h3>Stay details</h3>{allowStayAction&&<button type="button" className="btn-inline" disabled={busy} onClick={()=>setTab('actions')}>Manage stay</button>}</div>
    <div className="bd-facts">
     <div><small>{variedDates?'First check-in':'Check-in'}</small><strong>{readableDate(overviewArrival)}</strong></div>
     <div><small>{variedDates?'Last check-out':'Check-out'}</small><strong>{readableDate(overviewDeparture)}</strong></div>
     <div><small>{variedDates?'Stay span (nights)':'Nights'}</small><strong>{overviewNights}</strong></div>
     <div><small>{overviewGuestCount!==null?'Registered guests':'Guest'}</small><strong>{overviewGuestCount!==null?overviewGuestCount+' '+(overviewGuestCount===1?'guest':'guests'):record.guestName?.trim()||'Unavailable'}</strong></div>
     <div><small>Arrival time</small><strong>{'Not recorded'}</strong></div>
     <div><small>Nationality{overviewRooms.length>1?' · current guest':''}</small><strong>{nationality||'Not recorded'}</strong></div>
    </div>
    <div className="bd-stay-room-section">
     <div className="bd-stay-room-group"><div className="bd-stay-room-heading"><small>Rooms{overviewRooms.length>1?' ('+overviewRooms.length+')':''}</small>{(canAddRoom||canChooseRoom&&allowStayAction)&&<button type="button" className="stay-text-button" disabled={busy} onClick={()=>setEditRoomsOpen(true)}>Edit rooms</button>}</div>
      <div className="bd-stay-room-tiles">
       {overviewRooms.length?overviewRooms.map(r=><button key={r.bookingId} type="button" className="bd-stay-room-tile" onClick={()=>setTab('rooms')} title={r.reference+' · '+readableDate(r.checkIn)+' – '+readableDate(r.checkOut)}>
        <strong>{r.roomNumber??(r.roomId?'Room #'+r.roomId:'Unassigned')}</strong><small>{r.roomTypeName}</small>
        {variedDates&&<small>{readableDate(r.checkIn)} – {readableDate(r.checkOut)}</small>}
        
       </button>):<button type="button" className="bd-stay-room-tile" onClick={()=>setTab('rooms')}><strong>{record.assignedRoomNumber??(roomAssigned?'Room #'+record.assignedRoomId:'Unassigned')}</strong><small>{record.roomTypeName??'Booked category'}</small></button>}
      </div>
      {roomGroup.isError&&<small role="status">Linked rooms unavailable. <button type="button" className="stay-text-button" onClick={()=>void roomGroup.refetch()}>Retry</button></small>}
     </div>
     <div className="bd-stay-source"><small>Booking source</small><strong>{overviewSource}</strong>{roomGroup.data&&<Link to="/group-reservations" search={{group:roomGroup.data.id}}>{roomGroup.data.reference}</Link>}</div>
    </div>
   </section>
   {canDo('finance.read')&&<section className="bd-card bd-payments" aria-label="Payment overview">
    <div className="bd-card-heading"><h3>{linkedRooms.length>1?'Booking payments':'Payments'}</h3>{bill&&<small>{linkedRooms.length>1?(combined?combined.balanceAfterRecordedPaymentsMinor>0?'Balance due':combined.pendingReviewPaymentsMinor>0?'Payment pending':'No recorded balance':'Loading combined bill'):billStatus}</small>}</div>
    {linkedRooms.length>1?combined?<>
     <div className="bd-payment-row"><span>Booking total</span><strong>{billMoney(combined.netRecordedChargesMinor)}</strong></div>
     <div className="bd-payment-row"><span>Recorded payments</span><strong>{billMoney(combined.recordedPaymentsMinor)}</strong></div>
     <div className="bd-payment-row bd-payment-total"><span>Balance due</span><strong>{billMoney(combined.balanceAfterRecordedPaymentsMinor)}</strong></div>
     {combined.pendingReviewPaymentsMinor>0&&<small>Existing recorded payments must not be collected again.</small>}
     {payableGroup&&canOperate&&canDo('finance.collect')&&!isFinished&&<button type="button" className="btn-inline bd-payment-link" disabled={busy||groupFinance.isFetching} onClick={()=>setCombinedBillOpen(true)}><CreditCard size={16}/> Take payment</button>}
    </>:<QueryFeedback loading={groupFinance.isPending} error={groupFinance.error} onRetry={()=>void groupFinance.refetch()}/>:checkoutStatement.isSuccess&&bill?<><div className="bd-payment-row"><span>Booking total</span><strong>{billMoney(bill.netRecordedChargesMinor)}</strong></div>
     <div className="bd-payment-row"><span>Recorded payments</span><strong>{billMoney(recordedPayments)}</strong></div>
     {bill.verifiedRefundsMinor>0&&<div className="bd-payment-row"><span>Verified refunds</span><strong>{billMoney(bill.verifiedRefundsMinor)}</strong></div>}
     <div className="bd-payment-row bd-payment-total"><span>{recordedBalance<0?'Credit':'Balance due'}</span><strong className={recordedBalance>0?'bd-due':''}>{billMoney(Math.abs(recordedBalance))}</strong></div>
     {pendingPayment&&<small>Payment review pending. Check existing receipts before collecting again.</small>}
     {recordedBalance>0&&!isFinished&&canOperate&&canDo('finance.collect')&&!bill.signed&&!pendingPayment&&bill.currency==='PHP'?
      <button type="button" className="btn-inline bd-payment-link" disabled={busy||checkoutStatement.isFetching} onClick={()=>setPaymentOpen(true)}><CreditCard size={16}/> Take payment</button>:
      <Link to="/billing" search={{booking:record.id,hotel:hotelId??undefined,...(isInHouse?{action:'checkout' as const}:{})}} className="btn-inline bd-payment-link"><CreditCard size={16}/> View billing</Link>}
    </>:<><QueryFeedback loading={checkoutStatement.isPending} error={checkoutStatement.error} onRetry={()=>void checkoutStatement.refetch()}/><Link to="/billing" search={{booking:record.id}} className="btn-inline bd-payment-link">Open billing</Link></>}
   </section>}
  </div>
  <nav className="bd-tabs" aria-label="Booking detail sections">
   {(['rooms','actions','guests','billing','notes','history'] as const).filter(item=>item!=='billing'||canDo('finance.read')).map(item=><button type="button" key={item} aria-pressed={tab===item} className={tab===item?'selected':''} onClick={()=>setTab(item)}>{({rooms:'Rooms',actions:'Stay actions',guests:'Guests',billing:'Billing',notes:'Notes & requests',history:'History'})[item]}</button>)}
  </nav>
  <div className="bd-panel" hidden={tab!=='rooms'}>
   <div className="bd-card">
    <div className="bd-card-heading"><h3>Rooms {roomGroup.data?'('+roomGroup.data.roomCount+')':''}</h3>{(canAddRoom||canChooseRoom&&(isConfirmed||isInHouse))&&<button type="button" className="btn-inline" disabled={busy} onClick={()=>setEditRoomsOpen(true)}>Edit rooms</button>}</div>
    {roomGroup.isError&&<p className="bd-rooms-hint">Linked rooms unavailable. <button className="btn-inline" type="button" onClick={()=>void roomGroup.refetch()}>Retry</button></p>}
    <BookingRoomList {...roomListProps}/>
   </div>
   {canDo('finance.read')&&<section className="bd-card" aria-label="Recorded room price breakdown">
    <div className="bd-card-heading"><h3>Price breakdown</h3><small>Recorded room-night charges</small></div>
    {priceReady?<><div className="table-scroll"><table className="bd-price-table"><thead><tr><th>Room type</th><th>Room</th><th>Stay date</th><th>Amount</th></tr></thead><tbody>{priceRows.map(row=><tr key={row.key}><td>{row.roomType}</td><td>{row.room}</td><td>{row.date?readableDate(row.date):'—'}</td><td>{new Intl.NumberFormat('en-PH',{style:'currency',currency:row.currency}).format(row.amount/100)}</td></tr>)}</tbody><tfoot>{priceCurrencies.map(currency=><tr key={currency}><td colSpan={3}>Recorded room charges subtotal{priceCurrencies.length>1?' · '+currency:''}</td><td>{new Intl.NumberFormat('en-PH',{style:'currency',currency}).format(priceRows.filter(row=>row.currency===currency).reduce((sum,row)=>sum+row.amount,0)/100)}</td></tr>)}</tfoot></table></div>{priceRows.length===0&&<p>No recorded room-night charges.</p>}<small>Other charges, adjustments and refunds are shown in Billing.</small></>:<QueryFeedback loading={roomGroup.isPending||checkoutStatement.isPending||extraRoomStatements.some(q=>q.isPending)} error={roomGroup.error??checkoutStatement.error??extraRoomStatements.find(q=>q.isError)?.error??null} onRetry={()=>{void roomGroup.refetch();void checkoutStatement.refetch();extraRoomStatements.forEach(q=>void q.refetch());}}/>}
   </section>}
  </div>
  <div className="bd-panel" hidden={tab!=='actions'}>
  {deskAction&&<p className="stay-entry-note" role="status">
   Opened from the front desk queue. Review the details before confirming a change.
  </p>}
   </div>
   {tab==='billing'&&canDo('finance.read')&&<div className="bd-panel bd-billing-panel">
    <QueryFeedback loading={checkoutStatement.isPending} error={checkoutStatement.error} onRetry={()=>void checkoutStatement.refetch()}/>
    {linkedRooms.length>1?<section aria-label="Combined financial summary">
      <h3 className="bd-billing-label">Booking financial summary</h3>
      {combined?<div className="bd-card bd-financial-summary">
       {groupFinance.data?.rooms.map(room=>room.priced&&<div className="bd-payment-row" key={room.bookingId}><span>Room {roomGroup.data?.rooms.find(r=>r.bookingId===room.bookingId)?.roomNumber??room.reference}</span><strong>{billMoney(room.netRecordedChargesMinor)}</strong></div>)}
       <div className="bd-payment-row bd-payment-total"><strong>Booking total</strong><strong>{billMoney(combined.netRecordedChargesMinor)}</strong></div>
       <div className="bd-payment-row"><span>Recorded payments</span><strong>{billMoney(combined.recordedPaymentsMinor)}</strong></div>
       <div className="bd-payment-row"><span>Balance due</span><strong>{billMoney(combined.balanceAfterRecordedPaymentsMinor)}</strong></div>
       {payableGroup&&canOperate&&canDo('finance.collect')&&!isFinished&&<button type="button" className="btn-inline" disabled={busy||groupFinance.isFetching} onClick={()=>setCombinedBillOpen(true)}>Take payment</button>}
      </div>:<QueryFeedback loading={groupFinance.isPending} error={groupFinance.error} onRetry={()=>void groupFinance.refetch()}/>}
      <p className="bd-billing-note">Individual room transactions remain available in the room folios.</p>
     </section>:checkoutStatement.isSuccess&&bill&&<>
     <section aria-label="Financial summary">
      <h3 className="bd-billing-label">Financial summary</h3>
      <div className="bd-card bd-financial-summary">
       <div className="bd-payment-row"><span>Accommodation</span><strong>{billMoney(accommodationMinor)}</strong></div>
       {completeRoomTax&&<div className="bd-payment-row bd-tax-line"><span>Recorded accommodation VAT</span><span>{billMoney(roomVatMinor)}</span></div>}
       {otherChargesMinor!==0&&<div className="bd-payment-row"><span>Other charges</span><strong>{billMoney(otherChargesMinor)}</strong></div>}
       {adjustmentMinor!==0&&<div className="bd-payment-row"><span>Net adjustments</span><strong>{billMoney(adjustmentMinor)}</strong></div>}
       <div className="bd-payment-row bd-payment-total"><strong>Booking total</strong><strong>{billMoney(bill.netRecordedChargesMinor)}</strong></div>
       <div className="bd-payment-row"><span>Paid (staff confirmed)</span><strong>{billMoney(recordedPayments-pendingRecordedMinor)}</strong></div>
       {pendingRecordedMinor>0&&<div className="bd-payment-row"><span>Payment awaiting review</span><strong>{billMoney(pendingRecordedMinor)}</strong></div>}
       {bill.verifiedRefundsMinor>0&&<div className="bd-payment-row"><span>Verified refunds</span><strong>{billMoney(bill.verifiedRefundsMinor)}</strong></div>}
       <div className="bd-payment-row"><span>{recordedBalance<0?'Recorded credit':pendingRecordedMinor>0?'Balance after recorded payments':'Balance due'}</span><strong className={recordedBalance>0?'bd-due':recordedBalance===0?'bd-paid':''}>{billMoney(Math.abs(recordedBalance))}</strong></div>
       {pendingPayment&&<small role="status">Payment review pending. Check existing payments before collecting again.</small>}
      </div>
     </section>
     <section aria-label="Booking payments">
      <div className="bd-billing-table-heading"><h3 className="bd-billing-label">Payments</h3>
       {recordedBalance>0&&!isFinished&&canOperate&&canDo('finance.collect')&&!bill.signed&&!pendingPayment&&bill.currency==='PHP'&&<button type="button" className="btn-inline" disabled={busy||checkoutStatement.isFetching} onClick={()=>setPaymentOpen(true)}><CreditCard size={15}/> Take payment</button>}
      </div>
      <div className="bd-billing-table-wrap"><table className="bd-billing-table">
       <thead><tr><th>Account</th><th>Transaction type</th><th>Date</th><th>Amount</th><th><span className="bd-sr-only">Details</span></th></tr></thead>
       <tbody>{[...bill.payments].reverse().map(p=><tr key={p.id}>
        <td>{p.method==='cash'?'Cash':p.method==='bank_transfer'?'Bank transfer':p.method==='paymongo'?'PayMongo':statusLabel(p.method)}</td>
        <td>Booking payment{p.status!=='staff_confirmed'&&<small>{statusLabel(p.status)}</small>}{p.status==='staff_confirmed'&&bill.settlementWorkflowEnabled&&p.verificationStatus!=='verified'&&<small>Verification pending</small>}</td>
        <td>{paymentDates.isPending?'—':paymentDate(p.id)}</td>
        <td className={['voided','rejected'].includes(p.status)?'bd-inactive-payment':''}>{billMoney(p.amountMinor)}</td>
        <td><Link to="/billing" search={{booking:record.id,payment:p.id,hotel:hotelId??undefined}} className="btn-inline bd-payment-details" aria-label={'View payment '+p.reference} title="View payment details"><span aria-hidden="true">···</span></Link></td>
       </tr>)}
       {bill.payments.length===0&&<tr><td colSpan={5} className="bd-billing-empty">No payments recorded yet.</td></tr>}
       </tbody></table></div>
       {paymentDates.isError&&<p className="bd-billing-note">Payment dates unavailable. <button type="button" className="btn-inline" onClick={()=>void paymentDates.refetch()}>Retry dates</button></p>}
     </section>
    </>}
    <details className="bd-billing-advanced">
     <summary>Advanced billing details</summary>
     <div>
      {record.paymentPlan&&(record.paymentPlan.advanceMinor>0||record.paymentPlan.securityMinor>0)&&<section aria-label="Original booking collection plan">
       <h3>Booking collection plan</h3>
       {record.paymentPlan.advanceMinor>0&&<p>Planned advance: {billMoney(record.paymentPlan.advanceMinor)} · {record.paymentPlan.advanceTiming==='check_in'?'at check-in':'after booking'}.</p>}
       {record.paymentPlan.securityMinor>0&&<p>Refundable security deposit requirement: {billMoney(record.paymentPlan.securityMinor)} at check-in.</p>}
       <small>Requirements only, not proof of collection.</small>
      </section>}
      <BookingTaxSnapshotPanel key={hotelId+'-tax-'+record.id} hotelId={hotelId} bookingId={record.id} checkIn={record.checkIn} checkOut={record.checkOut}/>
      <Link to="/billing" search={{booking:record.id,hotel:hotelId??undefined}} className="btn-inline">Open full billing &amp; adjustments <ArrowRight size={15}/></Link>
     </div>
    </details>
   </div>}
  <div className="bd-panel" hidden={tab!=='actions'}>
  {allowStayAction&&isConfirmed&&!expiredStay&&<section className="stay-next-strip" aria-label="Recommended next step">
   <span className={'stay-next-strip-icon '+(
    isInHouse&&financialBlock||isConfirmed&&!roomAssigned||
    isConfirmed&&roomAssigned&&readinessNeeded&&readiness.isSuccess&&!readiness.data.advisoryReady
     ?'attention':'ready')} aria-hidden="true">
    {isInHouse&&financialBlock||isConfirmed&&!roomAssigned||
     isConfirmed&&roomAssigned&&readinessNeeded&&readiness.isSuccess&&!readiness.data.advisoryReady
      ?<AlertTriangle size={18}/>:<CheckCircle2 size={18}/>}
   </span>
   <div className="stay-next-strip-copy">
    <span className="stay-next-strip-eyebrow">NEXT STEP</span>
    <strong>{isConfirmed&&!roomAssigned?'Assign a room'
     :isConfirmed&&roomAssigned&&readinessNeeded&&readiness.isSuccess&&!readiness.data.advisoryReady?'Room needs attention'
     :isConfirmed?'Review check-in'
     :paymentCovered&&financialBlock?'Payment received · review pending'
     :financialBlock?'Review outstanding billing'
     :!canDo('finance.read')?'Review checkout':checkoutStatement.isFetching?'Checking guest billing'
     :checkoutStatement.isError?'Billing status unavailable'
     :earlyDepartureWindow?'Review early departure'
     :paymentReady?'Payment settled · ready for checkout'
     :'Ready to review checkout'}</strong>
    <p>{isConfirmed&&!roomAssigned?'Choose an available room to continue.'
     :isConfirmed&&roomAssigned&&readinessNeeded&&readiness.isSuccess&&!readiness.data.advisoryReady?'Housekeeping must clear room readiness before check-in.'
     :isConfirmed?'Confirm the guest’s identity and arrival details.'
     :paymentCovered&&financialBlock?'Payment is recorded and covers the charges. '+financialBlock+' Do not collect another payment.'
     :financialBlock?financialBlock
     :!canDo('finance.read')?'Billing will be validated when checkout is submitted.':checkoutStatement.isFetching?'We’re loading the current guest bill.'
     :checkoutStatement.isError?'You can retry the billing preview or submit checkout for server validation.'
     :earlyDepartureWindow?'An early departure requires the appropriate exception approval.'
     :paymentReady?'No outstanding guest payment. Review departure details to complete checkout.'
     :'Billing checks are clear. Review departure details below.'}</p>
   </div>
   <div className="stay-next-strip-action">
    {isConfirmed&&!roomAssigned
     ?<button type="button" className="stay-next-strip-button" aria-haspopup="dialog"
       onClick={openRoomPicker}>Select room <ArrowRight size={15}/></button>
     :isConfirmed&&roomAssigned&&readinessNeeded&&readiness.isSuccess&&!readiness.data.advisoryReady
     ?<button type="button" aria-haspopup="dialog" className="stay-next-strip-button" onClick={()=>setHousekeepingOpen(true)}>View room tasks <ArrowRight size={15}/></button>
     :isInHouse&&financialBlock
     ?<Link to="/billing" search={{booking:record.id,hotel:hotelId??undefined}} className="stay-next-strip-button">{recordedBalance>0?'Collect payment':'Review bill'} <ArrowRight size={15}/></Link>
     :isInHouse&&checkoutStatement.isError
     ?<button type="button" className="stay-next-strip-button" disabled={checkoutStatement.isFetching}
       onClick={()=>void checkoutStatement.refetch()}><RefreshCw size={15}/> Retry billing</button>
     :<button type="button" className="stay-next-strip-button" disabled={isInHouse&&canDo('finance.read')&&checkoutStatement.isFetching}
       onClick={()=>isConfirmed?openCheckIn():lifecycleRef.current?.scrollIntoView({behavior:'smooth',block:'start'})}>
       {isConfirmed?'Check-in details':'Checkout details'} <ArrowRight size={15}/>
      </button>}
   </div>
  </section>}

  <div className="stay-detail-grid bd-action-grid">
   <div className="stay-primary-column">
    {allowStayAction&&<section className="stay-action-card" ref={lifecycleRef} aria-labelledby="stay-action-heading">
     <div className="stay-action-top">
      <div className="stay-section-icon">{isConfirmed?<UserRound size={20}/>:<Clock3 size={20}/>}</div>
      <div>
       <p className="stay-overline">{isConfirmed?'ARRIVAL / NEXT ACTION':'DEPARTURE / NEXT ACTION'}</p>
       <h3 id="stay-action-heading">{expiredStay?'Scheduled stay has ended':isConfirmed?'Ready to check in?':earlyDepartureWindow?'Guest leaving early?':'Complete guest checkout'}</h3>
       <p className="stay-action-description">{expiredStay?'The scheduled checkout date has been reached. Update the stay dates before checking in.':isConfirmed
        ?'Confirm guest identity and room readiness before recording arrival.'
        :earlyDepartureWindow?'Request an early departure and have it reviewed by an authorized manager.'
        :'Review the bill and confirm the guest has departed.'}</p>
      </div>
     </div>
     {(expiredStay||isConfirmed&&record.checkIn>hotelDate)&&<div className="stay-operation-impact">
      <strong>{dateLabel(record.checkIn)} – {dateLabel(record.checkOut)}</strong>
      <p>Hotel date: {dateLabel(hotelDate)}. {expiredStay?(manager?'Modify dates if the guest still intends to stay. Review cancellation and deposit obligations before resolving a missed arrival.':'Ask a manager to resolve the expired booking.'):(manager?'For a day-early arrival, review the additional night and save a priced amendment before checking in.':'Ask a manager to review and amend the extra night before check-in.')}</p>
      {manager&&<div style={{display:'grid',gap:10,marginTop:16}}>
       <button type="button" className="btn-primary" disabled={busy} onClick={()=>{setNewArrival(hotelDate);setNewDeparture(expiredStay?addDays(hotelDate,1):record.checkOut);setAmendError('');setAmendPreview(null);amendDialog.current?.showModal();}}>Modify stay dates <ArrowRight size={16}/></button>
      </div>}

      <dialog ref={amendDialog} className="billing-action-modal" style={{position:'fixed',inset:0,margin:'auto',width:'min(480px, calc(100% - 32px))',maxHeight:'calc(100dvh - 32px)',overflowY:'auto',color:'var(--text)'}} aria-label="Modify stay dates" onCancel={event=>{if(busy)event.preventDefault();}}>
       <form className="billing-payment-fields" onSubmit={amendDates}>
        <header className="billing-action-modal-header"><div><h3>Modify stay dates</h3><p>{record.reference} · {record.guestName}</p></div></header><p>Choose a new arrival and departure. Room availability is checked when saving. Bookings with existing folios require financial review.</p>
        <label className="night-audit-date">Arrival<input type="date" className="wizard-input" required min={hotelDate} value={newArrival} disabled={busy} onChange={event=>{setAmendPreview(null);setAmendError('');setNewArrival(event.target.value);if(newDeparture<=event.target.value)setNewDeparture(addDays(event.target.value,1));}}/></label>
        <label className="night-audit-date">Departure<input type="date" className="wizard-input" required min={addDays(newArrival||hotelDate,1)} value={newDeparture} disabled={busy} onChange={event=>{setAmendPreview(null);setAmendError('');setNewDeparture(event.target.value);}}/></label>
        <button type="button" className="btn-inline" disabled={busy||newArrival<hotelDate||newDeparture<=newArrival} onClick={()=>void reviewAmendment()}>{busy?'Working…':'Preview priced stay change'}</button>
        {amendPreview&&<section aria-label="Stay change price comparison" aria-live="polite">
         <h4>Room charge comparison</h4>
         <p>{dateLabel(amendPreview.oldCheckIn)} – {dateLabel(amendPreview.oldCheckOut)} → {dateLabel(amendPreview.checkIn)} – {dateLabel(amendPreview.checkOut)}</p>
         {([['Original room charges',amendPreview.originalRoomSubtotalMinor],['Proposed room charges',amendPreview.proposedRoomSubtotalMinor],['Difference',amendPreview.differenceMinor]] as const).map(([label,amount])=><div className="rb-summary-row" key={label}><span>{label}</span><strong>{new Intl.NumberFormat('en-PH',{style:'currency',currency:amendPreview.currency}).format(amount/100)}</strong></div>)}
         {amendPreview.taxAmendmentPlan&&<section className="booking-tax-snapshot-body" aria-label="Tax-aware date change">
          <strong>Room-night changes</strong>
          <p>{amendPreview.taxAmendmentPlan.retained.length} retained · {amendPreview.taxAmendmentPlan.removed.length} removed · {amendPreview.taxAmendmentPlan.added.length} added</p>
          {([['Removed gross charges',amendPreview.taxAmendmentPlan.removedGrossMinor],['Added gross charges',amendPreview.taxAmendmentPlan.addedGrossMinor],['Proposed net room revenue',amendPreview.taxAmendmentPlan.proposedNetMinor],['Proposed VAT',amendPreview.taxAmendmentPlan.proposedVatMinor]] as const).map(([label,amount])=><div className="rb-summary-row" key={label}><span>{label}</span><strong>{new Intl.NumberFormat('en-PH',{style:'currency',currency:amendPreview.currency}).format(amount/100)}</strong></div>)}
          <p className="desk-muted">Retained nights use their original tax evidence. Only added nights use the current applicable policy.</p>
         </section>}
         <details><summary>Proposed nightly rates</summary>{amendPreview.nightlyRates.map(night=><div className="rb-summary-row" key={night.date}><span>{dateLabel(night.date)} · {night.source.replaceAll('_',' ')}</span><strong>{new Intl.NumberFormat('en-PH',{style:'currency',currency:amendPreview.currency}).format(night.amountMinor/100)}</strong></div>)}</details>
         {amendPreview.closedPeriodAffected&&<p role="alert" className="stay-feedback-error">This change affects a closed financial period. An audited financial correction is required.</p>}
         {amendPreview.taxAmendmentWriteBlocked&&<p role="status" className="desk-muted">{amendPreview.requiresFinancialCorrection?'Existing payments, adjustments or accounting need an independent financial correction.':'Tax-aware changes cannot be saved until the hotel and financial ledger are ready.'} No guest charges have changed.</p>}
         {!amendPreview.taxAmendmentWriteBlocked&&!amendPreview.closedPeriodAffected&&amendPreview.requiresFinancialCorrection&&<p role="alert" className="stay-feedback-error">Existing accounting requires a reviewed financial correction.</p>}
         {!canSavePricedAmendment(amendPreview)&&!amendPreview.requiresFinancialCorrection&&!amendPreview.closedPeriodAffected&&<p className="desk-muted">Priced saving is unavailable for this booking.</p>}
         <p className="desk-muted">Dates and charges have not changed yet. This comparison covers room charges, not the final bill or refund. Existing payments are not changed.</p>
        </section>}
        {amendError&&<p role="alert" className="stay-feedback-error">{amendError}</p>}
        <button type="submit" className="btn-primary" disabled={busy||!!(amendPreview&&!canSavePricedAmendment(amendPreview))||newArrival<hotelDate||newDeparture<=newArrival}>{busy?'Saving…':amendPreview?'Confirm priced stay changes':'Save unpriced stay dates'}</button>
        <button type="button" className="btn-inline" disabled={busy} onClick={()=>amendDialog.current?.close()}>Cancel</button>
       </form>
      </dialog>
     </div>}
     {lateArrival&&<p className="stay-blocked-hint" role="status">Late arrival: scheduled arrival was {dateLabel(record.checkIn)}. Check-in is available for the remaining stay, subject to room availability.</p>}
     {canMarkNoShow&&<button type="button" className="btn-inline" disabled={busy}
      onClick={()=>{setNoShowError('');noShowDialog.current?.showModal();}}>Mark as no-show</button>}

     {isConfirmed&&!expiredStay&&<div className="stay-requirement">
      <span className={roomAssigned?'stay-requirement-mark done':'stay-requirement-mark'}>
       {roomAssigned?<CheckCircle2 size={17}/>:<BedDouble size={17}/>}
      </span>
      <div><strong>{roomAssigned?'Room assigned':'Room assignment required'}</strong>
       <small>{roomAssigned
        ?'Room '+(record.assignedRoomNumber??'#'+record.assignedRoomId)+' · '+(record.roomTypeName??'Booked category')
        :'Choose a compatible available room before the guest can check in.'}</small></div>
      {!roomAssigned&&canChooseRoom&&<button type="button" className="stay-text-button"
       aria-haspopup="dialog" onClick={openRoomPicker}>
       Select room <ArrowRight size={15}/></button>}
     </div>}
     {isConfirmed&&!expiredStay&&roomAssigned&&<section aria-label="Assigned room inspection and housekeeping status">
      <div className="stay-requirement">
       <span className={readiness.isSuccess&&readiness.data.advisoryReady?'stay-requirement-mark done':'stay-requirement-mark'}>
        {readiness.isSuccess&&readiness.data.advisoryReady?<CheckCircle2 size={17}/>:<AlertTriangle size={17}/>}</span>
       <div><strong>Room readiness: {readiness.isPending?'Checking…':readiness.isError?'Cannot verify':readiness.data?.advisoryReady?'Ready':'Attention required'}</strong>
        <small>Room {record.assignedRoomNumber??record.assignedRoomId} · separate from assignment and guest identity</small></div>
       <button type="button" className="stay-text-button" disabled={readiness.isFetching}
        onClick={()=>void readiness.refetch()}><RefreshCw size={14}/> Refresh</button>
      </div>
      <QueryFeedback loading={readiness.isPending} error={readiness.error} onRetry={()=>void readiness.refetch()}/>
      {readiness.isSuccess&&<>
       <div className="stay-requirement">
        <span className={readiness.data.inspection?.status==='approved'&&!readiness.data.blockers.newTurnoverSinceInspection&&!readiness.data.blockers.newRoomWorkSinceInspection?'stay-requirement-mark done':'stay-requirement-mark'}><ShieldCheck size={17}/></span>
        <div><strong>Inspection: {readiness.data.inspection===null?'Not recorded':readiness.data.inspection.status==='approved'&&(readiness.data.blockers.newTurnoverSinceInspection||readiness.data.blockers.newRoomWorkSinceInspection)?'Reinspection required':readiness.data.inspection.status==='approved'?'Current':readiness.data.inspection.status==='submitted'?'Submitted · awaiting review':'Rejected'}</strong>
         <small>Physical condition, safety and amenities</small></div>

       </div>
       <div className="stay-requirement">
        <span className={readiness.data.blockers.unfinishedHousekeeping||readiness.data.blockers.latestTurnoverIncomplete?'stay-requirement-mark':'stay-requirement-mark done'}><CheckCircle2 size={17}/></span>
        <div><strong>Housekeeping: {readiness.data.blockers.unfinishedHousekeeping||readiness.data.blockers.latestTurnoverIncomplete?'Outstanding':'No active cleaning blockers'}</strong>
         <small>Housekeeping completion is separate from the room inspection.</small></div>
        <button type="button" aria-haspopup="dialog" className="stay-text-button" onClick={()=>setHousekeepingOpen(true)}>View room tasks <ArrowRight size={14}/></button>
       </div>
       {Object.values(readiness.data.blockers).some(Boolean)&&<p className="stay-blocked-hint" role="status">
        Other readiness checks: {[
         readiness.data.blockers.activeInventoryBlockToday&&'Inventory restriction',
         readiness.data.blockers.activeRoomImpactMaintenance&&'Maintenance restriction',
         readiness.data.blockers.latestTurnoverIncomplete&&'Checkout cleaning incomplete',
         readiness.data.blockers.newTurnoverSinceInspection&&'Reinspection after checkout',
         readiness.data.blockers.unfinishedHousekeeping&&'Unfinished housekeeping',
         readiness.data.blockers.newRoomWorkSinceInspection&&'Reinspection after room work',
        ].filter(Boolean).join(' · ')}
       </p>}
      </>}
      <QueryFeedback loading={readinessPolicy.isPending} error={readinessPolicy.error} onRetry={()=>void readinessPolicy.refetch()}/>
      {readinessPolicy.isSuccess&&<p className="stay-security-note" role="status">
       Check-in inspection enforcement: <strong>{readinessPolicy.data.enforceAtCheckIn?'Enabled':'Not enabled'}</strong>.
       {readinessPolicy.data.enforceAtCheckIn
        ?' Current room readiness is required to check in.'
        :' Room readiness is advisory under the current property policy; review unresolved room checks.'}
      </p>}
     </section>}
     {isConfirmed&&!expiredStay&&!roomAssigned&&<p className="stay-security-note">Assign a room to view inspection and housekeeping status.</p>}
     {isInHouse&&<section className="stay-operation-impact" aria-label="Guest bill and payment status">
      <div className="stay-section-heading">
       <div><h3>Guest bill</h3>{bill&&<p role="status"><strong>{linkedRooms.length>1?(combined?combined.balanceAfterRecordedPaymentsMinor>0?'Balance due':combined.pendingReviewPaymentsMinor>0?'Payment pending':'No recorded balance':'Loading combined bill'):billStatus}</strong></p>}</div>
       {canDo('finance.read')&&(linkedRooms.length>1?<button type="button" className="stay-text-button" onClick={()=>setCombinedBillOpen(true)}>View bill <ArrowRight size={15}/></button>:<Link to="/billing" search={{booking:record.id,hotel:hotelId??undefined}} className="stay-text-button">{recordedBalance>0?'Collect payment':'View bill'} <ArrowRight size={15}/></Link>)}
      </div>
      {linkedRooms.length>1&&combined?<><div className="stay-facts-item"><small>Total bill</small><strong>{billMoney(combined.netRecordedChargesMinor)}</strong></div><div className="stay-facts-item"><small>Payments recorded</small><strong>{billMoney(combined.recordedPaymentsMinor)}</strong></div><div className="stay-facts-item"><small>Balance due</small><strong>{billMoney(combined.balanceAfterRecordedPaymentsMinor)}</strong></div>{payableGroup&&canOperate&&canDo('finance.collect')&&!isFinished&&<button type="button" className="btn-inline" disabled={busy||groupFinance.isFetching} onClick={()=>setCombinedBillOpen(true)}>Take payment</button>}{combined.pendingReviewPaymentsMinor>0&&<p className="stay-security-note">Existing payments require reconciliation. Do not collect them again.</p>}</>:linkedRooms.length>1?<QueryFeedback loading={groupFinance.isPending} error={groupFinance.error} onRetry={()=>void groupFinance.refetch()}/>:bill?<>{comp&&<><div className="stay-facts-item"><small>Complimentary accommodation (current room)</small><strong>{billMoney(accommodationMinor)}</strong></div><div className="stay-facts-item"><small>Other charges and adjustments</small><strong>{billMoney(otherChargesMinor+adjustmentMinor)}</strong></div>{record.paymentPlan&&record.paymentPlan.securityMinor>0&&<div className="stay-facts-item"><small>Planned refundable security deposit (not proof of receipt)</small><strong>{billMoney(record.paymentPlan.securityMinor)}</strong></div>}<div className="stay-facts-item"><small>Verified funds received</small><strong>{billMoney(bill.verifiedPaymentsMinor)}</strong></div><div className="stay-facts-item"><small>Verified funds applied to charges</small><strong>{billMoney(bill.verifiedAllocatedMinor)}</strong></div><div className="stay-facts-item"><small>Verified funds awaiting disposition</small><strong>{billMoney(bill.unallocatedVerifiedDepositsMinor)}</strong></div>{compFinancialBlock?<p role="status" className="stay-blocked-hint">{compFinancialBlock}</p>:<p className="stay-security-note">No additional payment is required for this reviewed room account. All linked rooms are checked by the server before departure.</p>}</>}<div className="stay-facts-item"><small>Total bill</small><strong>{billMoney(bill.netRecordedChargesMinor)}</strong></div>
       <div className="stay-facts-item"><small>Payments recorded</small><strong>{billMoney(recordedPayments)}</strong></div>
       {pendingRecordedMinor>0&&<div className="stay-facts-item"><small>Awaiting confirmation (do not collect again)</small><strong>{billMoney(pendingRecordedMinor)}</strong></div>}
       {bill.verifiedRefundsMinor>0&&<div className="stay-facts-item"><small>Refunds</small><strong>{billMoney(bill.verifiedRefundsMinor)}</strong></div>}
       <div className="stay-facts-item"><small>{recordedBalance<0?'Credit':'Balance'}</small><strong>{billMoney(Math.abs(recordedBalance))}</strong></div>
       {financialBlock&&recordedBalance<=0&&<p className="stay-security-note">Do not collect the recorded payment again.</p>}
       {bill.payments.some(p=>p.status==='pending_review'||p.status==='rejected'||p.verificationStatus==='rejected')&&<p className="stay-security-note">An existing payment needs reconciliation in Billing. Do not collect it again.</p>}
       {earlyDepartureWindow&&financialBlock&&<p className="stay-blocked-hint" role="status">{financialBlock}</p>}
       {checkoutStatement.isFetching&&<small role="status">Refreshing bill…</small>}
      </>:<p role="status">{!canDo('finance.read')?'Billing is checked at checkout.':checkoutStatement.isFetching?'Loading bill…':'Bill unavailable. Billing is checked at checkout.'}</p>}
      {canDo('finance.read')&&checkoutStatement.isError&&<button type="button" className="stay-text-button" disabled={checkoutStatement.isFetching||busy} onClick={()=>void checkoutStatement.refetch()}><RefreshCw size={14}/> Retry</button>}
     </section>}
     {isInHouse&&!earlyDepartureWindow&&<label className="night-audit-date">
      Departure time (optional)
      <input className="wizard-input" type="datetime-local" value={confirmedDepartureAt}
       disabled={busy} onChange={event=>setConfirmedDepartureAt(event.target.value)}/>
     </label>}
     {!isConfirmed&&!earlyDepartureWindow&&!expiredStay&&<label className="stay-confirm-check">
      <input type="checkbox" checked={acknowledged} disabled={busy}
       onChange={e=>setAcknowledged(e.target.checked)}/>
      <span>{isConfirmed
       ?'I have verified the guest’s identity against their identification.'
       :'I confirm the guest has departed and I have reviewed the bill.'}</span>
     </label>}
     {!earlyDepartureWindow&&!expiredStay&&<div className="stay-action-footer">
      <button type="button" className="btn-primary stay-submit-btn" disabled={isConfirmed?busy:!canProceed}
       onClick={()=>isConfirmed?openCheckIn():void perform('check-out')}>
       {busy?'Saving…':actionLabel} <ArrowRight size={17}/>
      </button>
      {blockedReason&&(!isConfirmed||blockedReason!=='Confirm the guest’s identity to continue.')&&<span className="stay-blocked-hint">{isConfirmed&&record.checkIn>hotelDate
       ?'Normal check-in opens '+dateLabel(record.checkIn)+'.'
       :blockedReason}</span>}
     </div>}
     {isConfirmed&&record.checkIn>hotelDate&&
      <EarlyCheckInRequest key={record.id+'-'+hotelId} record={record} today={hotelDate}/>}
     {earlyDepartureWindow&&
      <EarlyCheckOutRequest key={'checkout-'+record.id+'-'+hotelId} record={record} today={hotelDate}/>}
     {lastOperation!==null&&lastOperation!=='assign'&&error&&
      <p role="alert" className="stay-feedback-error"><AlertTriangle size={16}/>{error}</p>}
     {lastOperation!==null&&lastOperation!=='assign'&&success&&<>
      <p role="status" className="stay-feedback-success"><CheckCircle2 size={17}/>{success}</p>
      <div className="stay-operation-next-links">
       <Link to="/housekeeping" search={{}}>View housekeeping queue <ArrowRight size={14}/></Link>
       <Link to="/billing" search={{booking:record.id}}>Review guest bill <ArrowRight size={14}/></Link>
      </div>
     </>}
     {isInHouse&&<p className="stay-security-note">Checkout applies to all linked rooms and creates a cleaning task for each departing room. It does not change payments or issue refunds.</p>}
    </section>}
    {!canOperate&&(isConfirmed||isInHouse)&&<p className="stay-blocked-hint" role="status">
     Your hotel role cannot check in or check out this guest. Ask authorized front-desk staff or an administrator.
    </p>}

    {canOperate&&(isConfirmed||isInHouse)&&<section className="stay-room-section" aria-label="Room assignment">
     <div className="stay-section-heading">
      <div>
       <p className="stay-overline">ROOM ASSIGNMENT</p>
       <h3>{roomAssigned?'Assigned room':'Choose a room'}</h3>
       <p>{movingRoom?'Transfer to a ready room in the same category without changing the bill.':roomAssigned?'You can change rooms before check-in.':'Select an available room of the booked category.'}</p>
      </div>
      <button type="button" className="btn-inline" disabled={busy||!canChooseRoom} aria-haspopup="dialog"
       onClick={openRoomPicker}>{movingRoom?'Transfer room':roomAssigned?'Change room':'Select room'}</button>
     </div>
     {roomAssigned&&<div className="stay-current-room">
      <BedDouble size={20}/>
      <div><strong>Room {record.assignedRoomNumber??'#'+record.assignedRoomId}</strong>
       <small>{record.roomTypeName??'Booked room category'} · Assigned to this stay</small></div>
      <CheckCircle2 size={18} className="stay-room-confirmed"/>
     </div>}
     {lastOperation==='assign'&&success&&<p role="status" className="stay-feedback-success">
      <CheckCircle2 size={17}/>{success}</p>}

    </section>}

    {isFinished&&<section className="stay-completed-card">
     <CheckCircle2 size={23}/>
     <div><h3>{record.lifecycleState==='checked_out'?'Stay checked out':record.lifecycleState==='no_show'?'Guest marked as no-show':'Reservation cancelled'}</h3>
      <p>{record.lifecycleState==='checked_out'?'No more guest stay actions are available. Review the housekeeping handoff below.':'This reservation is no longer active. See recorded history for changes.'}</p>
      {record.noShowReviewRequired&&manager&&canDo('finance.read')&&
       <Link to="/billing" search={{booking:record.id,action:'no-show'}} className="stay-text-button">Review no-show finances <ArrowRight size={15}/></Link>}
     </div>
    </section>}
    {!canOperate&&<p className="stay-readonly">You have read-only access. Room and check-in/out actions require front-desk or manager permissions.</p>}
    {record.lifecycleState==='checked_out'&&<section className="stay-room-section">
     <h3>Housekeeping handoff</h3>
     <QueryFeedback loading={turnover.isPending} error={turnover.error}
      onRetry={()=>void turnover.refetch()}/>
     {turnover.isSuccess&&(turnover.data.task
      ?<Link to="/housekeeping" search={{task:turnover.data.task.id}} className="stay-inline-link">
        Open cleaning task #{turnover.data.task.id} <ArrowRight size={15}/></Link>
      :<p>No linked cleaning task was returned. Review the housekeeping queue or contact a manager.</p>)}
     {turnover.isSuccess&&!turnover.data.task&&<Link to="/housekeeping" className="stay-inline-link">
      Review cleaning tasks <ArrowRight size={15}/></Link>}
    </section>}
   </div>
  </div>
  </div>
   <div className="bd-panel" hidden={tab!=='guests'}>
   <aside className="stay-side-column" aria-label="Reservation details">
    <section className="stay-facts-card">
     <div className="stay-facts-title"><h3>Stay details</h3><span>#{record.id}</span></div>
     <div className="stay-facts-item"><small>Guest</small><strong>{record.guestName?.trim()||'Unavailable'}</strong></div>
     <div className="stay-facts-item"><small>Room category</small><strong>{record.roomTypeName??'Room type #'+record.roomTypeId}</strong></div>
     <div className="stay-facts-item"><small>Physical room</small><strong>{record.assignedRoomNumber
      ?'Room '+record.assignedRoomNumber:roomAssigned?'Room #'+record.assignedRoomId:'Not assigned'}</strong></div>
     <div className="stay-facts-item stay-facts-dates">
      <div><small>Check-in</small><strong>{dateLabel(record.checkIn)}</strong></div>
      <div><small>Check-out</small><strong>{dateLabel(record.checkOut)}</strong></div>
     </div>
     {earlyCheckoutEvent&&<div className="stay-facts-item stay-early-record">
      <small>EARLY CHECKOUT · AUDITED</small>
      <strong>Actual departure recorded: {readableDateTime(earlyCheckoutEvent.createdAt)}</strong>
      <span>Originally scheduled departure: {dateLabel(record.checkOut)}</span>
      <span>Recorded by {auditActorName(earlyCheckoutEvent.actorId,
       earlyCheckoutEvent.actorName??staff.data?.data.find(m=>m.userId===earlyCheckoutEvent.actorId)?.name,
       user?.id,user?.name)}</span>
      <span>See the manager approval inbox for the reason and financial follow-up.</span>
     </div>}
     {record.earlyCheckIn&&<div className="stay-facts-item stay-early-record">
      <small>EARLY CHECK-IN · AUDITED</small>
      <strong>Actual arrival: {readableDate(record.earlyCheckIn.actualCheckInDate)}</strong>
      <span>Originally booked: {readableDate(record.earlyCheckIn.scheduledCheckIn)}</span>
      <span>Recorded at: {readableDateTime(record.earlyCheckIn.actualCheckedInAt)}</span>
      <span>Approved by {auditActorName(record.earlyCheckIn.approvedBy,
       staff.data?.data.find(m=>m.userId===record.earlyCheckIn?.approvedBy)?.name,user?.id,user?.name)}</span>
      <span>Approval #{record.earlyCheckIn.approvalRequestId}</span>
      <span>Reason: {record.earlyCheckIn.reason}</span>
      <span>Manager note: {record.earlyCheckIn.managerNote}</span>
     </div>}
     <div className="stay-facts-item"><small>Reservation reference</small><strong>{record.reference}</strong></div>
     <div className="stay-facts-item"><small>Booking source</small><strong>{bookingSourceLabel(record.bookingSource)}</strong></div>
    </section>
    <div className="stay-side-tip"><ShieldCheck size={17}/>
     <p>All reservation changes are checked against hotel rules and recorded in the activity history.</p>
    </div>
   </aside>
  </div>

  <section className="stay-secondary-area bd-panel" hidden={tab!=='notes'} aria-label="Notes and requests">
   <details className="stay-secondary-disclosure" open>
    <summary>Special requests <span>Guest instructions and needs</span></summary>
    <div className="stay-secondary-content">
     <ReservationSpecialRequests bookingId={record.id}
      canEdit={canOperate&&!isFinished}/>
    </div>
   </details>
   {(canOperate||manager)&&<details className="stay-secondary-disclosure">
    <summary>Date change or early arrival request <span>Manager approval required</span></summary>
    <div className="stay-secondary-content"><ReservationApprovalRequests
     key={hotelId+'-'+record.id} record={record} canRequest={canOperate} manager={manager}/></div>
   </details>}
  </section>
  <section className="stay-secondary-area bd-panel" hidden={tab!=='history'} aria-label="Booking history">
   <details className="stay-secondary-disclosure" open>
    <summary>Reservation activity log <span>View recorded changes</span></summary>
    <div className="stay-secondary-content">
     <p className="stay-security-note">Activity shows recorded actions, who performed them and any saved status changes. It does not prove physical occupancy or bank settlement.</p>
     <QueryFeedback loading={history.isPending} error={history.error}
      empty={history.isSuccess&&history.data.data.length===0} onRetry={()=>void history.refetch()}/>
     {history.isSuccess&&history.data.data.length>0&&<div className="reservation-audit-timeline">
      {history.data.data.map(item=><article className="readable-audit-event" key={item.id}>
       <strong>{statusLabel(item.eventType)}</strong>
       <p className="readable-audit-context">{auditActorName(item.actorId,
        item.actorName??staff.data?.data.find(m=>m.userId===item.actorId)?.name,user?.id,user?.name)}
        {' · '}{readableDateTime(item.createdAt)}</p>
       {item.confirmedDepartureAt&&<p>Confirmed departure: {item.confirmedDepartureAt} (hotel local)</p>}
       {item.note&&<p>{item.note}</p>}
       {item.oldState!==item.newState&&<div className="readable-audit-changes">
        <div><span>Reservation status</span><strong>{item.oldState?statusLabel(item.oldState):'Not recorded'}
         {' → '}{item.newState?statusLabel(item.newState):'Not recorded'}</strong></div>
       </div>}
       {item.oldState===item.newState&&<p className="readable-audit-context">
        Action recorded. No status change is included in this event.</p>}
      </article>)}
     </div>}
     {history.isSuccess&&<div className="stay-room-pagination">
      <span>Page {history.data.meta.page} of {Math.max(1,history.data.meta.totalPages)}</span>
      <div><button className="btn-inline" disabled={historyPage<=1} type="button"
       onClick={()=>setHistoryPage(p=>Math.max(1,p-1))}>Previous</button>
       <button className="btn-inline" disabled={historyPage>=history.data.meta.totalPages} type="button"
        onClick={()=>setHistoryPage(p=>p+1)}>Next</button></div>
     </div>}
    </div>
   </details>
  </section>
 </div>;
}


function ArrivalHousekeepingDialog({hotelId,roomId,roomNumber,roomType,manager,onClose}:{
 hotelId:string;roomId:string;roomNumber:string|null;roomType:string|null;manager:boolean;onClose:()=>void;
}){
 const dialog=useRef<HTMLDialogElement>(null);
 const readiness=useLiveReadiness(roomId);
 const tasks=useQuery({
  queryKey:['live','arrival-housekeeping',hotelId,roomId,roomNumber],
  enabled:!!roomNumber,retry:false,refetchInterval:15000,
  queryFn:async()=>{
   if(!roomNumber||readSession().hotelId!==hotelId)throw new Error('Selected room or hotel changed.');
   const queues=['active','pending_inspection','completed'] as const;
   const results=await Promise.all(queues.map(queue=>listHousekeepingTasks(1,queue==='completed'?1:100,{room:roomNumber,queue})));
   if(readSession().hotelId!==hotelId)throw new Error('Selected hotel changed.');
   const [active,pending,completed]=results.map(raw=>{
    const parsed=parseLiveHousekeeping(raw,hotelId);
    if(parsed.data.some(task=>task.roomId!==roomId))throw new Error('Task response belongs to another room.');
    return parsed;
   });
   return {active,pending,completed};
  },
 });
 useEffect(()=>{
  const modal=dialog.current;
  const previous=document.activeElement;
  modal?.showModal();
  return ()=>{modal?.close();if(previous instanceof HTMLElement&&previous.isConnected)previous.focus();};
 },[]);
 const latest=readiness.data?.inspection;
 const current=latest?.status==='approved'&&!readiness.data?.blockers.newTurnoverSinceInspection&&!readiness.data?.blockers.newRoomWorkSinceInspection;
 const active=tasks.data?.active.data??[];
 const pending=tasks.data?.pending.data??[];
 const latestCompleted=tasks.data?.completed.data[0];
 const outstanding=[...active,...pending.filter(task=>!active.some(item=>item.id===task.id))];
 return <dialog ref={dialog} className="billing-action-modal"
  style={{position:'fixed',inset:0,margin:'auto',width:'min(520px, calc(100% - 24px))',maxHeight:'calc(100dvh - 24px)',overflowY:'auto',color:'var(--text)'}}
  aria-label={'Housekeeping for room '+(roomNumber??roomId)} onCancel={event=>{event.preventDefault();onClose();}}>
  <div className="billing-payment-fields">
   <header className="billing-action-modal-header">
    <div><h3>Room {roomNumber??'#'+roomId} · Housekeeping</h3><p>{roomType??'Assigned room'}</p></div>
    <button type="button" className="btn-inline" onClick={onClose} aria-label="Close room housekeeping">Close</button>
   </header>
   <div className="stay-requirement">
    <span className={'stay-requirement-mark'+(readiness.data?.advisoryReady?' done':'')}><ShieldCheck size={17}/></span>
    <div><strong>{readiness.isError?'Readiness unavailable':readiness.isPending?'Checking readiness…':readiness.data?.advisoryReady?'Room ready':'Room needs attention'}</strong>
     <small>{readiness.isSuccess?(current?'Physical inspection is current':latest?'Physical inspection needs attention':'No physical inspection recorded'):'Room status is being verified.'}</small></div>
   </div>
   {readiness.isError&&<p role="alert">Could not verify room readiness.</p>}
   {readiness.isSuccess&&latest&&<details><summary>Inspection checklist</summary>
    <ul style={{paddingLeft:20}}>
     <li>Cleanliness: {latest.checks.cleaningVerified?'Checked':'Not checked'}</li>
     <li>Safety: {latest.checks.safetyVerified?'Checked':'Not checked'}</li>
     <li>Amenities: {latest.checks.amenitiesVerified?'Checked':'Not checked'}</li>
    </ul>
    <p>Recorded {readableDateTime(latest.createdAt)}</p>
   </details>}
   <h4>Cleaning tasks</h4>
   {!roomNumber?<p>Room number is unavailable. Refresh the booking to look up its tasks.</p>:
    <QueryFeedback loading={tasks.isPending} error={tasks.error} onRetry={()=>void tasks.refetch()}/>}
   {tasks.isSuccess&&<>
    {outstanding.length===0&&<p role="status">No outstanding cleaning or final inspection tasks for this room.</p>}
    {outstanding.map(task=><article key={task.id} style={{border:'1px solid var(--border, #dce0e5)',borderRadius:12,padding:12,display:'grid',gap:8}}>
     <strong>{taskNames[task.type]}</strong>
     <span>{task.status==='done'?'Awaiting final inspection':task.status==='in_progress'?'Cleaning in progress':'To do'} · {task.assignedName||task.assignedTo||(task.assignedUserId?'Assigned employee':'Unassigned')}</span>
     {!!task.checklist?.length&&<small>{task.checklist.filter(item=>item.checkedAt!==null).length} of {task.checklist.length} checklist items completed</small>}
     {task.dueAt&&<small>Due: {readableDateTime(task.dueAt)}</small>}
     {manager&&<Link to="/housekeeping" search={{task:task.id}} className="btn-inline">{task.status==='done'?'Open final inspection':'Manage this task'} <ArrowRight size={14}/></Link>}
    </article>)}
    {latestCompleted&&<details><summary>Latest completed task</summary>
     <p>{taskNames[latestCompleted.type]}{latestCompleted.completedAt?' · '+readableDateTime(latestCompleted.completedAt):''}</p>
     {manager&&<Link to="/housekeeping" search={{task:latestCompleted.id}} className="btn-inline">View task history <ArrowRight size={14}/></Link>}
    </details>}
    {(tasks.data.active.meta.total>active.length||tasks.data.pending.meta.total>pending.length)&&<p role="status">Additional tasks exist; only the first 100 of each outstanding queue are shown.</p>}
   </>}
   {!manager&&outstanding.length>0&&<small>Housekeeping staff or a manager can update these tasks.</small>}
   <button type="button" className="btn-inline" disabled={readiness.isFetching||tasks.isFetching}
    onClick={()=>{void readiness.refetch();if(roomNumber)void tasks.refetch();}}><RefreshCw size={15}/> Refresh room status</button>
   <button type="button" className="btn-primary" onClick={onClose}>Back to check-in <ArrowRight size={15}/></button>
  </div>
 </dialog>;
}
