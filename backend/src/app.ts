import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { config } from './config';
import { errorHandler } from './middleware/error';
import { accountRouter } from './routes/account';
import { adminRouter } from './routes/admin';
import { authRouter } from './routes/auth';
import { publicRouter } from './routes/public';
import { handleWebhook } from './services/paymentService';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1); // correct client IPs behind Render/Railway/Nginx
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({ origin: config.frontendUrls }));

  // Before express.json(): Stripe signs the exact bytes it sent
  app.post('/api/stripe/webhook', express.raw({ type: 'application/json', limit: '1mb' }), async (req, res) => {
    await handleWebhook(req.body, req.header('stripe-signature'));
    res.json({ received: true });
  });

  app.use(express.json({ limit: '100kb' }));

  const limiter = (windowMin: number, limit: number) =>
    rateLimit({
      windowMs: windowMin * 60_000,
      limit,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      message: { error: { code: 'too_many_requests', message: 'Too many requests. Please wait a moment and try again.' } },
    });

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api/auth', limiter(15, 20), authRouter);
  app.use('/api/account', accountRouter({ general: limiter(1, 120), codes: limiter(15, 10), checks: limiter(15, 30) }));
  app.use('/api/admin', limiter(1, 300), adminRouter);
  app.use('/api', limiter(1, 120), publicRouter(limiter(15, 20)));

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'not_found', message: 'No such endpoint' } });
  });
  app.use(errorHandler);
  return app;
}
