import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  PackagePlus,
  Search,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { formatDT, formatDateFR, formatDateTimeFR } from '../lib/formatters';
import type { ClinicSettings, StockItem, StockMovement, Supplier } from '../types';

interface StockViewProps {
  settings: ClinicSettings | null;
}

export const StockView: React.FC<StockViewProps> = ({ settings }) => {
  const [tab, setTab] = useState<'items' | 'movements' | 'suppliers'>('items');
  const [items, setItems] = useState<StockItem[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [search, setSearch] = useState('');
  const [onlyAlerts, setOnlyAlerts] = useState(false);

  // Add Product Modal
  const [showItemModal, setShowItemModal] = useState(false);
  const [itemForm, setItemForm] = useState({
    sku: '',
    name: '',
    category: 'Composites & Obturation',
    quantity: '10',
    unit: 'Boîte',
    min_threshold: '5',
    unit_price: '45',
    expiry_date: '',
    supplier_id: '',
    location: '',
  });

  // Movement Modal
  const [moveItem, setMoveItem] = useState<StockItem | null>(null);
  const [moveType, setMoveType] = useState<'in' | 'out'>('in');
  const [moveQty, setMoveQty] = useState('1');
  const [moveReason, setMoveReason] = useState('');
  const [moveError, setMoveError] = useState('');

  // Supplier Modal
  const [showSupModal, setShowSupModal] = useState(false);
  const [supForm, setSupForm] = useState({ name: '', contact_name: '', phone: '+216 ', email: '', address: '', notes: '' });

  const loadAll = async () => {
    const res = await apiFetch<{ items: StockItem[]; movements: StockMovement[]; suppliers: Supplier[] }>('/api/stock');
    setItems(res.items);
    setMovements(res.movements);
    setSuppliers(res.suppliers);
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/stock/items', {
      method: 'POST',
      body: JSON.stringify({
        ...itemForm,
        quantity: Number(itemForm.quantity),
        min_threshold: Number(itemForm.min_threshold),
        unit_price: Number(itemForm.unit_price),
        supplier_id: itemForm.supplier_id ? Number(itemForm.supplier_id) : null,
      }),
    });
    setShowItemModal(false);
    await loadAll();
  };

  const handleMovementSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveItem) return;
    setMoveError('');
    try {
      await apiFetch('/api/stock/movements', {
        method: 'POST',
        body: JSON.stringify({
          item_id: moveItem.id,
          type: moveType,
          quantity: Number(moveQty),
          reason: moveReason || (moveType === 'in' ? 'Réapprovisionnement' : 'Utilisation cabinet'),
        }),
      });
      setMoveItem(null);
      await loadAll();
    } catch (err) {
      setMoveError(err instanceof Error ? err.message : 'Erreur mouvement stock');
    }
  };

  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/suppliers', {
      method: 'POST',
      body: JSON.stringify(supForm),
    });
    setShowSupModal(false);
    setSupForm({ name: '', contact_name: '', phone: '+216 ', email: '', address: '', notes: '' });
    await loadAll();
  };

  const isExpiringSoon = (expiry: string) => {
    if (!expiry) return false;
    const diffDays = (new Date(expiry).getTime() - Date.now()) / (1000 * 60 * 60 * 24);
    return diffDays <= 30;
  };

  const totalValue = items.reduce((s, it) => s + it.quantity * it.unit_price, 0);
  const lowStockCount = items.filter((it) => it.quantity <= it.min_threshold).length;
  const expiringCount = items.filter((it) => isExpiringSoon(it.expiry_date)).length;

  const filteredItems = items.filter((it) => {
    if (onlyAlerts && it.quantity > it.min_threshold && !isExpiringSoon(it.expiry_date)) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return `${it.sku} ${it.name} ${it.category} ${it.supplier_name || ''}`.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Stock, Consommables &amp; Fournisseurs</h1>
          <p className="text-sm text-slate-500">
            Inventaire valorisé, entrées/sorties, alertes de seuil minimum et suivi des dates de péremption.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowSupModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Building2 className="h-4 w-4 text-teal-600" />
            Nouveau fournisseur
          </button>
          <button
            type="button"
            onClick={() => setShowItemModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-700"
          >
            <PackagePlus className="h-4 w-4" />
            Nouveau produit
          </button>
        </div>
      </div>

      {/* Valuation & Alert KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Références en stock</p>
          <p className="mt-1 font-display text-xl font-bold text-slate-900 tabular-nums">{items.length}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Valorisation totale</p>
          <p className="mt-1 font-display text-xl font-bold text-sky-700 tabular-nums">{formatDT(totalValue)}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Alertes seuil minimum</p>
          <p className={`mt-1 font-display text-xl font-bold tabular-nums ${lowStockCount > 0 ? 'text-rose-600' : 'text-slate-900'}`}>
            {lowStockCount}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <p className="text-xs text-slate-500">Péremption &lt; 30 jours</p>
          <p className={`mt-1 font-display text-xl font-bold tabular-nums ${expiringCount > 0 ? 'text-amber-600' : 'text-slate-900'}`}>
            {expiringCount}
          </p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="inline-flex rounded-lg bg-slate-200/70 p-1 w-fit">
          <button
            type="button"
            onClick={() => setTab('items')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md ${
              tab === 'items' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Inventaire produits ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('movements')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md ${
              tab === 'movements' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Mouvements ({movements.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('suppliers')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md ${
              tab === 'suppliers' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Fournisseurs ({suppliers.length})
          </button>
        </div>

        {tab === 'items' && (
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyAlerts}
                onChange={(e) => setOnlyAlerts(e.target.checked)}
                className="rounded border-slate-300 text-rose-600"
              />
              Alertes uniquement
            </label>
            <div className="relative w-60">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Rechercher produit ou réf..."
                className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs focus:border-sky-600 focus:outline-none"
              />
            </div>
          </div>
        )}
      </div>

      {tab === 'items' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-medium">Référence</th>
                  <th className="px-4 py-3 font-medium">Produit &amp; Catégorie</th>
                  <th className="px-4 py-3 font-medium">Fournisseur</th>
                  <th className="px-4 py-3 font-medium text-right">Quantité</th>
                  <th className="px-4 py-3 font-medium text-right">Prix U.</th>
                  <th className="px-4 py-3 font-medium">Péremption</th>
                  <th className="px-4 py-3 font-medium text-right">Mouvements</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map((it) => {
                  const low = it.quantity <= it.min_threshold;
                  const exp = isExpiringSoon(it.expiry_date);
                  return (
                    <tr key={it.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-mono font-semibold text-slate-700">{it.sku}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900">{it.name}</p>
                        <p className="text-[11px] text-slate-500">
                          {it.category} {it.location ? `· ${it.location}` : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-slate-600">{it.supplier_name || '—'}</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">
                        <span className={`font-bold ${low ? 'text-rose-600' : 'text-slate-900'}`}>
                          {it.quantity} {it.unit}
                        </span>
                        {low && (
                          <span className="block text-[10px] text-rose-600 font-sans">
                            Seuil min : {it.min_threshold}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums">{formatDT(it.unit_price)}</td>
                      <td className="px-4 py-3 tabular-nums">
                        {it.expiry_date ? (
                          <span className={`inline-flex items-center gap-1 ${exp ? 'text-amber-700 font-semibold' : 'text-slate-600'}`}>
                            {exp && <AlertTriangle className="h-3.5 w-3.5" />}
                            {formatDateFR(it.expiry_date)}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap space-x-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setMoveItem(it);
                            setMoveType('in');
                            setMoveQty('1');
                            setMoveReason('');
                            setMoveError('');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100"
                        >
                          <ArrowDownLeft className="h-3 w-3" />
                          Entrée
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMoveItem(it);
                            setMoveType('out');
                            setMoveQty('1');
                            setMoveReason('');
                            setMoveError('');
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <ArrowUpRight className="h-3 w-3" />
                          Sortie
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'movements' && (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">Produit</th>
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 font-medium text-right">Quantité</th>
                  <th className="px-4 py-3 font-medium">Motif</th>
                  <th className="px-4 py-3 font-medium">Opérateur</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-2.5 text-slate-600 tabular-nums">{formatDateTimeFR(m.created_at)}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      <span className="font-mono text-sky-700 mr-1.5">{m.sku}</span>
                      {m.item_name}
                    </td>
                    <td className="px-4 py-2.5 font-semibold">
                      <span className={m.type === 'in' ? 'text-teal-700' : 'text-amber-700'}>
                        {m.type === 'in' ? 'Entrée' : m.type === 'out' ? 'Sortie' : 'Ajustement'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">
                      {m.type === 'in' ? '+' : '-'}
                      {m.quantity} {m.unit}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{m.reason || '—'}</td>
                    <td className="px-4 py-2.5 text-slate-600">{m.user_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'suppliers' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {suppliers.map((sup) => (
            <div key={sup.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
              <h3 className="font-display text-sm font-bold text-slate-900">{sup.name}</h3>
              <p className="text-xs text-slate-600">Contact : {sup.contact_name || '—'}</p>
              <p className="text-xs font-mono text-sky-700">{sup.phone}</p>
              <p className="text-xs text-slate-500">{sup.email}</p>
              <p className="text-xs text-slate-500">{sup.address}</p>
              {sup.notes && <p className="text-[11px] text-slate-500 border-t border-slate-100 pt-2">{sup.notes}</p>}
            </div>
          ))}
        </div>
      )}

      {/* New Stock Item Modal */}
      {showItemModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900">Ajouter un produit au stock</h3>
              <button type="button" onClick={() => setShowItemModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveItem} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Référence *</label>
                  <input
                    type="text"
                    required
                    value={itemForm.sku}
                    onChange={(e) => setItemForm({ ...itemForm, sku: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Catégorie *</label>
                  <select
                    value={itemForm.category}
                    onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  >
                    {(settings?.stock_categories || ['Anesthésie & Médicaments', 'Composites & Obturation', 'Hygiène & Stérilisation', 'Endodontie']).map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nom du produit *</label>
                <input
                  type="text"
                  required
                  value={itemForm.name}
                  onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </div>
              <div className="grid grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Qté init.</label>
                  <input
                    type="number"
                    required
                    value={itemForm.quantity}
                    onChange={(e) => setItemForm({ ...itemForm, quantity: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Unité</label>
                  <input
                    type="text"
                    required
                    value={itemForm.unit}
                    onChange={(e) => setItemForm({ ...itemForm, unit: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Seuil min</label>
                  <input
                    type="number"
                    required
                    value={itemForm.min_threshold}
                    onChange={(e) => setItemForm({ ...itemForm, min_threshold: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Prix (DT)</label>
                  <input
                    type="number"
                    step="0.001"
                    required
                    value={itemForm.unit_price}
                    onChange={(e) => setItemForm({ ...itemForm, unit_price: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date de péremption</label>
                  <input
                    type="date"
                    value={itemForm.expiry_date}
                    onChange={(e) => setItemForm({ ...itemForm, expiry_date: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Fournisseur</label>
                  <select
                    value={itemForm.supplier_id}
                    onChange={(e) => setItemForm({ ...itemForm, supplier_id: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  >
                    <option value="">Aucun</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowItemModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  Enregistrer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Movement Modal */}
      {moveItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900">
                {moveType === 'in' ? 'Entrée de stock' : 'Sortie de stock'} — {moveItem.name}
              </h3>
              <button type="button" onClick={() => setMoveItem(null)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            {moveError && (
              <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {moveError}
              </div>
            )}
            <form onSubmit={handleMovementSubmit} className="mt-4 space-y-3.5">
              <p className="text-xs text-slate-600">
                Quantité actuelle : <strong className="font-mono">{moveItem.quantity} {moveItem.unit}</strong>
              </p>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Quantité ({moveItem.unit}) *</label>
                <input
                  type="number"
                  min={0.1}
                  step="any"
                  required
                  value={moveQty}
                  onChange={(e) => setMoveQty(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Motif</label>
                <input
                  type="text"
                  value={moveReason}
                  onChange={(e) => setMoveReason(e.target.value)}
                  placeholder={moveType === 'in' ? 'Ex: Livraison fournisseur' : 'Ex: Soin salle 1'}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMoveItem(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className={`rounded-lg px-4 py-2 text-xs font-semibold text-white ${
                    moveType === 'in' ? 'bg-teal-600 hover:bg-teal-700' : 'bg-sky-600 hover:bg-sky-700'
                  }`}
                >
                  Valider
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Supplier Modal */}
      {showSupModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-display text-base font-bold text-slate-900">Nouveau fournisseur dentaire</h3>
              <button type="button" onClick={() => setShowSupModal(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveSupplier} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Raison sociale *</label>
                <input
                  type="text"
                  required
                  value={supForm.name}
                  onChange={(e) => setSupForm({ ...supForm, name: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Contact</label>
                  <input
                    type="text"
                    value={supForm.contact_name}
                    onChange={(e) => setSupForm({ ...supForm, contact_name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Téléphone</label>
                  <input
                    type="text"
                    value={supForm.phone}
                    onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={supForm.email}
                  onChange={(e) => setSupForm({ ...supForm, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Adresse</label>
                <input
                  type="text"
                  value={supForm.address}
                  onChange={(e) => setSupForm({ ...supForm, address: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSupModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                >
                  Ajouter
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
