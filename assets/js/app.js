// ============================================================
// app.js - THE SHEET'S ENGINE ROOM
//
// This is the file that actually draws the character sheet.
// It fetches the character's data file, works out which tab you're
// looking at, builds every heading, table, and button out of small
// reusable pieces, and wires up the clicks.
//
// Anything you fiddle with on the sheet (spent spell slots, current
// HP, which spells you prepared) is remembered in the browser's own
// storage, so it survives a refresh — but nothing in the data files
// is ever changed. Because everything on screen is derived from the
// data, adding a new spell or character needs no code changes here.
// ============================================================

// Numbers and names of the six abilities, plus the math helpers
// (derive does all the D&D arithmetic, signed turns 3 into "+3").
import { ABILITY_KEYS, ABILITY_NAMES, derive, signed } from './rules.js';

// The link recipes from links.js: turn a name into a clickable
// web address, plus the sidebar map and the lycanthrope guide URL.
import {
    LYCANTHROPE_GUIDE,
    SIDEBAR,
    WIKI_BASE,
    backgroundUrl,
    classUrl,
    equipmentUrl,
    featUrl,
    speciesUrl,
    spellListUrl,
    spellUrl,
    weaponsUrl,
    categoryUrl,
    rulesGlossaryActionUrl,
} from './links.js';

// ------------------------------------------------------------
// WHAT THE SHEET IS CURRENTLY LOOKING AT
// ------------------------------------------------------------

// Three things the whole page agrees on: the character list
// (from data/characters.json), which character is open, and which
// tab is showing. Everything else is rebuilt from these.
const state = {
    manifest: null,
    characters: new Map(),
    characterId: null,
    section: 'overview',
};

// Handles for the fixed pieces of the page (they live in index.html):
// the content area, the tab bar, the tab dropdown, the name banner,
// and the character switcher.
const app = document.getElementById('app');
const nav = document.getElementById('section-nav');
const sectionSelect = document.getElementById('section-select');
const banner = document.getElementById('char-banner');
const charSelect = document.getElementById('char-select');

// ------------------------------------------------------------
// TINY TOOLBOX
// ------------------------------------------------------------

// el() is given a list of children that may contain nested lists
// (lists inside lists). This untangles them into one flat list and
// throws away empty entries (null / false), so callers can be lazy.
function flatten(kids, out = []) {
    for (const kid of kids) {
        if (Array.isArray(kid)) flatten(kid, out);
        else if (kid != null && kid !== false) out.push(kid);
    }
    return out;
}

// A mini factory for making page pieces.
// el('a', { href: '...', class: 'chip' }, 'Click me') makes a real
// link element with those attributes and that text. Children can be
// elements, plain text, or nested lists of either.
function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
        if (value == null) continue;
        if (key === 'class') node.className = String(value);
        else node.setAttribute(key, String(value));
    }
    for (const child of flatten(children)) {
        node.append(child.nodeType ? child : document.createTextNode(child));
    }
    return node;
}

// Turns a name into a clickable wiki link. If there's no web address
// (featUrl sometimes returns null), just show the plain name — never
// a broken link.
function wikiA(name, url) {
    if (!url) return name;
    return el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, name);
}

// ------------------------------------------------------------
// THE BROWSER'S MEMORY (localStorage)
// ------------------------------------------------------------

// localStorage is a little notebook the browser keeps between visits.
// These four wrappers read/write it, each wrapped in try/catch so a
// blocked or full notebook never crashes the sheet — it just forgets.

// Per-character memory: used spell slots, current HP, prepared spells.
// Each character gets their own drawer, keyed by their id.
function store(key, fallback) {
    try {
        const raw = localStorage.getItem(`codex:${state.characterId}:${key}`);
        return raw ? JSON.parse(raw) : fallback;
    } catch {
        return fallback;
    }
}

function saveStore(key, value) {
    try {
        localStorage.setItem(`codex:${state.characterId}:${key}`, JSON.stringify(value));
    } catch {}
}

// Shared memory, not tied to one character — used to remember which
// character you had open last time.
function readGlobal(key, fallback) {
    try {
        const raw = localStorage.getItem(`codex:${key}`);
        return raw ? JSON.parse(raw) : fallback;
    } catch {
        return fallback;
    }
}

function writeGlobal(key, value) {
    try {
        localStorage.setItem(`codex:${key}`, JSON.stringify(value));
    } catch {}
}

// ------------------------------------------------------------
// REUSABLE PAGE FURNITURE
// ------------------------------------------------------------

// A big scrawled section heading, like "Spell Slots" or "Skills".
function h2(text) {
    return el('h2', { class: 'section-title' }, text);
}

// A titled group of stuff: heading + a card underneath.
// An empty title just skips the heading.
function sectionBlock(title, ...children) {
    return el('div', { class: 'section-block' }, title ? h2(title) : null, ...children);
}

