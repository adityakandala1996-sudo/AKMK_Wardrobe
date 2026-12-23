import assert from "node:assert";
import { pickOutfit, alphaBox, polish, mainColor } from "./site/logic.js";


const I = (id, owner, cat, occasions = []) => ({ id, owner, cat, occasions });
const items = [I(1, "him", "T-shirts"), I(2, "him", "Shirts", ["Office"]), I(3, "him", "Formal Pants", ["Office"]), I(4, "him", "Jeans"), I(5, "him", "Shoes"),
  I(6, "her", "Sarees", ["Traditional"]), I(7, "her", "Tops"), I(8, "her", "Jeans"), I(9, "her", "Shoes")];
for (let k = 0; k < 200; k++) {
  assert.deepStrictEqual(pickOutfit(items, "him", "Office").pieces.map(x => x.id), [2, 3, 5]);
  let r = pickOutfit(items, "him", "Casual");
  assert.equal(r.missing.length, 0);
  if (r.pieces[0].cat === "T-shirts") assert.notEqual(r.pieces[1].cat, "Formal Pants");
  assert.deepStrictEqual(pickOutfit(items, "her", "Traditional").pieces.map(x => x.id), [6, 9]);
  r = pickOutfit(items, "her", "");
  if (r.pieces[0].cat === "Tops") assert.equal(r.pieces[1].id, 8);
}
assert.deepStrictEqual(pickOutfit([], "her", "").missing, ["a top, kurta, dress or saree", "shoes"]);

// 4x3 image, opaque pixels at (1,1) and (2,2)
const px = new Uint8ClampedArray(4 * 3 * 4);
px[(1 * 4 + 1) * 4 + 3] = 255; px[(2 * 4 + 2) * 4 + 3] = 255;
assert.deepStrictEqual(alphaBox(px, 4, 3), { x: 1, y: 1, w: 2, h: 2 });
assert.equal(alphaBox(new Uint8ClampedArray(16), 2, 2), null);

// dull grey range 100..150 gets stretched wider
const d = new Uint8ClampedArray([100, 100, 100, 255, 150, 150, 150, 255]);
polish(d, 1, 1);
assert.ok(d[0] < 20 && d[4] > 235, String(d));
assert.equal(mainColor(new Uint8ClampedArray([255, 0, 0, 255])), "#ff0000");
console.log("all checks passed");
