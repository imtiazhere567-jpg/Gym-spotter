"""One-off: update the test scripts to the New York demo names."""
import json, re, glob

names = json.load(open("scripts/us-names.json", encoding="utf8"))
first = {a.split()[0]: b.split()[0] for a, b in names.items()}
first.update({"Usman": "Ryan", "Sara": "Sarah", "Bilal": "Ben"})  # trainers win over member "Bilal Ahmed"
emails = {"ali@": "alex@", "hina@": "emma@", "usman@": "ryan@", "sara@": "sarah@", "bilal@": "ben@"}

for f in glob.glob("scripts/*-check.ts"):
    s = open(f, encoding="utf8").read()
    for a, b in names.items():
        s = s.replace(a, b)
    for a, b in emails.items():
        s = s.replace(a, b)
    for a, b in first.items():
        s = re.sub(rf"\b{a}\b", b, s)
    s = s.replace('"usman"', '"ryan"').replace('"sara"', '"sarah"').replace('"bilal"', '"ben"')
    open(f, "w", encoding="utf8").write(s)
    print("updated", f)