// The workhorse box used all over the sheet. Same as cardThemed
// but without a special skin.
function card(title, ...children) {
    return cardThemed(null, title, ...children);
}

// Same box, but a theme can be passed to dress it differently
// (e.g. 'notebook' turns it into a torn-out lined page).
function cardThemed(theme, title, ...children) {
    return el('div', { class: theme ? `card ${theme}` : 'card' },
        title ? el('h3', {}, title) : null, ...children);
}

// A term-and-definition list ("Armor Class: 15", "Speed: 30 ft.").
// Pairs whose value is empty are skipped entirely, so the sheet
// never shows dangling labels.
function defsTable(pairs) {
    const dl = el('dl', { class: 'defs' });
    for (const [key, value] of pairs) {
        if (value == null || value === '') continue;
        dl.append(el('dt', {}, key), el('dd', {}, value));
    }
    return dl;
}

// ------------------------------------------------------------
// TRACKERS (spell slots, resources, hit points)
// ------------------------------------------------------------

// A row of click-to-fill dots. Clicking dot number N marks N of them
// used; clicking the last filled dot again clears them all.
// A "Reset" button sits beside them for a clean slate.
function pips(id, max, theme = '') {
    const used = store(id, 0);
    const wrap = el('span', {
        class: theme ? `pips ${theme}` : 'pips',
        role: 'group',
        'aria-label': id,
    });
    for (let i = 0; i < max; i++) {
        const pip = el('button', {
            class: `pip${i < used ? ' used' : ''}`,
            type: 'button',
            'aria-label': `${id} ${i + 1}`,
        });
        pip.addEventListener('click', () => {
            const next = i + 1 === store(id, 0) ? i : i + 1;
            saveStore(id, next);
            render(true);
        });
        wrap.append(pip);
    }
    const reset = el('button', { class: 'reset', type: 'button' }, 'Reset');
    reset.addEventListener('click', () => {
        saveStore(id, 0);
        render(true);
    });
    return el('span', { class: 'tracker-row' }, wrap, reset);
}

// One labelled tracker line, e.g. "Spell Slots · Level 1 (2 slots) ● ● ○".
function trackerRow(label, meta, id, max, theme = '') {
    return el('div', { class: 'tracker-row' },
        el('span', {}, label, el('span', { class: 'dim' }, meta)),
        pips(id, max, theme));
}

// The character's resting HP: whatever the data file says, clamped
// between 0 and the maximum. This is what "Reset" returns to.
function hpBase(character) {
    const hp = character.combat?.hp;
    if (!hp?.max) return 0;
    return Math.max(0, Math.min(hp.max, Number(hp.current ?? hp.max) || 0));
}

// The HP you're actually at right now: your personally nudged value
// from the browser's memory, falling back to the data file's number.
function currentHp(character) {
    const hp = character.combat?.hp;
    if (!hp?.max) return 0;
    return Math.max(0, Math.min(hp.max, Number(store('hp', hpBase(character))) || 0));
}

// The HP tracker: minus/plus buttons to nudge HP by one, the current
// number, a Reset, and a row of little bones — one per hit point —
// that dim as you take damage and turn red when you're bloodied
// (a quarter of your max HP or less).
function hpTrackerRow(character) {
    const hp = character.combat?.hp;
    if (!hp?.max) return null;
    const setHp = (v) => {
        saveStore('hp', Math.max(0, Math.min(hp.max, v)));
        render(true);
    };
    const cur = currentHp(character);
    const meta = ` (${cur} / ${hp.max}${hp.temp ? ` · +${hp.temp} temp` : ''})`;
    const minus = el('button', { class: 'step', type: 'button', 'aria-label': 'Lose 1 HP' }, '−');
    minus.addEventListener('click', () => setHp(currentHp(character) - 1));
    const value = el('span', { class: 'hp-value' }, `${cur} / ${hp.max}`);
    const plus = el('button', { class: 'step', type: 'button', 'aria-label': 'Gain 1 HP' }, '+');
    plus.addEventListener('click', () => setHp(currentHp(character) + 1));
    const reset = el('button', { class: 'reset', type: 'button' }, 'Reset');
    reset.addEventListener('click', () => {
        saveStore('hp', hpBase(character));
        render(true);
    });

    const bones = el('div', { class: 'hp-bones' },
        Array.from({ length: hp.max }, (_, i) => el('span', {
            class: `hp-bone${i < cur ? ' filled' : ''}${cur <= hp.max / 4 && i < cur ? ' low' : ''}`,
        }))
    );

    return el('div', { class: 'hp-tracker' },
        el('div', { class: 'tracker-row' },
            el('span', {}, 'Hit Points', el('span', { class: 'dim' }, meta)),
            el('span', { class: 'tracker-row' },
                el('span', { class: 'hp-controls' }, minus, value, plus),
                reset)),
        bones);
}

