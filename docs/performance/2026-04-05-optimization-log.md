# Performance Optimization Log

Date: 2026-04-05
Project: `youtube-digest-extension`

## Goal

Reduce wall-clock latency and CPU usage in the extension without changing user-visible behavior or adding features.

## Benchmark Protocol

- Command: `npm run bench:perf`
- Scenarios:
  - `controller.sync.cold`
  - `controller.sync.warm`
  - `controller.sync.quick-menu`
  - `extractor.caption.cold`
  - `extractor.dom.fallback`
- Decision rule:
  - Keep a change only if it improves the targeted scenario and does not cause a meaningful regression elsewhere.
  - If it does not improve the benchmark, discard it and record the result here.

## Iteration Log

### Baseline

- `controller.sync.cold`: 1.805 ms/op, 2.933 cpu-ms/op
- `controller.sync.warm`: 2.276 ms/op, 3.013 cpu-ms/op
- `controller.sync.quick-menu`: 3.396 ms/op, 4.180 cpu-ms/op
- `extractor.caption.cold`: 1.234 ms/op, 1.895 cpu-ms/op
- `extractor.dom.fallback`: 1.959 ms/op, 2.170 cpu-ms/op

### Iteration 1

- Hypothesis: Avoid rebuilding the long-press menu DOM on every `sync()` when provider/preset/tool state did not change.
- Result: Improved `controller.sync.warm` from `2.276` to `1.912` ms/op and `controller.sync.quick-menu` from `3.396` to `2.554` ms/op. Small cold-start regression (`1.805` to `1.972` ms/op) was acceptable for the repeated-sync win.
- Decision: Kept.

### Iteration 2

- Hypothesis: Return early from `readPageData()` when the direct or bridged player response already contains transcript signals, skipping unnecessary inline-script scanning.
- Result: Improved `controller.sync.quick-menu` from `2.554` to `2.137` ms/op and reduced CPU from `3.202` to `2.745` cpu-ms/op. `controller.sync.cold` stayed effectively flat while `extractor.caption.cold` improved slightly from `1.280` to `1.214` ms/op.
- Decision: Kept.

### Iteration 3

- Hypothesis: Replace caption-track sorting with a single-pass priority scan.
- Result: `extractor.caption.cold` regressed from `1.214` to `1.525` ms/op and CPU from `1.878` to `2.352` cpu-ms/op.
- Decision: Discarded.

### Iteration 4

- Hypothesis: Replace caption XML `Array.from(...).reduce(...)` with a plain loop.
- Result: `extractor.caption.cold` regressed from `1.214` to `1.398` ms/op with no compensating win elsewhere.
- Decision: Discarded.

### Iteration 5

- Hypothesis: Replace transcript DOM `Array.from(...).reduce(...)` with a plain loop.
- Result: `extractor.dom.fallback` regressed from `2.122` to `2.573` ms/op and the controller scenarios worsened too.
- Decision: Discarded.

### Iteration 6

- Hypothesis: Replace `Object.values()` recursion in `hasTranscriptSignals()` with property iteration to reduce allocations.
- Result: `controller.sync.cold` regressed heavily from `1.983` to `4.745` ms/op and every benchmark scenario became slower.
- Decision: Discarded.

### Iteration 7

- Hypothesis: Cache title/channel metadata per `videoKey` and invalidate on watch-video changes.
- Result: Improved `controller.sync.warm` from `1.983` to `1.795` ms/op and reduced warm-sync CPU from `2.498` to `2.282` cpu-ms/op. Quick-menu stayed effectively flat while cold sync improved from `1.983` to `1.801` ms/op.
- Decision: Kept.

### Iteration 8

- Hypothesis: Cache player/controls/settings-button DOM references while nodes remain connected.
- Result: `controller.sync.cold` regressed from `1.801` to `3.239` ms/op and `controller.sync.quick-menu` regressed from `2.171` to `2.935` ms/op.
- Decision: Discarded.

### Iteration 9

- Hypothesis: Rewrite `joinSegments()` to avoid the intermediate `map()` allocation.
- Result: `extractor.caption.cold` improved from `1.229` to `1.202` ms/op, but `extractor.dom.fallback` regressed from `2.181` to `2.717` ms/op and `controller.sync.quick-menu` got slightly worse.
- Decision: Discarded.

### Iteration 10

- Hypothesis: Cache parsed location state (`pathname`, `search`, `videoKey`) per URL to avoid repeated `new URL(...)` work inside `sync()`.
- Result: Improved `controller.sync.quick-menu` from `2.171` to `1.967` ms/op and `controller.sync.warm` from `1.795` to `1.683` ms/op. `extractor.caption.cold` also improved slightly from `1.229` to `1.132` ms/op.
- Decision: Kept.

## Next Search Directions

- Add a dedicated benchmark scenario for `page-bridge.ts` transcript DOM extraction; today the harness stresses controller/extractor, but not the injected page bridge.
- Compare real-browser performance with Playwright traces on a long transcript fixture; jsdom is good for relative signals, but a browser trace may reveal style/layout costs in the shadow-root UI.
- Focus on transcript fallback path quality: selector strategy, bridge polling cadence, and whether transcript text can be assembled incrementally without regressing the DOM fallback benchmark.
- If another round is needed, prefer larger wins in `resolveTranscriptResult()` orchestration over micro-optimizing helper loops; the rejected iterations suggest this codebase is more sensitive to control-flow changes than to replacing array helpers.

## Final Snapshot

- `controller.sync.cold`: `1.689` ms/op, `2.761` cpu-ms/op
- `controller.sync.warm`: `1.683` ms/op, `2.338` cpu-ms/op
- `controller.sync.quick-menu`: `1.967` ms/op, `2.357` cpu-ms/op
- `extractor.caption.cold`: `1.132` ms/op, `1.862` cpu-ms/op
- `extractor.dom.fallback`: `1.895` ms/op, `2.079` cpu-ms/op

Compared with baseline, the retained changes reduced:

- `controller.sync.cold` by about `6.4%`
- `controller.sync.warm` by about `26.1%`
- `controller.sync.quick-menu` by about `42.1%`
- `extractor.caption.cold` by about `8.3%`
- `extractor.dom.fallback` by about `3.3%`
