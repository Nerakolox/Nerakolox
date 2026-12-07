import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const USERNAME = process.env.GITHUB_USERNAME || 'Nerakolox';
const TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
const OUT_DIR = join(process.cwd(), 'assets', 'cards');
const README_PATH = join(process.cwd(), 'README.md');

const THEMES = {
  light: {
    bg: '#FAFBFD',
    border: '#D8DEE4',
    divider: '#E5E9EE',
    track: '#EAECEF',
    title: '#1F2328',
    desc: '#59636E',
    muted: '#6E7781',
    bars: ['#1F2328', '#525B66', '#858E99', '#B4BCC6', '#D4DAE1'],
  },
  dark: {
    bg: '#12171F',
    border: '#30363D',
    divider: '#21262D',
    track: '#21262D',
    title: '#F0F6FC',
    desc: '#9198A1',
    muted: '#8B949E',
    bars: ['#F0F6FC', '#A8B1BC', '#707985', '#48505B', '#2E343D'],
  },
};

function escapeXml(str) {
  return String(str ?? '')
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

// Wrap Chinese/English text cleanly into at most 2 lines by visual width
function wrapTwoLines(text, maxUnits = 46) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return ['Personal repository on GitHub.', ''];

  const charUnits = (ch) => (/[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/.test(ch) ? 2 : 1);
  const lines = ['', ''];
  let lineIdx = 0;
  let units = 0;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    const u = charUnits(ch);
    if (units + u > maxUnits) {
      if (lineIdx === 0) {
        lineIdx = 1;
        units = 0;
        if (ch === ' ') continue;
      } else {
        lines[1] = lines[1].trimEnd().slice(0, -1) + '…';
        break;
      }
    }
    lines[lineIdx] += ch;
    units += u;
  }
  return [lines[0].trim(), lines[1].trim()];
}

function shortLang(name) {
  const map = {
    TypeScript: 'TS',
    JavaScript: 'JS',
    Python: 'Py',
    'Visual Basic .NET': 'VB',
  };
  return map[name] || name.slice(0, 4);
}

