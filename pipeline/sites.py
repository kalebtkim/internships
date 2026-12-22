"""Which website belongs to which company, so the site can show its logo.

    sites.py [limit]     look up companies in out/ that are not known yet, most postings first

Answers are kept in pipeline/sites.json as {"company": "domain"}, with "" for "looked, nothing certain".
A wrong logo is worse than none, so a name has to match as a whole. The page shows a letter for the rest.
"""

import collections
import concurrent.futures as cf
import json
import pathlib
import re
import struct
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
SEED = ROOT / "pipeline" / "sites.json"      # in the repo
STATE = ROOT / "work" / "sites.json"         # what later runs have added
AGENT = {"User-Agent": "internship-index/1.0 (+https://github.com/kalebtkim/internships)"}

# Job boards, not employers: their domain says nothing about who is hiring
BOARDS = re.compile(r"(?:^|\.)(?:myworkdayjobs|myworkdaysite|oraclecloud|greenhouse|builtin|paylocity|ultipro|ukg|bamboohr|smartrecruiters|ashbyhq|dayforcehcm|applytojob|taleo|mokahr|lever|adp|csod|personio|clearcompany|jobvite|workable|eightfold|"
                    r"avature|careers-page|applitrack|successfactors|pinpointhq|applicantpro|rippling|isolvedhire|breezy|icims|recruitee|teamtailor|jobs|linkedin|indeed|wellfound|github|google|notion|governmentjobs|usajobs|europa|arbeitsagentur|"
                    r"paycomonline|paycor|recruitingbypaycor|hrmdirect|catsone|jazzhr|bullhorn|zohorecruit|freshteam|gem|welcometothejungle|join|hireology|schoolspring|zhiye|feishu|hotjob|beisen)\.[a-z.]+$")
LEGAL = r"inc|incorporated|llc|l l c|ltd|limited|corp|corporation|co|company|companies|plc|gmbh|ag|sa|se|nv|bv|lp|llp|pllc|pc|kg|spa|srl|ab|asa|oy"
LOOSE = LEGAL + r"|group|holdings?|solutions|industries|systems|international|global|technologies|technology|worldwide|usa|us|america|north america|na|careers|the"


