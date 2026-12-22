import express from 'express';

const router = express.Router();
const ML_SERVICE_URL = (process.env.ML_SERVICE_URL || 'http://localhost:8000').replace(/\/$/, '');

router.post('/optimize', async (req, res) => {
  try {
    const response = await fetch(`${ML_SERVICE_URL}/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(req.body),
    });

    const data = await response.json();
    return res.status(response.status).json(data);
  } catch (err) {
    return res.status(502).json({
      error: 'ML service unreachable',
      details: err.message,
    });
  }
});

export default router;
