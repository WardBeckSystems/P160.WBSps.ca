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
 * One file per module (POD16.ts, FADER.ts), the parts they share in kit.ts; pods.ts the TAP client.
 * The TAP does the audio (apps/inserts pods.rs → /api/pods, flows wbs-pod-pod16 …); without it the modules are dim.
 */

import { installKnobDefs, toT, fromT, rxScrewClick } from '../../src/modules/insert-rack';
import { racks } from '../../src/audio/engine/racks';
import { shownFrames, putVar } from '../../src/modules/visible-loop';
import { registerApiHover, type ApiTarget } from '../../src/app/api-hover';
import { pods } from './pods';
import { MODES, FADE_TIME, pod16Html } from './POD16';
import { capOf, faderHtml, tapes, setTape, tapeDefault } from './FADER';

/** Five POD16s with their faders: POD16, POD16.2 … POD16.5. */
export const P160_IDS = [1, 2, 3, 4, 5].map((n) => (n === 1 ? 'POD16' : `POD16.${n}`));

const barH = (db: number) => `${Math.max(0, Math.min(100, ((db + 60) / 60) * 100)).toFixed(0)}%`;

/** One POD16 and its fader: two modules, each a slot with what is under it. */
const pairHtml = (id: string): string => pod16Html(id) + faderHtml(id);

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
    if (this.tape(e)) return;
    const t = (e.target as HTMLElement).closest<HTMLElement>('button[data-ir-mod]');
    if (!t) return;
    const id = t.dataset.irMod!, key = t.dataset.irKey!, p = pods.of(id);
    if (key === 'manual') pods.set(id, { manual: !p.manual });
    else if (key === 'mode') pods.set(id, { mode: MODES[+t.dataset.irVal!] });
    else if (key === 'duck') { if (p.manual) pods.set(id, { duck: !p.duck }); }
    else if (key === 'select') { if (p.manual) pods.set(id, { select: +t.dataset.irVal! }); }
    this.render();
  }

  /** The fader's scribble strip clicked: written on in place; Enter (or clicking away) keeps it, Escape leaves it. */
  private tape(e: Event): boolean {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-p160-tape]');
    if (!t) return false;
    e.preventDefault();
    e.stopPropagation();
    if (t.querySelector('input')) return true;
    const id = t.dataset.p160Tape!;
    const inp = document.createElement('input');
    inp.className = 'p160-tape-in';
    inp.value = tapes[id] ?? '';
    inp.placeholder = t.dataset.num ?? '';
    inp.maxLength = 8;
    inp.setAttribute('aria-label', `${id} name`);
    t.replaceChildren(inp);
    inp.focus();
    let done = false;
    const end = (keep: boolean) => {
      if (done) return;
      done = true;
      if (keep) setTape(id, inp.value.trim());
      t.textContent = tapes[id] ?? tapeDefault(id);
    };
    inp.addEventListener('keydown', (k) => { k.stopPropagation(); if (k.key === 'Enter') end(true); else if (k.key === 'Escape') end(false); });
    inp.addEventListener('blur', () => end(true));
    return true;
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
