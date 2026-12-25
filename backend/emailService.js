const nodemailer = require('nodemailer');
require('dotenv').config();

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

/**
 * Checks a product's stock level and sends an email alert to OWNER_EMAIL if:
 * - Out of Stock: stock_qty <= 0
 * - Low Stock:    stock_qty <= low_stock_alert
 */
async function sendStockAlert(product) {
  const stockQty = Number(product.stock_qty);
  const lowStockAlert = Number(product.low_stock_alert);

  let status = null;
  if (stockQty <= 0) {
    status = 'OUT_OF_STOCK';
  } else if (stockQty <= lowStockAlert) {
    status = 'LOW_STOCK';
  } else {
    return { sent: false, status: 'OK' };
  }

  if (!process.env.SMTP_USER || !process.env.SMTP_PASS || !process.env.OWNER_EMAIL) {
    console.warn('Email alert skipped: SMTP_USER, SMTP_PASS, or OWNER_EMAIL missing in .env');
    return { sent: false, status, reason: 'SMTP not configured' };
  }

  const isOut = status === 'OUT_OF_STOCK';
  const subject = isOut
    ? `[OUT OF STOCK] ${product.name} - Immediate Restock Needed`
    : `[LOW STOCK] ${product.name} (${stockQty} ${product.unit || 'pcs'} left)`;

  const badgeColor = isOut ? '#dc2626' : '#d97706';
  const badgeText = isOut ? 'OUT OF STOCK' : 'LOW STOCK ALERT';

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden;">
      <div style="background: ${badgeColor}; color: #ffffff; padding: 14px 20px;">
        <h2 style="margin: 0; font-size: 18px;">Grocery POS — ${badgeText}</h2>
      </div>
      <div style="padding: 20px; color: #111827;">
        <p style="margin-top: 0;">The following product requires attention:</p>
        <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
          <tr>
            <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; font-weight: bold;">Product</td>
            <td style="padding: 8px; border-bottom: 1px solid #e5e7eb;">${product.name}</td>
          </tr>
          <tr>
            <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; font-weight: bold;">Barcode</td>
            <td style="padding: 8px; border-bottom: 1px solid #e5e7eb;">${product.barcode || 'Loose / Weight Item'}</td>
          </tr>
          <tr>
            <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; font-weight: bold;">Category</td>
            <td style="padding: 8px; border-bottom: 1px solid #e5e7eb;">${product.category || 'N/A'}</td>
          </tr>
          <tr>
            <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; font-weight: bold;">Current Stock</td>
            <td style="padding: 8px; border-bottom: 1px solid #e5e7eb; color: ${badgeColor}; font-weight: bold;">
              ${stockQty} ${product.unit || 'pcs'}
            </td>
          </tr>
          <tr>
            <td style="padding: 8px; font-weight: bold;">Low Stock Threshold</td>
            <td style="padding: 8px;">${lowStockAlert} ${product.unit || 'pcs'}</td>
          </tr>
        </table>
        <p style="margin-bottom: 0; margin-top: 16px; font-size: 12px; color: #6b7280;">
          Sent automatically by Grocery POS Inventory Monitor.
        </p>
      </div>
    </div>
  `;

  try {
    await transporter.sendMail({
      from: `"Grocery POS Alerts" <${process.env.SMTP_USER}>`,
      to: process.env.OWNER_EMAIL,
      subject,
      html,
    });
    return { sent: true, status, product_id: product.id, product_name: product.name };
  } catch (err) {
    console.error(`Failed to send ${status} email for "${product.name}":`, err.message);
    return { sent: false, status, product_id: product.id, product_name: product.name, error: err.message };
  }
}

module.exports = {
  transporter,
  sendStockAlert,
};
