'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { parseWeek, parseFilmDetail, weekStartFor, addDays, cleanText } = require('../lib/programme');

const WEEK_HTML = `
<select id="selecteurSemaine" class="form-control">
  <option value="2026-12-23" selected="selected">Semaine du 23/12 au 29/12</option>
  <option value="2026-12-30" >Semaine du 30/12 au 05/01</option>
</select>
<div class="row featurette esp-fiche-horaire">
  <div class="img-aff"><a href="http://meliesmontreuil.fr/FR/fiche-film-cinema/M3959/the-baltimorons-noel-a-baltimore.html"><img class="lazy vignette-aff" src="/img/chargement.png" data-original="https://cinemedia.cine.digital/medias/1/2d/affiche.jpeg" alt="THE BALTIMORONS" width="100%"></a>
    <div class="zone-info-film"><div class="aff-zone-info-film"><img src="/public/fichiers/logo-avant-premiere/avant-mini.png?v=14" class="avant-mini" /></div></div>
    <div class="aff-genre-new typeGenre">Comédie</div>
    <div class="mention-plus tout-public">TOUT PUBLIC</div>
  </div>
  <div class="layout-aff">
    <div class="h"><h3>THE BALTIMORONS NOEL A BALTIMORE</h3>
      <div class="version"><div class="genre-film"><i>Comédie | 01h41</i></div></div>
    </div>
    <div class="p">
      <div class="zone-extra-detail-plus">
        <br>
        Le veille de Noël, Cliff, humoriste…        <hr style="border:none;">
        <div class="rea-film">
          <strong>Réalisation :</strong> Jay Dyplass<br>
        </div>
      </div>
    </div>
  </div>
  <div class="div-horaire">
    <div class="col jour-seance color-jour"><span class="aff-gd-jour">MER.<br></span><span class="jour-mob">23</span></div>
    <div class="col jour-seance"><span class="aff-gd-jour">JEU.<br></span><span class="jour-mob">24</span></div>
    <div class="col jour-seance color-jour"><span class="aff-gd-jour">VEN.<br></span><span class="jour-mob">25</span></div>
    <div class="col jour-seance"><span class="aff-gd-jour">SAM.<br></span><span class="jour-mob">26</span></div>
    <div class="col jour-seance color-jour"><span class="aff-gd-jour">DIM.<br></span><span class="jour-mob">27</span></div>
    <div class="col jour-seance"><span class="aff-gd-jour">LUN.<br></span><span class="jour-mob">28</span></div>
    <div class="col jour-seance color-jour auj-cell"><span class="aff-gd-jour">MAR.<br></span><span class="jour-mob">29</span></div>
    <div class="col-12 version-seance" data-toggle="popover">Séances
      <div class="b-seance">
        VOST&nbsp;FR&nbsp;            </div></div>
    <div class="col-12 ligne_ach1 pad-zero">
      <div class="col-12 pad-normal">
        <div class="row pad-zero">
          <div class="col heure-seance 2923 color-heure">-</div><div class="col heure-seance 2924">-</div><div class="col heure-seance 2925 color-heure">-</div><div class="col heure-seance 2926">-</div><div class="col heure-seance 2927 color-heure">-</div><div class="col heure-seance 2928">-</div><div class="col heure-seance auj_cell2 color-heure">
            <div class="Erakys_bulle_detail jello">
              <a href="https://montreuillemelies.cine.boutique/media/3959?showId=82694" class="Erakys_select_seance" data-action="reservation" data-film="3959" target="_blank" title="Réserver">
                <div class="container-seance">
                  18h00</div></a>
            </div>
          </div>
        </div>
      </div>
    </div>
    <div class="col-12 version-seance" data-toggle="popover">Séances
      <div class="b-seance">
        VF&nbsp;            </div></div>
    <div class="col-12 ligne_ach1 pad-zero">
      <div class="col-12 pad-normal">
        <div class="row pad-zero">
          <div class="col heure-seance 2923 color-heure">
            <div class="Erakys_bulle_detail jello">
              <a href="https://montreuillemelies.cine.boutique/media/3959?showId=82700" class="Erakys_select_seance" target="_blank">
                <div class="container-seance">
                  14h30</div></a>
            </div>
          </div><div class="col heure-seance 2924">-</div><div class="col heure-seance 2925 color-heure">-</div><div class="col heure-seance 2926">-</div><div class="col heure-seance 2927 color-heure">-</div><div class="col heure-seance 2928">-</div><div class="col heure-seance auj_cell2 color-heure">-</div>
        </div>
      </div>
    </div>
    <div class="sigle">
      <span class="leg-VOST"><b style="vertical-align: text-bottom;">VOST&nbsp;</b> : Sous Titrée</span>&nbsp;&nbsp;
      <span class="leg-VF"><b>VF&nbsp;</b> : Version Française</span>
    </div>
  </div>
</div><!-- fin div-horaire -->
`;

