import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";
import { CATS, OCCASIONS, pickOutfit, alphaBox, polish, mainColor } from "./logic.js";

// Background remover runs in the browser; its model (~40 MB) downloads once and is then cached.
// shortcut: jsdelivr's +esm build of this package is broken (lodash import), so esm.sh is used.
const BG_REMOVAL = "https://esm.sh/@imgly/background-removal@1.4.5";

const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, { auth: { flowType: "pkce" } });
const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const S = { items: [], urls: new Map(), view: "today", forWho: "him", occasion: "", cat: "All", lastKey: "", started: false };
const VIEWS = ["today", "his", "hers"];
const personOf = v => v === "hers" ? "her" : "him";
const here = () => location.origin + location.pathname;

/* ---------- Sign in ---------- */
function show(session) {
  $("signin").hidden = !!session;
  $("app").hidden = !session;
  if (session && !S.started) { S.started = true; start(session); }
}
sb.auth.onAuthStateChange((_ev, session) => show(session));

$("google").onclick = async () => {
  const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: here() } });
  if (error) $("signin-msg").textContent = "Google sign-in isn't set up yet: " + error.message;
};
$("magic").onsubmit = async e => {
  e.preventDefault();
  const email = $("magic-email").value.trim();
  $("signin-msg").textContent = "Sending…";
  const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: here() } });
  $("signin-msg").textContent = error ? "Couldn't send the link: " + error.message : "Check " + email + " for a sign-in link. Open it on this device.";
};
const signOut = () => sb.auth.signOut().then(() => location.replace(here()));
$("signout").onclick = signOut;
$("signout-m").onclick = signOut;

function banner(text) { $("banner").textContent = text; $("banner").hidden = !text; }

async function start(session) {
  const { data: mem, error } = await sb.from("members").select("email").limit(1);
  if (error) banner("Couldn't reach the wardrobe. Check your connection and reload. (" + error.message + ")");
  else if (!mem.length) banner((session.user.email || "This account") + " isn't on the members list yet. Add it in Supabase → Table Editor → members, then reload.");
  await load();
  sb.channel("items").on("postgres_changes", { event: "*", schema: "public", table: "items" }, load).subscribe();
}

async function load() {
  const { data, error } = await sb.from("items").select("*").order("created_at", { ascending: false });
  if (error) return banner("Couldn't load your clothes: " + error.message);
  S.items = data;
  const need = data.map(i => i.photo).filter(p => p && !S.urls.has(p));
  if (need.length) {
    const { data: signed } = await sb.storage.from("clothes").createSignedUrls(need, 60 * 60 * 24);
    (signed || []).forEach(s => s.signedUrl && S.urls.set(s.path, s.signedUrl));
  }
  render();
}

/* ---------- Views ---------- */
function route() {
  const v = location.hash.slice(1);
  if (VIEWS.includes(v)) S.view = v;
  if (S.view !== "today") S.cat = "All";
  render();
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);

