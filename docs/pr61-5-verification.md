# PR61.5 — controls and bombs

## Implementation

The generated Lua uses the same control and blast functions that the headless comparisons call. They are inserted from `export/lua-controls.js` and `export/lua-bombs.js` into the existing entities runtime scope; there is no second test-only implementation.

Control fixes found by executing the HTML reference:
- Duplicate lever positions use the first index (JS `indexOf`), not the last.
- Empty position strings take the middle default; an empty position list still executes the HTML flag/sound/behaviour path.
- Missing or empty custom frame ids keep the previous art. Empty optional colour and skin properties take the HTML defaults.
- A held action fires once until released. All overlapping controls fire on the first frame, because HTML computes `canInteract` before the loop. First matching conveyor id / first rotation request wins.
- Custom left/right/ready/pressed tile references are included in preflight asset validation (the atlas collector already included them).

Blast fixes found by executing the HTML reference:
- Player damage checks the inset 25% width / 65% height hitbox, not the entire body.
- Enemy defeat, block break and explosion sound slots retain their authored ids or default actions.
- Destroyed blocks retire their sprite and leave 0.15 seconds of shake before the frame countdown; an unobstructed explosion starts with 0.3 seconds.
- Crates emit authored contents or variant/subtype Items & Drops choices, including explicit no-loot rows. Item placement, tiles and tile-scaled velocities match the HTML block/drop methods.
- Protected Kenney block ids and runtime unbreakable flags are honoured.
- Live bombs, shake and control locks are cleared by `Entities.buildLevel`. Bomb/shake locals now exist before that function's lexical scope is created; new levels cannot inherit an old fuse.

## Executed comparisons

| Suite | Coverage |
| --- | --- |
| `tests/control-parity.py` | 61 scenarios, 436 control steps; actual HTML control handlers vs generated Lua |
| `tests/control-bomb-parity.py` | 24 scenarios, 144 combined control/blast steps; sprite/flag state, damage, deaths, loot, sounds, shake and level reset |
| Same two suites with `LUA_TEST_RUNTIME=luajit21 LUA_TEST_MINIFY=1` | The minified generated export under LuaJIT, not only Lua 5.5 |
| `tests/pr61-4.py` | Expanded 42-suite gate, including shared state, mouse bomb timing, player bomb input, blast, rotation, solidity and enemy regressions |

Commands:

```sh
uv run --no-project --with lupa python tests/control-parity.py
uv run --no-project --with lupa python tests/control-bomb-parity.py
LUA_TEST_RUNTIME=luajit21 LUA_TEST_MINIFY=1 uv run --no-project --with lupa python tests/control-parity.py
LUA_TEST_RUNTIME=luajit21 LUA_TEST_MINIFY=1 uv run --no-project --with lupa python tests/control-bomb-parity.py
uv run --no-project --with lupa python tests/pr61-4.py
```

Final validation: all 42 regression suites passed. Export builders, Rust package generation, asset paths, task index, service-worker coverage/behaviour and the TypeScript ratchets passed (utils/wide: zero errors; strict: unchanged three-error baseline). The preview page check reported no console errors. Service-worker module coverage includes both extracted modules; content baseline refreshed at v216.

Both new Python comparisons are also wired into CI. The standalone Node files execute the HTML reference and export the Lua fixture inputs; they do not by themselves compare Lua.

## Limits

The combined fixtures deliberately keep actors stationary and invoke the production interaction, switch-block and bomb stages in a documented component schedule. They test neither enemy movement nor complete main-loop scheduling. Player damage reception is recorded at the HTML killPlayer boundary, not used as evidence for health/lives/HUD parity. Generic particles and spring-support release on broken blocks are outside these comparisons. Older mouse and movement suites cover their named paths independently.

LuaJIT in lupa is not a real headless LÖVE binary. Native Rust, full target parity, browser ZIP downloads and rendered presentation were not verified here. PR61.3 and PR61.6–PR61.8 remain separate work. The existing unrelated properties-panel line-budget overrun has not been hidden or fixed by raising a ceiling.
