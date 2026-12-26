"""Employer industry labels.

    label(company, domain=None) -> str     # one of LABELS, never raises, no network
    info(company, domain=None)  -> dict    # {"industry", "public", "ticker"}
    python3 pipeline/industry.py --rebuild # regenerate industries.json from published data (network)

Lookup reads pipeline/industries.json (keyed by the normalised company name). A name that is not
in it falls back to the same keyword rules the rebuild used, then to "Other".

Rebuild precedence for each employer in the published index:
    1. CURATED (hand-written below)          2. SEC EDGAR SIC code of the matched public company
    3. keyword rules on name, then on domain 4. "Other"
Tickers (and so the public flag) come only from the SEC match on the normalised name.
"""
import collections
import json
import os
import re
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "industries.json")
RELEASE = "https://github.com/kalebtkim/internships/releases/download/data/"
SEC_UA = "internship-index kalebtkim research contact via github.com/kalebtkim/internships"
UA = "internship-index/1.0 (+https://github.com/kalebtkim/internships)"

LABELS = [
    "Software & internet",
    "Semiconductors & hardware",
    "Quant & trading",
    "Banking & asset management",
    "Fintech & payments",
    "Insurance",
    "Healthcare & hospitals",
    "Biotech & pharma",
    "Medical devices",
    "Aerospace & defense",
    "Automotive & mobility",
    "Energy & utilities",
    "Retail & e-commerce",
    "Telecom & networking",
    "Consumer goods",
    "Food & agriculture",
    "Media & games",
    "Consulting & professional services",
    "Engineering & construction",
    "Real estate",
    "Government & nonprofit",
    "Education",
    "Logistics & transportation",
    "Industrial & manufacturing",
    "Chemicals & materials",
    "Hospitality & travel",
    "Other",
]
OTHER = "Other"

# Copied from build.py (not imported: build pulls in the whole pipeline).
_SUFFIX = re.compile(r"[,.]?\s+(?:inc|llc|l\.l\.c|ltd|limited|corp|corporation|co|company|plc|gmbh|ag|sa|s\.a|lp|llp|pllc|group|holdings?|technologies|technology|us|usa)\.?$", re.I)


def norm_company(c):
    c = c.lower().strip()
    for _ in range(3):
        c = _SUFFIX.sub("", c)
    return re.sub(r"[^a-z0-9\u0080-\uffff]", "", c)


_NOISE = re.compile(
    r"\s*(?:[-–|:]\s+.*|\((?:[^)]*)\)\s*$|\b(?:early careers?|university (?:recruiting|relations)|students?|careers?|jobs|campus|internships?|north america|20\d\d)\b.*)$",
    re.I)
_LEGAL = re.compile(r"[,.]?\s+(?:it|international|global|corporate|worldwide|americas|hourly|external|private|careers? page|career site|job board|jobs|incorporated|a/s|s\.?a\.? de c\.?v\.?|s\.?p\.?a\.?|n\.?v\.?|b\.?v\.?|kgaa|se|asa|oyj(?: abp)?|pbc|l\.?l\.?c\.?|l\.?p\.?|kg|ab|s\.?a\.?r\.?l\.?|pty|dba .*)\.?$", re.I)


def _variants(company):
    """Normalised keys to try: the name as given, then without career-site noise ("Astera Labs Early Career - North
    America 2027") and legal forms ("Aflac, Incorporated"), then without a leading "The"."""
    company = company.replace("’", "'")
    cleaned = _NOISE.sub("", company)
    for _ in range(3):
        cleaned = _LEGAL.sub("", cleaned)
    seen = []
    for v in (company, cleaned, re.sub(r"^the\s+", "", cleaned, flags=re.I)):
        k = norm_company(v)
        if k and k not in seen:
            seen.append(k)
    return seen


# ---------------------------------------------------------------------------------------------
# SEC SIC code -> label (first matching range wins)
# ---------------------------------------------------------------------------------------------
SIC_RANGES = [
    (100, 999, "Food & agriculture"), (1000, 1499, "Chemicals & materials"),
    (1311, 1389, "Energy & utilities"), (1500, 1799, "Engineering & construction"),
    (2000, 2099, "Food & agriculture"), (2100, 2199, "Consumer goods"), (2200, 2399, "Consumer goods"),
    (2400, 2599, "Industrial & manufacturing"), (2600, 2799, "Industrial & manufacturing"),
    (2833, 2836, "Biotech & pharma"), (2800, 2899, "Chemicals & materials"),
    (2844, 2844, "Consumer goods"), (2900, 2999, "Energy & utilities"),
    (3000, 3099, "Chemicals & materials"), (3100, 3199, "Consumer goods"), (3200, 3399, "Chemicals & materials"),
    (3400, 3499, "Industrial & manufacturing"), (3510, 3519, "Industrial & manufacturing"),
    (3570, 3579, "Semiconductors & hardware"), (3520, 3569, "Industrial & manufacturing"),
    (3580, 3599, "Industrial & manufacturing"), (3600, 3629, "Industrial & manufacturing"),
    (3630, 3659, "Consumer goods"), (3660, 3699, "Semiconductors & hardware"),
    (3711, 3716, "Automotive & mobility"), (3720, 3769, "Aerospace & defense"), (3790, 3799, "Automotive & mobility"),
    (3800, 3829, "Semiconductors & hardware"), (3841, 3851, "Medical devices"), (3830, 3899, "Industrial & manufacturing"),
    (3900, 3999, "Consumer goods"),
    (4011, 4099, "Logistics & transportation"), (4100, 4199, "Logistics & transportation"),
    (4200, 4799, "Logistics & transportation"), (4812, 4829, "Telecom & networking"),
    (4830, 4841, "Media & games"), (4890, 4899, "Telecom & networking"), (4900, 4991, "Energy & utilities"),
    (5000, 5199, "Industrial & manufacturing"), (5200, 5999, "Retail & e-commerce"),
    (6021, 6036, "Banking & asset management"), (6099, 6099, "Fintech & payments"),
    (6111, 6199, "Banking & asset management"), (6200, 6299, "Banking & asset management"),
    (6300, 6411, "Insurance"), (6500, 6599, "Real estate"), (6700, 6799, "Banking & asset management"),
    (7000, 7099, "Hospitality & travel"), (7200, 7299, "Consumer goods"),
    (7310, 7319, "Media & games"), (7320, 7389, "Consulting & professional services"),
    (7370, 7379, "Software & internet"), (7500, 7599, "Automotive & mobility"),
    (7800, 7999, "Media & games"), (8000, 8099, "Healthcare & hospitals"), (8200, 8299, "Education"),
    (8700, 8748, "Consulting & professional services"), (8731, 8731, "Biotech & pharma"),
    (9000, 9999, "Government & nonprofit"),
]
# 7370-7379 must win over the 7320-7389 range, 8731 over 8700-8748, 2833 over 2800: order by specificity
SIC_RANGES.sort(key=lambda r: (r[1] - r[0], r[0]))
SIC_SPECIAL = {6770: OTHER, 6794: OTHER, 9995: OTHER, 9990: OTHER, 7389: "Consulting & professional services"}


def sic_label(sic):
    sic = int(sic)
    if sic in SIC_SPECIAL:
        return SIC_SPECIAL[sic]
    for lo, hi, lab in SIC_RANGES:
        if lo <= sic <= hi:
            return lab
    return None


# ---------------------------------------------------------------------------------------------
# Keyword rules on the lowercase company name (first match wins; order is specificity)
# ---------------------------------------------------------------------------------------------
def _w(*words):
    return re.compile(r"(?<![a-z0-9])(?:" + "|".join(words) + r")(?![a-z0-9])")


RULES = [
    ("Education", _w(r"universit(?:y|ies|é|at)", r"college", r"community college", r"school districts?", r"public schools?",
                     r"polytechnic", r"institute of technology", r"academy", r"schools?", r"edu(?:cation)?", r"learning", r"tutoring")),
    ("Government & nonprofit", _w(r"state of", r"city of", r"county of", r"town of", r"commonwealth of", r"province of", r"department of",
                                  r"dept of", r"county", r"municipal\w*", r"authority", r"national laborator(?:y|ies)", r"laboratory", r"foundation",
                                  r"association", r"society", r"council", r"ymca", r"nonprofit", r"non-profit", r"federal reserve", r"u\.?s\.? (?:army|navy|air force|department)",
                                  r"commission", r"bureau", r"administration", r"ministry", r"church", r"rescue", r"charit\w*", r"red cross",
                                  r"united way", r"habitat for humanity", r"district", r"museum", r"public library", r"library", r"zoo", r"botanical garden", r"aquarium", r"isd", r"cisd", r"humane society", r"scouts?", r"boys (?:and|&) girls", r"deaf", r"alliance", r"coalition", r"institute", r"club[s]? of", r"ministries", r"diocese", r"archdiocese", r"parks? (?:and|&) rec\w*", r"agency", r"board of", r"public utility")),
    ("Healthcare & hospitals", _w(r"hospitals?", r"presbyterian", r"health ?care", r"health", r"medical cent(?:er|re)", r"clinics?", r"children'?s", r"physicians?",
                                  r"veterinar\w*", r"vet", r"dental", r"dentistry", r"nursing", r"care", r"cancer", r"surgery center", r"urgent care", r"wellness")),
    ("Biotech & pharma", _w(r"therapeutics", r"biosciences?", r"pharma\w*", r"biotech\w*", r"biologics", r"oncology", r"genomics?", r"bio(?!metric)\w*",
                            r"life sciences?", r"neuro\w*", r"immun\w*", r"vaccines?", r"diagnostics", r"clinical", r"sciences")),
    ("Medical devices", _w(r"medical", r"surgical", r"orthop\w*", r"implants?", r"cardio\w*", r"med ?tech")),
    ("Insurance", _w(r"insurance", r"assurance", r"reinsurance", r"casualty", r"underwrit\w*", r"indemnity", r"mutual", r"life", r"annuity", r"actuar\w*")),
    ("Quant & trading", _w(r"trading", r"quantitative", r"quant", r"market makers?", r"proprietary", r"hedge fund", r"systematic")),
    ("Fintech & payments", _w(r"payments?", r"fintech", r"pay", r"lending", r"neobank", r"wallet", r"crypto\w*", r"blockchain", r"bitcoin", r"coin\w*")),
    ("Banking & asset management", _w(r"banks?", r"banc\w*", r"bancorp", r"bankers?", r"financial", r"finance", r"capital", r"trust", r"credit union", r"asset management", r"investments?",
                                      r"securities", r"wealth", r"mortgage", r"savings", r"equity", r"ventures?", r"fund", r"funds", r"advisors?", r"private equity", r"federal credit")),
    ("Aerospace & defense", _w(r"aerospace", r"aviation", r"aeronautics?", r"aero", r"defen[cs]e", r"space", r"missile\w*", r"satellite\w*", r"rocket\w*", r"avionics", r"airbus", r"munitions", r"naval", r"ordnance")),
    ("Automotive & mobility", _w(r"motors?", r"automotive", r"auto", r"autos", r"vehicles?", r"trucks?", r"tires?", r"mobility", r"ev", r"e-?bikes?", r"scooters?", r"car", r"cars", r"dealership", r"motorsports?")),
    ("Energy & utilities", _w(r"energy", r"energies", r"power", r"electric", r"oil", r"gas", r"petroleum", r"solar", r"nuclear", r"utilit\w*", r"renewables?", r"fuels?", r"pipeline", r"wind", r"hydro", r"midstream", r"drilling", r"refining", r"grid", r"lng")),
    ("Telecom & networking", _w(r"telecom\w*", r"wireless", r"communications?", r"networks?", r"broadband", r"cable", r"fiber", r"mobile", r"telephone", r"wifi", r"5g")),
    ("Semiconductors & hardware", _w(r"semiconductors?", r"semi", r"micro(?:electronics?|chip|n|systems|devices|semi\w*)", r"silicon", r"devices", r"electronics?", r"photonics?", r"optics", r"optical", r"circuits?", r"chips?", r"sensors?", r"lasers?", r"instruments?", r"quantum", r"devices", r"hardware", r"computing", r"computers?", r"processors?", r"wafers?", r"nano\w*", r"fpga", r"asic")),
    ("Media & games", _w(r"games?", r"gaming", r"interactive", r"studios?", r"entertainment", r"media", r"pictures", r"broadcast\w*", r"television", r"tv", r"radio", r"film", r"music", r"records", r"publishing", r"publishers?", r"news", r"press", r"sports", r"esports", r"league", r"network", r"fc", r"baseball", r"football", r"basketball", r"hockey", r"soccer", r"racing", r"nfl", r"nba", r"mlb")),
    ("Software & internet", _w(r"software", r"cloud", r"data", r"digital", r"cyber\w*", r"security", r"analytics", r"ai", r"a\.i\.", r"machine learning", r"labs?", r"tech", r"technolog\w*", r"apps?", r"online", r"platform", r"saas", r"software systems", r"internet", r"web", r"robotics", r"automation", r"it", r"intelligence", r"dev", r"code", r"logic", r"net")),
    ("Real estate", _w(r"realty", r"real estate", r"properties", r"property", r"reit", r"apartments?", r"communities", r"residential", r"land", r"leasing", r"housing")),
    ("Engineering & construction", _w(r"\w*engineering", r"engineers?", r"\w*construction", r"structural", r"surveyors?", r"builders?", r"contractors?", r"homes", r"architect\w*", r"infrastructure", r"civil", r"design[- ]build", r"environmental", r"geotechnical", r"surveying", r"technical consultants", r"mechanical", r"electrical", r"plumbing", r"roofing", r"building")),
    ("Consulting & professional services", _w(r"consulting", r"consultants?", r"advisory", r"cpa", r"cpas", r"accounting", r"audit", r"tax", r"law", r"legal", r"attorneys?", r"staffing", r"recruit\w*", r"professional services", r"outsourcing", r"solutions", r"partners", r"associates", r"llp", r"pllc", r"p\.c\.", r"services")),
    ("Logistics & transportation", _w(r"logistics", r"freight", r"transport\w*", r"airlines?", r"airways", r"railway", r"railroad", r"rail", r"shipping", r"trucking", r"delivery", r"express", r"cargo", r"supply chain", r"maritime", r"marine", r"transit", r"courier", r"warehouse", r"airport")),
    ("Chemicals & materials", _w(r"chemicals?", r"materials?", r"plastics?", r"polymers?", r"mining", r"minerals?", r"metals?", r"steel", r"aluminum", r"coatings?", r"paper", r"packaging", r"glass", r"cement", r"lumber", r"timber", r"forest\w*", r"gold", r"copper", r"lithium", r"alloys?")),
    ("Food & agriculture", _w(r"foods?", r"farms?", r"farmers?", r"agri\w*", r"beverages?", r"brewing", r"brewery", r"dairy", r"nutrition", r"seed", r"seeds", r"grain", r"meat", r"poultry", r"bakery", r"snacks?", r"coffee", r"bottling", r"winery", r"distill\w*", r"produce", r"harvest")),
    ("Hospitality & travel", _w(r"hotels?", r"resorts?", r"hard rock", r"seminole", r"golf", r"country club", r"lodge", r"casinos?", r"restaurants?", r"hospitality", r"cruise\w*", r"kitchen", r"grill", r"pizza", r"travel", r"vacations?", r"lodging", r"inn", r"suites", r"theme parks?", r"tourism", r"dining", r"cafe", r"diner", r"bar", r"entertainment venues?")),
    ("Retail & e-commerce", _w(r"stores?", r"retail\w*", r"shop\w*", r"market", r"markets", r"outfitters?", r"mart", r"supermarkets?", r"e-?commerce", r"marketplace", r"outlet", r"depot", r"grocers?", r"pharmacy", r"drug", r"wholesale", r"boutique", r"mall")),
    ("Consumer goods", _w(r"brands?", r"beauty", r"cosmetics?", r"apparels?", r"footwear", r"toys?", r"fashion", r"clothing", r"jewelry", r"furniture", r"home products", r"consumer", r"household", r"personal care", r"cosmetic", r"outdoors?", r"sporting goods", r"pet")),
    ("Industrial & manufacturing", _w(r"manufactur\w*", r"industries", r"industrial", r"machinery", r"equipment", r"products", r"tools?", r"fabricat\w*", r"foundry", r"machine", r"machining", r"components?", r"valves?", r"pumps?", r"bearings?", r"controls?", r"engines?", r"turbines?", r"hvac", r"filtration", r"works", r"mfg", r"fasteners?")),
]
# Domain words: matched against the domain label (e.g. "firstnationalbank" in firstnationalbank.com)
DOMAIN_RULES = [
    ("Banking & asset management", re.compile(r"bank|bancorp|capital|financial|invest|wealth|credit|trust|asset|fund")),
    ("Insurance", re.compile(r"insur|assurance|mutual")),
    ("Healthcare & hospitals", re.compile(r"health|hospital|clinic")),
    ("Biotech & pharma", re.compile(r"pharma|thera|bio|genom|oncol")),
    ("Aerospace & defense", re.compile(r"aero|defen|space|missile")),
    ("Energy & utilities", re.compile(r"energy|power|electric|oil|solar|utilit")),
    ("Education", re.compile(r"^univ|college|^school|academy")),
    ("Software & internet", re.compile(r"soft|cloud|cyber|data|digital")),
]


