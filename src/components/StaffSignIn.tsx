import {useRef,useState,type FormEvent} from 'react';
import {Link} from '@tanstack/react-router';
import {AlertCircle,Eye,EyeOff,LoaderCircle} from 'lucide-react';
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
 const [error,setError]=useState('');
 const [submitting,setSubmitting]=useState(false);
 const lock=useRef(false);
 const busy=pending||submitting;
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  if(busy||lock.current)return;
  lock.current=true;setSubmitting(true);setError('');
  try{await signIn(email.trim(),password);}
  catch(caught){setError(signInError(caught));setVisible(false);}
  finally{lock.current=false;setSubmitting(false);}
 }
 const inputClass='min-h-12 w-full min-w-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 text-base text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] disabled:opacity-60';
 return <main className="flex min-h-screen min-h-dvh flex-col items-center justify-center bg-[var(--canvas)] px-5 py-8 text-[var(--text)] sm:px-8 sm:py-12">
  <div className="w-full max-w-[400px]">
   <header className="mb-7 flex flex-col items-center text-center">
    <span aria-hidden="true" className="mb-3 grid size-12 place-items-center rounded-xl bg-[#f28c00] text-lg font-extrabold text-[#222326]">FO</span>
    <p className="text-base font-semibold tracking-tight">Friendship On Hotel</p>
    <p className="mt-0.5 text-xs text-[var(--muted)]">Property management system</p>
   </header>
   <section aria-labelledby="staff-signin-heading" className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 sm:p-8">
    <h1 id="staff-signin-heading" className="text-2xl font-semibold tracking-tight">Sign in</h1>
    <p className="mt-1.5 text-sm text-[var(--muted)]">Access your hotel workspace.</p>
    <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
     <div>
      <label htmlFor="staff-email" className="mb-1.5 block text-sm font-medium">Email address</label>
      <input id="staff-email" name="email" type="email" required autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="you@example.com" value={email} onChange={e=>{setEmail(e.target.value);setError('');}} disabled={busy} className={inputClass}/>
     </div>
     <div>
      <label htmlFor="staff-password" className="mb-1.5 block text-sm font-medium">Password</label>
      <div className="relative">
       <input id="staff-password" name="password" type={visible?'text':'password'} required autoComplete="current-password" placeholder="Enter your password" value={password} onChange={e=>{setPassword(e.target.value);setError('');}} disabled={busy} className={inputClass+' pr-13'}/>
       <button type="button" aria-label={visible?'Hide password':'Show password'} aria-controls="staff-password" disabled={busy} onClick={()=>setVisible(value=>!value)} className="absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-md text-[var(--muted)] hover:bg-[var(--canvas)] hover:text-[var(--text)]">{visible?<EyeOff aria-hidden="true" size={19}/>:<Eye aria-hidden="true" size={19}/>}</button>
      </div>
      <div className="mt-1 flex justify-end"><Link to="/forgot-password" className="inline-flex min-h-11 items-center rounded-md text-sm font-medium text-[var(--text)] underline decoration-[var(--accent)] underline-offset-4 hover:decoration-2">Forgot password?</Link></div>
     </div>
     {error&&<div role="alert" className="flex items-start gap-2.5 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-sm leading-relaxed"><AlertCircle aria-hidden="true" size={18} className="mt-0.5 shrink-0 text-red-600"/><span>{error}</span></div>}
     <button type="submit" disabled={busy} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-lg bg-[#f28c00] px-4 py-3 text-sm font-semibold text-[#222326] hover:bg-[#e58000] disabled:cursor-not-allowed disabled:opacity-65">
      {busy&&<LoaderCircle size={18} aria-hidden="true" className="motion-safe:animate-spin"/>}
      {submitting?'Signing in…':pending?'Checking your staff session…':'Sign in'}
     </button>
     <span role="status" className="sr-only">{submitting?'Signing in…':pending?'Checking your staff session…':''}</span>
    </form>
   </section>
   <footer className="mt-5 space-y-2 text-center text-xs leading-relaxed text-[var(--muted)]">
    <p>Need help? Contact your hotel administrator.</p>
    <p>{isCookieAuth()?'Always sign out on shared devices.':import.meta.env.VITE_AUTH_PERSISTENCE!=='memory'?'Closing this tab ends local access. Sign out on shared devices.':'Refreshing this page signs you out.'}</p>
   </footer>
  </div>
 </main>;
}
