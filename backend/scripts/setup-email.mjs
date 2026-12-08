// Sets up real emails: asks for the email account, checks it, sends a test code, then saves it in .env.
// Nothing is saved unless the test code is confirmed.
import { chmodSync, readFileSync, renameSync, utimesSync, writeFileSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import { dirname, join } from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import nodemailer from 'nodemailer';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ENV = process.env.SETUP_ENV_FILE ?? join(root, '.env');

if (!process.stdin.isTTY) {
  console.error('Please run this in the Terminal app.');
  process.exit(1);
}

let hide = false;
const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
const write = rl._writeToOutput.bind(rl);
rl._writeToOutput = (s) => !hide && write(s);
rl.on('SIGINT', () => {
  console.log('\nStopped. Nothing was changed.');
  process.exit(1);
});

const ask = (question, { secret = false } = {}) =>
  new Promise((resolve) => {
    // On its own line, because readline clears the line it waits on
    if (secret) process.stdout.write(`${question}\n`);
    hide = secret;
    rl.question(secret ? '' : question, (answer) => {
      hide = false;
      if (secret) process.stdout.write('\n');
      resolve(answer.trim());
    });
  });

async function until(question, valid, help, options) {
  for (;;) {
    const answer = await ask(question, options);
    if (valid(answer)) return answer;
    console.log(`  ${help}`);
  }
}

function save(values) {
  let text = readFileSync(ENV, 'utf8');
  for (const [key, value] of Object.entries(values)) {
    const line = `${key}="${value}"`;
    const at = new RegExp(`^${key}=.*$`, 'm');
    text = at.test(text) ? text.replace(at, () => line) : `${text.replace(/\n*$/, '\n')}${line}\n`;
  }
  const next = `${ENV}.new`;
  writeFileSync(next, text, { mode: 0o600 });
  renameSync(next, ENV);
  chmodSync(ENV, 0o600);
}

const EMAIL = /^[^\s@<>"'\\,;:()]+@[^\s@<>"'\\,;:()]+\.[a-z]{2,}$/i;
const MICROSOFT = /@(outlook|hotmail|live|msn)\./i;

console.log(`
Salon Viva: set up real emails
------------------------------
Choose the email account Salon Viva sends from:

  1  Gmail    (needs an App password: https://myaccount.google.com/apppasswords)
  2  iCloud   (needs an app-specific password: https://account.apple.com)
  3  Other    (your web host, or a service such as Brevo)

Personal Outlook, Hotmail and Live addresses don't work: Microsoft no longer allows this.

IMPORTANT: this also turns on real emails for booking confirmations, changes,
cancellations and reminders. Press ctrl+c to stop; nothing changes until the end.
`);

try {
  const choice = await until('Type 1, 2 or 3: ', (v) => /^[123]$/.test(v), 'Type 1, 2 or 3.');
  let host = { 1: 'smtp.gmail.com', 2: 'smtp.mail.me.com' }[choice];
  let port = { 1: 465, 2: 587 }[choice];
  if (!host) {
    host = await until('Mail server (SMTP), e.g. smtp.example.com: ', (v) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(v), 'Enter only the server name.');
    port = Number(await until('Port (587 or 465): ', (v) => ['587', '465', '2525'].includes(v), 'Type 587, 465 or 2525.'));
  }

  let url, transport, user;
  for (;;) {
    user = await until(choice === '3' ? 'User name: ' : 'Email address: ', (v) => (choice === '3' ? v.length > 0 && !/\s/.test(v) : EMAIL.test(v)), 'Please check it and try again.');
    let password = await until('Password (hidden while you paste): ', (v) => v.length > 0, 'Enter the password.', { secret: true });
    if (choice !== '3') password = password.replace(/\s/g, ''); // app passwords are shown in groups
    url = `${port === 465 ? 'smtps' : 'smtp'}://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}${port === 465 ? '' : '?requireTLS=true'}`;
    transport = nodemailer.createTransport({ url, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 });
    try {
      await transport.verify();
      console.log('  OK: the email account accepted this.');
      break;
    } catch (err) {
      if (err.code !== 'EAUTH') throw new Error(`could not reach ${host}:${port} (${err.code ?? 'unknown'})`);
      console.log(`  The email account did not accept this.${choice === '3' ? '' : ' Use an app password, not your normal password.'}`);
    }
  }

  const sender =
    choice !== '3' || (EMAIL.test(user) && !/smtp/i.test(user))
      ? user
      : await until('Send emails from this address: ', (v) => EMAIL.test(v) && !MICROSOFT.test(v), 'Enter an email address your mail service allows you to send from.');
  const from = `Salon Viva <${sender}>`;

  const to = await until('\nSend a test code to this email address: ', (v) => EMAIL.test(v), 'Enter an email address.');
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  try {
    await transport.sendMail({ from, to, subject: `${code} is your Salon Viva test code`, text: `Your test code is ${code}` });
  } catch (err) {
    console.log(`  The email was not sent. The mail server answered: ${err.response ?? err.code ?? 'unknown'}`);
    console.log('\nNothing was saved. Fix this and run the setup again.');
    process.exit(1);
  }
  console.log('  Sent. Look in the spam folder too.');
  let right = false;
  for (let i = 0; i < 3 && !right; i++) {
    const typed = await ask('Type the 6-digit code from the email (or press enter if nothing came): ');
    if (!typed) break;
    right = typed.replace(/\s/g, '') === code;
    if (!right) console.log('  That is not the code.');
  }
  if (!right) {
    console.log('\nNothing was saved, because the test code was not confirmed.');
    process.exit(1);
  }

  if ((await ask('\nIt works. Turn on real emails for Salon Viva now? Type yes: ')).toLowerCase() !== 'yes') {
    console.log('Nothing was saved.');
    process.exit(1);
  }
  save({ SMTP_URL: url, MAIL_FROM: from });
  // The running backend restarts when this file changes, and reads the new settings
  if (!process.env.SETUP_ENV_FILE) utimesSync(join(root, 'src/server.ts'), new Date(), new Date());
  console.log('\nDone. Sign-in codes are now sent by email.');
  process.exit(0);
} catch (err) {
  console.error(`\nSomething went wrong: ${err instanceof Error ? err.message : err}\nNothing was saved. Check the details and run the setup again.`);
  process.exit(1);
}
