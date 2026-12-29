'use strict';

const https = require('node:https');

const BASE_URL = 'https://meliesmontreuil.fr';
const SCHEDULE_ENDPOINT = BASE_URL + '/FR/ajax/cine/faisan.horaires.journalier';
const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const PROGRAMME_TTL_MS = 60 * 1000;
const DETAIL_TTL_MS = 24 * 60 * 60 * 1000;
const DETAIL_ERROR_TTL_MS = 5 * 60 * 1000;
const DETAIL_CONCURRENCY = 6;

const DAY_NAMES = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

const programmeCache = new Map();
const detailCache = new Map();

function decodeEntities(text) {
  return text
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&rsquo;/g, '’')
    .replace(/&lsquo;/g, '‘')
    .replace(/&laquo;/g, '«')
    .replace(/&raquo;/g, '»')
    .replace(/&eacute;/g, 'é')
    .replace(/&egrave;/g, 'è')
    .replace(/&ecirc;/g, 'ê')
    .replace(/&agrave;/g, 'à')
    .replace(/&ccedil;/g, 'ç')
    .replace(/&ocirc;/g, 'ô')
    .replace(/&icirc;/g, 'î')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)));
}

function cleanText(html) {
  if (!html) return '';
  return decodeEntities(html.replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function httpsUrl(url) {
  return url ? url.replace(/^http:\/\//, 'https://') : url;
}

function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

function weekdayIndex(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function todayParis() {
  return new Intl.DateTimeFormat('fr-CA', {
    timeZone: 'Europe/Paris',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function weekStartFor(dateStr) {
  const offset = (weekdayIndex(dateStr) - 3 + 7) % 7;
  return addDays(dateStr, -offset);
}

function fetchText(url, { timeoutMs = 15000, retries = 3 } = {}) {
  return new Promise((resolve, reject) => {
    let attempt = 0;
    let settled = false;

    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      fn(value);
    };

    const attemptFetch = () => {
      const req = https.request(
        url,
        {
          method: 'GET',
          headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml,*/*' },
          timeout: timeoutMs,
        },
        (res) => {
          const chunks = [];
          res.on('data', (chunk) => chunks.push(chunk));
          res.on('end', () => {
            const body = Buffer.concat(chunks).toString('utf8');
            if (res.statusCode === 200 && body.length > 500) {
              finish(resolve, body);
            } else {
              retry(new Error(`HTTP ${res.statusCode} pour ${url}`));
            }
          });
        }
      );
      req.on('timeout', () => {
        req.destroy();
        retry(new Error(`Délai dépassé pour ${url}`));
      });
      req.on('error', (err) => retry(err));
      req.end();
    };

    const retry = (err) => {
      if (settled) return;
      attempt += 1;
      if (attempt > retries) finish(reject, err);
      else setTimeout(attemptFetch, 400 * attempt);
    };

    attemptFetch();
  });
}

function parseShowtimes(block, days) {
  const markers = [...block.matchAll(/<div class="col-12 (version-seance|ligne_ach1)/g)];
  const showtimes = [];
  let currentVersion = '';

  for (let i = 0; i < markers.length; i++) {
    const start = markers[i].index;
    const end = i + 1 < markers.length ? markers[i + 1].index : block.length;
    const segment = block.slice(start, end);

    if (markers[i][1] === 'version-seance') {
      const labelMatch = segment.match(/<div class="b-seance">([\s\S]*?)<\/div>/);
      currentVersion = labelMatch ? cleanText(labelMatch[1]) : '';
      continue;
    }

    const cells = segment.split(/<div class="col heure-seance/).slice(1, 8);
    cells.forEach((cell, dayIndex) => {
      const timeMatch = cell.match(/container-seance">([\s\S]*?)<\/div>/);
      if (!timeMatch) return;
      const time = cleanText(timeMatch[1]);
      if (!time || time === '-') return;
      const day = days[dayIndex];
      if (!day) return;
      const linkMatch = cell.match(/<a href="([^"]+)"/);
      showtimes.push({
        date: day.date,
        time,
        version: currentVersion,
        bookingUrl: linkMatch ? decodeEntities(linkMatch[1]) : null,
      });
    });
  }

  return showtimes;
}

function parseFilmBlock(block, days) {
  const linkMatch = block.match(/fiche-film-cinema\/M(\d+)\/([a-z0-9-]+)\.html/i);
  if (!linkMatch) return null;
  const id = linkMatch[1];

  const posterMatch = block.match(/data-original="(https:\/\/[^"]+)"/);
  const titleMatch =
    block.match(/<div class="h"><h3>([\s\S]*?)<\/h3>/) || block.match(/<h3>([\s\S]*?)<\/h3>/);
  const genreMatch = block.match(/<div class="genre-film"><i>([\s\S]*?)<\/i>/);
  const audienceMatch = block.match(/mention-plus [a-z-]+">([^<]+)</);
  const directorMatch = block.match(/<div class="rea-film">([\s\S]*?)<\/div>/);
  const synopsisMatch = block.match(/<div class="zone-extra-detail-plus">([\s\S]*?)<hr/);

  let genre = '';
  let duration = '';
  if (genreMatch) {
    const parts = cleanText(genreMatch[1]).split('|').map((part) => part.trim());
    genre = parts[0] || '';
    duration = parts[1] || '';
  }

  return {
    id,
    url: `${BASE_URL}/FR/fiche-film-cinema/M${id}/${linkMatch[2]}.html`,
    title: titleMatch ? cleanText(titleMatch[1]) : '',
    poster: posterMatch ? httpsUrl(posterMatch[1]) : null,
    genre,
    duration,
    audience: audienceMatch ? cleanText(audienceMatch[1]) : '',
    director: directorMatch
      ? cleanText(directorMatch[1]).replace(/^Réalisation\s*:\s*/i, '')
      : '',
    shortSynopsis: synopsisMatch ? cleanText(synopsisMatch[1]) : '',
    preview: block.includes('logo-avant-premiere'),
    showtimes: parseShowtimes(block, days),
  };
}

function parseWeek(html, requestedDate) {
  const selected = html.match(/<option value="(\d{4}-\d{2}-\d{2})" selected="selected">/);
  const weekStart = selected ? selected[1] : weekStartFor(requestedDate);

  const days = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(weekStart, i);
    days.push({
      date,
      dayName: DAY_NAMES[weekdayIndex(date)],
      dayNumber: Number(date.slice(8, 10)),
    });
  }

  const blocks = html.split('<div class="row featurette esp-fiche-horaire">').slice(1);
  const films = new Map();

  for (const rawBlock of blocks) {
    const block = rawBlock.split('<!-- fin div-horaire -->')[0];
    const film = parseFilmBlock(block, days);
    if (!film || !film.title) continue;
    const existing = films.get(film.id);
    if (existing) {
      const seen = new Set(existing.showtimes.map((st) => `${st.date}|${st.time}|${st.version}`));
      for (const st of film.showtimes) {
        if (!seen.has(`${st.date}|${st.time}|${st.version}`)) existing.showtimes.push(st);
      }
    } else {
      films.set(film.id, film);
    }
  }

  const legends = [];
  const seenLegend = new Set();
  for (const match of html.matchAll(
    /<span class="leg-([A-Z0-9]+)"><b[^>]*>([\s\S]*?)<\/b>\s*:\s*([\s\S]*?)<\/span>/g
  )) {
    if (seenLegend.has(match[1])) continue;
    seenLegend.add(match[1]);
    legends.push({ code: match[1], label: cleanText(match[3]) });
  }

  return { weekStart, days, films: [...films.values()], legends };
}

function parseFilmDetail(html) {
  const synopsisMatch = html.match(
    /<div itemprop="description" class="EK-fiche-detail-description[^"]*">([\s\S]*?)<\/div>/
  );
  const posterMatch = html.match(/<img src="([^"]+)"[^>]*itemprop="image"/);
  const genreMatch = html.match(/<span class="ca-genre"><strong>Genre : <\/strong><\/span>([^<]+)</);
  const durationMatch = html.match(/itemprop="duration">([^<]+)</);
  const directorMatch = html.match(/itemprop="director"[^>]*>\s*<span itemprop="name">([^<]+)</);
  const releaseMatch = html.match(/itemprop="dateCreated">([^<]+)</);
  const audienceMatch = html.match(/mention-vignette-max EK-aff [a-z-]+">([^<]+)</);

  return {
    synopsis: synopsisMatch ? cleanText(synopsisMatch[1]) : '',
    poster: posterMatch ? httpsUrl(posterMatch[1]) : null,
    genre: genreMatch ? cleanText(genreMatch[1]) : '',
    duration: durationMatch ? cleanText(durationMatch[1]) : '',
    director: directorMatch ? cleanText(directorMatch[1]) : '',
    releaseDate: releaseMatch ? cleanText(releaseMatch[1]) : '',
    audience: audienceMatch ? cleanText(audienceMatch[1]) : '',
  };
}

async function getFilmDetail(film) {
  const cached = detailCache.get(film.id);
  if (cached && cached.expiresAt > Date.now()) return cached.detail;

  let detail = null;
  try {
    const html = await fetchText(film.url, { timeoutMs: 12000, retries: 2 });
    detail = parseFilmDetail(html);
  } catch (err) {
    console.error(`[detail] échec pour le film ${film.id}: ${err.message}`);
  }

  detailCache.set(film.id, {
    expiresAt: Date.now() + (detail ? DETAIL_TTL_MS : DETAIL_ERROR_TTL_MS),
    detail,
  });
  return detail;
}

async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let index = 0;
  async function worker() {
    while (index < items.length) {
      const current = index;
      index += 1;
      results[current] = await fn(items[current], current);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return results;
}

async function getProgramme(requestedDate) {
  const target = requestedDate || todayParis();
  const cacheKey = weekStartFor(target);
  const cached = programmeCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.data;

  const html = await fetchText(`${SCHEDULE_ENDPOINT}?idMS=&dprog=${target}`);
  const week = parseWeek(html, target);

  const films = week.films.filter((film) => film.showtimes.length > 0);
  await mapLimit(films, DETAIL_CONCURRENCY, async (film) => {
    const detail = await getFilmDetail(film);
    if (detail) {
      film.synopsis = detail.synopsis || film.shortSynopsis;
      film.poster = detail.poster || film.poster;
      film.genre = detail.genre || film.genre;
      film.duration = detail.duration || film.duration;
      film.director = detail.director || film.director;
      film.audience = detail.audience || film.audience;
      film.releaseDate = detail.releaseDate || '';
    } else {
      film.synopsis = film.shortSynopsis;
      film.releaseDate = '';
    }
    delete film.shortSynopsis;
    film.showtimes.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  });

  const today = todayParis();
  const data = {
    cinema: 'Le Méliès — Montreuil',
    source: BASE_URL + '/FR/43/horaires-cinema-le-melies-montreuil.html',
    weekStart: week.weekStart,
    weekEnd: addDays(week.weekStart, 6),
    days: week.days.map((day) => ({ ...day, isToday: day.date === today })),
    legends: week.legends,
    films,
    fetchedAt: new Date().toISOString(),
  };

  programmeCache.set(week.weekStart, { expiresAt: Date.now() + PROGRAMME_TTL_MS, data });
  return data;
}

module.exports = {
  getProgramme,
  todayParis,
  addDays,
  weekStartFor,
  parseWeek,
  parseFilmDetail,
  cleanText,
};
