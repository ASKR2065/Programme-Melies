#!/usr/bin/env python3
"""Récupère la programmation du cinéma Le Méliès (Montreuil) et génère une page lisible.

Source : l'endpoint public que le site du Méliès appelle lui-même pour afficher
ses horaires (/FR/ajax/cine/faisan.horaires.journalier?dprog=AAAA-MM-JJ), plus
la fiche de chaque film pour le synopsis complet.

Usage : python3 recuperer.py                       -> écrit melies.html à côté du script
        python3 recuperer.py --json                -> écrit aussi programme.json
        python3 recuperer.py --sortie site         -> écrit site/index.html (+ programme.json)
        python3 recuperer.py --affiches-distantes  -> affiches chargées depuis le site du
                                                      cinéma au lieu d'être incluses dans la page
"""
import base64
import datetime as dt
import io
import json
import re
import shutil
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

from bs4 import BeautifulSoup

try:
    from PIL import Image
except ImportError:  # sans Pillow, les affiches restent en taille d'origine
    Image = None

BASE = "https://meliesmontreuil.fr"
PAGE = BASE + "/FR/43/horaires-cinema-le-melies-montreuil.html"
FRAG = BASE + "/FR/ajax/cine/faisan.horaires.journalier?idMS=&dprog={}"
UA = "Mozilla/5.0 (programme-melies; lecture des horaires publics)"
ICI = Path(__file__).resolve().parent


def get(url, binary=False):
    url = url.replace("http://meliesmontreuil.fr", BASE)
    for essai in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                data = r.read()
            return data if binary else data.decode("utf-8", "replace")
        except Exception as e:  # réseau capricieux : on réessaie
            if essai == 2:
                raise
            print(f"  nouvel essai ({e})", file=sys.stderr)
            time.sleep(2 * (essai + 1))


def affiche_https(url):
    """Certaines affiches sont en http:// : un navigateur les bloque sur une page https."""
    if not url:
        return None
    url = urllib.parse.urljoin(BASE + "/", url)
    return re.sub(r"^http://", "https://", url)


def txt(el):
    return re.sub(r"\s+", " ", el.get_text(" ", strip=True)).strip() if el else ""


def semaines():
    s = BeautifulSoup(get(PAGE), "html.parser")
    return [o["value"] for o in s.select("#selecteurSemaine option")]


def parse_semaine(debut):
    s = BeautifulSoup(get(FRAG.format(debut)), "html.parser")
    j0 = dt.date.fromisoformat(debut)
    films = []
    for f in s.select("div.fiche-film-div"):
        if "row" not in f.get("class", []):
            continue
        lien = f.select_one(".img-aff a")
        img = f.select_one("img.vignette-aff")
        m = re.search(r"/M(\d+)/", lien["href"] if lien else "")
        genre_duree = txt(f.select_one(".genre-film")).split("|")
        film = {
            "id": m.group(1) if m else txt(f.h3),
            "titre": txt(f.h3),
            "fiche": (lien["href"] if lien else "").replace("http://", "https://"),
            "affiche": affiche_https(img.get("data-original") if img else None),
            "genre": genre_duree[0].strip() if genre_duree else "",
            "duree": genre_duree[1].strip() if len(genre_duree) > 1 else "",
            "public": txt(f.select_one(".mention-plus")).capitalize(),
            "avant_premiere": bool(f.select_one("img.avant-mini")),
            "resume_court": re.sub(r"\s*Réalisation\s*:.*$", "",
                                   txt(f.select_one(".zone-extra-detail-plus"))),
            "realisation": re.sub(r"^Réalisation\s*:\s*", "", txt(f.select_one(".rea-film"))),
            "seances": [],
        }
        versions = [txt(v.select_one(".b-seance")) for v in f.select(".version-seance")]
        lignes = f.select("[class*=ligne_ach]")
        for version, ligne in zip(versions, lignes):
            for i, col in enumerate(ligne.select(".heure-seance")[:7]):
                jour = (j0 + dt.timedelta(days=i)).isoformat()
                for a in col.select("a.Erakys_select_seance"):
                    h = re.search(r"(\d{1,2})h(\d{2})", a.get_text())
                    if h:
                        film["seances"].append({
                            "jour": jour,
                            "heure": f"{int(h.group(1)):02d}:{h.group(2)}",
                            "version": version.replace("\xa0", " "),
                            "resa": a.get("href"),
                        })
        films.append(film)
    return films


