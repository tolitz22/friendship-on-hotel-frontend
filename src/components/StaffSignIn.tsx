import {useRef,useState,type FormEvent} from 'react';
import {Link} from '@tanstack/react-router';
import {AlertCircle,ArrowRight,BedDouble,Eye,EyeOff,Hotel,LoaderCircle,LockKeyhole,Mail} from 'lucide-react';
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
 const inputClass='min-h-13 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] py-3 pl-11 text-base text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--accent)] disabled:opacity-60';
 return <main className="min-h-screen min-h-dvh bg-[var(--canvas)] text-[var(--text)] lg:grid lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
  <aside className="relative hidden min-h-screen overflow-hidden bg-[#222326] px-12 py-10 text-white lg:flex lg:flex-col xl:px-16">
   <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_right,#f28c0026,transparent_65%)]"/>
   <div className="relative flex items-center gap-3">
    <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-[#f28c00] text-lg font-extrabold text-[#222326]">FO</span>
    <div><p className="text-base font-semibold">Friendship On Hotel</p><p className="text-xs text-white/65">Property management system</p></div>
   </div>
   <div className="relative my-auto max-w-lg py-16">
    <div aria-hidden="true" className="mb-8 grid size-16 place-items-center rounded-2xl border border-white/15 bg-white/5 text-[#ffb84e]"><Hotel size={32}/></div>
    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#ffb84e]">Your hotel workspace</p>
    <h2 className="mt-4 text-4xl font-semibold leading-tight tracking-tight xl:text-5xl">A smoother day starts here.</h2>
    <p className="mt-5 max-w-sm text-base leading-relaxed text-white/70">Manage guest stays, room readiness and daily hotel operations in one place.</p>
    <div className="mt-9 flex items-center gap-3 border-t border-white/15 pt-6 text-sm text-white/70"><BedDouble size={20} className="shrink-0 text-[#ffb84e]"/> Built for your entire hotel team.</div>
   </div>
   <p className="relative text-xs text-white/55">Friendship On Hotel PMS · Staff workspace</p>
  </aside>
  <section aria-labelledby="staff-signin-heading" className="flex min-h-dvh min-w-0 flex-col justify-center px-6 py-10 sm:px-12 lg:px-16">
   <div className="mx-auto w-full max-w-[420px]">
    <div className="mb-10 flex items-center gap-3 lg:hidden">
     <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-[#f28c00] font-extrabold text-[#222326]">FO</span>
     <div><p className="text-sm font-semibold">Friendship On Hotel</p><p className="text-xs text-[var(--muted)]">Property management system</p></div>
    </div>
    <header className="mb-8">
     <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-[var(--muted)]">Staff portal</p>
     <h1 id="staff-signin-heading" className="text-3xl font-bold tracking-tight sm:text-4xl">Welcome back</h1>
     <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">Sign in to your hotel workspace using your staff account.</p>
    </header>
    <form onSubmit={submit} className="flex flex-col gap-5">
     <div>
      <label htmlFor="staff-email" className="mb-2 block text-sm font-semibold">Email address</label>
      <div className="relative">
       <Mail aria-hidden="true" size={19} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--muted)]"/>
       <input id="staff-email" name="email" type="email" required autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="you@example.com" value={email} onChange={e=>{setEmail(e.target.value);setError('');}} disabled={busy} className={inputClass+' pr-4'}/>
      </div>
     </div>
     <div>
      <label htmlFor="staff-password" className="mb-2 block text-sm font-semibold">Password</label>
      <div className="relative">
       <LockKeyhole aria-hidden="true" size={19} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--muted)]"/>
       <input id="staff-password" name="password" type={visible?'text':'password'} required autoComplete="current-password" placeholder="Enter your password" value={password} onChange={e=>{setPassword(e.target.value);setError('');}} disabled={busy} className={inputClass+' pr-14'}/>
       <button type="button" aria-label={visible?'Hide password':'Show password'} aria-controls="staff-password" disabled={busy} onClick={()=>setVisible(value=>!value)} className="absolute right-1 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-lg text-[var(--muted)] hover:bg-[var(--canvas)] hover:text-[var(--text)]">{visible?<EyeOff aria-hidden="true" size={20}/>:<Eye aria-hidden="true" size={20}/>}</button>
      </div>
      <div className="mt-2 flex justify-end"><Link to="/forgot-password" className="inline-flex min-h-11 items-center rounded-md text-sm font-semibold text-[var(--text)] underline decoration-[var(--accent)] underline-offset-4 hover:decoration-2">Forgot your password?</Link></div>
     </div>
     {error&&<div role="alert" className="flex items-start gap-3 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm leading-relaxed text-red-700 dark:text-red-300"><AlertCircle aria-hidden="true" size={18} className="mt-0.5 shrink-0"/><span className="text-[var(--text)]">{error}</span></div>}
     <button type="submit" disabled={busy} className="flex min-h-13 w-full items-center justify-center gap-2 rounded-xl bg-[#f28c00] px-5 py-3.5 text-base font-bold text-[#222326] hover:bg-[#e58000] disabled:cursor-not-allowed disabled:opacity-65">
      {busy?<LoaderCircle size={19} aria-hidden="true" className="motion-safe:animate-spin"/>:null}
      {submitting?'Signing in…':pending?'Checking your staff session…':'Sign in'}
      {!busy&&<ArrowRight size={19} aria-hidden="true"/>}
     </button>
     <span role="status" className="sr-only">{submitting?'Signing in…':pending?'Checking your staff session…':''}</span>
    </form>
    <footer className="mt-8 border-t border-[var(--border)] pt-5">
     <div className="flex items-start gap-2.5 text-xs leading-relaxed text-[var(--muted)]"><LockKeyhole aria-hidden="true" size={16} className="mt-0.5 shrink-0"/><p>{isCookieAuth()?'Your session may stay active until it expires. Always sign out on shared devices.':import.meta.env.VITE_AUTH_PERSISTENCE!=='memory'?'Closing this tab ends local access. Always sign out on shared devices.':'Refreshing this page signs you out.'}</p></div>
     <p className="mt-5 text-center text-xs leading-relaxed text-[var(--muted)]">Need an account? Contact your hotel administrator.</p>
    </footer>
   </div>
  </section>
 </main>;
}
