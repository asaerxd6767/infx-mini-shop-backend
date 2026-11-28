"use strict";
// Same origin by default (FastAPI serves this folder at /app). Override: /app/?api=http://host:8000
const API = new URLSearchParams(location.search).get("api") || location.origin;
const EMOJI = {espresso:"☕",latte:"🥛",cappuccino:"☕",croissant:"🥐","blueberry muffin":"🧁"};
const $ = (id) => document.getElementById(id);
const money = (v) => "$" + Number(v).toFixed(2);
const state = { token: sessionStorage.getItem("token"), mode: "login" };

// Safe DOM builder: text always goes through textContent (no XSS from product names).
function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v);
  }
  el.append(...kids);
  return el;
}

async function api(path, opts = {}) {
  const headers = { "Content-Type": "application/json" };
  if (state.token) headers.Authorization = "Bearer " + state.token;
  let res;
  try { res = await fetch(API + path, { ...opts, headers }); }
  catch { throw new Error("Cannot reach the server. Is the API running?"); }
  if (res.status === 401 && state.token) { signOut(); throw new Error("Session expired — please sign in again."); }
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const d = body && body.detail;
    throw new Error(typeof d === "string" ? d : Array.isArray(d) ? d.map((e) => e.msg).join(", ") : "Request failed (" + res.status + ")");
  }
  return body;
}

let toastTimer;
function toast(msg) {
  const t = $("toast"); t.textContent = msg; t.classList.add("on");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("on"), 2600);
}

function openDrawer(id) { $(id).classList.add("open"); $(id).setAttribute("aria-hidden", "false"); $("scrim").classList.add("on"); }
function closeDrawers() { document.querySelectorAll(".drawer").forEach((d) => { d.classList.remove("open"); d.setAttribute("aria-hidden", "true"); }); $("scrim").classList.remove("on"); }

/* ---------- products ---------- */
async function loadProducts() {
  const grid = $("grid");
  grid.replaceChildren(...[1, 2, 3, 4].map(() => h("div", { class: "skeleton" })));
  try {
    const items = await api("/products");
    grid.replaceChildren(...items.map(productCard));
  } catch (e) { grid.replaceChildren(h("p", { class: "empty" }, e.message)); }
}
function productCard(p) {
  const btn = h("button", { class: "primary", onclick: () => addToCart(p) }, "Add");
  if (!p.is_available) btn.disabled = true;
  return h("article", { class: "card" + (p.is_available ? "" : " sold") },
    h("div", { class: "emoji", "aria-hidden": "true" }, EMOJI[p.name.toLowerCase()] || "🍽️"),
    h("h3", {}, p.name),
    h("p", {}, p.description || ""),
    h("div", { class: "row" },
      h("span", { class: "price" }, money(p.price)),
      p.is_available ? btn : h("span", { class: "badge" }, "Sold out")));
}

/* ---------- cart ---------- */
async function addToCart(p) {
  if (!state.token) { toast("Sign in to add items"); return showAuth("login"); }
  try { const c = await api("/cart/items", { method: "POST", body: JSON.stringify({ product_id: p.id, quantity: 1 }) }); renderCart(c); toast(p.name + " added"); }
  catch (e) { toast(e.message); }
}
function renderCart(c) {
  $("cartCount").textContent = c.items.reduce((n, i) => n + i.quantity, 0);
  $("cartTotal").textContent = money(c.total_price);
  $("checkoutBtn").disabled = c.items.length === 0;
  $("cartBody").replaceChildren(...(c.items.length ? c.items.map((i) =>
    h("div", { class: "line" },
      h("strong", {}, i.name),
      h("small", {}, i.quantity + " × " + money(i.unit_price) + " = " + money(i.line_total)),
      h("button", { class: "rm", onclick: () => removeItem(i.product_id) }, "Remove"))) : [h("p", { class: "empty" }, state.token ? "Your cart is empty." : "Sign in to start a cart.")]));
}
async function refreshCart() {
  if (!state.token) return renderCart({ items: [], total_price: "0" });
  try { renderCart(await api("/cart")); } catch (e) { toast(e.message); }
}
async function removeItem(id) { try { renderCart(await api("/cart/items/" + id, { method: "DELETE" })); } catch (e) { toast(e.message); } }
async function checkout() {
  const b = $("checkoutBtn"); b.disabled = true;
  try { const o = await api("/orders", { method: "POST" }); toast("Order #" + o.id + " placed — " + money(o.total_price)); closeDrawers(); await refreshCart(); }
  catch (e) { toast(e.message); b.disabled = false; }
}