def keyword_label(company, domain=None):
    """Industry from name keywords, else domain keywords, else None."""
    n = " " + re.sub(r"[^a-z0-9.\u0080-\uffff' &-]", " ", company.lower().replace("&", " and ")).replace("-", " ").strip() + " "
    n = n.strip()
    for lab, rx in RULES:
        if rx.search(n):
            return lab
    if domain:
        d = _domain_key(domain) or ""
        if d.endswith(".edu") or ".edu." in d or d.endswith(".ac.uk"):
            return "Education"
        if d.endswith(".gov") or d.endswith(".mil") or ".gov." in d or d.endswith(".us") and d.count(".") >= 2:
            return "Government & nonprofit"
        base = d.split(".")
        base = ".".join(base[:-1]) if len(base) > 1 else d
        for lab, rx in DOMAIN_RULES:
            if rx.search(base):
                return lab
    return None


# What an employer's own home page says about itself (title + description + headings): phrase -> label.
SITE_RULES = [
    ("Software & internet", r"software|saas|cloud|platform|app(?:lication)?s?\b|artificial intelligence|machine learning|\bai\b|cybersecurity|data analytics|developers?|e-?commerce platform|digital product"),
    ("Semiconductors & hardware", r"semiconductor|electronics|hardware|robotics|sensors?|photonics|lasers?|wireless devices|embedded|circuit|chips?\b|optical"),
    ("Banking & asset management", r"\bbank(?:ing|s)?\b|asset management|wealth management|investment (?:management|banking|firm)|private equity|credit union|mortgage|lending|capital markets|financial services|financial advis"),
    ("Insurance", r"insurance|reinsurance|underwrit|annuit|actuar"),
    ("Healthcare & hospitals", r"hospital|health system|patients?\b|clinic|medical group|behavioral health|senior living|nursing|veterinar|primary care|healthcare provider|physicians?"),
    ("Biotech & pharma", r"pharmaceutical|biotech|therapeutics|clinical trials?|drug (?:discovery|development)|biologics|life sciences?|genomics|diagnostics"),
    ("Medical devices", r"medical devices?|surgical|implants?|orthopedic|medical technology"),
    ("Aerospace & defense", r"aerospace|defen[cs]e|aircraft|space (?:systems|launch|exploration)|satellites?|national security|missile|unmanned|military"),
    ("Automotive & mobility", r"automotive|vehicles?\b|electric vehicles?|mobility|auto parts|dealership|trucks?\b"),
    ("Energy & utilities", r"energy|electric (?:utility|cooperative|power)|utilit(?:y|ies)|oil (?:and|&) gas|renewable|solar|wind power|nuclear|natural gas|pipeline|power generation"),
    ("Retail & e-commerce", r"retail(?:er)?|stores?\b|shop online|marketplace|grocery|wholesale distribut|merchandise"),
    ("Telecom & networking", r"telecom|broadband|wireless carrier|fiber|networking"),
    ("Consumer goods", r"consumer (?:products|goods|brands)|apparel|fashion|cosmetics|beauty|footwear|home furnishings|toys"),
    ("Food & agriculture", r"\bfoods?\b|agricultur|farm(?:s|ers)?\b|beverage|dairy|grain|crop|brewery|winery|poultry|seafood"),
    ("Media & games", r"video games?|game (?:studio|developer)|entertainment|broadcast|publishing|film|music|news (?:organization|media)|sports (?:team|franchise)|streaming"),
    ("Consulting & professional services", r"consulting|advisory|accounting|audit and tax|law firm|legal services|staffing|recruit|marketing agency|advertising agency|public relations|professional services|cpa"),
    ("Engineering & construction", r"engineering (?:and|&) (?:design|construction|architecture|consulting)|civil engineering|general contractor|construction (?:services|management|company)|design-build|architecture|infrastructure (?:design|engineering)|homebuilder|engineering firm|engineers?\b"),
    ("Real estate", r"real estate|properties|commercial real estate|property management|reit\b|apartment communities|homes? for rent"),
    ("Government & nonprofit", r"non-?profit|charit|foundation|mission is to|advocacy|community organization|ministry|public service|government agency|humanitarian"),
    ("Education", r"university|college|school district|k-12|students?\b.*learning|education(?:al)? (?:services|institution)|charter schools?"),
    ("Logistics & transportation", r"logistics|freight|trucking|supply chain|shipping|airline|railroad|transportation services|delivery"),
    ("Industrial & manufacturing", r"manufactur|industrial|machinery|equipment|fabricat|engineered products|components"),
    ("Chemicals & materials", r"chemicals?|materials|mining|metals?|steel|plastics|packaging|paper products|polymers|coatings"),
    ("Hospitality & travel", r"hotels?|resorts?|restaurants?|hospitality|casino|travel|cruise|theme park|golf"),
]
_SITE_RX = [(lab, re.compile(rx, re.I)) for lab, rx in SITE_RULES]


def site_label(text):
    """Label whose phrases occur most often in the page's title/description/headings; needs a clear lead."""
    if not text:
        return None
    score = collections.Counter()
    for lab, rx in _SITE_RX:
        n = len(rx.findall(text))
        if n:
            score[lab] = n
    if not score:
        return None
    top = score.most_common(2)
    if len(top) > 1 and top[0][1] - top[1][1] < 1:
        return None
    return top[0][0]


def fetch_site_text(domain, cachedir=None, refresh=False):
    """Title, description and headings of a home page, "" when robots.txt forbids it or the fetch fails.
    One robots.txt and one page request per host, cached on disk."""
    import html as _html
    import urllib.robotparser
    dom = _domain_key(domain)
    if not dom:
        return ""
    path = os.path.join(cachedir, "sites", dom + ".txt") if cachedir else None
    if path and os.path.exists(path) and not refresh:
        with open(path, encoding="utf-8") as f:
            return f.read()
    text = ""
    try:
        rp = urllib.robotparser.RobotFileParser()
        try:
            rp.parse(_get_head("https://%s/robots.txt" % dom, 200000, 8).decode("utf-8", "ignore").splitlines())
        except Exception:
            rp = None
        if rp is None or rp.can_fetch(UA, "https://%s/" % dom):
            time.sleep(1)
            h = _get_head("https://%s/" % dom).decode("utf-8", "ignore")
            bits = re.findall(r"<title[^>]*>(.*?)</title>", h, re.S | re.I)
            bits += re.findall(r"<meta[^>]+(?:name|property)=[\"'](?:description|og:description|og:title)[\"'][^>]*content=[\"'](.*?)[\"']", h, re.S | re.I)
            bits += re.findall(r"<meta[^>]+content=[\"'](.*?)[\"'][^>]+(?:name|property)=[\"'](?:description|og:description)[\"']", h, re.S | re.I)
            bits += re.findall(r"<h[12][^>]*>(.*?)</h[12]>", h, re.S | re.I)[:6]
            text = _html.unescape(re.sub(r"<[^>]+>|\s+", " ", " . ".join(bits)))[:1500]
    except Exception:
        text = ""
    if path:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            f.write(text)
    return text


# Last resort for an employer nothing else could place: what its internship titles say.
TITLE_RULES = [
    ("Healthcare & hospitals", re.compile(r"\b(?:nurs\w*|clinical|patient|veterinar\w*|vet tech|therap\w*|pharmacy|phlebotom\w*|radiolog\w*|physician|health ?care)\b", re.I)),
    ("Engineering & construction", re.compile(r"\b(?:civil|structural|geotechnical|surveying|roadway|land development|site development|bridge|water resources|estimating|field engineer|project engineer|mep|architectural|construction)\b", re.I)),
    ("Education", re.compile(r"\b(?:student teacher|teaching|teacher|tutor\w*|classroom|curriculum)\b", re.I)),
    ("Hospitality & travel", re.compile(r"\b(?:culinary|golf|f&b|front desk|housekeeping|guest services|resort|hotel|restaurant)\b", re.I)),
    ("Media & games", re.compile(r"\b(?:editorial|broadcast|newsroom|producer|animation|game design|talent agency|journalis\w*)\b", re.I)),
    ("Banking & asset management", re.compile(r"\b(?:investment|portfolio|equity research|private equity|wealth|credit analyst|capital markets|origination)\b", re.I)),
    ("Insurance", re.compile(r"\b(?:underwriting|actuarial|claims|insurance)\b", re.I)),
    ("Government & nonprofit", re.compile(r"\b(?:policy|advocacy|public affairs|community outreach|volunteer|social worker|case manager)\b", re.I)),
]


def title_label(titles):
    """Majority label among title rules; needs a clear lead over the runner-up."""
    votes = collections.Counter()
    for t in titles:
        for lab, rx in TITLE_RULES:
            if rx.search(t):
                votes[lab] += 1
                break
    if not votes:
        return None
    top = votes.most_common(2)
    if len(top) > 1 and top[0][1] == top[1][1]:
        return None
    return top[0][0]


# ---------------------------------------------------------------------------------------------
# Curated overrides (name per entry; matching is on norm_company, so case, Inc./LLC, punctuation
# do not matter). Written from knowledge; wins over SEC and keyword rules.
# ---------------------------------------------------------------------------------------------
CURATED = {}


def _curate(label, names):
    assert label in LABELS, label
    for n in re.split(r"[;\n]", names):
        n = n.strip()
        if n:
            CURATED[_variants(n)[-1]] = label


# <CURATED>
# --- block 1 ---
_curate("Software & internet", """TikTok; ByteDance; Meta; Adobe; Microsoft; IBM; PTC; Minitab; OpenSesame; QTS; QTS Data Centers; Barracuda Networks;
COLAS DIGITAL SOLUTIONS GESTION; Genpt""")
_curate("Engineering & construction", """Burns & McDonnell; HNTB; HDR; WSP; Jacobs; Terracon; Stantec; AECOM; Kiewit; IMEG; Sargent & Lundy; Michael Baker International;
Parsons; Rosendin; AtkinsRéalis; BGE; BGE Inc. Campus Recruiting; Fluor; Turner Construction; Langan Engineering & Environmental; Black & Veatch;
Salas O'Brien; Trinity Property Consultants; Braun Intertec; Granite; Perkins Eastman; Brown and Caldwell; Ardurra; Arcadis; Emery Sapp & Sons;
Ferrovial; Barge Design Solutions; Mott MacDonald; Ryan Companies; Faith Technologies; Gaylor Electric; GAI Consultants; PulteGroup; AEI; Benesch;
Westwood Professional Services; Lennar Associates Mgmt; Bouygues; The Davey Tree Expert Company; Clean Harbors; Global Infrastructure""")
_curate("Energy & utilities", """Veolia; American Water Works Service Company; Eversource; Berkshire Hathaway Energy; Base Power Company; NextEra Energy; GE Vernova;
Westinghouse Electric Company; BWXT; Bloom Energy; Nabors; Oceaneering; Marathon Petroleum; New York Power Authority; Global Partners""")
_curate("Semiconductors & hardware", """Skyworks; HPE; ASML; NVIDIA; Micron; KLA; Apple; HP; Qualcomm; Marvell; Marvell (MarvellCareers2); Texas Instruments; Analog Devices;
Samsung Electronics; Applied Materials; GlobalFoundries; Entegris; CORSAIR; Seagate Technology; MACOM Technology Solutions; TTM; Jabil; Plexus;
Corning; Astera Labs; Etched; Vertiv; Trimble; Formlabs; Boston Dynamics; Hitachi; Schweitzer Engineering Laboratories; Ralliant""")
_curate("Telecom & networking", "Nokia; SubCom; Motorola Solutions; Granite Telecommunications")
_curate("Industrial & manufacturing", """Aquatech International; Honeywell; Trane Technologies; Rockwell Automation; Watts Water Technologies; Knorr-Bremse; Legrand Group; ABB; DwyerOmega;
Badger Meter; Ametek; Hubbell Incorporated; Eaton; Crane; Dover; Graco; ITW; Illinois Tool Works; SPX Corporation; 3M; Freudenberg; Marmon;
Oshkosh Corporation; Cummins; CNH Industrial Italia; Crown Equipment Corporation; The Toro Company; Brunswick; Generac; Grainger Businesses;
Atlas Copco Group; Foley Equipment; RDO Equipment; First Quality; Greenheck Group; Charter Manufacturing; Anduril Industries""")
_curate("Chemicals & materials", """Plansee Group; Henkel; Carpenter Technology; Sherwin-Williams; Linde; Amcor; Arconic; Nucor Corporation; U.S. Steel; ATI Inc.; Vallourec;
Packaging Corporation of America; Zekelman; Mapei; Menasha; Luck Stone; Martin Marietta Materials; Rayonier; CRH Jobs; Schaeffler Technologies""")
_curate("Automotive & mobility", """Tesla; PACCAR; Nissan; BMW AG; Yazaki International Corporation; Hyundai Motor Company; General Motors; Lucid Motors; Zoox;
Toyota Research Institute; Yanfeng; Aptiv; BorgWarner; Magna; Clarios; American Axle & Manufacturing; Nexteer Automotive Corporation; Copart;
Servco; Murphy-Hoffman Company; Bosch Group; Schaeffler""")
_curate("Aerospace & defense", """Blue Origin; Lockheed Martin; General Atomics; BAE Systems; RTX; Honeywell Aerospace; GE Aerospace; Howmet Aerospace; Firefly Aerospace;
Rocket Lab Corporation; Sierra Space; Astranis; Hermeus; Skydio; AeroVironment; Huntington Ingalls Incorporated; HII Technical Solutions Corporation;
Textron; Duncan Aviation; StandardAero; Draper; CACI; Amentum; L3Harris Technologies; Planet; L3Harris""")
_curate("Logistics & transportation", "ATSG; DFW International Airport")
_curate("Banking & asset management", """Goldman Sachs; JPMorgan Chase; Barclays; State Street; Vanguard; BMO (Campus); Mizuho Securities USA; Baird; Calamos; Navy Federal Credit Union;
M&T Bank; Axos; Voya Financial; GM Financial United States; Vanderbilt Mortgage and Finance; First Financial Bank; PJT Partners (Students);
Consumers Credit Union; First PREMIER Bank; Corient Services""")
_curate("Fintech & payments", "Robinhood; iCapital")
_curate("Insurance", """Marsh; WTW; IMA Financial Group; Great American Insurance Group; Auto-Owners Insurance; Blue Cross Blue Shield of Michigan; Highmark Health;
Health Care Service Corporation; Sompo""")
_curate("Real estate", "Marcus & Millichap; CBRE; JLL; Prologis")
_curate("Healthcare & hospitals", """Veterinary Emergency Group; CVS Health; Parkview Health; Mayo Clinic; Children's Healthcare of Atlanta; Harmony United Psychiatric Care;
WVU Medicine; MUSC; Bask Health; Health Fitness Corporation; Vizient""")
_curate("Biotech & pharma", """Neurocrine; Roche; Takeda; Bristol Myers Squibb; DAIICHI SANKYO; AbbVie; Genmab; Amgen; AstraZeneca; Boehringer Ingelheim; Hikma; Vertex Pharmaceuticals;
BioMarin Pharmaceutical; Legend Biotech US; Corcept Therapeutics; Charles River Laboratories; Guardant Health""")
_curate("Medical devices", "Intuitive; B. Braun Melsungen; Danaher; Tactile Medical")
_curate("Media & games", """Live Nation; Fox Corporation; Nexstar; iHeartMedia; Hearst; WME; WME (Early Careers); WME (Private); Evening Post Publishing; Sinclair Broadcast Group;
USA TODAY Co.; Sourcebooks; NBCUniversal; Indianapolis Colts; DIAMOND BASEBALL HOLDINGS; Attain Sports; Microsoft Gaming""")
_curate("Hospitality & travel", """Herschend; Hyatt; Marriott Vacations Worldwide; Omni Hotels & Resorts; United Parks & Resorts; CGNA -Compass Group Holdings PLC; Aramark;
Oak Island Accommodations""")
_curate("Consumer goods", """Procter & Gamble; P&G; Colgate-Palmolive; Tapestry; Tiffany; Kontoor Brands; Crocs; Under Armour; tarte cosmetics; SharkNinja; MillerKnoll""")
_curate("Food & agriculture", """Keurig Dr Pepper; Niagara Bottling; Schreiber Foods; Shamrock Foods; Archer Daniels Midland; Bunge; CHS Inc.; Growmark; The Wonderful Company;
AgriumInc.; PURIS""")
_curate("Retail & e-commerce", """Amazon; Macy's; Walmart; Target; TJX; Lowe's; Meijer; 7-Eleven Canada; The Kroger Co.; Bass Pro; Bass Pro Shops; Uline; White Cap; Fanatics Collectibles;
Lands' End; RaceTrac; Kwik Trip""")
_curate("Consulting & professional services", """Forvis Mazars; BDO USA; Plante Moran; Carr, Riggs & Ingram; Purvis, Gray and Company; Tombras""")
_curate("Government & nonprofit", """International Justice Mission; AARP; InterVarsity Christian Fellowship; Focus on the Family; Simons Foundation; Environment for the Americas;
International Rescue Committee; INL Professional; LLNL; National Renewable Energy Laboratory; Kentucky Personnel Cabinet; The Port Authority of NY & NJ; American Petroleum Institute;
Whitney Museum of American Art; MITRE; Emerson Collective; Federal Reserve System; Wolf Trap Foundation""")
_curate("Education", "Penn State; University of Virginia; University of Pikeville; National Heritage Academies")

