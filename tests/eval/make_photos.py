"""Makes the synthetic photo sets for the ILMU evaluation (proposal Section 14).

Handwriting-style fonts on lined paper, with tilt, blur and noise, so the vision model can be
measured before real pages exist. These are computer-made, not real handwriting: the score on
them is a floor check, and the pilot's real pages (with consent) are the true measure.

    python tests/eval/make_photos.py          (needs Pillow and the Windows handwriting fonts)

Writes tests/eval/photos/order-NN.jpg + orders.json and page-NN.jpg + pages.json.
Same seed, same photos and labels.
"""
import json
import os
import random
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "photos")
FONT_DIR = os.environ.get("FONT_DIR", r"C:\Windows\Fonts")
FONTS = ["Inkfree.ttf", "segoepr.ttf", "segoesc.ttf", "LHANDW.TTF", "comic.ttf"]

# Kedai runcit items with a usual unit price in sen.
CATALOGUE = [
    ("roti canai", 150), ("milo", 350), ("teh tarik", 220), ("kopi o", 180), ("nasi lemak", 300),
    ("roti gardenia", 450), ("telur", 50), ("gula", 290), ("beras 5kg", 1890), ("minyak masak", 1290),
    ("maggi", 120), ("susu pekat", 380), ("sardin", 650), ("sabun", 320), ("ubat gigi", 590),
    ("air kotak", 90), ("100plus", 260), ("tepung", 270), ("bawang", 400), ("cili", 300),
    ("kaya", 550), ("mentega", 790), ("keropok", 100), ("ais krim", 180), ("coklat", 250),
]
NAMES = ["Ali", "Mak Limah", "Ah Seng", "Raju", "Siti", "Kak Ros", "Uncle Lim", "Pak Hassan",
         "Mei Ling", "Kumar", "Cik Nab", "Zaini", "Lina", "Anan", "Hafiz", "Wani", "Boon", "Jason"]


def money(sen: int) -> str:
    return f"{sen // 100}.{sen % 100:02d}"


def paper(w: int, h: int, rng: random.Random, margin: bool) -> Image.Image:
    tone = rng.randint(238, 250)
    img = Image.new("RGB", (w, h), (tone, tone - 2, tone - 12))
    d = ImageDraw.Draw(img)
    for y in range(130, h, 62):
        d.line([(0, y), (w, y)], fill=(170, 195, 225), width=2)
    if margin:
        d.line([(95, 0), (95, h)], fill=(220, 120, 120), width=3)
    return img


def write_lines(img: Image.Image, lines: list[str], rng: random.Random, x0: int) -> None:
    d = ImageDraw.Draw(img)
    font_name = rng.choice(FONTS)
    ink = rng.choice([(25, 40, 120), (20, 20, 30), (40, 60, 150)])
    y = 82
    for line in lines:
        size = rng.randint(34, 42)
        font = ImageFont.truetype(os.path.join(FONT_DIR, font_name), size)
        d.text((x0 + rng.randint(-8, 14), y + rng.randint(-6, 4)), line, font=font, fill=ink)
        y += 62


def finish(img: Image.Image, rng: random.Random) -> Image.Image:
    img = img.rotate(rng.uniform(-3.5, 3.5), expand=True, fillcolor=(90, 80, 70), resample=Image.BICUBIC)
    img = img.filter(ImageFilter.GaussianBlur(rng.uniform(0.4, 1.1)))
    noise = Image.effect_noise(img.size, rng.uniform(8, 18)).convert("RGB")
    return Image.blend(img, noise, 0.06)


def order(n: int, rng: random.Random) -> dict:
    items = []
    for name, price in rng.sample(CATALOGUE, rng.randint(2, 5)):
        items.append({"name": name, "qty": rng.choice([1, 1, 2, 2, 3, 4]), "price_sen": price})
    style = n % 2  # 0: "2 x roti canai @ 1.50", 1: "roti canai x2 = 3.00"
    lines = [rng.choice(["Order", "Pesanan", "Tapau", "Order meja 3"])]
    for it in items:
        if style == 0:
            lines.append(f"{it['qty']} x {it['name']} @ {money(it['price_sen'])}")
        else:
            lines.append(f"{it['name']} x{it['qty']} = {money(it['qty'] * it['price_sen'])}")
    img = finish(write_lines_on(paper(1000, 130 + 62 * (len(lines) + 1), rng, False), lines, rng, 60), rng)
    total = sum(it["qty"] * it["price_sen"] for it in items)
    return {"img": img, "label": {"items": items, "total_sen": total, "style": "unit price" if style == 0 else "line total"}}


def write_lines_on(img, lines, rng, x0):
    write_lines(img, lines, rng, x0)
    return img


def page(n: int, rng: random.Random) -> dict:
    rows = []
    lines = []
    day = rng.randint(1, 20)
    for i in range(rng.randint(6, 9)):
        name = rng.choice(NAMES)
        picks = rng.sample(CATALOGUE, rng.randint(1, 2))
        amount = sum(p for _, p in picks) * rng.choice([1, 1, 2])
        item = " + ".join(nm for nm, _ in picks)
        paid = rng.random() < 0.2
        date = f"{day + i // 3}/11"
        rows.append({"customer": name, "item": item, "amount_sen": amount, "date_text": date, "paid": paid})
        lines.append(f"{date}  {name}  {item}  {money(amount)}" + ("  (bayar)" if paid else ""))
    img = finish(write_lines_on(paper(1550, 130 + 62 * (len(lines) + 1), rng, True), lines, rng, 110), rng)
    return {"img": img, "label": {"rows": rows}}


def main() -> None:
    if not os.path.isdir(FONT_DIR):
        sys.exit(f"Fonts not found in {FONT_DIR}; set FONT_DIR")
    os.makedirs(OUT, exist_ok=True)
    rng = random.Random(20261208)
    orders, pages = [], []
    for n in range(1, 23):
        o = order(n, rng)
        o["img"].save(os.path.join(OUT, f"order-{n:02d}.jpg"), quality=82)
        orders.append({"file": f"order-{n:02d}.jpg", **o["label"]})
    for n in range(1, 7):
        p = page(n, rng)
        p["img"].save(os.path.join(OUT, f"page-{n:02d}.jpg"), quality=82)
        pages.append({"file": f"page-{n:02d}.jpg", **p["label"]})
    about = "Synthetic: handwriting-style fonts on lined paper (tests/eval/make_photos.py). Made-up names and prices."
    with open(os.path.join(OUT, "orders.json"), "w", encoding="utf-8") as f:
        json.dump({"about": about, "orders": orders}, f, indent=2)
    with open(os.path.join(OUT, "pages.json"), "w", encoding="utf-8") as f:
        json.dump({"about": about, "pages": pages}, f, indent=2)
    print(f"{len(orders)} orders, {len(pages)} pages -> {OUT}")


if __name__ == "__main__":
    main()