/* ---------- orders ---------- */
async function showOrders() {
  openDrawer("ordersDrawer");
  const body = $("ordersBody"); body.replaceChildren(h("p", { class: "empty" }, "Loading…"));
  try {
    const orders = await api("/orders");
    body.replaceChildren(...(orders.length ? orders.map((o) =>
      h("div", { class: "order" },
        h("header", {}, h("span", {}, "Order #" + o.id), h("span", {}, money(o.total_price))),
        h("small", {}, new Date(o.created_at).toLocaleString()),
        h("ul", {}, ...o.items.map((i) => h("li", {}, i.quantity + " × " + i.name))))) : [h("p", { class: "empty" }, "No orders yet.")]));
  } catch (e) { body.replaceChildren(h("p", { class: "empty" }, e.message)); }
}

/* ---------- auth ---------- */
function showAuth(mode) {
  state.mode = mode; const reg = mode === "register";
  $("authTitle").textContent = reg ? "Create account" : "Sign in";
  $("authSubmit").textContent = reg ? "Create account" : "Sign in";
  $("authSwitch").textContent = reg ? "Have an account? Sign in" : "No account? Create one";
  $("nameRow").hidden = !reg; $("nameRow").querySelector("input").required = reg;
  $("authErr").textContent = ""; if (!$("authDialog").open) $("authDialog").showModal();
}
async function submitAuth(ev) {
  ev.preventDefault();
  const f = new FormData($("authForm")), btn = $("authSubmit"); btn.disabled = true; $("authErr").textContent = "";
  try {
    if (state.mode === "register") await api("/auth/register", { method: "POST", body: JSON.stringify({ name: f.get("name"), email: f.get("email"), password: f.get("password") }) });
    const t = await api("/auth/login", { method: "POST", body: JSON.stringify({ email: f.get("email"), password: f.get("password") }) });
    state.token = t.access_token; sessionStorage.setItem("token", state.token);
    $("authDialog").close(); $("authForm").reset(); syncAuthUI(); await refreshCart(); toast("Welcome!");
  } catch (e) { $("authErr").textContent = e.message; }
  btn.disabled = false;
}
function signOut() { state.token = null; sessionStorage.removeItem("token"); syncAuthUI(); refreshCart(); closeDrawers(); }
function syncAuthUI() { $("authBtn").textContent = state.token ? "Sign out" : "Sign in"; $("ordersBtn").hidden = !state.token; }

/* ---------- wiring ---------- */
$("authBtn").onclick = () => (state.token ? signOut() : showAuth("login"));
$("authSwitch").onclick = () => showAuth(state.mode === "login" ? "register" : "login");
$("authCancel").onclick = () => $("authDialog").close();
$("authForm").addEventListener("submit", submitAuth);
$("cartBtn").onclick = () => { openDrawer("cartDrawer"); refreshCart(); };
$("ordersBtn").onclick = showOrders;
$("checkoutBtn").onclick = checkout;
$("scrim").onclick = closeDrawers;
document.querySelectorAll("[data-close]").forEach((b) => (b.onclick = closeDrawers));
document.addEventListener("keydown", (e) => e.key === "Escape" && closeDrawers());
syncAuthUI(); loadProducts(); refreshCart();
