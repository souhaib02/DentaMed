import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Router } from 'express';
import { db, UPLOADS_DIR } from '../db.ts';
import { type AuthedRequest, logAudit, requireAuth, requireRole } from '../auth.ts';

export const clinicRouter = Router();
clinicRouter.use(requireAuth);

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
]);

// ============================================================
// 1. DASHBOARD & GLOBAL SEARCH
// ============================================================
clinicRouter.get('/dashboard', (_req, res) => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const monthPrefix = todayStr.slice(0, 7);
  const yearPrefix = todayStr.slice(0, 4);

  const totalPatients = (db.prepare('SELECT COUNT(*) as c FROM patients').get() as { c: number }).c;

  const todayAppointments = db
    .prepare(
      `SELECT a.*, p.first_name, p.last_name, p.phone, p.file_number
       FROM appointments a
       JOIN patients p ON p.id = a.patient_id
       WHERE substr(a.start_time, 1, 10) = ?
       ORDER BY a.start_time ASC`
    )
    .all(todayStr);

  const upcomingAppointments = db
    .prepare(
      `SELECT a.*, p.first_name, p.last_name, p.phone, p.file_number
       FROM appointments a
       JOIN patients p ON p.id = a.patient_id
       WHERE substr(a.start_time, 1, 10) > ? AND a.status IN ('confirmed', 'pending')
       ORDER BY a.start_time ASC
       LIMIT 8`
    )
    .all(todayStr);

  const dailyRevenue = (
    db
      .prepare("SELECT COALESCE(SUM(amount), 0) as s FROM payments WHERE substr(paid_at, 1, 10) = ?")
      .get(todayStr) as { s: number }
  ).s;

  const monthlyRevenue = (
    db
      .prepare("SELECT COALESCE(SUM(amount), 0) as s FROM payments WHERE substr(paid_at, 1, 7) = ?")
      .get(monthPrefix) as { s: number }
  ).s;

  const annualRevenue = (
    db
      .prepare("SELECT COALESCE(SUM(amount), 0) as s FROM payments WHERE substr(paid_at, 1, 4) = ?")
      .get(yearPrefix) as { s: number }
  ).s;

  const unpaidSummary = db
    .prepare(
      `SELECT COUNT(*) as count, COALESCE(SUM(total_amount - paid_amount), 0) as total_due
       FROM invoices
       WHERE type = 'invoice' AND status IN ('unpaid', 'partial')`
    )
    .get() as { count: number; total_due: number };

  const completedActsCount = (
    db.prepare("SELECT COUNT(*) as c FROM consultations WHERE status = 'completed'").get() as { c: number }
  ).c;

  const monthlyActsCount = (
    db
      .prepare("SELECT COUNT(*) as c FROM consultations WHERE status = 'completed' AND substr(performed_at, 1, 7) = ?")
      .get(monthPrefix) as { c: number }
  ).c;

  const lowStockItems = db
    .prepare(
      `SELECT id, sku, name, category, quantity, unit, min_threshold, expiry_date
       FROM stock_items
       WHERE quantity <= min_threshold
       ORDER BY (quantity - min_threshold) ASC`
    )
    .all();

  const soonExpiringItems = db
    .prepare(
      `SELECT id, sku, name, quantity, unit, expiry_date
       FROM stock_items
       WHERE expiry_date != '' AND date(expiry_date) <= date('now', '+30 days')
       ORDER BY expiry_date ASC`
    )
    .all();

  // Monthly revenue chart (last 6 months)
  const revenueByMonth: { month: string; label: string; revenue: number; invoiced: number }[] = [];
  const monthNames = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc'];
  const baseDate = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(baseDate.getFullYear(), baseDate.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const rev = (
      db.prepare('SELECT COALESCE(SUM(amount), 0) as s FROM payments WHERE substr(paid_at, 1, 7) = ?').get(key) as {
        s: number;
      }
    ).s;
    const invTotal = (
      db
        .prepare("SELECT COALESCE(SUM(total_amount), 0) as s FROM invoices WHERE type = 'invoice' AND status != 'cancelled' AND substr(created_at, 1, 7) = ?")
        .get(key) as { s: number }
    ).s;
    revenueByMonth.push({
      month: key,
      label: `${monthNames[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`,
      revenue: rev,
      invoiced: invTotal,
    });
  }

  const actsByCategory = db
    .prepare(
      `SELECT COALESCE(d.category, 'Autres') as category, COUNT(*) as count, COALESCE(SUM(c.price), 0) as total
       FROM consultations c
       LEFT JOIN dental_acts_catalog d ON d.id = c.act_id
       WHERE c.status = 'completed'
       GROUP BY COALESCE(d.category, 'Autres')
       ORDER BY count DESC
       LIMIT 6`
    )
    .all();

  res.json({
    kpis: {
      totalPatients,
      todayAppointmentsCount: todayAppointments.length,
      dailyRevenue,
      monthlyRevenue,
      annualRevenue,
      unpaidCount: unpaidSummary.count,
      unpaidAmount: unpaidSummary.total_due,
      completedActsCount,
      monthlyActsCount,
      lowStockCount: lowStockItems.length,
      expiringStockCount: soonExpiringItems.length,
    },
    todayAppointments,
    upcomingAppointments,
    lowStockItems,
    soonExpiringItems,
    revenueByMonth,
    actsByCategory,
  });
});

