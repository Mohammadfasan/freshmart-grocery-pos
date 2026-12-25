const express = require('express');
const db = require('../db');
const { sendStockAlert } = require('../emailService');
const { isOfferActive, toLocalDateString } = require('./products');

const router = express.Router();

// POST /api/bills
// Saves bill + bill_items inside a transaction, calculates profit, deducts stock,
// updates customer credit_balance & loyalty_points, and triggers Gmail alerts
router.post('/', async (req, res, next) => {
  const {
    cashier_id = null,
    customer_id = null,
    payment_mode,
    bill_discount = 0,
    credit_amount = 0,
    items,
  } = req.body;

  if (!payment_mode) {
    return res.status(400).json({ error: 'payment_mode is required (e.g., cash, card, qr, credit)' });
  }
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'items must be a non-empty array' });
  }

  const normalizedMode = String(payment_mode).toLowerCase();
  const parsedCustomerId =
    customer_id !== null && customer_id !== '' && customer_id !== undefined
      ? Number(customer_id)
      : null;
  const requestedPartialCredit = Math.max(0, Number(credit_amount) || 0);

  if ((normalizedMode === 'credit' || requestedPartialCredit > 0) && !Number.isInteger(parsedCustomerId)) {
    return res.status(400).json({
      error: 'A customer must be selected for Credit / Udhaar or partial credit bills',
    });
  }

  const billDiscountNum = Math.max(0, Number(bill_discount) || 0);
  const client = await db.pool.connect();

  try {
    await client.query('BEGIN');

    const todayStr = toLocalDateString(new Date());
    const processedItems = [];
    const updatedProducts = [];

    let subtotal = 0;
    let totalLineAmount = 0;
    let totalCost = 0;

    for (const item of items) {
      const productId = Number(item.product_id);
      const quantity = Number(item.quantity);

      if (!Number.isInteger(productId) || !Number.isFinite(quantity) || quantity <= 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          error: 'Each item must have a valid product_id and quantity > 0',
        });
      }

      const prodRes = await client.query('SELECT * FROM products WHERE id = $1 FOR UPDATE', [
        productId,
      ]);

      if (prodRes.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: `Product ID ${productId} not found` });
      }

      const product = prodRes.rows[0];
      const currentStock = Number(product.stock_qty);

      if (currentStock < quantity) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          error: `Insufficient stock for "${product.name}". Available: ${currentStock} ${product.unit}`,
        });
      }

      const unitPrice = Number(product.selling_price);
      const costPrice = Number(product.cost_price);
      const grossLine = unitPrice * quantity;

      let itemDiscount = 0;
      if (item.item_discount !== undefined && item.item_discount !== null) {
        itemDiscount = Math.max(0, Number(item.item_discount));
      } else if (isOfferActive(product, todayStr)) {
        const discountVal = Number(product.discount_value || 0);
        if (product.discount_type === 'percent') {
          itemDiscount = (grossLine * discountVal) / 100;
        } else if (product.discount_type === 'fixed') {
          itemDiscount = discountVal * quantity;
        }
      }

      itemDiscount = Math.min(grossLine, Number(itemDiscount.toFixed(2)));
      const lineTotal = Number((grossLine - itemDiscount).toFixed(2));

      subtotal += grossLine;
      totalLineAmount += lineTotal;
      totalCost += costPrice * quantity;

      // Deduct stock_qty
      const updatedProdRes = await client.query(
        'UPDATE products SET stock_qty = stock_qty - $1 WHERE id = $2 RETURNING *',
        [quantity, productId]
      );
      updatedProducts.push(updatedProdRes.rows[0]);

      processedItems.push({
        product_id: productId,
        product_name: product.name,
        quantity,
        unit_price: Number(unitPrice.toFixed(2)),
        item_discount: itemDiscount,
        line_total: lineTotal,
      });
    }

    subtotal = Number(subtotal.toFixed(2));
    const totalAmount = Number(Math.max(0, totalLineAmount - billDiscountNum).toFixed(2));
    const totalProfit = Number((totalAmount - totalCost).toFixed(2));

    // Generate unique bill_number: BILL-YYYYMMDD-XXXX
    const dateCompact = todayStr.replace(/-/g, '');
    const countRes = await client.query(
      'SELECT COUNT(*)::int AS cnt FROM bills WHERE bill_date = CURRENT_DATE'
    );
    const nextSeq = String(countRes.rows[0].cnt + 1).padStart(4, '0');
    const billNumber = `BILL-${dateCompact}-${nextSeq}`;

    const billRes = await client.query(
      `INSERT INTO bills (
        bill_number, cashier_id, customer_id, subtotal, bill_discount, total_amount, total_profit, payment_mode, bill_date
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CURRENT_DATE)
      RETURNING *`,
      [
        billNumber,
        cashier_id,
        parsedCustomerId,
        subtotal,
        billDiscountNum,
        totalAmount,
        totalProfit,
        normalizedMode,
      ]
    );

    const savedBill = billRes.rows[0];
    const savedItems = [];

    for (const pi of processedItems) {
      const itemRes = await client.query(
        `INSERT INTO bill_items (
          bill_id, product_id, product_name, quantity, unit_price, item_discount, line_total
        ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING *`,
        [
          savedBill.id,
          pi.product_id,
          pi.product_name,
          pi.quantity,
          pi.unit_price,
          pi.item_discount,
          pi.line_total,
        ]
      );
      savedItems.push(itemRes.rows[0]);
    }

    // Update customer credit_balance & loyalty_points (1 point per Rs. 100 spent)
    let updatedCustomer = null;
    let loyaltyPointsEarned = 0;
    let creditAdded = 0;

    if (Number.isInteger(parsedCustomerId)) {
      const custLock = await client.query(
        'SELECT * FROM customers WHERE id = $1 FOR UPDATE',
        [parsedCustomerId]
      );
      if (custLock.rows.length === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: `Customer ID ${parsedCustomerId} not found` });
      }

      loyaltyPointsEarned = Math.floor(totalAmount / 100);
      if (normalizedMode === 'credit') {
        creditAdded = totalAmount;
      } else if (requestedPartialCredit > 0) {
        creditAdded = Number(Math.min(totalAmount, requestedPartialCredit).toFixed(2));
      }

      const custUpd = await client.query(
        `UPDATE customers
         SET credit_balance = credit_balance + $1,
             loyalty_points = loyalty_points + $2
         WHERE id = $3
         RETURNING *`,
        [creditAdded, loyaltyPointsEarned, parsedCustomerId]
      );
      updatedCustomer = {
        ...custUpd.rows[0],
        credit_balance: Number(custUpd.rows[0].credit_balance || 0),
        loyalty_points: Number(custUpd.rows[0].loyalty_points || 0),
      };
    }

    await client.query('COMMIT');

    // Trigger Gmail Low Stock / Out of Stock alerts after transaction commits
    const alertCandidates = updatedProducts.filter(
      (p) => Number(p.stock_qty) <= Number(p.low_stock_alert) || Number(p.stock_qty) <= 0
    );

    const alerts = await Promise.all(alertCandidates.map((p) => sendStockAlert(p)));

    res.status(201).json({
      message: 'Bill saved successfully',
      bill: savedBill,
      items: savedItems,
      customer: updatedCustomer,
      loyalty_points_earned: loyaltyPointsEarned,
      credit_added: creditAdded,
      alerts_triggered: alerts,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

// GET /api/bills?date=YYYY-MM-DD
router.get('/', async (req, res, next) => {
  try {
    const { date, all } = req.query;
    const params = [];
    let whereClause = '';

    if (date) {
      params.push(date);
      whereClause = 'WHERE b.bill_date = $1::date';
    } else if (all !== 'true') {
      whereClause = 'WHERE b.bill_date = CURRENT_DATE';
    }

    const result = await db.query(
      `SELECT
        b.*,
        u.username AS cashier_username,
        c.name AS customer_name,
        c.phone AS customer_phone,
        COALESCE(
          json_agg(
            json_build_object(
              'id', bi.id,
              'product_id', bi.product_id,
              'product_name', bi.product_name,
              'quantity', bi.quantity,
              'unit_price', bi.unit_price,
              'item_discount', bi.item_discount,
              'line_total', bi.line_total
            ) ORDER BY bi.id
          ) FILTER (WHERE bi.id IS NOT NULL),
          '[]'
        ) AS items,
        COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'id', r.id,
                'product_id', r.product_id,
                'qty', r.qty,
                'refund_amount', r.refund_amount,
                'reason', r.reason,
                'created_at', r.created_at
              ) ORDER BY r.created_at DESC
            )
            FROM returns r
            WHERE r.bill_id = b.id
          ),
          '[]'
        ) AS returns
      FROM bills b
      LEFT JOIN users u ON u.id = b.cashier_id
      LEFT JOIN customers c ON c.id = b.customer_id
      LEFT JOIN bill_items bi ON bi.bill_id = b.id
      ${whereClause}
      GROUP BY b.id, u.username, c.name, c.phone
      ORDER BY b.created_at DESC`,
      params
    );

    res.json(result.rows);
  } catch (err) {
    next(err);
  }
});

// POST /api/bills/:id/return
// Auto-adds returned qty back to products.stock_qty and logs in returns + stock_logs
router.post('/:id/return', async (req, res, next) => {
  const billId = Number(req.params.id);
  const { product_id, qty, reason = '', processed_by = 'owner' } = req.body;

  const productId = Number(product_id);
  const returnQty = Number(qty);

  if (!Number.isInteger(billId) || !Number.isInteger(productId)) {
    return res.status(400).json({ error: 'Valid bill id and product_id are required' });
  }
  if (!Number.isFinite(returnQty) || returnQty <= 0) {
    return res.status(400).json({ error: 'Return quantity must be greater than 0' });
  }

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    const billRes = await client.query('SELECT * FROM bills WHERE id = $1', [billId]);
    if (billRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Bill not found' });
    }

    const itemRes = await client.query(
      'SELECT * FROM bill_items WHERE bill_id = $1 AND product_id = $2',
      [billId, productId]
    );
    if (itemRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'This product was not found in the selected bill' });
    }

    const soldQty = itemRes.rows.reduce((sum, row) => sum + Number(row.quantity), 0);
    const soldLineTotal = itemRes.rows.reduce((sum, row) => sum + Number(row.line_total), 0);

    const prevReturnsRes = await client.query(
      'SELECT COALESCE(SUM(qty), 0) AS returned_qty FROM returns WHERE bill_id = $1 AND product_id = $2',
      [billId, productId]
    );
    const alreadyReturned = Number(prevReturnsRes.rows[0].returned_qty || 0);
    const maxReturnable = Number((soldQty - alreadyReturned).toFixed(3));

    if (returnQty > maxReturnable) {
      await client.query('ROLLBACK');
      return res.status(400).json({
        error: `Cannot return ${returnQty}. Maximum returnable quantity is ${maxReturnable}.`,
      });
    }

    const unitNetPrice = soldQty > 0 ? soldLineTotal / soldQty : 0;
    const refundAmount = Number((unitNetPrice * returnQty).toFixed(2));

    const prodRes = await client.query('SELECT * FROM products WHERE id = $1 FOR UPDATE', [
      productId,
    ]);
    if (prodRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Product not found' });
    }
    const product = prodRes.rows[0];

    // Add returned qty back to stock_qty
    const updatedProdRes = await client.query(
      'UPDATE products SET stock_qty = stock_qty + $1 WHERE id = $2 RETURNING *',
      [returnQty, productId]
    );

    // Log in returns table
    const returnInsertRes = await client.query(
      `INSERT INTO returns (bill_id, product_id, qty, refund_amount, reason)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [billId, productId, returnQty, refundAmount, reason ? String(reason).trim() : null]
    );

    // Log in stock_logs table
    await client.query(
      `INSERT INTO stock_logs (product_id, product_name, added_qty, cost_price, added_by)
       VALUES ($1, $2, $3, $4, $5)`,
      [
        productId,
        product.name,
        returnQty,
        Number(product.cost_price || 0),
        `return (${processed_by})`,
      ]
    );

    await client.query('COMMIT');

    res.status(201).json({
      message: 'Return processed and stock restored successfully',
      return_record: returnInsertRes.rows[0],
      product: updatedProdRes.rows[0],
      refund_amount: refundAmount,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
});

module.exports = router;
