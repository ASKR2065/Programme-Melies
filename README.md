# Le Méliès, programme lisible

Une page simple pour voir ce qui passe au cinéma **Le Méliès** (Montreuil) :

- **Aujourd'hui** : les films du jour, triés par prochaine séance, avec affiche et synopsis.
- **Semaine** : les films de la semaine de cinéma (du mercredi au mardi) et leurs horaires jour par jour.

Cliquer sur un horaire ouvre la billetterie du cinéma.

## Comment ça marche

`recuperer.py` lit les horaires publics du site
[meliesmontreuil.fr](https://meliesmontreuil.fr/FR/43/horaires-cinema-le-melies-montreuil.html)
(la même adresse que le site appelle pour afficher sa grille), puis la fiche de chaque film
pour le synopsis complet. Il remplit `gabarit.html` avec ces données.

Une GitHub Action (`.github/workflows/pages.yml`) relance la récupération **chaque matin**
et republie la page sur GitHub Pages. On peut aussi la lancer à la main depuis l'onglet
*Actions* → *Programme du Méliès* → *Run workflow*.

## En local

```sh
pip install -r requirements.txt
python3 recuperer.py            # écrit melies.html, affiches incluses
python3 recuperer.py --sortie site --affiches-distantes   # comme sur GitHub Pages
```

Page non officielle, sans lien avec le cinéma.
