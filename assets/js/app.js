import { ABILITY_KEYS, ABILITY_NAMES, derive, signed } from './rules.js';

const state = {
    manifest: null,
    characters: new Map(),
    characterId: null,
    section: 'overview',
};

const app = document.getElementById('app');
const nav = document.getElementById('section-nav');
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

function store(key, fallback) {
    const full = `codex:${state.characterId}:${key}`;
    try {
        const raw = localStorage.getItem(full);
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

function card(title, ...children) {
    return el('div', { class: 'card' }, title ? el('h3', {}, title) : null, ...children);
}

function defsTable(pairs) {
    const dl = el('dl', { class: 'defs' });
    for (const [key, value] of pairs) {
        if (value == null || value === '') continue;
        dl.append(el('dt', {}, key), el('dd', {}, value));
    }
    return dl;
}

function pips(id, max, invert = false) {
    const used = store(id, invert ? max : 0);
    const wrap = el('span', { class: 'pips', role: 'group', 'aria-label': id });
    for (let i = 0; i < max; i++) {
        const isUsed = invert ? i < max - used : i < used;
        const pip = el('button', {
            class: `pip${isUsed ? ' used' : ''}`,
            type: 'button',
            'aria-label': `${id} ${i + 1}`,
        });
        pip.addEventListener('click', () => {
            const current = store(id, invert ? max : 0);
            const next = invert ? max - (i + 1) : i + 1 === current ? i : i + 1;
            saveStore(id, next);
            render();
        });
        wrap.append(pip);
    }
    const reset = el('button', { class: 'reset', type: 'button' }, 'Reset');
    reset.addEventListener('click', () => {
        saveStore(id, invert ? max : 0);
        render();
    });
    return el('span', { class: 'tracker-row' }, wrap, reset);
}

function trackerRow(label, meta, id, max) {
    return el('div', { class: 'tracker-row' },
        el('span', {}, label, el('span', { class: 'dim' }, meta)),
        pips(id, max));
}

function prepToggle(spellName) {
    const prepared = store('prep', []);
    const list = Array.isArray(prepared) ? prepared : [];
    const checked = list.includes(spellName);
    const box = el('input', { type: 'checkbox', 'aria-label': `Prepare ${spellName}` });
    box.checked = checked;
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
    { id: 'overview', label: 'Overview', render: renderOverview, when: () => true },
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
];

function classLine(character) {
    return character.classes.map((c) => `${c.name} ${c.level}${c.subclass ? ` · ${c.subclass}` : ''}`).join(' / ');
}

function quickStat(value, label) {
    return el('div', { class: 'quick-stat' },
        el('div', { class: 'value' }, value),
        el('div', { class: 'label' }, label),
    );
}

function bannerCard(character, d, withXP = false) {
    return el('div', { class: 'banner-card' },
        el('h1', {}, character.name),
        el('p', { class: 'banner-sub' },
            `${classLine(character)} · ${character.species} · ${character.background} · Player: ${character.player}` +
            (withXP && character.experience ? ` · XP: ${character.experience}` : '')),
        el('div', { class: 'quick-stats' },
            quickStat(character.combat.ac, 'AC'),
            quickStat(`${character.combat.hp.current}/${character.combat.hp.max}`, 'HP'),
            quickStat(signed(d.initiative.mod), 'Initiative'),
            quickStat(character.combat.speed.map((s) => s.value).join(', '), 'Speed'),
            quickStat(signed(d.proficiencyBonus), 'Prof.'),
            d.spellcasting ? quickStat(d.spellcasting.saveDC, 'Spell DC') : null,
            quickStat(d.passive.perception, 'Passive Perception'),
        ));
}

function renderOverview(character, d) {
    banner.replaceChildren(bannerCard(character, d, true));

    const fragments = [];
    if (character.personality) {
        fragments.push(h2('Personality'));
        fragments.push(el('div', { class: 'grid cols-2' },
            card('Traits', el('p', {}, character.personality.traits)),
            card('Ideals', el('p', {}, character.personality.ideals)),
            card('Bonds', el('p', {}, character.personality.bonds)),
            card('Flaws', el('p', {}, character.personality.flaws)),
        ));
    }
    if (character.resources?.length) {
        fragments.push(h2('Resources'));
        fragments.push(card('Trackers',
            ...character.resources.map((r) => trackerRow(r.name, `(${r.max} / ${r.recharge})`, `res:${r.id}`, r.max))));
    }
    if (character.details) {
        const pairs = ['Allies', 'Organizations', 'Enemies', 'Faith', 'Alignment'].map((k) => [k, character.details[k]]);
        fragments.push(h2('Connections'));
        fragments.push(card('Allies & Organizations', defsTable(pairs)));
    }
    return fragments;
}

function renderStats(character, d) {
    banner.replaceChildren(bannerCard(character, d));
    const fragments = [h2('Ability Scores')];
    fragments.push(el('div', { class: 'abilities' },
        ABILITY_KEYS.map((key) =>
            el('div', { class: 'ability' },
                el('div', { class: 'name' }, ABILITY_NAMES[key]),
                el('div', { class: 'score' }, d.abilities[key].score),
                el('div', { class: 'mod' }, signed(d.abilities[key].mod)),
            )),
    ));

    fragments.push(h2('Saving Throws'));
    fragments.push(card(null, defsTable(ABILITY_KEYS.map((key) => [
        ABILITY_NAMES[key],
        el('span', {},
            d.savingThrows[key].proficient ? el('span', { class: 'dot', title: 'Proficient' }, '● ') : null,
            signed(d.savingThrows[key].mod)),
    ]))));

    fragments.push(h2('Skills'));
    const rows = Object.values(d.skills).map((s) => el('tr', {},
        el('td', {}, s.proficient ? el('span', { class: 'dot', title: 'Proficient' }, '● ') : el('span', { class: 'dim' }, '○ '), s.name),
        el('td', { class: 'dim' }, ABILITY_NAMES[s.ability].slice(0, 3).toUpperCase()),
        el('td', { class: 'center' }, signed(s.mod)),
    ));
    fragments.push(card(null, el('div', { class: 'table-wrap' },
        el('table', {},
            el('thead', {}, el('tr', {}, el('th', {}, 'Skill'), el('th', {}, 'Ability'), el('th', { class: 'center' }, 'Bonus'))),
            el('tbody', {}, rows)))));

    fragments.push(h2('Defenses & Senses'));
    fragments.push(el('div', { class: 'grid cols-2' },
        card('Defense', defsTable([
            ['Armor Class', character.combat.ac],
            ['Initiative', `${signed(d.initiative.mod)}${d.initiative.featBonus ? ` (DEX ${signed(d.abilities.dex.mod)} + Alert ${signed(d.initiative.featBonus)})` : ''}`],
            ['Speed', character.combat.speed.map((s) => `${s.value} (${s.type})`).join(', ')],
            ['Hit Points', `${character.combat.hp.current} / ${character.combat.hp.max}${character.combat.hp.temp ? ` (+${character.combat.hp.temp} temp)` : ''}`],
            ['Hit Dice', `${character.combat.hitDice.total}${character.combat.hitDice.die}`],
        ])),
        card('Senses', defsTable([
            ['Passive Perception', d.passive.perception],
            ['Passive Insight', d.passive.insight],
            ['Passive Investigation', d.passive.investigation],
            ['Proficiency Bonus', signed(d.proficiencyBonus)],
            ['Level', d.level],
        ])),
    ));
    return fragments;
}

function renderAttacks(character) {
    banner.replaceChildren(bannerCard(character, derive(character)));
    const rows = character.attacks.map((a) => el('tr', {},
        el('td', {}, a.name),
        el('td', {}, a.hit),
        el('td', {}, a.damage),
        el('td', { class: 'dim' }, a.notes || '—')));
    const table = el('table', {},
        el('thead', {}, el('tr', {},
            el('th', {}, 'Name'), el('th', {}, 'Hit'), el('th', {}, 'Damage / Type'), el('th', {}, 'Notes'))),
        el('tbody', {}, rows));
    return [h2('Weapon Attacks & Cantrips'), card(null, el('div', { class: 'table-wrap' }, table))];
}

function renderActions(character) {
    banner.replaceChildren(bannerCard(character, derive(character)));
    const a = character.actions;
    const fragments = [h2('Actions')];

    fragments.push(card('Standard Actions', el('div', { class: 'chips' },
        a.standard.map((name) => el('span', { class: 'chip' }, name)))));

    if (a.bonus?.length) {
        fragments.push(h2('Bonus Actions'));
        fragments.push(...a.bonus.map((b) => el('details', { class: 'feature' },
            el('summary', {}, `${b.name} `, el('span', { class: 'ref' }, b.uses || '')),
            el('div', { class: 'body' },
                el('p', {}, b.text),
                b.rules ? el('ul', {}, b.rules.map((r) => el('li', {}, r))) : null))));
    }

    if (a.special?.length) {
        fragments.push(h2('Special'));
        fragments.push(...a.special.map((s) => el('details', { class: 'feature' },
            el('summary', {}, s.name),
            el('div', { class: 'body' }, el('p', {}, s.text)))));
    }

    if (character.resources?.length) {
        fragments.push(h2('Feature Trackers'));
        fragments.push(card('Trackers',
            ...character.resources.map((r) => trackerRow(r.name, `(${r.max} / ${r.recharge})`, `res:${r.id}`, r.max))));
    }
    return fragments;
}

function renderFeatures(character) {
    banner.replaceChildren(bannerCard(character, derive(character)));
    const f = character.features || {};
    const fragments = [h2('Features & Traits')];
    const groups = [
        ['Class Features', f.class],
        ['Species Traits', f.species],
        ['Feats', f.feats],
    ];
    for (const [title, list] of groups) {
        if (!list?.length) continue;
        fragments.push(h2(title));
        fragments.push(...list.map((feat) => el('details', { class: 'feature' },
            el('summary', {}, feat.name, feat.ref ? el('span', { class: 'ref' }, `· ${feat.ref}`) : null),
            el('div', { class: 'body' },
                feat.text ? el('p', {}, feat.text) : null,
                feat.sub ? el('ul', {}, feat.sub.map((s) => el('li', {}, s))) : null))));
    }
    return fragments;
}

function renderProficiencies(character) {
    banner.replaceChildren(bannerCard(character, derive(character)));
    return [h2('Proficiencies & Training'), card(null, defsTable(Object.entries(character.proficiencies)))];
}

function renderSpells(character, d) {
    banner.replaceChildren(bannerCard(character, d));
    const sc = d.spellcasting;
    const fragments = [h2('Spellcasting')];
    fragments.push(card('Spellcasting', defsTable([
        ['Class', sc.class],
        ['Ability', ABILITY_NAMES[sc.ability]],
        ['Spell Save DC', sc.saveDC],
        ['Spell Attack Bonus', signed(sc.attackBonus)],
    ])));

    const slotRows = sc.slots.map((count, i) =>
        trackerRow(`Level ${i + 1}`, `(${count} slots)`, `slots:${i + 1}`, count));
    fragments.push(card('Spell Slots', ...slotRows, el('p', { class: 'dim' }, 'Slots are derived from your class level (full-caster table).')));

    const levels = [...new Set(character.spells.map((s) => s.level))].sort((a, b) => a - b);
    for (const level of levels) {
        const label = level === 0 ? 'Cantrips (At Will)' : `${level}${level === 1 ? 'st' : level === 2 ? 'nd' : level === 3 ? 'rd' : 'th'} Level`;
        fragments.push(h2(label));
        const rows = character.spells.filter((s) => s.level === level).map((s) => el('tr', {},
            el('td', {}, prepToggle(s.name)),
            el('td', {}, s.name),
            el('td', { class: 'dim' }, s.source),
            el('td', {}, s.saveAttack),
            el('td', {}, s.time),
            el('td', {}, s.range),
            el('td', { class: 'dim' }, s.components),
            el('td', {}, s.duration),
            el('td', { class: 'dim' }, s.ref),
        ));
        fragments.push(card(null, el('div', { class: 'table-wrap' },
            el('table', {},
                el('thead', {}, el('tr', {},
                    el('th', {}, 'Prep'), el('th', {}, 'Spell'), el('th', {}, 'Source'), el('th', {}, 'Save/Atk'),
                    el('th', {}, 'Time'), el('th', {}, 'Range'), el('th', {}, 'Comp'), el('th', {}, 'Duration'), el('th', {}, 'Ref'))),
                el('tbody', {}, rows)))));
    }
    return fragments;
}

function renderEquipment(character, d) {
    banner.replaceChildren(bannerCard(character, d));
    const fragments = [h2('Equipment')];
    for (const group of character.equipment.groups) {
        fragments.push(card(group.name, el('div', { class: 'table-wrap' },
            el('table', {},
                el('thead', {}, el('tr', {},
                    el('th', {}, 'Name'), el('th', { class: 'center' }, 'Qty'), el('th', { class: 'center' }, 'Weight'))),
                el('tbody', {}, group.items.map((item) => el('tr', {},
                    el('td', {}, item.name),
                    el('td', { class: 'center' }, item.qty),
                    el('td', { class: 'center' }, item.weight ? `${item.weight} lb.` : '—'))))))));
    }

    const c = d.carry;
    const pct = Math.min(100, Math.round((c.carried / c.capacity) * 100));
    fragments.push(h2('Carrying Capacity'));
    fragments.push(card('Load',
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
                : `${pct}% of carrying capacity used.`)));

    fragments.push(h2('Currency'));
    fragments.push(card('Coins', el('div', { class: 'chips' },
        Object.entries(character.currency || {}).map(([k, v]) =>
            el('span', { class: 'chip' }, `${v} ${k.toUpperCase()}`)))));

    fragments.push(h2('Attuned Magic Items'));
    fragments.push(card('Attunement',
        character.equipment.attuned.length
            ? el('ul', {}, character.equipment.attuned.map((i) => el('li', {}, i)))
            : el('p', { class: 'dim' }, 'No attuned magic items currently.')));
    return fragments;
}

function renderDetails(character) {
    banner.replaceChildren(bannerCard(character, derive(character)));
    const fragments = [h2('Character Details')];
    fragments.push(card('Basic Information', defsTable(Object.entries(character.details))));
    if (character.personality) {
        fragments.push(h2('Personality'));
        fragments.push(el('div', { class: 'grid cols-2' },
            card('Traits', el('p', {}, character.personality.traits)),
            card('Ideals', el('p', {}, character.personality.ideals)),
            card('Bonds', el('p', {}, character.personality.bonds)),
            card('Flaws', el('p', {}, character.personality.flaws)),
        ));
    }
    return fragments;
}

function renderAppearance(character) {
    banner.replaceChildren(bannerCard(character, derive(character)));
    return [h2('Character Appearance'), card(null, el('div', { class: 'prose' }, el('p', {}, character.appearance)))];
}

function renderBackstory(character) {
    banner.replaceChildren(bannerCard(character, derive(character)));
    return [h2('Background Story'), card(null, el('div', { class: 'prose' }, el('p', {}, character.backstory)))];
}

function renderStories(character) {
    banner.replaceChildren(bannerCard(character, derive(character)));
    const fragments = [h2('Stories')];
    fragments.push(...character.stories.map((s) =>
        card(s.title, el('div', { class: 'prose story-card' }, el('p', {}, s.text)))));
    return fragments;
}

function renderNav(character) {
    nav.replaceChildren(...SECTIONS
        .filter((s) => s.when(character))
        .map((s) => el('a', {
            href: `#/${s.id}`,
            class: s.id === state.section ? 'active' : null,
        }, s.label)));
}

function renderSelect() {
    charSelect.replaceChildren(...state.manifest.characters.map((c) =>
        el('option', { value: c.id }, c.name)));
    if (state.characterId) charSelect.value = state.characterId;
}

function render() {
    const character = state.characters.get(state.characterId);
    if (!character) {
        app.replaceChildren(el('p', { class: 'error' }, 'Character not found.'));
        return;
    }
    const d = derive(character);
    const section = SECTIONS.find((s) => s.id === state.section && s.when(character)) || SECTIONS[0];
    state.section = section.id;

    banner.replaceChildren();
    renderNav(character);
    app.replaceChildren(...section.render(character, d).filter(Boolean));
    window.scrollTo({ top: 0 });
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
    const id = location.hash.replace(/^#\/?/, '');
    return id || 'overview';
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

window.addEventListener('hashchange', () => {
    void route();
});

(async function init() {
    try {
        const res = await fetch('data/characters.json');
        state.manifest = await res.json();
    } catch (err) {
        app.replaceChildren(el('p', { class: 'error' }, 'Could not load character manifest. Serve this folder over HTTP (e.g. `python3 -m http.server`).'));
        return;
    }
    state.characterId = readGlobal('lastChar', null) || state.manifest.characters[0]?.id || null;
    renderSelect();
    if (!location.hash) location.hash = `#/overview@${state.characterId}`;
    await route();
})();