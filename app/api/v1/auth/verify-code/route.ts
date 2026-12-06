import { NextRequest, NextResponse } from 'next/server';
import { verifyOtpCode } from '@/lib/authOtpService';
import { isLimited } from '@/lib/rateLimit';
import { logSecurityEvent } from '@/lib/securityLogger';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  if (isLimited(req, 'auth-verify-code', 10, 600_000)) {
    logSecurityEvent('AUTH_OTP_RATE_LIMITED', 'warn', { route: '/api/v1/auth/verify-code' });
    return NextResponse.json(
      { success: false, error: 'Too many verification attempts. Please request a new code later.' },
      { status: 429, headers: { 'Retry-After': '600' } }
    );
  }

  try {
    const body = await req.json().catch(() => ({}));
    const { email, code, name } = body;

    if (!email || typeof email !== 'string' || !email.includes('@')) {
      return NextResponse.json(
        { success: false, error: 'Valid email address is required.' },
        { status: 400 }
      );
    }

    if (!code || typeof code !== 'string' || code.trim().length !== 6) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid 6-digit verification code.' },
        { status: 400 }
      );
    }

    const token =
      body.token ||
      body.verificationToken ||
      req.cookies.get('ep_otp_token')?.value;

    const trimmedEmail = email.trim().toLowerCase();
    const result = verifyOtpCode(trimmedEmail, code, token);

    if (!result.valid) {
      return NextResponse.json(
        { success: false, error: result.reason || 'Invalid verification code.' },
        { status: 400 }
      );
    }

    const response = NextResponse.json({
      success: true,
      verified: true,
      email: trimmedEmail,
      name: name?.trim() || null,
      message: 'Verification code confirmed.',
    });

    response.cookies.delete('ep_otp_token');
    return response;
  } catch (err: any) {
    console.error('Error in /api/v1/auth/verify-code:', err);
    return NextResponse.json(
      { success: false, error: 'Verification failed. Please try again.' },
      { status: 500 }
    );
  }
}