clinicRouter.get('/search', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (q.length < 2) {
    res.json({ patients: [], appointments: [] });
    return;
  }
  const like = `%${q}%`;
  const patients = db
    .prepare(
      `SELECT id, file_number, first_name, last_name, phone, cin, insurance_type
       FROM patients
       WHERE first_name LIKE ? OR last_name LIKE ? OR phone LIKE ? OR file_number LIKE ? OR cin LIKE ?
       ORDER BY last_name ASC
       LIMIT 8`
    )
    .all(like, like, like, like, like);

  const appointments = db
    .prepare(
      `SELECT a.id, a.patient_id, a.title, a.start_time, a.status, a.type, p.first_name, p.last_name
       FROM appointments a
       JOIN patients p ON p.id = a.patient_id
       WHERE a.title LIKE ? OR p.first_name LIKE ? OR p.last_name LIKE ?
       ORDER BY a.start_time DESC
       LIMIT 8`
    )
    .all(like, like, like);

  res.json({ patients, appointments });
});

// ============================================================
// 2. PATIENTS & DOSSIERS COMPLETS
// ============================================================
clinicRouter.get('/patients', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const like = `%${q}%`;
  const rows = db
    .prepare(
      `SELECT p.*,
        COALESCE((SELECT SUM(i.total_amount - i.paid_amount) FROM invoices i WHERE i.patient_id = p.id AND i.type = 'invoice' AND i.status IN ('unpaid', 'partial')), 0) as balance_due,
        (SELECT MAX(a.start_time) FROM appointments a WHERE a.patient_id = p.id AND a.status != 'cancelled') as last_visit
       FROM patients p
       WHERE (? = '' OR p.first_name LIKE ? OR p.last_name LIKE ? OR p.phone LIKE ? OR p.file_number LIKE ? OR p.cin LIKE ?)
       ORDER BY p.id DESC`
    )
    .all(q, like, like, like, like, like);
  res.json({ patients: rows });
});

