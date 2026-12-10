# Test: AUTOFADER (P160)

Five POD16 stereo faders (shown as AutoFader), each with its FADER beside it.

## Automated

From the XTM ([XTM.WBSps.ca](https://github.com/WardBeckSystems/XTM.WBSps.ca), where this repo is a submodule):

```sh
node tools/module-test.mjs P160.WBSps.ca
```

It runs what [test/module-test.json](test/module-test.json) lists:

- links: every link in this repo's Markdown and HTML resolves, files tracked by git, `#anchors` on their headings
- rust: `cargo test` of `wbs-pods` in the Audio Tap's checkout
- browser: the XTM built and opened headless, MIXERS → AUTOFADER pressed: at least 10 modules; POD16, AutoFader shown; no part spilling out of a module, no script error
- api (when the Tap answers on :8467, GET only): `/api/pods` answers 200 JSON with the listed keys

Exit 0: every part passed or was skipped. A failure says why under the summary table; the screenshot is in the scratch folder.

## By hand

Start the Audio Tap (`http://localhost:8467`) and open the XTM.

1. Open MIXERS → AUTOFADER. Pick INPUT 1 and INPUT 2 flows on a POD16.
2. With MANUAL on press INPUT 2: the fade runs in the FADE TIME, the lamp over INPUT 2 lights and the FADER cap rides up. MANUAL off: the INPUT keys are locked out.
3. Switch LOG / CROSS / V and step FADE TIME from CUT to 2SEC: each fade follows that law and time.
4. Press DUCK: the input on air goes half way down; press again: back.
5. Drag the FADER: your hand takes the fade; double-click it (or an INPUT key) hands it back.
6. Feed the DUCKER: while it has signal the program dips and the DUCKER glows.

## Links

[.github/workflows/links.yml](.github/workflows/links.yml) checks every Markdown link on each push, pull request and weekly
(two at a time; a 429 counts as fine). Outside links from here: add `--external` to the command above.
