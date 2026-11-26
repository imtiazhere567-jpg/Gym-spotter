"""One-off: update the design mockups and docs to the New York demo. Run from the spotter/ folder."""
import json, re, glob, os

ROOT = ".."
names = json.load(open("scripts/us-names.json", encoding="utf8"))
names.update({"Gym Owner": "Gym Owner"})
first = {"Ali": "Alex", "Hina": "Emma", "Usman": "Ryan", "Sara": "Sarah", "Bilal": "Ben", "Kamran": "Kevin", "Zainab": "Zara",
         "Mehwish": "Megan", "Hassan": "Harry", "Usama": "Lucas", "Fatima": "Fiona", "Danish": "Daniel", "Rabia": "Ruby",
         "Hamza": "Henry", "Omar": "Oliver", "Maryam": "Mia", "Saad": "Sam", "Nadia": "Nora", "Imran": "Isaac", "Ayesha": "Amelia",
         "Faisal": "Frank", "Sana": "Sophia", "Junaid": "Jack"}
money = [("PKR 142,000", "$1,575"), ("PKR 127,000", "$1,800"), ("PKR 68,500", "$825"), ("PKR 36,500", "$435"), ("PKR 31,000", "$435"),
         ("PKR 19,500", "$225"), ("PKR 19,000", "$225"), ("PKR 48,000", "$600"), ("PKR 13,500", "$165"), ("PKR 5,000", "$60"),
         ("PKR 4,000", "$45"), ("PKR 1.42L", "$1,575"), ("PKR 142k", "$1,575"), ("PKR 1,42,000", "$1,575"),
         ("5,000 PKR", "$60"), ("13,500 PKR", "$165"), ("48,000 PKR", "$600"), ("4,000 PKR", "$45")]
other = [("Gulberg III, Lahore", "Atlantic Ave, Brooklyn, NY"), ("Gulberg, Lahore", "Brooklyn, New York"), ("Lahore", "Brooklyn"),
         ("Gulberg", "Brooklyn"), ("Asia/Karachi", "America/New_York"), ("Karachi", "New York"), ("JazzCash", "Apple Pay"),
         ("Easypaisa", "Google Pay"), ("currency PKR", "currency USD"), ("ali@spotter.demo", "alex@spotter.demo"),
         ("hina@spotter.demo", "emma@spotter.demo"), ("usman@spotter.demo", "ryan@spotter.demo"), ("usman@", "ryan@"),
         ("sara@", "sarah@"), ("bilal@", "ben@"), ("Pakistani", "local"), ("chicken karahi", "turkey wrap"), ("Chicken karahi", "Turkey wrap"),
         ("daal", "stir-fry"), ("Daal", "Stir-fry"), (" roti", " wrap")]

files = [os.path.join(ROOT, f) for f in ["PLAN.md", "BRAND.md", "moodboard.html", "brand-guidelines.html"]]
files += glob.glob(os.path.join(ROOT, "designs", "*.html")) + glob.glob(os.path.join(ROOT, "designs", "*.md"))
files += ["README.md", "BUILD-BRIEF.md"]

for f in files:
    s = open(f, encoding="utf8").read()
    for a, b in names.items():
        s = s.replace(a, b)
    for a, b in money + other:
        s = s.replace(a, b)
    for a, b in first.items():
        s = re.sub(rf"\b{a}\b", b, s)
    s = re.sub(r"\+92 ?3\d{2} ?\d{7}", "+1 (718) 555-0123", s)
    s = re.sub(r"\+923\d{9}", "+17185550123", s)
    s = s.replace("+92", "+1")
    open(f, "w", encoding="utf8").write(s)
    left = sorted(set(re.findall(r"PKR[^<\n]{0,14}|\bkg\b", s)))
    print(f, "| leftovers:", left[:6] if left else "none")
