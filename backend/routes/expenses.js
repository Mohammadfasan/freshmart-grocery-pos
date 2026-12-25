const express = require('express');
const db = require('../db');

const router = express.Router();

// GET /api/expenses?date=YYYY-MM-DD
router.get('/', async (req, res, next) => {
  try {
    const { date, all } = req.query;
    const params = [];
    let whereClause = '';

    if (date) {
      params.push(date);
      whereClause = 'WHERE expense_date = $1::date';
    } else if (all !== 'true') {
      whereClause = 'WHERE expense_date = CURRENT_DATE';
    }

    const result = await db.query(
      `SELECT id, title, category, amount, expense_date::text AS expense_date, created_at
       FROM expenses
       ${whereClause}
       ORDER BY created_at DESC, id DESC`,
      params
    );

    res.json(
      result.rows.map((r) => ({
        ...r,
        amount: Number(r.amount || 0),
      }))
    );
  } catch (err) {
    next(err);
  }
});

// POST /api/expenses
router.post('/', async (req, res, next) => {
  try {
    const { title, category = 'General', amount, expense_date } = req.body;
    const amt = Number(amount);

    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: 'Expense title is required' });
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      return res.status(400).json({ error: 'Expense amount must be greater than 0' });
    }

    const result = await db.query(
      `INSERT INTO expenses (title, category, amount, expense_date)
       VALUES ($1, $2, $3, COALESCE($4::date, CURRENT_DATE))
       RETURNING id, title, category, amount, expense_date::text AS expense_date, created_at`,
      [
        String(title).trim(),
        category ? String(category).trim() : 'General',
        amt,
        expense_date || null,
      ]
    );

    res.status(201).json({
      ...result.rows[0],
      amount: Number(result.rows[0].amount || 0),
    });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/expenses/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      return res.status(400).json({ error: 'Invalid expense ID' });
    }

    const result = await db.query('DELETE FROM expenses WHERE id = $1 RETURNING id, title', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Expense not found' });
    }

    res.json({ message: 'Expense deleted', expense: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
