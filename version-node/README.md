# Méliès Programme

Une page web simple et lisible pour consulter le programme du cinéma **Le Méliès (Montreuil)** :
les films à l'affiche **aujourd'hui** ou sur **toute la semaine**, avec affiches, synopsis
complets et horaires cliquables (renvoi vers la billetterie officielle). Le programme se
met à jour automatiquement toutes les 5 minutes.

![Onglets Jour / Semaine](https://img.shields.io/badge/onglets-Jour%20%7C%20Semaine-b3122f)

## Fonctionnalités

- **Onglet « À l'affiche aujourd'hui »** : les films du jour triés par première séance, avec
  grande affiche, genre, durée, réalisation, public, synopsis complet et horaires.
- **Onglet « Toute la semaine »** : les 7 jours (mercredi → mardi, comme au cinéma) avec les
  films et horaires de chaque jour ; cliquer sur un film déplie son synopsis.
- **Navigation entre semaines** (flèches ‹ ›) et **sélecteur de jour** dans la vue Jour.
- **Actualisation automatique** toutes les 5 minutes, au retour sur l'onglet, et via le bouton
  « Actualiser ». Horodatage de la dernière mise à jour affiché en pied de page.
- **Badges** « Avant-première » et mention de public (tout public, à partir de 6 ans…),
  légende des versions (VF, VOST, VI…).
- Responsive (mobile d'abord) et thème sombre automatique.

## Démarrage

Prérequis : **Node.js ≥ 18**. Aucune dépendance à installer.

```bash
npm start          # ou : node server.js
# puis ouvrir http://localhost:3000
```

Le port est configurable via la variable d'environnement `PORT` :

```bash
PORT=8080 node server.js
```

## Comment ça marche

Le site officiel (meliesmontreuil.fr, plateforme MonCinéPack) ne propose pas d'API JSON
public. Ce projet interroge donc le site lui-même, côté serveur :

1. **Programme de la semaine** : l'endpoint AJAX utilisé par le site
   `GET /FR/ajax/cine/faisan.horaires.journalier?idMS=&dprog=AAAA-MM-JJ` renvoie le HTML du
   programme de la semaine contenant la date demandée (les semaines vont du mercredi au mardi).
2. **Synopsis complets** : le programme ne contient que des synopsis tronqués ; chaque fiche
   film (`/FR/fiche-film-cinema/M<id>/<slug>.html`) est donc lue en parallèle (6 requêtes
   simultanées max) pour récupérer le synopsis complet, l'affiche, le réalisateur, etc.
3. **Cache** : programme mis en cache 60 s, fiches films 24 h. Des retries automatiques
   absorbent les réponses intermittentes du site (il arrive qu'il réponde `411 Length
   Required` sans raison apparente).
4. **API JSON propre** exposée à la page web (même origine, donc aucun souci de CORS) :

```
GET /api/programme?date=AAAA-MM-JJ   (date optionnelle, défaut : aujourd'hui)
GET /api/health
```

Exemple de réponse (extrait) :

```json
{
  "cinema": "Le Méliès — Montreuil",
  "weekStart": "2026-12-23",
  "weekEnd": "2026-12-29",
  "days": [{ "date": "2026-12-29", "dayName": "mardi", "dayNumber": 29, "isToday": true }],
  "legends": [{ "code": "VOST", "label": "Sous Titrée" }],
  "films": [
    {
      "id": "3959",
      "title": "THE BALTIMORONS NOEL A BALTIMORE",
      "poster": "https://cinemedia.cine.digital/.../affiche.jpeg",
      "genre": "Comédie",
      "duration": "01h41",
      "director": "Jay Dyplass",
      "audience": "TOUT PUBLIC",
      "preview": true,
      "synopsis": "Le veille de Noël, Cliff, humoriste…",
      "url": "https://meliesmontreuil.fr/FR/fiche-film-cinema/M3959/....html",
      "showtimes": [
        {
          "date": "2026-12-29",
          "time": "18h00",
          "version": "VOST FR",
          "bookingUrl": "https://montreuillemelies.cine.boutique/media/3959?showId=82694"
        }
      ]
    }
  ],
  "fetchedAt": "2026-12-29T13:05:00.000Z"
}
```

> **Pourquoi un serveur ?** Une page 100 % statique ne peut pas interroger directement
> meliesmontreuil.fr depuis le navigateur (CORS). Le petit serveur Node sert à la fois l'API
> et la page web.

## Structure

```
server.js             Serveur HTTP (API + fichiers statiques), zéro dépendance
lib/programme.js      Récupération, parsing HTML, cache, agrégation des données
public/index.html     Page web (onglets Jour / Semaine)
public/app.js         Logique d'affichage et d'actualisation automatique
public/style.css      Styles (responsive, thème sombre)
test/                 Tests unitaires du parseur + fixtures JSON
scripts/render-check.js  Harnais qui exécute public/app.js dans un DOM minimal
```

## Tests

```bash
npm test             # tests unitaires du parseur (node:test)
npm run test:render  # exécute public/app.js dans un DOM minimal et vérifie le rendu
                     # des deux onglets à partir des fixtures de test/fixtures/
```

Les fixtures JSON de `test/fixtures/` sont des captures réelles de l'API ; pour les
regénérer, démarrer le serveur puis :

```bash
curl -s 'http://localhost:3000/api/programme' > test/fixtures/programme-semaine-courante.json
curl -s 'http://localhost:3000/api/programme?date=2026-12-30' > test/fixtures/programme-semaine-suivante.json
```

(le harnais de rendu fige la date au 29/12/2026, jour de capture des fixtures fournies).

## Déploiement

N'importe quel hébergeur Node.js convient (VPS, Render, Fly.io, etc.) : aucune étape de build,
aucune dépendance. Pensez à :

- définir `PORT` si la plateforme l'exige ;
- placer le serveur derrière un reverse proxy HTTPS (Caddy, nginx…) ;
- garder les caches activés pour ménager le site source.

## Limites

- Client **non officiel** : le parsing dépend de la structure HTML du site du Méliès. Si le
  site change sa mise en page, il faudra adapter `lib/programme.js` (les tests unitaires
  aideront à repérer la casse).
- Le site source masque les séances des jours passés : en fin de semaine, seuls les jours
  restants apparaissent.
- Les données (affiches, synopsis, horaires) restent la propriété du cinéma et de ses
  ayants droit ; ce projet ne fait que les rendre plus lisibles.