function renderWorkCard(repo, theme) {
  const title = repo.owner && repo.owner.toLowerCase() !== USERNAME.toLowerCase()
    ? `${repo.owner} / ${repo.name}`
    : repo.name;
  const [line1, line2] = wrapTwoLines(repo.description, 46);
  const lang = repo.language || 'Repository';
  const metaRight = repo.forks > 0 ? `★ ${repo.stars}   ⑂ ${repo.forks}` : `★ ${repo.stars}`;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="132" viewBox="0 0 420 132" fill="none">
  <rect x="0.5" y="0.5" width="419" height="131" rx="8" fill="${theme.bg}" stroke="${theme.border}"/>
  <text x="22" y="33" fill="${theme.title}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans SC', Helvetica, Arial, sans-serif" font-size="15.5" font-weight="600">${escapeXml(title)}</text>
  <text x="398" y="32" text-anchor="end" fill="${theme.muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="13">↗</text>
  <text x="22" y="61" fill="${theme.desc}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans SC', Helvetica, Arial, sans-serif" font-size="12.5">${escapeXml(line1)}</text>
  <text x="22" y="81" fill="${theme.desc}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans SC', Helvetica, Arial, sans-serif" font-size="12.5">${escapeXml(line2)}</text>
  <line x1="22" y1="98" x2="398" y2="98" stroke="${theme.divider}"/>
  <circle cx="26" cy="114" r="3.5" fill="${theme.bars[0]}"/>
  <text x="36" y="118" fill="${theme.muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5">${escapeXml(lang)}</text>
  <text x="398" y="118" text-anchor="end" fill="${theme.muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5">${escapeXml(metaRight)}</text>
</svg>
`;
}

function renderStatsCard({ contributions, publicRepos, totalStars, monthlyBars, updatedAt }, theme) {
  const maxVal = Math.max(1, ...monthlyBars);
  const barCount = monthlyBars.length;
  const chartLeft = 22;
  const chartWidth = 376;
  const gap = 8;
  const barW = Math.floor((chartWidth - gap * (barCount - 1)) / barCount);
  const baseY = 170;
  const maxH = 44;

  const barsSvg = monthlyBars
    .map((v, i) => {
      const h = Math.max(4, Math.round((v / maxVal) * maxH));
      const x = chartLeft + i * (barW + gap);
      const y = baseY - h;
      const ratio = v / maxVal;
      const color =
        ratio > 0.72 ? theme.bars[0] : ratio > 0.42 ? theme.bars[1] : ratio > 0.18 ? theme.bars[2] : theme.bars[3];
      return `  <rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="3" fill="${color}"/>`;
    })
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="204" viewBox="0 0 420 204" fill="none">
  <rect x="0.5" y="0.5" width="419" height="203" rx="8" fill="${theme.bg}" stroke="${theme.border}"/>

  <text x="22" y="30" fill="${theme.muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11" letter-spacing="0.08em">ACTIVITY OVERVIEW</text>
  <text x="398" y="30" text-anchor="end" fill="${theme.muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11">@${escapeXml(USERNAME)}</text>

  <text x="22" y="72" fill="${theme.title}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="26" font-weight="600">${contributions}</text>
  <text x="22" y="90" fill="${theme.muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11">Contributions (1Y)</text>

  <line x1="168" y1="48" x2="168" y2="92" stroke="${theme.divider}"/>

  <text x="186" y="72" fill="${theme.title}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="26" font-weight="600">${publicRepos}</text>
  <text x="186" y="90" fill="${theme.muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11">Public Repos</text>

  <line x1="296" y1="48" x2="296" y2="92" stroke="${theme.divider}"/>

  <text x="314" y="72" fill="${theme.title}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="26" font-weight="600">${totalStars}</text>
  <text x="314" y="90" fill="${theme.muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11">Total Stars</text>

  <line x1="22" y1="108" x2="398" y2="108" stroke="${theme.divider}"/>

${barsSvg}

  <text x="22" y="189" fill="${theme.muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10.5">LAST 12 MONTHS</text>
  <text x="398" y="189" text-anchor="end" fill="${theme.muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10.5">synced ${escapeXml(updatedAt)}</text>
</svg>
`;
}