# --- block 2 ---
_curate("Software & internet", """Reliable Robotics Corporation; Illumio; Trace3; Palantir Technologies; Clearwater Analytics; Salesforce; Proofpoint; Apex Technology; SAP IT Business Systeme;
NetApp; Tyler Technologies; Q2; Match Group; Colab; Eulerity; FieldPulse; Verkada; Pivotal; Rivian and Volkswagen Group Tech; apexanalytix; Evolv Technologies""")
_curate("Semiconductors & hardware", """Lenovo; Mouser; Ericsson; SambaNova; Infleqtion; TE Connectivity; Cobot; CEVA; Infineon Technologies; Solidigm; nLIGHT; Symbotic; Bedrock Robotics;
Hewlett Packard Enterprise; Commonwealth Fusion Systems; Fab2; ASM; Allegion; Vulcan Elements""")
_curate("Telecom & networking", "Bandwidth; Brightpoint")
_curate("Industrial & manufacturing", """Johnson Controls; Valmont; Rehlko; Stanley Black & Decker; Miller Industries; Elkay; Emerson; Regal Rexnord; Briggs and Stratton; Apex Tool Group;
ProMach; Allison Transmission; Wabtec; Moog; Nidec; Barry-Wehmiller; Fenner; Fortive; Teknor Apex; Nordson; Carlisle; Kohler; Klein Tools; Dorman Products;
Positronic Industries; Design Ready Controls; Franklin Electric; WEG Electric Corp; Danfoss; Viega; Pike Corporation; Cintas; Click Bond; Franke Management; Carrier;
Milliken & Company; Mohawk Industries; Shaw Industries; Shaw; Apogee Enterprises; DexKo Global; Kalmar; Genthermprod; Midrex Technologies; GenthermPROD; Sonoco; Mativ Holdings""")
_curate("Chemicals & materials", """RPM International; Commercial Metals Company; Dyno Nobel; Syngenta Group; Imerys; Dow; Heidelberg Materials; Cemex; Cemstone; Solenis; IFF; Every day Chemours;
Kinross Gold Corporation; South32 Group Operations; Metallus; Ecolab; Great Southern Wood Preserving; LP Building Solutions; Teknor; Holden Forests & Gardens; Shurtape Technologies""")
_curate("Engineering & construction", """GPD Group; Hargrove Engineers & Constructors; D.R. Horton; Egan Company; Walsh Group; Olsson; Balfour Beatty; Martin/Martin; Samet Corporation; Hays Electrical Services;
GHD; Fishbeck; STV; Moss; Simpson Gumpertz & Heger; Larson Design Group; Helix Electric; Kokosing; CRB; S. W. Cole Engineering; GBA Companies; McKinstry; Verdantas;
BSA LifeStructures; Zachry Group; Sasaki; Performance Contracting Group; M/I Homes; UCOR; Thornton Tomasetti; Ulteig Engineers; Loureiro Engineering Associates; Pape-Dawson;
Walbec Group; KPFF Consulting Engineers; J.E. Dunn Construction Group; SOM; Branch Group; Kendall Group; Highline Warren; TLC Engineering Solutions;
Infrastructure Consulting & Engineering; GEI Consultants; Dominium; EquipmentShare; Nichols Cauley; Antunes""")
_curate("Energy & utilities", """SLB; RWE; Dairyland Power Cooperative; TerraPower; First Solar; Western Midstream Operating; Ameren; American Electric Power; El Paso Electric; Arkansas Electric Cooperative;
Hawaiian Electric Company; NRG; Xcimer Energy; Solar Turbines; Oncor Electric Delivery Company; X-energy; Apex Clean Energy; Baker Hughes; Boardwalk Pipelines; Talen; Central Hudson Gas & Electric;
South Jersey Industries; ERCOT; Prysmian; Great Lakes Water Authority; Heartland Co-op; General Matter; Rehlko""")
_curate("Automotive & mobility", """Valeo; Mazda Toyota Manufacturing USA; ZF Friedrichshafen; Honda; Driven Brands; AutoNation; CarMax; MAHLE International; Dana Incorporated""")
_curate("Aerospace & defense", """General Dynamics Information Technology; Castelion Corporation; Safran Defense & Space; Aerospace Corporation; ABX Air; AAR Corp; Leonardo DRS; Lunar Outpost; Varda Space Industries;
Bombardier; Airbus; RAVE Aerospace; Booz Allen Hamilton; Leidos; Hampton Proton""")
_curate("Logistics & transportation", """FedEx; J.B. Hunt; BNSF; Total Quality Logistics; Canadian National Railway Company; TTX; Allegheny County Airport Authority; Kalmar""")
_curate("Banking & asset management", """Citi; Cantor Fitzgerald/BGC; S&T Bancorp; LPL Financial; Royal Bank of Canada; Piper Sandler; HighTower Advisors; Federal Home Loan Bank of Indianapolis; SPGI; S&P Global;
Santander; UMB; Lazard; Rockland Trust; Guggenheim Securities; Summit Credit Union; Loop Capital; Wintrust; Cambridge Investment Research; Shore United Bank; Alaska Permanent Fund Corporation;
TD; T. Rowe Price; William Blair; Centier; BlackRock; Alabama Credit Union; FHLB; CIBC; Landmark Credit Union; Origin Bank; Midwest BankCentre; RBC; BMO (Privileged); Self-Help; Chartway""")
_curate("Fintech & payments", """GoFundMe; Coinbase; Transcard Payments; The Clearing House; Galaxy; ICONIQ Handshake""")
_curate("Insurance", """MS Transverse Insurance Group; IAT Insurance Group; Jewelers Mutual; Assurant; The Hilb Group; Aflac; Travelers; National Life Insurance Company; Progressive Companies; MSIG USA;
Arkansas Blue Cross; Farm Bureau Financial Services; Alfa Internship; Hilb""")
_curate("Real estate", """AMH; Westfield; Welltower; Empire State Realty Trust; BioMed Realty; Hudson Pacific Properties""")
_curate("Healthcare & hospitals", """Ascension; Mercy; HealthCorps; Henry Ford Health; Advocate Health; UnitedHealth Group; Stormont Vail Health; CityVet DVM; Mass General Brigham; La Clinica de La Raza;
North Mississippi Health Services; Trinity Health; Arkansas Children's; Oriana House""")
_curate("Biotech & pharma", """MannKind Corporation; Regeneron; Regeneron Pharmaceuticals; Zoetis; Arcus Biosciences; Neogen; Sanofi; Thermo Fisher; Thermo Fisher Scientific; Elanco; Merck & Co.; Chiesi Farmaceutici;
Ferring; Galderma; Eurofins; Bracco; THE RITEDOSE CORPORATION; Medline; Baxter; Bio-Rad""")
_curate("Medical devices", "STERIS; EssilorLuxottica Group; Medline")
_curate("Media & games", """Freeform; The Walt Disney Company; Milwaukee Bucks; Dallas Mavericks; St. Louis CITY SC; Learfield; Lee Enterprises; Riot Games; Blizzard Entertainment; Universal Music Group;
Sony Music; Sony Music Entertainment Interns; Sony Music Global Job Board; Jomboy Media; Ripken Baseball; Arroyo Seco Saints Baseball; Wasserman; Creative Artists Agency (CAA); Omnicom;
Michigan's Adventure Park""")
_curate("Hospitality & travel", """Six Flags; Turning Stone Enterprises; Grand Traverse Resort and Spa; Marriott; Travel + Leisure Co.; Troon; Little Caesars; Nemacolin; Dollywood; Sight & Sound; Michigan's Adventure Park LLC; Freeman""")
_curate("Consumer goods", """Kering; Michael Kors; Constellation Brands; Purpose Brands 414; Signet Jewelers; Michaels; Michaels Companies Inc; Rag & Bone; Puig S.L.; AMOREPACIFIC US; Randa Apparel & Accessories;
Mars; Mars (External); Burlington; Bloom Nutrition; Colgate""")
_curate("Food & agriculture", """The Hershey Company; Red Bull; Wayne Farms; Land O'Lakes; Land O’Lakes; Tanimura & Antle; The Campbell's Company; E&J Gallo Winery; Simplot Company; Lamb Weston; Ingredion;
Heaven Hill; Lindt & Sprüngli; Bimbo Bakeries USA; JonnyPops; Gordon Food Service; Kalmbach Feeds; Martins Famous Pastry Shoppe; nestleHRprdRMK; Nestle; Kalmbach""")
_curate("Retail & e-commerce", "Tractor Supply Company; Buckle; Ace Hardware; Burlington; Mohawk")
_curate("Consulting & professional services", """MAULDIN & JENKINS; FAC Services; Innovation Associates; RE/SPEC; Rehmann Robson; Ryan; Sterne Kessler; AKS Internships; RubinBrown; CliftonLarsonAllen; Freeman; UL Solutions;
Wasserman; Omnicom; Center for Strategic and International Studies; DFO Referrals""")
_curate("Government & nonprofit", """KIPP DC; Kauffman Foundation; Barnes Foundation; Hudson Institute; Hudson Institute Internships; Answers in Genesis; Jacobs Pillow Dance Festival; Brooklyn Public Library;
Contemporary American Theater Festival; San Diego Zoo Wildlife Alliance; Southern Poverty Law Center; Common Cause; American Chemical Society; American Society of Anesthesiologists;
Theodore Roosevelt Medora Foundation; The Frick Collection; Metropolitan Family Services; Church; Oak Hills Church; ArchCity Defenders; National Education Association; Strada Education Foundation;
Creative Spirit; OceanX; Mid Ohio Regional Planning Commission; Arizona Department of Administration; City and County of San Francisco; ARGONNE (EDU PUB); Reliant Mission""")
_curate("Education", """University of Nevada, Reno; Baylor University; University of Texas at Austin; University of Wyoming; Grand Canyon Education; University of Wisconsin; Fremont Unified School District;
Carnegie Mellon University; IDEA Public Schools; IMG Academy; Tri-C; Lodi Unified""")

# --- block 3 ---
_curate("Software & internet", """Rivian and Volkswagen Group; Tencent; Veradigm; CloudHQ; DoorDash USA; Expedia Group; ServiceNow; CrowdStrike; Synopsys; Cadence; Cadence Design Systems; Unanet; House AI; Beli;
Nominal; Xometry; Palo Alto Networks; Boats Group; Barracuda; Genesis Global Group""")
_curate("Fintech & payments", """BetaNXT; Bloomberg; TransUnion; Addepar; Arcesium; Figure; Visa; Newrez; DTCC; The Clearing House; Mastercard; Stripe; PayPal; Block; Square; Affirm; Plaid; Ramp; Brex""")
_curate("Quant & trading", """Keyrock; DV Trading; Schonfeld; Jane Street; Citadel; Citadel Securities; Hudson River Trading; Two Sigma; Jump Trading; DRW; IMC Trading; Optiver; Susquehanna International Group; SIG;
Virtu Financial; Flow Traders; Tower Research Capital; Five Rings; Old Mission; Akuna Capital; Belvedere Trading; Chicago Trading Company; Peak6; Radix Trading; Quadeye; XTX Markets; Millennium; D. E. Shaw;
D.E. Shaw; AQR; AQR Capital Management; Renaissance Technologies; Point72; Balyasny; Wolverine Trading; Wolverine; Hap Capital; Maven Securities; Headlands Technologies; Squarepoint Capital; Cubist; GSA Capital;
Marshall Wace; Graham Capital Management; Man Group; Man AHL; Voloridge; Aquatic Capital; Geneva Trading; Cumberland; Vatic; Gelber Group; Eagle Seven; Allston Trading; TransMarket Group; PDT Partners;
Qube Research & Technologies; WorldQuant; Jain Global; Arrowstreet Capital; Bridgewater Associates; Winton; Trexquant; Hudson Trading; Mako Trading; Rokos Capital; Alphagrep; Teza Technologies; Sig; Clear Street""")
_curate("Semiconductors & hardware", """Wolfspeed; Lightmatter; Tenstorrent; Samsung Research America; Qnity; Internships at Echodyne; Echodyne; FLIR; Data Device Corporation; Mitsubishi Electric Research Lab; Lumentum; Advantest;
FormFactor; onsemi; NXP Semiconductors; Cirrus Logic; Qorvo; Murata America; STMicroelectronics; Ambiq Micro; Western Digital; Intel; Celestica; Kimball Electronics; Samsung Semiconductor; RF-SMART; Excelitas Technologies;
Ricoh; Excelitas; QuEra Computing; Mouser Electronics; NCR Atleos; NCR Voyix; Zebra Technologies; Amphenol; Teradyne; Lam Research; Broadcom; AMD; Arm; Cisco Hardware""")
_curate("Media & games", """Nintendo; Create Music Group; Little League Baseball; Kroenke Sports & Entertainment; FC Dallas; CT United FC; The Sports Facilities Companies; Obsidian Entertainment; Kendall Hunt Publishing;
Legends Global; New York Post; Learfield Amplify; Dreamgolf""")
_curate("Aerospace & defense", """Saronic Technologies; Muon Space; Extant Aerospace; Impulse Space; Starfish Space; CesiumAstro; Canyon Aeroconnect; Astro Mechanica; Beta Technologies; Voyager Technologies; Sierra Nevada Corporation;
Austal USA; Saab; Martin Baker America; HEICO; Curtiss-Wright; Northrop Grumman; Williams International; Mach Industries; VSE AVIATION; ASRC Federal; Day & Zimmermann; Zipline; Mission Support & Test Services; GDIT; CACI International;
Modern Technology Solutions; NOC""")
_curate("Telecom & networking", "Iridium; Nsight; T-Mobile; AFL; Verizon; AT&T; Comcast; Charter Communications; Lumen")
_curate("Energy & utilities", """Pacific Fusion; McDermott; Invenergy; Centrica; INNIO; ProPetro; HF Sinclair; Chevron Corporation; Hilcorp; Murphy Oil; Plains All American Pipeline; Plains; Entergy; PSEG; Pinnacle West Corp;
Spire Inc.; Peak Energy; Heron Power; Overview Energy; AdvancedEnergy; AES; Salt River Project; NYISO Internship Program; ISO New England; CoServ; Northwestern Energy; AECI; U.S. Venture; Oil-Dri Corporation of America;
Boardwalk""")
_curate("Industrial & manufacturing", """Manitowoc; Austin Industries; Terex; Amsted Rail; AGCO; Komatsu America Corp; Cat (CaterpillarCareers); Ziegler CAT; JBT Marel; Hyster-Yale; Ingersoll Rand; Flowserve; Watlow; Worthington Enterprises;
nVent; Sub-Zero Group; Pella Windows & Doors; CLAAS KGaA mbH; Voith GmbH; Epiroc Rock Drills AB; Schindler Group; KION Group; Enovation Controls; Phoenix Contact; Landis+Gyr AG; Grimco; Lincoln Electric;
Seaman Corporation; Custom Molded Products (CMP); RBC Bearings; Texas AirSystems; Dimensional Innovations; Lynco Products; Grain & Protein Technologies; Caterpillar""")
_curate("Chemicals & materials", """Rio Tinto; Teck Resources Limited; Freeport McMoRan; BASF Catalysts; BASF; DuPont; Huntsman Corporation; Wacker Chemie AG; Avient; Hexion; Solenis; Mitsubishi Chemical Group; Solstice Advanced Materials;
Avery Dennison; Aptar Group; Sappi Papier Holding; Smurfit Westrock; Interfor; Vulcan Materials Company; Forterra; PADNOS; thyssenkrupp Materials North America; Orion Steel; Wacker""")
_curate("Automotive & mobility", """Blue Bird; Navistar; Gentex Corporation; Adient; MacLean-Fogg; Niterra North America; OP Mobility; Mercedes-Benz Group; Budget Rent a Car""")
_curate("Insurance", """Howden Group; Howden; FCCI Insurance Group; HUB International; Allianz; Symetra; National Indemnity; Brown & Brown; Tokio Marine HCC; SCOR; Willis Re; RGA; Modern Woodmen of America; Wellmark; Excellus BCBS;
Excellus BlueCross BlueShield; Zurich Insurance Company; Globe Life; The Hartford; American Family Insurance Group; HDI Global Insurance Company; Cincinnati Financial; Arch Capital Group; Arch Capital Services;
Americo Financial Life and Annuity; New York Life; New York Life Insurance Company; Knights of Columbus; Molina Healthcare; CareSource; SageSure; NSM Insurance Group; SWBC; Colonial Group; Pekin Insurance""")
_curate("Banking & asset management", """Peak Retirement Planning; Kestra Financial; EP Wealth Advisors; Cerity Partners; Stifel Financial Corp.; Brevan Howard Investment Management; Ultimus Fund Solutions; Advantage Capital; Willow Glen Capital;
Ardian; MUFG; HSBC Candidate Portal; Western Alliance Bank; Five Star Bank; Premier Bankcard; CEFCU; TBK Bank; Midland States Bank; Calamos Investments; S&T Bank; Concordia Plans""")
_curate("Healthcare & hospitals", """Atlantic Health System; Kaiser Permanente; Northwell; Children's Home of Wyoming Conference; Brightli; Covenant Living; CHCP; BHcare; Center for Social Dynamics; SSM Health; Baptist Health;
Wellstar; Wellstar Health System; Memorial Healthcare; Sentara Health; UCLA Health; Northwestern Memorial Healthcare; UVA Health; Jefferson Health; Kenneth Young Center; Integrated Services for Behavior; Bellefaire JCB;
Vital Lyfe; Labcorp; Cardinal Health; Southeast Health; Direct Supply; Arkansas Children’s""")
_curate("Biotech & pharma", """Insmed; Moderna; Genentech; Teva; Element Biosciences; Resilience; Big Duck Applied Sciences; Cencora; Baxter International; Lumos Pharma""")
_curate("Medical devices", """Philips; Siemens Healthineers; Starkey; Globus Medical; Setpoint Medical Corporation; ZOLL Medical Corporation""")
_curate("Government & nonprofit", """U.S. Chamber of Commerce; Make-A-Wish Foundation; Dynamic Catholic; GIRL SCOUTS; Adult & Teen Challenge; Brennan Center for Justice; World Relief; National Center for Missing & Exploited Children;
National Center on Sexual Exploitation; Little League; State Bar of California; Illinois Policy; CATHOLIC CHARITIES; Catholic Diocese of Arlington; Illinois Housing Development Authority; Urban Ventures Leadership Foundation;
USCRI; Center for Disability & Elder Law; Colorado Legal Services; Metropolitan Transportation Authority; Pennsylvania Turnpike Commission; North Carolina Department of Public; Georgia State Government; Nebraska Government;
NYC Parks; JMKAC; UCP of Central Florida; Young Life; NATIONAL YOUTH ADVOCATE PROGRAM; Allen Institute; Jet Propulsion Laboratory; University Corporation for Atmospheric Research; UL Standards & Engagement; The Corning Museum of Glass;
ISO New England; Jacobs Pillow; Hudson Institute; Make-A-Wish; YMCA of Delaware; Wolf Trap; CIRI; LV Collective""")
_curate("Education", "GCU's Christian worldview; DeVry University; Metro Nashville Public Schools; Ivy Tech Community College; California State University; St Xavier Career ConneXions; Tri-C")
_curate("Hospitality & travel", """Charlotte Country Club; Carnival Corporation; Crystal Mountain; Wilderness Hotel and Resort; Life Time; Go Fish""")
_curate("Retail & e-commerce", """Paradies Lagardere; Camping World; Sephora; Ross Stores; Wawa; Meijer Stores Hourly; Associated Wholesale Grocers""")
_curate("Food & agriculture", """Lactalis American Group; Smithfield Foods; Tyson Foods; Perdue Farms; Cargill; Chobani; Dot Foods; Mountaire; Seneca Foods Corporation; The Wine Group; Fresh Mark; Crop Quest; Prairieland FS; Sysco;
Southern States; Dairy Farmers of America; Pilgrim's; JBS""")
_curate("Consumer goods", """Hermès; Fossil Group; Whirlpool; Hershey""")
_curate("Engineering & construction", """Syska Hennessy Group; DOWL; SOCOTEC; Consigli Construction; BE&K Building Group; Pepper Construction; Wade Trim; TKDA; PAE Consulting Engineers; Spicer Group;
F.H. Paschen; Hensel Phelps; McKinley Architecture and Engineering; Gresham Smith; PCL Constructors; Anchor QEA; Wharton-Smith; Egis Group; Garver; BRPH; Ardmore Roderick; ARCO Design/Build; ARCO Companies; Tepa; S&B USA;
Feyen Zylstra; Clark Dietz; OTTO Engineering; B&S Site Development; Wiley|Wilson; DPR family of companies; Primera Engineers; Schnabel Engineering; Freese and Nichols; LaBella Associates; Ayres Associates; C&S Companies;
McKim & Creed; Haley & Aldrich; Modjeski and Masters; HOLT Group; Granite Construction; Taylor Morrison; David Weekley Homes; Housebuildr; Stanley Consultants; Acciona; EAPC; Westshore Home; Larson""")
_curate("Real estate", "Elmington; Discovery Land Company; Brookfield Properties; The American Housing Corporation")
_curate("Logistics & transportation", "Americold; APM Terminals; Schneider National; Werner Enterprises; Werner; UPS; BNSF Railway")
_curate("Consulting & professional services", """Ankura Consulting Group; Crowe; Protiviti; WithumSmith+Brown; Novogradac & Company; Modexus Solutions; Signal Theory; Havas Ekino Vietnam; Echelbarger, Himebaugh, Tamm & Co;
Maximus; Tevora; Wray Ward; CDW; Insight Enterprises; Applied Research Associates; Underwriters Laboratories; Large Privately-owned Family Companies""")

