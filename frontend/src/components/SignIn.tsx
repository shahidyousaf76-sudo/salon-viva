import { Mail } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { api, oauthUrl } from '../api';
import type { Challenge, Session, SignInReturn } from '../session';
import { useLoad } from '../useLoad';

interface Props {
  /** Set when coming back from Google or Facebook */
  returned: SignInReturn | null;
  onLeave: () => void;
  onSignedIn: (session: Session) => void;
}

/** Sign up or in, always confirmed with a code sent by email or WhatsApp */
export function SignIn({ returned, onLeave, onSignedIn }: Props) {
  const [challenge, setChallenge] = useState<Challenge | null>(returned?.challenge ?? null);
  const [startWithWhatsapp, setStartWithWhatsapp] = useState(false);
  return challenge ? (
    <CodeStep challenge={challenge} onNew={setChallenge} onBack={() => {
        setStartWithWhatsapp(challenge.channel === 'whatsapp');
        setChallenge(null);
      }} onSignedIn={onSignedIn} />
  ) : (
    <MethodStep startWithWhatsapp={startWithWhatsapp} error={returned?.error} onLeave={onLeave} onChallenge={setChallenge} />
  );
}

function MethodStep({ startWithWhatsapp, error: initialError, onLeave, onChallenge }: { startWithWhatsapp: boolean; error?: string; onLeave: () => void; onChallenge: (c: Challenge) => void }) {
  const options = useLoad(api.signInOptions, 'options');
  const [byWhatsapp, setByWhatsapp] = useState(startWithWhatsapp);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState(initialError ?? null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (byWhatsapp ? phone.replace(/\D/g, '').length < 8 : !/^\S+@\S+\.\S+$/.test(email.trim())) {
      return setError(byWhatsapp ? 'Enter your WhatsApp number' : 'Enter a valid email');
    }
    setBusy(true);
    setError(null);
    try {
      onChallenge(byWhatsapp ? await api.sendWhatsappCode(phone.trim()) : await api.sendCode(email.trim()));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  const providers = [
    { id: 'google' as const, label: 'Google', Logo: GoogleLogo },
    { id: 'facebook' as const, label: 'Facebook', Logo: FacebookLogo },
  ];

  return (
    <div className="details">
      <h2>Sign up or sign in</h2>
      <p className="lead">We'll send you a code to confirm it's you. New here? Your account is made for you.</p>

      <div className="grid gap-2.5">
        {providers.map(({ id, label, Logo }) => {
          const on = options.data?.[id] ?? false;
          return (
            <button
              key={id}
              type="button"
              className="btn btn-ghost btn-block min-h-12"
              disabled={!on}
              onClick={() => {
                onLeave();
                window.location.assign(oauthUrl(id));
              }}
            >
              <Logo /> Continue with {label}
              {options.data && !on && <span className="text-sm font-normal"> (not available yet)</span>}
            </button>
          );
        })}
        <button
          type="button"
          className="btn btn-ghost btn-block min-h-12"
          disabled={busy || !(options.data?.whatsapp ?? false)}
          onClick={() => {
            setByWhatsapp(!byWhatsapp);
            setError(null);
          }}
        >
          {byWhatsapp ? <Mail size={18} strokeWidth={1.6} aria-hidden="true" /> : <WhatsappLogo />}
          {byWhatsapp ? 'Use email instead' : 'Continue with WhatsApp'}
          {options.data && !options.data.whatsapp && <span className="text-sm font-normal"> (not available yet)</span>}
        </button>
      </div>

      <div className="my-6 flex items-center gap-4 text-sm text-stone">
        <span className="h-px flex-1 bg-line" />
        or
        <span className="h-px flex-1 bg-line" />
      </div>

      <form onSubmit={submit} noValidate>
        <div className={`field ${error ? 'has-error' : ''}`}>
          {byWhatsapp ? (
            <>
              <label htmlFor="signin-phone">WhatsApp number</label>
              <input id="signin-phone" key="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="20 12 34 56" autoFocus value={phone} onChange={(e) => setPhone(e.target.value)} aria-invalid={!!error} aria-describedby={error ? 'signin-error' : undefined} />
            </>
          ) : (
            <>
              <label htmlFor="signin-email">Email</label>
              <input id="signin-email" key="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!error} aria-describedby={error ? 'signin-error' : undefined} />
            </>
          )}
          {error && (
            <p id="signin-error" className="field-error" role="alert">
              {error}
            </p>
          )}
        </div>
        <button type="submit" className="btn btn-primary btn-block min-h-12" disabled={busy}>
          {byWhatsapp ? <WhatsappLogo /> : <Mail size={18} strokeWidth={1.6} aria-hidden="true" />}
          {busy ? 'Sending code…' : byWhatsapp ? 'Send code to WhatsApp' : 'Continue with email'}
        </button>
      </form>
    </div>
  );
}

function CodeStep({ challenge, onNew, onBack, onSignedIn }: { challenge: Challenge; onNew: (c: Challenge) => void; onBack: () => void; onSignedIn: (s: Session) => void }) {
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(challenge.resendSeconds);
  const byWhatsapp = challenge.channel === 'whatsapp';

  useEffect(() => {
    setWait(challenge.resendSeconds);
    setCode('');
    const timer = setInterval(() => setWait((w) => Math.max(0, w - 1)), 1000);
    return () => clearInterval(timer);
  }, [challenge]);

  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{6}$/.test(code)) return setError(`Enter the 6 digits from the ${byWhatsapp ? 'WhatsApp message' : 'email'}`);
    void run(async () => {
      const { token, account } = await api.verifyCode(challenge.challengeId, code);
      onSignedIn({ token, ...account });
    });
  }

  return (
    <form className="details" onSubmit={submit} noValidate>
      <h2>Enter your code</h2>
      <p className="lead">
        {challenge.devCode ? 'Enter the 6-digit code for ' : 'We sent a 6-digit code to '}
        <strong>{challenge.sentTo}</strong>. It works for 10 minutes.
      </p>
      {challenge.devCode && (
        <div className="notice" role="status">
          <strong>DEMO:</strong> {byWhatsapp ? "WhatsApp isn't set up, so no message was sent." : "email isn't set up, so no email was sent."} Your code is <strong className="mono">{challenge.devCode}</strong>
        </div>
      )}
      <div className={`field ${error ? 'has-error' : ''}`}>
        <label htmlFor="code">Code</label>
        <input
          id="code"
          className="code-input"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          aria-invalid={!!error}
          aria-describedby={error ? 'code-error' : undefined}
        />
        {error && (
          <p id="code-error" className="field-error" role="alert">
            {error}
          </p>
        )}
      </div>
      <button type="submit" className="btn btn-primary btn-block min-h-12" disabled={busy}>
        {busy ? 'Checking…' : 'Verify'}
      </button>
      {byWhatsapp && !challenge.devCode && <p className="mt-4 text-sm text-stone">Nothing arrived? Check that this number uses WhatsApp, or go back and continue with email.</p>}
      <div className="mt-4 flex flex-wrap justify-between gap-3">
        <button type="button" className="cart-remove min-h-11" disabled={busy || wait > 0} onClick={() => run(async () => onNew(await api.resendCode(challenge.challengeId)))}>
          {wait > 0 ? `Send a new code in ${wait} s` : 'Send a new code'}
        </button>
        <button type="button" className="cart-remove min-h-11" onClick={onBack}>
          {byWhatsapp ? 'Use another number' : 'Use another email'}
        </button>
      </div>
    </form>
  );
}

function WhatsappLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#25D366" d="M12 1a11 11 0 0 0-9.500 16.500L1 23l5.700-1.500A11 11 0 1 0 12 1Z" />
      <path fill="#fff" d="M8.600 6.600c-.3-.6-.5-.6-.8-.6h-.7c-.3 0-.6.1-.9.4-.4.4-1.200 1.200-1.200 2.800s1.200 3.200 1.400 3.500c.2.2 2.300 3.700 5.800 5 2.900 1.100 3.500.9 4.100.8.600 0 2-.8 2.300-1.600.3-.8.3-1.500.2-1.600-.1-.2-.3-.3-.7-.4l-2.300-1.100c-.3-.1-.6-.2-.8.2l-1.100 1.300c-.2.3-.4.3-.7.1-.4-.2-1.500-.5-2.800-1.700a10 10 0 0 1-1.900-2.400c-.2-.4 0-.5.1-.7l.6-.6.300-.6c.1-.2.1-.4 0-.6Z" />
    </svg>
  );
}

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.8h3.6c2.1-2 3.3-4.8 3.3-8.2Z" />
      <path fill="#34A853" d="M12 23c3 0 5.500-1 7.300-2.700l-3.600-2.800c-1 .7-2.200 1.100-3.700 1.100-2.900 0-5.300-1.900-6.200-4.500H2.100V17A11 11 0 0 0 12 23Z" />
      <path fill="#FBBC05" d="M5.800 14.100a6.600 6.600 0 0 1 0-4.200V7.100H2.100a11 11 0 0 0 0 9.900l3.700-2.900Z" />
      <path fill="#EA4335" d="M12 5.400c1.600 0 3.100.6 4.200 1.600l3.200-3.100A11 11 0 0 0 2.100 7.100l3.700 2.800C6.700 7.300 9.100 5.400 12 5.400Z" />
    </svg>
  );
}

function FacebookLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#1877F2" d="M24 12a12 12 0 1 0-13.900 11.900v-8.400H7.100V12h3V9.400c0-3 1.800-4.700 4.500-4.700 1.300 0 2.700.2 2.700.2v3h-1.500c-1.500 0-2 .9-2 1.900V12h3.400l-.5 3.500h-2.800v8.400A12 12 0 0 0 24 12Z" />
    </svg>
  );
}
