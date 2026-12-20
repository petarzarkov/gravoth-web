import type {
  Aura,
  BuildDocument,
  GearItem,
  SkillGem,
} from '@gravoth/contracts';

/**
 * A stored build's true skill and item levels. Until v0.15.5 the game clamped skill, support and aura levels to 40 and
 * item levels to 100 (the contract's old caps) and kept a higher number in `extras.uncapped`: `skills` by the skill's
 * id (an aura is a skill on the bar, so it is there by its id too), `gear` by the item's slot (`BuildSnapshotJson.cs`
 * in the game's repository). Since v0.15.5 the game sends levels to 70 and 130 itself and keeps only what is past them
 * there. The website shows the higher of the two numbers; the stored JSON stays as the game sent it.
 */
export interface UncappedLevels {
  readonly skills: ReadonlyMap<string, number>;
  readonly gear: ReadonlyMap<string, number>;
}

/** Far past any level the game has; a number beyond it is not a level. */
const MAX_LEVEL = 9_999;

const levelsOf = (value: unknown): Map<string, number> => {
  const found = new Map<string, number>();
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return found;
  for (const [key, level] of Object.entries(value))
    if (
      typeof level === 'number' &&
      Number.isInteger(level) &&
      level >= 1 &&
      level <= MAX_LEVEL
    )
      found.set(key, level);
  return found;
};

/** `extras.uncapped` as read from a build: whatever is not a level by a key is left out. */
export const uncappedLevels = (extras: BuildDocument): UncappedLevels => {
  const uncapped = extras['uncapped'];
  const document =
    typeof uncapped === 'object' &&
    uncapped !== null &&
    !Array.isArray(uncapped)
      ? (uncapped as BuildDocument)
      : {};
  return {
    skills: levelsOf(document['skills']),
    gear: levelsOf(document['gear']),
  };
};

const higher = (level: number, uncapped: number | undefined): number =>
  uncapped === undefined || uncapped <= level ? level : uncapped;

/** The build with each skill's, aura's and item's level raised to its `extras.uncapped` number where that is higher. */
export const withTrueLevels = <
  T extends {
    readonly skills: readonly SkillGem[];
    readonly auras: readonly Aura[];
    readonly gear: readonly GearItem[];
    readonly extras: BuildDocument;
  },
>(
  build: T,
): T => {
  const { skills, gear } = uncappedLevels(build.extras);
  if (skills.size === 0 && gear.size === 0) return build;
  return {
    ...build,
    skills: build.skills.map((skill) => ({
      ...skill,
      level: higher(skill.level, skills.get(skill.id)),
    })),
    auras: build.auras.map((aura) => ({
      ...aura,
      level: higher(aura.level, skills.get(aura.id)),
    })),
    gear: build.gear.map((item) => ({
      ...item,
      itemLevel: higher(item.itemLevel, gear.get(item.slot)),
    })),
  };
};
