// Truthful, non-revealing messages for provider errors. Credentials failures
// never say whether the email exists.

interface ProviderError {
  status?: number;
  code?: string;
  name?: string;
}

export const notConfiguredMessage =
  "Sign-in is not configured on this server yet. Nothing was changed.";

export function signInErrorMessage(error: ProviderError): string {
  if (error.status === 429 || error.code === "over_request_rate_limit")
    return "Too many sign-in attempts. Wait a few minutes and try again.";
  if (error.code === "email_not_confirmed")
    return "Confirm your email using the link in your invitation, then sign in.";
  if (error.code === "user_banned") return "This account is disabled. Contact OpenView.";
  if (error.status === 400 || error.code === "invalid_credentials")
    return "Email or password is incorrect.";
  return "Sign-in is unavailable right now. Nothing was changed; try again shortly.";
}

export function mfaErrorMessage(error: ProviderError): string {
  if (error.status === 429) return "Too many attempts. Wait a few minutes and try again.";
  if (error.code === "mfa_verification_failed" || error.code === "mfa_challenge_expired" || error.status === 422)
    return "That code was not accepted. Enter the current 6-digit code.";
  return "Verification is unavailable right now. Try again shortly.";
}

export function passwordErrorMessage(error: ProviderError): string {
  if (error.code === "weak_password")
    return "Choose a stronger password: at least 12 characters, not a common password.";
  if (error.code === "same_password") return "Choose a password different from your current one.";
  if (error.code === "reauthentication_needed")
    return "For security, sign in again before changing your password.";
  if (error.status === 429) return "Too many attempts. Wait a few minutes and try again.";
  return "Your password was not changed. Try again shortly.";
}
