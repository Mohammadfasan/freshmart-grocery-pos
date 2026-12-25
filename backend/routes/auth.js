const express = require('express');
const db = require('../db');

const router = express.Router();

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { username, password, role } = req.body;

    if (!username || !password) {
      return res.status(400).json({ error: 'Username and password are required' });
    }

    const result = await db.query(
      'SELECT id, username, password, role, email, created_at FROM users WHERE username = $1',
      [String(username).trim()]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    const user = result.rows[0];

    if (user.password !== String(password)) {
      return res.status(401).json({ error: 'Invalid username or password' });
    }

    if (role && user.role !== role) {
      return res.status(403).json({ error: `Access denied for role "${role}"` });
    }

    res.json({
      message: 'Login successful',
      user: {
        id: user.id,
        username: user.username,
        role: user.role,
        email: user.email,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
