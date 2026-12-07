
// Uncomment if you want to load env vars here, usually done in your main entry file
import dotenv from 'dotenv';
import transporter from '../config/mail.config.js';
import { logger } from './logger.js';
dotenv.config({ quiet: true });

export const sendEmail = async ({ email, subject, message, html }) => {

  const mailOptions = {
    from: `${process.env.FROM_NAME} <${process.env.FROM_EMAIL}>`,
    to: email,
    subject,
    text: html ? undefined : message,
    html: html || undefined,
  };

  logger.info(`[EMAIL] Sending email to ${email} with subject "${subject}"...`);

  try {
    const info = await transporter.sendMail(mailOptions);
    logger.info(`[EMAIL] Email sent: ${info.messageId}`);
  } catch (error) {
    logger.error('[EMAIL] Error sending email:', error);
    throw error;
  }
};

export const sendVerificationEmail = async (email, verificationToken) => {
  const verificationUrl = `${process.env.FRONTEND_URL}/verify-email/${verificationToken}`;
  const html = `
    <h1>Welcome to ParkFinder!</h1>
    <p>Please click the link below to verify your email address:</p>
    <a href="${verificationUrl}">${verificationUrl}</a>
    <p>This link will expire in 24 hours.</p>
  `;

  logger.info(`[EMAIL] Preparing verification email for ${email}`);
  await sendEmail({ email, subject: 'Verify Your Email Address', html });
  logger.info('[EMAIL] Verification email sent.');
};

export const sendPasswordResetEmail = async (email, resetToken) => {
  const resetUrl = `${process.env.FRONTEND_URL}/reset-password/${resetToken}`;
  const html = `
    <h1>Password Reset Request</h1>
    <p>You requested to reset your password. Click the link below to set a new password:</p>
    <a href="${resetUrl}">${resetUrl}</a>
    <p>This link will expire in 10 minutes.</p>
    <p>If you didn\'t request this, please ignore this email.</p>
  `;

  logger.info(`[EMAIL] Preparing password reset email for ${email}`);
  await sendEmail({ email, subject: 'Password Reset Request', html });
  logger.info('[EMAIL] Password reset email sent.');
};

export const sendNotification = async (recipientEmail, subject, message) => {
  logger.info(`[EMAIL] Preparing notification email for ${recipientEmail}`);
  await sendEmail({ email: recipientEmail, subject, message });
  logger.info('[EMAIL] Notification email sent.');
};




