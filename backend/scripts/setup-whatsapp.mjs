// Sets up WhatsApp codes: asks for the Twilio details, checks them, sends a test code, then saves them in .env.
// Nothing is saved unless Twilio accepts the details.
import { chmodSync, readFileSync, renameSync, utimesSync, writeFileSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import { dirname, join } from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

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

async function twilio(sid, token, path, form) {
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}${path}`, {
    method: form ? 'POST' : 'GET',
    headers: { Authorization: 'Basic ' + Buffer.from(`${sid}:${token}`).toString('base64') },
    body: form && new URLSearchParams(form),
    signal: AbortSignal.timeout(15_000),
  });
  return { ok: res.ok, status: res.status, body: await res.json().catch(() => ({})) };
}

function danish(input) {
  const digits = input.replace(/[^\d+]/g, '').replace(/^00/, '+');
  const full = digits.startsWith('+') ? digits : `+45${digits}`;
  return /^\+45\d{8}$/.test(full) || /^\+(?!45)\d{8,15}$/.test(full) ? full : null;
}

function save(values) {
  let text = readFileSync(ENV, 'utf8');
  for (const [key, value] of Object.entries(values)) {
    const line = `${key}=${value}`;
    const at = new RegExp(`^${key}=.*$`, 'm');
    text = at.test(text) ? text.replace(at, () => line) : `${text.replace(/\n*$/, '\n')}${line}\n`;
  }
  const next = `${ENV}.new`;
  writeFileSync(next, text, { mode: 0o600 });
  renameSync(next, ENV);
  chmodSync(ENV, 0o600);
}

console.log(`
Salon Viva: set up WhatsApp codes
---------------------------------
You need a Twilio account: https://www.twilio.com/try-twilio
with a WhatsApp sender and an approved authentication template.
Find the Account SID and Auth Token on https://console.twilio.com

Twilio charges for each message. Press ctrl+c to stop; nothing changes until the end.
`);

try {
  let sid, token;
  for (;;) {
    sid = await until('Account SID (starts with AC): ', (v) => /^AC[0-9a-f]{32}$/i.test(v), 'It should be AC followed by 32 letters and numbers.');
    token = await until('Auth Token (hidden while you paste): ', (v) => /^[0-9a-f]{32}$/i.test(v), 'It should be 32 letters and numbers.', { secret: true });
    const account = await twilio(sid, token, '.json');
    if (account.ok && account.body.status === 'active') {
      console.log('  OK: Twilio accepted these details.');
      if (account.body.type === 'Trial') console.log('  This is a trial account: it has limits on who you can message. Upgrade before real customers use it.');
      break;
    }
    console.log(account.status === 401 ? '  Twilio did not accept these. Please try again.' : `  Twilio answered: ${account.body.message ?? account.body.status ?? account.status}`);
  }

  const sender = (
    await until('\nWhatsApp sender in Twilio, e.g. +4512345678: ', (v) => /^\+\d{8,15}$/.test(v.replace(/^whatsapp:/, '').replace(/ /g, '')), 'Enter the number, starting with +.')
  ).replace(/^whatsapp:/, '').replace(/ /g, '');
  const content = await until('Content SID of the code template (starts with HX): ', (v) => /^HX[0-9a-f]{32}$/i.test(v), 'It should be HX followed by 32 letters and numbers.');

  console.log('\nNow a test code to your own WhatsApp (Twilio charges for it).');
  const to = danish(await until('Your WhatsApp number: ', (v) => danish(v), 'Enter a mobile number, e.g. 20 12 34 56.'));
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const sent = await twilio(sid, token, '/Messages.json', { To: `whatsapp:${to}`, From: `whatsapp:${sender}`, ContentSid: content, ContentVariables: JSON.stringify({ 1: code }) });
  if (!sent.ok) {
    console.log(`  The message was not sent. Twilio answered: ${sent.body.message ?? sent.status}${sent.body.code ? ` (code ${sent.body.code})` : ''}`);
    console.log('\nNothing was saved. Fix this in Twilio and run the setup again.');
    process.exit(1);
  }
  console.log('  Sent. It can take a minute to arrive.');
  let right = false;
  for (let i = 0; i < 3 && !right; i++) {
    const typed = await ask('Type the 6-digit code from WhatsApp (or press enter if nothing came): ');
    if (!typed) break;
    right = typed.replace(/\s/g, '') === code;
    if (!right) console.log('  That is not the code.');
  }
  if (!right) {
    console.log('\nNothing was saved, because the test code was not confirmed. Check Twilio\'s message log and run the setup again.');
    process.exit(1);
  }

  if ((await ask('\nIt works. Turn on WhatsApp codes for Salon Viva now? Type yes: ')).toLowerCase() !== 'yes') {
    console.log('Nothing was saved.');
    process.exit(1);
  }
  save({ TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_WHATSAPP_FROM: sender, TWILIO_WHATSAPP_CONTENT_SID: content });
  // The running backend restarts when this file changes, and reads the new settings
  if (!process.env.SETUP_ENV_FILE) utimesSync(join(root, 'src/server.ts'), new Date(), new Date());
  console.log('\nDone. Codes are now sent by WhatsApp.');
  process.exit(0);
} catch (err) {
  console.error(`\nSomething went wrong: ${err instanceof Error ? err.message : err}\nCheck your internet connection and run the setup again.`);
  process.exit(1);
}