# Known by hand: names the lookup misses or gets wrong
FIXES = {
    "10,000 Black Interns 23/24": "10000internsfoundation.com", "3M": "3m.com", "Advocate Health": "advocatehealth.org", "AeroVironment": "avinc.com", "Ahold Delhaize USA": "aholddelhaize.com", "American Water Works Service Company, Inc": "amwater.com",
    "Archer Daniels Midland": "adm.com", "Astranis": "astranis.com", "Axos": "axosbank.com", "B. Braun Melsungen AG": "bbraun.com", "BNSF": "bnsf.com", "Bass Pro": "basspro.com", "Cantor Fitzgerald/BGC": "cantor.com", "Castelion Corporation": "castelion.com",
    "Cboe": "cboe.com", "Cemex Central, S.A. de C.V.": "cemex.com", "Cencora": "cencora.com", "Corning": "www.corning.com", "VINCI": "vinci.com", "City of New York": "nyc.gov", "Commonwealth of Massachusetts": "mass.gov", "Corient Services LLC": "corient.com", "DFW International Airport": "dfwairport.com",
    "DHL Group": "dhl.com", "Dover": "dovercorporation.com", "Draper": "draper.com", "Eversource": "eversource.com", "Federal Reserve System": "federalreserve.gov", "Firefly Aerospace": "fireflyspace.com", "GM Financial United States": "gmfinancial.com",
    "Genpt": "genpt.com", "HII Technical Solutions Corporation": "hii.com", "Herschend": "herschend.com", "Hilcorp": "hilcorp.com", "Hyatt": "hyatt.com", "Hyundai Motor Company": "hyundai.com", "INL Professional": "inl.gov", "Illinois Tool Works": "itw.com",
    "J&J": "jnj.com", "HP Inc.": "hp.com", "J.B. Hunt": "jbhunt.com", "KLA": "kla.com", "Kontoor Brands, Inc. Kontoor Brands": "kontoorbrands.com", "LLNL": "llnl.gov", "Lilly": "lilly.com", "Lockheed Martin": "lockheedmartin.com", "MACOM Technology Solutions": "macom.com",
    "MIT Lincoln Laboratory": "ll.mit.edu", "MUSC": "musc.edu", "Marmon": "marmon.com", "Mitsubishi Electric Research Laboratories": "merl.com", "Mouser": "mouser.com", "NEW YORK POWER AUTHORITY": "nypa.gov", "National Renewable Energy Laboratory": "nrel.gov",
    "Nexstar": "nexstar.tv", "P&G": "pg.com", "Planet": "planet.com", "Rehlko": "rehlko.com", "Rocket": "rocketcompanies.com", "SLB": "slb.com", "Samsung Research America Internship": "samsung.com", "Santander": "santander.com",
    "Schaeffler Technologies AG & Co. KG": "schaeffler.com", "State of Indiana": "in.gov", "State of North Carolina": "nc.gov", "The Port Authority of NY & NJ": "panynj.gov", "Tiffany": "tiffany.com", "Trace3": "trace3.com", "U.S. Steel": "ussteel.com",
    "UMB": "umb.com", "University of Texas at Austin Staff (UTstudent)": "utexas.edu", "iCapital": "icapital.com", "nestleHRprdRMK": "nestle.com", "A.P. Moller - Maersk": "maersk.com", "BDO Canada": "bdo.ca", "C3.ai": "c3.ai", "Castelion": "castelion.com", "Deloitte Ireland LLP": "deloitte.com", "ERM": "erm.com",
    "Hex Technologies": "hex.tech", "Hunter Douglas - Talent Programs": "hunterdouglas.com", "KLA Corporation": "kla.com", "Leonardo": "leonardo.com", "Leonardo S.p.A.": "leonardo.com", "MKS": "mks.com", "New York ISO": "nyiso.com", "Planet Labs": "planet.com",
    "Samsung": "samsung.com", "Samsung Research America": "samsung.com", "The Federal Reserve System": "federalreserve.gov", "University of Texas at Austin": "utexas.edu", "VML": "vml.com", "Vanderlande Industries": "vanderlande.com", "WPP Media": "wppmedia.com",
}


def words(name, drop):
    n = re.sub(r"\([^)]*\)", " ", name.lower()).replace("&", " and ").replace("'", "").replace("\u2019", "")
    n = " ".join(re.sub(r"[^\w]+", " ", n).split())
    while True:
        cut = re.sub(rf"\s(?:{drop})$|^the\s", "", n)
        if cut == n:
            return n
        n = cut


def get(url, tries=3):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=AGENT), timeout=12) as r:
                return r.status, r.read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 500, 502, 503):
                return e.code, b""
        except OSError:
            pass
        time.sleep(2 * (i + 1))
    return 0, b""


def suggest(name):
    status, body = get("https://autocomplete.clearbit.com/v1/companies/suggest?query=" + urllib.parse.quote(name))
    if status != 200:
        raise OSError(f"lookup answered {status}")
    return [(s["name"], s["domain"]) for s in json.loads(body)]


def related(name, domain):
    """An address shares a word, the initials or the letters of its owner's name. Unrelated ones are bad data."""
    plain = unicodedata.normalize("NFKD", words(name, LEGAL)).encode("ascii", "ignore").decode()
    parts, stem = plain.split(), domain.split(".")[0].replace("-", "")
    if not parts:
        return False
    initials = "".join(p[0] for p in parts)
    minor = "".join(p[0] for p in parts if p not in ("of", "and", "the", "for", "in"))
    if any(len(p) > 2 and p[:5] in stem for p in parts) or any(len(i) > 1 and stem.startswith(i) for i in (initials, minor)):
        return True
    letters = iter("".join(parts))
    return stem[0] == parts[0][0] and all(c in letters for c in stem)


