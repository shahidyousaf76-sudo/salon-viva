import nodemailer from 'nodemailer';
import type { Settings } from '@prisma/client';
import { config } from '../config';
import type { FullBooking } from '../db';
import { formatForPeople } from '../lib/time';

const transport = config.SMTP_URL
  ? nodemailer.createTransport({ url: config.SMTP_URL, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 })
  : null;
const smsEnabled = Boolean(config.TWILIO_ACCOUNT_SID && config.TWILIO_AUTH_TOKEN && config.TWILIO_FROM);

async function sendEmail(to: string | null, subject: string, text: string) {
  if (!to) return;
  if (!transport) {
    console.info(`[email, not sent: SMTP_URL is empty] to ${to}: ${subject}\n${text}\n`);
    return;
  }
  await transport.sendMail({ from: config.MAIL_FROM, to, subject, text });
}

export const emailEnabled = transport !== null;

export async function sendSignInCode(to: string, code: string, salonName: string) {
  await sendEmail(
    to,
    `${code} is your ${salonName} code`,
    [`Your code is ${code}`, '', 'It works for 10 minutes. If you did not ask for it, you can ignore this email.', '', salonName].join('\n'),
  );
}

export const whatsappEnabled = Boolean(
  config.TWILIO_ACCOUNT_SID && config.TWILIO_AUTH_TOKEN && config.TWILIO_WHATSAPP_FROM && config.TWILIO_WHATSAPP_CONTENT_SID,
);

/** WhatsApp only lets a business start a chat with an approved message; the code is its first variable */
export async function sendSignInWhatsapp(to: string, code: string) {
  await twilioMessage({
    To: `whatsapp:${to}`,
    From: `whatsapp:${config.TWILIO_WHATSAPP_FROM}`,
    ContentSid: config.TWILIO_WHATSAPP_CONTENT_SID!,
    ContentVariables: JSON.stringify({ 1: code }),
  });
}

async function sendSms(to: string, body: string) {
  if (!smsEnabled) {
    console.info(`[sms, not sent: Twilio is not configured] to ${to}: ${body}\n`);
    return;
  }
  await twilioMessage({ To: to, From: config.TWILIO_FROM!, Body: body });
}

async function twilioMessage(message: Record<string, string>) {
  const sid = config.TWILIO_ACCOUNT_SID!;
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: 'POST',
    headers: {
      Authorization: 'Basic ' + Buffer.from(`${sid}:${config.TWILIO_AUTH_TOKEN}`).toString('base64'),
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(message),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Twilio responded ${res.status}: ${await res.text()}`);
}

function manageLink(b: FullBooking) {
  return `${config.PUBLIC_SITE_URL.replace(/\/$/, '')}/booking/${b.manageToken}`;
}

function details(b: FullBooking, s: Settings) {
  const total = b.services.reduce((sum, x) => sum + x.price, 0);
  return {
    first: b.client.name.split(' ')[0],
    when: formatForPeople(b.startsAt, s.timezone),
    what: b.services.map((x) => x.name).join(' + '),
    total: `${total.toLocaleString('da-DK')} kr.`,
    who: b.stylist.name,
  };
}

function footer(s: Settings) {
  return [s.salonName, s.address, s.phone].filter(Boolean).join(' · ');
}

export async function bookingConfirmed(b: FullBooking, s: Settings) {
  const d = details(b, s);
  await sendSms(
    b.client.phone,
    `Hi ${d.first}, you're booked at ${s.salonName}: ${d.when} with ${d.who}. Ref ${b.reference}. Change or cancel: ${manageLink(b)}`,
  );
  await sendEmail(
    b.client.email,
    `Booking confirmed: ${d.when}`,
    [
      `Hi ${d.first},`,
      '',
      `Your appointment at ${s.salonName} is confirmed.`,
      '',
      `When: ${d.when}`,
      `Stylist: ${d.who}`,
      `Services: ${d.what}`,
      `Total: ${d.total} (${b.paymentMethod === 'ONLINE' ? 'online payment' : 'paid in the salon'})`,
      `Reference: ${b.reference}`,
      '',
      `Need to change or cancel? ${manageLink(b)}`,
      `Free cancellation up to ${s.freeCancelHours} hours before.`,
      '',
      footer(s),
    ].join('\n'),
  );
}

export async function bookingReminder(b: FullBooking, s: Settings) {
  const d = details(b, s);
  await sendSms(
    b.client.phone,
    `Reminder: ${d.when} at ${s.salonName} with ${d.who}. Can't make it? ${manageLink(b)}`,
  );
  await sendEmail(
    b.client.email,
    `Reminder: your appointment ${d.when}`,
    [`Hi ${d.first},`, '', `See you ${d.when} with ${d.who} for ${d.what}.`, '', `Change or cancel: ${manageLink(b)}`, '', footer(s)].join('\n'),
  );
}

export async function bookingMoved(b: FullBooking, s: Settings) {
  const d = details(b, s);
  await sendSms(b.client.phone, `Your ${s.salonName} appointment has moved to ${d.when} with ${d.who}. Ref ${b.reference}.`);
  await sendEmail(
    b.client.email,
    `New time: ${d.when}`,
    [`Hi ${d.first},`, '', `Your appointment has moved to ${d.when} with ${d.who}.`, `Services: ${d.what}`, '', manageLink(b), '', footer(s)].join('\n'),
  );
}

export async function bookingCancelled(b: FullBooking, s: Settings) {
  const d = details(b, s);
  await sendSms(b.client.phone, `Your ${s.salonName} appointment on ${d.when} is cancelled. Ref ${b.reference}.`);
  await sendEmail(
    b.client.email,
    `Cancelled: ${d.when}`,
    [`Hi ${d.first},`, '', `Your appointment on ${d.when} (${d.what}) has been cancelled.`, '', footer(s)].join('\n'),
  );
}
