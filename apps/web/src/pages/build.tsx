import type {
  BuildCard,
  BuildRef,
  CardPage,
  SkillGem,
} from '@gravoth/contracts';
import { ITEM_SLOTS, avatarBorderOf } from '@gravoth/contracts/constants';
import {
  Badge,
  Box,
  Button,
  CopyButton,
  Grid,
  Group,
  Paper,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Table,
  Text,
  Title,
} from '@mantine/core';
import { api, withQuery } from '../api.js';
import { PlayerAvatar } from '../components/avatar.js';
import {
  Empty,
  HeroBadges,
  Loaded,
  Panel,
  SupporterMark,
} from '../components/bits.js';
import { buildFacts } from '../build-facts.js';
import { buildHref, recordQuery, type BuildShown } from '../current.js';
import { withTrueLevels } from '../levels.js';
import { ItemCard } from '../components/item-card.js';
import { PageTitle } from '../components/layout.js';
import { useLoad } from '../components/use-load.js';
import { CLASS_NAMES, formatCompact, formatDate, titleOf } from '../format.js';
import { Link, useNavigation, useQuery } from '../router.js';

/** Decision 230: the title the game sent with the build (a game since it does), else null. */
const titleOfExtras = (extras: Record<string, unknown>): string | null => {
  const title = extras['title'];
  return typeof title === 'string' && title.trim().length > 0 ? title : null;
};

