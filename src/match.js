// Forgiving city-name matching for typed guesses. No DOM code here.

// Letters that don't split into "plain letter + accent mark" under NFD.
const SPECIAL_LETTERS = { ß: 'ss', æ: 'ae', œ: 'oe', ø: 'o', đ: 'd', ð: 'd', ł: 'l', þ: 'th', ı: 'i' };

/**
 * Reduce text to a comparable form: no case, accents, punctuation or extra
 * spaces. "  São-Paulo " and "sao paulo" both become "sao paulo".
 */
export function normalize(text) {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '') // accent marks split off by NFD
    .toLowerCase()
    .replace(/[ßæœøđðłþı]/g, (letter) => SPECIAL_LETTERS[letter])
    .replace(/['’`]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

// Spaces are ignored when comparing, so "newyork" matches "New York".
const compact = (text) => normalize(text).replaceAll(' ', '');

/** How many typos to forgive. Short names get none: too easy to hit another. */
function typoAllowance(length) {
  if (length < 5) return 0;
  return length < 9 ? 1 : 2;
}

/**
 * Edit distance: the fewest single-letter insertions, deletions, replacements
 * or swaps of neighbors that turn `a` into `b`.
 */
export function editDistance(a, b) {
  const table = Array.from({ length: a.length + 1 }, (_, i) =>
    Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      table[i][j] = Math.min(
        table[i - 1][j] + 1,
        table[i][j - 1] + 1,
        table[i - 1][j - 1] + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        table[i][j] = Math.min(table[i][j], table[i - 2][j - 2] + 1);
      }
    }
  }
  return table[a.length][b.length];
}

const byName = (a, b) => a.name.localeCompare(b.name) || a.country.localeCompare(b.country);

/** Build the search functions for a list of cities. */
export function createMatcher(cities) {
  const entries = cities.map((city) => {
    const names = [city.name, ...city.aliases];
    // Other places counted as part of this urban area (Kyoto in Osaka's).
    const parts = (city.includes ?? []).map((name) => ({
      name,
      key: compact(name),
      fullKey: compact(`${name} ${city.country}`),
      searchName: ` ${normalize(name)}`,
    }));
    return {
      city,
      keys: names.map(compact),
      // "Paris, France" is also accepted as an exact answer.
      fullKeys: names.map((name) => compact(`${name} ${city.country}`)),
      // Worked out once, because suggestions run on every keystroke.
      searchNames: names.map((name) => ` ${normalize(name)}`),
      parts,
    };
  });
  const byId = new Map(entries.map((e) => [e.city.id, e]));

  // Smallest edit distance from `query` to any of a city's names (Infinity
  // if there are none to compare).
  const closest = (query, keys) => Math.min(...keys.map((key) => editDistance(query, key)));

  /**
   * Which city did the player mean? Returns `{ cities, corrected, parts }`:
   * - exact name or alias: every city with that name, `corrected: false`
   * - a small typo that points to only one city: that city, `corrected: true`
   * - otherwise: an empty list
   * `parts` maps a city's id to the included place the player typed, when
   * that is how the city was matched.
   */
  function find(text) {
    const query = compact(text);
    const nothing = { cities: [], corrected: false, parts: {} };
    if (!query) return nothing;

    const exact = [];
    for (const e of entries) {
      // Rank 0: the city's own name. 1: an alias. 2: an included place.
      if (e.keys[0] === query) exact.push({ e, rank: 0 });
      else if (e.keys.includes(query) || e.fullKeys.includes(query)) exact.push({ e, rank: 1 });
      else {
        const part = e.parts.find((p) => p.key === query || p.fullKey === query);
        if (part) exact.push({ e, rank: 2, part: part.name });
      }
    }
    if (exact.length > 0) {
      // Best guess first; between equals, the bigger city is likelier meant.
      exact.sort((a, b) => a.rank - b.rank || b.e.city.population - a.e.city.population);
      return {
        cities: exact.map(({ e }) => e.city),
        corrected: false,
        parts: Object.fromEntries(
          exact.filter((m) => m.part).map((m) => [m.e.city.id, m.part]),
        ),
      };
    }

    const allowed = typoAllowance(query.length);
    let best = allowed + 1;
    let matches = [];
    // Typos rarely hit the first letter, and requiring it stops "Merlin"
    // being read as "Berlin".
    const usable = (key) => key.length >= 5 && key[0] === query[0];
    for (const { city, keys, parts } of entries) {
      const own = closest(query, keys.filter(usable));
      let nearest = { city, distance: own };
      for (const part of parts) {
        if (!usable(part.key)) continue;
        const distance = editDistance(query, part.key);
        if (distance < nearest.distance) nearest = { city, distance, part: part.name };
      }
      if (nearest.distance < best) [best, matches] = [nearest.distance, [nearest]];
      else if (nearest.distance === best && best <= allowed) matches.push(nearest);
    }
    // Two equally close cities: don't guess which one the player meant.
    if (matches.length !== 1) return nothing;
    const [{ city, part }] = matches;
    return { cities: [city], corrected: true, parts: part ? { [city.id]: part } : {} };
  }

  const startsName = ({ keys, searchNames }, query) =>
    keys.some((key) => key.startsWith(query.replaceAll(' ', ''))) ||
    searchNames.some((name) => name.includes(` ${query}`));

  const startsPart = (part, query) =>
    part.key.startsWith(query.replaceAll(' ', '')) || part.searchName.includes(` ${query}`);

  /**
   * Autocomplete: cities with a name, or a word in a name, starting with
   * `text`, including the names of places in their urban area. Order is by how
   * the text matched (the whole name, then the start of the name, then anything
   * else), and alphabetical within each group. Ordering by population or
   * dataset position would hint at the answer.
   */
  function suggest(text, limit = 8) {
    const query = normalize(text);
    if (query.length < 2) return [];
    const squashed = query.replaceAll(' ', '');
    const matches = [];
    for (const entry of entries) {
      const { city, keys, parts } = entry;
      let group;
      if (keys[0] === squashed) group = 0;
      else if (keys[0].startsWith(squashed)) group = 1;
      else if (startsName(entry, query) || parts.some((p) => startsPart(p, query))) group = 2;
      else continue;
      matches.push({ city, group });
    }
    return matches
      .sort((a, b) => a.group - b.group || byName(a.city, b.city))
      .slice(0, limit)
      .map((match) => match.city);
  }

  /**
   * The included place that explains why `city` was suggested for `text`, or
   * undefined if the city's own names already match.
   */
  function suggestedPart(city, text) {
    const query = normalize(text);
    const entry = byId.get(city.id);
    if (startsName(entry, query)) return undefined;
    return entry.parts.find((part) => startsPart(part, query))?.name;
  }

  /** "Did you mean…?" options for text that didn't match. Alphabetical. */
  function similar(text, limit = 3) {
    const query = compact(text);
    if (query.length < 3) return [];
    const allowed = query.length < 6 ? 1 : 2;
    return entries
      .map(({ city, keys }) => ({ city, distance: closest(query, keys) }))
      .filter(({ distance }) => distance <= allowed)
      .sort((a, b) => a.distance - b.distance)
      .slice(0, limit)
      .map(({ city }) => city)
      .sort(byName);
  }

  return { find, suggest, suggestedPart, similar };
}
