const express = require('express');
const db = require('../db');

const router = express.Router();

async function computeShiftCashBreakdown(clientOrDb, shift) {
  const [salesRes, refundsRes] = await Promise.all([
    clientOrDb.query(
      `SELECT COALESCE(SUM(total_amount), 0)::numeric(12,2) AS cash_sales
       FROM bills
       WHERE cashier_id = $1
         AND LOWER(payment_mode) = 'cash'
         AND created_at >= $2`,
      [shift.user_id, shift.opened_at]
    ),
    clientOrDb.query(
      `SELECT COALESCE(SUM(r.refund_amount), 0)::numeric(12,2) AS cash_refunds
       FROM returns r
       JOIN bills b ON b.id = r.bill_id
       WHERE b.cashier_id = $1
         AND LOWER(b.payment_mode) = 'cash'
         AND r.created_at >= $2`,
      [shift.user_id, shift.opened_at]
    ),
  ]);

  const openingCash = Number(shift.opening_cash || 0);
  const cashSales = Number(salesRes.rows[0]?.cash_sales || 0);
  const cashRefunds = Number(refundsRes.rows[0]?.cash_refunds || 0);
  const expectedCash = Number((openingCash + cashSales - cashRefunds).toFixed(2));

  return {
    opening_cash: openingCash,
    cash_sales: cashSales,
    cash_refunds: cashRefunds,
    expected_cash: expectedCash,
  };
}

// GET /api/shifts/current?user_id=...
router.get('/current', async (req, res, next) => {
  try {
    const userId = Number(req.query.user_id);
    if (!Number.isInteger(userId)) {
      return res.status(400).json({ error: 'Valid user_id query parameter is required' });
    }

    const result = await db.query(
      `SELECT * FROM shifts
       WHERE user_id = $1 AND status = 'open'
       ORDER BY opened_at DESC
       LIMIT 1`,
      [userId]
    );

    if (result.rows.length === 0) {
      return res.json({ shift: null, breakdown: null });
    }

    const shift = result.rows[0];
    const breakdown = await computeShiftCashBreakdown(db, shift);

    res.json({
      shift: {
        ...shift,
        opening_cash: Number(shift.opening_cash || 0),
        expected_cash: breakdown.expected_cash,
      },
      breakdown,
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/shifts/open
router.post('/open', async (req, res, next) => {
  try {
    const userId = Number(req.body.user_id);
    const openingCash = Number(req.body.opening_cash);

    if (!Number.isInteger(userId)) {
      return res.status(400).json({ error: 'Valid user_id is required' });
    }
    if (!Number.isFinite(openingCash) || openingCash < 0) {
      return res.status(400).json({ error: 'opening_cash must be 0 or greater' });
    }

    const existing = await db.query(
      `SELECT * FROM shifts WHERE user_id = $1 AND status = 'open' LIMIT 1`,
      [userId]
    );

    if (existing.rows.length > 0) {
      const shift = existing.rows[0];
      const breakdown = await computeShiftCashBreakdown(db, shift);
      return res.json({
        message: 'An open shift already exists for this user',
        shift: {
          ...shift,
          opening_cash: Number(shift.opening_cash || 0),
          expected_cash: breakdown.expected_cash,
        },
        breakdown,
      });
    }

    const inserted = await db.query(
      `INSERT INTO shifts (user_id, opening_cash, expected_cash, status)
       VALUES ($1, $2, $2, 'open')
       RETURNING *`,
      [userId, openingCash]
    );

    const shift = inserted.rows[0];
    res.status(201).json({
      message: 'Shift opened successfully',
      shift: {
        ...shift,
        opening_cash: Number(shift.opening_cash || 0),
        expected_cash: Number(shift.opening_cash || 0),
      },
      breakdown: {
        opening_cash: Number(shift.opening_cash || 0),
        cash_sales: 0,
        cash_refunds: 0,
        expected_cash: Number(shift.opening_cash || 0),
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/shifts/close
router.post('/close', async (req, res, next) => {
  const shiftId = req.body.shift_id ? Number(req.body.shift_id) : null;
  const userId = req.body.user_id ? Number(req.body.user_id) : null;
  const actualCash = Number(req.body.actual_cash);

  if (!Number.isFinite(actualCash) || actualCash < 0) {
    return res.status(400).json({ error: 'actual_cash must be 0 or greater' });
  }
  if (!shiftId && !userId) {
    return res.status(400).json({ error: 'shift_id or user_id is required' });
  }

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    const findRes = shiftId
      ? await client.query(
          `SELECT * FROM shifts WHERE id = $1 AND status = 'open' FOR UPDATE`,
          [shiftId]
        )
      : await client.query(
          `SELECT * FROM shifts WHERE user_id = $1 AND status = 'open' ORDER BY opened_at DESC LIMIT 1 FOR UPDATE`,
          [userId]
        );

    if (findRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'No open shift found to close' });
    }

    const shift = findRes.rows[0];
    const breakdown = await computeShiftCashBreakdown(client, shift);
    const difference = Number((actualCash - breakdown.expected_cash).toFixed(2));

    const closedRes = await client.query(
      `UPDATE shifts
       SET expected_cash = $1,
           actual_cash = $2,
           difference = $3,
           status = 'closed',
           closed_at = CURRENT_TIMESTAMP
       WHERE id = $4
       RETURNING *`,
      [breakdown.expected_cash, actualCash, difference, shift.id]
    );

    await client.query('COMMIT');

    const closedShift = closedRes.rows[0];
    res.json({
      message: 'Shift closed successfully',
      shift: {
        ...closedShift,
        opening_cash: Number(closedShift.opening_cash || 0),
        expected_cash: Number(closedShift.expected_cash || 0),
        actual_cash: Number(closedShift.actual_cash || 0),
        difference: Number(closedShift.difference || 0),
      },
      breakdown: {
        ...breakdown,
        actual_cash: actualCash,
        difference,
      },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

module.exports = router;