// One pip row per level of spell slots, e.g. "Level 1 (2 slots)".
// The slot counts come straight from the derived class table, so
// levelling up automatically grows the rows.
function slotTrackerRows(d) {
    const slots = d.spellcasting?.slots;
    if (!slots?.length) return [];
    return slots.map((count, i) =>
        trackerRow(`Spell Slots · Level ${i + 1}`, ` (${count} slots)`, `slots:${i + 1}`, count, 'bloom'));
}

// Does this character have anything worth tracking at all?
// Used to decide whether the "Resources" cards should appear.
function hasTrackers(character, d) {
    return Boolean(character.resources?.length || d.spellcasting?.slots?.length || character.combat?.hp);
}

// One box holding every tracker: HP, any named class resources
// (paw-print pips), and spell slots (bloom pips).
function trackerCard(character, d) {
    return card('Trackers',
        hpTrackerRow(character),
        ...(character.resources || []).map((r) => trackerRow(r.name, ` (${r.max} / ${r.recharge})`, `res:${r.id}`, r.max, 'paw')),
        ...slotTrackerRows(d));
}

// The four personality boxes (Traits / Ideals / Bonds / Flaws),
// reused by both the Overview and Details tabs.
function personalityGrid(character) {
    return el('div', { class: 'grid cols-2' },
        card('Traits', el('p', {}, character.personality.traits)),
        card('Ideals', el('p', {}, character.personality.ideals)),
        card('Bonds', el('p', {}, character.personality.bonds)),
        card('Flaws', el('p', {}, character.personality.flaws)),
    );
}

// The little checkbox next to each spell: tick it to mark the spell
// prepared. The ticked list lives in the browser's memory per
// character, so the sheet remembers between visits.
function prepToggle(spellName) {
    const prepared = store('prep', []);
    const list = Array.isArray(prepared) ? prepared : [];
    const box = el('input', { type: 'checkbox', 'aria-label': `Prepare ${spellName}` });
    box.checked = list.includes(spellName);
    box.addEventListener('change', () => {
        const cur = store('prep', []);
        const set = new Set(Array.isArray(cur) ? cur : []);
        if (box.checked) set.add(spellName);
        else set.delete(spellName);
        saveStore('prep', [...set]);
    });
    return box;
}

// ------------------------------------------------------------
// THE TABLE OF CONTENTS
//
// Every tab on the sheet, in display order. Each entry says:
//   id      — the word in the web address (#/stats)
//   label   — the name shown on the button
//   render  — which drawing function builds this tab
//   when    — a yes/no test: is this tab relevant to this character?
//   withXP  — show the XP count in the banner on this tab?
// A character with no spells simply never sees the Spells tab.
// ------------------------------------------------------------
const SECTIONS = [
    { id: 'overview', label: 'Overview', render: renderOverview, when: () => true, withXP: true },
    { id: 'stats', label: 'Stats', render: renderStats, when: (c) => !!c.abilities },
    { id: 'attacks', label: 'Attacks & Cantrips', render: renderAttacks, when: (c) => (c.attacks || []).length > 0 },
    { id: 'actions', label: 'Actions', render: renderActions, when: (c) => !!c.actions },
    { id: 'features', label: 'Features & Traits', render: renderFeatures, when: (c) => !!c.features },
    { id: 'proficiencies', label: 'Proficiencies', render: renderProficiencies, when: (c) => !!c.proficiencies },
    { id: 'spells', label: 'Spells', render: renderSpells, when: (c) => (c.spells || []).length > 0 },
    { id: 'equipment', label: 'Equipment', render: renderEquipment, when: (c) => !!c.equipment },
    { id: 'details', label: 'Details', render: renderDetails, when: (c) => !!c.details },
    { id: 'appearance', label: 'Appearance', render: renderAppearance, when: (c) => !!c.appearance },
    { id: 'backstory', label: 'Backstory', render: renderBackstory, when: (c) => !!c.backstory },
    { id: 'stories', label: 'Stories', render: renderStories, when: (c) => (c.stories || []).length > 0 },
    { id: 'reference', label: 'Reference', render: renderReference, when: () => true },
];

// ------------------------------------------------------------
// THE TABS — one drawing function per entry above
// ------------------------------------------------------------

// The "Druid 5 · Circle of the Land / ..." line under the name,
// with each class as a link. Multiple classes are joined with " / ".
function classLine(character) {
    return el('span', {},
        ...character.classes.flatMap((c, i) => {
            const part = el('span', {},
                wikiA(c.name, classUrl(c.name)),
                ` ${c.level}${c.subclass ? ` · ${c.subclass}` : ''}`);
            return i ? [' / ', part] : [part];
        }));
}

// One little number tile in the banner (AC, HP, Initiative...).
function quickStat(value, label) {
    return el('div', { class: 'quick-stat' },
        el('div', { class: 'value' }, value),
        el('div', { class: 'label' }, label),
    );
}

