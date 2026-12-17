export type UserRole = 'admin' | 'dentist' | 'secretary';

export interface User {
  id: number;
  username: string;
  full_name: string;
  email: string;
  role: UserRole;
  specialty: string;
  phone: string;
  avatar_url: string;
  active: number;
  created_at?: string;
}

export interface Patient {
  id: number;
  file_number: string;
  first_name: string;
  last_name: string;
  cin: string;
  birth_date: string;
  gender: 'M' | 'F';
  phone: string;
  email: string;
  address: string;
  city: string;
  insurance_type: string;
  insurance_number: string;
  blood_group: string;
  allergies: string;
  chronic_diseases: string;
  current_treatments: string;
  medical_notes: string;
  created_at: string;
  updated_at: string;
  balance_due?: number;
  last_visit?: string | null;
}

export interface DentalAct {
  id: number;
  code: string;
  name: string;
  category: string;
  description: string;
  default_price: number;
  duration_min: number;
  color: string;
  active: number;
}

export type ToothCondition =
  | 'healthy'
  | 'caries'
  | 'filled'
  | 'crown'
  | 'root_canal'
  | 'extracted'
  | 'missing'
  | 'implant'
  | 'bridge'
  | 'planned';

export type ToothSurface = 'global' | 'occlusal' | 'mesial' | 'distal' | 'vestibular' | 'lingual';

export interface OdontogramEntry {
  id: number;
  patient_id: number;
  tooth_fdi: number;
  surface: ToothSurface;
  condition: ToothCondition;
  status: 'diagnostic' | 'planned' | 'completed';
  act_id: number | null;
  act_name: string;
  notes: string;
  practitioner_name: string;
  created_at: string;
}

export interface Consultation {
  id: number;
  patient_id: number;
  practitioner_id: number | null;
  practitioner_name: string;
  appointment_id: number | null;
  act_id: number | null;
  act_code: string;
  act_name: string;
  tooth_fdi: number | null;
  surface: string;
  diagnosis: string;
  treatment_plan: string;
  notes: string;
  price: number;
  status: 'planned' | 'in_progress' | 'completed';
  performed_at: string;
  created_at: string;
  first_name?: string;
  last_name?: string;
  file_number?: string;
}

export type AppointmentStatus = 'confirmed' | 'pending' | 'completed' | 'cancelled' | 'absent';

export interface Appointment {
  id: number;
  patient_id: number;
  practitioner_id: number | null;
  practitioner_name: string;
  title: string;
  type: string;
  start_time: string;
  end_time: string;
  status: AppointmentStatus;
  notes: string;
  reminder_sent: number;
  created_at: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  file_number?: string;
  insurance_type?: string;
}

export interface InvoiceItem {
  id: number;
  invoice_id: number;
  consultation_id: number | null;
  act_code: string;
  description: string;
  tooth_fdi: number | null;
  quantity: number;
  unit_price: number;
  total_price: number;
}

export interface Payment {
  id: number;
  invoice_id: number;
  patient_id: number;
  receipt_number: string;
  amount: number;
  method: string;
  reference: string;
  notes: string;
  paid_at: string;
  created_by_name: string;
  invoice_number?: string;
  first_name?: string;
  last_name?: string;
  file_number?: string;
}

export interface Invoice {
  id: number;
  number: string;
  type: 'invoice' | 'quote';
  patient_id: number;
  practitioner_name: string;
  status: 'draft' | 'unpaid' | 'partial' | 'paid' | 'cancelled' | 'accepted' | 'rejected';
  subtotal: number;
  discount: number;
  timbre_fiscal: number;
  total_amount: number;
  paid_amount: number;
  due_date: string;
  notes: string;
  created_at: string;
  first_name?: string;
  last_name?: string;
  file_number?: string;
  phone?: string;
  cin?: string;
  insurance_type?: string;
  insurance_number?: string;
  items?: InvoiceItem[];
  payments?: Payment[];
}

export interface PatientDocument {
  id: number;
  patient_id: number;
  title: string;
  category: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  storage_name: string;
  notes: string;
  uploaded_by_name: string;
  uploaded_at: string;
}

export interface Supplier {
  id: number;
  name: string;
  contact_name: string;
  phone: string;
  email: string;
  address: string;
  notes: string;
}

export interface StockItem {
  id: number;
  sku: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  min_threshold: number;
  unit_price: number;
  expiry_date: string;
  supplier_id: number | null;
  supplier_name?: string;
  location: string;
  notes: string;
  updated_at: string;
}

export interface StockMovement {
  id: number;
  item_id: number;
  item_name: string;
  sku: string;
  unit: string;
  type: 'in' | 'out' | 'adjustment';
  quantity: number;
  reason: string;
  supplier_name?: string;
  user_name: string;
  created_at: string;
}

export interface ClinicSettings {
  id: number;
  clinic_name: string;
  slogan: string;
  address: string;
  city: string;
  phone: string;
  email: string;
  matricule_fiscal: string;
  code_cnam: string;
  timbre_fiscal: number;
  currency: string;
  logo_url: string;
  invoice_footer: string;
  working_hours: Record<string, { open: boolean; start: string; end: string }>;
  odontogram_colors: Record<ToothCondition, string>;
  stock_categories: string[];
  payment_methods: string[];
  role_permissions: Record<UserRole, string[]>;
}

export interface AuditLog {
  id: number;
  user_id: number | null;
  user_name: string;
  user_role: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details: string;
  created_at: string;
}

export type ModuleKey =
  | 'dashboard'
  | 'patients'
  | 'odontogram'
  | 'acts'
  | 'appointments'
  | 'billing'
  | 'stock'
  | 'settings';
