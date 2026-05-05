import express from 'express';
import authRouter from './routes/auth.js';
import ordersRouter from './routes/orders.js';

const app = express();
app.use(express.json());

// CORS middleware configuration
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

app.use('/auth', authRouter);
app.use('/orders', ordersRouter);

app.use((err, req, res, next) => {
  res.status(500).json({ error: err.message });
});

export default app;