clinicRouter.get('/patients/:id', (req, res) => {
  const id = Number(req.params.id);
  const patient = db.prepare('SELECT * FROM patients WHERE id = ?').get(id);
  if (!patient) {
    res.status(404).json({ error: 'Patient introuvable.' });
    return;
  }

  const consultations = db
    .prepare('SELECT * FROM consultations WHERE patient_id = ? ORDER BY performed_at DESC, id DESC')
    .all(id);
  const appointments = db
    .prepare('SELECT * FROM appointments WHERE patient_id = ? ORDER BY start_time DESC')
    .all(id);
  const invoices = db
    .prepare('SELECT * FROM invoices WHERE patient_id = ? ORDER BY created_at DESC, id DESC')
    .all(id) as { id: number; total_amount: number; paid_amount: number; type: string; status: string }[];
  const invoiceItems = db
    .prepare(
      `SELECT ii.* FROM invoice_items ii
       JOIN invoices i ON i.id = ii.invoice_id
       WHERE i.patient_id = ?`
    )
    .all(id);
  const payments = db
    .prepare(
      `SELECT py.*, i.number as invoice_number
       FROM payments py
       JOIN invoices i ON i.id = py.invoice_id
       WHERE py.patient_id = ?
       ORDER BY py.paid_at DESC`
    )
    .all(id);
  const odontogram = db
    .prepare('SELECT * FROM odontogram_entries WHERE patient_id = ? ORDER BY created_at DESC, id DESC')
    .all(id);
  const documents = db
    .prepare('SELECT * FROM patient_documents WHERE patient_id = ? ORDER BY uploaded_at DESC, id DESC')
    .all(id);

  const totalBilled = invoices
    .filter((inv) => inv.type === 'invoice' && inv.status !== 'cancelled')
    .reduce((sum, inv) => sum + inv.total_amount, 0);
  const totalPaid = invoices
    .filter((inv) => inv.type === 'invoice' && inv.status !== 'cancelled')
    .reduce((sum, inv) => sum + inv.paid_amount, 0);

  res.json({
    patient,
    consultations,
    appointments,
    invoices,
    invoiceItems,
    payments,
    odontogram,
    documents,
    financialSummary: {
      totalBilled,
      totalPaid,
      balanceDue: Math.max(0, totalBilled - totalPaid),
    },
  });
});

clinicRouter.post('/patients', (req: AuthedRequest, res) => {
  const b = req.body ?? {};
  if (!b.first_name?.trim() || !b.last_name?.trim() || !b.phone?.trim()) {
    res.status(400).json({ error: 'Le prénom, le nom et le téléphone sont obligatoires.' });
    return;
  }

  const year = new Date().getFullYear();
  const countRow = db.prepare('SELECT COALESCE(MAX(id), 0) + 1 as next_id FROM patients').get() as {
    next_id: number;
  };
  const fileNumber = `PAT-${year}-${String(countRow.next_id).padStart(4, '0')}`;

  const result = db
    .prepare(
      `INSERT INTO patients (
        file_number, first_name, last_name, cin, birth_date, gender, phone, email,
        address, city, insurance_type, insurance_number, blood_group,
        allergies, chronic_diseases, current_treatments, medical_notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      fileNumber,
      b.first_name.trim(),
      b.last_name.trim(),
      (b.cin ?? '').trim(),
      b.birth_date ?? '',
      b.gender === 'M' ? 'M' : 'F',
      b.phone.trim(),
      (b.email ?? '').trim(),
      (b.address ?? '').trim(),
      (b.city ?? 'Tunis').trim(),
      b.insurance_type ?? 'Aucune',
      (b.insurance_number ?? '').trim(),
      (b.blood_group ?? '').trim(),
      (b.allergies ?? '').trim(),
      (b.chronic_diseases ?? '').trim(),
      (b.current_treatments ?? '').trim(),
      (b.medical_notes ?? '').trim()
    );

  const created = db.prepare('SELECT * FROM patients WHERE id = ?').get(result.lastInsertRowid);
  logAudit(
    req.user,
    'CREATION_PATIENT',
    'patient',
    Number(result.lastInsertRowid),
    `Nouveau dossier patient ${fileNumber} (${b.first_name} ${b.last_name}).`
  );
  res.status(201).json({ patient: created });
});

clinicRouter.put('/patients/:id', (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM patients WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Patient introuvable.' });
    return;
  }
  const b = req.body ?? {};
  if (!b.first_name?.trim() || !b.last_name?.trim() || !b.phone?.trim()) {
    res.status(400).json({ error: 'Le prénom, le nom et le téléphone sont obligatoires.' });
    return;
  }

  db.prepare(
    `UPDATE patients SET
      first_name = ?, last_name = ?, cin = ?, birth_date = ?, gender = ?,
      phone = ?, email = ?, address = ?, city = ?, insurance_type = ?,
      insurance_number = ?, blood_group = ?, allergies = ?, chronic_diseases = ?,
      current_treatments = ?, medical_notes = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    b.first_name.trim(),
    b.last_name.trim(),
    (b.cin ?? '').trim(),
    b.birth_date ?? '',
    b.gender === 'M' ? 'M' : 'F',
    b.phone.trim(),
    (b.email ?? '').trim(),
    (b.address ?? '').trim(),
    (b.city ?? 'Tunis').trim(),
    b.insurance_type ?? 'Aucune',
    (b.insurance_number ?? '').trim(),
    (b.blood_group ?? '').trim(),
    (b.allergies ?? '').trim(),
    (b.chronic_diseases ?? '').trim(),
    (b.current_treatments ?? '').trim(),
    (b.medical_notes ?? '').trim(),
    id
  );

  const updated = db.prepare('SELECT * FROM patients WHERE id = ?').get(id);
  logAudit(req.user, 'MODIFICATION_PATIENT', 'patient', id, `Mise à jour dossier patient ${b.first_name} ${b.last_name}.`);
  res.json({ patient: updated });
});

