# Changelog

## Unreleased

- **Disabling takes two actions unless the hazard says otherwise**, as in the rules; it used to count as one. The tracker now shows the cost only when it isn't two. One-action wording ("each attempt is an Interact action") and checks made with a one-action move, such as Force Open or Grapple, are recognized. Plans you already saved are corrected too: check any where you had set an option to one action yourself.

## 1.2.1

- **The disable tracker no longer keeps coming back.** While only the GM sees it, it stays where it was posted; the wrench on the turn card brings it down. Once players are shown it, it moves down at most once a round, right after the hazard's turn.
- **Cards without defenses.** Turn off the new setting **Show defenses on cards** to leave AC, saves, Hardness, HP and details off the disable tracker and the turn card.

## 1.2.0

- **Players no longer see how to disable a hazard until you show them.** The disable tracker now goes to the GM alone, with a button to show it to players and another to hide it again. Resetting the hazard hides it too. The new setting **Disable tracker** can bring back the old way, or post it only when you ask for it. Until it is shown, other modules don't offer players the hazard's checks either.
- **A smaller turn card, or none.** The new setting **Hazard turn card** has a short card with just the actions and Strikes, and an off switch. Without the card, actions are still counted in the combat tracker, and end-of-turn abilities are still posted.

## 1.1.0

- **A window to choose who a Strike targets:** creatures are shown with their picture, name and distance instead of in a dropdown. One click targets the creature and rolls the Strike, and pointing at a tile lights up its token. Creatures already attacked this turn are ticked, and a distance beyond the Strike's reach or range is red.
- **Multiple attack penalty:** the attack button that fits the Strikes the hazard has made this turn is highlighted on the turn card. The target window shows it too, and you can switch there before you roll. Hazards whose text says they take no penalty stay on the first.
- **A reaction's Strike no longer costs an action:** when a hazard acted right after its reaction, the reaction's Strike used up one of the actions of its first turn.

## 1.0.1

- **Skill names stay whole on the disable tracker:** the proficiency rank moved under the skill's name, so a check with an action symbol, a rank and a DC no longer breaks "Thievery" in two.

## 1.0.0

- **Actions per attempt:** a disable option that takes more than one action ("(two actions)" in the disable text) says so on the tracker. The plan reads it from the text, and you can change it in the plan window.
- **For other modules:** the API gained `peek(tokenDoc)` (a hazard's options before anyone has started it), `pool(tokenDoc)` (its actions this turn) and `spend(tokenDoc, actions)`. Each disable option also has its `actions`. PF2e Docker 1.14.0 uses them to show a selected hazard on the GM's dock.

## 0.1.10 (prerelease)

- **Aim a hazard's Strike:** a Strike button on the turn card (or the reaction's Strike card) first asks who it is aimed at, listing creatures the hazard has not attacked this turn first. A target you picked by hand is kept and nothing is asked.
- **The turn card follows the turn:** each Strike the hazard rolls is listed on its turn card with its target and outcome. A hit shows a "Roll damage" or "Roll critical damage" button aimed at that creature, ticked off once rolled, with the abilities the Strike brings (attack effects, abilities its text names) one click away. Saves made against the hazard are listed with their outcome.
- **End-of-turn abilities are used for you:** when a hazard's turn ends and its routine says it does something then, that ability is posted to chat, a reaction with the abilities it names and the Strike it calls for. One you already posted during the turn is not posted again. World setting, on by default.
- **End-of-turn reminder:** what the routine says happens when the turn ends ("At the end of its turn, it takes its Spectral Uprising reaction") is called out at the bottom of the turn card, with a button for each ability it names.
- **The stat block on the GM's cards folds:** click its "Stats" head to fold it down to AC and hit points. It stays the way you left it, on every card.
- **Players no longer see how many successes a hazard needs:** on the disable tracker they see a pip for each success earned, and "2 successes so far" for options that share a total. The GM still sees every pip and the totals.
- **Players no longer see how many actions a hazard has:** the action glyphs on the disable tracker and beside the hazard's name in the combat tracker are for the GM only.
- **The tracker follows the rolls:** when a disable check counts, the tracker is reposted at the bottom of the chat with the new progress instead of being updated further up, behind the roll.
- **Reactions show their trigger** under their name on the turn card.

## 0.1.9 (prerelease)

- **Run a hazard without an encounter:** two GM buttons on a hazard token's HUD. "Trigger" sets the hazard off and posts its reaction, with the abilities it names and its Strike prompt; for a simple trap that is the whole hazard. "Post the disable tracker" puts the tracker in chat while the hazard stays armed, so the party can try to disable it first.
- **Damage, broken and destroyed:** the GM's tracker shows the hazard's current hit points and follows damage and repairs. When damage takes a tracked hazard to its Broken Threshold, or to 0 HP, the GM is asked whether that disables it.
- **Mark a part destroyed:** each part on the GM's tracker has a toggle to mark it destroyed or disabled outright, or to put it back, without clicking success pips.
- **The sheet's key info on the cards (GM only):** the hazard's turn card and the GM's view of the disable tracker now show its defenses in one line (AC, saves, Hardness, HP and Broken Threshold) with immunities, weaknesses and resistances, and a "Details" fold with its level and traits, Stealth, description, the full disable text and the reset. The turn card shows current hit points once the hazard is damaged.