// The big name plate at the top: name, class/species/background line,
// player, (XP on some tabs), and the row of quick stat tiles.
// The live HP tile re-reads the tracker, so it always matches.
function bannerCard(character, d, withXP = false) {
    return el('div', { class: 'banner-card' },
        el('div', { class: 'banner-info' },
            el('h1', {}, character.name),
            el('p', { class: 'banner-sub' },
                classLine(character),
                ' · ',
                wikiA(character.species, speciesUrl(character.species)),
                ' · ',
                wikiA(character.background, backgroundUrl(character.background)),
                ` · Player: ${character.player}` +
                (withXP && character.experience ? ` · XP: ${character.experience}` : ''))),
        el('div', { class: 'quick-stats' },
            quickStat(character.combat.ac, 'AC'),
            quickStat(`${currentHp(character)}/${character.combat.hp.max}`, 'HP'),
            quickStat(signed(d.initiative.mod), 'Initiative'),
            quickStat(character.combat.speed.map((s) => s.value).join(', '), 'Speed'),
            quickStat(signed(d.proficiencyBonus), 'Prof.'),
            d.spellcasting ? quickStat(d.spellcasting.saveDC, 'Spell DC') : null,
            quickStat(d.passive.perception, 'Passive Perception'),
        ));
}

// OVERVIEW tab: personality boxes on the left; trackers and
// connections (Allies / Organizations / Enemies / Faith / Alignment)
// on the right. Pieces are skipped when the data doesn't have them.
function renderOverview(character, d) {
    const rightCol = [];
    if (hasTrackers(character, d)) {
        rightCol.push(sectionBlock('Resources', trackerCard(character, d)));
    }
    if (character.details) {
        const pairs = ['Allies', 'Organizations', 'Enemies', 'Faith', 'Alignment'].map((k) =>
            [k, character.details[k]]);
        rightCol.push(sectionBlock('Connections', card('Allies & Organizations', defsTable(pairs))));
    }

    const cols = [];
    if (character.personality) {
        cols.push(sectionBlock('Personality', personalityGrid(character)));
    }
    if (rightCol.length) {
        cols.push(el('div', { class: 'section-block' }, ...rightCol));
    }
    return [el('div', { class: 'wide-split' }, ...cols)];
}

// STATS tab: the six ability scores, saving throws, defenses &
// senses, and the full skill table (proficient skills get a glowing
// dot; the little letters show which ability backs each skill).
function renderStats(character, d) {
    const fragments = [
        sectionBlock('Ability Scores',
            el('div', { class: 'abilities' },
                ABILITY_KEYS.map((key) =>
                    el('div', { class: 'ability' },
                        el('div', { class: 'name' }, ABILITY_NAMES[key]),
                        el('div', { class: 'score' }, d.abilities[key].score),
                        el('div', { class: 'mod' }, signed(d.abilities[key].mod)),
                    )))),
    ];

    const savesCard = sectionBlock('Saving Throws',
        card(null, defsTable(ABILITY_KEYS.map((key) => [
            ABILITY_NAMES[key],
            el('span', {},
                d.savingThrows[key].proficient ? el('span', { class: 'dot', title: 'Proficient' }, '● ') : null,
                signed(d.savingThrows[key].mod)),
        ]))));

    const defensesCard = sectionBlock('Defenses & Senses',
        el('div', { class: 'grid cols-2' },
            card('Defense', defsTable([
                ['Armor Class', character.combat.ac],
                ['Initiative', `${signed(d.initiative.mod)}${d.initiative.featBonus ? ` (DEX ${signed(d.abilities.dex.mod)} + Alert ${signed(d.initiative.featBonus)})` : ''}`],
                ['Speed', character.combat.speed.map((s) => `${s.value} (${s.type})`).join(', ')],
                ['Hit Points', `${currentHp(character)} / ${character.combat.hp.max}${character.combat.hp.temp ? ` (+${character.combat.hp.temp} temp)` : ''}`],
                ['Hit Dice', `${character.combat.hitDice.total}${character.combat.hitDice.die}`],
            ])),
            card('Senses', defsTable([
                ['Passive Perception', d.passive.perception],
                ['Passive Insight', d.passive.insight],
                ['Passive Investigation', d.passive.investigation],
                ['Proficiency Bonus', signed(d.proficiencyBonus)],
                ['Level', d.level],
            ]))));

    const skillRows = Object.values(d.skills).map((s) => el('tr', {},
        el('td', {}, s.proficient ? el('span', { class: 'dot', title: 'Proficient' }, '● ') : el('span', { class: 'dim' }, '○ '), s.name),
        el('td', { class: 'dim' }, ABILITY_NAMES[s.ability].slice(0, 3).toUpperCase()),
        el('td', { class: 'center' }, signed(s.mod)),
    ));

    const skillsCard = sectionBlock('Skills',
        card(null, el('div', { class: 'table-wrap' },
            el('table', {},
                el('thead', {}, el('tr', {}, el('th', {}, 'Skill'), el('th', {}, 'Ability'), el('th', { class: 'center' }, 'Bonus'))),
                el('tbody', {}, skillRows)))));

    fragments.push(el('div', { class: 'wide-split' },
        el('div', { class: 'section-block' }, savesCard, defensesCard),
        skillsCard));

    return fragments;
}

