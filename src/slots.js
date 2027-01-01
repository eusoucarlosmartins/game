// slots.js — várias cidades salvas no aparelho (até MAX_SLOTS), cada uma com
// nome, resumo e miniatura; exportar e importar como arquivo para guardar fora.
import { MODES, MAPS, SCENARIO_BY_ID, SIZE_BY_ID } from './config.js';
import { game } from './state.js';
import { serialize, deserialize, SAVE_KEY } from './save.js';
import { exportProgress, mergeProgress } from './world.js';
import { population } from './zones.js';

export const MAX_SLOTS = 6;
const INDEX_KEY = 'traffic-architect-slots';
const DATA_PREFIX = 'traffic-architect-slot-';

/**
 * @typedef {{ id: string, name: string, mode: string, map: string, scenarioId: string,
 *   week: number, pop: number, sales: number, savedAt: number, thumb: string, size?: string }} SlotMeta
 */

/** Cidade aberta agora (para onde vão o salvar e o salvamento automático). */
export const current = { id: /** @type {string | null} */ (null) };

/** @param {string} k */
function read(k) {
  try {
    const raw = localStorage.getItem(k);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}
/** @param {string} k @param {any} v */
function write(k, v) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
    return true;
  } catch {
    return false; // armazenamento cheio ou bloqueado
  }
}

/** @returns {SlotMeta[]} mais recente primeiro */
export function listSlots() {
  migrateLegacy();
  const list = read(INDEX_KEY);
  return Array.isArray(list) ? [...list].sort((a, b) => b.savedAt - a.savedAt) : [];
}

/** @param {SlotMeta[]} list */
const writeIndex = (list) => write(INDEX_KEY, list);

/** Nome padrão: região (ou desafio) e modo. */
export function defaultName() {
  const mode = MODES.find((m) => m.id === game.mode)?.name || '';
  const place = game.mode === 'scenarios' ? SCENARIO_BY_ID[game.scenarioId]?.name : MAPS.find((m) => m.id === game.map)?.name;
  const seed = game.map === 'random' ? ` #${game.seed}` : '';
  const size = game.size !== 'medium' ? ` (${SIZE_BY_ID[game.size]?.name.toLowerCase()})` : '';
  return `${place || 'Cidade'}${seed}${size} · ${mode}`;
}

/** @param {string} id @param {string} name @param {string} thumb @returns {SlotMeta} */
function metaOf(id, name, thumb) {
  return {
    id, name, mode: game.mode, map: game.map, scenarioId: game.scenarioId, size: game.size,
    week: game.week, pop: population(), sales: game.sales, savedAt: Date.now(), thumb,
  };
}

