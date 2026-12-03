#!/usr/bin/env python3
"""Build the city lists from your saved copy of City Population's page:
  src/data/cities.json      the 400 largest urban areas (Daily, Unlimited, Explore)
  src/data/cities-all.json  every area on the page (Custom games)

Names, countries and populations come from your saved copy of City Population's
"Major Agglomerations of the World" page, in data-source/. That page has no
coordinates, so each area is matched to a place in GeoNames, which also
supplies English alternate names. This script only reads local files.

Download these into an empty folder from https://download.geonames.org/export/dump/
  cities15000.zip  alternateNamesV2.zip  countryInfo.txt  admin1CodesASCII.txt
then run, from the project folder:
  python3 -I scripts/import_cities.py /path/to/that/folder         (the top 400)
  python3 -I scripts/import_cities.py /path/to/that/folder --all   (every area)

Population: Thomas Brinkhoff: Major Agglomerations of the World,
https://www.citypopulation.de/en/world/agglomerations/
Coordinates and alternate names: GeoNames (https://www.geonames.org), CC BY 4.0.
"""
import io
import json
import re
import shutil
import sys
import unicodedata
import zipfile
from collections import defaultdict
from html.parser import HTMLParser
from pathlib import Path

# Every area ranked this high or higher is kept, so areas tied at the cutoff
# stay together and the list can run slightly past this number.
TOP_RANK = 400
ALL = float("inf")
OUTPUTS = {TOP_RANK: "cities.json", ALL: "cities-all.json"}
SKIP_FEATURE_CODES = {"PPLX", "PPLH", "PPLQ", "PPLW", "PPLCH"}
ROOT = Path(__file__).resolve().parent.parent


class AgglomerationTable(HTMLParser):
    """Collects the cells of the page's main table (id="ts")."""

    def __init__(self):
        super().__init__()
        self.rows, self.row, self.cell, self.inside = [], None, None, False

    def handle_starttag(self, tag, attrs):
        if tag == "table" and dict(attrs).get("id") == "ts":
            self.inside = True
        elif self.inside and tag == "tr":
            self.row = []
        elif self.inside and tag == "td" and self.row is not None:
            self.cell = ""

    def handle_endtag(self, tag):
        if tag == "table":
            self.inside = False
        elif self.inside and tag == "td" and self.cell is not None:
            self.row.append(self.cell.strip())
            self.cell = None
        elif self.inside and tag == "tr" and self.row:
            self.rows.append(self.row)
            self.row = None

    def handle_data(self, data):
        if self.cell is not None:
            self.cell += data


def read_areas(top_rank):
    pages = sorted((ROOT / "data-source").glob("*.html"))
    if len(pages) != 1:
        sys.exit("Expected exactly one saved .html page in data-source/.")
    table = AgglomerationTable()
    table.feed(pages[0].read_text("utf-8"))
    areas = []
    for cells in table.rows:
        # Rank, Name, English Name, Country, Population, Status, Remark
        if len(cells) < 6 or not cells[0].isdigit():
            sys.exit(f"Unexpected table row; the page layout may have changed: {cells}")
        if int(cells[0]) <= top_rank:
            areas.append({
                "name": cells[1], "english": cells[2], "country": cells[3],
                "population": int(cells[4].replace(",", "")),
                "remark": cells[6] if len(cells) > 6 else "",
            })
    if top_rank != ALL and len(areas) < top_rank:
        sys.exit(f"Only found {len(areas)} areas; expected at least {top_rank}.")
    return areas


def included_names(remark):
    """Places named after "incl." in the Remark column."""
    if "incl." not in remark:
        return []
    names = []
    for part in remark.split("incl.", 1)[1].split(","):
        part = part.strip()
        if re.fullmatch(r"[A-Z]{2}", part):  # the "MA" in "Springfield, MA"
            continue
        # "Al-Jīzah [Giza]" and "'s-Gravenhage (The Hague)" give two names;
        # "Windsor (Canada)" gives only the place.
        match = re.fullmatch(r"(.+?)\s*[\[(](.+)[\])]", part)
        if match:
            names.append(match[1])
            if match[2] != "Canada":
                names.append(match[2])
        elif part:
            names.append(part)
    return names


