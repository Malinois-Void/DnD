// ============================================================
// rules.js - THE CALCULATOR
//
// This file does the D&D math. You type a character's basic numbers
// (like Strength 8) in the data file, and this file works out everything
// that depends on them (the +/- modifier, saving throws, skill bonuses,
// spell save DC, spell slots, carrying capacity...).
//
// "export" in front of a line means "other files are allowed to use this".
// app.js imports (borrows) these pieces.
// ============================================================

// The short codes used for the six abilities, in the order they are shown on the sheet.
export const ABILITY_KEYS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

// Turns those short codes into the full names that are shown on screen.
export const ABILITY_NAMES = {
    str: 'Strength',
    dex: 'Dexterity',
    con: 'Constitution',
    int: 'Intelligence',
    wis: 'Wisdom',
    cha: 'Charisma',
};

// All 18 D&D skills. For each one: the nice name and WHICH ability it is based on.
// Example: Stealth is based on Dexterity, so a high Dexterity makes her stealthier.
export const SKILLS = {
    acrobatics: { name: 'Acrobatics', ability: 'dex' },
    'animal-handling': { name: 'Animal Handling', ability: 'wis' },
    arcana: { name: 'Arcana', ability: 'int' },
    athletics: { name: 'Athletics', ability: 'str' },
    deception: { name: 'Deception', ability: 'cha' },
    history: { name: 'History', ability: 'int' },
    insight: { name: 'Insight', ability: 'wis' },
    intimidation: { name: 'Intimidation', ability: 'cha' },
    investigation: { name: 'Investigation', ability: 'int' },
    medicine: { name: 'Medicine', ability: 'wis' },
    nature: { name: 'Nature', ability: 'int' },
    perception: { name: 'Perception', ability: 'wis' },
    performance: { name: 'Performance', ability: 'cha' },
    persuasion: { name: 'Persuasion', ability: 'cha' },
    religion: { name: 'Religion', ability: 'int' },
    'sleight-of-hand': { name: 'Sleight of Hand', ability: 'dex' },
    stealth: { name: 'Stealth', ability: 'dex' },
    survival: { name: 'Survival', ability: 'wis' },
};

// The official spell-slot chart for a "full caster" (like a Druid), from level 1 to 20.
// How to read it: the number on the left is the character level, and the list on the
// right is how many slots she has of each spell level, starting at spell level 1.
// Example: level 3 -> [4, 2] means four level-1 slots and two level-2 slots.
const FULL_CASTER_SLOTS = {
    1: [2],
    2: [3],
    3: [4, 2],
    4: [4, 3],
    5: [4, 3, 2],
    6: [4, 3, 3],
    7: [4, 3, 3, 1],
    8: [4, 3, 3, 2],
    9: [4, 3, 3, 3, 1],
    10: [4, 3, 3, 3, 2],
    11: [4, 3, 3, 3, 2, 1],
    12: [4, 3, 3, 3, 2, 1],
    13: [4, 3, 3, 3, 2, 1, 1],
    14: [4, 3, 3, 3, 2, 1, 1],
    15: [4, 3, 3, 3, 2, 1, 1, 1],
    16: [4, 3, 3, 3, 2, 1, 1, 1],
    17: [4, 3, 3, 3, 2, 1, 1, 1, 1],
    18: [4, 3, 3, 3, 3, 1, 1, 1, 1],
    19: [4, 3, 3, 3, 3, 2, 1, 1, 1],
    20: [4, 3, 3, 3, 3, 2, 2, 1, 1],
};

// Adds a "+" in front of positive numbers so bonuses look right: 3 becomes "+3", -1 stays "-1".
export function signed(n) {
    return n >= 0 ? `+${n}` : `${n}`;
}

// Turns an ability SCORE into its MODIFIER (the number you actually add to dice rolls).
// The D&D rule is: subtract 10, divide by 2, round DOWN.
// Examples: score 8 -> -1, score 10 -> 0, score 15 -> +2.
export function abilityMod(score) {
    return Math.floor((score - 10) / 2);
}

// The "proficiency bonus" is a bonus that grows as the character levels up:
// +2 at levels 1-4, +3 at levels 5-8, +4 at levels 9-12, and so on.
export function proficiencyBonus(level) {
    return 2 + Math.floor((level - 1) / 4);
}

// Works out the character's spell slots (no "export", so only used inside this file).
function spellSlots(character) {
    // Use the character's spellcasting info, or an empty one if they have none.
    const sc = character.spellcasting || {};
    // If the data file typed its own list, e.g. [4, 2], use it as it is.
    if (Array.isArray(sc.slots)) return sc.slots;
    // If the file says "full-caster", look the character's level up in the chart above.
    if (sc.slots === 'full-caster' || sc.table === 'full-caster') {
        return FULL_CASTER_SLOTS[totalLevel(character)] || [];
    }
    // Otherwise: no spell slots.
    return [];
}

