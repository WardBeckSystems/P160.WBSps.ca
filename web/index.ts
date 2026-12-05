/*! Copyright (c) 2026 Ward-Beck Systems (Ward-Beck.com - Ward-Beck.ca). All rights reserved. */
/**
 * The P160 rack (user, 2026-12-04: "a new Rack Called P160 … POD16 … a stereo fader … the buttons and … the time
 * and the inputs and the cross fade button"): five Ward-Beck POD16 stereo audio faders (1998|31, firmware
 * POD16V101), each with its fader beside it (user: "a side module that is just a fader"). Ten modules, one rack.
 *
 *   POD16   MANUAL: the INPUT keys select (off: locked out); LOG FADE, CROSS FADE, V-FADE: the transition's law;
 *           FADE TIME: CUT … 2SEC; DUCK: a half-way fade (user: "a Duck like a half way fade"), the other input
 *           up and the one on air half way down; INPUT 1 / INPUT 2: fade to it. Lamps as on the POD16: lit = on.
 *           Under it the two receivers (any MXL flow, 1 … 64 channels) and what it transmits, a bar per channel.
 *   FADER   one long fader: INPUT 1 at the bottom, INPUT 2 at the top, on the POD16's law. Its cap rides the fade
 *           the POD16 makes; a hand on it takes the fade, an INPUT key or DUCK hands it back.
 *
 * The TAP does the audio (apps/inserts pods.rs → /api/pods, flows wbs-pod-pod16 …); without it the modules are dim.
 */

import { installKnobDefs, panelHtml, toT, fromT, rxScrew, rxSlotOpen, rxScrewClick, type Panel, type PanelKnob } from '../../src/modules/insert-rack';
import { racks } from '../../src/audio/engine/racks';
import { shownFrames, putVar } from '../../src/modules/visible-loop';
import { registerApiHover, type ApiTarget } from '../../src/app/api-hover';
import { pods, podFlowId, type Mode, type Pod } from './pods';

/** Five POD16s with their faders: POD16, POD16.2 … POD16.5. */
export const P160_IDS = [1, 2, 3, 4, 5].map((n) => (n === 1 ? 'POD16' : `POD16.${n}`));

const MODES: Mode[] = ['log', 'cross', 'v'];
const FADE_TIME: PanelKnob = {
  kind: 'knob', key: 'time_s', label: 'FADE TIME', at: [20.3, 60], d: 11, min: 0.01, max: 2, log: true, step: 0.01, unit: 's',
  scale: [[0.01, 'CUT'], [0.14, '.1'], [1, '1'], [2, '2SEC']], fmt: (v) => (v <= 0.011 ? 'CUT' : v < 1 ? `${Math.round(v * 1000)} ms` : `${v.toFixed(2)} s`),
};

/**
 * The POD16's face set upright in a 3U module (the POD16 itself is a 1.6 in high POD panel: its keys, lamps and
 * trim, read left to right, top to bottom here). Keys as the POD16's (a lamp beside each, lit = on).
 */
const keyRow = (key: string, label: string, y: number, colour: 'red' | 'white' | 'black', lamp: string, value?: number, led: 'red' | 'amber' = 'red'): Panel['items'] => [
  { kind: 'push', key, label, at: [9, y], d: 8, colour, value },
  { kind: 'text', at: [22, y], s: label, size: 2.3 },
  { kind: 'led', label, at: [34, y], colour: led, meter: lamp },
];
const POD16_PANEL: Panel = {
  w: 40.64, top: 128, bottom: 4,
  items: [
    ...keyRow('manual', 'MANUAL', 120, 'white', 'manual'),
    { kind: 'text', at: [20.3, 111], s: 'TRANSITION', size: 2 },
    ...keyRow('mode', 'LOG', 104, 'black', 'log', 0),
    ...keyRow('mode', 'CROSS', 93, 'black', 'cross', 1),
    ...keyRow('mode', 'V', 82, 'black', 'v', 2),
    FADE_TIME,
    { kind: 'text', at: [20.3, 47.5], s: 'FADE TIME', size: 2.2 },
    ...keyRow('duck', 'DUCK', 37, 'white', 'duck', undefined, 'amber'),
    { kind: 'led', label: 'INPUT 1 up', at: [10, 25], colour: 'red', meter: 'in1' },
    { kind: 'led', label: 'INPUT 2 up', at: [30.6, 25], colour: 'red', meter: 'in2' },
    { kind: 'push', key: 'select', label: 'INPUT 1', at: [10, 15], d: 9, colour: 'red', value: 1 },
    { kind: 'push', key: 'select', label: 'INPUT 2', at: [30.6, 15], d: 9, colour: 'red', value: 2 },
    { kind: 'text', at: [10, 7.5], s: 'INPUT 1', size: 2.1 },
    { kind: 'text', at: [30.6, 7.5], s: 'INPUT 2', size: 2.1 },
  ],
};