# --- block 4 ---
_curate("Software & internet", """OCLC; Snowflake; Veeam Software; Marketeq Digital; MongoDB; Snap; Tanium; InterSystems; Notion; Mercor; AspenTech; StataCorp; Unisys; Rescale; Tractian; CarGurus; AfterQuery;
Inmar; Momentive; CodeHS; ID.me; WebFX; SAP; Packsize; Laminar; Hut 8; Matic; USAFacts; EOA Technologies; Whisker; Thirdlayer; Savvas Learning; AccuWeather Careers; Complex NTWRK;
DraftKings""")
_curate("Fintech & payments", "Tradeweb; ICE (ice.com); Nelnet; Synchrony; Hive Financial Systems; Fannie Mae; Entrust; Intercontinental Exchange; Equity Methods; KBRA")
_curate("Banking & asset management", """Wells Fargo; Conning & Company; First Merchants; Fidelity; Hilltop Holdings; First Bank & Trust; StepStone Group; KKR; Bank of Montreal; The Bank of Nova Scotia; Huntington; Equitable; Axos Bank;
Mitsubishi UFG; Morgan Stanley (Private); Morgan Stanley; SouthState Bank; PNC; Bain Capital; Neuberger Berman; HR&A Advisors; Capital Technology Group; German American Bank; Lincoln International;
State of Wisconsin Investment Board; QCR Holdings; BOK Financial Careers; Verition Group; Brookfield; CAPITAL Services; First Horizon; Goldman; Evercore; Moelis; Houlihan Lokey; Jefferies; Raymond James; Ameriprise; Charles Schwab; Citizens Financial; KeyBank; Regions; Truist; US Bank; U.S. Bancorp; Fifth Third; Capital One; American Express; Discover""")
_curate("Insurance", """USG Insurance Services; Lockton; Pacific Life; Guardian Life; Unum; Holmes Murphy; Passion For Life; Delta Dental of Michigan; TruStage; AgriSompo North America; TruStage; FMNE Insurance Company;
Elevance Health; The Elevance Health Companies; Equitable Holdings""")
_curate("Healthcare & hospitals", """Zotec Partners; YAI; Community Health Resources; Hayes Locums; Exos; UTHealth Houston; UofL Health; Rochester Regional Health; OhioHealth; Nationwide Children's Hospital; Jackson Healthcare; MIDLAND CARE CONNECTION;
Mary Free Bed Rehabilitation Hospital; Tenet Healthcare Corporation; COMPREHENSIVE HEALTHCARE; Bond Vet; Franciscan Health; Franciscan Alliance; St. Luke's Health System; CoxHealth; Terros Health; Frederick Health;
UAB Medicine; Trimedx; McKesson; Walgreens; Judson Center; Quest Diagnostics""")
_curate("Biotech & pharma", """Abbott; GSK; Biogen; Catalent; Brewer Science; Calico; Flagship Pioneering; Zimmer Biomet; Cell Signaling Technology; Zoetis""")
_curate("Medical devices", """Hologic; Boston Scientific; Insulet Corporation; Becton, Dickinson and Company; Drive Medical; Coloplast; Neptune Medical; Neuralink""")
_curate("Food & agriculture", """Lowes Foods; Keystone Cooperative; Kerry Luxembourg; AGRILAND FS; Heartland Food Products Group; Costa Farms; Agri Beef; Saputo; Blount Fine Foods; McCormick & Company; Ocean Spray; Masters Gallery Foods;
Ag Valley Co-op; AVI Foodsystems; Pepsi Bottling Ventures; Tetra Pak; Kerry; Mondelez International; Ferrero International; Altria Client Services; Scotts Miracle-Gro; Helen of Troy""")
_curate("Retail & e-commerce", "Petco; Dollar General; C&S Wholesale Grocers; Advance Auto Parts; United Rentals; Parspec; Staples; Home Depot; Best Buy; Costco; Kohl's; Nordstrom")
_curate("Energy & utilities", """Lansing Board of Water & Light; Copano Energy; ONE Gas; FirstEnergy; EQT Corporation; Oglethorpe Power Corporation; Kairos Power; Glacial Lakes Energy; Con Edison; Dominion Energy; Tenaska;
City Utilities; LayerZero Power Systems; ExxonMobil; NOV; Delek US; Talos; OCI Energy; ONEOK; Gemma Power Systems; The Nuclear Company; Waste Connections; GreenLancer Energy; Ultium Cells;
Hamilton Beach""")
_curate("Chemicals & materials", """Tenaris; Cleveland-Cliffs; Asarco; Kloeckner Metals; Armstrong Ceiling; Constellium; Albany International; GAF; SI Group; IKO; RHI Magnesita; Westlake; i-80 Gold; SSR Mining; Lithium Nevada; Clearwater Paper;
Printpack; H.B. Fuller; Heraeus; Constellium; Berry Global; Ball Corporation; Crown Holdings; Sealed Air; Sonoco""")
_curate("Industrial & manufacturing", """Holman; Vermeer; Atmus; INFICON; Yaskawa Drives & Motion; American Air Filter; Viaflex; Ariens Company; Tank Connection; Bowman Andros Products; Crest Industries; Valmont Industries; Hendrickson;
Knitwell Group; Leggett & Platt; HellermannTyton; Ensign-Bickford Industries; Gorbel; Victaulic; Roto; Vishay; Steffes; Haworth; Liebherr; Medline Industries; U S Tsubaki Power Transmission; Air Products; TRUMPF;
North Atlantic Industries; Aerotech; Albany; T.D. Williamson; Mann+Hummel; Careers at MANN+HUMMEL; Cooper Standard; PHINIA; Continental; Continental Group; Smiths Group; Oshkosh; Stratasys""")
_curate("Semiconductors & hardware", """SK hynix; Microchip; Flex Ltd.; Sony; Bose; Hadrian Automation; Simbe Robotics; Gecko Robotics; Rendezvous Robotics; Keenfinity; Linxon; Arista Networks; Brewer; Ursa Major; Technology Service Corporation;
Tessera; Aperture; mossrobotics; Radiance Technologies; Expedition Technology; Fermilab; TCOM; Key Tech""")
_curate("Telecom & networking", "Grande; Zayo; Arista Networks; Consolidated Communications; Frontier Communications")
_curate("Automotive & mobility", """Proterra; Divergent; Hendrick Motorsports; FORVIA Faurecia; Vitesco Technologies; Tesla""")
_curate("Aerospace & defense", """York Space Systems; Specter Aerospace; Acron Aviation; General Dynamics Ordnance and Tactical Systems; PHI Aviation; Astroforge; The Exploration Company; Hexcel; Dark Wolf Solutions;
Corvid Technologies; SRC, Inc; Harris; Areté Associates; Lockheed""")
_curate("Media & games", """Fussball Club Cincinnati; Cornerstone / The FADER; Grammy; Griffin Media; Western New York Public Broadcasting; Playfly Sports; Hook Music; CEC Entertainment; CYLNDR Studios; Doing Things Media;
The Bulwark; McGraw Hill; Harry N. Abrams; Kids in the Game; Elite Sports Clubs; Army West Point Athletic Association; USGA; Quad; RR Donnelley; Direct Agents; Show!; The Verse; Turning Point Action""")
_curate("Consumer goods", """Newell Brands; Ferrero; Revelyst; Knitwell; StageRight and Rogers Athletics; Hamilton; Avon Protection""")
_curate("Hospitality & travel", """HEI Hotels; Reynolds Lake Oconee; Royal Caribbean Cruises; Groot Hospitality; Zachry Hospitality; PM Hotel Group; DRIFTWOOD HOSPITALITY MANAGEMENT; Destination Geneva National; Twiddy & Company; Equinox""")
_curate("Engineering & construction", """Morrison-Maierle; Hazen and Sawyer; Beck Group; SMRT; KPF; DLR Group; Hoffman Construction; raSmith; Moffatt & Nichol; CannonDesign; EMBREY; Hungerford; Hillis-Carnes; Baxter and Woodman;
Matrix Design Group; DGL Consulting Engineers; RETTEW; Shive Hattery; Lockwood Andrews & Newnam; Timmons Group; Engineering Economics; Wiss, Janney, Elstner Associates; Design West Engineering; Collins Engineers;
Construction Management & Builders; JRM Construction Management; EMA Engineering & Consulting; Felsburg Holt & Ullevig; Civil Science; Clayco; ESP Associates; Wendel; Duininck Companies; Loenbro; Comfort Systems USA;
United Contractor Services; Brooks Construction Company; Nexus Engineering Group; Kennedy/Jenks Consulting; IntegraFEC; Sanborn, Head & Associates; Bohler; Waterfront Restoration; Sustainable Comfort""")
_curate("Real estate", """Article Student Living; American Homes 4 Rent; Colliers; Jones Lang LaSalle; Cardinal Group; Grubb Properties; NorthPoint Development; AH Realty Trust; Safe Harbor Marinas; Safe Harbor""")
_curate("Logistics & transportation", """MSI Express; Allen Lund Company; Expeditors; Trinity Logistics; R. J. Corman Railroad Group; United Parcel Service; Dallas Fort Worth International Airport; Virginia Port Authority""")
_curate("Consulting & professional services", """Partners In Excellence; BGM Group; Secretariat; AlphaSights; Kroll; The Brattle Group; EisnerAmper; Connelly Partners; PKF O’Connor Davies; Kreischer Miller; Moore Colson; Frazier & Deeter; Williams-Keepers;
Armanino; The Caton Companies; Owen Ames Kimball; Thorson Baker & Associates; ESRhealthcare and EXEC STAFF REC; recruitics; Info Resume Edge; Vets Hired; Military, Veterans and Diverse Job; ACT Group; Shee Atika Government Services;
Risepoint; CCK Strategies; PR Consulting Internships; Ad hoc Research; Stand Out For Good; Estat Actuation; Applied Optimization; DMA; National Information Solutions Cooperative; Equity Methods; Agency Eight; Mission Support""")
_curate("Government & nonprofit", """Boys & Girls Clubs; Research Foundation of CUNY; Connecticut Housing Finance Authority; Maria Mitchell Association; Colonial Williamsburg Foundation; Lutheran Church Extension Fund; Goodwill; Autism Speaks;
Autism; County of Berks; Hamilton County, Ohio; State of Illinois; State of Rhode Island; Thomas Jefferson Foundation; Honolulu Museum of Art; John Michael Kohler Arts Center; United Nations Foundation; Child Mind Institute;
Commonpoint; Museum of Modern Art; Our National Conversation; Jack Kent Cooke Foundation; Americans For The Arts; The Aspen Institute; International Institute of New England; Foundation for Defense of Democracies;
Helpline Center; Casa de la Familia; Wedgwood Christian Services; SCO Family of Services; Tyndale House Ministries; Texas Farm Bureau; Carolina Waterfowl Rescue; City of Charlotte; City of Lenexa; Christ Church of Oak Brook;
Stand Out for Good; ASU Enterprise Partners; EdTrust; The Education Trust; Idaho National Laboratory; Judson Center; Unbound Now; Dynamic Active; USGA; Kaleidoscope; United Methodist Communities; Army West Point""")
_curate("Education", """Lewis & Clark College; Mount St. Joseph University; Modoc Joint Unified School District; Norwalk Public Schools; University of North Dakota; East Carolina University; Menlo School;
Niles Township Community High School; Portsmouth School District; James Madison University; Gannon University; Duke University; University of Richmond; University of Cincinnati;
Stanford; DCSD; JCESC VLA""")

