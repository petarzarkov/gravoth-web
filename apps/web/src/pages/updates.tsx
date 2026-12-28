import { Badge, Card, Group, Stack, Text, Title } from '@mantine/core';
import { PageTitle } from '../components/layout.js';
import { UPDATES, releaseDate } from '../content/updates.js';

/** `/updates`: every release's notes, newest first, as Google Play showed them. */
export const UpdatesPage = () => (
  <>
    <PageTitle
      title="Updates"
      sub="What changed in each version of Gravoth, newest first. The game updates through Google Play."
    />
    <Stack gap="md">
      {UPDATES.map((update) => (
        <Card
          key={update.version}
          component="article"
          className="prose"
          id={`v${update.version}`}
        >
          <Group gap="sm" mb={6}>
            <Badge variant="light" color="gold">
              {update.version}
            </Badge>
            <Title order={2} size="h4">
              {update.name ?? `Version ${update.version}`}
            </Title>
            <Text size="sm" c="dimmed" component="time" dateTime={update.date}>
              {releaseDate(update.date)}
            </Text>
          </Group>
          <Text>{update.text}</Text>
        </Card>
      ))}
    </Stack>
  </>
);