clinicRouter.delete('/patients/:id', requireRole(['admin']), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT first_name, last_name, file_number FROM patients WHERE id = ?').get(id) as
    | { first_name: string; last_name: string; file_number: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Patient introuvable.' });
    return;
  }
  db.prepare('DELETE FROM patients WHERE id = ?').run(id);
  logAudit(
    req.user,
    'SUPPRESSION_PATIENT',
    'patient',
    id,
    `Suppression dossier ${existing.file_number} (${existing.first_name} ${existing.last_name}).`
  );
  res.json({ ok: true });
});

// ============================================================
// 3. DOCUMENTS PATIENTS (Radios, Photos, Ordonnances, PDF)
// ============================================================
clinicRouter.post('/patients/:id/documents', (req: AuthedRequest, res) => {
  const patientId = Number(req.params.id);
  const patient = db.prepare('SELECT id FROM patients WHERE id = ?').get(patientId);
  if (!patient) {
    res.status(404).json({ error: 'Patient introuvable.' });
    return;
  }

  const { title, category, fileName, mimeType, dataBase64, notes } = req.body ?? {};
  if (typeof title !== 'string' || !title.trim() || typeof dataBase64 !== 'string' || !ALLOWED_MIME_TYPES.has(mimeType)) {
    res.status(400).json({ error: 'Document invalide ou format non autorisé (JPG, PNG, WEBP, GIF ou PDF uniquement).' });
    return;
  }

  const rawBase64 = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
  const buffer = Buffer.from(rawBase64, 'base64');
  if (buffer.length === 0 || buffer.length > 10 * 1024 * 1024) {
    res.status(400).json({ error: 'Fichier vide ou dépassant la limite de 10 Mo.' });
    return;
  }

  const extMap: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif',
    'application/pdf': '.pdf',
  };
  const storageName = `${crypto.randomUUID()}${extMap[mimeType] ?? '.bin'}`;
  const targetPath = path.resolve(UPLOADS_DIR, storageName);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ error: 'Chemin de fichier invalide.' });
    return;
  }

  fs.writeFileSync(targetPath, buffer);

  const safeOriginalName = typeof fileName === 'string' && fileName.trim() ? path.basename(fileName.trim()) : storageName;
  const result = db
    .prepare(
      `INSERT INTO patient_documents (patient_id, title, category, file_name, mime_type, file_size, storage_name, notes, uploaded_by_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      patientId,
      title.trim(),
      typeof category === 'string' && category.trim() ? category.trim() : 'Radiographie',
      safeOriginalName,
      mimeType,
      buffer.length,
      storageName,
      typeof notes === 'string' ? notes.trim() : '',
      req.user?.full_name ?? 'Praticien'
    );

  const doc = db.prepare('SELECT * FROM patient_documents WHERE id = ?').get(result.lastInsertRowid);
  logAudit(req.user, 'AJOUT_DOCUMENT', 'document', Number(result.lastInsertRowid), `Document "${title}" ajouté au patient #${patientId}.`);
  res.status(201).json({ document: doc });
});

