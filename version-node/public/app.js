(function () {
  'use strict';

  var REFRESH_INTERVAL_MS = 5 * 60 * 1000;

  var state = {
    tab: 'day',
    anchorDate: todayStr(),
    selectedDay: todayStr(),
    data: null,
    loading: false,
    lastFetch: 0,
  };

  var els = {
    tabDay: document.getElementById('tab-day'),
    tabWeek: document.getElementById('tab-week'),
    prevWeek: document.getElementById('prev-week'),
    nextWeek: document.getElementById('next-week'),
    weekLabel: document.getElementById('week-label'),
    refresh: document.getElementById('refresh'),
    status: document.getElementById('status'),
    dayPicker: document.getElementById('day-picker'),
    content: document.getElementById('content'),
    legend: document.getElementById('legend'),
    lastUpdate: document.getElementById('last-update'),
  };

  function todayStr() {
    return new Intl.DateTimeFormat('fr-CA', {
      timeZone: 'Europe/Paris',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  }

  function addDays(dateStr, n) {
    var parts = dateStr.split('-').map(Number);
    return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + n)).toISOString().slice(0, 10);
  }

  function h(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  function capitalize(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  function formatLongDate(dateStr) {
    return new Intl.DateTimeFormat('fr-FR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      timeZone: 'UTC',
    }).format(new Date(dateStr + 'T12:00:00Z'));
  }

  function formatShortDay(dateStr) {
    return new Intl.DateTimeFormat('fr-FR', { weekday: 'short', timeZone: 'UTC' }).format(
      new Date(dateStr + 'T12:00:00Z')
    );
  }

  function formatWeekLabel(weekStart, weekEnd) {
    var start = new Date(weekStart + 'T12:00:00Z');
    var end = new Date(weekEnd + 'T12:00:00Z');
    var optsStart = { day: 'numeric', month: 'long', timeZone: 'UTC' };
    var optsEnd = { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' };
    return (
      'Semaine du ' +
      new Intl.DateTimeFormat('fr-FR', optsStart).format(start) +
      ' au ' +
      new Intl.DateTimeFormat('fr-FR', optsEnd).format(end)
    );
  }

  function timeToMinutes(time) {
    var match = /(\d{1,2})h(\d{2})/.exec(time);
    return match ? Number(match[1]) * 60 + Number(match[2]) : 0;
  }

  function showtimesForDay(film, date) {
    return film.showtimes.filter(function (st) {
      return st.date === date;
    });
  }

  function filmsForDay(data, date) {
    return data.films
      .filter(function (film) {
        return showtimesForDay(film, date).length > 0;
      })
      .sort(function (a, b) {
        var ta = Math.min.apply(null, showtimesForDay(a, date).map((st) => timeToMinutes(st.time)));
        var tb = Math.min.apply(null, showtimesForDay(b, date).map((st) => timeToMinutes(st.time)));
        return ta - tb || a.title.localeCompare(b.title);
      });
  }

  function showStatus(message, isError) {
    els.status.textContent = message;
    els.status.className = 'status' + (isError ? ' error' : '');
    els.status.hidden = false;
  }

  function hideStatus() {
    els.status.hidden = true;
  }

  function setLoading(loading) {
    state.loading = loading;
    els.refresh.classList.toggle('loading', loading);
    els.refresh.disabled = loading;
  }

  function load(options) {
    var silent = options && options.silent;
    if (state.loading) return;
    setLoading(true);
    if (!silent && !state.data) showStatus('Chargement du programme…', false);

    fetch('/api/programme?date=' + encodeURIComponent(state.anchorDate), { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return res.json();
      })
      .then(function (data) {
        state.data = data;
        state.lastFetch = Date.now();
        hideStatus();
        render();
      })
      .catch(function () {
        if (state.data) {
          showStatus(
            'Actualisation impossible pour le moment : les dernières données reçues restent affichées.',
            true
          );
          render();
        } else {
          showStatus(
            'Impossible de charger le programme. Vérifiez votre connexion puis réessayez.',
            true
          );
        }
      })
      .finally(function () {
        setLoading(false);
      });
  }

  function buildPoster(film, className) {
    var wrap = h('div', className === 'poster' ? 'poster-wrap' : 'thumb-wrap');
    if (film.poster) {
      var img = h('img', className);
      img.src = film.poster;
      img.alt = 'Affiche du film ' + film.title;
      img.loading = 'lazy';
      img.addEventListener('error', function () {
        img.remove();
        wrap.classList.add('no-poster');
      });
      wrap.appendChild(img);
    } else {
      wrap.classList.add('no-poster');
    }
    return wrap;
  }

  function buildChip(showtime) {
    var chip = showtime.bookingUrl ? h('a', 'chip') : h('span', 'chip no-link');
    if (showtime.bookingUrl) {
      chip.href = showtime.bookingUrl;
      chip.target = '_blank';
      chip.rel = 'noopener';
      chip.title = 'Réserver cette séance sur le site du Méliès';
    }
    chip.appendChild(h('span', 'chip-time', showtime.time));
    if (showtime.version) chip.appendChild(h('span', 'chip-version', showtime.version));
    chip.addEventListener('click', function (event) {
      event.stopPropagation();
    });
    return chip;
  }

  function buildBadges(film) {
    var badges = h('div', 'badges');
    if (film.preview) badges.appendChild(h('span', 'badge preview', 'Avant-première'));
    if (film.audience) badges.appendChild(h('span', 'badge', film.audience));
    return badges;
  }

  function buildFilmLink(film) {
    var link = h('a', 'film-link', 'Fiche du film sur meliesmontreuil.fr ↗');
    link.href = film.url;
    link.target = '_blank';
    link.rel = 'noopener';
    return link;
  }

  function buildFilmCard(film, date) {
    var card = h('article', 'film-card');
    card.appendChild(buildPoster(film, 'poster'));

    var body = h('div', 'film-body');
    body.appendChild(h('h2', null, film.title));

    var metaParts = [film.genre, film.duration].filter(Boolean);
    if (film.director) metaParts.push('Réalisation : ' + film.director);
    if (metaParts.length) body.appendChild(h('p', 'meta', metaParts.join(' • ')));

    var badges = buildBadges(film);
    if (badges.children.length) body.appendChild(badges);

    if (film.synopsis) body.appendChild(h('p', 'synopsis', film.synopsis));

    var showtimes = showtimesForDay(film, date);
    if (showtimes.length) {
      var chips = h('div', 'chips');
      showtimes.forEach(function (st) {
        chips.appendChild(buildChip(st));
      });
      body.appendChild(chips);
    }

    body.appendChild(buildFilmLink(film));
    card.appendChild(body);
    return card;
  }

  function buildWeekRow(film, date) {
    var details = h('details', 'week-film');
    var summary = h('summary', 'week-film-summary');

    if (film.poster) {
      var img = h('img', 'thumb');
      img.src = film.poster;
      img.alt = '';
      img.loading = 'lazy';
      img.addEventListener('error', function () {
        img.remove();
      });
      summary.appendChild(img);
    }

    var titleBox = h('div', 'week-film-title');
    titleBox.appendChild(h('h3', null, film.title));
    var metaParts = [film.genre, film.duration].filter(Boolean);
    if (metaParts.length) titleBox.appendChild(h('p', 'meta', metaParts.join(' • ')));
    summary.appendChild(titleBox);

    var chips = h('div', 'chips');
    showtimesForDay(film, date).forEach(function (st) {
      chips.appendChild(buildChip(st));
    });
    summary.appendChild(chips);
    details.appendChild(summary);

    var body = h('div', 'week-film-body');
    if (film.synopsis) body.appendChild(h('p', 'synopsis', film.synopsis));
    if (film.director) body.appendChild(h('p', 'meta', 'Réalisation : ' + film.director));
    body.appendChild(buildFilmLink(film));
    details.appendChild(body);

    return details;
  }

  function renderDayPicker() {
    els.dayPicker.innerHTML = '';
    if (state.tab !== 'day' || !state.data) {
      els.dayPicker.hidden = true;
      return;
    }
    els.dayPicker.hidden = false;

    var weekDates = state.data.days.map(function (day) {
      return day.date;
    });
    if (weekDates.indexOf(state.selectedDay) === -1) {
      state.selectedDay = weekDates.indexOf(todayStr()) !== -1 ? todayStr() : weekDates[0];
    }

    state.data.days.forEach(function (day) {
      var pill = h('button', 'day-pill');
      pill.type = 'button';
      if (day.date === state.selectedDay) pill.classList.add('active');
      if (day.isToday) pill.classList.add('today');
      pill.appendChild(h('span', 'dp-name', formatShortDay(day.date)));
      pill.appendChild(h('span', 'dp-num', String(day.dayNumber)));
      pill.addEventListener('click', function () {
        state.selectedDay = day.date;
        render();
      });
      els.dayPicker.appendChild(pill);
    });
  }

  function renderDayView() {
    var data = state.data;
    var weekDates = data.days.map(function (day) {
      return day.date;
    });
    if (weekDates.indexOf(state.selectedDay) === -1) {
      state.selectedDay = weekDates.indexOf(todayStr()) !== -1 ? todayStr() : weekDates[0];
    }

    var title = h('h2', 'day-title');
    title.appendChild(h('span', null, capitalize(formatLongDate(state.selectedDay))));
    if (state.selectedDay === todayStr()) {
      title.appendChild(h('span', 'today-badge', "Aujourd'hui"));
    }

    var list = h('div', 'film-list');
    var films = filmsForDay(data, state.selectedDay);
    films.forEach(function (film) {
      list.appendChild(buildFilmCard(film, state.selectedDay));
    });

    var fragment = document.createDocumentFragment();
    fragment.appendChild(title);
    if (films.length) {
      fragment.appendChild(list);
    } else {
      fragment.appendChild(h('p', 'empty', 'Aucune séance publiée pour ce jour.'));
    }
    return fragment;
  }

  function renderWeekView() {
    var fragment = document.createDocumentFragment();
    var data = state.data;
    var total = 0;

    data.days.forEach(function (day) {
      var films = filmsForDay(data, day.date);
      total += films.length;
      var section = h('section', 'day-section' + (day.isToday ? ' today' : ''));
      var title = h('h2', 'day-title');
      title.appendChild(h('span', null, capitalize(formatLongDate(day.date))));
      if (day.isToday) title.appendChild(h('span', 'today-badge', "Aujourd'hui"));
      section.appendChild(title);

      if (films.length) {
        films.forEach(function (film) {
          section.appendChild(buildWeekRow(film, day.date));
        });
      } else {
        section.appendChild(h('p', 'empty', 'Aucune séance.'));
      }
      fragment.appendChild(section);
    });

    if (total === 0) {
      return h('p', 'empty', 'Aucune séance publiée pour cette semaine.');
    }
    return fragment;
  }

  function renderLegend() {
    els.legend.innerHTML = '';
    if (!state.data || !state.data.legends.length) return;
    state.data.legends.forEach(function (item) {
      var span = h('span');
      span.appendChild(h('b', null, item.code));
      span.appendChild(document.createTextNode(' : ' + item.label));
      els.legend.appendChild(span);
    });
  }

  function renderLastUpdate() {
    if (!state.data) {
      els.lastUpdate.textContent = '';
      return;
    }
    var date = new Date(state.data.fetchedAt);
    els.lastUpdate.textContent =
      'Dernière actualisation : ' +
      new Intl.DateTimeFormat('fr-FR', {
        dateStyle: 'long',
        timeStyle: 'short',
        timeZone: 'Europe/Paris',
      }).format(date);
  }

  function render() {
    if (!state.data) return;
    els.weekLabel.textContent = formatWeekLabel(state.data.weekStart, state.data.weekEnd);

    els.tabDay.classList.toggle('active', state.tab === 'day');
    els.tabWeek.classList.toggle('active', state.tab === 'week');
    els.tabDay.setAttribute('aria-selected', String(state.tab === 'day'));
    els.tabWeek.setAttribute('aria-selected', String(state.tab === 'week'));

    renderDayPicker();
    renderLegend();
    renderLastUpdate();

    els.content.innerHTML = '';
    els.content.appendChild(state.tab === 'day' ? renderDayView() : renderWeekView());
  }

  els.tabDay.addEventListener('click', function () {
    state.tab = 'day';
    render();
  });

  els.tabWeek.addEventListener('click', function () {
    state.tab = 'week';
    render();
  });

  els.prevWeek.addEventListener('click', function () {
    state.anchorDate = addDays(state.anchorDate, -7);
    load();
  });

  els.nextWeek.addEventListener('click', function () {
    state.anchorDate = addDays(state.anchorDate, 7);
    load();
  });

  els.refresh.addEventListener('click', function () {
    load();
  });

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && Date.now() - state.lastFetch > 60 * 1000) {
      load({ silent: true });
    }
  });

  setInterval(function () {
    load({ silent: true });
  }, REFRESH_INTERVAL_MS);

  load();
})();
