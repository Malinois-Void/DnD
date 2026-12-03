// ============================================================
// links.js - THE WEB-ADDRESS BUILDER
//
// The sheet turns names (like the spell "Moonbeam") into clickable links
// to the D&D 5e wiki. This file contains the recipes for building those
// web addresses. Because the recipes are patterns, nothing needs updating
// when a new spell is added: type the spell name and the link works.
// ============================================================

// The start of every wiki address. All the links below are glued onto this.
export const WIKI_BASE = 'https://dnd5e.wikidot.com/';

// The "Reference" tab shows a button for each section of the wiki's menu.
// Left = the button's label. Right = where on the wiki front page to jump to
// ('' means the top of the page; '#toc2' means "jump to section number 2").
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

// A guide to playing a werewolf character, shown on the Backstory tab when the character is a lycanthrope.
export const LYCANTHROPE_GUIDE = 'https://www.dndbeyond.com/posts/973-embracing-your-wild-side-playing-as-a-lycanthrope';

// The official 2024 rules dictionary on D&D Beyond (used for links on the Actions tab).
export const DDB_RULES_GLOSSARY_2024 = 'https://www.dndbeyond.com/sources/dnd/br-2024/rules-glossary';

// The wiki does not have one page per item. It groups items on category pages.
// This "lookup table" says which page each item lives on.
// Left = the item name in "slug" form (lowercase, dashes). Right = the wiki page.
// Example: a Shield links to the "armor" page.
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

// If an item is not in the table above (a torch, a rope...), send it to the general gear page.
const EQUIPMENT_DEFAULT = 'adventuring-gear';

// For the words "Armor", "Weapons" and "Tools" on the Proficiencies tab:
// which wiki page each one links to.
const CATEGORY_PAGES = {
    'Armor': 'armor',
    'Weapons': 'weapons',
    'Tools': 'tools',
};

// Feats that have no page on the wiki. They are shown as plain text instead of a broken link.
// (A "Set" is just a list that holds each item once.)
const FEAT_NO_PAGE = new Set([
    'criminal-ability-score-improvements',
]);

// Turns any name into a "slug", the web-address-friendly form.
// "Magic Initiate" -> "magic-initiate"
// It makes everything lowercase, swaps any run of odd characters or spaces for ONE dash,
// and trims dashes off the start and end.
export function slugify(name) {
    return String(name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

// Link to a spell page. Example: "Ice Knife" -> https://dnd5e.wikidot.com/spell:ice-knife
export function spellUrl(name) {
    return `${WIKI_BASE}spell:${slugify(name)}`;
}

// Link to a class's full spell list. Example: "Druid" -> .../spells:druid
export function spellListUrl(list) {
    return `${WIKI_BASE}spells:${slugify(list)}`;
}

// Link to a class page. Example: "Druid" -> .../druid
export function classUrl(name) {
    return `${WIKI_BASE}${slugify(name)}`;
}

// Link to a species page. (The wiki calls species "lineage".) Example: "Human" -> .../lineage:human
export function speciesUrl(name) {
    return `${WIKI_BASE}lineage:${slugify(name)}`;
}

// Link to a background page. Example: "Criminal" -> .../background:criminal
export function backgroundUrl(name) {
    return `${WIKI_BASE}background:${slugify(name)}`;
}

// Link to a feat page. Example: "Alert" -> .../feat:alert
// The .replace() first chops off a bracketed ending, so "Magic Initiate (Druid)" is looked up as "Magic Initiate".
// If the feat is on the "no page" list, return null (= "no link"), and the sheet shows plain text.
export function featUrl(name) {
    const slug = slugify(String(name).replace(/\s*\(.*?\)\s*$/, ''));
    if (FEAT_NO_PAGE.has(slug)) return null;
    return `${WIKI_BASE}feat:${slug}`;
}

// Link to the general weapons page (used for weapon attacks in the Attacks tab).
export function weaponsUrl() {
    return `${WIKI_BASE}weapons`;
}

// Link for an equipment item: look the item up in the table at the top; if it isn't there, use the general gear page.
// ("||" here means "or else use this instead")
export function equipmentUrl(name) {
    const page = EQUIPMENT_PAGES[slugify(name)] || EQUIPMENT_DEFAULT;
    return `${WIKI_BASE}${page}`;
}

// Link for the category words Armor / Weapons / Tools. Returns null (no link) for any other word,
// like "Languages".
export function categoryUrl(name) {
    const page = CATEGORY_PAGES[name];
    return page ? `${WIKI_BASE}${page}` : null;
}

// The basic actions (Attack, Dash, Dodge...) and where each one is explained in the official 2024 rules.
// Left = what the chip says. Right = the "anchor" (exact spot) on the glossary page.
// Actions NOT in this list (like "Two-Weapon Fighting") are shown as plain chips without a link.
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

// Builds the glossary link for an action name, or returns null when the action isn't in the list above.
// The "#" part makes the browser scroll straight to that spot on the page.
export function rulesGlossaryActionUrl(name) {
    const anchor = GLOSSARY_ACTIONS[name];
    return anchor ? `${DDB_RULES_GLOSSARY_2024}#${anchor}` : null;
}