function render() {
  document.querySelectorAll("[data-view]").forEach(a => a.dataset.view === S.view ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  $("view-today").hidden = S.view !== "today";
  $("view-closet").hidden = S.view === "today";
  if (S.view !== "today") renderCloset();
}

// Product-style card: cleaned cutouts sit on the studio backdrop; plain photos fill it.
function studio(item) {
  const box = el("div", "studio");
  const url = item.photo && S.urls.get(item.photo);
  if (url) {
    const img = el("img"); img.src = url; img.alt = item.name; img.loading = "lazy";
    if (!item.photo.endsWith(".png")) img.className = "photo";
    box.append(img);
  } else {
    const sw = el("div", "swatch"); sw.style.background = /^#[0-9a-f]{6}$/i.test(item.color || "") ? item.color : "#888888"; box.append(sw);
  }
  return box;
}
function card(item, asButton) {
  const c = el(asButton ? "button" : "div", "card");
  if (asButton) { c.type = "button"; c.setAttribute("aria-label", "Edit " + item.name); c.onclick = () => openDialog(item); }
  const meta = el("div", "meta");
  meta.append(el("span", "name", item.name), el("span", "sub", item.cat + (item.occasions && item.occasions.length ? " · " + item.occasions.join(", ") : "")));
  c.append(studio(item), meta);
  return c;
}

/* ---------- Closet ---------- */
function renderCloset() {
  const who = personOf(S.view), cats = CATS[who];
  const mine = S.items.filter(i => i.owner === who);
  $("side-title").textContent = who === "him" ? "His closet" : "Her closet";
  const list = $("cats"); list.replaceChildren();
  ["All", ...cats].forEach(c => {
    const n = c === "All" ? mine.length : mine.filter(i => i.cat === c).length;
    const b = el("button"); b.type = "button";
    b.append(el("span", "", c === "All" ? "All clothes" : c), el("span", "count", String(n)));
    if (S.cat === c) b.setAttribute("aria-current", "true");
    b.onclick = () => { S.cat = c; renderCloset(); };
    const li = el("li"); li.append(b); list.append(li);
  });
  $("crumbs").textContent = (who === "him" ? "His closet" : "Her closet") + "  ›  " + (S.cat === "All" ? "All clothes" : S.cat);
  $("closet-h").textContent = S.cat === "All" ? "All clothes" : S.cat;
  const shown = mine.filter(i => S.cat === "All" || i.cat === S.cat).sort((a, b) => cats.indexOf(a.cat) - cats.indexOf(b.cat));
  $("grid").replaceChildren(...shown.map(i => card(i, true)));
  $("closet-empty").hidden = shown.length > 0;
  $("closet-empty").textContent = S.cat === "All" ? "Nothing here yet. Tap + Add and snap a photo of a shirt, some pants and a pair of shoes." : "No " + S.cat.toLowerCase() + " yet. Tap + Add to add some.";
}
$("add-here").onclick = () => openDialog(null, personOf(S.view), S.cat !== "All" ? S.cat : null);
$("add-btn").onclick = () => openDialog(null, S.view === "today" ? (S.forWho === "her" ? "her" : "him") : personOf(S.view));

/* ---------- Today ---------- */
$("today-date").textContent = new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });
function renderOccasions() {
  const box = $("occasions"); box.replaceChildren();
  ["", ...OCCASIONS].forEach(o => {
    const b = el("button", "chip", o || "Anything"); b.type = "button";
    b.setAttribute("aria-pressed", String(S.occasion === o));
    b.onclick = () => { S.occasion = o; renderOccasions(); };
    box.append(b);
  });
}
renderOccasions();
document.querySelectorAll("[data-for]").forEach(b => b.onclick = () => {
  S.forWho = b.dataset.for; S.lastKey = "";
  document.querySelectorAll("[data-for]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
});

function drawLooks(results, final) {
  const wrap = el("div", "looks");
  results.forEach(({ who, res }) => {
    const look = el("div", "look");
    const head = el("div", "look-head");
    head.append(el("h2", "h2", who === "him" ? "His look" : "Her look"));
    if (final) {
      const note = el("p", "note");
      if (!res.pieces.length) { note.classList.add("warn"); note.textContent = "Add some clothes to " + (who === "him" ? "his" : "her") + " closet first."; }
      else if (res.missing.length) { note.classList.add("warn"); note.textContent = "To finish the look, add " + res.missing.join(" and ") + "."; }
      head.append(note);
    }
    const grid = el("div", "look-grid");
    res.pieces.forEach(p => grid.append(card(p, false)));
    look.append(head, grid); wrap.append(look);
  });
  $("looks").replaceChildren(wrap);
}

$("pick").onclick = () => {
  const people = S.forWho === "both" ? ["him", "her"] : [S.forWho];
  const roll = () => people.map(who => ({ who, res: pickOutfit(S.items, who, S.occasion) }));
  const key = r => r.map(x => x.res.pieces.map(p => p.id).join(",")).join("|");
  let final = roll();
  for (let i = 0; i < 6 && key(final) === S.lastKey; i++) final = roll();
  S.lastKey = key(final);
  $("pick").textContent = "Shuffle again";
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return drawLooks(final, true);
  $("pick").disabled = true; $("looks").classList.add("shuffling");
  let n = 0;
  const t = setInterval(() => {
    drawLooks(people.map(who => ({ who, res: pickOutfit(S.items, who, "") })), false);
    if (++n >= 9) { clearInterval(t); $("looks").classList.remove("shuffling"); drawLooks(final, true); $("pick").disabled = false; }
  }, 90);
};

/* ---------- Photo clean-up ---------- */
async function toCanvas(src, max) {
  const bmp = await createImageBitmap(src);
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}
const toBlob = (c, type, q) => new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error("Couldn't encode image")), type, q));

