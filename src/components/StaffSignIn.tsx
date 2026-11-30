import {useRef,useState,type FormEvent} from 'react';
import {Link} from '@tanstack/react-router';
import {AlertCircle,Eye,EyeOff,LoaderCircle,LockKeyhole} from 'lucide-react';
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
 const inputClass='block min-h-[52px] w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-base text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent)]/20 focus:outline-none disabled:opacity-60';
 return <main className="flex min-h-screen min-h-dvh flex-col bg-[var(--surface)] text-[var(--text)]">
  <header className="mx-auto flex w-full max-w-[1440px] items-center gap-3 px-6 pt-6 sm:px-10 sm:pt-8">
   <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#f28c00] text-sm font-extrabold tracking-tight text-[#222326]">FO</span>
   <div className="min-w-0">
    <p className="text-sm font-semibold leading-tight tracking-tight sm:text-base">Friendship On Hotel</p>
    <p className="mt-1 text-xs leading-tight text-[var(--muted)]">Property management system</p>
   </div>
  </header>
  <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 sm:px-10 sm:py-16">
   <section aria-labelledby="staff-signin-heading" className="w-full max-w-[380px]">
    <header className="mb-8">
     <div aria-hidden="true" className="mb-5 h-1 w-8 rounded-full bg-[#f28c00]"/>
     <h1 id="staff-signin-heading" className="text-[32px] font-semibold leading-tight tracking-tight sm:text-4xl">Welcome back</h1>
     <p className="mt-2.5 text-sm leading-relaxed text-[var(--muted)]">Sign in to your staff workspace.</p>
    </header>
    <form onSubmit={submit} className="flex flex-col gap-5">
     <div>
      <label htmlFor="staff-email" className="mb-2 block text-sm font-medium">Email address</label>
      <input id="staff-email" name="email" type="email" required autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="you@example.com" value={email} onChange={e=>{setEmail(e.target.value);setError('');}} disabled={busy} className={inputClass}/>
     </div>
     <div>
      <div className="mb-1 flex items-center justify-between gap-2">
       <label htmlFor="staff-password" className="text-sm font-medium">Password</label>
       <Link to="/forgot-password" className="inline-flex min-h-11 items-center rounded text-xs font-semibold text-[var(--text)] underline decoration-[var(--accent)] underline-offset-4 hover:decoration-2 sm:text-sm">Forgot password?</Link>
      </div>
      <div className="relative">
       <input id="staff-password" name="password" type={visible?'text':'password'} required autoComplete="current-password" placeholder="Enter your password" value={password} onChange={e=>{setPassword(e.target.value);setError('');}} onKeyDown={e=>setCapsLock(e.getModifierState('CapsLock'))} onKeyUp={e=>setCapsLock(e.getModifierState('CapsLock'))} onBlur={()=>setCapsLock(false)} aria-describedby={capsLock?'staff-caps-lock':undefined} disabled={busy} className={inputClass+' pr-14'}/>
       <button type="button" aria-label={visible?'Hide password':'Show password'} aria-controls="staff-password" disabled={busy} onClick={()=>setVisible(value=>!value)} className="absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-[var(--muted)] hover:bg-[var(--canvas)] hover:text-[var(--text)]">{visible?<EyeOff aria-hidden="true" size={20}/>:<Eye aria-hidden="true" size={20}/>}</button>
      </div>
      {capsLock&&<p id="staff-caps-lock" role="status" className="mt-2 text-xs text-[var(--muted)]">Caps Lock is on.</p>}
     </div>
     {error&&<div role="alert" className="flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3.5 text-sm leading-relaxed"><AlertCircle aria-hidden="true" size={18} className="mt-0.5 shrink-0 text-red-500"/><span>{error}</span></div>}
     <button type="submit" disabled={busy} className="mt-1 flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-[#f28c00] px-4 py-3 text-sm font-semibold text-[#222326] hover:bg-[#e58000] disabled:cursor-not-allowed disabled:opacity-65">
      {busy&&<LoaderCircle size={18} aria-hidden="true" className="motion-safe:animate-spin"/>}
      {submitting?'Signing in…':pending?'Checking your staff session…':'Sign in'}
     </button>
     <span role="status" className="sr-only">{submitting?'Signing in…':pending?'Checking your staff session…':''}</span>
    </form>
    <div className="mt-7 flex items-start gap-2.5 border-t border-[var(--border)] pt-5 text-xs leading-relaxed text-[var(--muted)]">
     <LockKeyhole aria-hidden="true" size={15} className="mt-0.5 shrink-0"/>
     <p>{isCookieAuth()?'Always sign out when using a shared device.':import.meta.env.VITE_AUTH_PERSISTENCE!=='memory'?'Closing this tab ends local access. Sign out on shared devices.':'Refreshing this page signs you out.'}</p>
    </div>
   </section>
  </div>
  <footer className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-center gap-x-6 gap-y-2 px-6 pb-6 text-center text-xs leading-relaxed text-[var(--muted)] sm:justify-between sm:px-10 sm:pb-8 sm:text-left">
   <span>Friendship On Hotel PMS</span>
   <span>Need help? Contact your hotel administrator.</span>
  </footer>
 </main>;
}
