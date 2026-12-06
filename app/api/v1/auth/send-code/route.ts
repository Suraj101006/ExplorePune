import { NextRequest, NextResponse } from 'next/server';
import { checkSendRateLimit, createAndStoreOtp, createOtpVerificationToken } from '@/lib/authOtpService';
import { sendAuthVerificationCodeEmail } from '@/lib/mail';
import { isLimited } from '@/lib/rateLimit';
import { logSecurityEvent } from '@/lib/securityLogger';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  if (isLimited(req, 'auth-send-code', 10, 600_000)) {
    logSecurityEvent('AUTH_OTP_RATE_LIMITED', 'warn', { route: '/api/v1/auth/send-code' });
    return NextResponse.json(
      { success: false, error: 'Too many verification requests from this network. Please try again later.' },
      { status: 429, headers: { 'Retry-After': '600' } }
    );
  }

  try {
    const body = await req.json().catch(() => ({}));
    const { email, name, lang = 'en', purpose = 'signin' } = body;

    if (!email || typeof email !== 'string' || !email.includes('@') || email.length < 5) {
      return NextResponse.json(
        { success: false, error: 'Please enter a valid email address.' },
        { status: 400 }
      );
    }

    const trimmedEmail = email.trim().toLowerCase();

    // 1. Check Rate Limit
    const rateCheck = checkSendRateLimit(trimmedEmail);
    if (!rateCheck.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: `Too many code requests. Please wait ${rateCheck.retryAfterSeconds} seconds before requesting another code.`,
        },
        { status: 429 }
      );
    }

    // 2. Generate and store 6-digit verification code & stateless signed token
    const code = createAndStoreOtp(trimmedEmail, purpose);
    const verificationToken = createOtpVerificationToken(trimmedEmail, code, purpose);

    // 3. Dispatch Email with Explore Pune branding
    const emailResult = await sendAuthVerificationCodeEmail({
      toEmail: trimmedEmail,
      code,
      userName: name,
      isMarathi: lang === 'mr',
      purpose,
    });

    if (!emailResult.success) {
      console.error('[send-code] Email dispatch failed:', emailResult.error);
      return NextResponse.json(
        {
          success: false,
          error:
            emailResult.error ||
            'Unable to deliver verification email. Please check your email address or try again.',
        },
        { status: 502 }
      );
    }

    const response = NextResponse.json({
      success: true,
      message: 'Verification code sent successfully to your email.',
      email: trimmedEmail,
      verificationToken,
      mode: emailResult.mode,
    });

    response.cookies.set('ep_otp_token', verificationToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 15 * 60, // 15 minutes
      path: '/',
    });

    return response;
  } catch (err: any) {
    console.error('Error in /api/v1/auth/send-code:', err);
    return NextResponse.json(
      { success: false, error: 'Failed to dispatch verification code. Please try again.' },
      { status: 500 }
    );
  }
}
