/*
 * The game database's one script: the search box over its pages. It reads the list of entries (`/database/search.json`)
 * when the box is first used, and finds in the browser, so what a player types goes nowhere.
 */
import { iconOf, search, type SearchEntry } from './site/search.js';

/** The most the box lists at once. */
const SHOWN = 20;

const form = document.querySelector<HTMLFormElement>('[data-database-search]');
const input = form?.querySelector('input');
const count = form?.querySelector('.db-search-count');
const found = form?.querySelector('ul');

if (form && input && count && found) {
  let entries: Promise<readonly SearchEntry[]> | undefined;
  const load = () =>
    (entries ??= fetch('/database/search.json')
      .then(async (answer) => {
        if (!answer.ok) throw new Error(`${answer.status}`);
        return (await answer.json()) as readonly SearchEntry[];
      })
      .catch((error: unknown) => {
        entries = undefined;
        throw error;
      }));

  const row = ({ name, kind, path }: SearchEntry): HTMLLIElement => {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = path;
    const icon = document.createElement('img');
    icon.src = iconOf(path, 64);
    icon.width = 32;
    icon.height = 32;
    icon.alt = '';
    const what = document.createElement('span');
    what.textContent = kind;
    link.append(icon, name, what);
    item.append(link);
    return item;
  };

  const show = async () => {
    const typed = input.value;
    if (typed.trim() === '') {
      found.replaceChildren();
      found.hidden = true;
      count.textContent = '';
      return;
    }
    try {
      const all = search(await load(), typed);
      const hits = all.slice(0, SHOWN);
      if (typed !== input.value) return; // a later letter has its own answer
      found.replaceChildren(...hits.map(row));
      found.hidden = hits.length === 0;
      count.textContent =
        hits.length === 0
          ? 'Nothing found. Try fewer letters.'
          : all.length > SHOWN
            ? `${all.length} found, the first ${SHOWN} here`
            : `${all.length} found`;
    } catch {
      found.hidden = true;
      count.textContent = 'The search is not available right now.';
    }
  };

  input.addEventListener('focus', () => void load().catch(() => undefined), {
    once: true,
  });
  input.addEventListener('input', () => void show());
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    void show().then(() => found.querySelector('a')?.click());
  });
  // `/database?q=leap`: a shared search, or one sent before this script was here.
  const asked = new URLSearchParams(window.location.search).get('q');
  if (asked) input.value = asked;
  if (input.value !== '') void show();
}
