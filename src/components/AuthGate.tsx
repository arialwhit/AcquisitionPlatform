import { useState, type FormEvent } from 'react'
import { ArrowRight, CheckCircle2, Mail, RefreshCw, ShieldCheck } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { btn, card, field, Label, Mark, primary } from './ui'

export function AuthScreen() {
  const { signInGoogle, signInEmail, signUpEmail } = useAuth()
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [loading, setLoading] = useState(false)

  function formatAuthError(err: unknown): string {
    const msg = err instanceof Error ? err.message : String(err)
    if (msg.includes('operation-not-allowed')) {
      return 'Email/Password sign-in is not enabled yet in your Firebase Console (Authentication → Sign-in method → Email/Password). Use Google Sign-In now, or enable Email/Password there.'
    }
    if (msg.includes('email-already-in-use')) return 'An account with this email already exists. Try signing in.'
    if (msg.includes('invalid-credential') || msg.includes('wrong-password')) {
      return 'Invalid email or password.'
    }
    if (msg.includes('weak-password')) return 'Choose a stronger password (at least 6 characters).'
    if (msg.includes('popup-closed-by-user')) return 'Sign-in window was closed before completing.'
    return msg
  }

  async function handleGoogle() {
    setError('')
    setInfo('')
    setLoading(true)
    try {
      await signInGoogle()
    } catch (err) {
      setError(formatAuthError(err))
    } finally {
      setLoading(false)
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError('')
    setInfo('')
    setLoading(true)
    try {
      if (mode === 'login') {
        await signInEmail(email, password)
      } else {
        await signUpEmail(name, email, password)
        setInfo('Account created! Check your inbox for a verification email before making workspace changes.')
      }
    } catch (err) {
      setError(formatAuthError(err))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="grid min-h-screen bg-canvas text-ink lg:grid-cols-[1.05fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-navy p-10 text-white lg:flex">
        <img
          src="/abuja-night.png"
          alt=""
          className="absolute inset-0 h-full w-full object-cover opacity-35"
        />
        <div className="absolute inset-0 bg-[linear-gradient(160deg,#091b33f0_0%,#0b1e38dd_55%,#0b1e38c2_100%)]" />
        <div className="relative z-10 flex items-center gap-3">
          <Mark />
          <div>
            <div className="font-display text-xl font-extrabold tracking-tight">AutoTech ResQ</div>
            <div className="text-xs font-bold tracking-[.16em] text-[#f6a757]">GROWTH OS</div>
          </div>
        </div>
        <div className="relative z-10 max-w-lg">
          <p className="mb-3 text-xs font-extrabold uppercase tracking-[.14em] text-[#ffc082]">
            ACQUISITION & CRM PLATFORM
          </p>
          <h1 className="font-display text-4xl font-extrabold leading-tight tracking-[-.035em]">
            One command centre for mechanics, customers & outreach.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-[#d9e5f5]">
            Connected to Firebase Authentication and Firestore with role-based permissions, server-side
            Gemini AI agents, lead discovery grounding, and consent-gated campaign workflows.
          </p>
        </div>
        <p className="relative z-10 text-xs text-[#a6b8cf]">Abuja, Nigeria · AutoTech ResQ</p>
      </section>

      <main className="flex items-center justify-center p-5 sm:p-8">
        <div className={`${card} w-full max-w-md p-6 sm:p-7`}>
          <div className="mb-5 flex items-center gap-3 lg:hidden">
            <Mark />
            <div>
              <div className="font-display text-lg font-extrabold">AutoTech ResQ</div>
              <div className="text-xs font-bold tracking-[.15em] text-orange">GROWTH OS</div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.12em] text-muted">
            <ShieldCheck size={15} className="text-orange" /> Workspace Access
          </div>
          <h2 className="mt-1.5 font-display text-2xl font-extrabold tracking-tight">
            {mode === 'login' ? 'Sign in to Growth OS' : 'Create your account'}
          </h2>
          <p className="mt-1 text-sm text-muted">
            {mode === 'login'
              ? 'Access your synced CRM records, campaigns, inbox and AI tools.'
              : 'New accounts start with viewer permissions until promoted by an administrator.'}
          </p>

          <button
            type="button"
            disabled={loading}
            onClick={() => void handleGoogle()}
            className={`${btn} mt-5 w-full`}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            Continue with Google
          </button>

          <div className="my-5 flex items-center gap-3 text-xs font-bold uppercase tracking-wider text-muted">
            <span className="h-px flex-1 bg-rule" />
            or email
            <span className="h-px flex-1 bg-rule" />
          </div>

          <form className="space-y-3.5" onSubmit={(e) => void handleSubmit(e)}>
            {mode === 'signup' && (
              <Label name="Full name">
                <input
                  className={field}
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Onajite Peter"
                />
              </Label>
            )}
            <Label name="Work email">
              <input
                className={field}
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@autotechresq.com"
              />
            </Label>
            <Label name="Password">
              <input
                className={field}
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
              />
            </Label>

            {error && (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-medium text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
                {error}
              </p>
            )}
            {info && (
              <p role="status" className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-300">
                <CheckCircle2 size={17} className="mt-0.5 shrink-0" />
                {info}
              </p>
            )}

            <button className={`${primary} w-full`} disabled={loading}>
              {mode === 'login' ? 'Sign in' : 'Create account'}
              <ArrowRight size={17} />
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-muted">
            {mode === 'login' ? "Don't have an account? " : 'Already have an account? '}
            <button
              type="button"
              className="font-extrabold text-ink underline"
              onClick={() => {
                setMode(mode === 'login' ? 'signup' : 'login')
                setError('')
                setInfo('')
              }}
            >
              {mode === 'login' ? 'Sign up' : 'Sign in'}
            </button>
          </p>
        </div>
      </main>
    </div>
  )
}

export function EmailVerifyBanner() {
  const { user, resendVerification, refreshUser } = useAuth()
  const [msg, setMsg] = useState('')
  if (!user || user.emailVerified) return null
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange/40 bg-[#fff5ea] px-4 py-3 text-sm text-navy dark:bg-[#2a231d] dark:text-[#ffd4a6]">
      <div className="flex items-start gap-2.5">
        <Mail size={18} className="mt-0.5 shrink-0 text-orange" />
        <div>
          <strong>Verify your email ({user.email})</strong> to save CRM records and run backend AI tools.
          {msg && <span className="ml-2 font-semibold">{msg}</span>}
        </div>
      </div>
      <div className="flex gap-2">
        <button
          className={btn}
          onClick={async () => {
            await resendVerification()
            setMsg('Verification email sent.')
          }}
        >
          Resend email
        </button>
        <button
          className={primary}
          onClick={async () => {
            await refreshUser()
            setMsg('Checked status.')
          }}
        >
          <RefreshCw size={15} /> Refresh
        </button>
      </div>
    </div>
  )
}
