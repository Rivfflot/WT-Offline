## Change

<!-- Describe the player-visible result and the scope of this PR. -->

## Reason and evidence

<!-- Give the target client build and the relevant game file, script, or official source. -->
<!-- For a client patch, explain why the local service or game configuration is insufficient. -->
<!-- For tuning changes, record the source and unit of the new defaults. -->

## Client compatibility

<!-- List the affected builds and any change to patch variants or version records. -->

## Self-check

- [ ] No hardcoded addresses, RVAs, struct offsets, or `_ReturnAddress` checks (dynamic `patches/` captures used instead)
- [ ] No hardcoded stock game numbers or magic defaults (read from stock archives via `datasets/` or placed in `tuning/*.jsonc`)
- [ ] Layer boundaries preserved (protocol / rules / persistence / datasets; `packages/*` does not read `apps/*`)
- [ ] Scope is focused on one goal, code comments and commit messages are in English, and no unrelated files were modified
- [ ] Every command listed in **Checks run** was actually executed (including `check-gui` for `patches/gui/` and MSVC `build.ps1` for `native/`)

## Checks run

| Command or check | Client build if relevant | Result |
| --- | --- | --- |
| | | |

## In-game acceptance

<!-- Give the screen or entry point, the action, and the expected result. Record what was observed or mark the check pending. -->