// ATTACKS tab: one table row per attack. If the attack's name matches
// a known spell, it links to that spell's page; otherwise it links to
// the general weapons page.
function renderAttacks(character) {
    const spellNames = new Set((character.spells || []).map((s) => s.name.toLowerCase()));
    const rows = character.attacks.map((a) => el('tr', {},
        el('td', {}, spellNames.has(a.name.toLowerCase())
            ? wikiA(a.name, spellUrl(a.name))
            : wikiA(a.name, weaponsUrl())),
        el('td', {}, a.hit),
        el('td', {}, a.damage),
        el('td', { class: 'dim' }, a.notes || '—')));
    const table = el('table', {},
        el('thead', {}, el('tr', {},
            el('th', {}, 'Name'), el('th', {}, 'Hit'), el('th', {}, 'Damage / Type'), el('th', {}, 'Notes'))),
        el('tbody', {}, rows));
    return [sectionBlock('Weapon Attacks & Cantrips', card(null, el('div', { class: 'table-wrap' }, table)))];
}

// ACTIONS tab: standard actions as clickable chips (the ones with an
// official 2024 rules definition link out; the rest are plain text),
// bonus actions and special abilities as fold-out panels, and the
// tracker box on the right.
function renderActions(character, d) {
    const a = character.actions;
    const leftCol = [
        sectionBlock('Actions',
            card('Standard Actions', el('div', { class: 'chips' },
                a.standard.map((name) => {
                    const url = rulesGlossaryActionUrl(name);
                    return url
                        ? el('a', { class: 'chip', href: url, target: '_blank', rel: 'noopener noreferrer' }, name)
                        : el('span', { class: 'chip' }, name);
                })))),
    ];

    if (a.bonus?.length) {
        leftCol.push(sectionBlock('Bonus Actions',
            ...a.bonus.map((b) => el('details', { class: 'feature', open: true },
                el('summary', {}, `${b.name} `, el('span', { class: 'ref' }, b.uses || '')),
                el('div', { class: 'body' },
                    el('p', {}, b.text),
                    b.rules ? el('ul', {}, b.rules.map((r) => el('li', {}, r))) : null)))));
    }

    const rightCol = [];
    if (a.special?.length) {
        rightCol.push(sectionBlock('Special',
            ...a.special.map((s) => el('details', { class: 'feature', open: true },
                el('summary', {}, s.name),
                el('div', { class: 'body' }, el('p', {}, s.text))))));
    }

    if (hasTrackers(character, d)) {
        rightCol.push(sectionBlock('Feature Trackers', trackerCard(character, d)));
    }

    return [el('div', { class: 'wide-split' },
        el('div', { class: 'section-block' }, ...leftCol),
        rightCol.length ? el('div', { class: 'section-block' }, ...rightCol) : null)];
}

// FEATURES tab: three columns — class features, species traits, and
// feats. Only the feats get wiki links (their names often have
// bracketed endings like "Magic Initiate (Druid)" that featUrl
// already knows how to strip).
function renderFeatures(character) {
    const f = character.features || {};
    const groups = [
        ['Class Features', f.class, false],
        ['Species Traits', f.species, false],
        ['Feats', f.feats, true],
    ];
    const cols = [];
    for (const [title, list, linkFeats] of groups) {
        if (!list?.length) continue;
        cols.push(sectionBlock(title,
            ...list.map((feat) => el('details', { class: 'feature' },
                el('summary', {},
                    linkFeats ? wikiA(feat.name, featUrl(feat.name)) : feat.name,
                    feat.ref ? el('span', { class: 'ref' }, `· ${feat.ref}`) : null),
                el('div', { class: 'body' },
                    feat.text ? el('p', {}, feat.text) : null,
                    feat.sub ? el('ul', {}, feat.sub.map((s) => el('li', {}, s))) : null)))));
    }
    return [el('div', { class: 'wide-split-3' }, ...cols)];
}

// PROFICIENCIES tab: "Armor", "Weapons", "Tools" become links to
// their wiki pages; other entries (like "Languages") stay plain text.
function renderProficiencies(character) {
    const pairs = Object.entries(character.proficiencies).map(([key, value]) => [
        wikiA(key, categoryUrl(key)),
        value,
    ]);
    return [sectionBlock('Proficiencies & Training', card(null, defsTable(pairs)))];
}