const esc = (v: unknown): string =>
  String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const LAYOUTS: Record<number, string[]> = { 2: ['L', 'R'], 6: ['L', 'R', 'C', 'LFE', 'Ls', 'Rs'], 8: ['L', 'R', 'C', 'LFE', 'Ls', 'Rs', 'Lrs', 'Rrs'] };
const chName = (c: number, n: number) => LAYOUTS[n]?.[c] ?? `${c + 1}`;
const barH = (db: number) => `${Math.max(0, Math.min(100, ((db + 60) / 60) * 100)).toFixed(0)}%`;

/** Where the fader's cap sits (0: INPUT 1 … 1: INPUT 2): the hand's place, or where the POD16's fade is. */
const capOf = (p: Pod) => p.fader ?? (p.faders[1] + (1 - p.faders[0])) / 2;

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

/** One POD16 and its fader: two modules, each a slot with what is under it. */
function pairHtml(id: string): string {
  const p = pods.of(id);
  const live = pods.online && !!(p.in1 || p.in2);
  const dim = pods.online ? '' : ' wbs-dim';
  const n = (id.split('.')[1] ?? '');
  const own = podFlowId(id);
  const pick = (k: 'in1' | 'in2' | 'duck_in') => {
    const cur = p[k], lbl = k === 'in1' ? p.in1_label : k === 'in2' ? p.in2_label : p.duck_in_label;
    const name = k === 'in1' ? 'INPUT 1' : k === 'in2' ? 'INPUT 2' : 'DUCKER';
    const opts = racks.flows.filter((x) => x.id !== own)
      .map((x) => `<option value="${esc(x.id)}"${x.id === cur ? ' selected' : ''} title="${esc(`${x.domain} · ${x.channels} ch · ${x.rate / 1000} kHz`)}">${esc(x.label)} (${x.channels})</option>`).join('');
    const lost = cur && !racks.flows.some((x) => x.id === cur) ? `<option value="${esc(cur)}" selected>${esc(lbl || cur)}</option>` : '';
    return `<select class="ir-rx-pick" data-pod-rx="${id}" data-pod-in="${k}" aria-label="${esc(`${id} ${name} receives`)}"${k === 'duck_in' ? ' title="DUCKER: an interrupt, heard over the program; while it talks the program goes half way down (back up in the FADE TIME)"' : ''}${pods.online ? '' : ' disabled title="Start the Ward-Beck Audio Tap: it runs the POD16s"'}><option value="">${pods.online ? `${name} —` : 'no TAP'}</option>${lost}${opts}</select>`;
  };
  const chans = p.channels || 2;
  const bars = (io: string) => `<div class="ir-mon-row" data-io="${io}">${Array.from({ length: chans }, (_, c) => `<i title="${esc(chName(c, chans))}"></i>`).join('')}</div>`;
  const s = { manual: p.manual, mode: MODES.indexOf(p.mode), select: p.select, duck: p.duck, time_s: p.time_s };
  // the receivers hidden in the module's bottom screw, as on the insert racks (src/modules/insert-rack.ts)
  const said = p.error || [p.in1_label, p.in2_label].filter(Boolean).join(' · ') || (pods.online ? 'receiving nothing' : 'needs the Ward-Beck Audio Tap');
  const pod = `<div class="ir-slot p160-slot${rxSlotOpen(id)}" data-rack-units="1">
    <div class="wbs-mod-grp ir-rx p160-rx" data-title="RECEIVERS">${pick('in1')}${pick('in2')}
      <div class="ir-tx${p.error ? ' ir-tx-err' : ''}" title="${esc(p.error || (p.out_flow ? `transmits ${p.out_flow}` : ''))}">${esc(p.error || p.out_label || '')}</div>
    </div>${rxScrew(id, said, !!p.error)}
    <section class="wbs-mod ir-mod p160-mod" data-pod="${id}" aria-label="${esc(`POD16${n ? ` #${n}` : ''} Stereo Audio Fader`)}" title="POD16 Stereo Audio Fader (1998|31)">
      <div class="wbs-mod-top"><span>WBS</span><i class="wbs-screw"></i><span>POD16</span></div>
      <div class="wbs-mod-does">Stereo Audio Fader</div>
      <div class="wbs-mod-grp ir-panel-grp${dim}">${panelHtml({ id }, POD16_PANEL, s)}</div>
    </section></div>`;
  const fader = `<div class="ir-slot p160-slot${rxSlotOpen(`${id}.duck`)}" data-rack-units="1">${rxScrew(`${id}.duck`, `DUCKER ${p.duck_in_label || 'nothing'}`)}
    <div class="wbs-mod-grp ir-rx p160-rx p160-duck-rx${p.keyed ? ' p160-keyed' : ''}" data-pod-key="${id}">${pick('duck_in')}<div class="ir-mon p160-mon${live ? '' : ' wbs-dim'}" data-pod-mon="${id}" title="INPUT 1, INPUT 2, OUTPUT: a bar per channel">${bars('in1')}${bars('in2')}${bars('out')}</div></div>
    <section class="wbs-mod ir-mod p160-mod p160-fader-mod" data-pod-fader="${id}" aria-label="${esc(`POD16${n ? ` #${n}` : ''} fader`)}">
      <div class="wbs-mod-top"><span>WBS</span><i class="wbs-screw"></i><span>POD16</span></div>
      <div class="wbs-mod-does">Fader</div>
      <div class="wbs-mod-grp p160-fader-grp${dim}">
        <div class="wr-pg p160-pg" style="--pos:${capOf(p).toFixed(3)}">${FADER_PLATE}<span class="wr-pg-cap" aria-hidden="true"></span>
          <input type="range" class="wr-mix-fader" data-pod-fader-in="${id}" min="0" max="1" step="0.001" value="${capOf(p).toFixed(3)}" aria-label="${esc(`${id} fader: INPUT 1 at the bottom, INPUT 2 at the top`)}" title="INPUT 1 at the bottom, INPUT 2 at the top (double-click: back to the POD16's keys)"${pods.online ? '' : ' disabled'}></div>
      </div>
    </section></div>`;
  return pod + fader;
}