def plain(text):
    """Drop accent marks: "Guăngzhōu" becomes "Guangzhou"."""
    return "".join(c for c in unicodedata.normalize("NFD", text) if not unicodedata.combining(c))


def match_key(text):
    return "".join(c for c in plain(text).lower() if c.isalnum())


def display_name(area, rules):
    """The familiar name players see."""
    if area["name"] in rules["displayNames"]:
        return rules["displayNames"][area["name"]]
    english = area["english"]
    if english and english not in rules["olderEnglishNames"]:
        return english
    # Pinyin and other scholarly spellings read better without accents.
    if area["country"] == "China" or english:
        return plain(area["name"])
    return area["name"]


def read_countries(folder):
    codes = {}
    for line in (folder / "countryInfo.txt").read_text("utf-8").split("\n"):
        if line and not line.startswith("#"):
            f = line.split("\t")
            codes[f[4]] = f[0]
    return codes


def read_places(folder):
    regions = {}
    for line in (folder / "admin1CodesASCII.txt").read_text("utf-8").split("\n"):
        if line:
            f = line.split("\t")
            regions[f[0]] = f[1]
    places = defaultdict(list)
    with zipfile.ZipFile(folder / "cities15000.zip") as archive:
        for line in archive.read("cities15000.txt").decode("utf-8").split("\n"):
            f = line.split("\t")
            if len(f) < 15 or f[7] in SKIP_FEATURE_CODES:
                continue
            places[f[8]].append({
                "gid": f[0], "name": f[1], "lat": float(f[4]), "lng": float(f[5]),
                "region": regions.get(f"{f[8]}.{f[10]}", ""), "population": int(f[14]),
                "names": {match_key(f[1]), match_key(f[2])},
                "other_names": {match_key(n) for n in f[3].split(",") if n},
            })
    return places


def country_code(area, codes, rules):
    """The two-letter code of the area's country as the page lists it."""
    return (rules["countryCodes"].get(area["country"]) or codes[area["country"]]).lower()


def copy_flags():
    """Copy the flag images every city list needs from flag-icons (MIT)."""
    codes_in_use = set()
    for name in OUTPUTS.values():
        path = ROOT / "src" / "data" / name
        if path.exists():
            codes_in_use |= {c["countryCode"] for c in json.loads(path.read_text("utf-8"))}
    package = ROOT / "node_modules" / "flag-icons"
    if not package.is_dir():
        sys.exit("Run npm install first: the flag images come from flag-icons.")
    target = ROOT / "public" / "flags"
    shutil.rmtree(target, ignore_errors=True)
    target.mkdir(parents=True)
    for code in sorted(codes_in_use):
        shutil.copy(package / "flags" / "4x3" / f"{code}.svg", target)
    shutil.copy(package / "LICENSE", target)


def find_place(area, places, codes, rules):
    """The GeoNames place that gives an area its position, or None."""
    code = rules["countryCodes"].get(area["country"]) or codes.get(area["country"])
    # The page lists Hong Kong under China; GeoNames gives it its own code.
    candidates = [p for c in (["CN", "HK", "MO"] if code == "CN" else [code])
                  for p in places.get(c, [])]
    override = rules["coordinates"].get(area["name"])
    if override and "lat" in override:
        # A position entered by hand, for an area GeoNames doesn't list.
        return {"gid": f'manual-{area["name"]}', "name": area["name"],
                "lat": override["lat"], "lng": override["lng"]}
    if override:
        wanted = [p for p in candidates if p["name"] == override["name"]
                  and override.get("region", "") in p["region"]]
        return max(wanted, key=lambda p: p["population"], default=None)
    wanted_names = {match_key(n) for n in (area["name"], area["english"]) if n}
    # A match on a place's main name beats one on its other names; then the
    # most populous place wins.
    for field in ("names", "other_names"):
        matches = [p for p in candidates if p[field] & wanted_names]
        if matches:
            return max(matches, key=lambda p: p["population"])
    return None


