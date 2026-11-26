const nodemailer = require('nodemailer');

let transporter = null;

function getTransporter() {
  if (!process.env.SMTP_HOST) return null;
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 25,
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      connectionTimeout: 15000,
      greetingTimeout: 15000,
      socketTimeout: 30000,
    });
  }
  return transporter;
}

// Fire-and-forget notification to staff about a new pending guest submission.
// Never throws - a missing/broken SMTP config must not break the submission flow itself.
async function notifyNewSubmission(guest, adminUrl) {
  const to = process.env.NOTIFY_EMAIL;
  if (!to) {
    console.warn('NOTIFY_EMAIL is not set - skipping submission notification email.');
    return;
  }
  const transport = getTransporter();
  if (!transport) {
    console.warn('SMTP_HOST is not set - skipping submission notification email. See README "Guest Self-Submission Form".');
    return;
  }

  const lines = [
    `Name: ${guest.name}`,
    `Period: ${guest.start_date} - ${guest.end_date}`,
    guest.office_number ? `Office: ${guest.office_number}` : null,
    guest.email ? `Email: ${guest.email}` : null,
    guest.thema ? `Area of Research: ${guest.thema}` : null,
    guest.ueber_person ? `About me: ${guest.ueber_person}` : null,
    guest.ueber_thema ? `About their research: ${guest.ueber_thema}` : null,
  ].filter(Boolean);

  try {
    await transport.sendMail({
      from: process.env.SMTP_FROM || 'smart-boards@example.org',
      to,
      subject: `New Smart Boards guest submission: ${guest.name}`,
      text: [
        'A new guest profile was submitted through the public form and is waiting for review.',
        '',
        ...lines,
        '',
        `Review and approve it here: ${adminUrl}`,
      ].join('\n'),
    });
  } catch (err) {
    console.error('Failed to send submission notification email:', err.message);
  }
}

module.exports = { notifyNewSubmission };
