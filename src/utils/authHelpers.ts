export function isValidEmail(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw.trim());
}

export function mapAuthErrorMessage(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  if (code.includes('invalid-email')) {
    return 'Enter a valid email address.';
  }
  if (code.includes('user-not-found') || code.includes('wrong-password') || code.includes('invalid-credential')) {
    return 'Incorrect email or password. Please check your details and try again.';
  }
  if (code.includes('email-already-in-use')) {
    return 'An account with this email already exists. Switch to Sign In instead.';
  }
  if (code.includes('weak-password')) {
    return 'Choose a stronger password with at least 6 characters.';
  }
  if (code.includes('too-many-requests')) {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (code.includes('operation-not-allowed')) {
    return 'Email/Password sign-in needs to be enabled in Firebase Console (Authentication → Sign-in method → Email/Password).';
  }
  if (code.includes('popup-closed-by-user')) {
    return 'Google sign-in window was closed before finishing.';
  }
  if (code.includes('network-request-failed')) {
    return 'No internet connection detected. You can continue offline on this device and sign in later.';
  }
  return err instanceof Error ? err.message : 'Sign-in could not be completed. Please try again.';
}
