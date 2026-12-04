import {createContext,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {useQueryClient} from '@tanstack/react-query';
import {dataMode} from '../api';
import {fetchStaffProfile,loginStaff,logoutStaff,type StaffProfile} from '../api/auth';
import {isCookieAuth,onSpaSessionExpired} from '../api/http';
import {requestedNotificationHotel,hasScopedBookingLink} from '../features/notifications/pushNavigation';
import {resetPushForDifferentAccount} from '../features/notifications/pushDevice';
import {clearSession,readSession,setSessionHotel,setSessionToken} from '../api/session';

interface AuthContextValue{
 user:StaffProfile|null;
 hotelId:string|null;
 pending:boolean;
 restoringSession:boolean;
 signIn:(email:string,password:string)=>Promise<void>;
 signOut:()=>Promise<void>;
 selectHotel:(id:string)=>void;
}
const AuthContext=createContext<AuthContextValue|null>(null);

export function AuthProvider({children}:{children:ReactNode}){
 const queryClient=useQueryClient();
 const cookieMode=dataMode==='api'&&isCookieAuth();
 const [user,setUser]=useState<StaffProfile|null>(null);
 const [hotelId,setHotelId]=useState<string|null>(null);
 const permissionSnapshot=useRef('');
 useEffect(()=>{permissionSnapshot.current=JSON.stringify(user?.hotels.map(h=>[h.id,h.role,[...(h.permissions??[])].sort()])??[]);},[user]);
 const [restoringSession,setRestoringSession]=useState(()=>cookieMode||(dataMode==='api'&&!!readSession().token));
 const [pending,setPending]=useState(restoringSession);

 useEffect(()=>{
  if(!cookieMode)return;
  onSpaSessionExpired(()=>{
   clearSession();queryClient.clear();setUser(null);setHotelId(null);setPending(false);
  });
  return ()=>onSpaSessionExpired(null);
 },[cookieMode,queryClient]);

 // Cookie mode restores identity via HttpOnly cookies. Opt-in bearer
 // mode restores a tab-scoped token, but always validates it with Laravel
 // before displaying any authenticated PMS content.
 useEffect(()=>{
  if(dataMode!=='api'||(!cookieMode&&!readSession().token))return;
  let cancelled=false;
  const restore=async()=>{
   try{
    const profile=(await fetchStaffProfile()).data;
    if(cancelled)return;
    if(!profile.impersonation)await resetPushForDifferentAccount(profile.id);
    if(cancelled)return;
    setUser(profile);
    const previousHotel=readSession().hotelId;
    const authorized=profile.hotels.find(h=>h.id===previousHotel);
    const linked=requestedNotificationHotel(window.location.pathname,window.location.search,profile.hotels);
    const scoped=hasScopedBookingLink(window.location.pathname,window.location.search);
    if(scoped&&!linked){window.location.replace('/');return;}
    const selected=linked??authorized?.id??(profile.hotels.length===1?profile.hotels[0].id:null);
    setSessionHotel(selected);
    setHotelId(selected);
   }catch{
    if(!cancelled){clearSession();setUser(null);setHotelId(null);}
   }finally{
    if(!cancelled){setPending(false);setRestoringSession(false);}
   }
  };
  void restore();
  return ()=>{cancelled=true;};
 },[cookieMode]);

 // Refresh role and individual permission changes while a staff member is
 // signed in. Backend authorization is immediate; this keeps navigation in sync.
 useEffect(()=>{
  if(dataMode!=='api'||!user)return;
  let disposed=false,inFlight=false;
  const refresh=async()=>{
   if(disposed||inFlight)return;
   inFlight=true;
   try{
    const profile=(await fetchStaffProfile()).data;
    if(disposed)return;
    if(profile.id!==user.id||profile.impersonation?.id!==user.impersonation?.id){clearSession();queryClient.clear();window.location.replace(profile.platformAdmin?'/super-admin':'/');return;}
    const nextSnapshot=JSON.stringify(profile.hotels.map(h=>[h.id,h.role,[...(h.permissions??[])].sort()]));
    if(permissionSnapshot.current!==nextSnapshot){queryClient.clear();permissionSnapshot.current=nextSnapshot;}
    setUser(profile);
    if(hotelId&&!profile.hotels.some(h=>h.id===hotelId)){
     setSessionHotel(null);setHotelId(null);queryClient.clear();
    }
   }catch{/* A transient refresh failure must not silently log out staff. */}
   finally{inFlight=false;}
  };
  const onFocus=()=>{void refresh();};
  window.addEventListener('focus',onFocus);
  document.addEventListener('visibilitychange',onFocus);
  const interval=window.setInterval(()=>{if(document.visibilityState==='visible')void refresh();},15000);
  return ()=>{disposed=true;window.removeEventListener('focus',onFocus);document.removeEventListener('visibilitychange',onFocus);window.clearInterval(interval);};
 },[user?.id,user?.impersonation?.id,hotelId,queryClient]);
 useEffect(()=>{
  if(!cookieMode)return;
  const onIdentityChange=(e:StorageEvent)=>{if(e.key==='foh.support.identity'){clearSession();queryClient.clear();window.location.replace('/');}};
  window.addEventListener('storage',onIdentityChange);
  return ()=>window.removeEventListener('storage',onIdentityChange);
 },[cookieMode,queryClient]);
 const signIn=async(email:string,password:string)=>{
  setPending(true);
  clearSession();setUser(null);setHotelId(null);queryClient.clear();
  let loggedIn=false;
  try{
   const login=await loginStaff(email,password);
   if(cookieMode){
    if(!('authMode' in login.data)||login.data.authMode!=='cookie')throw new Error('Laravel did not establish a secure SPA session.');
   }else{
    if(!('token' in login.data)||!login.data.token||login.data.tokenType!=='Bearer')
     throw new Error('The API did not provide a supported authentication token.');
    setSessionToken(login.data.token);
   }
   loggedIn=true;
   const profile=(await fetchStaffProfile()).data;
   if(!profile.impersonation)await resetPushForDifferentAccount(profile.id);
   setUser(profile);
   const linked=requestedNotificationHotel(window.location.pathname,window.location.search,profile.hotels);
   const scoped=hasScopedBookingLink(window.location.pathname,window.location.search);
   if(scoped&&!linked){window.location.replace('/');return;}
   const selected=linked??(profile.hotels.length===1?profile.hotels[0].id:null);
   setSessionHotel(selected);setHotelId(selected);
  }catch(e){
   if(loggedIn||readSession().token){
    try{await logoutStaff();}catch{/* Session may expire on the server. */}
   }
   clearSession();setUser(null);setHotelId(null);queryClient.clear();
   throw e;
  }finally{setPending(false);}
 };
 const selectHotel=(id:string)=>{
  if(!user?.hotels.some(h=>h.id===id))throw new Error('You are not a member of this hotel.');
  setSessionHotel(id);setHotelId(id);queryClient.clear();
 };
 const signOut=async()=>{
  setPending(true);
  // Ordinary logout preserves explicit device notification consent.
  try{if(user)await logoutStaff();}
  catch{/* Clear client state even if logout fails; server session may persist until expiry. */}
  finally{clearSession();setUser(null);setHotelId(null);queryClient.clear();setPending(false);}
 };
 return <AuthContext.Provider value={{user,hotelId,pending,restoringSession,signIn,signOut,selectHotel}}>{children}</AuthContext.Provider>;
}
export function useHotelAuth(){
 const context=useContext(AuthContext);
 if(!context)throw new Error('AuthProvider is missing.');
 return context;
}
export const isLiveGuestsMode=dataMode==='api';
