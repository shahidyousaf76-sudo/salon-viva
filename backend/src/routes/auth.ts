import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../db';
import { AppError } from '../lib/errors';
import { requireAuth, signToken } from '../middleware/auth';
import { loginBody } from '../schemas';

// Compared against when the email doesn't exist, so a wrong email takes as long as a wrong password
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

export const authRouter = Router();

authRouter.post('/login', async (req, res) => {
  const { email, password } = loginBody.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email }, include: { stylist: { select: { name: true } } } });
  const ok = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) throw new AppError(401, 'bad_login', 'Wrong email or password');

  const authUser = { id: user.id, email: user.email, role: user.role, stylistId: user.stylistId };
  res.json({ token: signToken(authUser), user: { ...authUser, name: user.stylist?.name ?? 'Owner' } });
});

authRouter.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

authRouter.post('/change-password', requireAuth, async (req, res) => {
  const body = z
    .object({ currentPassword: z.string().min(1), newPassword: z.string().min(10, 'Use at least 10 characters') })
    .parse(req.body);
  const user = await prisma.user.findUniqueOrThrow({ where: { id: req.user!.id } });
  if (!(await bcrypt.compare(body.currentPassword, user.passwordHash))) {
    throw new AppError(400, 'bad_password', 'Your current password is wrong');
  }
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(body.newPassword, 12) } });
  res.json({ ok: true });
});
