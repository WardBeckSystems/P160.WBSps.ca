# P160.WBSps.ca

The P160 rack of the Ward-Beck XTM: five POD16 stereo audio faders, each with its fader beside it. Ten modules, one rack.

The POD16 (Ward-Beck Systems, 1998|31, firmware POD16V101) is a unity-gain two-by-one stereo fader. Here it is two MXL
receivers (INPUT 1, INPUT 2: any flow, 1 … 64 channels), the transition, and one MXL transmitter (`wbs-pod-pod16` …),
as many channels as the wider input. The [Ward-Beck Audio Tap](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap)
does the audio (`rust/`, `/api/pods`).

| On the POD16 | |
|---|---|
| MANUAL | on: the INPUT keys select; off: they are locked out (the POD16 then follows its tallies) |
| LOG · CROSS · V | the transition: linear dB cross fade, linear voltage cross fade, linear dB V-fade |
| FADE TIME | CUT (10 ms) … 2SEC |
| DUCK | a half-way fade: the other input up, the one on air half way down its law (LOG / V −24 dB, CROSS −6 dB); again: back |
| INPUT 1 · INPUT 2 | fade to that input; the lamp over each is lit while that input is up |

**FADER**, the side module: one long fader, INPUT 1 at the bottom, INPUT 2 at the top, on the POD16's law. Its cap
(narrow, curved-in sides, fine grips) rides the fade the POD16 makes; a hand on it takes the fade (a full throw in
10 ms at most), an INPUT key or DUCK hands it back (double-click the fader: the same). Under it the DUCKER, a third
receiver: an interrupt heard over the program; while it has signal the program on air goes half way down its law
(down in CUT, back up in the FADE TIME), and the DUCKER glows. Under that a bar per channel: INPUT 1, INPUT 2, OUTPUT.

Rest the pointer on a control: its card gives the module, the value, the range and the `/api/pods` call that sets it.
Without the TAP the modules are dim. The rack polls and draws only while it is on screen.

One file per module: `web/POD16.ts` (the POD16), `web/FADER.ts` (its fader, the DUCKER and the bars); `web/kit.ts`
the parts they share. `web/index.ts` assembles and drives the rack (the panel parts are the XTM's
`src/modules/insert-rack.ts`), `web/pods.ts` polls the TAP, `web/p160.css` the fader.

## Layout

The face and the engine go together, one repo:

| | |
|---|---|
| `web/` | the XTM face, mounted in [XTM.WBSps.ca](https://github.com/WardBeckSystems/XTM.WBSps.ca) as `P160.WBSps.ca/` |
| `rust/` | the [Ward-Beck Audio Tap](https://github.com/WardBeckSystems/Ward-Beck-Audio-Tap) plugin (crate `wbs-pods`, `/api/pods`), mounted in the Tap as `modules/P160.WBSps.ca/` and built in its workspace (it plugs into the Tap's `plugin/` contract) |

Test procedure and link check: [TEST.md](TEST.md).

Copyright (c) 2016 Tony Kuzub, contributor and maintainer (1@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca).
