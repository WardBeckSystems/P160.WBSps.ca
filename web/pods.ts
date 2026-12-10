/*! Copyright (c) 2016 Tony Kuzub, contributor and maintainer (1@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca). */
/**
 * The P160 rack's POD16s, run by the Ward-Beck Audio Tap (apps/inserts pods.rs, /api/pods): two MXL receivers, the
 * transition, one MXL transmitter (wbs-pod-<id>), as many channels as the wider input.
 *
 * Polled ten times a second while the tab shows. A change from here is shown at once and sent; the next poll has
 * the TAP's word on it.
 */

import { ShownTimer } from '../../src/modules/visible-loop';

const DAEMON = 'http://localhost:8467';

export type Mode = 'log' | 'cross' | 'v';
export interface Pod {
  id: string;
  in1: string; in2: string; in1_label: string; in2_label: string;
  mode: Mode; manual: boolean; select: 1 | 2; duck: boolean; fader: number | null; time_s: number;
  /** the DUCKER: the interrupt flow (heard over the program, the program lowered while it talks), and whether it is now */
  duck_in: string; duck_in_label: string; keyed: boolean; duck_in_dbfs: number[];
  /** each input's fader, 0 … 1 */
  faders: [number, number];
  gain_db: [number, number];
  fading: boolean;
  channels: number; rate: number;
  out_flow: string | null; out_label: string | null;
  in1_dbfs: number[]; in2_dbfs: number[]; out_dbfs: number[];
  error: string;
}

/** What a POD16 is before the TAP has heard of it (the firmware's power-up: MANUAL, LOG FADE, INPUT 1). */
export const fresh = (id: string): Pod => ({
  id, in1: '', in2: '', in1_label: '', in2_label: '', mode: 'log', manual: true, select: 1, duck: false, fader: null, time_s: 1,
  duck_in: '', duck_in_label: '', keyed: false, duck_in_dbfs: [],
  faders: [1, 0], gain_db: [0, -120], fading: false, channels: 0, rate: 0, out_flow: null, out_label: null,
  in1_dbfs: [], in2_dbfs: [], out_dbfs: [], error: '',
});

/** A POD16's output flow (the TAP's pods.rs out_flow_id). */
export const podFlowId = (id: string) => `wbs-pod-${id.toLowerCase().replace('.', '-')}`;

class Pods {
  pods: Record<string, Pod> = {};
  online = false;
  /** counts the TAP's answers (a view draws its lamps and meters again only when this moved) */
  stamp = 0;
  private listeners = new Set<() => void>();
  private shape = '';
  /** while a view watching shows (lazy: nothing while none does) */
  private timer = new ShownTimer(100, () => void this.poll());
  private busy = false;

  onChange(cb: () => void): () => void { this.listeners.add(cb); return () => this.listeners.delete(cb); }
  private emit(): void { this.listeners.forEach((cb) => cb()); }

  /** Poll while el (a view of this) is on screen; more than one view may watch */
  watch(el: Element): void { this.timer.watch(el); }

  private async poll(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const d = await (await fetch(`${DAEMON}/api/pods`, { cache: 'no-store' })).json();
      this.pods = d.pods ?? {};
      this.online = true;
      this.stamp++;
    } catch {
      if (this.online) { this.online = false; this.stamp++; this.pods = {}; this.shape = ''; this.emit(); }
      return;
    } finally {
      this.busy = false;
    }
    // redraw when anything but the meters changed (the faders' positions move the caps and lamps, not the faces)
    const shape = JSON.stringify(Object.values(this.pods).map((p) => [p.id, p.in1, p.in2, p.in1_label, p.in2_label, p.duck_in, p.duck_in_label, p.mode, p.manual, p.select, p.duck, p.time_s, p.channels, p.out_label, p.error]));
    if (shape !== this.shape) { this.shape = shape; this.emit(); }
  }

  of(id: string): Pod { return this.pods[id] ?? fresh(id); }

  /** Send a change; shown at once. Null, or why not. */
  set(id: string, change: Partial<Record<'in1' | 'in2' | 'duck_in' | 'mode' | 'manual' | 'select' | 'duck' | 'fader' | 'time_s', unknown>>): string | null {
    if (!this.online) return 'no TAP';
    const p = (this.pods[id] ??= fresh(id));
    Object.assign(p, change);
    if ('select' in change || 'duck' in change) p.fader = null;
    this.stamp++; // shown at once
    void fetch(`${DAEMON}/api/pods`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, ...change }) })
      .then(async (r) => { if (r.ok) { this.pods[id] = await r.json(); this.stamp++; } })
      .catch(() => {})
      .finally(() => { this.shape = ''; void this.poll(); });
    return null;
  }
}

export const pods = new Pods();
