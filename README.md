# D&D Codex

A data-driven character codex for D&D 5e. Everything renders from JSON — add characters or level up without touching markup.

## Architecture

```
index.html                  SPA shell (one page, hash routing)
assets/css/main.css         theme, layout, responsive & print styles
assets/js/rules.js          rules engine: derived stats only
assets/js/links.js          wikidot/dndbeyond link templates + routing tables
assets/js/app.js            router + section renderers
assets/img/                 SVG artwork: fronds (corner silhouettes), claw-a–d, paw /
                            paw-silver / paw-ghost, bloom / bloom-ghost, bone,
                            scrawl-underline
data/characters.json        manifest: list of characters
data/characters/*.json      one file per character (source of truth)
```

## Reading the code

Every source file opens with a plain-language header comment explaining its job, and the functions and style blocks inside are annotated the same way (`links.js`, `rules.js`, `app.js`, `main.css`, `index.html`). The files are meant to be read top-to-bottom without prior JavaScript or CSS knowledge — the comments explain the *why*, not just the *what*.

## Design

- **Data / view separation** — `app.js` never hardcodes character facts. Sections appear automatically when the JSON contains the matching data; optional sections (`stories`, `spells`, `equipment`, …) simply don't render when absent, so partial data is fine.
- **Rules engine** — `rules.js` computes ability modifiers, proficiency bonus, save/skill bonuses, spell DC & attack, passive senses, initiative, spell slots (full-caster table to level 20) and encumbrance from base scores and level. Transcribed numbers are stored only once.
- **Link templates** — `links.js` turns names into dnd5e.wikidot.com URLs using fixed patterns (`spell:<name>`, `spells:<list>`, `lineage:<species>`, `background:<name>`, `<class>`, `feat:<name>`, equipment pages). Display names come straight from the character JSON — no name dictionaries to keep in sync. Only two small routing tables remain: `EQUIPMENT_PAGES` (item → category page) and `FEAT_NO_PAGE` (feats with no wiki page, e.g. Criminal Ability Score Improvements, which render as plain text).
- **Reference section** — always-on nav entry with the full site directory (`SIDEBAR` in `links.js`) plus a "Needed for This Character" card that derives the character-specific wiki pages (class, subclass, spell list, lineage, background, feats).
- **Per-character state** — prepared spells, current HP, spell-slot pips and feature trackers (e.g. Wild Shape) persist in `localStorage` per character.
- **Notebook pages** — `appearance`, `backstory`, and `stories` render on single-column ruled notebook cards accented with bleeding claw marks.

## Trackers

The Trackers card (Overview + Actions) shows:

- **Hit Points** — a −/+ stepper with a current/max readout and a row of bone pips (glowing red at 25% HP or less). Reset restores the sheet value. Current HP is stored per character and stays in sync with the banner HP stat and the Stats section.
- **Feature trackers** (e.g. Wild Shape) — paw-print pip rows with uses and recharge.
- **Spell slots** — blossom pip rows per level, also tracked on the Spells section.

## Navigation & Layout

- **Desktop (≥ 1100px)** — the topbar displays the brand, centered pill navigation, and character switcher on a single row aligned with the `1680px` content container (`--content` in `main.css`). The character banner sits horizontally alongside the quick-stat boxes, and multi-card sections use 2- and 3-column grids (`wide-split`, `wide-split-3`) to make better use of screen width.
- **Tablet & Mobile (≤ 720px)** — the nav collapses into a native select menu; picking a section routes the hash there, and multi-column grids stack cleanly.
- **Print** — a dedicated print stylesheet strips the interactive and decorative layers (buttons, pips, fronds, claw marks, tape) and prints the sheet as plain ink on white.

## Leveling up a character

Edit `data/characters/<id>.json`:

1. Bump `classes[].level` — proficiency bonus, spell slots, and DC-derived values update automatically.
2. Adjust `abilities`, `combat.hp.max`, `combat.hitDice.total`, and add any new `spells` / `features` entries from the level-up.
3. Everything else recalculates on load.

## Adding a character

1. Copy any file in `data/characters/` and change the `id` + contents.
2. Add it to `data/characters.json` — the header switcher picks it up.
3. Partial data is fine: optional sections just don't render.

## Schema (top-level keys)

| Key | Purpose |
| --- | --- |
| `id`, `name`, `player`, `species`, `classes`, `background`, `experience`, `alignment`, `faith` | identity / banner |
| `abilities` | six base scores (`str`…`cha`) |
| `savingThrowProficiencies`, `skillProficiencies`, `expertise` | arrays of keys; bonuses derived |
| `combat` | `ac`, `speed`, `initiative.bonus` (feats), `hp`, `hitDice` |
| `resources` | trackers (uses, recharge) shown as pips |
| `spellcasting` | ability + `slots: "full-caster"` or an explicit array |
| `spells` | `level`, `source`, `saveAttack`, `time`, `range`, `components`, `duration`, `ref` |
| `attacks` | weapon/cantrip attack lines |
| `actions` | `standard` (list), `bonus` and `special` (objects with text) |
| `features` | `class`, `species`, `feats` groups with optional `ref`/`sub` |
| `proficiencies` | display groups — the group words (Armor/Weapons/Tools) link to their wiki category page |
| `currency`, `equipment` | coins; equipment `groups` with per-line `weight` (line total) |
| `details`, `personality`, `appearance`, `backstory`, `stories` | freeform content |

## Reference links

- The footer links to [D&D 5e Wikidot](https://dnd5e.wikidot.com/), [D&D Beyond](https://www.dndbeyond.com/), and the [2024 Rules Glossary](https://www.dndbeyond.com/sources/dnd/br-2024/rules-glossary).
- The Backstory section adds a **Lycanthropy** card for lycan characters, linking [Embracing Your Wild Side: Playing as a Lycanthrope](https://www.dndbeyond.com/posts/973-embracing-your-wild-side-playing-as-a-lycanthrope).
- That card is derived, never hardcoded per character: `species`, `appearance`, `backstory` and the species-traits text are scanned for lycanthrope words (`lycan`, `lycanthrope`, `lycanthropy`). Any hit shows the card with the character's name in it; characters without such text never see it.

---

© 2026 Malinois-Void