clinicRouter.get('/documents/:docId/file', (req, res) => {
  const docId = Number(req.params.docId);
  const doc = db.prepare('SELECT * FROM patient_documents WHERE id = ?').get(docId) as
    | { storage_name: string; mime_type: string; file_name: string }
    | undefined;
  if (!doc) {
    res.status(404).json({ error: 'Document introuvable.' });
    return;
  }
  const resolved = path.resolve(UPLOADS_DIR, doc.storage_name);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Fichier absent sur le disque.' });
    return;
  }
  res.setHeader('Content-Type', doc.mime_type);
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(doc.file_name)}"`);
  fs.createReadStream(resolved).pipe(res);
});

clinicRouter.delete('/documents/:docId', requireRole(['admin', 'dentist']), (req: AuthedRequest, res) => {
  const docId = Number(req.params.docId);
  const doc = db.prepare('SELECT * FROM patient_documents WHERE id = ?').get(docId) as
    | { id: number; storage_name: string; title: string }
    | undefined;
  if (!doc) {
    res.status(404).json({ error: 'Document introuvable.' });
    return;
  }
  const resolved = path.resolve(UPLOADS_DIR, doc.storage_name);
  if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
    fs.unlinkSync(resolved);
  }
  db.prepare('DELETE FROM patient_documents WHERE id = ?').run(docId);
  logAudit(req.user, 'SUPPRESSION_DOCUMENT', 'document', docId, `Document "${doc.title}" supprimé.`);
  res.json({ ok: true });
});

// ============================================================
// 4. ODONTOGRAMME FDI INTERACTIF
// ============================================================
clinicRouter.post('/patients/:id/odontogram', requireRole(['admin', 'dentist']), (req: AuthedRequest, res) => {
  const patientId = Number(req.params.id);
  const patient = db.prepare('SELECT id FROM patients WHERE id = ?').get(patientId);
  if (!patient) {
    res.status(404).json({ error: 'Patient introuvable.' });
    return;
  }

  const { tooth_fdi, surface, condition, status, act_id, act_name, notes } = req.body ?? {};
  const toothNum = Number(tooth_fdi);
  if (!Number.isInteger(toothNum) || toothNum < 11 || toothNum > 85) {
    res.status(400).json({ error: 'Numéro de dent FDI invalide.' });
    return;
  }

  const validConditions = ['healthy', 'caries', 'filled', 'crown', 'root_canal', 'extracted', 'missing', 'implant', 'bridge', 'planned'];
  if (!validConditions.includes(condition)) {
    res.status(400).json({ error: 'État dentaire invalide.' });
    return;
  }

  const result = db
    .prepare(
      `INSERT INTO odontogram_entries (patient_id, tooth_fdi, surface, condition, status, act_id, act_name, notes, practitioner_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      patientId,
      toothNum,
      typeof surface === 'string' && surface ? surface : 'global',
      condition,
      ['diagnostic', 'planned', 'completed'].includes(status) ? status : 'diagnostic',
      act_id ? Number(act_id) : null,
      typeof act_name === 'string' ? act_name.trim() : '',
      typeof notes === 'string' ? notes.trim() : '',
      req.user?.full_name ?? 'Dr. Ben Ali'
    );

  const entry = db.prepare('SELECT * FROM odontogram_entries WHERE id = ?').get(result.lastInsertRowid);
  logAudit(
    req.user,
    'ODONTOGRAMME',
    'odontogram',
    Number(result.lastInsertRowid),
    `Dent ${toothNum} (${surface || 'global'}) -> ${condition} pour patient #${patientId}.`
  );
  res.status(201).json({ entry });
});

// ============================================================
// 5. CATALOGUE DES ACTES & CONSULTATIONS (INTERCONNECTÉ)
// ============================================================
clinicRouter.get('/acts-catalog', (_req, res) => {
  const acts = db.prepare('SELECT * FROM dental_acts_catalog ORDER BY category ASC, code ASC').all();
  res.json({ acts });
});