// Crop the cutout to the garment, brighten it, and return a transparent PNG plus its main colour.
async function finishCutout(cut) {
  const c = await toCanvas(cut, 1400), ctx = c.getContext("2d", { willReadFrequently: true });
  const box = alphaBox(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
  if (!box) throw new Error("empty cutout");
  const pad = Math.round(Math.max(box.w, box.h) * 0.04);
  const k = Math.min(1, 900 / (Math.max(box.w, box.h) + pad * 2));
  const out = document.createElement("canvas");
  out.width = Math.round((box.w + pad * 2) * k); out.height = Math.round((box.h + pad * 2) * k);
  const o = out.getContext("2d");
  o.drawImage(c, box.x, box.y, box.w, box.h, pad * k, pad * k, box.w * k, box.h * k);
  const img = o.getImageData(0, 0, out.width, out.height);
  polish(img.data);
  o.putImageData(img, 0, 0);
  return { blob: await toBlob(out, "image/png"), color: mainColor(img.data) };
}

/* ---------- Add / edit dialog ---------- */
const D = { item: null, owner: "him", cat: null, occ: new Set(), orig: null, clean: null, ver: "clean", token: 0, armed: false };
const dlg = $("dlg");

function openDialog(item, owner, cat) {
  Object.assign(D, { item, owner: item ? item.owner : owner || "him", cat: item ? item.cat : cat, occ: new Set(item ? item.occasions : []), orig: null, clean: null, ver: "clean", armed: false });
  D.token++;
  $("dlg-h").textContent = item ? "Edit " + item.name : "Add clothes";
  $("f-name").value = item ? item.name : "";
  $("f-color").value = item && item.color ? item.color : "#5b6b8c";
  $("f-delete").hidden = !item; $("f-delete").textContent = "Delete";
  $("f-status").textContent = ""; $("photo-status").textContent = ""; $("ver-row").hidden = true;
  $("photo").value = "";
  const prev = $("preview"); prev.replaceChildren();
  if (item && item.photo && S.urls.get(item.photo)) prev.append(studio(item).firstChild);
  else prev.append(Object.assign(el("span", "drop-hint"), { innerHTML: "<b>Take or choose a photo</b><br>We'll remove the background so it looks like a new product shot." }));
  renderOwner(); renderOcc();
  dlg.showModal();
  if (!item) $("photo").focus();
}
$("dlg-close").onclick = () => dlg.close();

function renderOwner() {
  document.querySelectorAll("[data-owner]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.owner === D.owner)));
  const cats = CATS[D.owner];
  if (!cats.includes(D.cat)) D.cat = cats[0];
  const box = $("f-cat"); box.replaceChildren();
  cats.forEach(c => {
    const b = el("button", "chip", c); b.type = "button"; b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", String(c === D.cat));
    b.onclick = () => { D.cat = c; renderOwner(); };
    box.append(b);
  });
}
document.querySelectorAll("[data-owner]").forEach(b => b.onclick = () => { D.owner = b.dataset.owner; renderOwner(); });
function renderOcc() {
  const box = $("f-occ"); box.replaceChildren();
  OCCASIONS.forEach(o => {
    const b = el("button", "chip", o); b.type = "button"; b.setAttribute("aria-pressed", String(D.occ.has(o)));
    b.onclick = () => { D.occ.has(o) ? D.occ.delete(o) : D.occ.add(o); renderOcc(); };
    box.append(b);
  });
}
function preview(blob, cutout) {
  const img = el("img", cutout ? "" : "photo"); img.alt = "Preview"; img.src = URL.createObjectURL(blob);
  img.onload = () => URL.revokeObjectURL(img.src);
  $("preview").replaceChildren(img);
}
document.querySelectorAll("[data-ver]").forEach(b => b.onclick = () => {
  D.ver = b.dataset.ver;
  document.querySelectorAll("[data-ver]").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
  D.ver === "clean" && D.clean ? preview(D.clean, true) : preview(D.orig, false);
});

$("photo").onchange = async () => {
  const file = $("photo").files[0];
  if (!file) return;
  const t = ++D.token, st = $("photo-status");
  $("ver-row").hidden = true; D.clean = null;
  try {
    D.orig = await toBlob(await toCanvas(file, 1400), "image/jpeg", 0.85);
  } catch { st.textContent = "That file isn't a photo we can open. Try a JPG or PNG."; return; }
  preview(D.orig, false);
  st.textContent = "Removing the background…";
  try {
    const { removeBackground } = await import(BG_REMOVAL);
    const cut = await removeBackground(D.orig, {
      output: { format: "image/png" },
      progress: (key, cur, total) => { if (t === D.token && key.startsWith("fetch") && total) st.textContent = "Getting the photo cleaner ready (first time only)… " + Math.round(cur / total * 100) + "%"; },
    });
    if (t !== D.token) return;
    st.textContent = "Tidying up…";
    const { blob, color } = await finishCutout(cut);
    if (t !== D.token) return;
    D.clean = blob; D.ver = "clean";
    $("f-color").value = color;
    document.querySelectorAll("[data-ver]").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.ver === "clean")));
    preview(blob, true);
    $("ver-row").hidden = false;
    st.textContent = "Background removed. If it cut off part of the item, switch to Original.";
  } catch (err) {
    if (t !== D.token) return;
    console.warn(err);
    st.textContent = "Couldn't clean up this photo, so it'll be saved as it is.";
  }
};