def match(name, found):
    """The first suggestion, most visited first, with the same name once words like Inc and Solutions are off."""
    want = words(name, LOOSE).replace(" ", "")
    if len(want) < 2:
        return ""
    return next((d for n, d in found if words(n, LOOSE).replace(" ", "") == want and related(name, d)), "")


def own(name, urls):
    """An employer that posts on its own site has already told us."""
    want = words(name, LOOSE).replace(" ", "")
    for u in urls:
        host = urllib.parse.urlparse(u).netloc.lower().split(":")[0]
        if BOARDS.search(host):
            continue
        parts = host.split(".")
        domain = ".".join(parts[-3:] if len(parts) > 2 and len(parts[-1]) == 2 and len(parts[-2]) <= 3 else parts[-2:])
        if want and domain.split(".")[0].replace("-", "") == want:
            return domain
    return ""


def with_logo(domain):
    """The host that has an icon, bare or with www, or ""."""
    if not re.fullmatch(r"[a-z0-9.-]+\.[a-z]{2,}", domain):
        return ""
    for host in (domain, "www." + domain):
        status, body = get(f"https://t1.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https://{host}&size=128")
        if status == 200 and (body[:4] != b"\x89PNG" or struct.unpack(">I", body[16:20])[0] >= 16):
            return host
    return ""


def lookup(name, urls):
    domain = FIXES.get(name) or own(name, urls)
    if not domain:
        for query in dict.fromkeys([name, words(name, LEGAL)]):
            domain = match(name, suggest(query))
            if domain:
                break
    if not domain:
        # A name of several words is rarely anyone else's address. A single word often is, so it is not guessed.
        plain = words(name, LEGAL)
        if " " in plain and plain.isascii() and 9 <= len(plain.replace(" ", "")) <= 40:
            domain = plain.replace(" ", "") + ".com"
    return with_logo(domain)


def known():
    out = {}
    for path in (SEED, STATE):
        if path.exists():
            out.update(json.loads(path.read_text(encoding="utf8")))
    return out


def learn(companies, path=STATE, limit=300, minutes=3):
    """companies: {name: [posting urls]}, most wanted first. Returns everything known."""
    have, end = known(), time.time() + minutes * 60
    todo = [c for c in companies if c not in have][:limit]
    new, failed = {}, 0

    def one(name):
        if time.time() > end:
            return name, None
        try:
            return name, lookup(name, companies[name])
        except (OSError, ValueError):
            return name, None      # asked again next time

    with cf.ThreadPoolExecutor(8) as ex:
        for name, domain in ex.map(one, todo):
            if domain is None:
                failed += 1
            else:
                new[name] = domain
    have.update(new)
    if new:
        seed = json.loads(SEED.read_text(encoding="utf8")) if SEED.exists() and path != SEED else {}
        path.parent.mkdir(exist_ok=True)
        path.write_text(json.dumps({k: v for k, v in sorted(have.items()) if seed.get(k) != v}, ensure_ascii=False, indent=0, separators=(",", ":")) + "\n", encoding="utf8")
    print(f"logos: looked up {len(new)}, found {sum(map(bool, new.values()))}, skipped {failed}")
    return have


if __name__ == "__main__":
    meta = json.loads((ROOT / "out" / "meta.json").read_text())
    n, urls = collections.Counter(), collections.defaultdict(list)
    for part, weight in (("us", 1000), ("intl", 1)):
        cols = json.loads((ROOT / "out" / meta["sets"][part]["file"]).read_text())
        for co, url in zip(cols["co"], cols["url"]):
            n[co] += weight
            if len(urls[co]) < 5:
                urls[co].append(url)
    names = meta["vocab"]["co"]
    learn({names[c]: urls[c] for c, _ in n.most_common()}, SEED, int(sys.argv[1]) if len(sys.argv) > 1 else 300, 60)