// If a spell's source mentions "druid", link it to the druid's full
// spell list on the wiki; otherwise it's just plain text.
function sourceLink(source) {
    return /druid/i.test(source) ? wikiA(source, spellListUrl('druid')) : source;
}

// SPELLS tab: a spellcasting summary card, a slots card, then one
// table per spell level (Cantrips first), each spell with its own
// prepare-checkbox and wiki link.
function renderSpells(character, d) {
    const sc = d.spellcasting;
    const fragments = [
        el('div', { class: 'grid cols-2' },
            card('Spellcasting', defsTable([
                ['Class', wikiA(sc.class, classUrl(sc.class))],
                ['Ability', ABILITY_NAMES[sc.ability]],
                ['Spell Save DC', sc.saveDC],
                ['Spell Attack Bonus', signed(sc.attackBonus)],
            ])),
            card('Spell Slots', ...slotTrackerRows(d), el('p', { class: 'dim' }, 'Slots are derived from your class level (full-caster table).'))),
    ];

    const levels = [...new Set(character.spells.map((s) => s.level))].sort((a, b) => a - b);
    for (const level of levels) {
        const label = level === 0 ? 'Cantrips (At Will)' : `${level}${level === 1 ? 'st' : level === 2 ? 'nd' : level === 3 ? 'rd' : 'th'} Level`;
        const rows = character.spells.filter((s) => s.level === level).map((s) => el('tr', {},
            el('td', {}, prepToggle(s.name)),
            el('td', {}, wikiA(s.name, spellUrl(s.name))),
            el('td', { class: 'dim' }, sourceLink(s.source)),
            el('td', {}, s.saveAttack),
            el('td', {}, s.time),
            el('td', {}, s.range),
            el('td', { class: 'dim' }, s.components),
            el('td', {}, s.duration),
            el('td', { class: 'dim' }, s.ref),
        ));
        fragments.push(sectionBlock(label, card(null, el('div', { class: 'table-wrap' },
            el('table', {},
                el('thead', {}, el('tr', {},
                    el('th', {}, 'Prep'), el('th', {}, 'Spell'), el('th', {}, 'Source'), el('th', {}, 'Save/Atk'),
                    el('th', {}, 'Time'), el('th', {}, 'Range'), el('th', {}, 'Comp'), el('th', {}, 'Duration'), el('th', {}, 'Ref'))),
                el('tbody', {}, rows))))));
    }
    return fragments;
}

// EQUIPMENT tab: gear tables on the left (each item linked through
// the equipment page lookup); carrying-capacity meter, coin pouch,
// and attunement list on the right. The meter turns red when the
// load crosses the encumbrance line.
function renderEquipment(character, d) {
    const gearCards = character.equipment.groups.map((group) =>
        card(group.name, el('div', { class: 'table-wrap' },
            el('table', {},
                el('thead', {}, el('tr', {},
                    el('th', {}, 'Name'), el('th', { class: 'center' }, 'Qty'), el('th', { class: 'center' }, 'Weight'))),
                el('tbody', {}, group.items.map((item) => el('tr', {},
                    el('td', {}, wikiA(item.name, equipmentUrl(item.name))),
                    el('td', { class: 'center' }, item.qty),
                    el('td', { class: 'center' }, item.weight ? `${item.weight} lb.` : '—'))))))));

    const c = d.carry;
    const pct = Math.min(100, Math.round((c.carried / c.capacity) * 100));

    const rightCol = [
        sectionBlock('Carrying Capacity',
            card('Load',
                defsTable([
                    ['Weight Carried', `${c.carried} lb.`],
                    ['Encumbers At', `${c.capacity} lb.`],
                    ['Push / Drag / Lift', `${c.push} lb.`],
                ]),
                el('div', { class: `meter${c.encumbered ? ' over' : ''}`, style: 'margin-top:0.8rem' },
                    el('span', { style: `width:${pct}%` })),
                el('p', { class: c.encumbered ? 'warn' : 'dim', style: 'margin-top:0.5rem' },
                    c.encumbered
                        ? `Over the encumbrance threshold by ${(c.carried - c.capacity).toFixed(1)} lb. (derived from STR × 15).`
                        : `${pct}% of carrying capacity used.`))),
        sectionBlock('Currency',
            card('Coins', el('div', { class: 'chips' },
                Object.entries(character.currency || {}).map(([k, v]) =>
                    el('span', { class: 'chip' }, `${v} ${k.toUpperCase()}`))))),
        sectionBlock('Attuned Magic Items',
            card('Attunement',
                character.equipment.attuned.length
                    ? el('ul', {}, character.equipment.attuned.map((i) => el('li', {}, i)))
                    : el('p', { class: 'dim' }, 'No attuned magic items currently.'))),
    ];

    return [el('div', { class: 'wide-split' },
        sectionBlock('Equipment', el('div', { class: 'grid cols-2' }, ...gearCards)),
        el('div', { class: 'section-block' }, ...rightCol))];
}