def fiche(film):
    """Synopsis complet, date de sortie et distribution depuis la fiche du film."""
    try:
        s = BeautifulSoup(get(film["fiche"]), "html.parser")
    except Exception as e:
        print(f"  fiche illisible pour {film['titre']}: {e}", file=sys.stderr)
        return
    d = s.select_one(".EK-fiche-detail-description")
    if d:
        paras = [txt(p) for p in d.find_all("p")] or [txt(d)]
        film["synopsis"] = "\n\n".join(p for p in paras if p)
    sortie = s.select_one('[itemprop="dateCreated"]')
    film["sortie"] = txt(sortie)
    acteurs = [txt(a) for a in s.select('[itemprop="actor"] [itemprop="name"]')]
    film["avec"] = ", ".join(acteurs[:5])


def affiche_data_uri(url):
    try:
        raw = get(url, binary=True)
    except Exception as e:
        print(f"  affiche absente {url}: {e}", file=sys.stderr)
        return None
    if Image:
        im = Image.open(io.BytesIO(raw)).convert("RGB")
        im.thumbnail((320, 480))
        buf = io.BytesIO()
        im.save(buf, "JPEG", quality=74, optimize=True, progressive=True)
        raw = buf.getvalue()
    return "data:image/jpeg;base64," + base64.b64encode(raw).decode()


def main():
    debuts = semaines()
    print("Semaines :", ", ".join(debuts))
    films = {}
    for d in debuts:
        for f in parse_semaine(d):
            if f["id"] in films:
                films[f["id"]]["seances"] += f["seances"]
            else:
                films[f["id"]] = f
    print(f"{len(films)} films, {sum(len(f['seances']) for f in films.values())} séances")
    for i, f in enumerate(films.values(), 1):
        print(f"  [{i}/{len(films)}] {f['titre']}")
        fiche(f)
        if "--affiches-distantes" in sys.argv:
            f["affiche_img"] = f["affiche"]
        else:
            f["affiche_img"] = affiche_data_uri(f["affiche"]) if f["affiche"] else None
        f["seances"].sort(key=lambda x: (x["jour"], x["heure"]))
        time.sleep(0.3)  # on reste poli avec le site du cinéma

    data = {
        "recupere_le": dt.datetime.now().strftime("%Y-%m-%d %H:%M"),
        "semaines": debuts,
        "films": list(films.values()),
    }
    sortie, nom = ICI, "melies.html"
    if "--sortie" in sys.argv:
        sortie = Path(sys.argv[sys.argv.index("--sortie") + 1]).resolve()
        sortie.mkdir(parents=True, exist_ok=True)
        nom = "index.html"
        if (ICI / "public").is_dir():  # icônes, manifeste et cache hors connexion de l'app
            shutil.copytree(ICI / "public", sortie, dirs_exist_ok=True)
    if "--json" in sys.argv or "--sortie" in sys.argv:
        light = {**data, "films": [{k: v for k, v in f.items() if k != "affiche_img"}
                                   for f in data["films"]]}
        (sortie / "programme.json").write_text(json.dumps(light, ensure_ascii=False, indent=1))
    gabarit = (ICI / "gabarit.html").read_text()
    js = json.dumps(data, ensure_ascii=False).replace("</", "<\\/")
    (sortie / nom).write_text(gabarit.replace("/*DONNEES*/null", js))
    print("Écrit :", sortie / nom)


if __name__ == "__main__":
    main()
