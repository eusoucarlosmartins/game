// tracks.js — as pistas desenhadas no chão. Cada pista é uma linha do meio
// (pontos de controle, ligados por uma curva suave), uma largura e o piso.
// Trechos especiais (poças de lama, grama, pedrinhas) ficam em `patches` e
// `stones`, em coordenadas do mundo (1 unidade ≈ 1 tampinha).

/**
 * @typedef {'asfalto' | 'barro' | 'grama' | 'lama' | 'areia' | 'cascalho' | 'neve'} Surface
 * @typedef {{ id: string, name: string, emoji: string, desc: string, surface: Surface, width: number, laps: number,
 *   points: [number, number][], patches?: { x: number, y: number, r: number, surface: Surface }[],
 *   stones?: { x: number, y: number, r: number }[],
 *   segments?: { from: number, to: number, surface: Surface }[],
 *   slopes?: { from: number, to: number, grade: number }[],
 *   jumps?: { at: number }[], group?: string }} TrackDef
 * Trechos (segments), subidas/descidas (slopes) e saltos (jumps) usam a
 * posição na volta de 0 (largada) a 1 (chegada). grade > 0 é subida (freia
 * quem vai para a frente), grade < 0 é descida (empurra para a frente).
 */

/** Piso: atrito (quanto freia) e "tremida" (quanto desvia sozinho). */
export const SURFACES = {
  asfalto: { name: 'Asfalto', friction: 2.4, wobble: 0, color: '#6b7280', dark: '#4b5563', chalk: '#f8fafc' },
  barro: { name: 'Barro', friction: 4.0, wobble: 0.15, color: '#b4723f', dark: '#92552a', chalk: '#fef3c7' },
  grama: { name: 'Grama', friction: 6.0, wobble: 0.35, color: '#4d9a3a', dark: '#3d7f2e', chalk: '#ffffff' },
  lama: { name: 'Lama', friction: 11, wobble: 0.9, color: '#5b3a22', dark: '#3f2715', chalk: '#e7d3b5' },
  areia: { name: 'Areia', friction: 8.5, wobble: 0.6, color: '#e9d29a', dark: '#cfb26b', chalk: '#8a5a2b' },
  cascalho: { name: 'Cascalho', friction: 5, wobble: 0.55, color: '#a8a29e', dark: '#78716c', chalk: '#fef9c3' },
  neve: { name: 'Neve', friction: 1.7, wobble: 0.3, color: '#eef2f7', dark: '#cbd5e1', chalk: '#1d4ed8' },
};

/** @type {TrackDef[]} */
export const TRACKS = [
  {
    id: 'calcada', name: 'Calçada da Rua', emoji: '🏙️', surface: 'asfalto', width: 4.2, laps: 1,
    desc: 'Asfalto liso: a tampinha escorrega longe. Cuidado com a força!',
    points: [[0, 0], [18, -2], [32, 4], [36, 16], [28, 26], [14, 24], [8, 32], [-6, 34], [-14, 24], [-10, 12]],
  },
  {
    id: 'terrao', name: 'Terrão da Praça', emoji: '🟫', surface: 'barro', width: 4.6, laps: 1,
    desc: 'Barro batido, com pedrinhas no caminho.',
    points: [[0, 0], [14, -4], [26, 2], [28, 14], [18, 18], [12, 28], [22, 36], [10, 44], [-6, 38], [-8, 24], [-14, 12]],
    stones: [{ x: 27.5, y: 8, r: 0.6 }, { x: 15, y: 23, r: 0.55 }, { x: -9, y: 31, r: 0.6 }],
  },
  {
    id: 'lamacal', name: 'Lamaçal', emoji: '💦', surface: 'barro', width: 5, laps: 1,
    desc: 'Barro com poças de lama: na lama a tampinha atola e desvia.',
    points: [[0, 0], [16, 0], [28, 8], [26, 22], [12, 24], [6, 34], [-8, 32], [-12, 18]],
    patches: [{ x: 22, y: 3.5, r: 2.6, surface: 'lama' }, { x: 20, y: 23.5, r: 2.4, surface: 'lama' }, { x: -1, y: 34, r: 2.8, surface: 'lama' }, { x: -11, y: 9, r: 2.2, surface: 'lama' }],
  },
  {
    id: 'campinho', name: 'Campinho', emoji: '🌱', surface: 'grama', width: 5.2, laps: 1,
    desc: 'Grama segura a tampinha: precisa de força, e ela treme no caminho.',
    points: [[0, 0], [12, -3], [22, 3], [20, 14], [10, 16], [4, 24], [-8, 22], [-10, 10]],
    patches: [{ x: 21, y: 8.5, r: 2.2, surface: 'barro' }, { x: -9.5, y: 16, r: 2, surface: 'barro' }],
  },
];
