interface WikiRecord {
  [key: string]: unknown;
}

export interface WikipediaSquadPlayer {
  name: string;
  title: string;
}

function asRecord(value: unknown): WikiRecord | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as WikiRecord)
    : null;
}

function cleanWikiName(value: string): string {
  return value
    .replace(/<[^>]+>/g, '')
    .replace(/\{\{[^{}]*\}\}/g, '')
    .replace(/\[\[[^\]]+\|([^\]]+)\]\]/g, '$1')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/'''?|''/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#32;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isPlayerName(name: string): boolean {
  const normalized = name.toLowerCase().replace(/[^a-z]/g, '');
  if (normalized.length < 3) return false;
  if (
    /^(coach|head coach|captain|vice captain|manager|support staff|player of the|trophy|season|team|squad|roster)$/i.test(
      name
    )
  ) {
    return false;
  }
  return !/^(?:the )?\d{4}(?:\/\d{2})?$/i.test(name);
}

function getSectionWikitext(wikitext: string): string {
  const lines = wikitext.split(/\r?\n/);
  const sections: string[] = [];

  for (let index = 0; index < lines.length; index += 1) {
    const heading = lines[index].match(/^(={2,6})\s*(.*?)\s*\1\s*$/);
    if (!heading) continue;

    const level = heading[1].length;
    const title = heading[2].replace(/'''|''/g, '').trim();
    if (!/\b(?:squad|roster|players?|playing squad)\b/i.test(title)) continue;

    const sectionLines: string[] = [];
    for (let sectionIndex = index + 1; sectionIndex < lines.length; sectionIndex += 1) {
      const nextHeading = lines[sectionIndex].match(/^(={2,6})\s*(.*?)\s*\1\s*$/);
      if (nextHeading && nextHeading[1].length <= level) break;
      sectionLines.push(lines[sectionIndex]);
    }
    sections.push(sectionLines.join('\n'));
  }

  return sections.join('\n');
}

function extractTablePlayerLinks(table: string): WikipediaSquadPlayer[] {
  const lines = table.split(/\r?\n/);
  let nameColumn = -1;
  const players: WikipediaSquadPlayer[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('!')) {
      const headers = trimmed
        .slice(1)
        .split(/\|\|/g)
        .map((header) => cleanWikiName(header));
      nameColumn = headers.findIndex((header) =>
        /^(?:name|player|players|batsman|wicket[- ]?keeper)$/i.test(
          header.replace(/^\{\{[^}]+\}\}\s*/, '').trim()
        )
      );
      continue;
    }

    if (!trimmed.startsWith('|') || trimmed === '|-' || nameColumn < 0) continue;
    const cells = trimmed
      .slice(1)
      .split(/\|\|/g)
      .map((cell) => cell.trim());
    const nameCell = cells[nameColumn];
    if (!nameCell) continue;

    const link = nameCell.match(/\[\[\s*([^|\]#]+)(?:#[^|\]]*)?(?:\|([^\]]*))?\]\]/);
    if (!link) continue;
    const title = cleanWikiName(link[1]);
    const displayName = cleanWikiName(link[2] ?? title);
    if (isPlayerName(title) && isPlayerName(displayName)) {
      players.push({ name: displayName, title });
    }
  }

  return players;
}

function extractSectionLinks(text: string): WikipediaSquadPlayer[] {
  const players: WikipediaSquadPlayer[] = [];
  for (const table of text.matchAll(/\{\|[\s\S]*?\n\|\}/g)) {
    players.push(...extractTablePlayerLinks(table[0]));
  }

  if (players.length > 0) return players;

  for (const line of text.split(/\r?\n/)) {
    if (!/^\s*\*/.test(line)) continue;
    const links = extractWikiLinks(line);
    players.push(...links);
  }
  return players;
}

function extractWikiLinks(text: string): WikipediaSquadPlayer[] {
  const names: WikipediaSquadPlayer[] = [];
  for (const match of text.matchAll(
    /\[\[\s*([^|\]#]+)(?:#[^|\]]*)?(?:\|([^\]]*))?\]\]/g
  )) {
    const title = cleanWikiName(match[1]);
    const displayName = cleanWikiName(match[2] ?? title);
    if (isPlayerName(title) && isPlayerName(displayName)) {
      names.push({ name: displayName, title });
    }
  }

  const seen = new Set<string>();
  return names.filter((name) => {
    const key = name.title.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function fetchWikipediaTeamSquad(title: string): Promise<WikipediaSquadPlayer[]> {
  const normalizedTitle = title.trim();
  if (!normalizedTitle) throw new Error('Select a Wikipedia article first.');

  const url = new URL('https://en.wikipedia.org/w/api.php');
  url.search = new URLSearchParams({
    action: 'parse',
    page: normalizedTitle,
    prop: 'wikitext',
    format: 'json',
    origin: '*',
  }).toString();

  const response = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!response.ok) {
    throw new Error(`Wikipedia squad request failed with status ${response.status}.`);
  }

  const data = asRecord(await response.json());
  const parse = asRecord(data?.parse);
  const wikitext = asRecord(parse?.wikitext);
  const rawText = typeof wikitext?.['*'] === 'string' ? wikitext['*'] : null;
  if (!rawText) throw new Error('Wikipedia returned invalid squad article data.');

  const sectionText = getSectionWikitext(rawText);
  if (!sectionText) {
    throw new Error(
      'No squad section was found in that article. Select a season squad or team roster article.'
    );
  }
  const names = extractSectionLinks(sectionText);
  if (names.length === 0) {
    throw new Error(
      'No squad names were found in that article. Try a season squad or team roster article.'
    );
  }
  return names;
}
