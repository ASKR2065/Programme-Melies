'use strict';

// Génère un aperçu statique autonome (un seul fichier HTML) de la page,
// avec les données réelles des fixtures intégrées : les deux onglets, le
// sélecteur de jour et la navigation entre semaines fonctionnent sans serveur.
//
// Usage : node scripts/build-preview.js <sortie.html>

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || path.join(ROOT, 'apercu.html');

const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'public', 'style.css'), 'utf8');
const appJs = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');

const fixtures = ['programme-semaine-courante.json', 'programme-semaine-suivante.json'].map(
  (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'test', 'fixtures', name), 'utf8'))
);

const captureDate = new Intl.DateTimeFormat('fr-FR', {
  dateStyle: 'long',
  timeStyle: 'short',
  timeZone: 'Europe/Paris',
}).format(new Date(fixtures[0].fetchedAt));

const shim = `
(function () {
  'use strict';
  var WEEKS = ${JSON.stringify(fixtures)};
  var BANNER = 'Aperçu statique de la version Node — données réelles intégrées le ${captureDate}. ' +
    'Dans la version servie par node server.js, ces données sont rechargées toutes les 5 minutes.';

  function weekStartFor(dateStr) {
    var parts = dateStr.split('-').map(Number);
    var day = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])).getUTCDay();
    var offset = (day - 3 + 7) % 7;
    return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] - offset)).toISOString().slice(0, 10);
  }

  function addDays(dateStr, n) {
    var parts = dateStr.split('-').map(Number);
    return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + n)).toISOString().slice(0, 10);
  }

  function emptyWeek(dateStr) {
    var start = weekStartFor(dateStr);
    var days = [];
    for (var i = 0; i < 7; i++) {
      var date = addDays(start, i);
      days.push({ date: date, dayName: '', dayNumber: Number(date.slice(8, 10)), isToday: false });
    }
    return {
      cinema: WEEKS[0].cinema,
      source: WEEKS[0].source,
      weekStart: start,
      weekEnd: addDays(start, 6),
      days: days,
      legends: WEEKS[0].legends,
      films: [],
      fetchedAt: WEEKS[0].fetchedAt,
    };
  }

  window.fetch = function (url) {
    var match = /date=(\\d{4}-\\d{2}-\\d{2})/.exec(String(url));
    var requested = match ? match[1] : WEEKS[0].weekStart;
    var data = null;
    for (var i = 0; i < WEEKS.length; i++) {
      if (requested >= WEEKS[i].weekStart && requested <= WEEKS[i].weekEnd) data = WEEKS[i];
    }
    if (!data) data = emptyWeek(requested);
    return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve(data); } });
  };

  var banner = document.createElement('div');
  banner.textContent = BANNER;
  banner.setAttribute('style',
    'background:#9a6b00;color:#fff;padding:10px 16px;font:14px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;text-align:center;');
  document.body.appendChild(banner);
})();
`;

let html = indexHtml
  .replace('<link rel="stylesheet" href="/style.css" />', () => '<style>\n' + css + '\n</style>')
  .replace('<script src="/app.js"></script>', () => '<script>\n' + shim + '\n</script>\n<script>\n' + appJs + '\n</script>');

if (html.includes('/style.css') || html.includes('/app.js')) {
  throw new Error("Échec de l'intégration des ressources dans l'aperçu");
}

fs.writeFileSync(OUT, html);
console.log('Aperçu écrit : ' + OUT + ' (' + html.length + ' octets)');
