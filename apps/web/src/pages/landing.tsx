import {
  Anchor,
  Badge,
  Button,
  Card,
  Group,
  List,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { useEffect } from 'react';
import { DiscordTile } from '../components/brand-marks.js';
import { DISCORD_URL, PLAY_URL } from '../links.js';
import { Link } from '../router.js';

const SHOTS = [
  ['v0155-01-cult-fortress-fight', 'Storm the Cult Fortress in Act V'],
  ['v0155-02-vaelgrim-dragon-breath', "Survive Vaelgrim's dragon fire"],
  ['v0155-03-huntress-forked-lance', 'Shatter packs with Forked Lance'],
  ['v0155-04-cutthroat-fan-of-knives', 'Fan your knives as the Cutthroat'],
  ['v0155-05-storm-call', 'Call down the storm on a pack'],
  ['v0155-06-ruin-affixed-elites', 'Climb the Ruin past tier 16'],
  ['v0155-07-town-lanternhold', 'Rest in the lantern city'],
  ['v0150-08-loot-temple-city', 'Chase uniques that light the ground'],
] as const;

const FEATURES: readonly (readonly [string, string])[] = [
  [
    'Five acts, the whole story',
    "Ashfall and its crypts, the buried city of lamps, the Silent Sea with the Halcyon frozen into the ice, Gravoth itself in Act IV, and Act V, The Bound Dragon: climb from Highcairn's mountain village past the Cult Fortress and the Temple-City to Vaelgrim, the Dragon-Priest, whose dragon rises for the last phase of his fight. Every boss has its entrance, its phases and its death.",
  ],
  [
    'Seven fighting styles, level 70',
    "Melee, bows, spells, void and minions, plus the Cutthroat's daggers and the Huntress's spears and javelins. A talent tree of over 300 nodes with a point at every level up to 70, over twenty ascendancy rites to hold three of, and Marks that keep a hero growing past the cap. The BUILDS guides show a build for every style.",
  ],
  [
    'The endgame, Charts of the Old Kingdom',
    "Charts drop as loot, tiers 1 to 16, each with its modifiers and three lives. Open them at the Chart Table, uncover a 60-place atlas, shape your maps on its tree, meet each act's boss again in his hall and find the First Voice at the atlas's sealed centre. Elite packs carry affixes, and loot climbs to item level 130. On tier 16 the Ruin raises the challenge without end, with seasonal leaderboards for the highest Ruin and the fastest Ruin 25.",
  ],
  [
    "The Bone Pit's trials",
    'An arena of six trials, each its own challenge: an ember walk, oath vaults, a temple stair to hold, a timed wave arena, a crypt to defend and the boss gauntlet. Win them to hold three rites at once.',
  ],
  [
    'The Hideout',
    'Once Gravoth has fallen, travel from anywhere to a small courtyard with every trader, the smith, the stash, the sell-swords and a Chart Table a few steps from the fire.',
  ],
  [
    'Monsters that fight back with a plan',
    'Marked members of every pack charge, slam, poison the ground or burst when they die. Champions, named monsters and elites with affixes each have their own tricks, and bosses their own rules.',
  ],
  [
    'Loot that matters',
    'Magic, rare and unique items with build-changing powers, and gear with up to three sockets for gems and jewels. Forge your gear: add, raise, lock or remove an affix, corrupt it once its heat is spent, or spend Remnants on a pick-one-of-three craft. A gambler, a stash with tabs, and a sell-sword at your side who wears the gear you give.',
  ],
  [
    'Your hero, your look',
    'Five hero bodies to choose from, each with its own leather, iron, plate and Rimeweave looks, and cosmetic frames for your portrait on the boards.',
  ],
  [
    'Walk the world without loading screens',
    'Neighbouring zones join, so you cross from one into the next on foot.',
  ],
];

/** The latest releases, newest first, from the game's release notes (player-facing). */
const UPDATES: readonly {
  readonly version: string;
  readonly name: string;
  readonly date: string;
  readonly points: readonly string[];
}[] = [
  {
    version: '0.15.6',
    name: 'Weight of Iron',
    date: '22 Dec 2026',
    points: [
      'A slower, heavier fight: attack, cast and movement speed give less at the top end, and an attack or a spell holds you in place until its hit lands.',
      'Four new auras: Precision for critical strikes, Pyre for added fire damage, Bastion for armour and block, and Thirst for life leech and life on kill.',
      'Auras, war cries and their supports are tuned down, and a Lampbearer can run a major aura in every open slot.',
      'Monsters from Act III on have more life and move and strike faster, with more champions in the late acts.',
      'Monsters with tricks: charges, leaps, volleys and ground slams you can step out of, death bursts, shield-bearers, dodgers, and shamans who haste, ward or raise their pack.',
    ],
  },
  {
    version: '0.15.5',
    name: 'Set in Stone',
    date: '20 Dec 2026',
    points: [
      'Sockets, gems and jewels: gear rolls up to three sockets; six gems in five tiers give a bonus by where they sit, and jewels carry lines of their own.',
      'Two new skills: Thunderstroke throws lightning blades from a melee strike, and Forked Lance is an ice javelin that shatters into forks that chain through a pack.',
      'A fourth aura slot at level 65, 13 new aura and war cry supports, and new Might talents for melee defence.',
      "Item mods: a weapon's and an armour piece's own lines act on that item, with 33 new affixes, rares that hold up to six lines, and item cards that mark local lines.",
      "Every player skill's effects are redone in colours of their own, attacks take their damage's colour, and Vaelgrim's dragon breathes one stream of fire.",
      'Monsters hit harder from Act 4 on with six new readable affixes, and the first hour is smoother.',
      'Supporting Gravoth: the Every lantern lit bundle and the Lantern-bearer subscription, with a lantern badge on the boards. Cosmetic only.',
    ],
  },
  {
    version: '0.15.4',
    name: 'The Dragon Wakes',
    date: '19 Dec 2026',
    points: [
      "Vaelgrim's dragon rises out of the temple's drop in the last phase of his fight and breathes fire with each volley.",
      'Ashwings are reborn as sixteen ribbons of living flame, for every Patron who owns them.',
      'Fights read more easily: your own ground marks have their own colour, champions show their affixes as icons, and pillars fade when they cover a fight.',
      'A smoother first hour: items are picked up automatically, hints come one at a time, and talents take one tap.',
      'Bulwark Shout can no longer reach near-immunity, and saves holding a Ruinous item save normally again.',
    ],
  },
  {
    version: '0.15.3',
    name: 'Into the Ruin',
    date: '18 Dec 2026',
    points: [
      'The Ruin: a dial on tier 16 charts that raises the challenge without end, with forced afflictions every 10 Ruin and Ruinous item lines from Ruin 15.',
      'Seasonal leaderboards for the highest Ruin and the fastest Ruin 25, and four avatar borders to earn.',
      "Act V joins the atlas as a fifth region of twelve charts, and the Dragon Temple is Vaelgrim's hall.",
      'Damage over time is reworked so every stack ticks in full, and all five acts got a look pass.',
    ],
  },
  {
    version: '0.15.2',
    name: 'Level 70',
    date: '13 Dec 2026',
    points: [
      'Heroes grow to level 70, skills keep growing with them, and supports reach a seventh tier.',
      'Every Act V quest can be finished, with its scenes and its ending.',
    ],
  },
  {
    version: '0.15.1',
    name: 'Stone and Ash',
    date: '12 Dec 2026',
    points: [
      "The Huntress's and the Cutthroat's skills hit harder as they level, and the BUILDS guides are redone for every style.",
      "The wilds of Acts I, II and V are built from their own stone, and Act IV's ruins look rougher and more natural.",
    ],
  },
  {
    version: '0.15.0',
    name: 'The Bound Dragon',
    date: '11 Dec 2026',
    points: [
      "Act V, two new fighting styles (the Cutthroat and the Huntress), the Bone Pit's six trials, five new hero bodies and a deeper endgame.",
    ],
  },
];

/** gravoth.petarzarkov.com's home: what the game is, its screenshots, the Play link, and the way to the boards. */
export const LandingPage = () => {
  useEffect(() => {
    document.title = 'Gravoth: a dark-fantasy action RPG for Android';
  }, []);

  return (
    <Stack gap="xl">
      <Card className="hero" padding={0}>
        <img
          className="hero-art"
          src="/img/feature-v0148.jpg"
          alt="Gravoth: a hero calls down lightning on a giant bone beast and its spiders"
          width={1024}
          height={500}
        />
        {/* The art carries the logo; the heading is for screen readers and search. */}
        <Title order={1} className="visually-hidden">
          Gravoth
        </Title>
        <Group
          justify="space-between"
          gap="md"
          p="md"
          style={{ borderTop: '1px solid var(--edge)' }}
        >
          <Text size="lg">A dark-fantasy action RPG for Android phones</Text>
          <Group gap="sm">
            <Button component="a" href={PLAY_URL}>
              Get it on Google Play
            </Button>
            <Button component={Link} to="/boards" variant="default">
              See the leaderboards
            </Button>
            <Button
              component="a"
              href={DISCORD_URL}
              variant="default"
              leftSection={<DiscordTile size={22} />}
            >
              Join the Discord
            </Button>
          </Group>
        </Group>
      </Card>

      <Card className="prose">
        <Title order={2} mb="sm">
          What Gravoth is
        </Title>
        <Text mb="sm">
          The dead are walking the roads around Ashfall, and the one you love
          was carried past them, further down. Gravoth is a single-player action
          RPG made for phones, with thumb-sized controls, landscape play and a
          story you follow below ground, one act at a time.
        </Text>
        <Text>
          Fight through the crypts under Ashfall, the buried city of lamps
          beneath them and the Silent Sea, a frozen ocean deep under the world,
          go down into Gravoth itself and speak its name, then climb the
          mountain to the Bound Dragon. After the story the endgame begins:
          charts of the Old Kingdom, a 60-place atlas, every act's boss waiting
          in his hall for a rematch, and the Bone Pit's trials. Build a hero
          from seven fighting styles up to level 70, swear three ascendancy
          rites, forge your gear and hire a sell-sword to fight beside you.
        </Text>
      </Card>

      <Card className="prose">
        <Title order={2} mb="sm">
          What&apos;s new
        </Title>
        <Text mb="md" c="dimmed">
          Gravoth is updated every few days. The latest releases:
        </Text>
        <Stack gap="lg">
          {UPDATES.map((update) => (
            <div key={update.version}>
              <Group gap="sm" mb={6}>
                <Badge variant="light" color="gold">
                  {update.version}
                </Badge>
                <Text fw={600}>{update.name}</Text>
                <Text size="sm" c="dimmed">
                  {update.date}
                </Text>
              </Group>
              <List spacing={4} size="sm">
                {update.points.map((point) => (
                  <List.Item key={point}>{point}</List.Item>
                ))}
              </List>
            </div>
          ))}
        </Stack>
        <Text mt="md" size="sm">
          Next, in the works: local item mods with new elemental, ailment and
          defence lines, and more skill effects.
        </Text>
      </Card>

      <SimpleGrid
        cols={{ base: 1, xs: 2, md: 4 }}
        spacing="sm"
        aria-label="Screenshots"
        component="section"
      >
        {SHOTS.map(([file, alt]) => (
          <a key={file} href={`/img/${file}.jpg`} className="shot">
            <img src={`/img/${file}.jpg`} alt={alt} loading="lazy" />
          </a>
        ))}
      </SimpleGrid>

      <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="lg">
        {FEATURES.map(([title, text]) => (
          <Card key={title}>
            <Title order={3} size="h4" c="gold" mb={6}>
              {title}
            </Title>
            <Text c="dimmed">{text}</Text>
          </Card>
        ))}
      </SimpleGrid>

      <Card className="prose">
        <Title order={2} mb="sm">
          Offline first, no ads
        </Title>
        <Text mb="sm">
          Gravoth plays fully offline. There are no ads and nothing pay-to-win.
          Optional supporter packs through Google Play are thank-yous with a
          cosmetic item to wear and no gameplay advantage; they help one
          developer keep making it. Your progress is saved on your phone.
        </Text>
        <Text mb="sm">
          Gravoth Online is optional: sign in with the same account as in the
          game to play online heroes kept safe on the server, back up your
          phone's heroes to the cloud, show your heroes on your player page, set
          records on the{' '}
          <Anchor component={Link} to="/boards">
            leaderboards
          </Anchor>
          , each with the whole build that set it, and chat with friends.
        </Text>
        <Text size="sm" c="dimmed">
          What the game does and does not collect:{' '}
          <Anchor href="/privacy/">privacy policy</Anchor>. To delete an
          account:{' '}
          <Anchor component={Link} to="/delete-account">
            delete your account
          </Anchor>
          .
        </Text>
      </Card>
    </Stack>
  );
};
