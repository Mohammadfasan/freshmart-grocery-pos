const express = require('express');
const db = require('../db');

const router = express.Router();

// GET /api/customers?search=...
router.get('/', async (req, res, next) => {
  try {
    const { search } = req.query;
    const params = [];
    let whereClause = '';

    if (search && search.trim()) {
      params.push(`%${search.trim()}%`);
      whereClause = `WHERE c.name ILIKE $1 OR c.phone ILIKE $1`;
    }

    const result = await db.query(
      `SELECT
        c.*,
        COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'id', cp.id,
                'amount', cp.amount,
                'payment_mode', cp.payment_mode,
                'note', cp.note,
                'created_at', cp.created_at
              ) ORDER BY cp.created_at DESC
            )
            FROM (
              SELECT * FROM credit_payments
              WHERE customer_id = c.id
              ORDER BY created_at DESC
              LIMIT 10
            ) cp
          ),
          '[]'
        ) AS recent_payments
      FROM customers c
      ${whereClause}
      ORDER BY c.credit_balance DESC, c.name ASC`,
      params
    );

    res.json(
      result.rows.map((r) => ({
        ...r,
        credit_balance: Number(r.credit_balance || 0),
        loyalty_points: Number(r.loyalty_points || 0),
      }))
    );
  } catch (err) {
    next(err);
  }
});

// POST /api/customers
router.post('/', async (req, res, next) => {
  try {
    const { name, phone, credit_balance = 0, loyalty_points = 0 } = req.body;

    if (!name || !String(name).trim() || !phone || !String(phone).trim()) {
      return res.status(400).json({ error: 'Customer name and phone number are required' });
    }

    const result = await db.query(
      `INSERT INTO customers (name, phone, credit_balance, loyalty_points)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [
        String(name).trim(),
        String(phone).trim(),
        Math.max(0, Number(credit_balance) || 0),
        Math.max(0, Math.floor(Number(loyalty_points) || 0)),
      ]
    );

    const customer = result.rows[0];
    res.status(201).json({
      ...customer,
      credit_balance: Number(customer.credit_balance || 0),
      loyalty_points: Number(customer.loyalty_points || 0),
      recent_payments: [],
    });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'A customer with this phone number already exists' });
    }
    next(err);
  }
});

// POST /api/customers/:id/pay-credit
router.post('/:id/pay-credit', async (req, res, next) => {
  const customerId = Number(req.params.id);
  const { amount, payment_mode = 'cash', note = '' } = req.body;
  const payAmount = Number(amount);

  if (!Number.isInteger(customerId)) {
    return res.status(400).json({ error: 'Invalid customer ID' });
  }
  if (!Number.isFinite(payAmount) || payAmount <= 0) {
    return res.status(400).json({ error: 'Payment amount must be greater than 0' });
  }

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    const custRes = await client.query(
      'SELECT * FROM customers WHERE id = $1 FOR UPDATE',
      [customerId]
    );

    if (custRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Customer not found' });
    }

    const currentBalance = Number(custRes.rows[0].credit_balance || 0);
    if (payAmount > currentBalance) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        error: `Payment amount (Rs. ${payAmount.toFixed(2)}) exceeds pending balance (Rs. ${currentBalance.toFixed(2)})`,
      });
    }

    const updatedCustRes = await client.query(
      `UPDATE customers
       SET credit_balance = GREATEST(0, credit_balance - $1)
       WHERE id = $2
       RETURNING *`,
      [payAmount, customerId]
    );

    const paymentRes = await client.query(
      `INSERT INTO credit_payments (customer_id, amount, payment_mode, note)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [
        customerId,
        payAmount,
        String(payment_mode || 'cash').toLowerCase(),
        note ? String(note).trim() : null,
      ]
    );

    await client.query('COMMIT');

    const updatedCustomer = updatedCustRes.rows[0];
    res.json({
      message: 'Credit payment recorded successfully',
      customer: {
        ...updatedCustomer,
        credit_balance: Number(updatedCustomer.credit_balance || 0),
        loyalty_points: Number(updatedCustomer.loyalty_points || 0),
      },
      payment: paymentRes.rows[0],
    });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

module.exports = router;
