import React, { useMemo, useState } from 'react';
import { Check, History, PlusCircle, Stethoscope } from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  CONDITION_LABELS,
  DEFAULT_ODONTOGRAM_COLORS,
  SURFACE_LABELS,
  formatDT,
  formatDateTimeFR,
  getToothNameFR,
} from '../lib/formatters';
import type {
  DentalAct,
  OdontogramEntry,
  ToothCondition,
  ToothSurface,
} from '../types';

interface OdontogramSVGProps {
  patientId: number;
  entries: OdontogramEntry[];
  actsCatalog: DentalAct[];
  colors?: Record<ToothCondition, string>;
  readOnly?: boolean;
  onEntryAdded: () => void;
}

const UPPER_PERM = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
const LOWER_PERM = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];
const UPPER_TEMP = [55, 54, 53, 52, 51, 61, 62, 63, 64, 65];
const LOWER_TEMP = [85, 84, 83, 82, 81, 71, 72, 73, 74, 75];

const CONDITIONS_LIST: ToothCondition[] = [
  'healthy',
  'caries',
  'filled',
  'crown',
  'root_canal',
  'implant',
  'bridge',
  'extracted',
  'missing',
  'planned',
];

export const OdontogramSVG: React.FC<OdontogramSVGProps> = ({
  patientId,
  entries,
  actsCatalog,
  colors = DEFAULT_ODONTOGRAM_COLORS,
  readOnly = false,
  onEntryAdded,
}) => {
  const [dentitionMode, setDentitionMode] = useState<'permanent' | 'temporary'>('permanent');
  const [selectedTooth, setSelectedTooth] = useState<number>(16);
  const [selectedSurface, setSelectedSurface] = useState<ToothSurface>('global');
  const [condition, setCondition] = useState<ToothCondition>('caries');
  const [status, setStatus] = useState<'diagnostic' | 'planned' | 'completed'>('diagnostic');
  const [selectedActId, setSelectedActId] = useState<string>('');
  const [notes, setNotes] = useState('');
  const [createConsultation, setCreateConsultation] = useState(false);
  const [generateInvoice, setGenerateInvoice] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  // Compute current visual state per tooth & surface from chronological entries (entries sorted DESC from API)
  const toothStateMap = useMemo(() => {
    const map: Record<
      number,
      {
        globalCondition: ToothCondition;
        surfaces: Partial<Record<ToothSurface, ToothCondition>>;
        hasRootCanal: boolean;
        hasImplant: boolean;
        isCrown: boolean;
        isExtractedOrMissing: boolean;
        isPlanned: boolean;
        history: OdontogramEntry[];
      }
    > = {};

    // Process oldest -> newest
    const ordered = [...entries].reverse();
    for (const e of ordered) {
      if (!map[e.tooth_fdi]) {
        map[e.tooth_fdi] = {
          globalCondition: 'healthy',
          surfaces: {},
          hasRootCanal: false,
          hasImplant: false,
          isCrown: false,
          isExtractedOrMissing: false,
          isPlanned: false,
          history: [],
        };
      }
      const st = map[e.tooth_fdi];
      st.history.unshift(e);
      if (e.condition === 'healthy' && e.surface === 'global') {
        st.globalCondition = 'healthy';
        st.surfaces = {};
        st.hasRootCanal = false;
        st.hasImplant = false;
        st.isCrown = false;
        st.isExtractedOrMissing = false;
        st.isPlanned = false;
      } else {
        if (e.surface === 'global') {
          st.globalCondition = e.condition;
        } else {
          st.surfaces[e.surface] = e.condition;
        }
        if (e.condition === 'root_canal') st.hasRootCanal = true;
        if (e.condition === 'implant') st.hasImplant = true;
        if (e.condition === 'crown') st.isCrown = true;
        if (e.condition === 'extracted' || e.condition === 'missing') st.isExtractedOrMissing = true;
        if (e.condition === 'planned' || e.status === 'planned') st.isPlanned = true;
      }
    }
    return map;
  }, [entries]);

  const handleSaveEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly) return;
    setSaving(true);
    setFeedback('');
    const chosenAct = actsCatalog.find((a) => String(a.id) === selectedActId);

    try {
      if (createConsultation && chosenAct) {
        await apiFetch('/api/consultations', {
          method: 'POST',
          body: JSON.stringify({
            patient_id: patientId,
            act_id: chosenAct.id,
            act_code: chosenAct.code,
            act_name: chosenAct.name,
            tooth_fdi: selectedTooth,
            surface: selectedSurface,
            diagnosis: notes || CONDITION_LABELS[condition],
            notes,
            price: chosenAct.default_price,
            status: status === 'planned' ? 'planned' : 'completed',
            odontogram_condition: condition,
            generate_invoice: generateInvoice,
          }),
        });
      } else {
        await apiFetch(`/api/patients/${patientId}/odontogram`, {
          method: 'POST',
          body: JSON.stringify({
            tooth_fdi: selectedTooth,
            surface: selectedSurface,
            condition,
            status,
            act_id: chosenAct ? chosenAct.id : null,
            act_name: chosenAct ? chosenAct.name : '',
            notes,
          }),
        });
      }

      setNotes('');
      setFeedback(`Dent ${selectedTooth} mise à jour avec succès.`);
      onEntryAdded();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  const renderToothCard = (fdi: number, isUpper: boolean) => {
    const st = toothStateMap[fdi];
    const isSelected = selectedTooth === fdi;
    const globalColor = st ? colors[st.globalCondition] || '#ffffff' : '#ffffff';

    const getSurfaceFill = (surf: ToothSurface) => {
      if (!st) return '#ffffff';
      const surfCond = st.surfaces[surf];
      if (surfCond) return colors[surfCond] || '#ffffff';
      if (st.globalCondition !== 'healthy' && !st.isExtractedOrMissing) {
        return globalColor;
      }
      return '#ffffff';
    };

    const isMolarOrPremolar = (fdi % 10) >= 4;

    return (
      <div
        key={fdi}
        className={`flex flex-col items-center p-1 rounded-lg border transition-all cursor-pointer select-none ${
          isSelected
            ? 'border-sky-600 bg-sky-50/70 ring-2 ring-sky-600/20'
            : 'border-slate-200 bg-white hover:border-sky-300'
        }`}
        onClick={() => setSelectedTooth(fdi)}
      >
        {isUpper && (
          <span className="font-mono text-[11px] font-semibold text-slate-700 tabular-nums mb-0.5">
            {fdi}
          </span>
        )}

        {/* Root Schematic */}
        <svg viewBox="0 0 44 58" className="w-9 h-12 sm:w-10 sm:h-14 overflow-visible">
          {/* Root upper/lower positioning */}
          {isUpper ? (
            <g>
              {st?.hasImplant ? (
                <g>
                  <rect x="17" y="2" width="10" height="17" rx="2" fill={colors.implant} />
                  <line x1="17" y1="6" x2="27" y2="6" stroke="#ffffff" strokeWidth="1.2" />
                  <line x1="17" y1="10" x2="27" y2="10" stroke="#ffffff" strokeWidth="1.2" />
                  <line x1="17" y1="14" x2="27" y2="14" stroke="#ffffff" strokeWidth="1.2" />
                </g>
              ) : isMolarOrPremolar ? (
                <path
                  d="M12 20 L15 3 L20 18 L24 18 L29 3 L32 20 Z"
                  fill={st?.isExtractedOrMissing ? '#f1f5f9' : '#f8fafc'}
                  stroke="#94a3b8"
                  strokeWidth="1.2"
                />
              ) : (
                <path
                  d="M15 20 L22 2 L29 20 Z"
                  fill={st?.isExtractedOrMissing ? '#f1f5f9' : '#f8fafc'}
                  stroke="#94a3b8"
                  strokeWidth="1.2"
                />
              )}
              {st?.hasRootCanal && (
                <line x1="22" y1="5" x2="22" y2="21" stroke={colors.root_canal} strokeWidth="2.5" strokeLinecap="round" />
              )}
            </g>
          ) : (
            <g>
              {st?.hasImplant ? (
                <g>
                  <rect x="17" y="39" width="10" height="17" rx="2" fill={colors.implant} />
                  <line x1="17" y1="43" x2="27" y2="43" stroke="#ffffff" strokeWidth="1.2" />
                  <line x1="17" y1="47" x2="27" y2="47" stroke="#ffffff" strokeWidth="1.2" />
                  <line x1="17" y1="51" x2="27" y2="51" stroke="#ffffff" strokeWidth="1.2" />
                </g>
              ) : isMolarOrPremolar ? (
                <path
                  d="M12 38 L15 55 L20 40 L24 40 L29 55 L32 38 Z"
                  fill={st?.isExtractedOrMissing ? '#f1f5f9' : '#f8fafc'}
                  stroke="#94a3b8"
                  strokeWidth="1.2"
                />
              ) : (
                <path
                  d="M15 38 L22 56 L29 38 Z"
                  fill={st?.isExtractedOrMissing ? '#f1f5f9' : '#f8fafc'}
                  stroke="#94a3b8"
                  strokeWidth="1.2"
                />
              )}
              {st?.hasRootCanal && (
                <line x1="22" y1="37" x2="22" y2="53" stroke={colors.root_canal} strokeWidth="2.5" strokeLinecap="round" />
              )}
            </g>
          )}

          {/* 5-Surface Interactive Dental Crown Diagram */}
          <g transform={`translate(6, ${isUpper ? 19 : 5})`}>
            {/* Vestibular (Top) */}
            <polygon
              points="0,0 32,0 24,8 8,8"
              fill={getSurfaceFill('vestibular')}
              stroke={st?.isCrown ? colors.crown : '#64748b'}
              strokeWidth={st?.isCrown ? 1.8 : 1}
              onClick={(ev) => {
                ev.stopPropagation();
                setSelectedTooth(fdi);
                setSelectedSurface('vestibular');
              }}
            />
            {/* Lingual (Bottom) */}
            <polygon
              points="8,24 24,24 32,32 0,32"
              fill={getSurfaceFill('lingual')}
              stroke={st?.isCrown ? colors.crown : '#64748b'}
              strokeWidth={st?.isCrown ? 1.8 : 1}
              onClick={(ev) => {
                ev.stopPropagation();
                setSelectedTooth(fdi);
                setSelectedSurface('lingual');
              }}
            />
            {/* Mesial (Left) */}
            <polygon
              points="0,0 8,8 8,24 0,32"
              fill={getSurfaceFill('mesial')}
              stroke={st?.isCrown ? colors.crown : '#64748b'}
              strokeWidth={st?.isCrown ? 1.8 : 1}
              onClick={(ev) => {
                ev.stopPropagation();
                setSelectedTooth(fdi);
                setSelectedSurface('mesial');
              }}
            />
            {/* Distal (Right) */}
            <polygon
              points="24,8 32,0 32,32 24,24"
              fill={getSurfaceFill('distal')}
              stroke={st?.isCrown ? colors.crown : '#64748b'}
              strokeWidth={st?.isCrown ? 1.8 : 1}
              onClick={(ev) => {
                ev.stopPropagation();
                setSelectedTooth(fdi);
                setSelectedSurface('distal');
              }}
            />
            {/* Occlusal (Center) */}
            <rect
              x="8"
              y="8"
              width="16"
              height="16"
              fill={getSurfaceFill('occlusal')}
              stroke={st?.isCrown ? colors.crown : '#64748b'}
              strokeWidth={st?.isCrown ? 1.8 : 1}
              onClick={(ev) => {
                ev.stopPropagation();
                setSelectedTooth(fdi);
                setSelectedSurface('occlusal');
              }}
            />

            {/* Extracted / Missing Cross */}
            {st?.isExtractedOrMissing && (
              <g>
                <line x1="2" y1="2" x2="30" y2="30" stroke="#475569" strokeWidth="2.5" strokeLinecap="round" />
                <line x1="30" y1="2" x2="2" y2="30" stroke="#475569" strokeWidth="2.5" strokeLinecap="round" />
              </g>
            )}
            {/* Planned orange corner indicator */}
            {st?.isPlanned && !st?.isExtractedOrMissing && (
              <circle cx="28" cy="4" r="3" fill={colors.planned} stroke="#ffffff" strokeWidth="1" />
            )}
          </g>
        </svg>

        {!isUpper && (
          <span className="font-mono text-[11px] font-semibold text-slate-700 tabular-nums mt-0.5">
            {fdi}
          </span>
        )}
      </div>
    );
  };

  const selectedToothState = toothStateMap[selectedTooth];
  const upperTeeth = dentitionMode === 'permanent' ? UPPER_PERM : UPPER_TEMP;
  const lowerTeeth = dentitionMode === 'permanent' ? LOWER_PERM : LOWER_TEMP;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Dental Chart Area */}
        <div className="xl:col-span-2 rounded-xl border border-slate-200 bg-white p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Schéma dentaire interactif (Norme FDI)
              </h3>
              <p className="text-xs text-slate-500">
                Cliquez sur une dent ou directement sur l&apos;une de ses 5 faces (V, L, M, D, O).
              </p>
            </div>

            <div className="inline-flex rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setDentitionMode('permanent');
                  setSelectedTooth(16);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  dentitionMode === 'permanent' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Denture permanente (32)
              </button>
              <button
                type="button"
                onClick={() => {
                  setDentitionMode('temporary');
                  setSelectedTooth(55);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  dentitionMode === 'temporary' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Denture temporaire (20)
              </button>
            </div>
          </div>

          {/* Upper Jaw */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-[11px] font-medium text-slate-400 px-1">
              <span>Quadrant {dentitionMode === 'permanent' ? '1 (Sup. Droit)' : '5 (Temp. Sup. Droit)'}</span>
              <span>Quadrant {dentitionMode === 'permanent' ? '2 (Sup. Gauche)' : '6 (Temp. Sup. Gauche)'}</span>
            </div>
            <div className="overflow-x-auto pb-1">
              <div
                className="grid gap-1 min-w-[660px]"
                style={{ gridTemplateColumns: `repeat(${upperTeeth.length}, minmax(0, 1fr))` }}
              >
                {upperTeeth.map((fdi) => renderToothCard(fdi, true))}
              </div>
            </div>
          </div>

          <div className="border-t border-dashed border-slate-200 my-2" />

          {/* Lower Jaw */}
          <div className="space-y-1.5">
            <div className="overflow-x-auto pb-1">
              <div
                className="grid gap-1 min-w-[660px]"
                style={{ gridTemplateColumns: `repeat(${lowerTeeth.length}, minmax(0, 1fr))` }}
              >
                {lowerTeeth.map((fdi) => renderToothCard(fdi, false))}
              </div>
            </div>
            <div className="flex justify-between text-[11px] font-medium text-slate-400 px-1">
              <span>Quadrant {dentitionMode === 'permanent' ? '4 (Inf. Droit)' : '8 (Temp. Inf. Droit)'}</span>
              <span>Quadrant {dentitionMode === 'permanent' ? '3 (Inf. Gauche)' : '7 (Temp. Inf. Gauche)'}</span>
            </div>
          </div>

          {/* Legend */}
          <div className="border-t border-slate-200 pt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600">
            {CONDITIONS_LIST.map((cond) => (
              <div key={cond} className="inline-flex items-center gap-1.5">
                <span
                  className="h-3 w-3 rounded-sm border border-slate-400 shrink-0"
                  style={{ backgroundColor: colors[cond] || '#ffffff' }}
                />
                <span>{CONDITION_LABELS[cond]}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Right Inspector & Action Form */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 flex flex-col justify-between space-y-5">
          <div>
            <div className="border-b border-slate-200 pb-3">
              <span className="font-mono text-xs font-semibold text-sky-700">DENT FDI {selectedTooth}</span>
              <h4 className="font-display text-base font-bold text-slate-900 mt-0.5">
                {getToothNameFR(selectedTooth)}
              </h4>
              <p className="text-xs text-slate-500 mt-1">
                Face sélectionnée : <strong className="text-slate-700">{SURFACE_LABELS[selectedSurface]}</strong>
              </p>
            </div>

            {feedback && (
              <div className="mt-3 rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-medium text-teal-800 flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 shrink-0" />
                <span>{feedback}</span>
              </div>
            )}

            {!readOnly ? (
              <form onSubmit={handleSaveEntry} className="mt-4 space-y-3.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Face dentaire</label>
                    <select
                      value={selectedSurface}
                      onChange={(e) => setSelectedSurface(e.target.value as ToothSurface)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                    >
                      {Object.entries(SURFACE_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Statut</label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value as 'diagnostic' | 'planned' | 'completed')}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                    >
                      <option value="diagnostic">Diagnostic</option>
                      <option value="planned">Traitement prévu</option>
                      <option value="completed">Soin réalisé</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">État / Pathologie</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {CONDITIONS_LIST.map((cond) => (
                      <button
                        key={cond}
                        type="button"
                        onClick={() => setCondition(cond)}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs text-left transition-colors ${
                          condition === cond
                            ? 'border-sky-600 bg-sky-50 text-sky-900 font-semibold'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-sm border border-slate-400 shrink-0"
                          style={{ backgroundColor: colors[cond] || '#ffffff' }}
                        />
                        <span className="truncate">{CONDITION_LABELS[cond]}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Acte médical associé (optionnel)
                  </label>
                  <select
                    value={selectedActId}
                    onChange={(e) => setSelectedActId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                  >
                    <option value="">— Aucun acte lié —</option>
                    {actsCatalog.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.code} · {a.name} ({formatDT(a.default_price)})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedActId && (
                  <div className="rounded-lg border border-sky-100 bg-sky-50/70 p-2.5 space-y-1.5">
                    <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={createConsultation}
                        onChange={(e) => setCreateConsultation(e.target.checked)}
                        className="rounded border-slate-300 text-sky-600"
                      />
                      <span>Enregistrer dans les actes du patient</span>
                    </label>
                    {createConsultation && (
                      <label className="flex items-center gap-2 text-xs text-slate-800 cursor-pointer pl-5">
                        <input
                          type="checkbox"
                          checked={generateInvoice}
                          onChange={(e) => setGenerateInvoice(e.target.checked)}
                          className="rounded border-slate-300 text-sky-600"
                        />
                        <span>Générer automatiquement la facture (DT)</span>
                      </label>
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Observations cliniques</label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Ex: Carie face distale, test vitalité positif..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-900 focus:border-sky-600 focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={saving}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                >
                  <PlusCircle className="h-4 w-4" />
                  {saving ? 'Enregistrement...' : `Enregistrer sur la dent ${selectedTooth}`}
                </button>
              </form>
            ) : (
              <p className="mt-4 text-xs text-slate-500">Mode lecture seule pour votre rôle.</p>
            )}
          </div>

          {/* Tooth specific history */}
          <div className="border-t border-slate-200 pt-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 mb-2">
              <History className="h-3.5 w-3.5 text-slate-400" />
              <span>Historique de la dent {selectedTooth}</span>
            </div>
            {!selectedToothState || selectedToothState.history.length === 0 ? (
              <p className="text-xs text-slate-500">Aucun événement enregistré sur cette dent.</p>
            ) : (
              <div className="space-y-2 max-h-44 overflow-y-auto pr-1">
                {selectedToothState.history.map((h) => (
                  <div key={h.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">{CONDITION_LABELS[h.condition]}</span>
                      <span className="text-[11px] text-slate-500 tabular-nums">{formatDateTimeFR(h.created_at)}</span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Face : {SURFACE_LABELS[h.surface]} {h.act_name ? `· ${h.act_name}` : ''}
                    </p>
                    {h.notes && <p className="text-[11px] text-slate-500 mt-0.5">{h.notes}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Full Patient Odontogram Modification Log */}
      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center gap-2">
          <Stethoscope className="h-4 w-4 text-teal-600" />
          <h4 className="font-display text-sm font-semibold text-slate-900">
            Journal chronologique des modifications de l&apos;odontogramme
          </h4>
        </div>
        {entries.length === 0 ? (
          <p className="p-5 text-sm text-slate-500 text-center">Aucune modification enregistrée.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Date</th>
                  <th className="px-4 py-2.5 font-medium">Dent FDI</th>
                  <th className="px-4 py-2.5 font-medium">Face</th>
                  <th className="px-4 py-2.5 font-medium">État</th>
                  <th className="px-4 py-2.5 font-medium">Acte / Notes</th>
                  <th className="px-4 py-2.5 font-medium">Praticien</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDateTimeFR(e.created_at)}
                    </td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-sky-700 tabular-nums">
                      Dent {e.tooth_fdi}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{SURFACE_LABELS[e.surface]}</td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">{CONDITION_LABELS[e.condition]}</td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {e.act_name ? <span className="font-medium text-slate-800">{e.act_name} — </span> : null}
                      {e.notes || '—'}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 whitespace-nowrap">{e.practitioner_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
