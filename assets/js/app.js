import { ABILITY_KEYS, ABILITY_NAMES, derive, signed } from './rules.js';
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

const state = {
    manifest: null,
    characters: new Map(),
    characterId: null,
    section: 'overview',
};

const app = document.getElementById('app');
const nav = document.getElementById('section-nav');
const sectionSelect = document.getElementById('section-select');
const banner = document.getElementById('char-banner');
const charSelect = document.getElementById('char-select');

function flatten(kids, out = []) {
    for (const kid of kids) {
        if (Array.isArray(kid)) flatten(kid, out);
        else if (kid != null && kid !== false) out.push(kid);
    }
    return out;
}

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

function wikiA(name, url) {
    if (!url) return name;
    return el('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, name);
}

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

function h2(text) {
    return el('h2', { class: 'section-title' }, text);
}

function sectionBlock(title, ...children) {
    return el('div', { class: 'section-block' }, title ? h2(title) : null, ...children);
}

function card(title, ...children) {
    return cardThemed(null, title, ...children);
}

function cardThemed(theme, title, ...children) {
    return el('div', { class: theme ? `card ${theme}` : 'card' },
        title ? el('h3', {}, title) : null, ...children);
}

function defsTable(pairs) {
    const dl = el('dl', { class: 'defs' });
    for (const [key, value] of pairs) {
        if (value == null || value === '') continue;
        dl.append(el('dt', {}, key), el('dd', {}, value));
    }
    return dl;
}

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

function trackerRow(label, meta, id, max, theme = '') {
    return el('div', { class: 'tracker-row' },
        el('span', {}, label, el('span', { class: 'dim' }, meta)),
        pips(id, max, theme));
}

function hpBase(character) {
    const hp = character.combat?.hp;
    if (!hp?.max) return 0;
    return Math.max(0, Math.min(hp.max, Number(hp.current ?? hp.max) || 0));
}

function currentHp(character) {
    const hp = character.combat?.hp;
    if (!hp?.max) return 0;
    return Math.max(0, Math.min(hp.max, Number(store('hp', hpBase(character))) || 0));
}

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

function slotTrackerRows(d) {
    const slots = d.spellcasting?.slots;
    if (!slots?.length) return [];
    return slots.map((count, i) =>
        trackerRow(`Spell Slots · Level ${i + 1}`, ` (${count} slots)`, `slots:${i + 1}`, count, 'bloom'));
}

function hasTrackers(character, d) {
    return Boolean(character.resources?.length || d.spellcasting?.slots?.length || character.combat?.hp);
}

function trackerCard(character, d) {
    return card('Trackers',
        hpTrackerRow(character),
        ...(character.resources || []).map((r) => trackerRow(r.name, ` (${r.max} / ${r.recharge})`, `res:${r.id}`, r.max, 'paw')),
        ...slotTrackerRows(d));
}

function personalityGrid(character) {
    return el('div', { class: 'grid cols-2' },
        card('Traits', el('p', {}, character.personality.traits)),
        card('Ideals', el('p', {}, character.personality.ideals)),
        card('Bonds', el('p', {}, character.personality.bonds)),
        card('Flaws', el('p', {}, character.personality.flaws)),
    );
}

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

function classLine(character) {
    return el('span', {},
        ...character.classes.flatMap((c, i) => {
            const part = el('span', {},
                wikiA(c.name, classUrl(c.name)),
                ` ${c.level}${c.subclass ? ` · ${c.subclass}` : ''}`);
            return i ? [' / ', part] : [part];
        }));
}

function quickStat(value, label) {
    return el('div', { class: 'quick-stat' },
        el('div', { class: 'value' }, value),
        el('div', { class: 'label' }, label),
    );
}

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

function renderProficiencies(character) {
    const pairs = Object.entries(character.proficiencies).map(([key, value]) => [
        wikiA(key, categoryUrl(key)),
        value,
    ]);
    return [sectionBlock('Proficiencies & Training', card(null, defsTable(pairs)))];
}

function sourceLink(source) {
    return /druid/i.test(source) ? wikiA(source, spellListUrl('druid')) : source;
}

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

function renderDetails(character) {
    const cols = [
        sectionBlock('Character Details', card('Basic Information', defsTable(Object.entries(character.details)))),
    ];
    if (character.personality) {
        cols.push(sectionBlock('Personality', personalityGrid(character)));
    }
    return [el('div', { class: 'wide-split' }, ...cols)];
}

function renderAppearance(character) {
    return [sectionBlock('Character Appearance',
        cardThemed('notebook', null, el('div', { class: 'prose' }, el('p', {}, character.appearance))))];
}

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

function renderStories(character) {
    return [sectionBlock('Stories',
        ...character.stories.map((s) =>
            cardThemed('notebook', s.title, el('div', { class: 'prose story-card' }, el('p', {}, s.text)))))];
}

const LYCAN_RE = /\blycan\w*\b|\bwere\w+\b/i;

function isLycanthrope(character) {
    const haystack = [
        character.species,
        character.appearance,
        character.backstory,
        ...(character.features?.species || []).map((f) => `${f.name} ${f.text || ''}`),
    ].filter(Boolean).join(' ');
    return LYCAN_RE.test(haystack);
}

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

function renderSelect() {
    charSelect.replaceChildren(...state.manifest.characters.map((c) =>
        el('option', { value: c.id }, c.name)));
    if (state.characterId) charSelect.value = state.characterId;
}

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

async function loadCharacter(entry) {
    if (state.characters.has(entry.id)) return state.characters.get(entry.id);
    const res = await fetch(`data/characters/${entry.file}`);
    if (!res.ok) throw new Error(`Failed to load ${entry.file}: ${res.status}`);
    const json = await res.json();
    state.characters.set(entry.id, json);
    return json;
}

function parseHash() {
    return location.hash.replace(/^#\/?/, '') || 'overview';
}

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

charSelect.addEventListener('change', () => {
    state.characterId = charSelect.value;
    writeGlobal('lastChar', state.characterId);
    location.hash = `#/overview@${state.characterId}`;
    void route();
});

sectionSelect.addEventListener('change', () => {
    location.hash = `#/${sectionSelect.value}@${state.characterId}`;
    void route();
});

window.addEventListener('hashchange', () => {
    void route();
});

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