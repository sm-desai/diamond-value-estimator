"""Make the invented sample sales. The numbers come from a made-up formula and a
fixed random seed. They are not taken from, or fitted to, any real sale."""
import csv, math, random, sys
from datetime import date, timedelta

rng = random.Random(4)
GRADES = ['IF', 'VVS1', 'VVS2', 'VS1', 'VS2', 'SI1', 'SI2', 'I1']
SHAPES = ['round'] * 6 + ['oval', 'oval', 'princess', 'cushion', 'emerald', 'pear', 'marquise', 'radiant']
out = csv.writer(sys.stdout, lineterminator='\n')
out.writerow(['sale_date', 'sold_price_usd', 'carat', 'shape', 'color', 'clarity', 'lab', 'source'])
for _ in range(120):
    carat = round(rng.uniform(0.3, 3.0), 2)
    shape, color, k, lab = rng.choice(SHAPES), rng.randrange(8), rng.randrange(8), rng.random() < 0.6
    price = 3000 * carat ** 1.7 * 0.92 ** color * 0.88 ** k * (1.1 if shape == 'round' else 1) * (1.2 if lab else 1)
    price *= math.exp(rng.gauss(0, 0.15))
    day = date(2024, 1, 1) + timedelta(days=rng.randrange(1000))
    out.writerow([day, round(price / 10) * 10, f'{carat:.2f}', shape, 'DEFGHIJK'[color], GRADES[k], 'GIA' if lab else '', 'Invented sample'])
