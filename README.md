# PF2e Hazarder

Run Pathfinder 2e and Starfinder 2e complex hazards in Foundry VTT v14 — the routine, the action pool, the disable checks and the hazard's state, without bookkeeping on scrap paper.

## Features

- **Hazard plans** — reads a hazard's routine and disable text and turns it into a plan: actions per turn, components, disable options (skill, DC, successes needed) and counteracts. The GM only reviews it when the parser flagged something; the plan lives on the actor (the base actor for unlinked tokens).
- **GM turn card** — on the hazard's turn: remaining actions as PF2e action glyphs (fewer as components are disabled), the routine, its actions with description, traits and save buttons, and buttons for its Strikes (attack, damage, critical). Using an action spends it automatically; spent-out buttons lock.
- **Action pool in the combat tracker** — the hazard's remaining actions show on its row in the core tracker and the PF2e HUD tracker; click a glyph to spend or refund an action.
- **Disable tracker** — one chat card per hazard token with per-component progress, posted at combat start and brought back within reach once a round, after the hazard's turn, while players are shown it. Only the GM sees it until they show it to the players. Players roll disable checks straight from the card; results from inline checks or check requests are matched to the right hazard automatically, and ambiguous ones get a GM picker. DCs follow PF2e's metagame "show DCs" setting.
- **States** — armed, triggered, active, disabled and reset. Critical failures prompt the GM to post the hazard's reaction; disabled hazards can skip their turn or leave combat.
- **PF2e Toolbelt** — when its Target Helper is active, save requests from the turn card carry the current targets.

- **Guided Strikes** — a Strike from the turn card asks for its target, then the card lists the roll with its outcome and the damage button it is owed; saves against the hazard and the routine's end-of-turn step are listed too.
- **No sheet needed** — the GM's cards carry the hazard's defenses (AC, saves, Hardness, HP, Broken Threshold, immunities, weaknesses, resistances) and a Details fold with Stealth, description, the full disable text and reset. The tracker follows the hazard's hit points and asks whether it is disabled when it breaks or is destroyed; each part can be marked destroyed by hand.
- **Outside combat** — a hazard token's HUD has GM buttons to trigger it (posting its reaction) or to post its disable tracker while it stays armed.

## Usage

Add a complex hazard to combat and run combat as normal. Review the plan if asked. GMs can open the plan from the hazard sheet header (**Hazard Plan**) or with `game.modules.get('pf2e-hazarder').api.openPlan(actor)`.

## API for other modules

`game.modules.get('pf2e-hazarder').api`:

- `hazards()` — the hazards being tracked (in combat, or active on the viewed scene); for players, only those whose disable tracker they are shown. Each is `{ tokenUuid, tokenId, name, status, disabled, options }`, and each open disable option is `{ instanceKey, instanceLabel, disableId, skill, label, dc, minRank, actions, traits, have, successesLeft, pooledWith }`. `dc` is null for players when PF2e hides DCs. `pooledWith` lists the other options whose successes count toward the same total.
- `hazard(tokenDoc)` — the same for one token, or `null` if it isn't a tracked hazard.
- `peek(tokenDoc)` — the same for any hazard token, also one that hasn't been started yet, with `started` (whether it is tracked). It saves nothing and posts nothing. While the tracker is kept from players, `hazard` and `peek` give them no options.
- `pool(tokenDoc)` — the actions of the turn this hazard is taking right now, `{ total, spent, left, canSpend }`; `null` when it isn't its turn, and for players. `canSpend` is false once the turn card that keeps the count was deleted.
- `spend(tokenDoc, actions)` — GM only: spends that many of those actions by hand, or gives them back when negative. Resolves to whether the count changed. Strikes and actions the hazard posts to chat are counted without it.
- `canAttempt(actor, option)` — `{ ok, reason, rank }`; `reason` is `'no-statistic'` or `'rank-too-low'`.
- `rollDisable({ tokenUuid, instanceKey, disableId, actor, rollParams })` — rolls the option as `actor`; the result is applied to the hazard automatically. `rollParams` go to the PF2e roll (`{ event }`, `{ skipDialog: true }`).

Hazard state lives on the token (`flags.pf2e-hazarder.state`): an `updateToken` hook with that flag changed means the answers above have changed.

## Settings

| Setting                                                                                                            | Scope  | Default     |
| ------------------------------------------------------------------------------------------------------------------ | ------ | ----------- |
| Disable tracker — keep it to the GM until shown, show players right away, or only when the GM posts it             | world  | until shown |
| Hazard turn card — full, short (actions and Strikes) or off                                                        | world  | full        |
| Show defenses on cards — AC, saves, Hardness, HP and details on the GM's cards                                     | world  | on          |
| Public hazard turn card — also post a short public card on the hazard's turn                                       | world  | off         |
| Skip disabled hazards — advance past a disabled hazard's turn                                                      | world  | on          |
| Remove disabled hazards from combat — once every component is disabled                                             | world  | off         |
| Hazard's reaction when it enters an encounter — ask the GM, always post it, or never                               | world  | ask         |
| Enforce proficiency requirements — "(master)" options need that rank                                               | world  | on          |
| Use end-of-turn abilities automatically — post what the routine does "at the end of its turn" when the turn passes | world  | on          |
| Debug logging                                                                                                      | client | off         |

## Requirements

Foundry VTT v14 · PF2e 8.0+ or SF2e 1.0+. Optional: PF2e HUD, PF2e Toolbelt.

## Development

`npm test` (Jest), `npm run lint`. `npm run test:live` drives a real, disposable Foundry world with Playwright through the main hazard scenarios; it is manual only, never runs in CI and is not shipped — never run it in a campaign world.