clinicRouter.post('/acts-catalog', requireRole(['admin', 'dentist']), (req: AuthedRequest, res) => {
  const { code, name, category, description, default_price, duration_min, color } = req.body ?? {};
  if (!code?.trim() || !name?.trim() || !category?.trim()) {
    res.status(400).json({ error: 'Code, libellé et catégorie sont requis.' });
    return;
  }
  const result = db
    .prepare(
      `INSERT INTO dental_acts_catalog (code, name, category, description, default_price, duration_min, color)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      code.trim().toUpperCase(),
      name.trim(),
      category.trim(),
      (description ?? '').trim(),
      Number(default_price) || 0,
      Number(duration_min) || 30,
      color || '#0284c7'
    );
  const act = db.prepare('SELECT * FROM dental_acts_catalog WHERE id = ?').get(result.lastInsertRowid);
  logAudit(req.user, 'CREATION_ACTE_CATALOGUE', 'dental_act', Number(result.lastInsertRowid), `Acte ${code} (${name}) ajouté.`);
  res.status(201).json({ act });
});

clinicRouter.put('/acts-catalog/:id', requireRole(['admin', 'dentist']), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const { code, name, category, description, default_price, duration_min, color, active } = req.body ?? {};
  db.prepare(
    `UPDATE dental_acts_catalog
     SET code = ?, name = ?, category = ?, description = ?, default_price = ?, duration_min = ?, color = ?, active = ?
     WHERE id = ?`
  ).run(
    code.trim().toUpperCase(),
    name.trim(),
    category.trim(),
    (description ?? '').trim(),
    Number(default_price) || 0,
    Number(duration_min) || 30,
    color || '#0284c7',
    active === 0 ? 0 : 1,
    id
  );
  const act = db.prepare('SELECT * FROM dental_acts_catalog WHERE id = ?').get(id);
  logAudit(req.user, 'MODIFICATION_ACTE_CATALOGUE', 'dental_act', id, `Acte ${code} mis à jour.`);
  res.json({ act });
});

clinicRouter.get('/consultations', (req, res) => {
  const patientId = req.query.patientId ? Number(req.query.patientId) : null;
  const rows = db
    .prepare(
      `SELECT c.*, p.first_name, p.last_name, p.file_number
       FROM consultations c
       JOIN patients p ON p.id = c.patient_id
       WHERE (? IS NULL OR c.patient_id = ?)
       ORDER BY c.performed_at DESC, c.id DESC`
    )
    .all(patientId, patientId);
  res.json({ consultations: rows });
});

clinicRouter.post('/consultations', requireRole(['admin', 'dentist']), (req: AuthedRequest, res) => {
  const b = req.body ?? {};
  const patientId = Number(b.patient_id);
  if (!patientId || !b.act_name?.trim()) {
    res.status(400).json({ error: 'Patient et acte médical requis.' });
    return;
  }

  const toothNum = b.tooth_fdi ? Number(b.tooth_fdi) : null;
  const surface = b.surface || 'global';
  const status = ['planned', 'in_progress', 'completed'].includes(b.status) ? b.status : 'completed';
  const price = Number(b.price) || 0;
  const performedAt = b.performed_at || new Date().toISOString().slice(0, 19);

  const tx = db.transaction(() => {
    const resCons = db
      .prepare(
        `INSERT INTO consultations (
          patient_id, practitioner_id, practitioner_name, appointment_id, act_id,
          act_code, act_name, tooth_fdi, surface, diagnosis, treatment_plan, notes, price, status, performed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        patientId,
        req.user?.id ?? null,
        b.practitioner_name || req.user?.full_name || 'Dr. Ben Ali',
        b.appointment_id ? Number(b.appointment_id) : null,
        b.act_id ? Number(b.act_id) : null,
        b.act_code ?? '',
        b.act_name.trim(),
        toothNum,
        surface,
        (b.diagnosis ?? '').trim(),
        (b.treatment_plan ?? '').trim(),
        (b.notes ?? '').trim(),
        price,
        status,
        performedAt
      );
    const consultationId = Number(resCons.lastInsertRowid);

    // 1. Interconnect with Odontogram if tooth_fdi is set
    if (toothNum) {
      let inferredCondition = b.odontogram_condition;
      if (!inferredCondition) {
        const lowerName = b.act_name.toLowerCase();
        if (status === 'planned') inferredCondition = 'planned';
        else if (lowerName.includes('implant')) inferredCondition = 'implant';
        else if (lowerName.includes('couronne')) inferredCondition = 'crown';
        else if (lowerName.includes('endodont')) inferredCondition = 'root_canal';
        else if (lowerName.includes('extraction')) inferredCondition = 'extracted';
        else if (lowerName.includes('obturation') || lowerName.includes('composite')) inferredCondition = 'filled';
        else inferredCondition = 'filled';
      }
      db.prepare(
        `INSERT INTO odontogram_entries (patient_id, tooth_fdi, surface, condition, status, act_id, act_name, notes, practitioner_name)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        patientId,
        toothNum,
        surface,
        inferredCondition,
        status === 'completed' ? 'completed' : 'planned',
        b.act_id ? Number(b.act_id) : null,
        b.act_name.trim(),
        (b.diagnosis || b.notes || '').trim(),
        b.practitioner_name || req.user?.full_name || 'Dr. Ben Ali'
      );
    }

    // 2. Interconnect with Billing if generate_invoice === true
    let createdInvoiceId: number | null = null;
    if (b.generate_invoice && price > 0) {
      const settings = db.prepare('SELECT timbre_fiscal FROM clinic_settings WHERE id = 1').get() as {
        timbre_fiscal: number;
      };
      const timbre = settings?.timbre_fiscal ?? 1.0;
      const year = new Date().getFullYear();
      const seq = (
        db.prepare("SELECT COUNT(*) + 1 as c FROM invoices WHERE type = 'invoice'").get() as { c: number }
      ).c;
      const invNumber = `FAC-${year}-${String(seq).padStart(4, '0')}`;
      const invRes = db
        .prepare(
          `INSERT INTO invoices (number, type, patient_id, practitioner_name, status, subtotal, discount, timbre_fiscal, total_amount, paid_amount, due_date, notes)
           VALUES (?, 'invoice', ?, ?, 'unpaid', ?, 0, ?, ?, 0, date('now', '+15 days'), ?)`
        )
        .run(
          invNumber,
          patientId,
          b.practitioner_name || req.user?.full_name || 'Dr. Ben Ali',
          price,
          timbre,
          price + timbre,
          `Facturation automatique — ${b.act_name.trim()}`
        );
      createdInvoiceId = Number(invRes.lastInsertRowid);
      db.prepare(
        `INSERT INTO invoice_items (invoice_id, consultation_id, act_code, description, tooth_fdi, quantity, unit_price, total_price)
         VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
      ).run(createdInvoiceId, consultationId, b.act_code ?? '', b.act_name.trim(), toothNum, price, price);
    }

    return { consultationId, createdInvoiceId };
  });

  const result = tx();
  const consultation = db
    .prepare(
      `SELECT c.*, p.first_name, p.last_name, p.file_number
       FROM consultations c JOIN patients p ON p.id = c.patient_id WHERE c.id = ?`
    )
    .get(result.consultationId);

  logAudit(
    req.user,
    'ACTE_MEDICAL',
    'consultation',
    result.consultationId,
    `Acte "${b.act_name}" (${price} DT)${toothNum ? ` sur dent ${toothNum}` : ''} enregistré pour patient #${patientId}.`
  );
  res.status(201).json({ consultation, createdInvoiceId: result.createdInvoiceId });
});