# --- block 5 ---
_curate("Software & internet", """Rubrik; Glynac AI; RouteOne; Netflix; Pinterest; Walmart Global Tech; Duolingo; CoStar Group; Appian Corporation; Cohesity; Crusoe; AppLovin; OneDigital Software; Scout AI; Rhoda AI; Warp; Wavestone;
InterDigital; StudyFetch; Syntax; Evertrue; Ibotta; UDig; Ipconfigure; TransPerfect; Silimate; Penlink; Dyverse; Raft; First Resonance; Brkthru; Guardify; Coranet; Juno; IEEE; Overlap; Nowadays; Yondu; Aptima; SurePoint""")
_curate("Fintech & payments", """Premium Merchant Funding; Chatham Financial; Cboe; CME Group; Globalmerchantservices; ORIX; Winklevoss Capital Management; Cboe Global Markets; Veterans United Home Loans""")
_curate("Banking & asset management", """Sculptor; Fidelity Bank; OneMain Financial; OHM Advisors; BANK IOWA; Simmons Bank; UMB Banks; American Fidelity; Financial Technology Partners; Unison Risk Advisors; Guaranty Bank; BNY; BMO;
Advisors Excel; University Growth Fund; Ixonia Bank; Compeer Financial; Impact Advisors; United Wholesale Mortgage; Capstone; Solomon Partners; Stockbridge; Compeer; Cohen & Co Advisory; First South Farm Credit; AgSouth Farm Credit;
Ryan Specialty""")
_curate("Insurance", """Erie Insurance; Humana; Oscar Health; JURS INSURANCE AND FINANCIAL SERVICES; Sompo International Holdings; Utica National Insurance Group; National Life Group; RLI Corp; CSAA Insurance Group; Tokio Marine North America Services;
American Fidelity Assurance; WoodmenLife; Centene; Marsh McLennan; Liberty Mutual Insurance; QBE; Tower Hill Insurance Group; American National Insurance; Heffernan Insurance Brokers; Higginbotham; Hylant; Core Specialty; Reliance Matrix;
Jencap; Foundation Risk Partners; Society Insurance; Cheiron; Hantz Group; WPS Health Solutions; Jencap""")
_curate("Healthcare & hospitals", """PCI Pharma Services; Children's Wisconsin; Davis Behavioral Health; ThedaCare; University Hospitals; Dallas County Hospital District; CommonSpirit Health; Encompass Health; Agiliti;
Memorial Sloan Kettering Cancer Center; Singing River Health System; Silna Health; Endeavor Health; Broward Health; Beth Israel Lahey Health; Memorial Hospital at Gulfport; Rogers Behavioral Health; Bowen Health; Lifepoint Health;
Neuropath Healthcare Solutions; Nexus Family Healing; TotalBond Veterinary Hospitals; Noah's Animal Hospitals; St. Luke's University Health Network; MAHEC; Medical Associates; ScriptChain Health; CHILDRENS GUILD; North Canyon Medical Center""")
_curate("Biotech & pharma", """Revolution Medicines; Panther Life Sciences; Alcon; ICL Group""")
_curate("Medical devices", """Medtronic; United Imaging North America; Midmark Corporation; Alcon; Merz; Merz North America; Medline""")
_curate("Semiconductors & hardware", """CTS Corporation; Renesas Electronics; Ambiq; Amperesand; Kearfott Corporation; Frontgrade; Samsung; Mesh Optical Technologies; Sensata; Guardian RF; Crabi Robotics; Gritt Robotics; Anyware Robotics;
RoboForce; Rugged Robotics; Punch Through Design; Aeyesafe; Hadrian; Haast Autonomous; Rilla; Cobham; Nex; Silicon Labs""")
_curate("Automotive & mobility", """Volvo Group; Bridgestone; Avis Budget; Subaru of Indiana Automotive; DriveTime Family of Brands; Speedway Motorsports; Kawasaki Motors Manufacturing; CIT Trucks; Baxter Auto Group; Faraday Future; Daikin Applied Auto;
FEV North America; North American Lighting; Forvia; Arndt Automobile; Indie Campers; Polaris""")
_curate("Aerospace & defense", """Cowboy Space Corp.; CUBRC; Verus Aerospace; Redwire Space; SAIC; Two Six Technologies; Stratolaunch; Fairbanks Morse Defense; United Launch Alliance; DZYNE Technologies; Western Aircraft; Dynamic Aviation;
Philly Shipyard; PteroDynamics; Analytical Mechanics Associates; Systems Engineering Inc; Lunar; ATA Engineering; Mars Science Laboratory""")
_curate("Energy & utilities", """Power the World; Vistra; Enel; ConocoPhillips; Precision Drilling Corporation; Phillips 66; East Point Energy; Centrus Energy; Mewbourne Oil; Canadian Solar; Wind Energy Transmission Texas; Chesapeake Utilities;
Ergon; Ameresco; Type One Energy; Westwin; Tallgrass; Aalo Atomics; Thea Energy; AltaGas; Otter Tail Corporation; Blue Energy; ChampionX; Wärtsilä; Johnson Electric; Muscatine Power and Water; Tarrant Regional Water District;
SERC Reliability; VELCO; Geronimo Power; Lighthouse Electric; Royal Electric; Power Construction""")
_curate("Industrial & manufacturing", """CF Industries; Barnes Group; Ipsen International; Rheem; Gensco; UFP Industries; Koppers; Webco Industries; Pentair; Johns Manville; Service Wire; Daikin; Crane NXT; Brady Corporation; Cannon Corp;
JOST International; Resurgent Industries; Sanders Industries Holdings; Mum Industries; Kenan Advantage Group; Metromont; ECI; GROB; AB SKF; Axalta; Huhtamaki; Columbia Pipe & Supply""")
_curate("Chemicals & materials", """Domtar Canada; Refresco Industrial; Gerdau Ameristeel; McWane; Doe Run; Barrick Mining Corporation; SSAB; Worthington Steel; Allied Mineral Products; Wisconsin Aluminum Foundry; Westlake; ICL; Metal Technologies;
GEON Performance Solutions""")
_curate("Food & agriculture", """Ardent Mills; Sargento; Richardson International; Johnsonville; Tree Top; Tillamook County Creamery Association; Sara Lee Frozen Bakery; Mar-Jac Poultry; Pacific Seafood; Wayne-Sanderson Farms; Summit Agricultural Group;
Farmers Coop Society; Premier AG Co-Op; Key Cooperative; Five Star Cooperative; Landmark Implement; W J Deutsch & Sons; Virginia Green; Land O'Lakes""")
_curate("Retail & e-commerce", """7-Eleven; Lowe’s; Staples Canada; ShopBack; BJ’s Wholesale Club; Hy-Vee; Hy-Vee (Midwestheritagecareers); Yami; Bunzl North America; selfpublishing.com; Atlas Free""")
_curate("Consumer goods", """DICK'S Sporting Goods; Ashley Furniture; NIKE; The Brand Guild; J&J; Hugo Boss; Clorox; Hasbro; Bucherer USA; Color Bar Hair Salon; Mars Wrigley""")
_curate("Hospitality & travel", """Four Seasons Hotels and Resorts; Lufthansa Group; Hilton; Hornblower; Caesars Entertainment; Pyramid Global Hospitality; Pyramid Management Group; Pine Hollow Club; Saucon Valley Country Club; ZooTampa at Lowry Park""")
_curate("Media & games", """Hachette Book Group; A.N. Publishing; Major League Baseball; PGA TOUR; Reach Records; League One Volleyball; Seattle Sounders; Detroit Lions; Magnet Media; Ascension Publishing Group; Streamable; Populous; AbelCine;
Atlanta Track Club; Epicosity; Advanced Entertainment Technologies; THE·TEAM; WITF; AbelCine Management""")
_curate("Logistics & transportation", """FedEx Freight; Neovia Logistics Services; First Student; CMA-CGM; Railpros; Premier Trailer Leasing; Mission Critical Group""")
_curate("Real estate", """Burkentine Real Estate Group; Cushman & Wakefield; AvalonBay; Harbor Group Management Company; Rose Companies; TCS Transwestern Commercial Services; CBRE Group""")
_curate("Engineering & construction", """Lionakis; Hooper Deforest; Mortenson; Anning-Johnson; J Benton Construction; Nobis Group; DMC Engineering; Passero Associates; Burgess & Niple; Houston Engineering; RDG Planning and Design; Woolpert;
Weston & Sampson; Thomas & Hutton; Jensen Hughes; Keeley Construction; Blach Construction; Smith Douglas Homes; Felix Construction; Batchelor & Kimball; CRW Engineering Group; Jasper Engine; Cottingham & Butler; Sample Supports;
Coffman Engineers; GeoEngineers; Janicki; Clarkson Construction; SEH; Hoar; Cumming Group; Merjent; Collier Construction; Burns Engineering; Widseth Smith Nolting; Mariani Enterprises; Higley Construction; McClure Engineering;
Banner Engineering; Barr Engineering; Skidmore, Owings & Merrill; M&S Engineering; Ramboll; Engelhart; Ruppert Landscape; Builders FirstSource; Tippmann Construction; DRB Homes; SHM Architects; S&ME; Systems Engineering""")
_curate("Consulting & professional services", """BWM Biltmore Workforce Management;  SAX LLP; Rundell Ernstberger Associates; Steel Partners; George J. Igel & Co.; Cohen & Co; Hawkins Ash CPAs; 3N Consulting; Charles River Associates;
Schneider Downs; HLB Gross Collins; Intertek Global; SGS; Bureau Veritas; Cottingham; Sax Advisory Group; Adams and Associates; Wagman; Early Talent & Internships; Internshiphub; Beyond Grad; Stewart Talent; DHD Consulting;
recruiterboom; Taskforce; Adjective & Co.; Plexus Groupe; The Dolins Group; Law Offices of Sabrina Li; Primordiant; Overhead Solutions Group; Pencor Services; ABA Support Services; HRG; Alpine Internships""")
_curate("Government & nonprofit", """Savannah River National Laboratory; State of Oklahoma; Family Service of Rhode Island; Phipps Conservatory; Shakopee Mdewakanton Sioux Community; Clean Water Action; National Women's Law Center; Northwest Regional ESD;
German American Chambers of Commerce; United Way of San Antonio; Batavia Park District; Humane World for Animals; Wisconsin Humane Society; Trinity Church; Veritas Church; NAFSA Association of International Educators; NYLAG;
Susan B. Anthony Pro-Life America; ACLU - Internships; Clinton Foundation; Philadelphia Museum of Art; Democratic Governors Association; Detroit Zoological Society; Appalachian Mountain Club; YMCA of the Rockies; Episcopal Community Services;
Good Shepherd Services; Ascendigo; AbilityFirst; Rescue Mission; Picket Fence Foundation; World Learning; Masonic Medical Research Laboratory; Peoria Park District; Greater Des Moines Partnership;  Goddard Riverside Community Center;
Axess Family Services; The Hoffman Agency; Just for Kids; JPL; Jackie Robinson Training Center; PIDC; CAMBA; YWCA Metropolitan Chicago; Tanager Place; The YouthVantage Alliance; Atalanta; Rincon Family Services; MCHS Family of Services;
OhioGuidestone; National Center for Urban Solutions; Dry Creek Joint Elementary; Harlingen CISD; Waco ISD; Plano ISD; Bureau Veritas UK""")
_curate("Education", """Arizona State University; Penn State University; The University of Nebraska Foundation; East Texas A&M University; Colorado State University; Lorain County Community College; Granite School District;
Sun Prairie Area School District; Peoria Unified School District; Swarthmore College; University of Kentucky; Great River Learning; University of Arkansas System Division of Agriculture; Excel Academy Charter Schools;
Gwinnett County Public Schools; Open Sky Education; Ivy Tech; Studyfetch""")

# --- block 6 ---
_curate("Banking & asset management", "PIMCO; UBS; Invesco; AllianceBernstein; Sallie Mae; Muriel Siebert & Co; Ladder Capital; Truist; Regions; KeyBank; Fifth Third; Capital One; American Express; Charles Schwab")
_curate("Insurance", "Thrivent; Markel; AIG (PrivateJobPostings); AIG; Willis Towers Watson; Chubb; Nationwide; GuideWell; CDPHP; BlueCross BlueShield of South Carolina; SECURA; Aflac; Allstate; State Farm; MetLife; Prudential; Principal Financial")
_curate("Fintech & payments", "The Options Clearing Corporation; SitusAMC; Bloomberg Industry Group")
_curate("Real estate", "Newmark; The RMR Group; Wells Real Estate; Brookfield Properties; Kennedy Wilson")
_curate("Software & internet", "Atlassian; Braze; Vertex Inc.; OpusClip; Rubrik Job Board; IDEMIA North America; Scalefree International; Cypherpunk; TD SYNNEX; SYNNEX; Insight; Google; Alphabet; Oracle; Intuit; Workday; Uber; Lyft; Airbnb; Spotify; Stripe Software")
_curate("Telecom & networking", "Cisco; Juniper Networks; Ciena; CommScope; Viasat")
_curate("Semiconductors & hardware", "Coherent Corp. US; TETRAMEM; Raycap; Sanhua International; Delsys; Kimball International; Garmin; Logitech; Dell Technologies; Dell")
_curate("Energy & utilities", "Exowatt; Electrified Thermal; Shell; UGI Corporation; WM; Reworld; Enerflex Ltd; TGS ASA; POWERX Edge; Blattner Company; Duke Energy; Southern Company; Xcel Energy; Exelon; Sempra; PG&E")
_curate("Automotive & mobility", "Kodiak; Woven by Toyota; Ford Motor Company; Ford; Toyota; Rivian; Waymo; Cruise; Aurora Innovation; Ultium")
_curate("Consumer goods", "Callaway; Eight Sleep; Lands’ End; Abercrombie & Fitch Co.; H&M Company; Spirit Halloween; Spencer's and Spirit Halloween; Naples Soap Company; Anchor Home")
_curate("Retail & e-commerce", "Circle K; Albertsons Companies; Menards; Kroger; Lands' End; Abercrombie & Fitch; H&M; Gulf Distributing Holdings Company; Rexel; Graybar; Bunzl; Costco; Home Depot; Best Buy")
_curate("Healthcare & hospitals", "DaVita; Optum; Geisinger; Providence; SportsMed Physical Therapy; Planned Parenthood North Central States; Childhelp; HealthSouth")
_curate("Medical devices", "Teleflex Incorporated; Coloplast; Merz Aesthetics; Stryker; Medtronic")
_curate("Biotech & pharma", "Streck; Novonesis; Bayer; Pfizer; Eli Lilly; Johnson & Johnson; Merck")
_curate("Chemicals & materials", "Syensqo; Boise Cascade; Greif; ROCKWOOL Group; Cemex; Carboline; Westervelt; Heraeus infosystems; Martin Marietta; Refresco Chem; KGHM International; Anglogold Ashanti; CalPortland; Teck")
_curate("Industrial & manufacturing", "Donaldson; Federal Signal; Hog Slat; ANDRITZ; Yancey Bros; The Heico Companies; Danfoss; Carrier Global; Daikin Applied; Wärtsilä; Liebherr-International; HARTING Stiftung; Etnyre International; Hyster; Taylor Corporation; Acorn Product Development; Streck Industrial; Gradiant; Realityworks; Hatzel & Buehler")
_curate("Aerospace & defense", "Chromalloy; Boeing (INTERN); Boeing; Nightwing; Southwest Research; Raytheon; Spirit AeroSystems; Aerojet Rocketdyne; Relativity Space; SpaceX; Varda; Rocket Lab")
_curate("Logistics & transportation", "Amtrak; Allegiant; Southwest Airlines; Delta Air Lines; United Airlines; American Airlines; JetBlue; Maersk; XPO; Ryder")
_curate("Hospitality & travel", "Skytop Lodge Corporation; Kerzner International; Outrigger; Four Seasons; Erin Hills Golf Course; Walt Disney Parks; Wyndham; Marriott International; Hilton Grand Vacations; Delaware North")
_curate("Media & games", "Baltimore Ravens; Texas Rangers; Charlotte FC; Crystal Dynamics; The New York Times; Encyclopaedia Britannica; Electronic Arts; Activision; Take-Two; Epic Games; Roblox; Warner Bros. Discovery; Paramount; Netflix")
_curate("Food & agriculture", "KWS Saat SE; HP Hood; Hilmar Cheese Company; Bell & Evans; Wisconsin Cheese; Andersons, Inc; Central United Cooperative; Kroger Foods; Wisconsin Cheese Group; Land O Lakes; Hormel; Kellogg; General Mills; PepsiCo; Coca-Cola; Kraft Heinz; Conagra")
_curate("Engineering & construction", "Baker Concrete; The Christman Company; Southland Holdings; Leo A Daly; Steinberg Hart; LS3P; Toole Design Group; V3 Companies; MWH Constructors; bfweng; Baranko Companies; Enerfab; McKenney's; Salas O'Brien; Bell Structural; CDM Service Group; Hively; Slayden; Bayer & Becker; LANGE; Goley Companies; OneFourTwo Design Group; Planate Management Group; Essex Brownell; Whitley Construction; R.E. Mason; SitelogIQ; Doswell Operating Group; Interstates; Veit; Brandt Holdings; HEARD MCELROY & VESTAL")
_curate("Consulting & professional services", "ICF; Berkeley Research Group; Joele Frank; Whitley Penn; Actalent; Integr8staff; Wpromote; Prophet; Profound Research; TÜV SÜD; Aptive; CLA; CLA (CliftonLarsonAllen); Capstone Research Corporation; Mercer; McKinsey; Bain & Company; BCG; Deloitte; PwC; EY; KPMG; Accenture; Idea Peddler; Best Impressions; Clear Visions; Syblon Reid; Bernard Group; Integr8; GBQ Holdings; PBK; Hunt; Chimes Consulting")
_curate("Government & nonprofit", "HUD; DOC; Chimes; Milken Institute; Pheasants Forever; Archdiocese of St. Louis; BIG BROTHERS BIG SISTERS; The National World War II Museum; New York Botanical Garden; South Carolina Aquarium; Community Impact; Sabathani Community Center; JCC Greater Boston; NSF NCAR; Texas HHSC, Texas DSHS; TAMUS; The Centers for Families and Children; Spectrum San Diego; Twelve NYC; Access: Supports for Living; RISE GROUP; Soccer Shots; Goodwill; D1 Training; DRIVE NASHVILLE; The Michaels Organization")
_curate("Education", "Strayer; Kira Learning; Lange Education")