// DETAILS tab: the full basic-information list, plus the personality
// boxes again for convenience.
function renderDetails(character) {
    const cols = [
        sectionBlock('Character Details', card('Basic Information', defsTable(Object.entries(character.details)))),
    ];
    if (character.personality) {
        cols.push(sectionBlock('Personality', personalityGrid(character)));
    }
    return [el('div', { class: 'wide-split' }, ...cols)];
}

// APPEARANCE tab: the description written on a torn-out notebook page.
function renderAppearance(character) {
    return [sectionBlock('Character Appearance',
        cardThemed('notebook', null, el('div', { class: 'prose' }, el('p', {}, character.appearance))))];
}

// BACKSTORY tab: the story on a notebook page. If the character
// reads as a lycanthrope (see isLycanthrope below), an extra lore
// card appears with a guide to playing a werewolf.
function renderBackstory(character) {
    const fragments = [sectionBlock('Background Story',
        cardThemed('notebook', 'Backstory', el('div', { class: 'prose' }, el('p', {}, character.backstory))))];
    if (isLycanthrope(character)) {
        fragments.push(sectionBlock('Species Lore',
            card('Lycanthropy',
                el('p', { class: 'prose' },
                    `${character.name} carries the lycan (werewolf) curse in their blood — the tufted wolf ears, the tail, and the paw-print markings stay with them even in human form. The guide below covers how lycanthropy works at the table and what it means to play a lycanthrope.`),
                el('p', {}, wikiA('Embracing Your Wild Side: Playing as a Lycanthrope — D&D Beyond', LYCANTHROPE_GUIDE)))));
    }
    return fragments;
}

// STORIES tab: one notebook page per story in the data file.
function renderStories(character) {
    return [sectionBlock('Stories',
        ...character.stories.map((s) =>
            cardThemed('notebook', s.title, el('div', { class: 'prose story-card' }, el('p', {}, s.text)))))];
}

// The werewolf sniffer: a pattern that matches any word starting with
// "lycan", "lycanthrope", or "lycanthropy", case-insensitively.
const LYCAN_RE = /\b(?:lycan|lycanthrope|lycanthropy)\b/i;

// Glues the likely hiding places into one big blob of text (species,
// appearance, backstory, species traits) and sniffs it for those
// words. No flag in the data file needed — the wording is the flag.
function isLycanthrope(character) {
    const haystack = [
        character.species,
        character.appearance,
        character.backstory,
        ...(character.features?.species || []).map((f) => `${f.name} ${f.text || ''}`),
    ].filter(Boolean).join(' ');
    return LYCAN_RE.test(haystack);
}

// Works out which wiki pages this character actually needs, so the
// Reference tab can list them. It walks the character's own data —
// classes, spell list, species, background, feats — and collects one
// link per page, skipping duplicates.
function neededReferences(character) {
    const seen = new Set();
    const refs = [];
    const add = (label, url) => {
        if (!url || seen.has(label)) return;
        seen.add(label);
        refs.push([label, url]);
    };
    for (const c of character.classes || []) {
        add(`${c.name} (class)`, classUrl(c.name));
        if (c.subclass) add(c.subclass, classUrl(c.name));
    }
    if (character.spellcasting) add(`${character.spellcasting.class} spell list`, spellListUrl(character.spellcasting.class));
    if (character.species) add(`${character.species} (lineage)`, speciesUrl(character.species));
    if (character.background) add(`${character.background} (background)`, backgroundUrl(character.background));
    for (const feat of character.features?.feats || []) add(feat.name, featUrl(feat.name));
    return refs;
}

// REFERENCE tab: every section of the wiki sidebar as a chip
// (straight from the SIDEBAR map in links.js), next to the short list
// of pages this particular character uses.
function renderReference(character) {
    return [sectionBlock('Reference',
        el('div', { class: 'grid cols-2' },
            card('D&D 5e Wiki — Site Directory',
                el('p', { class: 'dim' }, 'Every section of the dnd5e.wikidot.com sidebar.'),
                el('div', { class: 'chips' },
                    Object.entries(SIDEBAR).map(([name, path]) =>
                        el('a', {
                            class: 'chip',
                            href: `${WIKI_BASE}${path}`,
                            target: '_blank',
                            rel: 'noopener noreferrer',
                        }, name)))),
            card('Needed for This Character',
                el('p', { class: 'dim' }, 'Wiki pages this character actually uses, derived from the sheet data.'),
                el('ul', {}, neededReferences(character).map(([label, url]) =>
                    el('li', {}, el('span', { class: 'dot', title: 'In use' }, '● '), wikiA(label, url)))))))];
}

// ------------------------------------------------------------
// DRAWING THE WHOLE PAGE
// ------------------------------------------------------------

