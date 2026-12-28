import {
  Anchor,
  Badge,
  Card,
  Group,
  SimpleGrid,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { Fragment, type ReactNode } from 'react';
import {
  DATABASE_VERSION,
  SKILLS,
  SKILL_SHELVES,
  SUPPORTS,
  SUPPORT_SHELVES,
  TOP_LEVEL,
  capital,
  skillPath,
  skillsOf,
  supportFits,
  supportPath,
  supportsOf,
  tiersOf,
  type DatabasePage as Page,
  type Skill,
  type Support,
} from '../site/database.js';

/*
 * The game database as plain HTML: the build draws these once (`renderStill`) and no React runs in the browser. Only the
 * search box has a script (src/database-search.ts), so a link here is a plain one.
 */

/** The box over every page of the database. Without its script it opens the start page, which lists everything. */
const SearchBox = () => (
  <form
    className="db-search"
    role="search"
    action="/database"
    data-database-search
  >
    <input
      type="search"
      name="q"
      placeholder="Search skills and supports"
      aria-label="Search the game database"
      autoComplete="off"
      autoCapitalize="none"
      spellCheck={false}
      enterKeyHint="search"
    />
    <p className="db-search-count" role="status" />
    <ul className="db-search-found" hidden />
  </form>
);

const Crumbs = ({ page }: { page: Page }) => (
  <nav className="db-crumbs" aria-label="Where this page is">
    {(page.crumbs ?? []).slice(1, -1).map((crumb) => (
      <Fragment key={crumb.path}>
        <a href={crumb.path}>{crumb.name}</a>
        <span aria-hidden="true"> / </span>
      </Fragment>
    ))}
    <span aria-current="page">{page.crumbs?.at(-1)?.name}</span>
  </nav>
);

const Links = ({
  entries,
}: {
  entries: readonly { readonly name: string; readonly path: string }[];
}) => (
  <ul className="db-links">
    {entries.map(({ name, path }) => (
      <li key={path}>
        <a href={path}>{name}</a>
      </li>
    ))}
  </ul>
);

const Facts = ({
  facts,
}: {
  facts: readonly (readonly [string, ReactNode])[];
}) => (
  <dl className="db-facts">
    {facts.map(([name, value]) => (
      <div key={name}>
        <dt>{name}</dt>
        <dd>{value}</dd>
      </div>
    ))}
  </dl>
);

const FromVersion = () => (
  <Text size="sm" c="dimmed">
    From version {DATABASE_VERSION} of the game, in the words of its own cards.
  </Text>
);

const SkillPage = ({ skill }: { skill: Skill }) => {
  const supports = supportsOf(skill);
  return (
    <Stack gap="lg">
      <Card component="article" className="prose">
        <Group gap="sm" mb="sm">
          <Title order={1}>{skill.name}</Title>
          <Badge variant="light" color="gold">
            {skill.style}
          </Badge>
        </Group>
        {skill.first === skill.top ? (
          <Text>{skill.first}</Text>
        ) : (
          <>
            <Title order={2} size="h5">
              At level {skill.stone}
            </Title>
            <Text mb="sm">{skill.first}</Text>
            <Title order={2} size="h5">
              At level {TOP_LEVEL}
            </Title>
            <Text>{skill.top}</Text>
          </>
        )}
        <Text mt="sm" c="dimmed">
          {skill.terms}
        </Text>
        <Facts
          facts={[
            ['Learned from', `A skill stone of level ${skill.stone} or higher`],
            ['Weapon', capital(skill.weapon)],
            ['Goes in', skill.slot],
            ...(skill.tags.length === 0
              ? []
              : [['Tags', skill.tags.join(', ')] as const]),
          ]}
        />
      </Card>
      {supports.length === 0 ? null : (
        <section aria-labelledby="supports">
          <Title order={2} size="h3" id="supports" mb="sm">
            {supports.length} supports fit {skill.name}
          </Title>
          <Links
            entries={supports.map((support) => ({
              name: support.name,
              path: supportPath(support),
            }))}
          />
        </section>
      )}
      <FromVersion />
    </Stack>
  );
};

const SupportPage = ({ support }: { support: Support }) => {
  const skills = skillsOf(support);
  const tiers = tiersOf(support);
  return (
    <Stack gap="lg">
      <Card component="article" className="prose">
        <Group gap="sm" mb="sm">
          <Title order={1}>{support.name}</Title>
          <Badge variant="light" color="gold">
            Support
          </Badge>
        </Group>
        <Text>{support.tiers[0]}</Text>
        <Text mt="sm" c="dimmed">
          {supportFits(support)}
        </Text>
        <Facts
          facts={[
            ['Cut from', `A support stone of level ${support.stone} or higher`],
          ]}
        />
      </Card>
      <section aria-labelledby="tiers">
        <Title order={2} size="h3" id="tiers" mb={6}>
          {support.name} at each tier
        </Title>
        <Text c="dimmed" mb="sm" maw="62ch">
          The tier comes from the level of the stone: {tiers[0]?.name} from
          level {support.stone}, then one tier more at level {tiers[1]?.from},{' '}
          {tiers[2]?.from} and so on. It counts for every copy a hero has.
        </Text>
        <dl className="db-tiers">
          {tiers.map(({ name, text }) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section aria-labelledby="skills">
        <Title order={2} size="h3" id="skills" mb="sm">
          {skills.length === 1
            ? `The skill ${support.name} fits`
            : `The ${skills.length} skills ${support.name} fits`}
        </Title>
        <Links
          entries={skills.map((skill) => ({
            name: skill.name,
            path: skillPath(skill),
          }))}
        />
      </section>
      <FromVersion />
    </Stack>
  );
};

/** One row of a list: the name, and what its card says first. */
const Row = ({
  name,
  path,
  text,
}: {
  name: string;
  path: string;
  text: string;
}) => (
  <li>
    <a href={path}>{name}</a>
    <span>{text}</span>
  </li>
);

const Shelves = ({
  title,
  intro,
  shelves,
}: {
  title: string;
  intro: string;
  shelves: readonly {
    readonly title: string;
    readonly rows: readonly {
      readonly name: string;
      readonly path: string;
      readonly text: string;
    }[];
  }[];
}) => (
  <Stack gap="xl">
    <div>
      <Title order={1}>{title}</Title>
      <Text c="dimmed" mt={6} maw="62ch">
        {intro}
      </Text>
    </div>
    {shelves.map((shelf) => (
      <section key={shelf.title}>
        <Title order={2} size="h3" mb="sm">
          {shelf.title}
        </Title>
        <ul className="db-list">
          {shelf.rows.map((row) => (
            <Row key={row.path} {...row} />
          ))}
        </ul>
      </section>
    ))}
    <FromVersion />
  </Stack>
);

const Start = () => (
  <Stack gap="lg">
    <div>
      <Title order={1}>Game database</Title>
      <Text c="dimmed" mt={6} maw="62ch">
        Every skill of Gravoth and every support that changes one, with what it
        does, what it costs and what it fits. Search by name, or by a word on
        the card such as freeze, poison or armour.
      </Text>
    </div>
    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="lg">
      <Card>
        <Title order={2} size="h3" mb={6}>
          <Anchor href="/database/skills" inherit>
            Skills
          </Anchor>
        </Title>
        <Text c="dimmed" mb="sm">
          {SKILLS.length} skills. A hero can learn any of them.
        </Text>
        <Links
          entries={SKILLS.map((skill) => ({
            name: skill.name,
            path: skillPath(skill),
          }))}
        />
      </Card>
      <Card>
        <Title order={2} size="h3" mb={6}>
          <Anchor href="/database/supports" inherit>
            Supports
          </Anchor>
        </Title>
        <Text c="dimmed" mb="sm">
          {SUPPORTS.length} supports. Each sits in a skill and changes it.
        </Text>
        <Links
          entries={SUPPORTS.map((support) => ({
            name: support.name,
            path: supportPath(support),
          }))}
        />
      </Card>
    </SimpleGrid>
    <FromVersion />
  </Stack>
);

const Body = ({ page }: { page: Page }) => {
  switch (page.kind) {
    case 'start':
      return <Start />;
    case 'skills':
      return (
        <Shelves
          title="All skills"
          intro="Each skill is learned from a skill stone and grows with its level. The lines here are its card at level 1."
          shelves={SKILL_SHELVES.map(({ title, entries }) => ({
            title,
            rows: entries.map((skill) => ({
              name: skill.name,
              path: skillPath(skill),
              text: skill.first,
            })),
          }))}
        />
      );
    case 'supports':
      return (
        <Shelves
          title="All supports"
          intro="A support sits in a socket of one skill and changes that skill only. The lines here are its card at tier I."
          shelves={SUPPORT_SHELVES.map(({ title, entries }) => ({
            title,
            rows: entries.map((support) => ({
              name: support.name,
              path: supportPath(support),
              text: support.tiers[0] ?? '',
            })),
          }))}
        />
      );
    case 'skill':
      return <SkillPage skill={page.skill} />;
    case 'support':
      return <SupportPage support={page.support} />;
  }
};

export const DatabasePage = ({ page }: { page: Page }) => (
  <>
    {page.kind === 'start' ? null : <Crumbs page={page} />}
    <SearchBox />
    <Body page={page} />
  </>
);
