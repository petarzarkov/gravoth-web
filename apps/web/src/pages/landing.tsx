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
import type { ReactNode } from 'react';
import { DiscordTile } from '../components/brand-marks.js';
import { Picture } from '../components/picture.js';
import { NEWEST, UPDATES, releaseDate } from '../content/updates.js';
import { DISCORD_URL, PLAY_URL } from '../links.js';
import { Link } from '../router.js';

/** The five acts, as the store listing tells them (no more of the story than that), and what comes after them. */
const ACTS: readonly {
  readonly name: string;
  readonly text: string;
  readonly alt: string;
}[] = [
  {
    name: 'Act I, Ashfall',
    text: 'The dead climb out of the Grave Seals. Break Kriso the Gravelord on his throne.',
    alt: 'A hero fights Kriso the Gravelord on the stone floor of his throne room',
  },
  {
    name: 'Act II, the buried city of lamps',
    text: 'Relight the great lamps before the hymn takes its people.',
    alt: 'A ring of cold light spreads over the floor of a lamplit hall',
  },
  {
    name: 'Act III, the Silent Sea',
    text: 'A frozen ocean, a galley locked in the ice and the Heart of the Ice.',
    alt: 'A duel on dark ice beside frozen figures',
  },
  {
    name: 'Act IV, The Name Below',
    text: 'Walk inside Gravoth itself, from its ribs to its heart.',
    alt: 'A boss strikes a burning circle into the floor of a carved stone hall',
  },
  {
    name: 'Act V, The Bound Dragon',
    text: 'Storm the Cult Fortress and survive Vaelgrim, the Dragon-Priest, and his dragon.',
    alt: 'The Bound Dragon breathes fire across a cracked black floor',
  },
  {
    name: 'After the story',
    text: 'Charts of the Old Kingdom open an atlas of maps, and the Ruin makes them harder for as long as you can follow.',
    alt: 'Ice and lightning strike a pack of armoured enemies in a temple city',
  },
];

const ON_A_PHONE: readonly (readonly [string, string])[] = [
  [
    'One thumb moves, the other fights',
    'You hold the phone sideways. Large buttons, sized for a thumb, and a left-handed layout in the settings.',
  ],
  [
    'Fights you can read',
    'Danger is marked on the ground before it strikes, so you can step out of it.',
  ],
  [
    'Play without a connection',
    'The whole game runs offline and your progress is saved on the phone. No account is needed.',
  ],
  [
    'Made comfortable',
    'Larger text, automatic pickup, and any scene you have seen can be skipped at once.',
  ],
];

const FEATURES: readonly (readonly [string, string])[] = [
  [
    'Seven styles, no fixed class',
    'Might, bows, blades, spears, sorcery, void and bones: each a full style with its own skills, supports and effects. Mix them freely. A talent tree of over 300 nodes, four aura slots, and rites you win in the trials.',
  ],
  [
    'Loot that matters',
    'Magic, rare and unique items with powers that change a build. Set gems and jewels into your gear, forge and reroll your rares, corrupt them if you dare, and raise their quality.',
  ],
  [
    'An endgame without a floor',
    'After the story, charts of the Old Kingdom open an atlas of maps with tiers, modifiers and boss halls. Then climb the Ruin, where every step is harder and richer. Heroes grow to level 70.',
  ],
  [
    'Monsters with a plan',
    'Packs with tricks, champions with powers, named monsters, and bosses with their own phases. From Act IV on, monsters carry affixes you can read at a glance.',
  ],
  [
    "The Bone Pit's trials",
    'Six trials under Ashfall, each a challenge of its own, down to a line of bosses one after the other. Win them for the rites that shape your hero.',
  ],
  [
    'A sell-sword at your side',
    'Hire a companion who follows you, wears the gear you give, learns skills and carries an aura.',
  ],
];

const SHOTS = [
  ['bound-dragon', 'The Bound Dragon strikes the ground beside the hero'],
  ['storm-and-frost', 'Ice and lightning over a pack of armoured enemies'],
  ['kriso-gravelord', 'Kriso the Gravelord swings his sword at the hero'],
  ['nave-saints', 'A fight before painted saints in the Temple Nave'],
  ['lucan-on-the-ice', 'Ser Lucan and the hero duel on the ice'],
  ['forked-lance', 'A thrown lance of ice shatters through a pack'],
  ['loot-great-hall', 'Gems, jewels and rare items lie in the Great Hall'],
  ['town-ashfall', 'The market square of Ashfall by firelight'],
] as const;

const QUESTIONS: readonly (readonly [string, ReactNode])[] = [
  [
    'Is Gravoth free?',
    'Yes. The game is free on Google Play, with no ads. Optional supporter packs and a subscription are thank-yous: cosmetic items, a title and a badge, with no gameplay advantage.',
  ],
  [
    'Does it need the internet?',
    'No. It plays fully offline. Going online is a choice, for the leaderboards, heroes kept safe on the server, cloud save, friends and chat.',
  ],
  [
    'Which phones does it run on?',
    'Android phones and tablets with Android 8.0 or later. There is no iPhone version.',
  ],
  [
    'Is there a class to choose?',
    'You pick a way to start, and nothing is locked after that: every hero can learn every style, on one talent tree.',
  ],
  [
    'Can I move my heroes to another phone?',
    'Yes. SAVE TRANSFER in the game moves them, and with an account the cloud save or an online hero does it for you.',
  ],
];

const Section = ({
  title,
  id,
  intro,
  children,
}: {
  title: string;
  id: string;
  intro?: string;
  children: ReactNode;
}) => (
  <section aria-labelledby={id}>
    <Title order={2} id={id} mb={intro === undefined ? 'md' : 6}>
      {title}
    </Title>
    {intro === undefined ? null : (
      <Text c="dimmed" mb="md" maw="62ch">
        {intro}
      </Text>
    )}
    {children}
  </section>
);

