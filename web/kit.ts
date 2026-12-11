/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/** The P160 rack's shared parts: escaping, and the receiver pick both modules hide under their bottom screw. */

import { racks } from '../../src/audio/engine/racks';
import { flowOptions } from '../../src/modules/flow-options';
import { pods, podFlowId, type Pod } from './pods';

export const esc = (v: unknown): string =>
  String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/** A receiver's pick: INPUT 1, INPUT 2 (the POD16), DUCKER (its fader); any flow but the POD16's own. */
export const rxPick = (id: string, p: Pod, k: 'in1' | 'in2' | 'duck_in'): string => {
  const own = podFlowId(id);
  const cur = p[k], lbl = k === 'in1' ? p.in1_label : k === 'in2' ? p.in2_label : p.duck_in_label;
  const name = k === 'in1' ? 'INPUT 1' : k === 'in2' ? 'INPUT 2' : 'DUCKER';
  // the flows' options built once, shared by every picker; the picked one alone until it opens (XTM#65)
  const { attr, opts } = flowOptions('p160', () => false, cur, { title: (x) => `${x.domain} · ${x.channels} ch · ${x.rate / 1000} kHz` }, own);
  const lost = cur && !racks.flows.some((x) => x.id === cur) ? `<option value="${esc(cur)}" selected>${esc(lbl || cur)}</option>` : '';
  return `<select class="ir-rx-pick"${attr} data-pod-rx="${id}" data-pod-in="${k}"${k === 'duck_in' ? '' : ' data-dm-cols="8" data-dm-rows="2"'} aria-label="${esc(`${id} ${name} receives`)}"${k === 'duck_in' ? ' title="DUCKER: an interrupt, heard over the program; while it talks the program goes half way down (back up in the FADE TIME)"' : ''}${pods.online ? '' : ' disabled title="Start the Ward-Beck Audio Tap: it runs the POD16s"'}><option value="">${pods.online ? `${name} —` : 'no TAP'}</option>${lost}${opts}</select>`;
};
