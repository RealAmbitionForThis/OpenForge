import { Router } from 'express';
import { User } from '../models/User.js';

const router = Router();

router.post('/', async (req, res) => {
  const { userId, total, items } = req.body;
  const user = await User.findById(userId);
  if (!user) return res.status(404).json({ error: 'no user' });

  if (user.balance >= total) {
    await User.update(userId, { balance: user.balance - total });
    return res.json({ ok: true, charged: total });
  }
  res.status(402).json({ error: 'insufficient balance' });
});

router.get('/:id', async (req, res) => {
  res.json({ id: req.params.id, status: 'unknown' });
});

router.delete('/:id', async (req, res) => {
  res.json({ ok: true });
});

export default router;
