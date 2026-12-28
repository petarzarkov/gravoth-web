# Plan: the game database and the look

Not started. The public pages, their head tags, the sitemap and the API's
redirect are done (`docs/architecture.md`, `docs/deploy.md`). This page is what
is known for the two steps after that, so another session can pick them up.

## The game database

Players search anything in the game: skills, supports, talents, ascendancies,
items, uniques, affixes, gems, jewels, crafting materials, monsters, areas,
quests, keywords. One search box, one page per category, one page per entry.

### 1. The export, in the game's repository

- Branch `webdata170` (not made yet), as a light checkout next to the other
  lanes in `~/ai/m5-scratch/lanes170`; that folder's `RULES.md` applies.
- A small .NET program on `Gravoth.Core.Headless` that writes JSON.
  `scripts/item-icons/Program.cs` here already reads `ItemBases.Known` (162)
  and `Uniques.Known` (78) that way. The game's `docs/build-guides.md` shows
  the other half: a generated file and a test that fails while it is stale.
- Export a released version, never a branch: players must read what they play.
  Today that is v0.16.0. v0.17.0 changes much of the content, so expect to
  export again at its release.
- Take the words from the game's own `Items/ItemText.cs` and
  `Skills/SkillText.cs`, so a page says what the card in the game says.
- Lists marked `Known` hold content that may not be live yet; `Available` and
  `All` can differ from it. Check each list's comment before exporting it.

| Category                 | Where, under `game/Assets/Gravoth/Core`                          |
| ------------------------ | ---------------------------------------------------------------- |
| Skills, auras            | `Content/HeroSkills.cs`, `FamilySkills.cs`, `DepthSkills.cs`     |
| Supports                 | `Content/Supports.cs`                                            |
| Talents (381), keystones | `Content/TalentTreeData.cs`, `FamilyKeystones.cs`, `Talents/`    |
| Ascendancies             | `Content/Ascendancies.cs`, `Ascendancies.Families.cs`            |
| Item bases, affixes      | `Content/ItemBases.cs`, `Affixes.cs`                             |
| Uniques                  | `Content/Uniques.cs` (`Known` joins the other files)             |
| Gems, jewels, materials  | `Items/Gems.cs`, `Jewels.cs`, `Currency.cs`, `CraftMaterials.cs` |
| Monsters, areas, charts  | `Content/Monsters.cs`, `World/AreaDef.cs`, `Content/Charts`      |
| Trials, quests, gifts    | `Content/Trials.cs`, `Quests/`, `Content/CampaignGifts.cs`       |
| Keywords                 | `Content/Keywords.cs`                                            |

### 2. The data's shape

One JSON file per category, each entry with:

- `id`: the game's own id, which never changes;
- `name`, `category`, `tags`, and `level` where it has one;
- `lines`: the card's text, line by line;
- `links`: ids of related entries (a support and its skills, a unique and its
  base);
- `icon`: a key, when a picture exists. Only items have pictures here today
  (`public/img/items`, `src/item-icons.json`).

And one small index for the search: name, category, address.

### 3. The pages

- Add them to the table in `apps/web/src/site/pages.ts`. The build then gives
  each one real HTML, head tags and a sitemap line, and `site.test.ts` checks
  it.
- The search runs in the browser on the index file, loaded when the box is
  first used, and forgives typing errors. No server, no outside service.
- Keep the entries out of the main script: a page carries only its own entry.
- Each page repeats Mantine's inline styles (the start page's HTML is 53 KB,
  9 KB compressed). With hundreds of pages, measure the build and try plainer
  HTML for entries first. Cloudflare Pages allows 20,000 files.

### Rules

- Names of late bosses are fine. No story text beyond the store listing's.
- No source files of bought art packs. The item icons already here are fine.
- Text short and plain. No tracking, no outside fonts or scripts.

### Open questions

- Where the JSON is committed, and which release step refreshes it.
- The addresses, for example `/database/skills/<id>`. Settle them before the
  first deploy, because search engines keep them.
- Whether small talent nodes get a page each, or only notables and keystones.
- How much to say about monsters and quests without spoiling them.
- What stands in for a picture where there is none.
- Where "Database" goes in the menu on a phone.

## The look

First a plan with pictures, then the work: one page showing the start page, the
boards, a build page and the database, today and as proposed. Nothing is
rebuilt before the developer has seen it. The present style is the base: dark,
gold, never dark text on gold.

Pictures so far, on the development machine only: the site before this work in
`~/ai/m5-scratch/web170_look/before`, and as it is now in
`~/ai/m5-scratch/web170_look/after`.

## The end-to-end run is behind the game

`bun run e2e` cannot pass today, with or without the work on the public pages:

- `e2e/savegen/Program.cs` sets `PitBestCleared` and `PitUnlockedFloor`, which
  the game removed after v0.14.9, so it stops at the first step with a current
  checkout of the game. With `GAME_REPO` holding v0.14.9 it runs.
- It then expects a realm to fill the `pit_floor` board. That board is frozen
  (decision 313), so its checks fail and the browser run stops at the board's
  first row, before the build, player, moderation and deletion pages.
- The moderation checks can fail with "no player is named Mod...": the name
  with that run's suffix was not saved. The cause is not known.

Compared on 2026-12-28 with v0.14.9's rules, the commit before the public pages
and the one after fail the same checks. The fix is to move the saves and checks
to the Ruin boards.
