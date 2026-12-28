# Plan: the game database and the look

## The game database

Players search anything in the game. Built so far: skills and supports, how it
works is in `docs/architecture.md`, and how to refresh it at a release in
`docs/deploy.md`. This page is what is left.

### The next categories

| Category                 | Where, under `game/Assets/Gravoth/Core`                          |
| ------------------------ | ---------------------------------------------------------------- |
| Talents (381), keystones | `Content/TalentTreeData.cs`, `FamilyKeystones.cs`, `Talents/`    |
| Ascendancies             | `Content/Ascendancies.cs`, `Ascendancies.Families.cs`            |
| Item bases, affixes      | `Content/ItemBases.cs`, `Affixes.cs`                             |
| Uniques                  | `Content/Uniques.cs` (`Known` joins the other files)             |
| Gems, jewels, materials  | `Items/Gems.cs`, `Jewels.cs`, `Currency.cs`, `CraftMaterials.cs` |
| Monsters, areas, charts  | `Content/Monsters.cs`, `World/AreaDef.cs`, `Content/Charts`      |
| Trials, quests, gifts    | `Content/Trials.cs`, `Quests/`, `Content/CampaignGifts.cs`       |
| Keywords                 | `Content/Keywords.cs`                                            |

For each: a list in `scripts/database/Program.cs`, its pages in
`src/site/database.ts` and `src/pages/database.tsx`, its entries in
`SEARCH_ENTRIES`. What the first two taught:

- Take the words from the game's own `Items/ItemText.cs` and
  `Skills/SkillText.cs`, so a page says what the card in the game says.
- Export what a player can have. A support cut from a level 12 stone starts at
  Tier II, so its Tier I card is one nobody sees.
- Lists marked `Known` hold content that may not be live yet; `Available`,
  `Live` and `All` can differ. Check each list's comment before exporting it.
- Export a released version, never a branch.
- Only items have pictures here today (`public/img/items`,
  `src/item-icons.json`); the skills have none.

### Rules

- Names of late bosses are fine. No story text beyond the store listing's.
- No source files of bought art packs. The item icons already here are fine.
- Text short and plain. No tracking, no outside fonts or scripts.

### Open questions

- Whether small talent nodes get a page each, or only notables and keystones.
- How much to say about monsters and quests without spoiling them.
- What stands in for a picture where there is none.
- Where the database goes in the menu on a phone. The header has no room for a
  third link at 360 px, so it is in the footer and on the start page.

## The look

First a plan with pictures, then the work: one page showing the start page, the
boards, a build page and the database, today and as proposed. Nothing is
rebuilt before the developer has seen it. The present style is the base: dark,
gold, never dark text on gold.

Pictures so far, on the development machine only: the site before this work in
`~/ai/m5-scratch/web170_look/before`, and as it is now in
`~/ai/m5-scratch/web170_look/after`.