$("item-form").onsubmit = async e => {
  e.preventDefault();
  const name = $("f-name").value.trim();
  if (!name) return $("f-name").focus();
  const st = $("f-status"); $("f-save").disabled = true; st.textContent = "Saving…";
  try {
    const blob = D.ver === "clean" && D.clean ? D.clean : D.orig;
    let photo = D.item ? D.item.photo : null, old = null;
    if (blob) {
      const path = crypto.randomUUID() + (blob.type === "image/png" ? ".png" : ".jpg");
      const { error } = await sb.storage.from("clothes").upload(path, blob, { contentType: blob.type });
      if (error) throw error;
      old = photo; photo = path;
    }
    const row = { owner: D.owner, cat: D.cat, name: name.slice(0, 60), color: $("f-color").value, photo, occasions: [...D.occ] };
    const { error } = D.item ? await sb.from("items").update(row).eq("id", D.item.id) : await sb.from("items").insert(row);
    if (error) throw error;
    if (old) sb.storage.from("clothes").remove([old]);
    dlg.close();
    load();
  } catch (err) {
    st.textContent = "Couldn't save: " + (err.message || "check your connection") + ".";
  } finally { $("f-save").disabled = false; }
};

$("f-delete").onclick = async () => {
  if (!D.armed) { D.armed = true; $("f-delete").textContent = "Tap again to delete"; return; }
  const { error } = await sb.from("items").delete().eq("id", D.item.id);
  if (error) { $("f-status").textContent = "Couldn't delete: " + error.message; return; }
  if (D.item.photo) sb.storage.from("clothes").remove([D.item.photo]);
  dlg.close();
  load();
};

route();
