import fs from 'fs';
import { Router } from 'express';
import { db, DB_PATH } from '../db.ts';
import { type AuthedRequest, hashPassword, logAudit, requireAuth, requireRole } from '../auth.ts';

export const financeStockRouter = Router();
financeStockRouter.use(requireAuth);

// ============================================================
// 1. FACTURATION, DEVIS & PAIEMENTS
// ============================================================
financeStockRouter.get('/invoices', (req, res) => {
  const type = typeof req.query.type === 'string' ? req.query.type : '';
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  const patientId = req.query.patientId ? Number(req.query.patientId) : null;

  const invoices = db
    .prepare(
      `SELECT i.*, p.first_name, p.last_name, p.file_number, p.phone, p.cin, p.insurance_type, p.insurance_number
       FROM invoices i
       JOIN patients p ON p.id = i.patient_id
       WHERE (? = '' OR i.type = ?)
         AND (? = '' OR i.status = ?)
         AND (? IS NULL OR i.patient_id = ?)
       ORDER BY i.created_at DESC, i.id DESC`
    )
    .all(type, type, status, status, patientId, patientId) as { id: number }[];

  const itemsStmt = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ?');
  const paymentsStmt = db.prepare('SELECT * FROM payments WHERE invoice_id = ? ORDER BY paid_at DESC');

  const enriched = invoices.map((inv) => ({
    ...inv,
    items: itemsStmt.all(inv.id),
    payments: paymentsStmt.all(inv.id),
  }));

  res.json({ invoices: enriched });
});