# --- block 7 ---
_curate("Quant & trading", "IMC; IMC Trading; InfiniteQuant; Group One Trading; XR Trading; Kershner Trading Group; Gelber Group; Teza Technologies; Graham Capital Management; TransMarket Group; Five Rings LLC - Careers; Cumberland DRW")
_curate("Consulting & professional services", "Encore; Encoreglobal; Together Group; Firestorm; High Lantern Group; Propio; moss-inc; Sterling (sterling.com); POOLHOUSE; Sterling Check")
_curate("Industrial & manufacturing", "ETC; SPX FLOW; Etc Lighting")
_curate("Media & games", "Duetti")
_curate("Software & internet", "GFT")
_curate("Engineering & construction", "Stratus Team; LotusWorks; Citadel Masonry; TowerPinkster")
_curate("Healthcare & hospitals", "Aldersly")
_curate("Chemicals & materials", "Cemex Central")
_curate("Consumer goods", "Terranova; Wolverine Worldwide")
_curate("Aerospace & defense", "Reflect Orbital; SIG SAUER; SIG SAUER Academy")
_curate("Banking & asset management", "Dimensional; UTIMCO; UVIMCO; Hightower")
_curate("Real estate", "Kimco; Kimco Realty")
_curate("Medical devices", "Heartflow")
_curate("Semiconductors & hardware", "Quantinuum")
_curate("Telecom & networking", "American Tower Global")
_curate("Food & agriculture", "G3 Enterprises")
_curate("Government & nonprofit", "Goodwill NYNJ; Omterra; Sealaska")