const DETAIL_HTML = `
<div itemscope="" itemtype="https://schema.org/Movie" class="col-lg-12 film-detail-img-black">
  <img src="https://cinemedia.cine.digital/medias/1/2d/affiche.jpeg" alt="" border="0" class="featurette-image img-fluid mx-auto img-film" itemprop="image">
  <h1 itemprop="name">THE BALTIMORONS NOEL A BALTIMORE</h1>
  <div class="mention-vignette-max EK-aff tout-public">TOUT PUBLIC</div>
  <div class="fiche-detail ">
    <div itemprop="description" class="EK-fiche-detail-description mb-3">Le veille de Noël, Cliff, humoriste qui se relève doucement d’une grosse dépression. Par un concours de circonstances, leur rencontre se transforme en odyssée urbaine.</div>
    <span class="EK-detail-film EK-mt-10">
      <span class="genre-detail-aff EK-mt-10"><span class="ca-genre"><strong>Genre : </strong></span>Comédie</span><br>
      <span class="duree-detail-aff"><strong>Durée :</strong> <span itemprop="duration">01h41</span></span>
      <div class="fiche-sortie" style=""><strong>Sortie :</strong> <span itemprop="dateCreated">30/12/2026</span></div>
      <span class="realisation-detail-aff"><strong>Réalisation : </strong><span itemprop="director" itemscope="" itemtype="http://schema.org/Person"><span itemprop="name">Jay Dyplass</span></span></span><br>
    </span>
  </div>
</div>
`;

test('cleanText décroche les balises et décode les entités', () => {
  assert.equal(cleanText('<strong>Réalisation :</strong> Jay&nbsp;Dyplass<br>'), 'Réalisation : Jay Dyplass');
  assert.equal(cleanText('L&amp;rsquo;étrange'), 'L’étrange');
});

test('weekStartFor calibre la semaine sur le mercredi', () => {
  assert.equal(weekStartFor('2026-12-29'), '2026-12-23');
  assert.equal(weekStartFor('2026-12-23'), '2026-12-23');
  assert.equal(weekStartFor('2026-12-22'), '2026-12-16');
  assert.equal(addDays('2026-12-29', 7), '2027-01-05');
});

test('parseWeek extrait les films, les séances et les légendes', () => {
  const week = parseWeek(WEEK_HTML, '2026-12-29');

  assert.equal(week.weekStart, '2026-12-23');
  assert.equal(week.days.length, 7);
  assert.equal(week.days[0].date, '2026-12-23');
  assert.equal(week.days[0].dayName, 'mercredi');
  assert.equal(week.days[6].date, '2026-12-29');
  assert.equal(week.days[6].dayName, 'mardi');

  assert.equal(week.films.length, 1);
  const film = week.films[0];
  assert.equal(film.id, '3959');
  assert.equal(film.title, 'THE BALTIMORONS NOEL A BALTIMORE');
  assert.equal(film.poster, 'https://cinemedia.cine.digital/medias/1/2d/affiche.jpeg');
  assert.equal(film.genre, 'Comédie');
  assert.equal(film.duration, '01h41');
  assert.equal(film.audience, 'TOUT PUBLIC');
  assert.equal(film.director, 'Jay Dyplass');
  assert.equal(film.preview, true);
  assert.equal(
    film.url,
    'https://meliesmontreuil.fr/FR/fiche-film-cinema/M3959/the-baltimorons-noel-a-baltimore.html'
  );

  assert.equal(film.showtimes.length, 2);
  const vos = film.showtimes.find((st) => st.version === 'VOST FR');
  assert.deepEqual(vos, {
    date: '2026-12-29',
    time: '18h00',
    version: 'VOST FR',
    bookingUrl: 'https://montreuillemelies.cine.boutique/media/3959?showId=82694',
  });
  const vf = film.showtimes.find((st) => st.version === 'VF');
  assert.equal(vf.date, '2026-12-23');
  assert.equal(vf.time, '14h30');

  assert.deepEqual(week.legends, [
    { code: 'VOST', label: 'Sous Titrée' },
    { code: 'VF', label: 'Version Française' },
  ]);
});

test('parseWeek déduplique les blocs répétés du même film', () => {
  const duplicated = WEEK_HTML + WEEK_HTML;
  const week = parseWeek(duplicated, '2026-12-29');
  assert.equal(week.films.length, 1);
  assert.equal(week.films[0].showtimes.length, 2);
});

test('parseWeek tolère une semaine sans option sélectionnée', () => {
  const week = parseWeek('<html><body>Aucun programme</body></html>', '2027-03-10');
  assert.equal(week.weekStart, weekStartFor('2027-03-10'));
  assert.equal(week.films.length, 0);
});

test('parseFilmDetail extrait le synopsis complet et les infos', () => {
  const detail = parseFilmDetail(DETAIL_HTML);
  assert.equal(
    detail.synopsis,
    'Le veille de Noël, Cliff, humoriste qui se relève doucement d’une grosse dépression. Par un concours de circonstances, leur rencontre se transforme en odyssée urbaine.'
  );
  assert.equal(detail.poster, 'https://cinemedia.cine.digital/medias/1/2d/affiche.jpeg');
  assert.equal(detail.genre, 'Comédie');
  assert.equal(detail.duration, '01h41');
  assert.equal(detail.director, 'Jay Dyplass');
  assert.equal(detail.releaseDate, '30/12/2026');
  assert.equal(detail.audience, 'TOUT PUBLIC');
});