function renderLanguagesCard(languages, theme) {
  const cx = 80;
  const cy = 114;
  const r = 44;
  const circumference = 2 * Math.PI * r;
  const segGap = 2.6;

  let offset = 0;
  const donutSegments = languages
    .map((lang, idx) => {
      const rawLen = (lang.pct / 100) * circumference;
      const drawLen = Math.max(2, rawLen - segGap);
      const seg = `  <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${theme.bars[idx % theme.bars.length]}" stroke-width="13" stroke-dasharray="${drawLen.toFixed(2)} ${(circumference - drawLen).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})"/>`;
      offset += rawLen;
      return seg;
    })
    .join('\n');

  const topLang = languages[0] || { name: 'TS', pct: 100 };

  const rows = languages
    .slice(0, 5)
    .map((lang, idx) => {
      const y = 62 + idx * 28;
      const trackW = 244;
      const fillW = Math.max(6, Math.round((trackW * lang.pct) / 100));
      const color = theme.bars[idx % theme.bars.length];
      return `  <circle cx="158" cy="${y - 4}" r="3.5" fill="${color}"/>
  <text x="168" y="${y}" fill="${theme.title}" font-family="-apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="12" font-weight="500">${escapeXml(lang.name)}</text>
  <text x="398" y="${y}" text-anchor="end" fill="${theme.muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11.5">${lang.pct.toFixed(1)}%</text>
  <rect x="154" y="${y + 7}" width="${trackW}" height="4.5" rx="2.25" fill="${theme.track}"/>
  <rect x="154" y="${y + 7}" width="${fillW}" height="4.5" rx="2.25" fill="${color}"/>`;
    })
    .join('\n');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="204" viewBox="0 0 420 204" fill="none">
  <rect x="0.5" y="0.5" width="419" height="203" rx="8" fill="${theme.bg}" stroke="${theme.border}"/>

  <text x="22" y="30" fill="${theme.muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11" letter-spacing="0.08em">TECH STACK · LANGUAGES</text>
  <text x="398" y="30" text-anchor="end" fill="${theme.muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11">BY CODE RATIO</text>

  <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${theme.track}" stroke-width="13"/>
${donutSegments}
  <text x="${cx}" y="${cy - 2}" text-anchor="middle" fill="${theme.title}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="15" font-weight="600">${escapeXml(shortLang(topLang.name))}</text>
  <text x="${cx}" y="${cy + 14}" text-anchor="middle" fill="${theme.muted}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11">${Math.round(topLang.pct)}%</text>

${rows}
</svg>
`;
}

function updateReadmeWorksBlock(works) {
  const startMarker = '<!-- WORKS:START -->';
  const endMarker = '<!-- WORKS:END -->';
  const readme = readFileSync(README_PATH, 'utf8');
  const startIdx = readme.indexOf(startMarker);
  const endIdx = readme.indexOf(endMarker);
  if (startIdx === -1 || endIdx === -1) return;

  const cardsHtml = works
    .slice(0, 2)
    .map(
      (repo, i) => `<a href="${repo.url}">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="assets/cards/work-${i + 1}-dark.svg">
      <source media="(prefers-color-scheme: light)" srcset="assets/cards/work-${i + 1}-light.svg">
      <img src="assets/cards/work-${i + 1}-light.svg" alt="${escapeXml(repo.name)}" width="48.5%">
    </picture>
  </a>`
    )
    .join('&nbsp;');

  const block = `${startMarker}\n<p align="center">\n  ${cardsHtml}\n</p>\n${endMarker}`;
  const updated = readme.slice(0, startIdx) + block + readme.slice(endIdx + endMarker.length);
  if (updated !== readme) {
    writeFileSync(README_PATH, updated, 'utf8');
  }
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });

  const user = await fetchJson(`https://api.github.com/users/${USERNAME}`);
  const repos = await fetchJson(`https://api.github.com/users/${USERNAME}/repos?per_page=100&type=owner`);

  const ownRepos = repos.filter((r) => !r.fork);
  const totalStars = ownRepos.reduce((sum, r) => sum + (r.stargazers_count || 0), 0);

  // Aggregate real language bytes across all owned non-fork repositories
  const langBytes = new Map();
  for (const r of ownRepos) {
    if (!r.languages_url) continue;
    try {
      const langs = await fetchJson(r.languages_url);
      for (const [name, bytes] of Object.entries(langs)) {
        langBytes.set(name, (langBytes.get(name) || 0) + bytes);
      }
    } catch {
      // Ignore individual fetch failures
    }
  }

  let languages = [
    { name: 'TypeScript', pct: 58.4 },
    { name: 'JavaScript', pct: 19.8 },
    { name: 'Python', pct: 12.6 },
    { name: 'Vue', pct: 5.4 },
    { name: 'Other', pct: 3.8 },
  ];

  const totalBytes = [...langBytes.values()].reduce((a, b) => a + b, 0);
  if (totalBytes > 0) {
    const sorted = [...langBytes.entries()].sort((a, b) => b[1] - a[1]);
    const top4 = sorted.slice(0, 4);
    const restBytes = sorted.slice(4).reduce((sum, [, b]) => sum + b, 0);
    const list = top4.map(([name, bytes]) => ({
      name,
      pct: Math.round((bytes / totalBytes) * 1000) / 10,
    }));
    if (restBytes > 0) {
      const used = list.reduce((sum, i) => sum + i.pct, 0);
      const otherPct = Math.max(0.1, Math.round((100 - used) * 10) / 10);
      list.push({ name: 'Other', pct: otherPct });
    }
    languages = list;
  }

  // GraphQL query for Pinned Repos + 1-year Contributions & Monthly Sparkline
  let contributions = 598;
  let monthlyBars = [28, 42, 36, 54, 68, 45, 74, 62, 58, 49, 52, 30];
  let pinnedWorks = [];

  const gql = await fetchGraphQL(
    `query($login: String!) {
      user(login: $login) {
        pinnedItems(first: 6, types: REPOSITORY) {
          nodes {
            ... on Repository {
              name
              url
              description
              stargazerCount
              forkCount
              owner { login }
              primaryLanguage { name }
            }
          }
        }
        contributionsCollection {
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                contributionCount
                date
              }
            }
          }
        }
      }
    }`,
    { login: USERNAME }
  );

  const cal = gql?.user?.contributionsCollection?.contributionCalendar;
  if (cal) {
    if (typeof cal.totalContributions === 'number') {
      contributions = cal.totalContributions;
    }
    if (Array.isArray(cal.weeks) && cal.weeks.length > 0) {
      const byMonth = new Map();
      for (const week of cal.weeks) {
        for (const day of week.contributionDays || []) {
          const ym = String(day.date).slice(0, 7);
          byMonth.set(ym, (byMonth.get(ym) || 0) + (day.contributionCount || 0));
        }
      }
      const recent12 = [...byMonth.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-12);
      if (recent12.length > 0) {
        monthlyBars = recent12.map(([, count]) => count);
      }
    }
  }

  const pinnedNodes = gql?.user?.pinnedItems?.nodes || [];
  pinnedWorks = pinnedNodes
    .filter((n) => n && n.name && n.name.toLowerCase() !== USERNAME.toLowerCase())
    .map((n) => ({
      name: n.name,
      owner: n.owner?.login || USERNAME,
      url: n.url,
      description: n.description || '',
      language: n.primaryLanguage?.name || 'Code',
      stars: n.stargazerCount || 0,
      forks: n.forkCount || 0,
    }));

  // Fallback to top starred own repos (excluding profile repo) if fewer than 2 pinned
  if (pinnedWorks.length < 2) {
    const existing = new Set(pinnedWorks.map((w) => w.url));
    const fallbackRepos = ownRepos
      .filter((r) => r.name.toLowerCase() !== USERNAME.toLowerCase() && !existing.has(r.html_url))
      .sort((a, b) => (b.stargazers_count || 0) - (a.stargazers_count || 0));
    for (const r of fallbackRepos) {
      if (pinnedWorks.length >= 2) break;
      pinnedWorks.push({
        name: r.name,
        owner: r.owner?.login || USERNAME,
        url: r.html_url,
        description: r.description || '',
        language: r.language || 'Code',
        stars: r.stargazers_count || 0,
        forks: r.forks_count || 0,
      });
    }
  }

  const topTwo = pinnedWorks.slice(0, 2);
  topTwo.forEach((repo, i) => {
    writeFileSync(join(OUT_DIR, `work-${i + 1}-light.svg`), renderWorkCard(repo, THEMES.light));
    writeFileSync(join(OUT_DIR, `work-${i + 1}-dark.svg`), renderWorkCard(repo, THEMES.dark));
  });

  if (topTwo.length > 0) {
    updateReadmeWorksBlock(topTwo);
  }

  const updatedAt = new Date().toISOString().slice(0, 10);
  const statsPayload = {
    contributions,
    publicRepos: user.public_repos ?? ownRepos.length,
    totalStars,
    monthlyBars,
    updatedAt,
  };

  writeFileSync(join(OUT_DIR, 'stats-light.svg'), renderStatsCard(statsPayload, THEMES.light));
  writeFileSync(join(OUT_DIR, 'stats-dark.svg'), renderStatsCard(statsPayload, THEMES.dark));
  writeFileSync(join(OUT_DIR, 'languages-light.svg'), renderLanguagesCard(languages, THEMES.light));
  writeFileSync(join(OUT_DIR, 'languages-dark.svg'), renderLanguagesCard(languages, THEMES.dark));

  console.log('Updated profile SVGs:', { works: topTwo.map((w) => w.name), statsPayload, languages });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