financeStockRouter.post('/invoices', (req: AuthedRequest, res) => {
  const b = req.body ?? {};
  const patientId = Number(b.patient_id);
  const items = Array.isArray(b.items) ? b.items : [];
  if (!patientId || items.length === 0) {
    res.status(400).json({ error: 'Patient et au moins une ligne d\'acte sont requis.' });
    return;
  }

  const docType = b.type === 'quote' ? 'quote' : 'invoice';
  const discount = Math.max(0, Number(b.discount) || 0);
  const timbre = b.timbre_fiscal !== undefined ? Math.max(0, Number(b.timbre_fiscal) || 0) : docType === 'invoice' ? 1.0 : 0;

  let subtotal = 0;
  const cleanItems = items.map((it: Record<string, unknown>) => {
    const qty = Math.max(1, Number(it.quantity) || 1);
    const unitPrice = Math.max(0, Number(it.unit_price) || 0);
    const totalPrice = qty * unitPrice;
    subtotal += totalPrice;
    return {
      consultation_id: it.consultation_id ? Number(it.consultation_id) : null,
      act_code: typeof it.act_code === 'string' ? it.act_code : '',
      description: typeof it.description === 'string' ? it.description.trim() : 'Acte dentaire',
      tooth_fdi: it.tooth_fdi ? Number(it.tooth_fdi) : null,
      quantity: qty,
      unit_price: unitPrice,
      total_price: totalPrice,
    };
  });

  const totalAmount = Math.max(0, subtotal - discount + timbre);
  const initialPayment = docType === 'invoice' ? Math.min(totalAmount, Math.max(0, Number(b.initial_payment) || 0)) : 0;
  let status: string = docType === 'quote' ? 'draft' : 'unpaid';
  if (docType === 'invoice') {
    if (initialPayment >= totalAmount && totalAmount > 0) status = 'paid';
    else if (initialPayment > 0) status = 'partial';
  }

  const year = new Date().getFullYear();
  const prefix = docType === 'quote' ? 'DEV' : 'FAC';
  const seq = (
    db.prepare('SELECT COUNT(*) + 1 as c FROM invoices WHERE type = ?').get(docType) as { c: number }
  ).c;
  const docNumber = `${prefix}-${year}-${String(seq).padStart(4, '0')}`;

  const tx = db.transaction(() => {
    const invRes = db
      .prepare(
        `INSERT INTO invoices (
          number, type, patient_id, practitioner_name, status, subtotal, discount,
          timbre_fiscal, total_amount, paid_amount, due_date, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        docNumber,
        docType,
        patientId,
        b.practitioner_name || req.user?.full_name || 'Dr. Karim Ben Ali',
        status,
        subtotal,
        discount,
        timbre,
        totalAmount,
        initialPayment,
        b.due_date || '',
        (b.notes ?? '').trim()
      );
    const invoiceId = Number(invRes.lastInsertRowid);

    const itemStmt = db.prepare(
      `INSERT INTO invoice_items (invoice_id, consultation_id, act_code, description, tooth_fdi, quantity, unit_price, total_price)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const it of cleanItems) {
      itemStmt.run(
        invoiceId,
        it.consultation_id,
        it.act_code,
        it.description,
        it.tooth_fdi,
        it.quantity,
        it.unit_price,
        it.total_price
      );
    }

    if (initialPayment > 0) {
      const recSeq = (db.prepare('SELECT COUNT(*) + 1 as c FROM payments').get() as { c: number }).c;
      const recNumber = `REC-${year}-${String(recSeq).padStart(4, '0')}`;
      db.prepare(
        `INSERT INTO payments (invoice_id, patient_id, receipt_number, amount, method, reference, notes, created_by_name)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        invoiceId,
        patientId,
        recNumber,
        initialPayment,
        b.payment_method || 'Espèces',
        (b.payment_reference ?? '').trim(),
        'Paiement à la création de la facture',
        req.user?.full_name ?? 'Cabinet'
      );
    }

    return invoiceId;
  });

  const invoiceId = tx();
  const created = db
    .prepare(
      `SELECT i.*, p.first_name, p.last_name, p.file_number, p.phone, p.cin, p.insurance_type, p.insurance_number
       FROM invoices i JOIN patients p ON p.id = i.patient_id WHERE i.id = ?`
    )
    .get(invoiceId) as Record<string, unknown>;
  const createdItems = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ?').all(invoiceId);
  const createdPayments = db.prepare('SELECT * FROM payments WHERE invoice_id = ?').all(invoiceId);

  logAudit(
    req.user,
    docType === 'quote' ? 'CREATION_DEVIS' : 'CREATION_FACTURE',
    'invoice',
    invoiceId,
    `${docNumber} créée (${totalAmount.toFixed(3)} DT) pour patient #${patientId}.`
  );
  res.status(201).json({ invoice: { ...created, items: createdItems, payments: createdPayments } });
});

financeStockRouter.post('/invoices/:id/convert-to-invoice', (req: AuthedRequest, res) => {
  const quoteId = Number(req.params.id);
  const quote = db.prepare("SELECT * FROM invoices WHERE id = ? AND type = 'quote'").get(quoteId) as
    | {
        id: number;
        number: string;
        patient_id: number;
        practitioner_name: string;
        subtotal: number;
        discount: number;
        notes: string;
      }
    | undefined;
  if (!quote) {
    res.status(404).json({ error: 'Devis introuvable.' });
    return;
  }

  const items = db.prepare('SELECT * FROM invoice_items WHERE invoice_id = ?').all(quoteId) as {
    consultation_id: number | null;
    act_code: string;
    description: string;
    tooth_fdi: number | null;
    quantity: number;
    unit_price: number;
    total_price: number;
  }[];

  const settings = db.prepare('SELECT timbre_fiscal FROM clinic_settings WHERE id = 1').get() as {
    timbre_fiscal: number;
  };
  const timbre = settings?.timbre_fiscal ?? 1.0;
  const totalAmount = Math.max(0, quote.subtotal - quote.discount + timbre);
  const year = new Date().getFullYear();

  const tx = db.transaction(() => {
    db.prepare("UPDATE invoices SET status = 'accepted' WHERE id = ?").run(quoteId);
    const seq = (
      db.prepare("SELECT COUNT(*) + 1 as c FROM invoices WHERE type = 'invoice'").get() as { c: number }
    ).c;
    const invNumber = `FAC-${year}-${String(seq).padStart(4, '0')}`;
    const invRes = db
      .prepare(
        `INSERT INTO invoices (number, type, patient_id, practitioner_name, status, subtotal, discount, timbre_fiscal, total_amount, paid_amount, due_date, notes)
         VALUES (?, 'invoice', ?, ?, 'unpaid', ?, ?, ?, ?, 0, date('now', '+15 days'), ?)`
      )
      .run(
        invNumber,
        quote.patient_id,
        quote.practitioner_name,
        quote.subtotal,
        quote.discount,
        timbre,
        totalAmount,
        `Convertie depuis le devis ${quote.number}`
      );
    const newId = Number(invRes.lastInsertRowid);
    const itemStmt = db.prepare(
      `INSERT INTO invoice_items (invoice_id, consultation_id, act_code, description, tooth_fdi, quantity, unit_price, total_price)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const it of items) {
      itemStmt.run(newId, it.consultation_id, it.act_code, it.description, it.tooth_fdi, it.quantity, it.unit_price, it.total_price);
    }
    return { newId, invNumber };
  });

  const { newId, invNumber } = tx();
  logAudit(req.user, 'CONVERSION_DEVIS', 'invoice', newId, `Devis ${quote.number} converti en facture ${invNumber}.`);
  res.status(201).json({ invoiceId: newId, number: invNumber });
});

financeStockRouter.put('/invoices/:id/status', (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const { status } = req.body ?? {};
  if (!['draft', 'unpaid', 'partial', 'paid', 'cancelled', 'accepted', 'rejected'].includes(status)) {
    res.status(400).json({ error: 'Statut invalide.' });
    return;
  }
  db.prepare('UPDATE invoices SET status = ? WHERE id = ?').run(status, id);
  logAudit(req.user, 'STATUT_FACTURE', 'invoice', id, `Statut modifié vers ${status}.`);
  res.json({ ok: true });
});

financeStockRouter.post('/invoices/:id/payments', (req: AuthedRequest, res) => {
  const invoiceId = Number(req.params.id);
  const { amount, method, reference, notes, paid_at } = req.body ?? {};
  const payAmount = Number(amount);
  if (!payAmount || payAmount <= 0) {
    res.status(400).json({ error: 'Le montant du paiement doit être supérieur à 0.' });
    return;
  }

  const invoice = db.prepare("SELECT * FROM invoices WHERE id = ? AND type = 'invoice'").get(invoiceId) as
    | { id: number; number: string; patient_id: number; total_amount: number; paid_amount: number }
    | undefined;
  if (!invoice) {
    res.status(404).json({ error: 'Facture introuvable.' });
    return;
  }

  const remaining = Math.max(0, invoice.total_amount - invoice.paid_amount);
  if (payAmount > remaining + 0.001) {
    res.status(400).json({ error: `Le montant dépasse le reste à payer (${remaining.toFixed(3)} DT).` });
    return;
  }

  const year = new Date().getFullYear();
  const tx = db.transaction(() => {
    const recSeq = (db.prepare('SELECT COUNT(*) + 1 as c FROM payments').get() as { c: number }).c;
    const recNumber = `REC-${year}-${String(recSeq).padStart(4, '0')}`;
    const paymentDate = paid_at || new Date().toISOString().slice(0, 19);

    const payRes = db
      .prepare(
        `INSERT INTO payments (invoice_id, patient_id, receipt_number, amount, method, reference, notes, paid_at, created_by_name)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        invoiceId,
        invoice.patient_id,
        recNumber,
        payAmount,
        method || 'Espèces',
        (reference ?? '').trim(),
        (notes ?? '').trim(),
        paymentDate,
        req.user?.full_name ?? 'Cabinet'
      );

    const newPaid = invoice.paid_amount + payAmount;
    const newStatus = newPaid >= invoice.total_amount - 0.001 ? 'paid' : 'partial';
    db.prepare('UPDATE invoices SET paid_amount = ?, status = ? WHERE id = ?').run(newPaid, newStatus, invoiceId);

    return { paymentId: Number(payRes.lastInsertRowid), recNumber, newPaid, newStatus };
  });

  const result = tx();
  const payment = db.prepare('SELECT * FROM payments WHERE id = ?').get(result.paymentId);
  logAudit(
    req.user,
    'ENCAISSEMENT',
    'payment',
    result.paymentId,
    `Reçu ${result.recNumber} : ${payAmount.toFixed(3)} DT (${method || 'Espèces'}) sur facture ${invoice.number}.`
  );
  res.status(201).json({ payment, newPaid: result.newPaid, newStatus: result.newStatus });
});

financeStockRouter.get('/payments', (_req, res) => {
  const payments = db
    .prepare(
      `SELECT py.*, i.number as invoice_number, p.first_name, p.last_name, p.file_number
       FROM payments py
       JOIN invoices i ON i.id = py.invoice_id
       JOIN patients p ON p.id = py.patient_id
       ORDER BY py.paid_at DESC, py.id DESC`
    )
    .all();

  const todayStr = new Date().toISOString().slice(0, 10);
  const monthPrefix = todayStr.slice(0, 7);
  const yearPrefix = todayStr.slice(0, 4);

  const byMethod = db
    .prepare('SELECT method, COUNT(*) as count, COALESCE(SUM(amount), 0) as total FROM payments GROUP BY method')
    .all();

  const daily = (
    db.prepare('SELECT COALESCE(SUM(amount), 0) as s FROM payments WHERE substr(paid_at, 1, 10) = ?').get(todayStr) as {
      s: number;
    }
  ).s;
  const monthly = (
    db.prepare('SELECT COALESCE(SUM(amount), 0) as s FROM payments WHERE substr(paid_at, 1, 7) = ?').get(monthPrefix) as {
      s: number;
    }
  ).s;
  const annual = (
    db.prepare('SELECT COALESCE(SUM(amount), 0) as s FROM payments WHERE substr(paid_at, 1, 4) = ?').get(yearPrefix) as {
      s: number;
    }
  ).s;

  res.json({ payments, summary: { daily, monthly, annual, byMethod } });
});

// ============================================================
// 2. GESTION DU STOCK & FOURNISSEURS
// ============================================================
financeStockRouter.get('/stock', (_req, res) => {
  const items = db
    .prepare(
      `SELECT s.*, sup.name as supplier_name
       FROM stock_items s
       LEFT JOIN suppliers sup ON sup.id = s.supplier_id
       ORDER BY s.name ASC`
    )
    .all();
  const movements = db
    .prepare(
      `SELECT m.*, s.name as item_name, s.sku, s.unit, sup.name as supplier_name
       FROM stock_movements m
       JOIN stock_items s ON s.id = m.item_id
       LEFT JOIN suppliers sup ON sup.id = m.supplier_id
       ORDER BY m.created_at DESC, m.id DESC
       LIMIT 60`
    )
    .all();
  const suppliers = db.prepare('SELECT * FROM suppliers ORDER BY name ASC').all();
  res.json({ items, movements, suppliers });
});

financeStockRouter.post('/stock/items', (req: AuthedRequest, res) => {
  const b = req.body ?? {};
  if (!b.sku?.trim() || !b.name?.trim() || !b.category?.trim()) {
    res.status(400).json({ error: 'Référence, nom et catégorie sont requis.' });
    return;
  }

  const qty = Math.max(0, Number(b.quantity) || 0);
  const tx = db.transaction(() => {
    const resItem = db
      .prepare(
        `INSERT INTO stock_items (sku, name, category, quantity, unit, min_threshold, unit_price, expiry_date, supplier_id, location, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        b.sku.trim().toUpperCase(),
        b.name.trim(),
        b.category.trim(),
        qty,
        b.unit || 'Boîte',
        Math.max(0, Number(b.min_threshold) || 5),
        Math.max(0, Number(b.unit_price) || 0),
        b.expiry_date || '',
        b.supplier_id ? Number(b.supplier_id) : null,
        (b.location ?? '').trim(),
        (b.notes ?? '').trim()
      );
    const itemId = Number(resItem.lastInsertRowid);
    if (qty > 0) {
      db.prepare(
        `INSERT INTO stock_movements (item_id, type, quantity, reason, supplier_id, user_name)
         VALUES (?, 'in', ?, 'Stock initial à la création', ?, ?)`
      ).run(itemId, qty, b.supplier_id ? Number(b.supplier_id) : null, req.user?.full_name ?? 'Cabinet');
    }
    return itemId;
  });

  const itemId = tx();
  const item = db
    .prepare('SELECT s.*, sup.name as supplier_name FROM stock_items s LEFT JOIN suppliers sup ON sup.id = s.supplier_id WHERE s.id = ?')
    .get(itemId);
  logAudit(req.user, 'CREATION_PRODUIT_STOCK', 'stock_item', itemId, `Produit ${b.sku} (${b.name}) ajouté.`);
  res.status(201).json({ item });
});

financeStockRouter.put('/stock/items/:id', (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const b = req.body ?? {};
  db.prepare(
    `UPDATE stock_items
     SET sku = ?, name = ?, category = ?, unit = ?, min_threshold = ?, unit_price = ?, expiry_date = ?, supplier_id = ?, location = ?, notes = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    b.sku.trim().toUpperCase(),
    b.name.trim(),
    b.category.trim(),
    b.unit || 'Boîte',
    Math.max(0, Number(b.min_threshold) || 0),
    Math.max(0, Number(b.unit_price) || 0),
    b.expiry_date || '',
    b.supplier_id ? Number(b.supplier_id) : null,
    (b.location ?? '').trim(),
    (b.notes ?? '').trim(),
    id
  );
  const item = db
    .prepare('SELECT s.*, sup.name as supplier_name FROM stock_items s LEFT JOIN suppliers sup ON sup.id = s.supplier_id WHERE s.id = ?')
    .get(id);
  logAudit(req.user, 'MODIFICATION_STOCK', 'stock_item', id, `Fiche produit "${b.name}" mise à jour.`);
  res.json({ item });
});

financeStockRouter.post('/stock/movements', (req: AuthedRequest, res) => {
  const { item_id, type, quantity, reason, supplier_id } = req.body ?? {};
  const itemId = Number(item_id);
  const qty = Number(quantity);
  if (!itemId || !['in', 'out', 'adjustment'].includes(type) || !Number.isFinite(qty) || qty <= 0) {
    res.status(400).json({ error: 'Produit, type de mouvement et quantité positive requis.' });
    return;
  }

  const item = db.prepare('SELECT * FROM stock_items WHERE id = ?').get(itemId) as
    | { id: number; name: string; quantity: number }
    | undefined;
  if (!item) {
    res.status(404).json({ error: 'Produit introuvable.' });
    return;
  }

  let newQty = item.quantity;
  if (type === 'in') newQty += qty;
  else if (type === 'out') {
    if (qty > item.quantity) {
      res.status(400).json({ error: `Stock insuffisant (${item.quantity} disponible).` });
      return;
    }
    newQty -= qty;
  } else {
    newQty = qty;
  }

  const tx = db.transaction(() => {
    db.prepare("UPDATE stock_items SET quantity = ?, updated_at = datetime('now') WHERE id = ?").run(newQty, itemId);
    const movRes = db
      .prepare(
        `INSERT INTO stock_movements (item_id, type, quantity, reason, supplier_id, user_name)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(
        itemId,
        type,
        qty,
        (reason ?? '').trim(),
        supplier_id ? Number(supplier_id) : null,
        req.user?.full_name ?? 'Cabinet'
      );
    return Number(movRes.lastInsertRowid);
  });

  const movId = tx();
  logAudit(
    req.user,
    'MOUVEMENT_STOCK',
    'stock_movement',
    movId,
    `${type.toUpperCase()} (${qty}) sur "${item.name}" -> nouveau stock : ${newQty}.`
  );
  res.status(201).json({ ok: true, newQuantity: newQty });
});

financeStockRouter.post('/suppliers', (req: AuthedRequest, res) => {
  const b = req.body ?? {};
  if (!b.name?.trim()) {
    res.status(400).json({ error: 'Le nom du fournisseur est requis.' });
    return;
  }
  const result = db
    .prepare('INSERT INTO suppliers (name, contact_name, phone, email, address, notes) VALUES (?, ?, ?, ?, ?, ?)')
    .run(
      b.name.trim(),
      (b.contact_name ?? '').trim(),
      (b.phone ?? '').trim(),
      (b.email ?? '').trim(),
      (b.address ?? '').trim(),
      (b.notes ?? '').trim()
    );
  const supplier = db.prepare('SELECT * FROM suppliers WHERE id = ?').get(result.lastInsertRowid);
  logAudit(req.user, 'CREATION_FOURNISSEUR', 'supplier', Number(result.lastInsertRowid), `Fournisseur "${b.name}" ajouté.`);
  res.status(201).json({ supplier });
});

// ============================================================
// 3. PARAMÈTRES, UTILISATEURS, AUDIT & SAUVEGARDES
// ============================================================
financeStockRouter.get('/settings', (_req, res) => {
  const raw = db.prepare('SELECT * FROM clinic_settings WHERE id = 1').get() as Record<string, unknown>;
  res.json({
    settings: {
      ...raw,
      working_hours: JSON.parse(String(raw.working_hours || '{}')),
      odontogram_colors: JSON.parse(String(raw.odontogram_colors || '{}')),
      stock_categories: JSON.parse(String(raw.stock_categories || '[]')),
      payment_methods: JSON.parse(String(raw.payment_methods || '[]')),
      role_permissions: JSON.parse(String(raw.role_permissions || '{}')),
    },
  });
});

financeStockRouter.put('/settings', requireRole(['admin']), (req: AuthedRequest, res) => {
  const b = req.body ?? {};
  db.prepare(
    `UPDATE clinic_settings SET
      clinic_name = ?, slogan = ?, address = ?, city = ?, phone = ?, email = ?,
      matricule_fiscal = ?, code_cnam = ?, timbre_fiscal = ?, currency = ?,
      logo_url = ?, invoice_footer = ?, working_hours = ?, odontogram_colors = ?,
      stock_categories = ?, payment_methods = ?, role_permissions = ?, updated_at = datetime('now')
     WHERE id = 1`
  ).run(
    b.clinic_name || 'Cabinet Dentaire',
    b.slogan ?? '',
    b.address ?? '',
    b.city || 'Tunis',
    b.phone ?? '',
    b.email ?? '',
    b.matricule_fiscal ?? '',
    b.code_cnam ?? '',
    Number(b.timbre_fiscal ?? 1.0),
    b.currency || 'DT',
    b.logo_url || '/src/assets/images/clinic_logo_mark_1797315488406.jpg',
    b.invoice_footer ?? '',
    JSON.stringify(b.working_hours ?? {}),
    JSON.stringify(b.odontogram_colors ?? {}),
    JSON.stringify(b.stock_categories ?? []),
    JSON.stringify(b.payment_methods ?? []),
    JSON.stringify(b.role_permissions ?? {})
  );
  logAudit(req.user, 'MODIFICATION_PARAMETRES', 'settings', '1', 'Paramètres généraux du cabinet mis à jour.');
  res.json({ ok: true });
});

financeStockRouter.get('/users', requireRole(['admin']), (_req, res) => {
  const users = db
    .prepare('SELECT id, username, full_name, email, role, specialty, phone, avatar_url, active, created_at FROM users ORDER BY id ASC')
    .all();
  res.json({ users });
});

financeStockRouter.get('/practitioners', (_req, res) => {
  const practitioners = db
    .prepare("SELECT id, full_name, role, specialty FROM users WHERE active = 1 AND role IN ('admin', 'dentist') ORDER BY id ASC")
    .all();
  res.json({ practitioners });
});

financeStockRouter.post('/users', requireRole(['admin']), (req: AuthedRequest, res) => {
  const { username, full_name, email, password, role, specialty, phone } = req.body ?? {};
  if (!username?.trim() || !full_name?.trim() || !password || password.length < 6) {
    res.status(400).json({ error: 'Identifiant, nom complet et mot de passe (min. 6 caractères) requis.' });
    return;
  }
  if (!['admin', 'dentist', 'secretary'].includes(role)) {
    res.status(400).json({ error: 'Rôle invalide.' });
    return;
  }

  const avatar =
    role === 'secretary'
      ? '/src/assets/images/assistant_avatar_tunisian_1797315490042.jpg'
      : '/src/assets/images/dentist_avatar_tunisian_1797315489204.jpg';

  try {
    const result = db
      .prepare(
        `INSERT INTO users (username, full_name, email, password_hash, role, specialty, phone, avatar_url, active)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)`
      )
      .run(
        username.trim().toLowerCase(),
        full_name.trim(),
        (email ?? '').trim(),
        hashPassword(password),
        role,
        (specialty ?? '').trim(),
        (phone ?? '').trim(),
        avatar
      );
    const user = db
      .prepare('SELECT id, username, full_name, email, role, specialty, phone, avatar_url, active, created_at FROM users WHERE id = ?')
      .get(result.lastInsertRowid);
    logAudit(req.user, 'CREATION_UTILISATEUR', 'user', Number(result.lastInsertRowid), `Compte "${username}" (${role}) créé.`);
    res.status(201).json({ user });
  } catch {
    res.status(409).json({ error: 'Cet identifiant existe déjà.' });
  }
});

financeStockRouter.put('/users/:id/toggle', requireRole(['admin']), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (req.user?.id === id) {
    res.status(400).json({ error: 'Impossible de désactiver votre propre compte actif.' });
    return;
  }
  const existing = db.prepare('SELECT active, username FROM users WHERE id = ?').get(id) as
    | { active: number; username: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Utilisateur introuvable.' });
    return;
  }
  const next = existing.active === 1 ? 0 : 1;
  db.prepare('UPDATE users SET active = ? WHERE id = ?').run(next, id);
  logAudit(req.user, 'STATUT_UTILISATEUR', 'user', id, `Compte ${existing.username} ${next === 1 ? 'activé' : 'désactivé'}.`);
  res.json({ active: next });
});

financeStockRouter.get('/audit-logs', requireRole(['admin']), (_req, res) => {
  const logs = db.prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 120').all();
  res.json({ logs });
});

financeStockRouter.get('/backup/export', requireRole(['admin']), (req: AuthedRequest, res) => {
  const payload = {
    exportedAt: new Date().toISOString(),
    version: '1.0',
    clinic_settings: db.prepare('SELECT * FROM clinic_settings').all(),
    dental_acts_catalog: db.prepare('SELECT * FROM dental_acts_catalog').all(),
    patients: db.prepare('SELECT * FROM patients').all(),
    appointments: db.prepare('SELECT * FROM appointments').all(),
    consultations: db.prepare('SELECT * FROM consultations').all(),
    odontogram_entries: db.prepare('SELECT * FROM odontogram_entries').all(),
    invoices: db.prepare('SELECT * FROM invoices').all(),
    invoice_items: db.prepare('SELECT * FROM invoice_items').all(),
    payments: db.prepare('SELECT * FROM payments').all(),
    suppliers: db.prepare('SELECT * FROM suppliers').all(),
    stock_items: db.prepare('SELECT * FROM stock_items').all(),
    stock_movements: db.prepare('SELECT * FROM stock_movements').all(),
  };
  logAudit(req.user, 'EXPORT_SAUVEGARDE', 'backup', 'json', 'Sauvegarde JSON complète téléchargée.');
  res.setHeader('Content-Disposition', `attachment; filename="dentamed-backup-${new Date().toISOString().slice(0, 10)}.json"`);
  res.json(payload);
});

financeStockRouter.get('/backup/sqlite', requireRole(['admin']), (req: AuthedRequest, res) => {
  if (!fs.existsSync(DB_PATH)) {
    res.status(404).json({ error: 'Fichier SQLite introuvable.' });
    return;
  }
  logAudit(req.user, 'EXPORT_SQLITE', 'backup', 'sqlite', 'Base SQLite téléchargée.');
  res.download(DB_PATH, `dentamed-cabinet-${new Date().toISOString().slice(0, 10)}.db`);
});

financeStockRouter.post('/backup/restore', requireRole(['admin']), (req: AuthedRequest, res) => {
  const data = req.body;
  if (!data || !Array.isArray(data.patients) || !Array.isArray(data.dental_acts_catalog)) {
    res.status(400).json({ error: 'Format de fichier de sauvegarde invalide.' });
    return;
  }

  const tx = db.transaction(() => {
    db.pragma('foreign_keys = OFF');
    db.exec(`
      DELETE FROM stock_movements;
      DELETE FROM stock_items;
      DELETE FROM suppliers;
      DELETE FROM payments;
      DELETE FROM invoice_items;
      DELETE FROM invoices;
      DELETE FROM odontogram_entries;
      DELETE FROM consultations;
      DELETE FROM appointments;
      DELETE FROM patients;
      DELETE FROM dental_acts_catalog;
    `);

    if (Array.isArray(data.clinic_settings) && data.clinic_settings.length > 0) {
      const s = data.clinic_settings[0];
      db.prepare(
        `UPDATE clinic_settings SET
          clinic_name = ?, slogan = ?, address = ?, city = ?, phone = ?, email = ?,
          matricule_fiscal = ?, code_cnam = ?, timbre_fiscal = ?, currency = ?,
          invoice_footer = ?, working_hours = ?, odontogram_colors = ?,
          stock_categories = ?, payment_methods = ?, role_permissions = ?
         WHERE id = 1`
      ).run(
        s.clinic_name ?? 'Cabinet Dentaire',
        s.slogan ?? '',
        s.address ?? '',
        s.city ?? 'Tunis',
        s.phone ?? '',
        s.email ?? '',
        s.matricule_fiscal ?? '',
        s.code_cnam ?? '',
        s.timbre_fiscal ?? 1,
        s.currency ?? 'DT',
        s.invoice_footer ?? '',
        typeof s.working_hours === 'string' ? s.working_hours : JSON.stringify(s.working_hours ?? {}),
        typeof s.odontogram_colors === 'string' ? s.odontogram_colors : JSON.stringify(s.odontogram_colors ?? {}),
        typeof s.stock_categories === 'string' ? s.stock_categories : JSON.stringify(s.stock_categories ?? []),
        typeof s.payment_methods === 'string' ? s.payment_methods : JSON.stringify(s.payment_methods ?? []),
        typeof s.role_permissions === 'string' ? s.role_permissions : JSON.stringify(s.role_permissions ?? {})
      );
    }

    const insertRows = (table: string, rows: Record<string, unknown>[]) => {
      if (!Array.isArray(rows) || rows.length === 0) return;
      const cols = Object.keys(rows[0]);
      const placeholders = cols.map(() => '?').join(', ');
      const stmt = db.prepare(`INSERT INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`);
      for (const r of rows) {
        stmt.run(...cols.map((c) => r[c] ?? null));
      }
    };

    insertRows('dental_acts_catalog', data.dental_acts_catalog);
    insertRows('patients', data.patients);
    insertRows('appointments', data.appointments);
    insertRows('consultations', data.consultations);
    insertRows('odontogram_entries', data.odontogram_entries);
    insertRows('invoices', data.invoices);
    insertRows('invoice_items', data.invoice_items);
    insertRows('payments', data.payments);
    insertRows('suppliers', data.suppliers);
    insertRows('stock_items', data.stock_items);
    insertRows('stock_movements', data.stock_movements);
    db.pragma('foreign_keys = ON');
  });

  try {
    tx();
    logAudit(req.user, 'RESTAURATION_SAUVEGARDE', 'backup', 'restore', 'Restauration complète des données effectuée.');
    res.json({ ok: true });
  } catch (err) {
    db.pragma('foreign_keys = ON');
    res.status(400).json({ error: `Échec de la restauration : ${err instanceof Error ? err.message : 'erreur inconnue'}` });
  }
});
