import nodemailer from 'nodemailer';
import { getEnv } from '@/config/env';

interface SendEmailOptions {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export async function sendEmail({ to, subject, text, html }: SendEmailOptions): Promise<void> {
  const { smtpHost, smtpPort, smtpUser, smtpPass, appName } = getEnv();

  if (!smtpUser || !smtpPass) {
    throw new Error('SMTP credentials are not configured.');
  }

  const transporter = nodemailer.createTransport({
    host: smtpHost,
    port: smtpPort,
    secure: smtpPort === 465,
    auth: {
      user: smtpUser,
      pass: smtpPass,
    },
  });

  await transporter.sendMail({
    from: `"${appName}" <${smtpUser}>`,
    to,
    subject,
    text,
    html,
  });
}

export async function sendLoginOtpEmail(
  to: string,
  otp: string,
  recipientName?: string
): Promise<void> {
  const { appName } = getEnv();
  const greeting = recipientName ? `Hi ${recipientName},` : 'Hello,';

  await sendEmail({
    to,
    subject: `${otp} is your ${appName} login OTP`,
    text: `${greeting}\n\nYour one-time password (OTP) to sign in to ${appName} is: ${otp}\n\nThis code is valid for 2 minutes. Do not share it with anyone.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
        <h2 style="margin: 0 0 12px; color: #0f172a; font-size: 20px;">${appName} Login OTP</h2>
        <p style="margin: 0 0 16px; color: #475569; font-size: 14px;">${greeting}</p>
        <p style="margin: 0 0 16px; color: #475569; font-size: 14px;">
          Use the following 6-digit OTP to sign in to your account:
        </p>
        <div style="margin: 20px 0; padding: 14px; background-color: #f1f5f9; border-radius: 8px; text-align: center; font-size: 28px; font-weight: 700; letter-spacing: 6px; color: #0f172a;">
          ${otp}
        </div>
        <p style="margin: 0; color: #64748b; font-size: 12px;">
          This OTP is valid for <strong>2 minutes</strong> and expires immediately after login.
        </p>
      </div>
    `,
  });
}