def is_latin(text):
    return all(not c.isalpha() or unicodedata.name(c, "").startswith("LATIN") for c in text)


def read_english_names(folder, wanted_ids):
    """GeoNames' English names and abbreviations for the matched places."""
    found = defaultdict(list)
    with zipfile.ZipFile(folder / "alternateNamesV2.zip") as archive:
        with archive.open("alternateNamesV2.txt") as raw:
            for line in io.TextIOWrapper(raw, encoding="utf-8"):
                f = line.rstrip("\n").split("\t")
                if f[1] in wanted_ids and f[2] in ("en", "abbr"):
                    if 2 <= len(f[3]) <= 60 and is_latin(f[3]):
                        found[f[1]].append(f[3].strip())
    return found


def unique(names, taken):
    """`names` without repeats, or anything already in `taken` (which grows)."""
    kept = []
    for name in names:
        key = match_key(name)
        if key and key not in taken:
            taken.add(key)
            kept.append(name)
    return kept


def main():
    args = sys.argv[1:]
    every = "--all" in args
    args = [a for a in args if a != "--all"]
    if len(args) != 1:
        sys.exit(__doc__)
    folder = Path(args[0])
    top_rank = ALL if every else TOP_RANK
    rules = json.loads((ROOT / "scripts" / "city-matching.json").read_text("utf-8"))
    areas = read_areas(top_rank)
    codes = read_countries(folder)
    places = read_places(folder)

    for area in areas:
        area["place"] = find_place(area, places, codes, rules)
    missing = [f'{a["name"]} ({a["country"]})' for a in areas if not a["place"]]
    if missing:
        # Never guess a position: stop, so it can be fixed in city-matching.json.
        sys.exit("No coordinates found for:\n  " + "\n  ".join(missing))
    shared = defaultdict(list)
    for area in areas:
        shared[area["place"]["gid"]].append(area["name"])
    clashes = [names for names in shared.values() if len(names) > 1]
    if clashes:
        sys.exit(f"Different areas matched the same place: {clashes}")

    english = read_english_names(folder, set(shared))
    cities = []
    for area in areas:
        name = display_name(area, rules)
        country = rules["countryNames"].get(area["country"], area["country"])
        taken = {match_key(name)}
        # Included places go first, so a GeoNames alias can't hide that a name
        # is only a part of the area.
        listed = included_names(area["remark"])
        # Chinese and Japanese tone and vowel marks only get in the way here.
        if area["country"] in ("China", "Japan"):
            listed = [plain(part) for part in listed]
        includes = unique(listed + rules["extraIncludedNames"].get(area["name"], []), taken)
        aliases = unique(
            [area["name"], plain(area["name"]), area["english"], plain(name),
             *rules["extraAliases"].get(area["name"], []), *english[area["place"]["gid"]]],
            taken)
        city = {
            "id": f'{re.sub(r"[^a-z0-9]+", "-", plain(name).lower()).strip("-")}-{match_key(country)}',
            "name": name, "country": country,
            "countryCode": country_code(area, codes, rules),
            "lat": round(area["place"]["lat"], 4), "lng": round(area["place"]["lng"], 4),
            "population": area["population"], "aliases": aliases,
        }
        if includes:
            city["includes"] = includes
        cities.append(city)

    rows = ",\n".join(json.dumps(c, ensure_ascii=False, separators=(",", ":")) for c in cities)
    output = ROOT / "src" / "data" / OUTPUTS[top_rank]
    output.write_text(f"[\n{rows}\n]\n", "utf-8")
    copy_flags()
    print(f"Wrote {len(cities)} urban areas to {output}")


if __name__ == "__main__":
    main()