# --- block 8: well-known intern-hiring employers beyond those seen in the index ---
_curate("Software & internet", """Google; Alphabet; Oracle; Intuit; Workday; Uber; Lyft; Airbnb; Spotify; Dropbox; Slack; Zoom; Twilio; Datadog; Okta; Cloudflare; Databricks; OpenAI; Anthropic; Scale AI; Figma; Canva; Shopify; Atlassian; Autodesk;
ANSYS; Splunk; VMware; Broadcom Software; Red Hat; GitHub; GitLab; HashiCorp; Elastic; Confluent; Roblox Software; Epic Systems; Cerner; athenahealth; Palantir; Samsara; Toast; Squarespace; Wix; GoDaddy; Yelp; Reddit; Discord; Zillow;
Redfin; Indeed; LinkedIn; Glassdoor; Instacart; Grubhub; Etsy; eBay; Booking Holdings; Tripadvisor; SoFi Technologies Software; Vercel; Supabase; Rippling; Gusto; Deel; Asana; Monday.com; DocuSign; HubSpot; Zendesk; Qualtrics; Medallia;
Citrix; Cisco Systems Software; Akamai; Fastly; Verisign; Rapid7; Tenable; SentinelOne; Zscaler; Fortinet Software; Check Point; Dynatrace; New Relic; PagerDuty; Pure Storage Software; Nutanix; Teradata; MicroStrategy; Alteryx; Sumo Logic; Anduril Software; Waymo Software; Meta Platforms; Facebook; Instagram; WhatsApp; Microsoft Corporation; Amazon Web Services; AWS; YouTube; Apple Software; Epic Games Software""")
_curate("Semiconductors & hardware", """AMD; Advanced Micro Devices; Broadcom; Lam Research; Teradyne; Zebra Technologies; Amphenol; Cisco Hardware; Dell; Dell Technologies; Garmin; Logitech; GoPro; Sonos; Fitbit; Peloton Hardware; Roku; Xilinx; Altera; Lattice Semiconductor; Microchip Technology;
Monolithic Power Systems; Silicon Labs; Synaptics; Cypress; Maxim Integrated; Diodes Incorporated; Power Integrations; Rambus; SiTime; MaxLinear; Semtech; Allegro MicroSystems; Wolfspeed; GlobalWafers; Amkor; Onto Innovation; Cohu; Axcelis; Ultra Clean; Ichor;
MKS Instruments; Brooks Automation; Cerebras; Groq; SambaNova Systems; Ayar Labs; Rivos; SiFive; Esperanto; Mythic; Rain AI; Intel Corporation; Nvidia; Qualcomm Technologies; Texas Instruments Incorporated; Keysight; National Instruments; Tektronix; Fluke; Trimble Inc.;
Zebra; Honeywell Hardware; Flex; Sanmina; Benchmark Electronics; Celestica Inc.; Foxconn; Pegatron; Quanta; Canon USA; Canon; Nikon; Sony Electronics; Panasonic; LG Electronics; Samsung Electronics America; HP Inc.; Xerox; Lexmark; Pure Storage; NetApp Hardware; Western Digital Corporation;
Seagate; SanDisk; Kioxia; Micron Technology; Supermicro; Super Micro Computer; Arista; Juniper; Extreme Networks; Ubiquiti; Meta Reality Labs; Oculus; Magic Leap; Anduril Hardware; Tesla Optimus; iRobot; Skydio Hardware; Kodak; Bose Corporation; Harman""")
_curate("Quant & trading", """Citadel Securities; Optiver; Flow Traders; IMC Financial Markets; Akuna; Old Mission Capital; Belvedere; Chicago Trading Company; CTC; Wolverine Trading; Maven Securities; Headlands Technologies; Squarepoint; Man Group; Man AHL; Voloridge; Aquatic Capital; Cubist Systematic;
Millennium Management; D. E. Shaw & Co.; Renaissance; Hudson River; HRT; Jane Street Capital; Two Sigma Investments; Two Sigma Securities; Virtu; Tower Research; XTX; Radix; Quantlab; Quantbot; BlueCrest; Capula; Rokos; Hap Capital; Cohen & Steers""")
_curate("Banking & asset management", """Morgan Stanley; Bank of America; BofA Securities; Merrill; Merrill Lynch; Wells Fargo Securities; Deutsche Bank; Credit Suisse; BNP Paribas; Societe Generale; Natixis; Nomura; Macquarie; Jefferies; Evercore; Moelis; Houlihan Lokey; Lazard Freres; Perella Weinberg; Centerview; Guggenheim; PJT; Raymond James;
Stephens Inc.; William Blair & Company; Piper Sandler & Co.; Cowen; TD Cowen; Oppenheimer; Stifel; KeyBanc; Truist; Regions Bank; Fifth Third Bank; Huntington Bancshares; Citizens Bank; Ally Financial; Discover Financial; Synchrony Financial; Capital One Financial; American Express Company; Charles Schwab;
Fidelity Investments; Franklin Templeton; Principal Financial Group; Northern Trust; BNY Mellon; Bank of New York Mellon; State Street Corporation; Blackstone; Carlyle; Apollo Global Management; Ares Management; TPG; Warburg Pincus; General Atlantic; Bain Capital Ventures; Sequoia Capital; Andreessen Horowitz; a16z;
Insight Partners; Tiger Global; Coatue; Fortress Investment Group; Oaktree; Brookfield Asset Management; Federated Hermes; Dimensional Fund Advisors; Wellington Management; Capital Group; MFS; Putnam; BlackRock Inc.; Vanguard Group; PIMCO; Nuveen; TIAA; MassMutual Investment; New York Life Investments;
US Bank; U.S. Bank; PNC Financial; KeyCorp; Zions; First Citizens; Comerica; BOK Financial; Webster Bank; Frost Bank; Cullen/Frost; Pinnacle Financial; Synovus; Old National Bank; Associated Bank; BMO Harris; MUFG Americas; Mizuho; SMBC; Sumitomo Mitsui; HSBC; Standard Chartered; Barclays Capital; RBC Capital Markets; Scotiabank; BNP; Fannie Mae Bank; Freddie Mac; Federal Home Loan Bank; Farm Credit""")
_curate("Fintech & payments", """Stripe; PayPal; Affirm; Plaid; Ramp; Brex; Chime; Marqeta; Adyen; Fiserv; FIS; Fidelity National Information Services; Global Payments; Jack Henry; Mastercard; Coinbase; Ripple; Chainalysis; Bill.com; Navan; Expensify;
Toast Payments; Lending Club; Upstart; SoFi; Betterment; Wealthfront; Carta; AngelList; Addepar; Envestnet; SS&C; Broadridge; MSCI; Moody's; Morningstar; FactSet; Dun & Bradstreet; Equifax; Experian; Fair Isaac; FICO; Intercontinental Exchange; Nasdaq; Cboe Global; CME; LSEG; Refinitiv""")
_curate("Insurance", """State Farm; Allstate; MetLife; Prudential Financial; Lincoln Financial; Aflac Incorporated; Chubb Limited; AIG; Travelers Companies; Progressive; GEICO; USAA; Nationwide Mutual; Liberty Mutual; Farmers Insurance; American Family; Erie; Cincinnati Insurance; Berkley; W. R. Berkley; Markel Corporation;
Everest Re; RenaissanceRe; Swiss Re; Munich Re; Hannover Re; AXA; Aon; Gallagher; Arthur J. Gallagher; Marsh & McLennan; Willis Towers Watson; Lockton Companies; USI Insurance; Acrisure; AssuredPartners; BRP Group; Kemper; Mercury Insurance; Root Insurance; Lemonade; Oscar; Cigna; Aetna; Anthem; Elevance; Humana Inc.; Kaiser Foundation Health Plan; Blue Cross; BlueCross BlueShield; Highmark; Premera; Regence; Independence Blue Cross; Florida Blue; Horizon Blue Cross; Guardian Insurance; Mutual of Omaha; Northwestern Mutual; MassMutual; Pacific Life Insurance; Transamerica; Genworth; CNO Financial; Unum Group; Securian; Ameritas; Sammons; Athene; Brighthouse; Jackson National; Corebridge""")
_curate("Aerospace & defense", """Boeing Company; Raytheon Technologies; Raytheon; Pratt & Whitney; Collins Aerospace; General Dynamics; Electric Boat; Gulfstream; Bell Textron; Sikorsky; Spirit AeroSystems; Triumph Group; TransDigm; Moog Inc.; Woodward; Ball Aerospace; Maxar; BlackSky; Spire Global; Rocket Lab USA; Virgin Galactic; Relativity Space; ABL Space; Axiom Space; Northrop; Leidos Holdings; SAIC Inc.; ManTech; Booz Allen; BWX Technologies; Mercury Systems; Kratos; Parsons Corporation; V2X; KBR; Vectrus; Peraton; Perspecta; GDIT Inc.; Applied Signal; Applied Research Laboratories; Johns Hopkins Applied Physics Laboratory; APL; Sandia National Laboratories; Lawrence Livermore; Los Alamos National Laboratory; Aerojet; Anduril; Shield AI; Saronic; Hadrian Inc; Castelion; Hermeus; Joby Aviation; Archer Aviation; Zipline International; Ursa Major Technologies; Firefly; Stoke Space; Phantom Space""")
_curate("Automotive & mobility", """Ford Motor; Ford; Stellantis; Chrysler; Toyota Motor North America; Honda North America; Hyundai; Volkswagen; Mercedes-Benz USA; Volvo Cars; Polestar; Rivian Automotive; Lucid; Fisker; Nikola; Proterra Inc.; Navistar International; Daimler Truck; Cummins Inc.; Delphi; Aptiv PLC; Lear; Lear Corporation; Visteon; Dana; Tenneco; Autoliv; Continental Automotive; Bosch; ZF; Denso; Magna International; Gentherm; Garrett Motion; Goodyear; Bridgestone Americas; Michelin; Cooper Tire; AutoZone; O'Reilly Automotive; Advance Auto; Carvana; Vroom; KAR Auction; Cox Automotive; Enterprise Mobility; Hertz; Avis; Tesla Motors; Waymo; Cruise LLC; Motional; Nuro; Argo AI; Kodiak Robotics; TuSimple; Embark; Harley-Davidson; Polaris Inc.; BRP; Textron Specialized; Lordstown; Uber Freight""")
_curate("Energy & utilities", """Exxon Mobil; Chevron; ConocoPhillips Company; Occidental; Oxy; Marathon Oil; Valero; Phillips 66 Company; Halliburton; Schlumberger; Baker Hughes Company; NOV Inc.; Weatherford; Patterson-UTI; Helmerich & Payne; Chesapeake Energy; Devon Energy; EOG Resources; Diamondback; APA Corporation; Kinder Morgan; Williams Companies; Enterprise Products; Energy Transfer; Cheniere; Duke Energy; Southern Company; Dominion; NextEra; Exelon; Xcel Energy; American Electric Power; Entergy Corporation; DTE Energy; CMS Energy; Consumers Energy; WEC Energy; Ameren Corporation; PPL; PSEG; Con Edison; National Grid; Avangrid; Eversource Energy; FirstEnergy Corp.; Pacific Gas & Electric; PG&E; Southern California Edison; Edison International; San Diego Gas & Electric; Sempra; Puget Sound Energy; Portland General Electric; PacifiCorp; Berkshire Hathaway Energy; Idaho Power; Arizona Public Service; APS; Tucson Electric Power; NV Energy; CenterPoint; Oncor; AEP; Vistra Corp.; NRG Energy; Constellation Energy; Calpine; Talen Energy; Ørsted; Orsted; Vestas; Siemens Energy; GE Renewable; First Solar Inc.; SunPower; Sunrun; Enphase; SolarEdge; Tesla Energy; Fluence; Plug Power; Bloom; Fervo; Commonwealth Fusion; TAE Technologies; Helion; Oklo; NuScale; Centrus; Holtec; Bechtel; Tennessee Valley Authority; TVA; Bonneville Power; Bonneville Power Administration; Southern Company Gas; Atmos Energy; NiSource; Spire; ONE Gas Inc.; UGI; Southwest Gas; National Fuel; American Water; Essential Utilities; California Water; Waste Management; Republic Services; Stericycle; Covanta""")
_curate("Healthcare & hospitals", """HCA Healthcare; Tenet; Community Health Systems; Universal Health Services; Mayo; Cleveland Clinic; Johns Hopkins Medicine; Johns Hopkins Hospital; Mass General; Massachusetts General Hospital; Brigham and Women's; Duke Health; Emory Healthcare; Vanderbilt University Medical Center; Cedars-Sinai; UCSF Health; Stanford Health Care; NYU Langone; Mount Sinai; Montefiore; NewYork-Presbyterian; Penn Medicine; UPMC; Intermountain Health; Providence Health; Sutter Health; Kaiser; Ascension Health; CommonSpirit; Dignity Health; Trinity Health; Advocate Aurora; Atrium Health; Novant Health; Prisma Health; Baylor Scott & White; Methodist Hospital; Houston Methodist; Memorial Hermann; MD Anderson; St. Jude Children's Research Hospital; Nemours; Boston Children's; Texas Children's; Cincinnati Children's; Seattle Children's; Rady Children's; Lurie Children's; Mercy Health; SSM; OSF HealthCare; Banner Health; HonorHealth; Intermountain; Sanford Health; Essentia Health; Allina Health; HealthPartners; Fairview; Aurora Health; Bon Secours; Sentara; Inova; MedStar; LifeBridge; ChristianaCare; Hackensack Meridian; RWJBarnabas; Northwell; Yale New Haven; Hartford HealthCare; Lifespan; Maine Medical; Dartmouth Health; Geisinger Health; Ochsner; Baptist Memorial; AdventHealth; Orlando Health; Baptist Health South Florida; Jackson Health; Tampa General; Moffitt; Davita; Fresenius Medical Care; LabCorp; Quest; Teladoc; One Medical; Optum Health; CVS Health Corporation; Walgreens Boots Alliance; Rite Aid; Concentra; US Oncology; Select Medical; Encompass; Amedisys; LHC Group; Kindred; Genesis Healthcare; Brookdale; Sunrise Senior Living; ProMedica; Gundersen; Marshfield Clinic; Billings Clinic; Mid-America Health""")
_curate("Biotech & pharma", """Pfizer; Eli Lilly; Lilly; Johnson & Johnson; Merck; Novartis; Sanofi Pasteur; GSK Pharmaceuticals; Bayer; AstraZeneca Pharmaceuticals; Gilead; Gilead Sciences; Biogen Inc.; Regeneron; Moderna Inc.; Vertex; Alnylam; Incyte; BioNTech; CSL; CSL Behring; Novo Nordisk; Boehringer; Daiichi; Astellas; Eisai; Otsuka; Takeda Pharmaceuticals; UCB; Jazz Pharmaceuticals; Horizon Therapeutics; Seagen; BeiGene; Exelixis; Ionis; Sarepta; BridgeBio; Illumina; 10x Genomics; Pacific Biosciences; Twist Bioscience; Ginkgo Bioworks; Zymergen; Recursion; Schrodinger; AbCellera; Amgen Inc.; Genentech Inc.; Thermo Fisher Scientific Inc.; Danaher Corporation; Agilent; Waters Corporation; PerkinElmer; Revvity; Bio-Rad Laboratories; Bruker; Mettler Toledo; Avantor; Catalent Inc.; Lonza; Samsung Biologics; WuXi; Charles River; IQVIA; Syneos; PPD; ICON plc; Parexel; Medpace; Labcorp Drug Development; Fortrea; Elanco Animal Health; Zoetis Inc.; Idexx; Neogen Corporation; Organon; Viatris; Mylan; Teva Pharmaceuticals; Perrigo; Amneal; Hikma Pharmaceuticals; Dr. Reddy's; Sun Pharma; Cipla; Lupin; Aurobindo; Biocon; Bausch Health; Endo; Mallinckrodt""")
_curate("Medical devices", """Medtronic plc; Abbott Laboratories; Boston Scientific Corporation; Stryker Corporation; Zimmer; Baxter; Becton Dickinson; BD; Edwards Lifesciences; Intuitive Surgical; Dexcom; Insulet; Tandem Diabetes; ResMed; Philips Healthcare; GE HealthCare; GE Healthcare; Siemens Healthineers; Hologic Inc.; Teleflex; Cooper Companies; Align Technology; Dentsply Sirona; Smith & Nephew; Globus; NuVasive; Masimo; Penumbra; Shockwave; Abiomed; Integra LifeSciences; ICU Medical; Hill-Rom; Steris; Cardinal Health Medical; Owens & Minor; Henry Schein; Patterson; Varian; Accuray; iRhythm; Butterfly Network; Hyperfine; Outset Medical; Inari; Glaukos; STAAR Surgical; Alcon Laboratories; Bausch + Lomb; Johnson & Johnson MedTech; Ethicon; DePuy Synthes; Biosense Webster; Cochlear; Sonova; Demant; Ossur; Hanger; Invacare; Sunrise Medical; Medline Industries""")
_curate("Retail & e-commerce", """Walmart Inc.; Target Corporation; Costco Wholesale; Home Depot; The Home Depot; Lowe's Companies; Best Buy; Kohl's; Nordstrom; Dillard's; Macy's Inc.; Gap Inc.; Old Navy; Banana Republic; American Eagle; Urban Outfitters; TJ Maxx; Marshalls; Burlington Stores; Dollar Tree; Family Dollar; Five Below; Ulta Beauty; Sephora USA; Bath & Body Works; Victoria's Secret; Williams-Sonoma; Pottery Barn; RH; Wayfair; Overstock; IKEA; Bed Bath & Beyond; Container Store; Petco; PetSmart; Chewy; Tractor Supply; Dick's; Academy Sports; Scheels; REI; Bass Pro Shops; Cabela's; Gander; Sportsman's Warehouse; Dollar General Corporation; CVS; Walgreens; Rite Aid Corporation; Kroger Co.; Albertsons; Safeway; Publix; H-E-B; HEB; Meijer Inc.; Hy-Vee Inc.; Wegmans; Giant Eagle; Ahold; Stop & Shop; Food Lion; Trader Joe's; Whole Foods; Sprouts; Sam's Club; BJ's; Amazon.com; Amazon Robotics; Zappos; Etsy Inc.; Poshmark; ThredUp; Rent the Runway; Stitch Fix; Warby Parker; Casper; Carvana Co.; AutoZone Inc.; Genuine Parts; NAPA; Pep Boys; Lowes; Menards Inc.; Ace Hardware Corporation; True Value; Grainger; Fastenal; MSC Industrial; Applied Industrial; WESCO; Graybar Electric; Anixter; Core-Mark; McLane; Sysco Corporation; US Foods; Performance Food Group; Gordon Food; Fanatics; Foot Locker; Finish Line; Hibbett; Famous Footwear; DSW; Designer Brands; Shoe Carnival; Journeys; Guitar Center; GameStop; Barnes & Noble; Michaels Stores; Hobby Lobby; Party City; Spirit Halloween Stores; 7-Eleven Inc.; Circle K Stores; Wawa Inc.; QuikTrip; Love's Travel Stops; Buc-ee's""")
_curate("Consumer goods", """Procter & Gamble Company; Unilever; Colgate; Kimberly-Clark; Clorox Company; Church & Dwight; Estee Lauder Companies; Coty; L'Oreal; Revlon; Johnson & Johnson Consumer; Kenvue; Haleon; Reckitt; Henkel Consumer; SC Johnson; Energizer; Spectrum Brands; Newell; Hasbro Inc.; Mattel; LEGO; Funko; Nike Inc.; Adidas; Under Armour Inc.; Lululemon; VF Corporation; The North Face; Vans; Columbia Sportswear; Patagonia; Levi Strauss; Hanesbrands; PVH; Ralph Lauren; Tommy Hilfiger; Calvin Klein; Tapestry Inc.; Capri Holdings; Coach; Kate Spade; Fossil; Skechers; Crocs Inc.; Deckers; Wolverine World Wide; Steve Madden; Carter's; Gildan; Yeti; Traeger; Vista Outdoor; Smith & Wesson; Sturm Ruger; Whirlpool Corporation; Electrolux; iRobot Corporation; Dyson; SharkNinja Inc.; Keurig; Hamilton Beach Brands; Tempur Sealy; Sleep Number; Purple; Serta Simmons; La-Z-Boy; Ethan Allen; Steelcase; Herman Miller; Haworth Inc.; HNI; Kimball; Mohawk; Shaw Floors; Interface; Armstrong Flooring; Masco; Fortune Brands; Stanley Black; Snap-on; Techtronic; Milwaukee Tool; DeWalt; Black & Decker; Husqvarna; Scotts; Central Garden; Harley; Peloton Interactive; Garmin Consumer; Fitbit Inc.; Apple Consumer""")
_curate("Food & agriculture", """PepsiCo; Frito-Lay; Coca-Cola Company; Coca-Cola Consolidated; Keurig Dr Pepper Inc.; Monster Beverage; Celsius Holdings; Anheuser-Busch; Molson Coors; Constellation; Boston Beer; Diageo; Brown-Forman; Jim Beam; Kraft Heinz Company; General Mills Inc.; Kellogg Company; Kellanova; WK Kellogg; Post Holdings; Conagra Brands; Campbell Soup; J.M. Smucker; Hormel Foods; Tyson; Pilgrim's Pride; Sanderson Farms; Perdue; Smithfield; JBS USA; Cargill Inc.; ADM; Bunge Limited; Ingredion Incorporated; Land O'Lakes Inc.; Dairy Farmers; Schreiber; Leprino; Saputo Inc.; Dean Foods; Chobani LLC; Danone; Nestle USA; Mondelez; Hershey Company; Mars Inc.; Ferrara; Lindt; Tootsie Roll; Flowers Foods; Bimbo; Hostess; Sara Lee; McCormick; Lamb Weston Holdings; Simplot; Conagra; TreeHouse Foods; B&G Foods; Hain Celestial; Beyond Meat; Impossible Foods; Oatly; Deere & Company; John Deere; AGCO Corporation; CNH; Corteva; Syngenta; Nutrien; Mosaic; CF Industries Holdings; FMC; Bayer Crop Science; Scotts Miracle; Driscoll's; Dole; Fresh Del Monte; Chiquita; Sun-Maid; Wonderful; Blue Diamond; Ocean Spray Cranberries; Welch's; Sunkist; Gallo; Treasury Wine; Kendall-Jackson; Jackson Family Wines""")
_curate("Hospitality & travel", """Marriott International; Hilton Worldwide; Hyatt Hotels; Wyndham Hotels; Choice Hotels; IHG; Four Seasons Hotels; Loews Hotels; Host Hotels; MGM Resorts; Caesars; Wynn Resorts; Las Vegas Sands; Penn Entertainment; Boyd Gaming; Station Casinos; Seminole Hard Rock Hotel; Mohegan; Foxwoods; Royal Caribbean; Carnival Cruise Line; Norwegian Cruise Line; Disney Cruise; Walt Disney World; Universal Orlando; SeaWorld; Six Flags Entertainment; Cedar Fair; Herschend Family Entertainment; Vail Resorts; Aspen Skiing; Alterra Mountain; Booking.com; Expedia; Airbnb Hospitality; Vrbo; Sabre; Amadeus; Travelport; American Express Global Business Travel; Navan Travel; McDonald's; Starbucks; Chipotle; Yum! Brands; Taco Bell; KFC; Pizza Hut; Domino's; Papa John's; Wendy's; Burger King; Restaurant Brands; Subway; Panera; Dunkin'; Darden; Olive Garden; Texas Roadhouse; Brinker; Chili's; Cheesecake Factory; Bloomin' Brands; Outback; Cracker Barrel; Dine Brands; Applebee's; IHOP; Denny's; Waffle House; Chick-fil-A; Raising Cane's; Sonic; Jack in the Box; In-N-Out; Whataburger; Shake Shack; Sweetgreen; Compass Group USA; Aramark Corporation; Sodexo; Elior; Delaware North Companies; Levy Restaurants; Legends Hospitality; Centerplate; ClubCorp; Troon Golf; Invited; KemperSports; Life Time Group; Planet Fitness; Equinox Group; 24 Hour Fitness; LA Fitness; Orangetheory""")
_curate("Media & games", """Walt Disney; Disney; ESPN; ABC News; NBCUniversal Media; Comcast NBCUniversal; Peacock; Warner Bros.; Warner Bros. Discovery Inc.; HBO; CNN; Paramount Global; CBS; MTV; Viacom; Nickelodeon; Fox Entertainment; Fox News; Sony Pictures; Sony Interactive Entertainment; Lionsgate; AMC Networks; AMC Entertainment; Netflix Inc.; Hulu; Roku Media; Spotify Media; iHeart; Audacy; SiriusXM; Pandora; Live Nation Entertainment Inc.; Ticketmaster; AEG; Endeavor; WWE; TKO; UFC; NFL; NBA; MLB; NHL; MLS; NASCAR; PGA; USTA; NCAA; Electronic Arts Inc.; EA; Activision Blizzard; Blizzard; Take-Two Interactive; Rockstar Games; 2K; Ubisoft; Epic Games Inc.; Riot Games Inc.; Zynga; Niantic; Unity Technologies; Bungie; Naughty Dog; Treyarch; Bethesda; Supercell; Scopely; Playtika; Machine Zone; The New York Times Company; The Washington Post; Wall Street Journal; Dow Jones; News Corp; Gannett; Tribune Publishing; Lee Enterprises Inc.; McClatchy; Hearst Corporation; Conde Nast; Meredith; Dotdash Meredith; People Inc.; Penguin Random House; HarperCollins; Simon & Schuster; Hachette; Scholastic; McGraw-Hill Education; Cengage; Houghton Mifflin Harcourt; Thomson Reuters; Gartner Media; Telemundo; Nexstar Media; Sinclair Inc.; Gray Television; Tegna; Entercom; Townsquare; Cox Media Group; Charter Media; Omnicom Media; Interpublic; IPG; WPP; Publicis; Dentsu; Havas""")
_curate("Telecom & networking", """Verizon Communications; AT&T Inc.; T-Mobile US; Comcast Corporation; Charter Communications Inc.; Cox Communications; Altice; Optimum; Frontier; Lumen Technologies; CenturyLink; Windstream; Consolidated; Zayo Group; Crown Castle; American Tower; SBA Communications; DISH Network; EchoStar; Hughes; Viasat Inc.; Iridium Communications; Globalstar; Gogo; Ciena Corporation; Infinera; Nokia of America; Ericsson Inc.; Qualcomm; Motorola; Cisco; Juniper; Arista Networks Inc.; Ubiquiti Inc.; CommScope Holding; Corning Optical; Amphenol Communications; Lumentum Holdings; Coherent; II-VI; Viavi; Keysight Technologies; Spirent; Netscout; F5; A10; Palo Alto; Fortinet; Mitel; Avaya; RingCentral; 8x8; Vonage; Bandwidth Inc.; Twilio Inc.; Telnyx; Sinch; Lumos; Ziply; Brightspeed; Mediacom; WOW; Cable One; Sparklight; GCI; Alaska Communications; TDS; US Cellular; UScellular; Cellcom; Shentel; Southern Linc""")
_curate("Logistics & transportation", """United Parcel Service Inc.; FedEx Corporation; DHL; XPO; Ryder System; J.B. Hunt Transport; Schneider; Werner Enterprises Inc.; Knight-Swift; Landstar; Old Dominion; Saia; Estes; ABF Freight; ArcBest; TForce; Yellow; Penske; Penske Logistics; C.H. Robinson; Expeditors International; Hub Group; Echo Global; Coyote; GXO; NFI; Americold Logistics; Lineage; CEVA Logistics; Kuehne + Nagel; DB Schenker; Maersk Inc.; Hapag-Lloyd; Matson; Crowley; Kirby; Union Pacific; CSX; Norfolk Southern; BNSF Railway Company; Kansas City Southern; Canadian Pacific; CPKC; Amtrak National Railroad Passenger Corporation; Metra; NJ Transit; SEPTA; MTA; United Airlines Inc.; American Airlines Group; JetBlue Airways; Alaska Airlines; Spirit Airlines; Frontier Airlines; Hawaiian Airlines; SkyWest; Amazon Air; Kalitta; Greyhound; FlixBus; Lyft Inc.; Uber Technologies; Waymo LLC; Ports America; APM; SSA Marine; Port of Los Angeles; Port of Long Beach; Port Houston; Port of Virginia; Georgia Ports Authority; Metropolitan Atlanta Rapid Transit Authority; MARTA; Dallas Area Rapid Transit; DART; WMATA; Chicago Transit Authority; CTA""")
_curate("Chemicals & materials", """Dow Inc.; DuPont de Nemours; LyondellBasell; Eastman Chemical; Celanese; Huntsman; Albemarle; Livent; Arcadium; Ecolab Inc.; PPG; PPG Industries; Sherwin; RPM; Axalta Coating Systems; Air Products and Chemicals; Linde plc; Praxair; Olin; Westlake Chemical; Chemours; Trinseo; Kraton; Cabot Corporation; Ashland; Avantor Materials; Nucor; Steel Dynamics; Cleveland-Cliffs Inc.; United States Steel; Commercial Metals; Alcoa; Arconic Corporation; Kaiser Aluminum; Century Aluminum; Constellium; Novelis; Reliance Steel; Worthington; Carpenter; ATI; Haynes; Allegheny Technologies; Freeport-McMoRan; Newmont; Barrick; Southern Copper; Hecla; Coeur Mining; Peabody; Arch Resources; CONSOL; Alliance Resource; Cleveland Cliffs; Vulcan; Martin Marietta Materials Inc.; Eagle Materials; Summit Materials; US Concrete; CalPortland Company; Holcim; Lafarge; Cemex USA; Owens Corning; Johns Manville Corporation; CertainTeed; Saint-Gobain; USG; Knauf; Georgia-Pacific; Weyerhaeuser; Rayonier Advanced Materials; PotlatchDeltic; International Paper; WestRock; Graphic Packaging; Sealed Air; Amcor plc; Silgan; Sonoco Products; Greif Inc.; O-I Glass; Corning Incorporated; 3M Company; Avery; Trex; AZEK; UFP; Louisiana-Pacific; Boise; Norbord; West Fraser""")
_curate("Industrial & manufacturing", """General Electric; GE; GE Appliances; GE Aerospace Industrial; Emerson Electric; Honeywell International; Eaton Corporation; Parker Hannifin; Rockwell; Johnson Controls International; Carrier Global Corporation; Trane; Lennox; Otis; Schindler; Kone; Thyssenkrupp Elevator; Caterpillar Inc.; Deere; Cummins Engine; PACCAR Inc.; Navistar; Oshkosh; Terex Corporation; Manitowoc Company; Hyster-Yale Materials Handling; Crown Equipment; Toyota Material Handling; Raymond; Jungheinrich; KION; Komatsu; Hitachi Construction; Kubota; Yanmar; Briggs; Kohler Company; Generac Holdings; Cat Financial; Illinois Tool Works Inc.; Dover Corporation; Ingersoll Rand Inc.; Gardner Denver; Atlas Copco; Sandvik; Kennametal; Lincoln Electric Holdings; ESAB; Hypertherm; Nordson Corporation; Graco Inc.; IDEX; Xylem; Watts; Mueller; Flowserve Corporation; ITT; SPX FLOW; Crane Company; Curtiss-Wright Corporation; Moog; Woodward Inc.; Timken; Regal Rexnord Corporation; Gates; Donaldson Company; Parker Filtration; Hubbell Inc.; Thomas & Betts; ABB Inc.; Siemens; Schneider Electric; Legrand North America; nVent Electric; Atkore; Encore Wire; Southwire; General Cable; Belden; Amphenol Industrial; Sensata Technologies; Littelfuse; TE; Molex; Vishay Intertechnology; Rogers Corporation; Teledyne; Ametek Inc.; Roper; Fortive Corporation; Danaher Industrial; Mettler; Badger; Itron; Landis; Xylem Inc.; Zurn; Rheem Manufacturing; AO Smith; A. O. Smith; Bradford White; Lochinvar; Mestek; Daikin Industries; Mitsubishi Electric; Fujitsu General; Bosch Thermotechnology; Viessmann; Danfoss Inc.; Emerson Climate; Copeland; Hussmann; Hillphoenix; Whirlpool; Maytag; Electrolux Professional; Middleby; Welbilt; Manitowoc Foodservice; Hillenbrand; Milacron; JBT Corporation; Marel; GEA; Tetra Laval; Krones; Barry-Wehmiller Companies; Bobst""")
_curate("Engineering & construction", """Bechtel Corporation; Fluor Corporation; Jacobs Engineering; KBR Inc.; AECOM Technology; Kiewit Corporation; Peter Kiewit Sons; Granite Construction; Sundt; Walsh Construction; Turner; Skanska; Balfour Beatty US; Gilbane; Whiting-Turner; Clark Construction Group; Hensel Phelps Construction; DPR Construction; Swinerton; Webcor; McCarthy Building Companies; Mortenson Construction; JE Dunn; Barton Malow; Brasfield & Gorrie; Robins & Morton; Holder Construction; Hoar Construction; Choate; Rentenbach; Sellen; Hathaway Dinwiddie; Suffolk Construction; Consigli; Shawmut; Skanska USA; Tutor Perini; Austin Commercial; Hunt Construction Group; Lend Lease; Bovis; Structure Tone; STO Building Group; Plaza Construction; Related Companies; Tishman; Lendlease; Pulte Homes; Lennar Corporation; D.R. Horton Inc.; NVR; Toll Brothers; KB Home; Meritage; Taylor Morrison Home; Ashton Woods; Beazer; M/I Homes Inc.; Century Communities; Dream Finders; LGI Homes; Tri Pointe; Shea Homes; Brookfield Residential; Ryan Homes; Perkins&Will; Gensler; HOK; SmithGroup; HDR Inc.; HKS; Populous Group; Page Southerland Page; Stantec Inc.; Tetra Tech; Arcadis NV; Atkins; Mott MacDonald Group; Burns McDonnell; Black Veatch; Sargent Lundy; Burns & Mac; POWER Engineers; Kimley-Horn; Michael Baker; Parsons Brinckerhoff; Gannett Fleming; Greenman-Pedersen; GPI; Louis Berger; WSP USA; Dewberry; Pennoni; Bowman Consulting; Atwell; Gresham Smith Partners; Freese & Nichols; Halff; Carollo; Black & Veatch Holding; Brown and Caldwell Inc.; Garver LLC; Burgess Niple; HNTB Corporation; Wade Trim Associates; SSOE; Ghafari; Alfa Laval Engineering; Affiliated Engineers; Syska; Jaros Baum & Bolles; Thornton Tomasetti Inc.; Magnusson Klemencic; Walter P Moore; Arup; Buro Happold; Simpson Gumpertz; Intertek; Terracon Consultants; GeoEngineers Inc.; Kleinfelder; Langan; Haley Aldrich; Golder; Geosyntec; Woodard & Curran; Hazen; Jacobs Solutions; CH2M; Amentum Holdings""")
_curate("Real estate", """CBRE Group; Jones Lang; JLL; Cushman; Colliers International; Newmark Group; Marcus Millichap; Realogy; Anywhere Real Estate; Keller Williams; RE/MAX; eXp Realty; Redfin Corporation; Zillow Group; Opendoor; Offerpad; Prologis Inc.; Public Storage; Extra Space; AvalonBay Communities; Equity Residential; Essex Property; UDR; Camden Property; Invitation Homes; American Homes 4 Rent; Simon Property; Macerich; Brookfield Property; Boston Properties; BXP; Vornado; SL Green; Kilroy; Hudson Pacific; Digital Realty; Equinix; Iron Mountain; Realty Income; W. P. Carey; Welltower Inc.; Ventas; Healthpeak; Host Hotels & Resorts; Lamar; Trammell Crow; Lincoln Property; Greystar; Tishman Speyer; Rockefeller Group; Forest City; Brookfield; Starwood Capital; Blackstone Real Estate; Heitman; LaSalle; CBRE Investment Management; Cortland; Mill Creek; Bozzuto; Sares Regis; Wood Partners; Alliance Residential; Greystar Real Estate""")
_curate("Consulting & professional services", """McKinsey & Company; Bain; Boston Consulting Group; Oliver Wyman; Kearney; A.T. Kearney; LEK; L.E.K.; Strategy&; Roland Berger; Deloitte Consulting; PricewaterhouseCoopers; PwC US; Ernst & Young; EY-Parthenon; KPMG US; Grant Thornton; RSM; RSM US; BDO; Baker Tilly; CohnReznick; Crowe LLP; CBIZ; Marcum; Moss Adams; Plante & Moran; Cherry Bekaert; Dixon Hughes Goodman; FORVIS; Eide Bailly; Elliott Davis; Citrin Cooperman; Mazars; Withum; EisnerAmper LLP; Accenture Federal; Capgemini; Cognizant; Infosys; Wipro; TCS; Tata Consultancy; HCL; Tech Mahindra; Genpact; EXL; WNS; Slalom; Huron; Navigant; Guidehouse; FTI Consulting; Alvarez & Marsal; AlixPartners; Duff & Phelps; Kroll LLC; Protiviti Inc.; Ankura; Berkeley Research; Analysis Group; Cornerstone Research; Charles River Associates (CRA); Brattle; NERA; Compass Lexecon; Mercer; Willis Towers Watson Consulting; Aon Hewitt; Gallagher Benefit; Korn Ferry; Heidrick; Spencer Stuart; Russell Reynolds; Robert Half; ManpowerGroup; Manpower; Adecco; Randstad; Kelly Services; Kforce; TEKsystems; Insight Global; Aerotek; Allegis; Apex Systems; Volt; Hays; Robert Walters; Cooley LLP; Latham & Watkins; Kirkland & Ellis; Skadden; Sullivan & Cromwell; Davis Polk; Wachtell; Cravath; Jones Day; Baker McKenzie; DLA Piper; Gibson Dunn; Morgan Lewis; Sidley Austin; White & Case; Ropes & Gray; WilmerHale; Covington; Paul Weiss; Simpson Thacher; Cleary; Debevoise; Weil; Orrick; Fenwick; Wilson Sonsini; Gunderson; Venable; K&L Gates; Foley & Lardner; Holland & Knight; Greenberg Traurig; Akerman; Nelson Mullins; Troutman; Womble; McGuireWoods; Hunton; Williams Mullin; Ogilvy; Edelman; Weber Shandwick; FleishmanHillard; Burson; APCO; Ketchum; Golin; BCW; Havas PR; MullenLowe; Wunderman Thompson; VML; Droga5; R/GA; AKQA; Leo Burnett; BBDO; DDB; McCann; TBWA; Saatchi; 72andSunny; Wieden+Kennedy; Goodby; Martin Agency; Kantar; Ipsos; Westat; Mathematica; RTI International; NORC; Abt Associates; ICF International; Booz; Deloitte; Ernst""")

