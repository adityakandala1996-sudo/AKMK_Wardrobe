// Pure helpers (no DOM), so they can be tested with node: node test.mjs
export const CATS = {
  him: ["Shirts", "T-shirts", "Jeans", "Pants", "Formal Pants", "Shoes", "Accessories"],
  her: ["Tops", "Kurtas", "Dresses", "Sarees", "Jeans", "Skirts & Trousers", "Shoes", "Accessories"],
};
export const OCCASIONS = ["Casual", "Office", "Party", "Formal", "Traditional"];

// Occasion is a preference: a slot falls back to any item of its category before it goes empty.
export function pickOutfit(items, person, occasion, rnd = Math.random) {
  const mine = items.filter(i => i.owner === person);
  const fits = i => !occasion || !(i.occasions && i.occasions.length) || i.occasions.includes(occasion);
  const pick = cats => {
    const pool = mine.filter(i => cats.includes(i.cat));
    const good = pool.filter(fits);
    const p = good.length ? good : pool;
    return p.length ? p[Math.floor(rnd() * p.length)] : null;
  };
  const pieces = [], missing = [];
  const add = (item, label) => item ? pieces.push(item) : missing.push(label);
  const dressy = occasion === "Office" || occasion === "Formal";

  if (person === "him") {
    const top = dressy ? (pick(["Shirts"]) || pick(["T-shirts"])) : pick(["Shirts", "T-shirts"]);
    add(top, "a shirt or T-shirt");
    let bottom;
    if (dressy) bottom = pick(["Formal Pants"]) || pick(["Pants", "Jeans"]);
    else if (top && top.cat === "T-shirts") bottom = pick(["Jeans", "Pants"]) || pick(["Formal Pants"]);
    else bottom = pick(["Jeans", "Pants", "Formal Pants"]);
    add(bottom, "jeans or pants");
  } else {
    const prefer = { Traditional: ["Sarees", "Kurtas"], Party: ["Dresses", "Sarees", "Tops"], Formal: ["Dresses", "Sarees", "Tops"], Office: ["Kurtas", "Tops", "Dresses"] }[occasion] || ["Tops", "Dresses", "Kurtas"];
    const base = pick(prefer) || pick(["Tops", "Kurtas", "Dresses", "Sarees"]);
    add(base, "a top, kurta, dress or saree");
    if (base && (base.cat === "Tops" || base.cat === "Kurtas")) add(pick(["Jeans", "Skirts & Trousers"]), "jeans, a skirt or trousers");
  }
  add(pick(["Shoes"]), "shoes");
  const acc = pick(["Accessories"]);
  if (acc) pieces.push(acc);
  return { pieces, missing };
}

// Bounding box of pixels with alpha above `min`, or null if none. data is RGBA.
export function alphaBox(data, w, h, min = 16) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (data[(y * w + x) * 4 + 3] > min) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

// Stretches brightness to a full range and lifts colour a little, like a product shot. Edits data in place.
export function polish(data, strength = 0.7, sat = 1.1) {
  const hist = new Uint32Array(256); let n = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 128) { hist[(data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000 | 0]++; n++; }
  if (!n) return data;
  const at = q => { let c = 0; for (let v = 0; v < 256; v++) { c += hist[v]; if (c >= q * n) return v; } return 255; };
  const lo = at(0.01), hi = at(0.99);
  const span = Math.max(hi - lo, 1), stretch = hi - lo >= 30;
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    let r = data[i], g = data[i + 1], b = data[i + 2];
    if (stretch) { r += ((r - lo) * 255 / span - r) * strength; g += ((g - lo) * 255 / span - g) * strength; b += ((b - lo) * 255 / span - b) * strength; }
    const l = r * 0.299 + g * 0.587 + b * 0.114;
    data[i] = l + (r - l) * sat; data[i + 1] = l + (g - l) * sat; data[i + 2] = l + (b - l) * sat; // Uint8ClampedArray clamps
  }
  return data;
}

// Average colour of opaque pixels as #rrggbb.
export function mainColor(data) {
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < data.length; i += 16) if (data[i + 3] > 200) { r += data[i]; g += data[i + 1]; b += data[i + 2]; n++; }
  if (!n) return "#888888";
  return "#" + [r, g, b].map(v => Math.round(v / n).toString(16).padStart(2, "0")).join("");
}