const Facts = ({
  facts,
  cols,
}: {
  facts: readonly (readonly [string, string])[];
  cols: { base: number; sm?: number; md?: number };
}) => (
  <SimpleGrid cols={cols} spacing="lg">
    {facts.map(([title, text]) => (
      <Card key={title}>
        <Title order={3} size="h4" c="gold" mb={6}>
          {title}
        </Title>
        <Text c="dimmed">{text}</Text>
      </Card>
    ))}
  </SimpleGrid>
);

const newest = UPDATES.find((update) => update.version === NEWEST.version);

/** The start page, for somebody who has never heard of the game: what it is, how it plays, and where to get it. */
export const LandingPage = () => (
  <Stack gap={48}>
    <Card className="hero" padding={0}>
      <Picture
        className="hero-art"
        src="/img/home/hero"
        widths={[800, 1200, 1600]}
        ratio={2}
        sizes="(max-width: 1140px) 100vw, 1100px"
        alt="Gravoth: a hero stands before the Bound Dragon as it strikes the ground"
        first
      />
      <div className="hero-words">
        <Title order={1}>Gravoth, a dark-fantasy action RPG for Android</Title>
        <Text size="lg" mt="xs" maw="62ch">
          The dead are walking the roads around Ashfall, and the one you love
          was carried past them, further down. Follow them through five acts,
          build your hero from seven fighting styles, and forge what you find.
        </Text>
        <Group gap="sm" mt="lg">
          <Button component="a" href={PLAY_URL} size="md">
            Get it on Google Play
          </Button>
          <Button component={Link} to="/boards" variant="default" size="md">
            See the leaderboards
          </Button>
          <Button
            component="a"
            href={DISCORD_URL}
            variant="default"
            size="md"
            leftSection={<DiscordTile size={22} />}
          >
            Join the Discord
          </Button>
        </Group>
        <Text size="sm" c="dimmed" mt="sm">
          Free. No ads. No pay-to-win. Plays fully offline.
        </Text>
      </div>
    </Card>

    <Section
      id="acts"
      title="Five acts, all the way down"
      intro="A story you follow below ground, one act at a time. Its big moments play as scenes and films."
    >
      <SimpleGrid cols={{ base: 1, xs: 2, md: 3 }} spacing="lg">
        {ACTS.map((act, at) => (
          <Card key={act.name} padding={0} component="article">
            <Picture
              src={`/img/home/act-${at + 1}`}
              widths={[480, 960]}
              ratio={16 / 9}
              sizes="(max-width: 576px) 100vw, (max-width: 992px) 50vw, 360px"
              alt={act.alt}
            />
            <div className="act-words">
              <Title order={3} size="h4" c="gold" mb={4}>
                {act.name}
              </Title>
              <Text c="dimmed">{act.text}</Text>
            </div>
          </Card>
        ))}
      </SimpleGrid>
    </Section>

    <Section id="phone" title="How it plays on a phone">
      <Facts facts={ON_A_PHONE} cols={{ base: 1, sm: 2 }} />
    </Section>

    <Section id="shots" title="Pictures from the game">
      <SimpleGrid cols={{ base: 1, xs: 2, md: 4 }} spacing="sm">
        {SHOTS.map(([file, alt]) => (
          <a
            key={file}
            href={`/img/shots/${file}-1600.webp`}
            className="shot"
            aria-label={`${alt} (larger picture)`}
          >
            <Picture
              src={`/img/shots/${file}`}
              widths={[480, 960]}
              ratio={16 / 9}
              sizes="(max-width: 576px) 100vw, (max-width: 992px) 50vw, 270px"
              alt={alt}
            />
          </a>
        ))}
      </SimpleGrid>
    </Section>

    <Section id="new" title={`What's new in version ${NEWEST.version}`}>
      <Card className="prose">
        <Group gap="sm" mb="sm">
          <Badge variant="light" color="gold">
            {NEWEST.version}
          </Badge>
          {newest === undefined ? null : (
            <>
              <Text fw={600}>{newest.name}</Text>
              <Text
                size="sm"
                c="dimmed"
                component="time"
                dateTime={newest.date}
              >
                {releaseDate(newest.date)}
              </Text>
            </>
          )}
        </Group>
        <List spacing={6}>
          {NEWEST.points.map((point) => (
            <List.Item key={point}>{point}</List.Item>
          ))}
        </List>
        <Text mt="md">
          <Anchor component={Link} to="/updates">
            Every update so far
          </Anchor>
        </Text>
      </Card>
    </Section>

    <Section id="depth" title="What there is to do">
      <Facts facts={FEATURES} cols={{ base: 1, sm: 2, md: 3 }} />
      <Text mt="md">
        <Anchor component={Link} to="/database">
          Every skill and support in the game database
        </Anchor>
      </Text>
    </Section>

    <Section id="questions" title="Questions">
      <Card className="prose">
        <Stack gap="md">
          {QUESTIONS.map(([question, answer]) => (
            <div key={question}>
              <Title order={3} size="h5" mb={2}>
                {question}
              </Title>
              <Text c="dimmed">{answer}</Text>
            </div>
          ))}
        </Stack>
      </Card>
    </Section>

    <Section id="online" title="Gravoth Online">
      <Card className="prose">
        <Text mb="sm">
          Gravoth Online is optional. Sign in with the same account as in the
          game to play online heroes kept safe on the server, back up your
          phone&apos;s heroes to the cloud, show your heroes on your player
          page, set records on the{' '}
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
    </Section>
  </Stack>
);