# --- block 9: corrections where two blocks disagree (the later entry wins) ---
_curate("Semiconductors & hardware", "Qualcomm; Sensata Technologies")
_curate("Automotive & mobility", "PACCAR; Navistar; Waymo")
_curate("Aerospace & defense", "Amentum; Curtiss-Wright; Woodward")
_curate("Industrial & manufacturing", "Cummins; Rehlko; Kalmar; AGCO; Hadrian; 3M")
_curate("Software & internet", "Uber; Lyft; Twilio; StudyFetch")
_curate("Insurance", "RGA; Hub International")
# </CURATED>


# ---------------------------------------------------------------------------------------------
# Runtime lookup
# ---------------------------------------------------------------------------------------------
_DB = None


def _db():
    global _DB
    if _DB is None:
        try:
            with open(DATA, encoding="utf-8") as f:
                _DB = json.load(f)
        except (OSError, ValueError):
            _DB = {"co": {}, "tk": {}, "dom": {}}
    return _DB


def _domain_key(domain):
    if not domain:
        return None
    d = re.sub(r"^(?:https?://)?(?:www\.)?", "", domain.strip().lower()).split("/")[0]
    return d or None


_PREFIX = {}


def curated_get(keys):
    """Exact match on any variant, else the longest curated key (>=14 chars) the name starts with (truncated names)."""
    for k in keys:
        if k in CURATED:
            return CURATED[k]
    if not _PREFIX:
        for ck, lab in CURATED.items():
            if len(ck) >= 14:
                _PREFIX.setdefault(ck[:14], []).append((ck, lab))
    best = None
    for k in keys:
        for ck, lab in _PREFIX.get(k[:14], ()):
            if k.startswith(ck) and (best is None or len(ck) > len(best[0])):
                best = (ck, lab)
    return best[1] if best else None


def _resolve(company, domain=None):
    """-> (label, ticker) without the stored table: curated, keyword rules, Other."""
    lab = curated_get(_variants(company))
    if lab:
        return lab, ""
    return keyword_label(company, domain) or OTHER, ""


def info(company, domain=None):
    """{"industry": str, "public": bool, "ticker": str}; unknown names give Other."""
    company = (company or "").strip()
    db = _db()
    for k in _variants(company) if company else []:
        lab = db["co"].get(k)
        if lab:
            tk = db["tk"].get(k, "")
            return {"industry": lab, "public": bool(tk), "ticker": tk}
    dk = _domain_key(domain)
    if dk and dk in db.get("dom", {}):
        return {"industry": db["dom"][dk], "public": False, "ticker": ""}
    lab = (curated_get(_variants(company)) if company else None) or (keyword_label(company, domain) if company or domain else None)
    return {"industry": lab or OTHER, "public": False, "ticker": ""}


def label(company, domain=None):
    return info(company, domain)["industry"]


# ---------------------------------------------------------------------------------------------
# Rebuild (network)
# ---------------------------------------------------------------------------------------------
def _get(url, ua=UA, tries=3, timeout=120):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": ua, "Accept-Encoding": "identity"})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return r.read()
        except Exception as e:
            if i == tries - 1:
                raise
            time.sleep(3 * (i + 1))


def _get_head(url, limit=120000, deadline=12):
    """First `limit` bytes of a page, giving up `deadline` seconds after the request starts (slow hosts must not stall a rebuild)."""
    t0 = time.time()
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Encoding": "identity"})
    out = b""
    with urllib.request.urlopen(req, timeout=6) as r:
        while len(out) < limit and time.time() - t0 < deadline:
            b = r.read(16384)
            if not b:
                break
            out += b
    return out


def _cache(path, url, ua=UA, refresh=False):
    if path and os.path.exists(path) and not refresh:
        with open(path, "rb") as f:
            return f.read()
    b = _get(url, ua)
    if path:
        with open(path, "wb") as f:
            f.write(b)
    return b


def sec_companies(cachedir):
    """norm name -> (ticker, cik). The first (largest) listing wins when several share a name."""
    try:
        raw = _cache(os.path.join(cachedir, "company_tickers.json") if cachedir else None,
                     "https://www.sec.gov/files/company_tickers.json", SEC_UA)
        rows = json.loads(raw).values()
    except Exception as e:
        print("SEC company_tickers.json unavailable:", e, file=sys.stderr)
        return {}
    out = {}
    for r in rows:
        k = norm_company(re.sub(r"\b(?:/[A-Z]{2,3}/?|/new/?|/de/?)$", "", r["title"], flags=re.I))
        if k and k not in out:
            out[k] = (r["ticker"], int(r["cik_str"]))
    return out


_SEC_CUT = re.compile(r"\s+(?:common|ordinary|class [a-z]\b|american depositary|depositary|preferred|warrants?|units?|rights?|notes?|series|shares?|subordinate|capital stock|limited partnership).*$|\s+-\s+.*$|\s+\d.*$", re.I)


def nasdaq_tickers(cachedir):
    """norm name -> ticker for every Nasdaq/NYSE/AMEX listed company (no ETFs, no test issues)."""
    out = {}
    for f, name_col, etf_col, test_col, sym_col in (("nasdaqlisted", 1, 6, 3, 0), ("otherlisted", 1, 4, 6, 0)):
        try:
            raw = _cache(os.path.join(cachedir, f + ".txt") if cachedir else None,
                         "https://www.nasdaqtrader.com/dynamic/SymDir/%s.txt" % f).decode("utf-8", "replace")
        except Exception as e:
            print("Nasdaq trader %s unavailable: %s" % (f, e), file=sys.stderr)
            continue
        for line in raw.splitlines()[1:]:
            c = line.split("|")
            if len(c) <= max(name_col, etf_col, test_col) or c[etf_col] == "Y" or c[test_col] == "Y":
                continue
            k = norm_company(_SEC_CUT.sub("", c[name_col]))
            if k and len(k) >= 3 and k not in out:
                out[k] = c[sym_col]
    return out


def sec_sic(cik, cachedir):
    path = os.path.join(cachedir, "sic", "%010d.json" % cik) if cachedir else None
    if path and os.path.exists(path):
        with open(path) as f:
            return json.load(f)
    time.sleep(0.2)
    try:
        j = json.loads(_get("https://data.sec.gov/submissions/CIK%010d.json" % cik, SEC_UA))
        v = {"sic": j.get("sic") or "", "desc": j.get("sicDescription") or "", "name": j.get("name") or ""}
    except Exception as e:
        print("SIC failed", cik, e, file=sys.stderr)
        return {}
    if path:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w") as f:
            json.dump(v, f)
    return v


def counts(meta, cachedir, names):
    """(company index -> posting rows, normalised name -> titles) from the published index."""
    raw = _cache(os.path.join(cachedir, "us-%s.json" % meta["stamp"]) if cachedir else None, RELEASE + "us-%s.json" % meta["stamp"])
    j = json.loads(raw)
    titles = collections.defaultdict(list)
    for i, t in zip(j["co"], j["t"]):
        v = _variants(names[i])
        if v:
            titles[v[0]].append(t)
    return collections.Counter(j["co"]), titles


def build_table(names, domains, sec=None, sic_of=None, tickers=None, titles=None, site_of=None):
    """Pure function: names/domains lists (aligned) -> (co table, ticker table, per-name source)."""
    sec = sec or {}
    tickers = tickers or {}
    co, tk, src = {}, {}, {}
    for name, dom in zip(names, domains):
        keys = _variants(name)
        if not keys:
            continue
        k = keys[0]
        if k in co:
            continue
        lab, how, tick = None, "", ""
        lab = curated_get(keys)
        how = "curated" if lab else ""
        tick = tickers.get(k, "")
        if k in sec:
            tick = sec[k][0]
            if lab is None and sic_of:
                s = sic_of(sec[k][1])
                if s and s.get("sic"):
                    l2 = sic_label(s["sic"])
                    if l2 and l2 != OTHER:
                        lab, how = l2, "sec"
        if lab is None:
            lab = keyword_label(name, dom)
            how = "keyword" if lab else "other"
            lab = lab or OTHER
        if lab == OTHER and site_of and dom:
            lab2 = site_label(site_of(dom))
            if lab2:
                lab, how = lab2, "site"
        if lab == OTHER and titles and titles.get(k):
            lab2 = title_label(titles[k])
            if lab2:
                lab, how = lab2, "title"
        co[k] = lab
        src[k] = how
        if tick:
            tk[k] = tick
        # variants map to the same label, so "X Early Career" and "X" agree
        for kk in keys[1:]:
            co.setdefault(kk, lab)
    return co, tk, src


def rebuild(cachedir="/tmp/industry-cache", out=DATA, refresh=False, sites=True):
    os.makedirs(cachedir, exist_ok=True)
    meta = json.loads(_cache(os.path.join(cachedir, "meta.json"), RELEASE + "meta.json", refresh=refresh))
    names, domains = meta["vocab"]["co"], meta.get("sites") or []
    domains = list(domains) + [None] * (len(names) - len(domains))
    sec = sec_companies(cachedir)
    tickers = nasdaq_tickers(cachedir)
    n_by, titles = counts(meta, cachedir, names)
    site_of = sites_cache = None
    if sites:
        # only employers the cheaper sources leave as Other need a request
        first = build_table(names, domains, sec, (lambda cik: sec_sic(cik, cachedir)) if sec else None, tickers, None)[0]
        todo = sorted({_domain_key(d) for n, d in zip(names, domains) if d and first.get((_variants(n) or [""])[0]) == OTHER} - {None})
        print("fetching %d home pages" % len(todo), file=sys.stderr)
        from concurrent.futures import ThreadPoolExecutor
        with ThreadPoolExecutor(16) as ex:
            texts = dict(zip(todo, ex.map(lambda d: fetch_site_text(d, cachedir), todo)))
        site_of = lambda d: texts.get(_domain_key(d), "") or fetch_site_text(d, cachedir)
    co, tk, src = build_table(names, domains, sec, (lambda cik: sec_sic(cik, cachedir)) if sec else None, tickers, titles, site_of)
    dom = {}
    for i, d in enumerate(domains):
        dk = _domain_key(d)
        if dk and names[i] and co.get((_variants(names[i]) or [""])[0]):
            dom.setdefault(dk, co[_variants(names[i])[0]])
    data = {"stamp": meta["stamp"], "labels": LABELS, "co": dict(sorted(co.items())), "tk": dict(sorted(tk.items())),
            "dom": dict(sorted((d, l) for d, l in dom.items() if l != OTHER))}
    with open(out, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    tot = collections.Counter()
    for i, c in n_by.items():
        k = (_variants(names[i]) or [""])[0]
        tot[co.get(k, OTHER)] += c
    print("employers:", len(co), "public:", len(tk), file=sys.stderr)
    for lab, c in tot.most_common():
        print("%6d %5.1f%%  %s" % (c, 100 * c / sum(tot.values()), lab), file=sys.stderr)
    return data, src


if __name__ == "__main__":
    if "--rebuild" in sys.argv:
        rebuild(refresh="--refresh" in sys.argv, sites="--no-sites" not in sys.argv)
    elif len(sys.argv) > 1:
        print(label(" ".join(sys.argv[1:])))
    else:
        print(__doc__)
