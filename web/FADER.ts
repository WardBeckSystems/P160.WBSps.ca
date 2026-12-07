/*! Copyright (c) 2026 Ward-Beck Systems (Ward-Beck.com - Ward-Beck.ca). All rights reserved. */
/** The P160 rack's FADER, the POD16's side module: one long fader, INPUT 1 at the bottom, INPUT 2 at the top; the DUCKER and the bars under it. */

import { rxScrew, rxSlotOpen } from '../../src/modules/insert-rack';
import { pods, type Pod } from './pods';
import { esc, rxPick } from './kit';

const LAYOUTS: Record<number, string[]> = { 2: ['L', 'R'], 6: ['L', 'R', 'C', 'LFE', 'Ls', 'Rs'], 8: ['L', 'R', 'C', 'LFE', 'Ls', 'Rs', 'Lrs', 'Rrs'] };
const chName = (c: number, n: number) => LAYOUTS[n]?.[c] ?? `${c + 1}`;

/** Where the fader's cap sits (0: INPUT 1 … 1: INPUT 2): the hand's place, or where the POD16's fade is. */
export const capOf = (p: Pod) => p.fader ?? (p.faders[1] + (1 - p.faders[0])) / 2;

/** The fader's plate: the slot, 2 at the top, 1 at the bottom, ticks every tenth, the half-way line. */
const FADER_PLATE = (() => {
  const top = 120, bot = 630, th = 30, y = (t: number) => top + th + (1 - t) * (bot - top - 2 * th);
  const ticks = Array.from({ length: 11 }, (_, i) => `<line x1="${i % 5 ? 52 : 44}" x2="72" y1="${y(i / 10)}" y2="${y(i / 10)}"/><line x1="87" x2="${i % 5 ? 107 : 115}" y1="${y(i / 10)}" y2="${y(i / 10)}"/>`).join('');
  return `<svg class="wr-pg-plate" viewBox="0 0 159 750" preserveAspectRatio="none" aria-hidden="true">`
    + `<rect x="74" y="${top}" width="11" height="${bot - top}" rx="5.5" fill="#000"/>`
    + `<g stroke="#d6d6d6" stroke-width="2">${ticks}</g>`
    + `<g fill="#d6d6d6" font-family="Helvetica, Arial, sans-serif" font-size="30" font-weight="700" text-anchor="middle"><text x="79.5" y="${top - 22}">2</text><text x="79.5" y="${bot + 48}">1</text></g>`
    + `</svg>`;
})();

/** The scribble strips' names (user, 2026-12-06: "POD 16 needs a yellow name at the bottom like a scribble strip"): by
 *  POD16, kept in this browser; none: the POD16's number. A click writes on it (index.ts tape). */
const TAPES_KEY = 'xtm.p160.tapes';
export const tapes: Record<string, string> = (() => { try { return JSON.parse(localStorage.getItem(TAPES_KEY) ?? '{}') ?? {}; } catch { return {}; } })();
export const setTape = (id: string, v: string) => {
  if (v) tapes[id] = v; else delete tapes[id];
  try { localStorage.setItem(TAPES_KEY, JSON.stringify(tapes)); } catch {}
};
export const tapeDefault = (id: string) => id.split('.')[1] ?? '1';

/** One POD16's fader: a slot with the DUCKER and the bars under it. */
export function faderHtml(id: string): string {
  const p = pods.of(id);
  const live = pods.online && !!(p.in1 || p.in2);
  const dim = pods.online ? '' : ' wbs-dim';
  const n = (id.split('.')[1] ?? '');
  const pick = (k: 'duck_in') => rxPick(id, p, k);
  const chans = p.channels || 2;
  const bars = (io: string) => `<div class="ir-mon-row" data-io="${io}">${Array.from({ length: chans }, (_, c) => `<i title="${esc(chName(c, chans))}"></i>`).join('')}</div>`;
  const fader = `<div class="ir-slot p160-slot${rxSlotOpen(`${id}.duck`)}" data-rack-units="1">${rxScrew(`${id}.duck`, `DUCKER ${p.duck_in_label || 'nothing'}`)}
    <div class="wbs-mod-grp ir-rx p160-rx p160-duck-rx${p.keyed ? ' p160-keyed' : ''}" data-pod-key="${id}">${pick('duck_in')}<div class="ir-mon p160-mon${live ? '' : ' wbs-dim'}" data-pod-mon="${id}" title="INPUT 1, INPUT 2, OUTPUT: a bar per channel">${bars('in1')}${bars('in2')}${bars('out')}</div></div>
    <section class="wbs-mod ir-mod p160-mod p160-fader-mod" data-pod-fader="${id}" aria-label="${esc(`POD16${n ? ` #${n}` : ''} fader`)}">
      <div class="wbs-mod-top"><span>WBS</span><i class="wbs-screw"></i><span>POD16</span></div>
      <div class="wbs-mod-does">Fader</div>
      <div class="wbs-mod-grp p160-fader-grp${dim}">
        <div class="wr-pg p160-pg" style="--pos:${capOf(p).toFixed(3)}">${FADER_PLATE}<span class="wr-pg-cap" aria-hidden="true"></span>
          <input type="range" class="wr-mix-fader" data-pod-fader-in="${id}" min="0" max="1" step="0.001" value="${capOf(p).toFixed(3)}" aria-label="${esc(`${id} fader: INPUT 1 at the bottom, INPUT 2 at the top`)}" title="INPUT 1 at the bottom, INPUT 2 at the top (double-click: back to the POD16's keys)"${pods.online ? '' : ' disabled'}></div>
      </div>
      <div class="p160-tape" data-p160-tape="${id}" data-num="${esc(tapeDefault(id))}" role="button" tabindex="0" title="Click: write a name">${esc(tapes[id] ?? tapeDefault(id))}</div>
    </section></div>`;
  return fader;
}
