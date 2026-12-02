# D&D Codex

A data-driven character codex for D&D 5e. 
everything is rendered from JSON, so characters and
levels scale without touching markup.

## Architecture

```
index.html                  SPA shell (one page, hash routing)
assets/css/main.css         theme, layout, print styles
assets/js/rules.js          rules engine: derived stats only
assets/js/app.js            router + section renderers
data/characters.json        manifest: list of characters
data/characters/*.json      one file per character (source of truth)
```

- **Data / view separation** — `app.js` never hardcodes character facts.
  Sections appear automatically when the JSON contains the matching data.
- **Rules engine** — `rules.js` computes ability modifiers, proficiency bonus,
  save/skill bonuses, spell DC & attack, passive senses, initiative, spell
  slots (full-caster table to level 20) and encumbrance from base scores and
  level. Transcribed numbers on the sheet are only stored once.
- **Per-character state** — prepared spells, spell-slot pips and feature
  trackers (e.g. Wild Shape) persist in `localStorage` per character.

## Leveling up / editing a character

Edit `data/characters/<id>.json`:

1. Bump `classes[].level` — proficiency bonus, spell slots, and DC-derived
   values update automatically.
2. Adjust `abilities`, `combat.hp.max`, `combat.hitDice.total` and any new
   `spells` / `features` entries from the level-up.
3. Everything else recalculates on load.

## Adding a character

1. Copy any file in `data/characters/` and change the `id` + contents.
2. Add it to `data/characters.json`. The header switcher picks it up.
3. Optional sections (`stories`, `spells`, `equipment`, …) simply don't
   render if absent — partial data is fine.

## Schema (top-level keys)

| Key | Purpose |
| --- | --- |
| `id`, `name`, `player`, `species`, `classes`, `background`, `experience`, `alignment`, `faith` | identity/banner |
| `abilities` | six base scores (`str`…`cha`) |
| `savingThrowProficiencies`, `skillProficiencies`, `expertise` | arrays of keys; bonuses derived |
| `combat` | `ac`, `speed`, `initiative.bonus` (feats), `hp`, `hitDice` |
| `resources` | trackers (uses, recharge) shown as pips |
| `spellcasting` | ability + `slots: "full-caster"` or an explicit array |
| `spells` | `level`, `source`, `saveAttack`, `time`, `range`, `components`, `duration`, `ref` |
| `attacks` | weapon/cantrip attack lines |
| `actions` | `standard` (list), `bonus` and `special` (objects with text) |
| `features` | `class`, `species`, `feats` groups with optional `ref`/`sub` |
| `proficiencies` | display groups (armor, weapons, tools, languages) |
| `currency`, `equipment` | coins; equipment `groups` with per-line `weight` (total) |
| `details`, `personality`, `appearance`, `backstory`, `stories` | freeform content |

---

&copy; 2026 Malinois-Void