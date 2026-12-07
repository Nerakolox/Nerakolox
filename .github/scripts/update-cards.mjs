import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const USERNAME = process.env.GITHUB_USERNAME || 'Nerakolox';
const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
const OUT_DIR = join(process.cwd(), 'assets', 'cards');

const THEMES = {
  light: {
    bg: '#FAFBFD',
    border: '#D8DEE4',
    divider: '#E5E9EE',
    title: '#1F2328',
    desc: '#59636E',
    muted: '#6E7781',
    bars: ['#1F2328', '#57606A', '#8C959F', '#D0D7DE'],
  },
  dark: {
    bg: '#12171F',
    border: '#30363D',
    divider: '#21262D',
    title: '#F0F6FC',
    desc: '#9198A1',
    muted: '#8B949E',
    bars: ['#F0F6FC', '#9CA3AF', '#656D76', '#30363D'],
  },
};

function escapeXml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function authHeaders() {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'Nerakolox-Profile-Generator',
  };
  if (TOKEN) headers.Authorization = `Bearer ${TOKEN}`;
  return headers;
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: authHeaders() });
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

async function fetchGraphQL(query, variables) {
  if (!TOKEN) return null;
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { ...authHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) return null;
  const json = await res.json();
  return json.errors ? null : json.data;
}

function shortLang(name) {
  const map = { JavaScript: 'JS', TypeScript: 'TS' };
  return map[name] || name;
}

function renderStatsCard({ contributions, publicRepos, totalStars, languages, updatedAt }, theme) {
  const barWidth = 338;
  const gap = 3;
  const usableWidth = barWidth - gap * Math.max(0, languages.length - 1);
  let cursorX = 488;
  const barRects = languages
    .map((lang, idx) => {
      const w = Math.max(10, Math.round((usableWidth * lang.pct) / 100));
      const actualW = idx === languages.length - 1 ? Math.max(8, 488 + barWidth - cursorX) : w;
      const rect = `  <rect x="${cursorX}" y="50" width="${actualW}" height="9" rx="2" fill="${theme.bars[idx]}"/>`;
      cursorX += actualW + gap;
      return rect;
    })
    .join('\n');

  const legendSlots = [493, 582, 668, 756];
  const legendItems = languages
    .map((lang, idx) => {
      const cx = legendSlots[idx] ?? 493 + idx * 86;
      const label = `${shortLang(lang.name)} ${lang.pct}%`;
      return `  <circle cx="${cx}" cy="76" r="3.5" fill="${theme.bars[idx]}"/>
  <text x="${cx + 9}" y="80" fill="${theme.desc}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5">${escapeXml(label)}</text>`;
    })
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="852" height="148" viewBox="0 0 852 148" fill="none">
  <rect x="0.5" y="0.5" width="851" height="147" rx="8" fill="${theme.bg}" stroke="${theme.border}"/>

  <text x="26" y="36" fill="${theme.muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5" letter-spacing="0.06em">CONTRIBUTIONS (1Y)</text>
  <text x="26" y="72" fill="${theme.title}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="28" font-weight="600">${contributions}</text>

  <line x1="186" y1="24" x2="186" y2="78" stroke="${theme.border}"/>

  <text x="208" y="36" fill="${theme.muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5" letter-spacing="0.06em">PUBLIC REPOS</text>
  <text x="208" y="72" fill="${theme.title}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="28" font-weight="600">${publicRepos}</text>

  <line x1="342" y1="24" x2="342" y2="78" stroke="${theme.border}"/>

  <text x="364" y="36" fill="${theme.muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5" letter-spacing="0.06em">TOTAL STARS</text>
  <text x="364" y="72" fill="${theme.title}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="28" font-weight="600">${totalStars}</text>

  <text x="488" y="36" fill="${theme.muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5" letter-spacing="0.06em">LANGUAGE DISTRIBUTION</text>
${barRects}
${legendItems}

  <line x1="24" y1="104" x2="828" y2="104" stroke="${theme.divider}"/>
  <text x="26" y="128" fill="${theme.muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5">@${escapeXml(USERNAME)} · Monochrome Telemetry</text>
  <text x="826" y="128" text-anchor="end" fill="${theme.muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5">synced ${escapeXml(updatedAt)} · GitHub Actions</text>
</svg>
`;
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });

  const user = await fetchJson(`https://api.github.com/users/${USERNAME}`);
  const repos = await fetchJson(`https://api.github.com/users/${USERNAME}/repos?per_page=100&type=owner`);

  const ownRepos = repos.filter((r) => !r.fork);
  const totalStars = ownRepos.reduce((sum, r) => sum + (r.stargazers_count || 0), 0);

  const langBytes = new Map();
  for (const r of ownRepos) {
    if (!r.languages_url) continue;
    try {
      const langs = await fetchJson(r.languages_url);
      for (const [name, bytes] of Object.entries(langs)) {
        langBytes.set(name, (langBytes.get(name) || 0) + bytes);
      }
    } catch {
      // Ignore individual repo language fetch errors
    }
  }

  const totalBytes = [...langBytes.values()].reduce((a, b) => a + b, 0);
  let languages = [
    { name: 'TypeScript', pct: 58 },
    { name: 'JavaScript', pct: 20 },
    { name: 'Python', pct: 14 },
    { name: 'Other', pct: 8 },
  ];

  if (totalBytes > 0) {
    const sorted = [...langBytes.entries()].sort((a, b) => b[1] - a[1]);
    const top3 = sorted.slice(0, 3);
    const restBytes = sorted.slice(3).reduce((sum, [, b]) => sum + b, 0);
    const items = top3.map(([name, bytes]) => ({
      name,
      pct: Math.max(1, Math.round((bytes / totalBytes) * 100)),
    }));
    if (restBytes > 0) {
      const used = items.reduce((sum, i) => sum + i.pct, 0);
      items.push({ name: 'Other', pct: Math.max(1, 100 - used) });
    }
    languages = items;
  }

  let contributions = 598;
  const gql = await fetchGraphQL(
    `query($login: String!) {
      user(login: $login) {
        contributionsCollection {
          contributionCalendar {
            totalContributions
          }
        }
      }
    }`,
    { login: USERNAME }
  );
  const fetchedContrib = gql?.user?.contributionsCollection?.contributionCalendar?.totalContributions;
  if (typeof fetchedContrib === 'number') {
    contributions = fetchedContrib;
  }

  const updatedAt = new Date().toISOString().slice(0, 10);
  const statsPayload = {
    contributions,
    publicRepos: user.public_repos ?? ownRepos.length,
    totalStars,
    languages,
    updatedAt,
  };

  writeFileSync(join(OUT_DIR, 'stats-light.svg'), renderStatsCard(statsPayload, THEMES.light));
  writeFileSync(join(OUT_DIR, 'stats-dark.svg'), renderStatsCard(statsPayload, THEMES.dark));

  console.log('Updated profile stats SVG:', statsPayload);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