clinicRouter.put('/consultations/:id/status', requireRole(['admin', 'dentist']), (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const { status } = req.body ?? {};
  if (!['planned', 'in_progress', 'completed'].includes(status)) {
    res.status(400).json({ error: 'Statut invalide.' });
    return;
  }
  db.prepare('UPDATE consultations SET status = ? WHERE id = ?').run(status, id);
  const updated = db.prepare('SELECT * FROM consultations WHERE id = ?').get(id);
  res.json({ consultation: updated });
});

// ============================================================
// 6. AGENDA & RENDEZ-VOUS
// ============================================================
clinicRouter.get('/appointments', (req, res) => {
  const from = typeof req.query.from === 'string' ? req.query.from : '';
  const to = typeof req.query.to === 'string' ? req.query.to : '';
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const like = `%${q}%`;

  const rows = db
    .prepare(
      `SELECT a.*, p.first_name, p.last_name, p.phone, p.file_number, p.insurance_type
       FROM appointments a
       JOIN patients p ON p.id = a.patient_id
       WHERE (? = '' OR substr(a.start_time, 1, 10) >= ?)
         AND (? = '' OR substr(a.start_time, 1, 10) <= ?)
         AND (? = '' OR p.first_name LIKE ? OR p.last_name LIKE ? OR a.title LIKE ? OR p.phone LIKE ?)
       ORDER BY a.start_time ASC`
    )
    .all(from, from, to, to, q, like, like, like, like);

  res.json({ appointments: rows });
});