const Stat = ({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) => (
  <Paper p="sm" bg="dark.7" withBorder>
    <Text
      fz="xl"
      fw={700}
      className="num"
      ta="left"
      {...(accent === true ? { c: 'gold' } : {})}
    >
      {value}
    </Text>
    <Text size="xs" c="dimmed">
      {label}
    </Text>
  </Paper>
);

const Sheet = ({ build }: { build: BuildCard }) => {
  const s = build.summary;
  const resists = s.resistances;
  return (
    <Panel title="Sheet">
      <SimpleGrid cols={{ base: 2, xs: 3 }} spacing="sm">
        <Stat label="DPS" value={formatCompact(s.dps)} accent />
        <Stat label="Clear DPS" value={formatCompact(s.clearDps)} />
        <Stat label="Effective HP" value={formatCompact(s.ehp)} accent />
        <Stat label="Life" value={s.life.toLocaleString('en-US')} />
        {s.energyShield > 0 ? (
          <Stat
            label="Energy shield"
            value={s.energyShield.toLocaleString('en-US')}
          />
        ) : null}
        {s.mana === undefined ? null : (
          <Stat label="Mana" value={s.mana.toLocaleString('en-US')} />
        )}
        {s.armour === undefined ? null : (
          <Stat label="Armour" value={formatCompact(s.armour)} />
        )}
        {s.evasion === undefined ? null : (
          <Stat label="Evasion" value={formatCompact(s.evasion)} />
        )}
        {s.blockPercent === undefined ? null : (
          <Stat label="Block" value={`${Math.round(s.blockPercent)}%`} />
        )}
      </SimpleGrid>
      {resists === undefined ? null : (
        <Group gap="xs" mt="md" aria-label="Resistances">
          <Badge color="#ff7a4d">Fire {Math.round(resists.fire)}%</Badge>
          <Badge color="#7fc4ff">Cold {Math.round(resists.cold)}%</Badge>
          <Badge color="#ffe066">
            Lightning {Math.round(resists.lightning)}%
          </Badge>
          <Badge color="#c27cff">Chaos {Math.round(resists.chaos)}%</Badge>
        </Group>
      )}
    </Panel>
  );
};

const Skill = ({ skill }: { skill: SkillGem }) => (
  <Paper className="skill" p="sm" bg="dark.7">
    <Group justify="space-between" gap="sm">
      <Text fw={600}>{titleOf(skill.id, skill.name)}</Text>
      <Text size="sm" c="dimmed" className="num">
        Lv {skill.level}
        {skill.quality === undefined || skill.quality === 0
          ? ''
          : ` · ${skill.quality}%`}
      </Text>
    </Group>
    {skill.supports.length === 0 ? null : (
      <Group gap={6} mt={6}>
        {skill.supports.map((support) => (
          <Badge
            key={support.id}
            variant="light"
            color="blue"
            radius="sm"
            tt="none"
          >
            {titleOf(support.id, support.name)} {support.level}
          </Badge>
        ))}
      </Group>
    )}
  </Paper>
);

const Skills = ({ build }: { build: BuildCard }) => {
  const skills = [...build.skills].sort(
    (a, b) => (a.slot ?? 99) - (b.slot ?? 99),
  );
  return (
    <Panel title="Skills">
      {skills.length === 0 ? (
        <Empty>No skills.</Empty>
      ) : (
        <Stack gap="sm">
          {skills.map((skill) => (
            <Skill key={`${skill.id}:${skill.slot}`} skill={skill} />
          ))}
        </Stack>
      )}
      {build.auras.length === 0 ? null : (
        <Box mt="md">
          <Text size="xs" c="dimmed" tt="uppercase" lts="0.12em" mb={6}>
            Auras
          </Text>
          <Stack gap={4}>
            {build.auras.map((aura) => (
              <Text key={aura.id} size="sm">
                {titleOf(aura.id, aura.name)}{' '}
                <Text span c="dimmed" size="sm">
                  {aura.level}
                  {aura.reservedPercent === undefined
                    ? ''
                    : ` · ${Math.round(aura.reservedPercent)}% reserved`}
                </Text>
              </Text>
            ))}
          </Stack>
        </Box>
      )}
    </Panel>
  );
};

const Gear = ({ build }: { build: BuildCard }) => {
  const order = (slot: string) => {
    const index = (ITEM_SLOTS as readonly string[]).indexOf(slot);
    return index === -1 ? 99 : index;
  };
  const gear = [...build.gear].sort((a, b) => order(a.slot) - order(b.slot));
  return (
    <Panel title="Gear">
      {gear.length === 0 ? (
        <Empty>No gear.</Empty>
      ) : (
        <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="sm">
          {gear.map((item) => (
            <ItemCard key={item.slot} item={item} />
          ))}
        </SimpleGrid>
      )}
    </Panel>
  );
};

/** A titled list of label and value rows, as the rules checker's card and the build's own facts read. */
const Sections = ({
  sections,
}: {
  sections: readonly {
    title: string;
    rows: readonly { label: string; value: string }[];
  }[];
}) => (
  <>
    {sections.map((section, index) => (
      <Box key={`${section.title}:${index}`} mb="sm">
        <Text size="xs" c="dimmed" tt="uppercase" lts="0.12em">
          {section.title}
        </Text>
        <Table verticalSpacing={4} layout="fixed">
          <Table.Tbody>
            {section.rows.map((row, at) => (
              <Table.Tr key={`${row.label}:${at}`}>
                <Table.Td c="dimmed" w="45%">
                  {row.label}
                </Table.Td>
                <Table.Td className="num" style={{ overflowWrap: 'anywhere' }}>
                  {row.value}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Box>
    ))}
  </>
);

/** The rules checker's own pages, when it has read this build's save. */
const CheckerCard = ({ pages }: { pages: CardPage[] }) => (
  <Panel title="Rules checker" className="checker-card">
    <Stack gap="md">
      {pages.map((page) => (
        <Box key={page.title}>
          <Title order={3} size="h5" mb="xs">
            {page.title}
          </Title>
          <Sections sections={page.sections} />
        </Box>
      ))}
    </Stack>
  </Panel>
);

const documentSize = (value: Record<string, unknown>): number =>
  Object.keys(value).length;

/**
 * The rest of the build: talents, carvings, Marks, attributes, the rites, the atlas, the border and cosmetics, read
 * from the documents the game sent (build-facts.ts), and all of them as sent.
 */
const Character = ({ build }: { build: BuildCard }) => {
  const sections = buildFacts(build);
  const raw =
    documentSize(build.talents) +
      documentSize(build.atlas) +
      documentSize(build.extras) >
    0;
  if (sections.length === 0 && !raw) return null;
  return (
    <Panel title="Character" className="character-card">
      {sections.length === 0 ? null : <Sections sections={sections} />}
      {raw ? (
        <details className="raw">
          <summary>Everything as the game sent it</summary>
          <pre>
            {JSON.stringify(
              {
                talents: build.talents,
                atlas: build.atlas,
                extras: build.extras,
              },
              null,
              2,
            )}
          </pre>
        </details>
      ) : null}
    </Panel>
  );
};

/** One side of the record switch: its name, and the build's level and date. */
const SwitchLabel = ({ title, build }: { title: string; build: BuildRef }) => (
  <Stack gap={0} align="center" className="record-switch-label">
    <Text span fw={600} size="sm">
      {title}
    </Text>
    <Text span size="xs" c="dimmed" className="num">
      Level {build.level} · {formatDate(build.createdAt)}
    </Text>
  </Stack>
);

/**
 * The hero now or as he was for a board record: a board row opens his current build and names the record's
 * (`?record=`), and this switches between the two (`?as=record`), each with its date.
 */
const RecordSwitch = ({
  now,
  record,
  shown,
  onChange,
}: {
  now: BuildRef;
  record: BuildRef;
  shown: BuildShown;
  onChange: (shown: BuildShown) => void;
}) => (
  <SegmentedControl
    className="record-switch"
    aria-label="Which build"
    fullWidth
    mb="lg"
    radius="md"
    value={shown}
    onChange={(value) => onChange(value === 'record' ? 'record' : 'now')}
    data={[
      { value: 'now', label: <SwitchLabel title="Now" build={now} /> },
      {
        value: 'record',
        label: <SwitchLabel title="As it was for this record" build={record} />,
      },
    ]}
  />
);

/** An older build opened by itself (an old link, the game's BOARDS): the way to the hero as he is now. */
const NewerNote = ({
  build,
  current,
}: {
  build: BuildRef;
  current: BuildRef;
}) => (
  <Paper className="newer-build" p="sm" mb="lg" withBorder>
    <Group justify="space-between" gap="sm">
      <Text size="sm">
        This build is from {formatDate(build.createdAt)}. The hero is level{' '}
        {current.level} now.
      </Text>
      <Button
        component={Link}
        to={buildHref(current.id, build.id)}
        variant="light"
        size="xs"
      >
        See the hero now
      </Button>
    </Group>
  </Paper>
);

export const BuildPage = ({ id }: { id: string }) => {
  const query = useQuery();
  const { navigate } = useNavigation();
  const { record, shown } = recordQuery(query, id);
  const [build, reload] = useLoad(id, () => api.build(id));
  const [recorded] = useLoad(`record:${record}`, () =>
    record === null ? Promise.resolve(null) : api.build(record),
  );
  const show = (next: BuildShown) =>
    navigate(
      withQuery(`/builds/${encodeURIComponent(id)}`, {
        record: record ?? undefined,
        as: next === 'record' ? 'record' : undefined,
      }),
      { replace: true },
    );
  return (
    <Loaded load={build} retry={reload}>
      {(loaded) => {
        // The record's build, when the link named one of this hero's (a row of another hero's could not mean it).
        const recordCard =
          recorded.state === 'ready' &&
          recorded.value !== null &&
          recorded.value.heroId === loaded.heroId
            ? recorded.value
            : null;
        const opened =
          shown === 'record' && recordCard !== null ? recordCard : loaded;
        // A build from before v0.15.5 kept its skills at 40 and its items at 100, the true numbers in `extras.uncapped`.
        const card = withTrueLevels(opened);
        const border = avatarBorderOf(card.extras['border']);
        return (
          <>
            <PageTitle
              title={card.hero.name}
              sub={
                <Group gap="sm">
                  <HeroBadges hero={card.hero} />
                  <Text span>
                    Level {card.level}{' '}
                    {card.ascendancy ??
                      titleOfExtras(card.extras) ??
                      CLASS_NAMES[card.hero.class]}
                  </Text>
                  <Group gap={6} wrap="nowrap" className="build-player">
                    <PlayerAvatar
                      avatar={card.player?.avatar ?? null}
                      {...(border === null
                        ? { size: 24 }
                        : { size: 30, border })}
                    />
                    <Text span c="dimmed">
                      {card.player === null
                        ? 'A hidden player'
                        : card.player.displayName}
                    </Text>
                    <SupporterMark supporter={card.supporter} size={16} />
                  </Group>
                </Group>
              }
            >
              <CopyButton value={window.location.href}>
                {({ copied, copy }) => (
                  <Button variant="default" onClick={copy}>
                    {copied ? 'Copied' : 'Copy link'}
                  </Button>
                )}
              </CopyButton>
            </PageTitle>
            <Text size="sm" c="dimmed" mt={-8} mb="lg">
              Build {card.revision} · game {card.gameVersion} ·{' '}
              {formatDate(card.createdAt)}
            </Text>
            {recordCard === null ? (
              loaded.current === undefined ? null : (
                <NewerNote build={loaded} current={loaded.current} />
              )
            ) : (
              <RecordSwitch
                now={loaded}
                record={recordCard}
                shown={shown}
                onChange={show}
              />
            )}
            <Grid gap="lg">
              <Grid.Col span={{ base: 12, md: 5 }}>
                <Sheet build={card} />
                <Skills build={card} />
                <Character build={card} />
              </Grid.Col>
              <Grid.Col span={{ base: 12, md: 7 }}>
                <Gear build={card} />
                {card.card === null || card.card.length === 0 ? null : (
                  <CheckerCard pages={card.card} />
                )}
              </Grid.Col>
            </Grid>
          </>
        );
      }}
    </Loaded>
  );
};