export class P160View {
  private dragging = false;
  private held = new Set<string>();
  /** what the lamps last drew from: the client's answer count, the rack's element */
  private stamp = -1;
  private drawn: Element | null = null;
  constructor(private el: HTMLElement) {}

  build(): this {
    installKnobDefs();
    const seen = this.el; // lazy: polled and drawn only while on screen
    pods.onChange(() => this.render());
    pods.watch(seen);
    racks.onChange(() => this.render()); // the flows the receivers offer
    racks.watch(seen);
    this.render();
    this.el.addEventListener('click', (e) => this.click(e));
    registerApiHover((el) => this.apiOf(el));
    this.el.addEventListener('change', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLSelectElement>('select[data-pod-rx]');
      if (t) pods.set(t.dataset.podRx!, { [t.dataset.podIn!]: t.value });
    });
    this.el.addEventListener('input', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLInputElement>('input[data-pod-fader-in]');
      if (!t) return;
      const id = t.dataset.podFaderIn!;
      this.held.add(id);
      t.closest<HTMLElement>('.wr-pg')?.style.setProperty('--pos', t.value);
      pods.set(id, { fader: +t.value });
    });
    const letGo = (e: Event) => { const t = (e.target as HTMLElement).closest<HTMLInputElement>('input[data-pod-fader-in]'); if (t) this.held.delete(t.dataset.podFaderIn!); };
    this.el.addEventListener('pointerup', letGo);
    this.el.addEventListener('change', letGo);
    this.el.addEventListener('dblclick', (e) => {
      const t = (e.target as HTMLElement).closest<HTMLInputElement>('input[data-pod-fader-in]');
      if (t) { const id = t.dataset.podFaderIn!; pods.set(id, { select: pods.of(id).select }); }
    });
    this.el.addEventListener('pointerdown', (e) => this.drag(e));
    this.el.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    // lazy: a frame loop only while on screen, and it draws only when the TAP said something new (or the rack was drawn again)
    shownFrames(seen, () => {
      if (pods.stamp === this.stamp && this.el.firstElementChild === this.drawn) return;
      this.stamp = pods.stamp;
      this.drawn = this.el.firstElementChild;
      this.paint();
    });
    return this;
  }

  private render(): void {
    if (this.dragging || this.held.size) return; // the knob or fader in the hand keeps its element
    this.el.innerHTML = `<div class="wbs-bay ir-bay p160-bay">${P160_IDS.map(pairHtml).join('')}</div>`;
  }

  /** What a POD16 control is on the Audio Tap, for the card a resting pointer opens (src/app/api-hover.ts). */
  private apiOf(el: Element): ApiTarget | null {
    if (!this.el.contains(el)) return null;
    const h = el as HTMLElement;
    const id = h.dataset?.irMod ?? h.dataset?.podRx ?? h.dataset?.podFaderIn;
    if (!id || !id.startsWith('POD16')) return null;
    const p = pods.of(id);
    const n = id.split('.')[1];
    const module = `POD16${n ? ` #${n}` : ''} Stereo Audio Fader`;
    const does = 'Two MXL receivers into one transmitter (wbs-pod-…): LOG / CROSS / V-FADE, CUT … 2 s, DUCK, a DUCKER interrupt';
    const at = (key: string, value: unknown, shown: string, range: string, control: string): ApiTarget =>
      ({ module, does, control, value: shown, range, method: 'POST', path: '/api/pods', body: { id, [key]: value }, read: `/api/pods → pods["${id}"].${key}` });
    if (el.matches('select[data-pod-rx]')) {
      const k = h.dataset.podIn as 'in1' | 'in2' | 'duck_in';
      const name = k === 'in1' ? 'INPUT 1' : k === 'in2' ? 'INPUT 2' : 'DUCKER (interrupt)';
      const lbl = k === 'in1' ? p.in1_label : k === 'in2' ? p.in2_label : p.duck_in_label;
      return at(k, (el as HTMLSelectElement).value || '<flow id>', lbl || p[k] || 'nothing', 'any MXL flow: GET /api/racks/flows', name);
    }
    if (el.matches('input[data-pod-fader-in]')) {
      return at('fader', +(+(el as HTMLInputElement).value).toFixed(3), p.fader === null ? 'the POD16 has it' : p.fader.toFixed(3), '0 (INPUT 1) … 1 (INPUT 2); null: back to the keys', 'FADER');
    }
    const key = h.dataset.irKey;
    if (key === 'time_s') return at('time_s', +p.time_s.toFixed(3), FADE_TIME.fmt!(p.time_s), '0.01 … 2 s (log)', 'FADE TIME');
    if (key === 'manual') return at('manual', !p.manual, String(p.manual), 'true | false', 'MANUAL');
    if (key === 'mode') { const m = MODES[+(h.dataset.irVal ?? 0)]; return at('mode', m, p.mode, 'log | cross | v', `${m.toUpperCase()} FADE`); }
    if (key === 'duck') return at('duck', !p.duck, String(p.duck), 'true | false (MANUAL on)', 'DUCK');
    if (key === 'select') return at('select', +(h.dataset.irVal ?? 1), `INPUT ${p.select}`, '1 | 2 (MANUAL on)', `INPUT ${h.dataset.irVal ?? 1}`);
    return null;
  }

  private click(e: Event): void {
    if (rxScrewClick(e)) return;
    const t = (e.target as HTMLElement).closest<HTMLElement>('button[data-ir-mod]');
    if (!t) return;
    const id = t.dataset.irMod!, key = t.dataset.irKey!, p = pods.of(id);
    if (key === 'manual') pods.set(id, { manual: !p.manual });
    else if (key === 'mode') pods.set(id, { mode: MODES[+t.dataset.irVal!] });
    else if (key === 'duck') { if (p.manual) pods.set(id, { duck: !p.duck }); }
    else if (key === 'select') { if (p.manual) pods.set(id, { select: +t.dataset.irVal! }); }
    this.render();
  }

  private turn(knob: HTMLElement, t: number): void {
    const id = knob.dataset.irMod!;
    const v = fromT(FADE_TIME, Math.max(0, Math.min(1, t)));
    if (v === pods.of(id).time_s || pods.set(id, { time_s: v })) return;
    knob.querySelectorAll('.ir-rot').forEach((g) => g.setAttribute('transform', `rotate(${(-150 + 300 * toT(FADE_TIME, v)).toFixed(1)})`));
    knob.title = `FADE TIME ${FADE_TIME.fmt!(v)}`;
  }

  private drag(e: PointerEvent): void {
    const knob = (e.target as HTMLElement).closest<HTMLElement>('.ir-knob[data-ir-mod]');
    if (!knob || !pods.online) return;
    e.preventDefault();
    knob.setPointerCapture(e.pointerId);
    this.dragging = true;
    const y0 = e.clientY, start = toT(FADE_TIME, pods.of(knob.dataset.irMod!).time_s);
    const move = (m: PointerEvent) => this.turn(knob, start + (y0 - m.clientY) / 160);
    const up = () => { knob.removeEventListener('pointermove', move); this.dragging = false; this.render(); };
    knob.addEventListener('pointermove', move);
    knob.addEventListener('pointerup', up, { once: true });
    knob.addEventListener('pointercancel', up, { once: true });
  }

  private wheel(e: WheelEvent): void {
    const knob = (e.target as HTMLElement).closest<HTMLElement>('.ir-knob[data-ir-mod]');
    if (!knob || !pods.online) return;
    e.preventDefault();
    this.turn(knob, toT(FADE_TIME, pods.of(knob.dataset.irMod!).time_s) + (e.deltaY < 0 ? 0.03 : -0.03));
  }

  /** Each frame the tab shows: the lamps, the faders' caps riding the fade, the bars. */
  private paint(): void {
    this.el.querySelectorAll<HTMLElement>('[data-pod]').forEach((m) => {
      const p = pods.of(m.dataset.pod!);
      const on: Record<string, boolean> = {
        manual: p.manual, log: p.mode === 'log', cross: p.mode === 'cross', v: p.mode === 'v', duck: p.duck,
        in1: pods.online && p.faders[0] > 0.001, in2: pods.online && p.faders[1] > 0.001,
      };
      m.querySelectorAll<HTMLElement>('[data-ir-lamp]').forEach((l) => l.classList.toggle('lit', pods.online && !!on[l.dataset.irLamp!]));
      m.querySelectorAll<HTMLButtonElement>('button[data-ir-key="select"], button[data-ir-key="duck"]').forEach((b) => b.classList.toggle('p160-locked', !p.manual));
    });
    this.el.querySelectorAll<HTMLElement>('[data-pod-fader]').forEach((m) => {
      const id = m.dataset.podFader!;
      if (this.held.has(id)) return;
      const c = capOf(pods.of(id)).toFixed(3);
      const pg = m.querySelector<HTMLElement>('.wr-pg');
      if (pg && pg.style.getPropertyValue('--pos') !== c) {
        pg.style.setProperty('--pos', c);
        const r = m.querySelector<HTMLInputElement>('input');
        if (r) r.value = c;
      }
    });
    // the DUCKER glows while its interrupt is lowering the program
    this.el.querySelectorAll<HTMLElement>('[data-pod-key]').forEach((k) => k.classList.toggle('p160-keyed', pods.online && pods.of(k.dataset.podKey!).keyed));
    this.el.querySelectorAll<HTMLElement>('[data-pod-mon]').forEach((mon) => {
      const p = pods.of(mon.dataset.podMon!);
      mon.querySelectorAll<HTMLElement>('.ir-mon-row').forEach((row) => {
        const dbs = row.dataset.io === 'in1' ? p.in1_dbfs : row.dataset.io === 'in2' ? p.in2_dbfs : p.out_dbfs;
        row.querySelectorAll<HTMLElement>('i').forEach((b, c) => {
          const db = dbs?.[c] ?? -120;
          putVar(b, '--h', barH(db));
          b.classList.toggle('hot', db > -12 && db <= -3);
          b.classList.toggle('over', db > -3);
        });
      });
    });
  }
}
