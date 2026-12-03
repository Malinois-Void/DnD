export const WIKI_BASE = 'https://dnd5e.wikidot.com/';

export const SIDEBAR = {
    'Frontpage': '',
    'Spells': '#toc0',
    'Races': '#toc2',
    'Backgrounds': '#toc3',
    'Heroic Chronicle': '#toc18',
    'Classes': '#toc19',
    'Items': '#toc67',
    'Feats': '#toc70',
    'Racial Feats': '#toc81',
    'Miscellaneous': '#toc85',
    'Homebrew': '#toc98',
    'UA': '#toc112',
};

export const LYCANTHROPE_GUIDE = 'https://www.dndbeyond.com/posts/973-embracing-your-wild-side-playing-as-a-lycanthrope';

export const DDB_RULES_GLOSSARY_2024 = 'https://www.dndbeyond.com/sources/dnd/br-2024/rules-glossary';

const EQUIPMENT_PAGES = {
    'unarmed-strike': 'weapons',
    'shield': 'armor',
    'shields': 'armor',
    'light-armor': 'armor',
    'medium-armor': 'armor',
    'heavy-armor': 'armor',
    'leather-armor': 'armor',
    'studded-leather-armor': 'armor',
    'simple-weapons': 'weapons',
    'martial-weapons': 'weapons',
    'quarterstaff': 'weapons',
    'sickle': 'weapons',
    'dagger': 'weapons',
    'herbalism-kit': 'tools',
    'thieves-tools': 'tools',
    'gaming-set': 'tools',
    'artisan-tools': 'tools',
    'musical-instrument': 'tools',
    'druidic-focus': 'wondrous-items',
    'bag-of-holding': 'wondrous-items',
};

const EQUIPMENT_DEFAULT = 'adventuring-gear';

const CATEGORY_PAGES = {
    'Armor': 'armor',
    'Weapons': 'weapons',
    'Tools': 'tools',
};

const FEAT_NO_PAGE = new Set([
    'criminal-ability-score-improvements',
]);

export function slugify(name) {
    return String(name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

export function spellUrl(name) {
    return `${WIKI_BASE}spell:${slugify(name)}`;
}

export function spellListUrl(list) {
    return `${WIKI_BASE}spells:${slugify(list)}`;
}

export function classUrl(name) {
    return `${WIKI_BASE}${slugify(name)}`;
}

export function speciesUrl(name) {
    return `${WIKI_BASE}lineage:${slugify(name)}`;
}

export function backgroundUrl(name) {
    return `${WIKI_BASE}background:${slugify(name)}`;
}

export function featUrl(name) {
    const slug = slugify(String(name).replace(/\s*\(.*?\)\s*$/, ''));
    if (FEAT_NO_PAGE.has(slug)) return null;
    return `${WIKI_BASE}feat:${slug}`;
}

export function weaponsUrl() {
    return `${WIKI_BASE}weapons`;
}

export function equipmentUrl(name) {
    const page = EQUIPMENT_PAGES[slugify(name)] || EQUIPMENT_DEFAULT;
    return `${WIKI_BASE}${page}`;
}

export function categoryUrl(name) {
    const page = CATEGORY_PAGES[name];
    return page ? `${WIKI_BASE}${page}` : null;
}

const GLOSSARY_ACTIONS = {
    'Attack': 'AttackAction',
    'Magic': 'MagicAction',
    'Dash': 'DashAction',
    'Disengage': 'DisengageAction',
    'Dodge': 'DodgeAction',
    'Help': 'HelpAction',
    'Hide': 'HideAction',
    'Ready': 'ReadyAction',
    'Search': 'SearchAction',
    'Utilize': 'UtilizeAction',
    'Study': 'StudyAction',
    'Influence': 'InfluenceAction',
    'Opportunity Attack': 'OpportunityAttacks',
    'Grapple': 'Grappling',
    'Shove': 'UnarmedStrike',
    'Improvise': 'ImprovisedWeapons',
};

export function rulesGlossaryActionUrl(name) {
    const anchor = GLOSSARY_ACTIONS[name];
    return anchor ? `${DDB_RULES_GLOSSARY_2024}#${anchor}` : null;
}