clinicRouter.post('/appointments', (req: AuthedRequest, res) => {
  const b = req.body ?? {};
  const patientId = Number(b.patient_id);
  if (!patientId || !b.title?.trim() || !b.start_time || !b.end_time) {
    res.status(400).json({ error: 'Patient, motif et créneau horaire sont requis.' });
    return;
  }

  const result = db
    .prepare(
      `INSERT INTO appointments (patient_id, practitioner_id, practitioner_name, title, type, start_time, end_time, status, notes, reminder_sent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      patientId,
      b.practitioner_id ? Number(b.practitioner_id) : null,
      b.practitioner_name || 'Dr. Karim Ben Ali',
      b.title.trim(),
      b.type || 'Consultation',
      b.start_time,
      b.end_time,
      ['confirmed', 'pending', 'completed', 'cancelled', 'absent'].includes(b.status) ? b.status : 'confirmed',
      (b.notes ?? '').trim(),
      b.reminder_sent ? 1 : 0
    );

  const appointment = db
    .prepare(
      `SELECT a.*, p.first_name, p.last_name, p.phone, p.file_number
       FROM appointments a JOIN patients p ON p.id = a.patient_id WHERE a.id = ?`
    )
    .get(result.lastInsertRowid);

  logAudit(req.user, 'CREATION_RDV', 'appointment', Number(result.lastInsertRowid), `RDV "${b.title}" planifié le ${b.start_time}.`);
  res.status(201).json({ appointment });
});

clinicRouter.put('/appointments/:id', (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id FROM appointments WHERE id = ?').get(id);
  if (!existing) {
    res.status(404).json({ error: 'Rendez-vous introuvable.' });
    return;
  }
  const b = req.body ?? {};
  db.prepare(
    `UPDATE appointments
     SET patient_id = ?, practitioner_name = ?, title = ?, type = ?, start_time = ?, end_time = ?, status = ?, notes = ?, reminder_sent = ?
     WHERE id = ?`
  ).run(
    Number(b.patient_id),
    b.practitioner_name || 'Dr. Karim Ben Ali',
    b.title.trim(),
    b.type || 'Consultation',
    b.start_time,
    b.end_time,
    ['confirmed', 'pending', 'completed', 'cancelled', 'absent'].includes(b.status) ? b.status : 'confirmed',
    (b.notes ?? '').trim(),
    b.reminder_sent ? 1 : 0,
    id
  );
  const appointment = db
    .prepare(
      `SELECT a.*, p.first_name, p.last_name, p.phone, p.file_number
       FROM appointments a JOIN patients p ON p.id = a.patient_id WHERE a.id = ?`
    )
    .get(id);
  logAudit(req.user, 'MODIFICATION_RDV', 'appointment', id, `RDV #${id} mis à jour (${b.status}).`);
  res.json({ appointment });
});

clinicRouter.delete('/appointments/:id', (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  db.prepare('DELETE FROM appointments WHERE id = ?').run(id);
  logAudit(req.user, 'SUPPRESSION_RDV', 'appointment', id, `RDV #${id} supprimé.`);
  res.json({ ok: true });
});
