export const ABILITY_KEYS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

export const ABILITY_NAMES = {
    str: 'Strength',
    dex: 'Dexterity',
    con: 'Constitution',
    int: 'Intelligence',
    wis: 'Wisdom',
    cha: 'Charisma',
};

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

export function signed(n) {
    return n >= 0 ? `+${n}` : `${n}`;
}

export function abilityMod(score) {
    return Math.floor((score - 10) / 2);
}

export function proficiencyBonus(level) {
    return 2 + Math.floor((level - 1) / 4);
}

export function spellSlots(character) {
    const sc = character.spellcasting || {};
    if (Array.isArray(sc.slots)) return sc.slots;
    if (sc.slots === 'full-caster' || sc.table === 'full-caster') {
        return FULL_CASTER_SLOTS[totalLevel(character)] || [];
    }
    return [];
}

export function totalLevel(character) {
    return (character.classes || []).reduce((sum, c) => sum + c.level, 0);
}

export function derive(character) {
    const level = totalLevel(character);
    const pb = proficiencyBonus(level);
    const abilities = {};
    for (const key of ABILITY_KEYS) {
        const score = character.abilities[key];
        abilities[key] = { score, mod: abilityMod(score) };
    }

    const saveProfs = new Set(character.savingThrowProficiencies || []);
    const savingThrows = {};
    for (const key of ABILITY_KEYS) {
        const mod = abilities[key].mod + (saveProfs.has(key) ? pb : 0);
        savingThrows[key] = { mod, proficient: saveProfs.has(key) };
    }

    const profs = new Set(character.skillProficiencies || []);
    const expertise = new Set(character.expertise || []);
    const skills = {};
    for (const [id, skill] of Object.entries(SKILLS)) {
        const proficient = profs.has(id);
        const expert = expertise.has(id);
        skills[id] = {
            ...skill,
            mod: abilities[skill.ability].mod + (expert ? pb * 2 : proficient ? pb : 0),
            proficient,
            expertise: expert,
        };
    }

    const spellcasting = character.spellcasting
        ? {
            ...character.spellcasting,
            abilityMod: abilities[character.spellcasting.ability].mod,
            saveDC: 8 + pb + abilities[character.spellcasting.ability].mod,
            attackBonus: pb + abilities[character.spellcasting.ability].mod,
            slots: spellSlots(character),
        }
        : null;

    const combat = character.combat || {};
    const initiative =
        combat.initiative === false
            ? null
            : {
                mod: abilities.dex.mod + ((combat.initiative && combat.initiative.bonus) || 0),
                featBonus: (combat.initiative && combat.initiative.bonus) || 0,
            };

    const carry = {
        capacity: abilities.str.score * 15,
        push: abilities.str.score * 30,
    };
    const gearWeight = (character.equipment?.groups || [])
        .flatMap((g) => g.items)
        .reduce((sum, item) => sum + (item.weight || 0), 0);
    carry.carried = Math.round(gearWeight * 10) / 10;
    carry.encumbered = carry.carried > carry.capacity;

    return {
        level,
        proficiencyBonus: pb,
        abilities,
        savingThrows,
        skills,
        spellcasting,
        initiative,
        passive: {
            perception: 10 + skills.perception.mod,
            insight: 10 + skills.insight.mod,
            investigation: 10 + skills.investigation.mod,
        },
        carry,
    };
}