## 0.1.8 (prerelease)

- **The reaction's Strike, aimed and rolled:** when a posted reaction calls for a Strike ("…makes a spear Strike against the triggering creature"), the GM is asked who it targets and the Strike is rolled against that creature. The list offers the GM's current target first, then player characters, then others in the fight. Choosing "Later", or having the hazard on a scene the GM isn't viewing, posts a GM-only card with the Strike's attack, damage and critical buttons instead.

## 0.1.7 (prerelease)

- **A posted reaction brings the abilities it names:** when a hazard's reaction is posted (entering an encounter, or after a critical failure) and its text names another of the hazard's abilities ("…exposing the creature to the haunt's burn knowledge effect"), that ability is posted right after it, with its description and saves. Before, it only appeared on the hazard's own turn.

## 0.1.6 (prerelease)

- **Trigger reaction when a hazard enters an encounter:** a complex hazard uses its reaction when triggered, then rolls initiative. When combat starts with a hazard in it, or a hazard joins a running combat, the GM is asked whether to post that reaction. It is offered once until the hazard is reset, and not again if it was already posted after a critical failure. New world setting: ask (default), always post, or never.

## 0.1.5 (prerelease)

- **Turn card lists every ability:** passive abilities now appear (with their description and save buttons) and cost no actions; ticking one under "Shown on the turn card" in the plan used to do nothing. Reactions that fire during the fight (when the hazard breaks, when a disable fails) are listed too. The reaction that starts the hazard ("…rolls initiative") stays out by default and is the one offered on a critical failure, even when it isn't the hazard's first reaction.
- **API for other modules:** `hazards()`, `hazard(tokenDoc)`, `canAttempt(actor, option)` and `rollDisable({ …, actor, rollParams })` expose tracked hazards, their open disable options and a way to roll one as a given actor. See the README.

## 0.1.4 (prerelease)

- **Success groups:** some of a hazard's disable options can earn their successes together while others stand alone (e.g. "Three Nature or Occultism checks, or one Religion check"). Detected from the disable text, shown on the tracker as "1 / 3 successes between Nature / Occultism", and editable in the plan with a group letter per option.
- "Thievery or Athletics twice" is now read as two successes between the two skills, not two with each.

## 0.1.3 (prerelease)

- **Parser audit against every compendium hazard:**
  - Stated success counts without "any combination" ("three successes are required to disable the haunt", "Three Thievery checks to…", "(requires two successes)") now set the option's successes, or a shared total when they cover every option.
  - Checks written as `[[/act disable-device dc=27]]`, as plain text ("Thievery (expert) DC 20"), or naming several skills in one check are recognised; misnamed skills and Lores are corrected; a check with no DC takes its alternative's.
  - Saving throws and flat checks that are consequences, not ways to disable, are no longer listed as disable options. A save that is a real option now counts when rolled.
  - Counteracts written without a spell link are picked up, and "level" is read like "rank".
  - Actions per turn are read from action glyphs, "(1 to 3 actions)" and "uses its 3 actions" wordings.
- The proficiency warning names the skill ("Occultism"), and the picker no longer repeats a single hazard's name.

## 0.1.2 (prerelease)

- **Proficiency requirements:** disable options marked "(trained)", "(expert)", "(master)" or "(legendary)" record a minimum rank, shown as a badge on the tracker and editable in the plan. Under-ranked characters can't roll from the tracker, and under-ranked rolls from chat are not counted (a warning tells the GM). Toggle with the "Enforce proficiency requirements" setting (on by default).

## 0.1.1 (prerelease)

- **"Any combination" disables:** a component can require N successes across all its disable options combined (e.g. three Occultism or Religion successes in any mix). Detected from the disable text and editable in the plan as "Successes in any combination". The tracker shows the shared total.

## 0.1.0 (prerelease)

First release.

- **Hazard plans:** routine and disable text parsed into actions per turn, components, disable options and counteracts; the GM reviews only when something was flagged.
- **GM turn card:** remaining actions as PF2e action glyphs, the routine, actions with descriptions, traits and save buttons, and Strike buttons; actions are spent automatically and spent-out buttons lock.
- **Combat tracker:** the hazard's remaining actions on its row in the core and PF2e HUD trackers — click to spend or refund.
- **Disable tracker:** a chat card per hazard token with per-component progress, posted at combat start; players roll from the card, results are matched automatically, and DCs respect PF2e's metagame setting.
- **States:** armed, triggered, active, disabled, reset — with a reaction prompt on critical failures and optional skipping or removal of disabled hazards.
- **PF2e Toolbelt:** save requests carry Target Helper targets.
