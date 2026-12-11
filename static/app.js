const $ = s => document.querySelector(s);
const money = n => "₹" + Math.round(n || 0).toLocaleString("en-IN");
let pin = sessionStorage.getItem("pin") || "", trips = [], editId = null;

async function api(path, method = "GET", body) {
  const r = await fetch("/api/" + path, {
    method, headers: { "Content-Type": "application/json", "X-PIN": pin },
    body: body ? JSON.stringify(body) : undefined
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Something went wrong. Try again.");
  return d;
}

async function load() {
  trips = (await api("trips")).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
  render();
}

async function unlock() {
  try {
    await load();
    sessionStorage.setItem("pin", pin);
    $("#login").hidden = true; $("#app").hidden = false;
  } catch (e) { $("#loginErr").textContent = e.message; }
}
$("#go").onclick = () => { pin = $("#pin").value; unlock(); };
$("#pin").onkeydown = e => { if (e.key === "Enter") $("#go").click(); };
$("#logout").onclick = () => { sessionStorage.clear(); location.reload(); };
if (pin) unlock();

document.querySelectorAll(".tabs button").forEach(b => b.onclick = () => show(b.dataset.v));
function show(v) {
  document.querySelectorAll(".view").forEach(s => s.hidden = s.id !== "v-" + v);
  document.querySelectorAll(".tabs button").forEach(b => b.classList.toggle("on", b.dataset.v === v));
  if (v === "add" && !editId) resetForm();
  scrollTo(0, 0);
  renderInsights();
}

function card(t) {
  const el = document.createElement("div");
  el.className = "trip";
  const mil = t.mileage ? `${(+t.mileage).toFixed(1)} km/l` : "mileage n/a";
  el.innerHTML = `<h3></h3><div class="meta">${t.date}</div>
    <div class="nums"><span>${(+t.distance).toFixed(0)} km</span><span>${mil}</span>
    <span>Fuel ${money(t.fuel_cost)}</span><span>Total ${money(t.total)}</span></div>
    <div class="meta notes"></div>
    <div class="act"><button class="link e">Edit</button><button class="link del d">Delete</button></div>`;
  el.querySelector("h3").textContent = t.name;
  el.querySelector(".notes").textContent = t.notes || "";
  el.querySelector(".e").onclick = () => startEdit(t);
  el.querySelector(".d").onclick = async () => {
    if (!confirm(`Delete "${t.name}"?`)) return;
    await api("trips/" + t.id, "DELETE"); load();
  };
  return el;
}

function fill(box, list) {
  box.innerHTML = "";
  if (!list.length) box.innerHTML = '<div class="empty">No trips yet. Add your first ride.</div>';
  list.forEach(t => box.appendChild(card(t)));
}

function render() {
  const km = trips.reduce((a, t) => a + (+t.distance || 0), 0);
  const fuel = trips.reduce((a, t) => a + (+t.fuel_cost || 0), 0);
  const total = trips.reduce((a, t) => a + (+t.total || 0), 0);
  const ms = trips.filter(t => t.mileage).map(t => +t.mileage);
  $("#odoNum").textContent = String(Math.round(km)).padStart(6, "0");
  $("#sFuel").textContent = money(fuel);
  $("#sTotal").textContent = money(total);
  $("#sMil").textContent = ms.length ? (ms.reduce((a, b) => a + b, 0) / ms.length).toFixed(1) : "–";
  $("#sCpk").textContent = km ? "₹" + (total / km).toFixed(2) : "–";
  const last = trips.filter(t => t.mileage).slice(0, 10).reverse();
  const max = Math.max(...last.map(t => +t.mileage), 1);
  $("#chart").innerHTML = last.length
    ? last.map(t => `<div class="bar" title="${t.name}" style="height:${(+t.mileage / max) * 85}%"><i>${(+t.mileage).toFixed(0)}</i></div>`).join("")
    : '<div class="empty">Mileage appears after a trip with a full tank.</div>';
  fill($("#latest"), trips.slice(0, 3));
  filterAll();
  renderInsights();
}

function filterAll() {
  const q = $("#search").value.toLowerCase(), s = $("#sort").value;
  let l = trips.filter(t => (t.name + " " + t.notes).toLowerCase().includes(q));
  if (s === "old") l = l.slice().reverse();
  const key = { mil: t => +t.mileage || 0, cost: t => +t.total || 0 }[s];
  if (key) l = l.slice().sort((a, b) => key(b) - key(a));
  fill($("#all"), l);
}
$("#search").oninput = filterAll;
$("#sort").onchange = filterAll;

const form = $("#form");
function vals() {
  const f = Object.fromEntries(new FormData(form));
  f.full_tank = form.full_tank.checked;
  return f;
}
function preview() {
  const f = vals(), n = k => +f[k] || 0;
  const dist = Math.max(n("end_odo") - n("start_odo"), 0), fuel = n("fuel_l") * n("price_l");
  const mil = dist && n("fuel_l") && f.full_tank ? (dist / n("fuel_l")).toFixed(1) + " km/l" : "n/a";
  $("#preview").innerHTML = `Distance <b>${dist} km</b> · Fuel <b>${money(fuel)}</b> · Total <b>${money(fuel + n("other"))}</b> · Mileage <b>${mil}</b>`;
}
form.oninput = preview;
function resetForm() {
  form.reset(); editId = null;
  form.date.value = new Date().toISOString().slice(0, 10);
  $("#formTitle").textContent = "Add a trip"; $("#cancelEdit").hidden = true; $("#formMsg").textContent = "";
  preview();
}
function startEdit(t) {
  editId = t.id; show("add");
  for (const k of ["date", "name", "start_odo", "end_odo", "fuel_l", "price_l", "other", "notes"]) form[k].value = t[k];
  form.full_tank.checked = t.full_tank;
  $("#formTitle").textContent = "Edit trip"; $("#cancelEdit").hidden = false; preview();
}
$("#cancelEdit").onclick = () => { editId = null; show("hist"); };
form.onsubmit = async e => {
  e.preventDefault();
  const b = $("#save"); b.disabled = true; b.textContent = "Saving…";
  try {
    await (editId ? api("trips/" + editId, "PUT", vals()) : api("trips", "POST", vals()));
    editId = null; await load(); show("dash");
  } catch (err) { $("#formMsg").textContent = err.message; }
  b.disabled = false; b.textContent = "Save trip";
};
resetForm();

/* ---------- Insights, theme, export ---------- */
const charts = {}, root = document.documentElement;
const css = n => getComputedStyle(root).getPropertyValue(n).trim();
const base = { responsive: true, maintainAspectRatio: false };

function mk(id, cfg) {
  if (charts[id]) charts[id].destroy();
  Chart.defaults.color = css("--mute");
  Chart.defaults.borderColor = css("--line");
  Chart.defaults.font.family = "Public Sans";
  charts[id] = new Chart($("#" + id), cfg);
}
function inRange(t) {
  const r = $("#range").value;
  if (r === "all") return true;
  const d = new Date(t.date), now = new Date();
  return r === "year" ? d.getFullYear() === now.getFullYear() : (now - d) / 864e5 <= +r;
}
function renderInsights() {
  if ($("#v-ins").hidden || typeof Chart === "undefined") return;
  const list = trips.filter(inRange).slice().reverse();
  const withM = list.filter(t => t.mileage).sort((a, b) => a.mileage - b.mileage);
  const longest = list.slice().sort((a, b) => b.distance - a.distance)[0];
  const prices = list.filter(t => +t.price_l > 0).map(t => +t.price_l);
  const km = list.reduce((a, t) => a + (+t.distance || 0), 0);
  const c = (v, l) => `<div><b>${v}</b><span>${l}</span></div>`;
  $("#insStats").innerHTML =
    c(withM.length ? (+withM[withM.length - 1].mileage).toFixed(1) + " km/l" : "–", "best mileage") +
    c(withM.length ? (+withM[0].mileage).toFixed(1) + " km/l" : "–", "worst mileage") +
    c(longest ? Math.round(longest.distance) + " km" : "–", "longest trip") +
    c(list.length ? Math.round(km / list.length) + " km" : "–", "average trip") +
    c(prices.length ? "₹" + (prices.reduce((a, b) => a + b, 0) / prices.length).toFixed(1) : "–", "avg fuel price per litre") +
    c(list.length, "trips");

  const mt = list.filter(t => t.mileage);
  const avg = mt.length ? mt.reduce((a, t) => a + +t.mileage, 0) / mt.length : 0;
  mk("cMil", { type: "line", options: base, data: {
    labels: mt.map(t => t.date.slice(5) + " " + t.name.slice(0, 12)),
    datasets: [
      { label: "km/l", data: mt.map(t => +t.mileage), borderColor: css("--teal"), backgroundColor: css("--teal"), tension: .3, pointRadius: 4 },
      { label: "Average", data: mt.map(() => avg), borderColor: css("--sign"), borderDash: [6, 4], pointRadius: 0 }] } });

  const m = {};
  list.forEach(t => {
    const k = (t.date || "").slice(0, 7); if (!k) return;
    m[k] = m[k] || { f: 0, o: 0, km: 0 };
    m[k].f += +t.fuel_cost || 0; m[k].o += +t.other || 0; m[k].km += +t.distance || 0;
  });
  const ks = Object.keys(m).sort();
  mk("cMonth", { type: "bar", data: { labels: ks, datasets: [
    { type: "bar", label: "Fuel ₹", data: ks.map(k => m[k].f), backgroundColor: css("--sign"), stack: "s", yAxisID: "y" },
    { type: "bar", label: "Other ₹", data: ks.map(k => m[k].o), backgroundColor: css("--teal"), stack: "s", yAxisID: "y" },
    { type: "line", label: "Distance km", data: ks.map(k => m[k].km), borderColor: css("--ink"), backgroundColor: css("--ink"), tension: .3, yAxisID: "y1" }] },
    options: { ...base, scales: { x: { stacked: true }, y: { stacked: true, title: { display: true, text: "₹" } },
      y1: { position: "right", grid: { drawOnChartArea: false }, title: { display: true, text: "km" } } } } });

  const ck = list.filter(t => +t.distance > 0);
  mk("cCpk", { type: "line", options: base, data: {
    labels: ck.map(t => t.date.slice(5) + " " + t.name.slice(0, 12)),
    datasets: [{ label: "₹ per km", data: ck.map(t => +(t.total / t.distance).toFixed(2)), borderColor: css("--sign"), backgroundColor: css("--sign"), tension: .3, fill: false }] } });

  const fuel = list.reduce((a, t) => a + (+t.fuel_cost || 0), 0), oth = list.reduce((a, t) => a + (+t.other || 0), 0);
  mk("cSplit", { type: "doughnut", options: { ...base, cutout: "60%" }, data: {
    labels: ["Fuel", "Other expenses"], datasets: [{ data: [fuel, oth], backgroundColor: [css("--sign"), css("--teal")], borderColor: css("--card") }] } });
}
$("#range").onchange = renderInsights;

function setTheme(t) {
  root.dataset.theme = t; localStorage.setItem("theme", t);
  $("#theme").textContent = t === "dark" ? "Light mode" : "Dark mode";
  renderInsights();
}
setTheme(localStorage.getItem("theme") || (matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light"));
$("#theme").onclick = () => setTheme(root.dataset.theme === "dark" ? "light" : "dark");

$("#export").onclick = () => {
  const head = ["Date", "Trip", "Start Odo", "End Odo", "Distance", "Fuel L", "Price/L", "Fuel Cost", "Other", "Total", "Mileage", "Full Tank", "Notes"];
  const rows = trips.map(t => [t.date, t.name, t.start_odo, t.end_odo, t.distance, t.fuel_l, t.price_l, t.fuel_cost, t.other, t.total, t.mileage, t.full_tank ? "Yes" : "No", t.notes]);
  const csv = [head, ...rows].map(r => r.map(v => '"' + String(v ?? "").replace(/"/g, '""') + '"').join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = "ridelog.csv"; a.click();
};
