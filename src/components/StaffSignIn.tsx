import {useRef,useState,type FormEvent} from 'react';
import {Link} from '@tanstack/react-router';
import {AlertCircle,ArrowRight,Eye,EyeOff,LoaderCircle,LockKeyhole} from 'lucide-react';
import {useHotelAuth} from './AuthProvider';
import {ApiError,isCookieAuth} from '../api/http';

function signInError(caught:unknown){
 if(caught instanceof ApiError){
  if(caught.status===0)return 'Could not connect. Check your internet connection and try again.';
  if(caught.status===429)return 'Too many sign-in attempts. Please wait a moment before trying again.';
  if(caught.status===419)return 'Your secure session could not be started. Refresh the page and try again.';
  if(caught.status>=500)return 'The service is temporarily unavailable. Please try again shortly.';
 }
 return 'Unable to sign in. Check your email and password, then try again.';
}

export function StaffSignIn(){
 const {signIn,pending}=useHotelAuth();
 const [email,setEmail]=useState('');
 const [password,setPassword]=useState('');
 const [visible,setVisible]=useState(false);
 const [capsLock,setCapsLock]=useState(false);
 const [error,setError]=useState('');
 const [submitting,setSubmitting]=useState(false);
 const lock=useRef(false);
 const busy=pending||submitting;
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(busy||lock.current)return;
  lock.current=true;setSubmitting(true);setError('');setCapsLock(false);
  try{await signIn(email.trim(),password);}
  catch(caught){setError(signInError(caught));setVisible(false);}
  finally{lock.current=false;setSubmitting(false);}
 }
 const inputClass='block min-h-[52px] w-full min-w-0 rounded-[10px] border border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_70%,var(--canvas))] px-4 py-3 text-base text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 focus:outline-none disabled:opacity-60';
 return <main className="flex min-h-screen min-h-dvh flex-col items-center justify-center bg-[#f4f4f2] px-4 py-8 text-[var(--text)] sm:px-6 sm:py-12 [[data-theme=dark]_&]:bg-[var(--canvas)]">
  <div className="w-full max-w-[440px]">
   <section aria-labelledby="staff-signin-heading" className="rounded-[22px] border border-[var(--border)] bg-[var(--surface)] p-6 shadow-[0_8px_32px_rgba(0,0,0,0.035)] sm:p-9">
    <header className="flex items-center gap-3.5 border-b border-[var(--border)] pb-6">
     <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-[13px] bg-[#f28c00] text-base font-extrabold tracking-tight text-[#222326]">FO</span>
     <div className="min-w-0">
      <p className="text-base font-semibold leading-tight tracking-tight">Friendship On Hotel</p>
      <p className="mt-1 text-xs leading-tight text-[var(--muted)]">Staff workspace</p>
     </div>
    </header>
    <div className="mt-7">
     <h1 id="staff-signin-heading" className="text-[30px] font-semibold leading-tight tracking-tight">Sign in</h1>
     <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">Welcome back. Enter your credentials.</p>
    </div>
    <form onSubmit={submit} className="mt-7 flex flex-col gap-5">
     <div>
      <label htmlFor="staff-email" className="mb-2 block text-sm font-medium">Email address</label>
      <input id="staff-email" name="email" type="email" required autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="name@example.com" value={email} onChange={e=>{setEmail(e.target.value);setError('');}} disabled={busy} className={inputClass}/>
     </div>
     <div>
      <label htmlFor="staff-password" className="mb-2 block text-sm font-medium">Password</label>
      <div className="relative">
       <input id="staff-password" name="password" type={visible?'text':'password'} required autoComplete="current-password" placeholder="Enter your password" value={password} onChange={e=>{setPassword(e.target.value);setError('');}} onKeyDown={e=>setCapsLock(e.getModifierState('CapsLock'))} onKeyUp={e=>setCapsLock(e.getModifierState('CapsLock'))} onBlur={()=>setCapsLock(false)} aria-describedby={capsLock?'staff-caps-lock':undefined} disabled={busy} className={inputClass+' pr-14'}/>
       <button type="button" aria-label={visible?'Hide password':'Show password'} aria-controls="staff-password" disabled={busy} onClick={()=>setVisible(value=>!value)} className="absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-[var(--muted)] hover:bg-[var(--canvas)] hover:text-[var(--text)]">{visible?<EyeOff aria-hidden="true" size={20}/>:<Eye aria-hidden="true" size={20}/>}</button>
      </div>
      {capsLock&&<p id="staff-caps-lock" role="status" className="mt-2 text-xs text-[var(--muted)]">Caps Lock is on.</p>}
      <div className="mt-1 flex justify-end"><Link to="/forgot-password" className="inline-flex min-h-11 items-center rounded-md text-sm font-medium text-[#925500] hover:underline [[data-theme=dark]_&]:text-[#ffb84e]">Forgot password?</Link></div>
     </div>
     {error&&<div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-sm leading-relaxed"><AlertCircle aria-hidden="true" size={18} className="mt-0.5 shrink-0 text-red-500"/><span>{error}</span></div>}
     <button type="submit" disabled={busy} className="flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-[10px] bg-[#252629] px-4 py-3 text-sm font-semibold text-white hover:bg-[#393b40] disabled:cursor-not-allowed disabled:opacity-65 [[data-theme=dark]_&]:bg-[#eeeeec] [[data-theme=dark]_&]:text-[#252629] [[data-theme=dark]_&]:hover:bg-white">
      {busy&&<LoaderCircle size={18} aria-hidden="true" className="motion-safe:animate-spin"/>}
      {submitting?'Signing in…':pending?'Checking your staff session…':'Sign in'}
      {!busy&&<ArrowRight size={17} aria-hidden="true"/>}
     </button>
     <span role="status" className="sr-only">{submitting?'Signing in…':pending?'Checking your staff session…':''}</span>
    </form>
    <p className="mt-6 flex items-center justify-center gap-2 text-center text-xs leading-relaxed text-[var(--muted)]"><LockKeyhole aria-hidden="true" size={14} className="shrink-0"/> Authorized staff access only</p>
   </section>
   <footer className="mt-5 space-y-2 px-2 text-center text-xs leading-relaxed text-[var(--muted)]">
    <p>Need assistance? Contact your hotel administrator.</p>
    <p>{isCookieAuth()?'Always sign out on shared devices.':import.meta.env.VITE_AUTH_PERSISTENCE!=='memory'?'Closing this tab ends local access. Sign out on shared devices.':'Refreshing this page signs you out.'}</p>
    <p className="pt-1">© {new Date().getFullYear()} Friendship On Hotel PMS</p>
   </footer>
  </div>
 </main>;
}
