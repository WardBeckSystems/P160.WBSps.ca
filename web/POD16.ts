/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/** The P160 rack's POD16 AutoFader (user, 2026-12-07: "this should be called AutoFader"; the stereo audio fader of 1998|31, firmware POD16V101): MANUAL, LOG / CROSS / V, FADE TIME, DUCK, INPUT 1 / 2. */

import { panelHtml, rxScrew, rxSlotOpen, type Panel, type PanelKnob } from '../../src/modules/insert-rack';
import { pods, type Mode } from './pods';
import { esc, rxPick } from './kit';

export const MODES: Mode[] = ['log', 'cross', 'v'];
export const FADE_TIME: PanelKnob = {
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
    // INPUT 1 / 2: what each receives, a red selector where the legend was (user, 2026-12-06: "actually they should
    // be red selectors")
    { kind: 'html', key: 'in1', at: [10, 6.8], w: 19 },
    { kind: 'html', key: 'in2', at: [30.6, 6.8], w: 19 },
  ],
};

/** One POD16: a slot with its two receivers and what it transmits under it. */
export function pod16Html(id: string): string {
  const p = pods.of(id);
  const dim = pods.online ? '' : ' wbs-dim';
  const n = (id.split('.')[1] ?? '');
  const pick = (k: 'in1' | 'in2') => rxPick(id, p, k);
  const s = { manual: p.manual, mode: MODES.indexOf(p.mode), select: p.select, duck: p.duck, time_s: p.time_s };
  // the receivers hidden in the module's bottom screw, as on the insert racks (src/modules/insert-rack.ts)
  const said = p.error || [p.in1_label, p.in2_label].filter(Boolean).join(' · ') || (pods.online ? 'receiving nothing' : 'needs the Ward-Beck Audio Tap');
  const pod = `<div class="ir-slot p160-slot${rxSlotOpen(id)}" data-rack-units="1">
    <div class="wbs-mod-grp ir-rx p160-rx" data-title="RECEIVERS">
      <div class="ir-tx${p.error ? ' ir-tx-err' : ''}" title="${esc(p.error || (p.out_flow ? `transmits ${p.out_flow}` : ''))}">${esc(p.error || p.out_label || '')}</div>
    </div>${rxScrew(id, said, !!p.error)}
    <section class="wbs-mod ir-mod p160-mod" data-pod="${id}" aria-label="${esc(`AutoFader${n ? ` #${n}` : ''}`)}" title="AutoFader (the POD16 of 1998|31)">
      <div class="wbs-mod-top"><span>WBS</span><i class="wbs-screw"></i><span>AutoFader</span></div>
      <div class="wbs-mod-does">Stereo Fader</div>
      <div class="wbs-mod-grp ir-panel-grp${dim}">${panelHtml({ id }, POD16_PANEL, s, { in1: pick('in1'), in2: pick('in2') })}</div>
    </section></div>`;
  return pod;
}
