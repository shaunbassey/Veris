import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  ArrowLeft,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { isValidEmail, mapAuthErrorMessage } from '../utils/authHelpers';
import { VerisLogo } from './VerisLogo';

interface LoginPageProps {
  isOnline: boolean;
  pendingVerificationUser?: User | null;
  onAuthSuccess: (label: string) => void;
  onEmailVerified?: () => Promise<void> | void;
  onContinueOffline: () => void;
  onOpenVerify: () => void;
}

const FEATURES = [
  {
    title: 'Works offline & syncs automatically',
    desc: 'Issue PDF receipts at any counter or market stall, even with no signal.',
  },
  {
    title: 'Tamper-evident QR verification',
    desc: 'Every receipt carries a unique code customers and auditors can verify in seconds.',
  },
  {
    title: 'Private business workspace',
    desc: 'Your receipts, team roles, and daily, weekly, and monthly sales stay isolated to your account.',
  },
];

type LoginMode = 'signin' | 'signup' | 'reset';

export const LoginPage: React.FC<LoginPageProps> = ({
  isOnline,
  pendingVerificationUser,
  onAuthSuccess,
  onEmailVerified,
  onContinueOffline,
  onOpenVerify,
}) => {
  const [mode, setMode] = useState<LoginMode>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const handleGoogleSignIn = async () => {
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      onAuthSuccess(cred.user.email || cred.user.displayName || 'Google account');
    } catch (err) {
      setError(mapAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');

    const cleanEmail = email.trim();
    if (!isValidEmail(cleanEmail)) {
      setError('Enter a valid email address.');
      return;
    }

    if (mode === 'reset') {
      setLoading(true);
      try {
        await sendPasswordResetEmail(auth, cleanEmail);
        setInfo('Password reset link sent. Check your inbox and spam folder.');
      } catch (err) {
        setError(mapAuthErrorMessage(err));
      } finally {
        setLoading(false);
      }
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'signup') {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        if (fullName.trim()) {
          await updateProfile(cred.user, { displayName: fullName.trim().slice(0, 80) });
        }
        await sendEmailVerification(cred.user);
        setInfo('Verification email sent. Open the link in your inbox to activate cloud sync.');
      } else {
        const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
        if (cred.user.emailVerified) {
          onAuthSuccess(cred.user.email || cred.user.displayName || 'Email account');
        }
      }
    } catch (err) {
      setError(mapAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleCheckVerified = async () => {
    if (!pendingVerificationUser) return;
    setError('');
    setInfo('');
    setLoading(true);
    try {
      await pendingVerificationUser.reload();
      if (auth.currentUser?.emailVerified) {
        await auth.currentUser.getIdToken(true);
        if (onEmailVerified) await onEmailVerified();
        onAuthSuccess(auth.currentUser.email || 'Email account');
      } else {
        setError('Your email is not verified yet. Open the link in your inbox, then tap refresh again.');
      }
    } catch (err) {
      setError(mapAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!pendingVerificationUser) return;
    setError('');
    setInfo('');
    setLoading(true);
    try {
      await sendEmailVerification(pendingVerificationUser);
      setInfo(`Verification email resent to ${pendingVerificationUser.email}.`);
    } catch (err) {
      setError(mapAuthErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleCancelPending = async () => {
    setError('');
    setInfo('');
    try {
      await signOut(auth);
    } catch {
      // ignore
    }
  };

  return (
    <div className="min-h-screen bg-white lg:grid lg:grid-cols-12">
      {/* Desktop Left Brand Showcase */}
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#0B1F3A] px-12 py-12 text-white lg:col-span-5 lg:flex xl:px-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-28 -top-28 h-96 w-96 rounded-full bg-[#0052FF]/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-24 h-80 w-80 rounded-full bg-[#0052FF]/15 blur-3xl"
        />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white p-1 shadow-sm">
            <VerisLogo variant="mark" className="h-7 w-8" />
          </div>
          <span className="font-display text-xl font-bold tracking-[0.08em] text-white">
            VERIS
          </span>
        </div>

        <div className="relative z-10 my-auto max-w-md py-12">
          <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-white xl:text-4xl">
            The truth in every transaction.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-300">
            Create branded receipts, download PDFs, share over WhatsApp or email, and track every sale from your phone or laptop.
          </p>

          <ul className="mt-9 space-y-5 border-t border-white/15 pt-8">
            {FEATURES.map((item) => (
              <li key={item.title} className="flex items-start gap-3">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0052FF] text-white">
                  <Check className="h-3 w-3" strokeWidth={2.5} />
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">{item.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-slate-300">{item.desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative z-10 text-xs text-slate-400">
          Built for independent shops, pop-ups, and service teams.
        </p>
      </aside>

      {/* Main Sign-In Column (Full Screen on Phone, Right Column on Laptop) */}
      <main className="flex min-h-screen flex-col justify-between px-5 py-8 sm:px-8 lg:col-span-7 lg:px-14 lg:py-10">
        <div className="flex items-center justify-end">
          {!isOnline && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800">
              <WifiOff className="h-3.5 w-3.5" />
              Offline
            </span>
          )}
        </div>

        <div className="mx-auto flex w-full max-w-[400px] flex-col py-4">
          <div className="flex flex-col items-center text-center">
            <VerisLogo variant="lockup" className="h-32 w-52 sm:h-36 sm:w-56" />
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
              {pendingVerificationUser
                ? 'Verify your email'
                : mode === 'signin'
                ? 'Sign in to your account'
                : mode === 'signup'
                ? 'Create your account'
                : 'Reset your password'}
            </h2>
            <p className="mt-1.5 max-w-[320px] text-sm text-slate-500">
              {pendingVerificationUser
                ? `We sent a confirmation link to ${pendingVerificationUser.email}. Open it to unlock your private workspace.`
                : mode === 'signin'
                ? 'Access your private receipts, templates, and sales analytics on any device.'
                : mode === 'signup'
                ? 'Start with a clean, private business workspace synced across devices.'
                : 'Enter your email address and we will send you a password reset link.'}
            </p>
          </div>

          <div className="mt-7">
            {pendingVerificationUser ? (
              <div className="space-y-3">
                <div className="flex items-center justify-center gap-2 rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3 text-xs font-medium text-blue-900">
                  <Mail className="h-4 w-4 shrink-0 text-blue-700" />
                  <span className="truncate">{pendingVerificationUser.email}</span>
                </div>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleCheckVerified()}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  I&apos;ve verified my email
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => void handleResendVerification()}
                  className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
                >
                  Resend verification email
                </button>

                <button
                  type="button"
                  onClick={() => void handleCancelPending()}
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Use a different account
                </button>
              </div>
            ) : (
              <>
                {mode !== 'reset' && (
                  <>
                    <button
                      type="button"
                      disabled={loading || !isOnline}
                      onClick={() => void handleGoogleSignIn()}
                      className="flex min-h-[48px] w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-medium text-slate-900 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
                    >
                      {loading ? (
                        <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
                      ) : (
                        <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
                            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z"
                          />
                          <path
                            fill="#EA4335"
                            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                          />
                        </svg>
                      )}
                      Continue with Google
                    </button>

                    <div className="my-4 flex items-center gap-3">
                      <div className="h-px flex-1 bg-slate-200" />
                      <span className="text-xs font-medium text-slate-400">or with email</span>
                      <div className="h-px flex-1 bg-slate-200" />
                    </div>
                  </>
                )}

                <form onSubmit={handleEmailSubmit} className="space-y-3.5">
                  {mode === 'signup' && (
                    <div>
                      <label htmlFor="login-name-input" className="block text-xs font-medium text-slate-700">
                        Your name
                      </label>
                      <input
                        id="login-name-input"
                        type="text"
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Jordan Rivera"
                        className="mt-1 min-h-[46px] w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-blue-600 focus:outline-none sm:text-sm"
                      />
                    </div>
                  )}

                  <div>
                    <label htmlFor="login-email-input" className="block text-xs font-medium text-slate-700">
                      Email address
                    </label>
                    <input
                      id="login-email-input"
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="you@yourbusiness.com"
                      className="mt-1 min-h-[46px] w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-base text-slate-900 focus:border-blue-600 focus:outline-none sm:text-sm"
                    />
                  </div>

                  {mode !== 'reset' && (
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="login-password-input" className="block text-xs font-medium text-slate-700">
                          Password
                        </label>
                        {mode === 'signin' && (
                          <button
                            type="button"
                            onClick={() => {
                              setError('');
                              setInfo('');
                              setMode('reset');
                            }}
                            className="text-xs font-medium text-blue-700 hover:underline"
                          >
                            Forgot password?
                          </button>
                        )}
                      </div>
                      <div className="relative mt-1">
                        <input
                          id="login-password-input"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                          required
                          minLength={6}
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (error) setError('');
                          }}
                          placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                          className="min-h-[46px] w-full rounded-xl border border-slate-300 px-3.5 py-2.5 pr-11 text-base text-slate-900 focus:border-blue-600 focus:outline-none sm:text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-500 hover:text-slate-800"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loading || !isOnline}
                    className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
                  >
                    {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                    {mode === 'signin'
                      ? 'Sign In'
                      : mode === 'signup'
                      ? 'Create Free Account'
                      : 'Send Reset Link'}
                  </button>
                </form>

                <div className="mt-4 text-center text-xs text-slate-600">
                  {mode === 'signin' ? (
                    <>
                      New to Veris?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setError('');
                          setInfo('');
                          setMode('signup');
                        }}
                        className="font-semibold text-blue-700 hover:underline"
                      >
                        Create an account
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setInfo('');
                        setMode('signin');
                      }}
                      className="inline-flex items-center gap-1.5 font-semibold text-blue-700 hover:underline"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Back to Sign In
                    </button>
                  )}
                </div>

                <div className="mt-5 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={onContinueOffline}
                    className="flex min-h-[44px] w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap"
                  >
                    Use offline on this device
                  </button>
                </div>
              </>
            )}

            {info && (
              <p
                role="status"
                className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs leading-relaxed text-emerald-900"
              >
                {info}
              </p>
            )}

            {error && (
              <p
                role="alert"
                className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs leading-relaxed text-red-800"
              >
                {error}
              </p>
            )}
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-slate-100 pt-5 text-xs text-slate-500">
          <button
            type="button"
            onClick={onOpenVerify}
            className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline whitespace-nowrap"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Verify a receipt code
          </button>
          <span aria-hidden="true" className="hidden text-slate-300 sm:inline">·</span>
          <span>Offline-ready · Works on phone &amp; desktop</span>
        </footer>
      </main>
    </div>
  );
};
