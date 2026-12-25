const express = require('express');
const db = require('../db');

const router = express.Router();

// GET /api/dashboard/summary?date=YYYY-MM-DD
router.get('/summary', async (req, res, next) => {
  try {
    const dateParam = req.query.date || null;
    const dateFilterSql = dateParam ? '$1::date' : 'CURRENT_DATE';
    const params = dateParam ? [dateParam] : [];

    const [
      totalsRes,
      prevTotalsRes,
      paymentRes,
      topSellingRes,
      lowStockRes,
      categorySalesRes,
      weeklyTrendRes,
      stockTotalsRes,
      expensesRes,
    ] = await Promise.all([
      db.query(
        `SELECT
          ${dateFilterSql}::text AS date,
          COUNT(*)::int AS total_bills,
          COALESCE(SUM(total_amount), 0)::numeric(12,2) AS total_sales,
          COALESCE(SUM(total_profit), 0)::numeric(12,2) AS net_profit,
          COALESCE(SUM(bill_discount), 0)::numeric(12,2) AS total_bill_discounts
        FROM bills
        WHERE bill_date = ${dateFilterSql}`,
        params
      ),
      db.query(
        `SELECT
          COUNT(*)::int AS total_bills,
          COALESCE(SUM(total_amount), 0)::numeric(12,2) AS total_sales,
          COALESCE(SUM(total_profit), 0)::numeric(12,2) AS net_profit
        FROM bills
        WHERE bill_date = (${dateFilterSql} - INTERVAL '1 day')::date`,
        params
      ),
      db.query(
        `SELECT
          payment_mode,
          COUNT(*)::int AS bill_count,
          COALESCE(SUM(total_amount), 0)::numeric(12,2) AS total_amount
        FROM bills
        WHERE bill_date = ${dateFilterSql}
        GROUP BY payment_mode
        ORDER BY total_amount DESC`,
        params
      ),
      db.query(
        `SELECT
          bi.product_id,
          bi.product_name,
          SUM(bi.quantity)::numeric(12,3) AS total_qty_sold,
          SUM(bi.line_total)::numeric(12,2) AS total_revenue
        FROM bill_items bi
        JOIN bills b ON b.id = bi.bill_id
        WHERE b.bill_date = ${dateFilterSql}
        GROUP BY bi.product_id, bi.product_name
        ORDER BY total_qty_sold DESC
        LIMIT 10`,
        params
      ),
      db.query(
        `SELECT
          id, barcode, name, category, unit, stock_qty, low_stock_alert, image_url
        FROM products
        WHERE stock_qty <= low_stock_alert
        ORDER BY stock_qty ASC, name ASC`
      ),
      // Category sales grouped into Groceries, Dairy, Fresh across 7 days ending on selected date
      db.query(
        `WITH days AS (
          SELECT generate_series(
            (${dateFilterSql} - INTERVAL '6 days')::date,
            ${dateFilterSql}::date,
            INTERVAL '1 day'
          )::date AS day
        ),
        categorized AS (
          SELECT
            b.bill_date AS day,
            CASE
              WHEN LOWER(COALESCE(p.category, '')) LIKE '%dairy%' THEN 'Dairy'
              WHEN LOWER(COALESCE(p.category, '')) LIKE '%produce%'
                OR LOWER(COALESCE(p.category, '')) LIKE '%fruit%'
                OR LOWER(COALESCE(p.category, '')) LIKE '%veg%' THEN 'Fresh'
              ELSE 'Groceries'
            END AS group_name,
            bi.line_total
          FROM bill_items bi
          JOIN bills b ON b.id = bi.bill_id
          LEFT JOIN products p ON p.id = bi.product_id
          WHERE b.bill_date BETWEEN (${dateFilterSql} - INTERVAL '6 days')::date AND ${dateFilterSql}::date
        )
        SELECT
          d.day::text AS date,
          TO_CHAR(d.day, 'Dy') AS day_label,
          COALESCE(SUM(CASE WHEN c.group_name = 'Groceries' THEN c.line_total ELSE 0 END), 0)::numeric(12,2) AS groceries,
          COALESCE(SUM(CASE WHEN c.group_name = 'Dairy' THEN c.line_total ELSE 0 END), 0)::numeric(12,2) AS dairy,
          COALESCE(SUM(CASE WHEN c.group_name = 'Fresh' THEN c.line_total ELSE 0 END), 0)::numeric(12,2) AS fresh
        FROM days d
        LEFT JOIN categorized c ON c.day = d.day
        GROUP BY d.day
        ORDER BY d.day ASC`,
        params
      ),
      // Weekly sales & profit trend (7 days ending on selected date)
      db.query(
        `WITH days AS (
          SELECT generate_series(
            (${dateFilterSql} - INTERVAL '6 days')::date,
            ${dateFilterSql}::date,
            INTERVAL '1 day'
          )::date AS day
        )
        SELECT
          d.day::text AS date,
          TO_CHAR(d.day, 'Dy') AS day_label,
          COUNT(b.id)::int AS bills,
          COALESCE(SUM(b.total_amount), 0)::numeric(12,2) AS sales,
          COALESCE(SUM(b.total_profit), 0)::numeric(12,2) AS profit
        FROM days d
        LEFT JOIN bills b ON b.bill_date = d.day
        GROUP BY d.day
        ORDER BY d.day ASC`,
        params
      ),
      db.query(
        `SELECT
          COUNT(*)::int AS total_products,
          COUNT(*) FILTER (WHERE stock_qty > 0)::int AS in_stock_products
        FROM products`
      ),
      db.query(
        `SELECT COALESCE(SUM(amount), 0)::numeric(12,2) AS total_expenses
         FROM expenses
         WHERE expense_date = ${dateFilterSql}`,
        params
      ),
    ]);

    const lowStockItems = lowStockRes.rows;
    const outOfStockCount = lowStockItems.filter((p) => Number(p.stock_qty) <= 0).length;

    const prev = prevTotalsRes.rows[0] || { total_bills: 0, total_sales: 0, net_profit: 0 };
    const grossProfit = Number(totalsRes.rows[0].net_profit || 0);
    const totalExpenses = Number(expensesRes.rows[0]?.total_expenses || 0);
    const trueNetProfit = Number((grossProfit - totalExpenses).toFixed(2));

    res.json({
      date: totalsRes.rows[0].date,
      summary: {
        total_bills: totalsRes.rows[0].total_bills,
        total_sales: Number(totalsRes.rows[0].total_sales),
        net_profit: grossProfit,
        total_expenses: totalExpenses,
        true_net_profit: trueNetProfit,
        total_bill_discounts: Number(totalsRes.rows[0].total_bill_discounts),
        low_stock_count: lowStockItems.length,
        out_of_stock_count: outOfStockCount,
        total_products: stockTotalsRes.rows[0]?.total_products || 0,
        in_stock_products: stockTotalsRes.rows[0]?.in_stock_products || 0,
      },
      previous_day: {
        total_bills: prev.total_bills,
        total_sales: Number(prev.total_sales),
        net_profit: Number(prev.net_profit),
      },
      payment_breakdown: paymentRes.rows.map((r) => ({
        payment_mode: r.payment_mode,
        bill_count: r.bill_count,
        total_amount: Number(r.total_amount),
      })),
      top_selling_items: topSellingRes.rows.map((r) => ({
        product_id: r.product_id,
        product_name: r.product_name,
        total_qty_sold: Number(r.total_qty_sold),
        total_revenue: Number(r.total_revenue),
      })),
      low_stock_items: lowStockItems,
      category_sales: categorySalesRes.rows.map((r) => ({
        date: r.date,
        day_label: r.day_label,
        Groceries: Number(r.groceries),
        Dairy: Number(r.dairy),
        Fresh: Number(r.fresh),
      })),
      weekly_trend: weeklyTrendRes.rows.map((r) => ({
        date: r.date,
        day_label: r.day_label,
        bills: r.bills,
        sales: Number(r.sales),
        profit: Number(r.profit),
      })),
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
