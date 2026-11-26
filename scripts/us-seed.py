"""One-off: convert seed.ts to the New York / USD demo (names, prices, phones, food, weights in lb)."""
import json

P = "src/db/seed.ts"
s = open(P, encoding="utf8").read()
names = json.load(open("scripts/us-names.json", encoding="utf8"))
for a, b in names.items():
    s = s.replace(a, b)

REP = [
    ('email: "ali@spotter.demo"', 'email: "alex@spotter.demo"'),
    ('email: "hina@spotter.demo"', 'email: "emma@spotter.demo"'),
    ("price: 5000 }", "price: 60 }"),
    ("price: 13500 }", "price: 165 }"),
    ("price: 48000 }", "price: 600 }"),
    ("price: 4000, isOnline", "price: 45, isOnline"),
    ('{ name: "Spotter Fitness", address: "Gulberg III, Lahore" }',
     '{ name: "Spotter Fitness", address: "Atlantic Ave, Brooklyn, NY", timezone: "America/New_York", currency: "USD" }'),
    ("let phoneN = 3001110000;\n  const phone = () => `+92${phoneN++}`;",
     "let phoneN = 7185550100;\n  const phone = () => `+1${phoneN++}`;"),
    ("`${t.key}@spotter.demo`", '`${t.name.split(" ")[0].toLowerCase()}@spotter.demo`'),
    ('"Oats with milk and 3 boiled eggs"', '"Oatmeal with milk and 3 eggs"'),
    ('"Grilled chicken with rice"', '"Grilled chicken with brown rice"'),
    ('"Banana, apple and a handful of nuts"', '"Banana, apple and a handful of almonds"'),
    ('"Chicken, rice and salad"', '"Salmon, sweet potato and salad"'),
    ('"Apple and 10 almonds"', '"Apple and a few almonds"'),
    ('"Daal, vegetables and one roti"', '"Baked salmon with roasted vegetables"'),
    ('"2 eggs, brown toast and tea without sugar"', '"Scrambled eggs, whole-grain toast and black coffee"'),
    ('"Chicken karahi with one roti"', '"Turkey and avocado wrap"'),
    ('"Fruit and a bowl of yogurt"', '"Fruit and Greek yogurt"'),
    ('"Daal, rice and salad"', '"Chicken stir-fry with rice"'),
    ('"Drink 3 litres of water. Keep dinner light and early."', '"Drink about 100 oz of water. Keep dinner light and early."'),
    ('"Drink 3–4 litres of water a day."', '"Drink 100–120 oz of water a day."'),
    ("[72.0, 71.4, 70.9, 70.1, 69.8, 69.4]", "[158.7, 157.4, 156.3, 154.5, 153.9, 153.0]"),
    ("[68.9, 68.5, 68.0, 67.6, 67.3, 66.9]", "[151.9, 151.0, 149.9, 149.0, 148.4, 147.5]"),
    ("[78.2]", "[172.4]"),
    ("[64.5, 64.1, 63.8]", "[142.2, 141.3, 140.7]"),
    ('"Down 2.6 kg in 5 weeks. Brilliant consistency, Hina!"', '"Down 5.7 lb in 5 weeks. Brilliant consistency, Emma!"'),
    ("Let's aim for 0.5 kg a week.", "Let's aim for 1 lb a week."),
    ('`Payment received ✅ PKR ${Number(p.amount).toLocaleString("en-US")}', '`Payment received ✅ $${Number(p.amount).toLocaleString("en-US")}'),
]
for a, b in REP:
    if a not in s:
        print("MISSING:", a[:70])
    s = s.replace(a, b)
open(P, "w", encoding="utf8").write(s)
print("done")
