import React, { useEffect, useRef, useState } from 'react';
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  type ConfirmationResult,
} from 'firebase/auth';
import { ArrowLeft, Loader2, Phone, ShieldCheck, X } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { VerisLogo } from './VerisLogo';

interface AuthModalProps {
  onClose: () => void;
  onSuccess: (label: string) => void;
}

function normalizePhone(raw: string): string {
  const trimmed = raw.trim();
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/[^\d]/g, '');
  if (!digits) return '';
  return hasPlus ? `+${digits}` : `+${digits}`;
}

function mapPhoneError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  if (code.includes('invalid-phone-number')) {
    return 'Enter a valid phone number with country code (for example, +15035550199 or +2348031234567).';
  }
  if (code.includes('invalid-verification-code')) {
    return 'That verification code is incorrect. Please check the SMS and try again.';
  }
  if (code.includes('code-expired')) {
    return 'That code expired. Request a new SMS code.';
  }
  if (code.includes('too-many-requests')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (code.includes('operation-not-allowed')) {
    return 'Phone sign-in needs to be enabled in Firebase Console (Authentication → Sign-in method → Phone).';
  }
  if (code.includes('captcha-check-failed')) {
    return 'Security check failed. Reload and try again, or add this domain to Firebase Authorized Domains.';
  }
  if (code.includes('billing-not-enabled')) {
    return 'Live SMS delivery requires the Firebase Blaze plan, or test phone numbers configured in Firebase Console.';
  }
  if (code.includes('popup-closed-by-user')) {
    return 'Google sign-in window was closed before finishing.';
  }
  return err instanceof Error ? err.message : 'Sign-in could not be completed. Please try again.';
}

export const AuthModal: React.FC<AuthModalProps> = ({ onClose, onSuccess }) => {
  const [method, setMethod] = useState<'choose' | 'phone' | 'code'>('choose');
  const [phoneInput, setPhoneInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);
  const containerId = 'veris-phone-recaptcha';

  useEffect(() => {
    return () => {
      if (recaptchaRef.current) {
        try {
          recaptchaRef.current.clear();
        } catch {
          // ignore cleanup error
        }
        recaptchaRef.current = null;
      }
    };
  }, []);

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      onSuccess(cred.user.email || cred.user.displayName || 'Google account');
      onClose();
    } catch (err) {
      setError(mapPhoneError(err));
    } finally {
      setLoading(false);
    }
  };

  const getOrCreateVerifier = () => {
    if (recaptchaRef.current) return recaptchaRef.current;
    const verifier = new RecaptchaVerifier(auth, containerId, {
      size: 'invisible',
    });
    recaptchaRef.current = verifier;
    return verifier;
  };

  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const formatted = normalizePhone(phoneInput);
    if (!/^\+\d{7,15}$/.test(formatted)) {
      setError('Include your country code and 7–15 digits (for example, +15035550199 or +2348031234567).');
      return;
    }
    setLoading(true);
    try {
      const verifier = getOrCreateVerifier();
      const result = await signInWithPhoneNumber(auth, formatted, verifier);
      setConfirmation(result);
      setMethod('code');
    } catch (err) {
      if (recaptchaRef.current) {
        try {
          recaptchaRef.current.clear();
        } catch {
          // ignore
        }
        recaptchaRef.current = null;
      }
      setError(mapPhoneError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const code = otpInput.replace(/\D/g, '');
    if (code.length !== 6) {
      setError('Enter the 6-digit SMS verification code.');
      return;
    }
    if (!confirmation) {
      setError('Please request a new SMS verification code first.');
      setMethod('phone');
      return;
    }
    setLoading(true);
    try {
      const cred = await confirmation.confirm(code);
      onSuccess(cred.user.phoneNumber || 'Phone account');
      onClose();
    } catch (err) {
      setError(mapPhoneError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="relative w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close sign-in dialog"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex flex-col items-center text-center">
          <VerisLogo variant="lockup" className="h-36 w-56" />
          <h2 id="auth-modal-title" className="mt-2 font-display text-lg font-bold text-slate-900">
            Sign in to Veris
          </h2>
          <p className="mt-1 max-w-[260px] text-xs text-slate-500">
            Connect your private cloud workspace so receipts sync across devices.
          </p>
        </div>

        {/* Invisible reCAPTCHA mount target for Firebase Phone Auth */}
        <div id={containerId} />

        {method === 'choose' && (
          <div className="mt-5 space-y-2.5">
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleGoogleSignIn()}
              className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-900 transition-colors hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap"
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

            <div className="flex items-center gap-3 py-1">
              <div className="h-px flex-1 bg-slate-200" />
              <span className="text-[11px] font-medium text-slate-400">or</span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={() => {
                setError('');
                setMethod('phone');
              }}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
            >
              <Phone className="h-4 w-4" />
              Continue with Phone Number
            </button>
          </div>
        )}

        {method === 'phone' && (
          <form onSubmit={handleSendCode} className="mt-5 space-y-3.5">
            <div>
              <label htmlFor="auth-phone-input" className="block text-xs font-medium text-slate-700">
                Mobile number (with country code)
              </label>
              <input
                id="auth-phone-input"
                type="tel"
                autoFocus
                value={phoneInput}
                onChange={(e) => {
                  setPhoneInput(e.target.value);
                  if (error) setError('');
                }}
                placeholder="+1 503 555 0199"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Example: +1 for US/Canada, +234 for Nigeria, +44 for UK.
              </p>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
            >
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              {loading ? 'Sending code...' : 'Send SMS Code'}
            </button>

            <button
              type="button"
              onClick={() => {
                setError('');
                setMethod('choose');
              }}
              className="inline-flex w-full items-center justify-center gap-1.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to sign-in options
            </button>
          </form>
        )}

        {method === 'code' && (
          <form onSubmit={handleVerifyCode} className="mt-5 space-y-3.5">
            <div>
              <label htmlFor="auth-otp-input" className="block text-xs font-medium text-slate-700">
                6-digit code sent to{' '}
                <span className="font-mono font-semibold text-slate-900">
                  {normalizePhone(phoneInput)}
                </span>
              </label>
              <input
                id="auth-otp-input"
                type="text"
                inputMode="numeric"
                maxLength={6}
                autoFocus
                value={otpInput}
                onChange={(e) => {
                  setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                  if (error) setError('');
                }}
                placeholder="123456"
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-center font-mono text-lg tracking-[0.35em] text-slate-900 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={loading || otpInput.length !== 6}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              {loading ? 'Verifying...' : 'Verify & Sign In'}
            </button>

            <button
              type="button"
              onClick={() => {
                setError('');
                setOtpInput('');
                setMethod('phone');
              }}
              className="inline-flex w-full items-center justify-center gap-1.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Use a different number
            </button>
          </form>
        )}

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs leading-relaxed text-red-800"
          >
            {error}
          </p>
        )}
      </div>
    </div>
  );
};
