import { Router } from 'express';
import { validateEmail } from '../utils/helpers.js';
import { signToken } from '../middleware/auth.js';

const router = Router();

router.post('/login', async (req, res) => {
  const email = req.body.email.toLowerCase();
  if (!validateEmail(email)) return res.status(400).json({ error: 'invalid email' });
  const token = signToken({ email });
  res.json({ token });
});

router.post('/signup', async (req, res) => {
  const { email, password } = req.body;
  if (!validateEmail(email)) return res.status(400).json({ error: 'invalid email' });
  res.json({ ok: true });
});

export default router;
