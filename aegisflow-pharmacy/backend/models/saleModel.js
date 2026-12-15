import pool, { query } from '../config/db.js';
import AppError from '../utils/AppError.js';
import { getCustomerBalance } from './customerModel.js';

const roundMoney = (value) => Math.round(value * 100) / 100;

export const createSale = async (input, user, { canSellControlled, canOverrideDiscount }) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const settingsResult = await client.query(
      'SELECT vat_rate, etims_enabled, max_cashier_discount_percent FROM settings WHERE id = 1'
    );
    const settings = settingsResult.rows[0];

    let creditLimit = 0;
    if (input.customerId) {
      const customer = await client.query(
        'SELECT is_active, credit_limit FROM customers WHERE id = $1 FOR UPDATE',
        [input.customerId]
      );
      if (customer.rowCount === 0) {
        throw new AppError('Customer not found.', 404);
      }
      if (!customer.rows[0].is_active) {
        throw new AppError('This customer is deactivated.', 400);
      }
      creditLimit = Number(customer.rows[0].credit_limit);
    }

    const productIds = [...new Set(input.items.map((item) => item.productId))].sort((a, b) => a - b);
    const unitIds = [...new Set(input.items.map((item) => item.unitId))];

    const productResult = await client.query(
      `SELECT id, name, is_active, requires_prescription, is_controlled
       FROM products WHERE id = ANY($1::int[])`,
      [productIds]
    );
    const unitResult = await client.query(
      `SELECT id, product_id, unit_name, base_qty, selling_price
       FROM product_units WHERE id = ANY($1::int[])`,
      [unitIds]
    );


    const batchResult = await client.query(
      `SELECT id, product_id, quantity_remaining, cost_per_base_unit
       FROM batches
       WHERE product_id = ANY($1::int[])
         AND quantity_remaining > 0
         AND expiry_date >= CURRENT_DATE
         AND is_recalled = FALSE
       ORDER BY product_id, expiry_date, id
       FOR UPDATE`,
      [productIds]
    );

    const productById = new Map(productResult.rows.map((row) => [row.id, row]));
    const unitById = new Map(unitResult.rows.map((row) => [row.id, row]));
    const stockByProduct = new Map();

    for (const batch of batchResult.rows) {
      if (!stockByProduct.has(batch.product_id)) {
        stockByProduct.set(batch.product_id, []);
      }
      stockByProduct.get(batch.product_id).push({
        id: batch.id,
        remaining: batch.quantity_remaining,
        cost: Number(batch.cost_per_base_unit),
      });
    }

    const lines = [];
    let subtotal = 0;
    let needsPrescription = false;
    let hasControlled = false;

    input.items.forEach((item, index) => {
      const number = index + 1;
      const product = productById.get(item.productId);
      const unit = unitById.get(item.unitId);

      if (!product) {
        throw new AppError(`Line ${number}: product not found.`, 404);
      }
      if (!product.is_active) {
        throw new AppError(`Line ${number}: ${product.name} is deactivated.`, 400);
      }
      if (!unit || unit.product_id !== product.id) {
        throw new AppError(`Line ${number}: that unit does not belong to ${product.name}.`, 400);
      }

      if (product.is_controlled) {
        hasControlled = true;
      }
      if (product.requires_prescription || product.is_controlled) {
        needsPrescription = true;
      }

      const baseQuantity = item.quantity * unit.base_qty;
      const stock = stockByProduct.get(product.id) || [];
      const available = stock.reduce((sum, batch) => sum + batch.remaining, 0);

      if (available < baseQuantity) {
        throw new AppError(
          `Line ${number}: ${product.name} has only ${available} sellable in the smallest unit, but ${baseQuantity} is needed.`,
          400
        );
      }

      let left = baseQuantity;
      let costTotal = 0;
      const allocations = [];

      for (const batch of stock) {
        if (left === 0) {
          break;
        }
        const take = Math.min(batch.remaining, left);
        batch.remaining -= take;
        left -= take;
        costTotal += take * batch.cost;
        allocations.push({ batchId: batch.id, baseQuantity: take, cost: batch.cost });
      }

      const unitPrice = Number(unit.selling_price);
      const lineTotal = roundMoney(item.quantity * unitPrice);
      subtotal += lineTotal;

      lines.push({
        productId: product.id,
        productName: product.name,
        isControlled: product.is_controlled,
        unitName: unit.unit_name,
        quantity: item.quantity,
        baseQuantity,
        unitPrice,
        lineTotal,
        costTotal: roundMoney(costTotal),
        allocations,
      });
    });

    if (hasControlled && !canSellControlled) {
      throw new AppError('Only a pharmacist or admin can sell controlled drugs.', 403);
    }

    if (needsPrescription && !input.prescription) {
      throw new AppError(
        'This sale has prescription-only or controlled items. Send the patient and prescriber details.',
        400
      );
    }

    subtotal = roundMoney(subtotal);

    let discount = 0;
    if (input.discount) {
      discount =
        input.discount.type === 'percent'
          ? roundMoney((subtotal * input.discount.value) / 100)
          : roundMoney(input.discount.value);
    }

    if (discount > subtotal) {
      throw new AppError('The discount cannot be more than the subtotal.', 400);
    }

    if (discount > 0 && !canOverrideDiscount) {
      const limit = Number(settings.max_cashier_discount_percent);
      if ((discount / subtotal) * 100 > limit) {
        throw new AppError(
          `Cashiers can give a discount of ${limit}% at most. Ask a pharmacist or admin.`,
          403
        );
      }
    }

    const total = roundMoney(subtotal - discount);
    if (total <= 0) {
      throw new AppError('The sale total must be above 0.', 400);
    }

    const paidSum = roundMoney(input.payments.reduce((sum, payment) => sum + payment.amount, 0));
    const cashPaid = input.payments
      .filter((payment) => payment.method === 'cash')
      .reduce((sum, payment) => sum + payment.amount, 0);
    if (paidSum < total) {
      throw new AppError(`Payment (${paidSum}) is less than the total (${total}).`, 400);
    }

    const change = roundMoney(paidSum - total);
    if (change > cashPaid) {
      throw new AppError('Only cash can be more than the amount due.', 400);
    }

    const creditAmount = roundMoney(
      input.payments
        .filter((payment) => payment.method === 'credit')
        .reduce((sum, payment) => sum + payment.amount, 0)
    );

    if (creditAmount > 0) {
      if (!input.customerId) {
        throw new AppError('A credit sale needs a customer.', 400);
      }
      if (change > 0) {
        throw new AppError('With credit, payments must add up to exactly the total.', 400);
      }

      const balance = await getCustomerBalance(input.customerId, client);
      if (roundMoney(balance + creditAmount) > creditLimit) {
        throw new AppError(
          `Credit limit is ${creditLimit} and the customer already owes ${balance}.`,
          400
        );
      }
    }

    let changeLeft = change;
    const savedPayments = input.payments
      .map((payment) => {
        if (payment.method !== 'cash' || changeLeft <= 0) {
          return payment;
        }
        const cut = Math.min(payment.amount, changeLeft);
        changeLeft = roundMoney(changeLeft - cut);
        return { ...payment, amount: roundMoney(payment.amount - cut) };
      })
      .filter((payment) => payment.amount > 0);

    let prescriptionId = null;
    if (needsPrescription) {
      const prescription = input.prescription;
      const prescriptionResult = await client.query(
        `INSERT INTO prescriptions
           (customer_id, patient_name, patient_age, patient_phone, prescriber_name,
            prescriber_reg_no, facility, dispensed_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        [
          input.customerId,
          prescription.patientName,
          prescription.patientAge,
          prescription.patientPhone,
          prescription.prescriberName,
          prescription.prescriberRegNo,
          prescription.facility,
          user.id,
        ]
      );
      prescriptionId = prescriptionResult.rows[0].id;
    }

    const receiptResult = await client.query(
      "SELECT 'R' || LPAD(nextval('receipt_no_seq')::text, 6, '0') AS receipt_no"
    );
    const receiptNo = receiptResult.rows[0].receipt_no;

    const shiftResult = await client.query(
      "SELECT id FROM shifts WHERE user_id = $1 AND status = 'open' ORDER BY id DESC LIMIT 1",
      [user.id]
    );
    const shiftId = shiftResult.rows[0]?.id ?? null;

    const vat = Number(settings.vat_rate);
    const tax = vat > 0 ? roundMoney((total * vat) / (100 + vat)) : 0;

    const saleResult = await client.query(
      `INSERT INTO sales
         (receipt_no, customer_id, user_id, shift_id, prescription_id, status,
          subtotal, discount, tax, total, etims_status, completed_at)
       VALUES ($1, $2, $3, $4, $5, 'completed', $6, $7, $8, $9, $10, NOW())
       RETURNING id`,
      [
        receiptNo,
        input.customerId,
        user.id,
        shiftId,
        prescriptionId,
        subtotal,
        discount,
        tax,
        total,
        settings.etims_enabled ? 'pending' : 'not_required',
      ]
    );
    const saleId = saleResult.rows[0].id;

    for (const line of lines) {
      const itemResult = await client.query(
        `INSERT INTO sale_items
           (sale_id, product_id, product_name, unit_name, quantity, base_quantity,
            unit_price, discount, line_total, cost_total)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 0, $8, $9)
         RETURNING id`,
        [
          saleId,
          line.productId,
          line.productName,
          line.unitName,
          line.quantity,
          line.baseQuantity,
          line.unitPrice,
          line.lineTotal,
          line.costTotal,
        ]
      );
      const saleItemId = itemResult.rows[0].id;

      for (const allocation of line.allocations) {
        await client.query(
          `INSERT INTO sale_item_batches (sale_item_id, batch_id, base_quantity, cost_per_base_unit)
           VALUES ($1, $2, $3, $4)`,
          [saleItemId, allocation.batchId, allocation.baseQuantity, allocation.cost]
        );

        await client.query(
          'UPDATE batches SET quantity_remaining = quantity_remaining - $2 WHERE id = $1',
          [allocation.batchId, allocation.baseQuantity]
        );

        if (line.isControlled) {
          const balanceResult = await client.query(
            'SELECT COALESCE(SUM(quantity_remaining), 0)::int AS balance FROM batches WHERE product_id = $1',
            [line.productId]
          );

          await client.query(
            `INSERT INTO controlled_drug_register
               (product_id, batch_id, entry_type, quantity, balance_after,
                sale_item_id, prescription_id, user_id, notes)
             VALUES ($1, $2, 'dispensed', $3, $4, $5, $6, $7, $8)`,
            [
              line.productId,
              allocation.batchId,
              allocation.baseQuantity,
              balanceResult.rows[0].balance,
              saleItemId,
              prescriptionId,
              user.id,
              `Sale ${receiptNo}`,
            ]
          );
        }
      }
    }

    for (const payment of savedPayments) {
      await client.query(
        'INSERT INTO payments (sale_id, method, amount, reference) VALUES ($1, $2, $3, $4)',
        [saleId, payment.method, payment.amount, payment.reference]
      );
    }

    await client.query('COMMIT');
    return { saleId, change };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const findSaleById = async (id) => {
  const saleResult = await query(
    `SELECT s.id, s.receipt_no, s.status, s.customer_id, s.user_id,
            u.full_name AS cashier_name, s.prescription_id,
            s.subtotal, s.discount, s.tax, s.total, s.etims_status,
            s.created_at, s.completed_at
     FROM sales s
     JOIN users u ON u.id = s.user_id
     WHERE s.id = $1`,
    [id]
  );

  const sale = saleResult.rows[0];
  if (!sale) {
    return null;
  }

  const items = await query(
    `SELECT id, product_id, product_name, unit_name, quantity, base_quantity,
            unit_price, discount, line_total, cost_total
     FROM sale_items WHERE sale_id = $1 ORDER BY id`,
    [id]
  );

  const payments = await query(
    `SELECT id, method, amount, reference, status, created_at
     FROM payments WHERE sale_id = $1 ORDER BY id`,
    [id]
  );

  return { ...sale, items: items.rows, payments: payments.rows };
};

export const listSales = async ({ from, to, userId, customerId, limit, offset }) => {
  const conditions = [];
  const params = [];
  const saleDay = "(s.created_at::timestamptz AT TIME ZONE 'Africa/Nairobi')::date";

  const addCondition = (start, value) => {
    params.push(value);
    conditions.push(`${start} $${params.length}`);
  };

  if (from) addCondition(`${saleDay} >=`, from);
  if (to) addCondition(`${saleDay} <=`, to);
  if (userId) addCondition('s.user_id =', userId);
  if (customerId) addCondition('s.customer_id =', customerId);

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

  params.push(limit, offset);

  const result = await query(
    `SELECT s.id, s.receipt_no, s.status, s.customer_id, s.user_id,
            u.full_name AS cashier_name, s.subtotal, s.discount, s.total, s.created_at,
            (SELECT COUNT(*)::int FROM sale_items i WHERE i.sale_id = s.id) AS line_count
     FROM sales s
     JOIN users u ON u.id = s.user_id
     ${where}
     ORDER BY s.id DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}`,
    params
  );

  return result.rows;
};


export const voidSale = async (saleId, reason, userId) => {
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const saleResult = await client.query(
      'SELECT receipt_no, status, prescription_id FROM sales WHERE id = $1 FOR UPDATE',
      [saleId]
    );
    const sale = saleResult.rows[0];

    if (!sale) {
      throw new AppError('Sale not found.', 404);
    }
    if (sale.status !== 'completed') {
      throw new AppError(`Only a completed sale can be voided. This one is ${sale.status}.`, 400);
    }
     
        const returns = await client.query('SELECT 1 FROM sale_returns WHERE sale_id = $1 LIMIT 1', [
      saleId,
    ]);
    if (returns.rowCount > 0) {
      throw new AppError('This sale has returns, so it cannot be voided.', 400);
    } 
    
    const allocations = await client.query(
      `SELECT ib.batch_id, ib.base_quantity, ib.sale_item_id, i.product_id,
              EXISTS (
                SELECT 1 FROM controlled_drug_register r
                WHERE r.sale_item_id = i.id AND r.entry_type = 'dispensed'
              ) AS in_register
       FROM sale_item_batches ib
       JOIN sale_items i ON i.id = ib.sale_item_id
       WHERE i.sale_id = $1
       ORDER BY i.product_id, ib.batch_id`,
      [saleId]
    );


    await client.query(
      `SELECT id FROM batches WHERE id = ANY($1::int[])
       ORDER BY product_id, expiry_date, id
       FOR UPDATE`,
      [allocations.rows.map((row) => row.batch_id)]
    );

    for (const row of allocations.rows) {
      await client.query(
        'UPDATE batches SET quantity_remaining = quantity_remaining + $2 WHERE id = $1',
        [row.batch_id, row.base_quantity]
      );

      if (row.in_register) {
        const balance = await client.query(
          'SELECT COALESCE(SUM(quantity_remaining), 0)::int AS balance FROM batches WHERE product_id = $1',
          [row.product_id]
        );

        await client.query(
          `INSERT INTO controlled_drug_register
             (product_id, batch_id, entry_type, quantity, balance_after,
              sale_item_id, prescription_id, user_id, notes)
           VALUES ($1, $2, 'adjustment', $3, $4, $5, $6, $7, $8)`,
          [
            row.product_id,
            row.batch_id,
            row.base_quantity,
            balance.rows[0].balance,
            row.sale_item_id,
            sale.prescription_id,
            userId,
            `Void of sale ${sale.receipt_no}: ${reason}`,
          ]
        );
      }
    }

    const voided = await client.query(
      `UPDATE sales
       SET status = 'voided', voided_by = $2, void_reason = $3, voided_at = NOW(),
           etims_status = CASE WHEN etims_status = 'pending' THEN 'not_required' ELSE etims_status END
       WHERE id = $1
       RETURNING id, receipt_no, status, total, voided_by, void_reason, voided_at`,
      [saleId, userId, reason]
    );

    await client.query('COMMIT');
    return voided.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};