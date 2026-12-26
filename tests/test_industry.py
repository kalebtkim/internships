"""Employer industry labels: python3 tests/test_industry.py (no network)."""
import json
import os
import sys

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "pipeline"))
import industry as I  # noqa: E402

KNOWN = {
    "Jane Street": "Quant & trading",
    "Hudson River Trading": "Quant & trading",
    "NVIDIA": "Semiconductors & hardware",
    "JPMorgan Chase": "Banking & asset management",
    "Lockheed Martin": "Aerospace & defense",
    "Walmart": "Retail & e-commerce",
    "Mayo Clinic": "Healthcare & hospitals",
    "Tesla": "Automotive & mobility",
    "Pfizer": "Biotech & pharma",
    "State Farm": "Insurance",
    "Burns & McDonnell": "Engineering & construction",
    "Penn State": "Education",
    "State of North Carolina": "Government & nonprofit",
}


def test_known_employers():
    for name, want in KNOWN.items():
        assert I.label(name) == want, (name, I.label(name), want)


def test_unknown_is_other_not_error():
    for name in ("Zzyzx Quux Holdings", "", "   ", None, "12345", "!!!"):
        assert I.label(name) == "Other", name
    assert I.label("Zzyzx Quux Holdings", None) == "Other"


def test_every_label_is_in_taxonomy():
    db = json.load(open(I.DATA))
    assert set(db["co"].values()) <= set(I.LABELS)
    assert set(db["dom"].values()) <= set(I.LABELS)
    assert 22 <= len(I.LABELS) <= 28 and I.LABELS[-1] == "Other"
    assert all(v in I.LABELS for v in I.CURATED.values())


def test_name_noise_does_not_change_label():
    # career-site suffixes, legal forms, case, punctuation and curly apostrophes
    assert I.label("Astera Labs Early Career - North America 2027") == I.label("Astera Labs") == "Semiconductors & hardware"
    assert I.label("NVIDIA CORPORATION") == I.label("nvidia, inc.") == "Semiconductors & hardware"
    assert I.label("Aflac, Incorporated") == "Insurance"
    assert I.label("Lands’ End") == I.label("Lands' End") == "Retail & e-commerce"
    assert I.label("The Hartford") == "Insurance"


def test_keyword_rules_for_unseen_names():
    assert I.label("Prairie State Community Bank") == "Banking & asset management"
    assert I.label("Zenith Therapeutics") == "Biotech & pharma"
    assert I.label("Northgate Motors") == "Automotive & mobility"
    assert I.label("Lakeview Mutual Insurance Company") == "Insurance"
    assert I.label("Redwood Quantitative Trading") == "Quant & trading"
    assert I.label("Fairhaven Unified School District") == "Education"
    assert I.label("Harbor Point Hospital") == "Healthcare & hospitals"


def test_domain_fallback():
    assert I.label("Qwxz", "qwxz.edu") == "Education"
    assert I.label("Qwxz", "https://www.qwxz.gov/jobs") == "Government & nonprofit"
    assert I.label("Qwxz", "qwxzbank.com") == "Banking & asset management"
    assert I.label("Qwxz", "qwxz.com") == "Other"


def test_public_flag_and_ticker():
    n = I.info("NVIDIA")
    assert n["public"] is True and n["ticker"] == "NVDA", n
    j = I.info("Jane Street")
    assert j["public"] is False and j["ticker"] == "", j


def test_label_is_stable_and_pure():
    names = list(KNOWN) + ["Zzyzx Quux Holdings"]
    assert [I.label(n) for n in names] == [I.label(n) for n in names]


def test_curated_wins_over_sec_and_keywords():
    # "Microsoft" contains "micro" (hardware keyword) and a SIC of 7372 would say software; curated is Software
    co, tk, src = I.build_table(
        ["Microsoft", "Acme Therapeutics", "Quux Capital"], [None, None, None],
        sec={"quuxcapital": ("QUUX", 1), "microsoft": ("MSFT", 2)},
        sic_of=lambda cik: {"sic": "6211"} if cik == 1 else {"sic": "3674"})
    assert co["microsoft"] == "Software & internet" and src["microsoft"] == "curated"
    assert tk["microsoft"] == "MSFT"
    assert co["acmetherapeutics"] == "Biotech & pharma" and src["acmetherapeutics"] == "keyword"
    assert co["quuxcapital"] == "Banking & asset management" and src["quuxcapital"] == "sec"
    assert tk["quuxcapital"] == "QUUX"


def test_sec_sic_ranges():
    assert I.sic_label(3674) == "Semiconductors & hardware"
    assert I.sic_label("7372") == "Software & internet"
    assert I.sic_label(6021) == "Banking & asset management"
    assert I.sic_label(6311) == "Insurance"
    assert I.sic_label(2834) == "Biotech & pharma"
    assert I.sic_label(3711) == "Automotive & mobility"
    assert I.sic_label(4911) == "Energy & utilities"
    assert I.sic_label(6770) == "Other"  # blank-check shells say nothing about the business


def test_title_fallback_needs_a_clear_lead():
    assert I.title_label(["Nursing Intern", "Clinical Intern"]) == "Healthcare & hospitals"
    assert I.title_label(["Civil Engineering Intern"]) == "Engineering & construction"
    assert I.title_label(["Marketing Intern", "HR Intern"]) is None
    assert I.title_label(["Nursing Intern", "Civil Engineering Intern"]) is None


def test_site_text_classifier():
    assert I.site_label("Acme | Full-service civil engineering and architecture. Engineering firm and engineers") == "Engineering & construction"
    assert I.site_label("Welcome") is None
    assert I.site_label("Acme: software and hardware") is None  # tie
    assert I.site_label("") is None


if __name__ == "__main__":
    n = 0
    for k, f in sorted(globals().items()):
        if k.startswith("test_") and callable(f):
            f()
            n += 1
    print("ok: %d tests" % n)