const newId = () => `${Date.now().toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;

/**
 * Salva a partida atual. Sem `id`, usa a cidade aberta ou cria uma nova.
 * @param {{ id?: string | null, name?: string, thumb?: string, asNew?: boolean }} [o]
 * @returns {{ ok: true, id: string } | { ok: false, reason: 'full' | 'storage' | 'idle' }}
 */
export function saveSlot(o = {}) {
  if (game.over) return { ok: false, reason: 'idle' }; // não salva cidade que já perdeu
  const list = listSlots();
  let id = o.asNew ? null : o.id ?? current.id;
  const existing = id ? list.find((s) => s.id === id) : undefined;
  if (!existing) {
    if (list.length >= MAX_SLOTS) return { ok: false, reason: 'full' };
    id = newId();
  }
  const sid = /** @type {string} */ (id);
  const meta = metaOf(sid, o.name || existing?.name || defaultName(), o.thumb ?? existing?.thumb ?? '');
  if (!write(DATA_PREFIX + sid, serialize())) return { ok: false, reason: 'storage' };
  writeIndex([...list.filter((s) => s.id !== sid), meta]);
  current.id = sid;
  return { ok: true, id: sid };
}

/** @param {string} id */
export function loadSlot(id) {
  const d = read(DATA_PREFIX + id);
  if (!d || !deserialize(d)) return false;
  current.id = id;
  return true;
}

/** O que a cidade é de verdade, lido dos dados dela (a lista pode vir de arquivo antigo). @param {string} id @returns {{ mode: string, scenarioId: string } | null} */
export function slotKind(id) {
  const d = read(DATA_PREFIX + id);
  return d ? { mode: String(d.mode), scenarioId: String(d.scenarioId || '') } : null;
}

/** @param {string} id */
export function deleteSlot(id) {
  try { localStorage.removeItem(DATA_PREFIX + id); } catch { /* */ }
  writeIndex(listSlots().filter((s) => s.id !== id));
  if (current.id === id) current.id = null;
}

/** @param {string} id @param {string} name */
export function renameSlot(id, name) {
  const list = listSlots();
  const s = list.find((x) => x.id === id);
  if (!s || !name.trim()) return false;
  s.name = name.trim().slice(0, 40);
  return writeIndex(list);
}

/** @param {string} id */
export function duplicateSlot(id) {
  const list = listSlots();
  const s = list.find((x) => x.id === id);
  const d = read(DATA_PREFIX + id);
  if (!s || !d || list.length >= MAX_SLOTS) return null;
  const nid = newId();
  if (!write(DATA_PREFIX + nid, d)) return null;
  writeIndex([...list, { ...s, id: nid, name: `${s.name} (cópia)`.slice(0, 40), savedAt: Date.now() }]);
  return nid;
}

/** Arquivo para guardar fora do aparelho. @param {string} id */
export function exportSlot(id) {
  const s = listSlots().find((x) => x.id === id);
  const d = read(DATA_PREFIX + id);
  if (!s || !d) return null;
  return JSON.stringify({ app: 'traffic-architect', meta: { ...s, thumb: s.thumb }, data: d, progress: exportProgress() });
}
/** Só as estrelas e a árvore, sem nenhuma cidade. */
export const exportOnlyProgress = () => JSON.stringify({ app: 'traffic-architect', progress: exportProgress() });

/**
 * Arquivo vindo de fora pode ter qualquer coisa: só aceita os campos que o
 * jogo conhece, com o tipo certo (texto curto, números, miniatura PNG).
 * Evita que um arquivo malicioso injete código na lista de cidades.
 * @param {any} m @returns {Omit<SlotMeta, 'id' | 'savedAt'>}
 */
export function cleanMeta(m) {
  const word = (/** @type {any} */ v) => (typeof v === 'string' && /^[a-z0-9_:-]{0,40}$/i.test(v) ? v : '');
  const num = (/** @type {any} */ v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.round(Number(v))) : 0);
  const thumb = typeof m.thumb === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(m.thumb) && m.thumb.length < 200000 ? m.thumb : '';
  return /** @type {any} */ ({
    name: String(m.name || 'Cidade importada').slice(0, 40), mode: word(m.mode), map: word(m.map), scenarioId: word(m.scenarioId),
    size: word(m.size) || undefined, week: num(m.week), pop: num(m.pop), sales: num(m.sales), thumb,
  });
}

/**
 * Traz a cidade do arquivo (se houver uma) e junta as estrelas e a árvore com as deste aparelho.
 * @param {string} text
 * @returns {{ ok: true, id: string | null, progress?: { stars: number, techs: number } } | { ok: false, reason: 'invalid' | 'full' | 'storage', progress?: { stars: number, techs: number } }}
 */
export function importSlot(text) {
  let f;
  try { f = JSON.parse(text); } catch { return { ok: false, reason: 'invalid' }; }
  const city = Boolean(f && f.data && f.meta);
  if (!f || f.app !== 'traffic-architect' || (!city && !f.progress)) return { ok: false, reason: 'invalid' };
  const got = mergeProgress(f.progress), extra = got ? { progress: got } : {}; // mesmo com a lista de cidades cheia, o progresso entra
  if (!city) return { ok: true, id: null, ...extra };
  const list = listSlots();
  if (list.length >= MAX_SLOTS) return { ok: false, reason: 'full', ...extra };
  const id = newId();
  if (!write(DATA_PREFIX + id, f.data)) return { ok: false, reason: 'storage', ...extra };
  writeIndex([...list, { ...cleanMeta({ ...f.meta, mode: f.data.mode, map: f.data.map, scenarioId: f.data.scenarioId }), id, savedAt: Date.now() }]);
  return { ok: true, id, ...extra };
}

/** O save único das versões anteriores vira a primeira cidade da lista. */
function migrateLegacy() {
  let old;
  try { old = localStorage.getItem(SAVE_KEY); } catch { return; }
  if (!old) return;
  try {
    const d = JSON.parse(old);
    const id = newId();
    const list = read(INDEX_KEY) || [];
    if (write(DATA_PREFIX + id, d)) {
      list.push({ id, name: 'Minha cidade', mode: d.mode, map: d.map, scenarioId: d.scenarioId || '', week: d.week, pop: 0, sales: d.sales || 0, savedAt: d.savedAt || Date.now(), thumb: '' });
      write(INDEX_KEY, list);
    }
  } catch { /* save velho corrompido: descarta */ }
  try { localStorage.removeItem(SAVE_KEY); } catch { /* */ }
}