// Rebuilds the tab bar (desktop pills) and the tab dropdown (phones),
// showing only the tabs this character qualifies for.
function renderNav(character) {
    const visible = SECTIONS.filter((s) => s.when(character));
    nav.replaceChildren(...visible.map((s) => el('a', {
        href: `#/${s.id}`,
    class: s.id === state.section ? 'active' : null,
    }, s.label)));
    sectionSelect.replaceChildren(...visible.map((s) =>
        el('option', { value: s.id }, s.label)));
    if (state.section) sectionSelect.value = state.section;
}

// Fills the character switcher dropdown with the manifest's roster.
function renderSelect() {
    charSelect.replaceChildren(...state.manifest.characters.map((c) =>
        el('option', { value: c.id }, c.name)));
    if (state.characterId) charSelect.value = state.characterId;
}

// The master redraw. Picks the requested tab (falling back to
// Overview if that tab doesn't apply to this character), repaints the
// banner, tab bar, and content, and — unless told otherwise — jumps
// back to the top of the page. keepScroll is used after tracker
// clicks so the page doesn't yank away mid-tick.
function render(keepScroll = false) {
    const character = state.characters.get(state.characterId);
    if (!character) {
        app.replaceChildren(el('p', { class: 'error' }, 'Character not found.'));
        return;
    }
    const d = derive(character);
    const section = SECTIONS.find((s) => s.id === state.section && s.when(character)) || SECTIONS[0];
    state.section = section.id;

    banner.replaceChildren(bannerCard(character, d, Boolean(section.withXP)));
    renderNav(character);
    app.replaceChildren(...section.render(character, d).filter(Boolean));
    if (!keepScroll) window.scrollTo({ top: 0 });
}

// ------------------------------------------------------------
// LOADING & THE WEB ADDRESS AS A BOOKMARK
// ------------------------------------------------------------

// Fetches a character's data file once and keeps it in memory, so
// switching tabs and characters never downloads the same file twice.
async function loadCharacter(entry) {
    if (state.characters.has(entry.id)) return state.characters.get(entry.id);
    const res = await fetch(`data/characters/${entry.file}`);
    if (!res.ok) throw new Error(`Failed to load ${entry.file}: ${res.status}`);
    const json = await res.json();
    state.characters.set(entry.id, json);
    return json;
}

// Reads the bit of the address after the "#". It looks like
// "#/spells@luna" — tab "@-character. This makes any view shareable
// as a plain link and lets the browser's back button work.
function parseHash() {
    return location.hash.replace(/^#\/?/, '') || 'overview';
}

// The router: every navigation (tab click, character switch, back
// button) funnels through here. It updates state from the address,
// makes sure the character's data is loaded, then redraws.
async function route() {
    const [sectionId, charParam] = parseHash().split('@');
    if (charParam && state.manifest.characters.some((c) => c.id === charParam)) {
        state.characterId = charParam;
        writeGlobal('lastChar', charParam);
    }
    state.section = sectionId || 'overview';
    try {
        const entry = state.manifest.characters.find((c) => c.id === state.characterId);
        await loadCharacter(entry);
        render();
    } catch (err) {
        app.replaceChildren(el('p', { class: 'error' }, `Could not load character: ${err.message}`));
    }
}

// ------------------------------------------------------------
// THE LISTENERS (what happens when you click things)
// ------------------------------------------------------------

// Picking a character: remember the choice, jump to that character's
// Overview tab, and redraw.
charSelect.addEventListener('change', () => {
    state.characterId = charSelect.value;
    writeGlobal('lastChar', state.characterId);
    location.hash = `#/overview@${state.characterId}`;
    void route();
});

// Picking a tab from the dropdown (the phone version of the tab bar).
sectionSelect.addEventListener('change', () => {
    location.hash = `#/${sectionSelect.value}@${state.characterId}`;
    void route();
});

// Any address change — tab pills, back/forward buttons, pasted
// links — lands here and re-routes.
window.addEventListener('hashchange', () => {
    void route();
});

// ------------------------------------------------------------
// STARTUP
// ------------------------------------------------------------

// Runs once when the page opens: load the character list, reopen the
// character you had last time, set a starting address if there isn't
// one, and draw the sheet. If the list can't be fetched (usually
// because the folder was opened as a file instead of served over
// HTTP), show a friendly hint instead of a broken sheet.
(async function init() {
    try {
        const res = await fetch('data/characters.json');
        state.manifest = await res.json();
    } catch {
        app.replaceChildren(el('p', { class: 'error' }, 'Could not load character manifest. Serve this folder over HTTP (e.g. `python3 -m http.server`).'));
        return;
    }
    state.characterId = readGlobal('lastChar', null) || state.manifest.characters[0]?.id || null;
    renderSelect();
    if (!location.hash) location.hash = `#/overview@${state.characterId}`;
    await route();
})();