// Adds up the levels of all the character's classes (a multi-class character
// like "Druid 3 / Rogue 2" has total level 5).
function totalLevel(character) {
    return (character.classes || []).reduce((sum, c) => sum + c.level, 0);
}

// THE MAIN JOB: take the raw character data and return a bundle of calculated numbers.
// app.js calls this every time it draws the page and stores the result as "d".
export function derive(character) {
    const level = totalLevel(character);
    const pb = proficiencyBonus(level);   // "pb" = proficiency bonus, used in many sums below

    // STEP 1: ability scores -> modifiers.
    // For each of the six abilities, keep the score and calculate its modifier.
    const abilities = {};
    for (const key of ABILITY_KEYS) {
        const score = character.abilities[key];
        abilities[key] = { score, mod: abilityMod(score) };
    }

    // STEP 2: saving throws = ability modifier, plus the proficiency bonus
    // if the character is trained in that save.
    const saveProfs = new Set(character.savingThrowProficiencies || []);
    const savingThrows = {};
    for (const key of ABILITY_KEYS) {
        const mod = abilities[key].mod + (saveProfs.has(key) ? pb : 0);
        savingThrows[key] = { mod, proficient: saveProfs.has(key) };
    }

    // STEP 3: skills = the modifier of the skill's ability, plus:
    //   - double the proficiency bonus if the character has "expertise"
    //   - the proficiency bonus if just trained
    //   - nothing if untrained
    const profs = new Set(character.skillProficiencies || []);
    const expertise = new Set(character.expertise || []);
    const skills = {};
    for (const [id, skill] of Object.entries(SKILLS)) {
        const proficient = profs.has(id);
        const expert = expertise.has(id);
        skills[id] = {
            ...skill,   // copies the name and ability from the SKILLS list above
            mod: abilities[skill.ability].mod + (expert ? pb * 2 : proficient ? pb : 0),
            proficient,
            expertise: expert,
        };
    }

    // STEP 4: spellcasting numbers (only if the character can cast spells; otherwise null = "nothing").
    //   Spell save DC     = 8 + proficiency bonus + spellcasting ability modifier
    //   Spell attack bonus = proficiency bonus + spellcasting ability modifier
    const spellcasting = character.spellcasting
        ? {
            ...character.spellcasting,
            abilityMod: abilities[character.spellcasting.ability].mod,
            saveDC: 8 + pb + abilities[character.spellcasting.ability].mod,
            attackBonus: pb + abilities[character.spellcasting.ability].mod,
            slots: spellSlots(character),
        }
        : null;

    // STEP 5: initiative (the roll that decides who goes first in a fight)
    // = Dexterity modifier + any extra bonus typed in the data file (Luna's +2 from the Alert feat).
    // If the file says initiative: false, there is no initiative at all.
    // (Note: other parts of the page assume initiative exists, so use false with care.)
    const combat = character.combat || {};
    const initiative =
        combat.initiative === false
            ? null
            : {
                mod: abilities.dex.mod + ((combat.initiative && combat.initiative.bonus) || 0),
                featBonus: (combat.initiative && combat.initiative.bonus) || 0,
            };

    // STEP 6: carrying capacity.
    //   capacity = Strength score x 15 pounds (above this she is "encumbered")
    //   push     = Strength score x 30 pounds (most she can push, drag or lift)
    const carry = {
        capacity: abilities.str.score * 15,
        push: abilities.str.score * 30,
    };
    // Add up the weight of every item in every equipment group.
    // ("?." and "|| []" mean: if there is no equipment, use an empty list instead of crashing.)
    const gearWeight = (character.equipment?.groups || [])
        .flatMap((g) => g.items)
        .reduce((sum, item) => sum + (item.weight || 0), 0);
    // Round to one decimal place (so 7.5000001 doesn't show up), then check whether she carries too much.
    carry.carried = Math.round(gearWeight * 10) / 10;
    carry.encumbered = carry.carried > carry.capacity;

    // FINAL: hand everything back as one bundle for app.js to display.
    return {
        level,
        proficiencyBonus: pb,
        abilities,
        savingThrows,
        skills,
        spellcasting,
        initiative,
        // "Passive" scores = what she notices without rolling: 10 + the skill bonus.
        passive: {
            perception: 10 + skills.perception.mod,
            insight: 10 + skills.insight.mod,
            investigation: 10 + skills.investigation.mod,
        },
        carry,
    };
}