import transporter from '../config/mail.config.js';
import { logger } from './logger.js';

const esc = (s = '') =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const frontend = () => (process.env.FRONTEND_URL || '').replace(/\/+$/, '');
export const sellerAgreementLink = (id) => `${frontend()}/agreements/${id}`;

const shell = (brand, inner) => `
<div style="font-family:Arial,Helvetica,sans-serif;background:#f5f7fb;padding:24px;">
  <div style="max-width:620px;margin:auto;background:#ffffff;border-radius:12px;padding:28px;border:1px solid #e6e9f0;">
    <p style="margin:0 0 4px;font-size:12px;letter-spacing:1.5px;color:#B71C1C;font-weight:bold;">${esc(brand).toUpperCase()}</p>
    ${inner}
    <hr style="border:none;border-top:1px solid #eee;margin:24px 0 12px;" />
    <p style="font-size:12px;color:#999;margin:0;">This is an automated message from ${esc(brand)}. Please do not share this link with anyone.</p>
  </div>
</div>`;

const summaryTable = (rows) =>
  `<table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">${rows
    .map(
      ([k, v]) =>
        `<tr><td style="padding:8px 10px;background:#f7f8fb;color:#666;width:38%;border-bottom:1px solid #eee;">${esc(k)}</td><td style="padding:8px 10px;border-bottom:1px solid #eee;"><b>${esc(v)}</b></td></tr>`
    )
    .join('')}</table>`;

/** Sends the agreement to the seller for review & e-acceptance. Throws on SMTP failure. */
export const sendAgreementForReview = async ({ to, cc, agreement, ctx, pdf, note, link }) => {
  const brand = ctx['company.brandName'] || 'Park Your Vehicle';
  const subject = `Action required: ${agreement.title} (${agreement.number})`;
  const html = shell(
    brand,
    `
    <h2 style="margin:8px 0 12px;color:#1a1a1a;">Your partner agreement is ready</h2>
    <p>Hello <b>${esc(ctx['seller.aadhaarName'])}</b>,</p>
    <p>Thank you for listing your parking space <b>${esc(ctx['space.title'])}</b> with ${esc(brand)}. To go ahead with hosting it on our platform,
    please review and accept the attached agreement with <b>${esc(ctx['company.legalName'])}</b>.</p>
    ${note ? `<div style="background:#fff8e1;border-left:4px solid #f5a623;padding:10px 14px;margin:14px 0;white-space:pre-wrap;">${esc(note)}</div>` : ''}
    ${summaryTable([
      ['Agreement no.', agreement.number],
      ['Parking space', ctx['space.title']],
      ['Term', `${ctx['agreement.termMonths']} months`],
      ['Notice period to exit', `${ctx['agreement.noticeDays']} days`],
    ])}
    <p>You will be asked to confirm your <b>name as per Aadhaar</b> and the last 4 digits of your Aadhaar number. We never ask for the full number.</p>
    <p style="text-align:center;margin:26px 0;">
      <a href="${esc(link)}" style="background:#B71C1C;color:#fff;text-decoration:none;padding:13px 26px;border-radius:8px;font-weight:bold;display:inline-block;">Review &amp; Accept Agreement</a>
    </p>
    <p style="font-size:13px;color:#666;">You need to log in to your account to accept. A PDF copy is attached for your records.</p>`
  );

  await transporter.sendMail({
    from: `"${brand}" <${process.env.SMTP_MAIL_USER}>`,
    to,
    cc: cc || undefined,
    subject,
    text: `Hello ${ctx['seller.aadhaarName']},\n\nThank you for listing your parking space "${ctx['space.title']}". Please review and accept your partner agreement (${agreement.number}) here:\n${link}\n\nA PDF copy is attached.\n\n${note ? note + '\n\n' : ''}- ${ctx['company.legalName']}`,
    html,
    attachments: [{ filename: `${agreement.number}.pdf`, content: pdf, contentType: 'application/pdf' }],
  });
  logger.info(`[agreement] review mail sent for ${agreement.number}`);
};

/** Confirmation with the signed copy; best-effort (callers catch). */
export const sendAgreementAccepted = async ({ to, cc, agreement, ctx, pdf }) => {
  const brand = ctx['company.brandName'] || 'Park Your Vehicle';
  const html = shell(
    brand,
    `
    <h2 style="margin:8px 0 12px;color:#1a1a1a;">Agreement accepted</h2>
    <p>Agreement <b>${esc(agreement.number)}</b> for <b>${esc(ctx['space.title'])}</b> was accepted by
    <b>${esc(ctx['seller.aadhaarName'])}</b>. The signed copy is attached.</p>
    ${summaryTable([
      ['Starts', ctx['agreement.startDate']],
      ['Ends', ctx['agreement.endDate']],
      ['Notice period to exit', `${ctx['agreement.noticeDays']} days`],
    ])}`
  );
  await transporter.sendMail({
    from: `"${brand}" <${process.env.SMTP_MAIL_USER}>`,
    to,
    cc: cc || undefined,
    subject: `Agreement accepted: ${agreement.number}`,
    html,
    attachments: [{ filename: `${agreement.number}-signed.pdf`, content: pdf, contentType: 'application/pdf' }],
  });
};
