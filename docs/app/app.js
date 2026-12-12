// Zestcare — medicines, symptoms, first aid and a free cloud AI assistant. © 2026 Abhiram Upadrashta · Mr Zestaro & Co · MIT
const $ = s => document.querySelector(s), esc = t => String(t ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const KB = window.ZC_KB, BR = window.ZC_BRANDS, ANDROID = /android=1/.test(location.search) || !!window.ZestcareAndroid;
if (localStorage.zcDisc) $("#disc")?.remove();
const US = { paracetamol: "acetaminophen", salbutamol: "albuterol", frusemide: "furosemide", adrenaline: "epinephrine", "oral rehydration salts": "" };
const norm = s => s.toLowerCase().replace(/[^a-z0-9 +.-]/g, " ").replace(/\s+/g, " ").trim();

// ---------- views
const views = { ask: "#v-ask", med: "#v-med", sym: "#v-sym", sos: "#v-sos" };
function show(v) {
  document.querySelectorAll(".view").forEach(e => e.classList.remove("on")); $(views[v]).classList.add("on");
  document.querySelectorAll("nav button").forEach(b => b.classList.toggle("on", b.dataset.v === v));
  $("#chatbar").style.display = v === "ask" ? "" : "none"; scrollTo(0, 0);
}
document.querySelectorAll("nav button").forEach(b => b.onclick = () => show(b.dataset.v));

// ---------- condition card
function condHTML(c) {
  const li = a => a && a.length ? `<ul>${a.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : "";
  const acc = (ico, t, body, open) => `<details class="acc" ${open ? "open" : ""}><summary><span class="ico">${ico}</span>${t}</summary>${body}</details>`;
  return `<div class="card"><h2>${esc(c.n)}</h2><p class="sub">${esc(c.about)}</p>
  <div class="red"><h3>⚠️ See a doctor urgently if</h3>${li(c.red)}</div>
  ${acc("🏠", "Self-care", li(c.self), true)}
  ${acc("💊", "Medicines you can buy (adults)", (c.otc.length ? `<div class="med">${c.otc.map(m => `<div><b>${esc(m.g)}</b><span class="dose">${esc(m.d)}</span>${m.w ? `<div class="sub" style="font-size:13px">${esc(m.w)}</div>` : ""}</div>`).join("")}</div>` : `<p class="sub">No safe self-medication — this needs a doctor's prescription.</p>`) + (c.warn ? `<div class="amb">⚠️ ${esc(c.warn)}</div>` : "") + `<div class="amb">Check the label, allergies and other medicines. Children, pregnancy, elderly, kidney/liver disease: ask a doctor or pharmacist first.</div>`, true)}
  ${acc("🥗", "Diet", `<div class="diet"><div class="y"><b>✅ Eat</b>${esc(c.eat.join(" · "))}</div><div class="n"><b>🚫 Avoid</b>${esc(c.avoid.join(" · "))}</div></div>`, true)}
  ${acc("🌿", "Ayurveda", `<div class="trad">${li(c.ay)}<p class="sub">${esc(window.ZC_AY_NOTE)}</p></div>`)}
  ${acc("💧", "Homeopathy", `<div class="trad">${li(c.ho)}<p class="sub">${esc(window.ZC_HO_NOTE)}</p></div>`)}</div>`;
}
function matchConds(text, n = 3) {
  const t = " " + norm(text) + " ";
  return KB.map(c => ({ c, s: c.k.reduce((a, k) => a + (t.includes(" " + k + " ") || t.includes(k) ? k.split(" ").length + 1 : 0), 0) + (t.includes(c.n.toLowerCase()) ? 3 : 0) }))
    .filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, n).map(x => x.c);
}
function emergency(text) { const t = norm(text); return window.ZC_EMERGENCY.filter(e => e.k.some(k => t.includes(k))); }
const emHTML = es => es.map(e => `<div class="card red"><h3>🚨 Emergency</h3><p>${esc(e.t)}</p><p><a class="btn" style="text-decoration:none;display:inline-block;background:var(--red)" href="tel:112">Call 112</a> <a class="btn alt" style="text-decoration:none;display:inline-block;border-color:var(--red);color:var(--red)" href="tel:108">Ambulance 108</a></p></div>`).join("");

// ---------- medicines (openFDA + Wikipedia)
const FORM_RE = /\b(\d+(\.\d+)?\s?(mg|ml|mcg|g|iu|%)|tablets?|tabs?|syrup|suspension|capsules?|caps?|injection|inj|cream|ointment|gel|drops|spray|sustained|extended|modified|controlled|release|delayed|sr|er|xr|xl|cr|mr|ds|forte|plus|ip|bp|usp|hydrochloride|hcl|sodium|potassium|calcium|magnesium|maleate|besylate|besilate|succinate|tartrate|citrate|sulfate|sulphate|phosphate|acetate|mesylate|fumarate|bromide|dihydrate|monohydrate|trihydrate)\b/g;
const cleanName = s => norm(s).replace(/[:?.,!]/g, " ").replace(FORM_RE, " ").replace(/\s+/g, " ").trim();
function resolveMed(q) {
  const n = cleanName(q);
  const keys = [n, n.replace(/\s?\d+$/, "").trim(), n.split(" ")[0]];
  for (const k of keys) if (BR[k]) return { brand: q, generic: BR[k] };
  return { brand: null, generic: n };
}
const FDA_CACHE = JSON.parse(sessionStorage.zcFda || "{}");
async function fda(name) {
  name = US[name] ?? name; if (!name) return null;
  if (name in FDA_CACHE) return FDA_CACHE[name];
  const e = encodeURIComponent(`"${name}"`);
  let best = null;
  try {
    const r = await fetch(`https://api.fda.gov/drug/label.json?search=openfda.generic_name:${e}+openfda.brand_name:${e}+openfda.substance_name:${e}&limit=20`);
    if (r.ok) {
      const N = name.toUpperCase(), score = x => { const g = (x.openfda?.generic_name?.[0] || "").toUpperCase(); const parts = g.split(/,| AND /).length;
        return (g === N || g.startsWith(N + " ") ? 50 : 0) + (g.includes(N) ? 20 : 0) - parts * 8 + (x.indications_and_usage || x.purpose ? 5 : 0) + (x.adverse_reactions ? 3 : 0); };
      best = (await r.json()).results.sort((a, b) => score(b) - score(a))[0] || null;
    }
  } catch {}
  const slim = best && Object.fromEntries(Object.entries(best).filter(([k]) => k === "openfda" || SECS.some(([s]) => s === k)).map(([k, v]) => [k, k === "openfda" ? { generic_name: v.generic_name, pharm_class_epc: v.pharm_class_epc } : [String(v[0]).slice(0, 2400)]]));
  FDA_CACHE[name] = slim; try { sessionStorage.zcFda = JSON.stringify(FDA_CACHE); } catch {}
  return slim;
}
async function wiki(name) {
  try {
    const s = await fetch(`https://en.wikipedia.org/w/api.php?action=opensearch&limit=1&namespace=0&format=json&origin=*&search=${encodeURIComponent(name)}`).then(r => r.json());
    const title = s[1]?.[0]; if (!title) return null;
    return await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`).then(r => r.ok ? r.json() : null);
  } catch { return null; }
}
const SECS = [["purpose", "Purpose"], ["indications_and_usage", "What it's used for"], ["dosage_and_administration", "Dose & how to take"], ["directions", "Directions"], ["boxed_warning", "⚠️ Boxed warning"], ["contraindications", "Who should not take it"], ["do_not_use", "Do not use"], ["warnings_and_cautions", "Warnings"], ["warnings", "Warnings"], ["ask_doctor", "Ask a doctor before use if"], ["stop_use", "Stop use and ask a doctor if"], ["adverse_reactions", "Side effects"], ["drug_interactions", "Interactions with other medicines"], ["pregnancy", "Pregnancy"], ["pregnancy_or_breast_feeding", "Pregnancy & breastfeeding"], ["overdosage", "Overdose"], ["active_ingredient", "Active ingredient"], ["inactive_ingredients", "Inactive ingredients"]];
const MED_CACHE = {};
async function medInfo(q) {
  const r = resolveMed(q), parts = r.generic.split(/\s*\+\s*/).map(s => s.replace(/\(.*?\)/g, "").trim()).filter(Boolean);
  const key = r.generic; if (MED_CACHE[key]) return MED_CACHE[key];
  const main = parts[0] || r.generic;
  const [label, wk] = await Promise.all([fda(main), wiki(main + (parts.length ? "" : ""))]);
  return MED_CACHE[key] = { ...r, parts, main, label, wk };
}
function medHTML(m) {
  const L = m.label, cls = L?.openfda?.pharm_class_epc?.[0];
  const secs = L ? SECS.filter(([k]) => L[k]?.[0]).map(([k, t], i) => { const x = L[k][0].replace(/^\s*[A-Z0-9 &]+:?\s/, ""); return `<details class="acc" ${i < 2 ? "open" : ""}><summary>${t}</summary><div class="lt">${esc(x.length > 1800 ? x.slice(0, 1800) + "…" : x)}</div></details>`; }).join("") : "";
  return `<div class="card"><h2>${esc((m.brand || m.main).replace(/\b./g, c => c.toUpperCase()))}</h2>
   ${m.brand ? `<p>Contains: <b>${esc(m.generic)}</b></p>` : ""}
   ${cls ? `<span class="tag">${esc(cls)}</span>` : ""}${m.parts.length > 1 ? m.parts.map(p => `<span class="tag" style="cursor:pointer" onclick="zcMed('${esc(p)}')">${esc(p)} →</span>`).join("") : ""}
   ${m.wk?.extract ? `<h3>About</h3>${m.wk.thumbnail ? `<img src="${esc(m.wk.thumbnail.source)}" alt="" style="float:right;max-width:90px;border-radius:10px;margin:0 0 6px 10px">` : ""}<p>${esc(m.wk.extract)}</p><p class="sub"><a href="${esc(m.wk.content_urls?.desktop?.page)}" target="_blank" rel="noopener">Wikipedia</a></p>` : ""}
   ${secs ? `<h3>Official label${m.parts.length > 1 ? ` (${esc(m.main)})` : ""}</h3>${secs}<p class="sub">From the US FDA label via openFDA — Indian brands may differ in strength; follow your pack and doctor.</p>` : `<p class="sub">No official label found for “${esc(m.main)}”. Check the spelling or try the generic name.</p>`}
   <div class="amb">Prescription medicines (antibiotics, BP, diabetes, thyroid, steroids, sleeping pills) should only be taken as a doctor prescribes.</div>
   <p><button class="btn alt" onclick="zcAskAbout('${esc(m.brand || m.main)}')">Ask the AI about it</button></p></div>`;
}
async function searchMed(q) {
  if (!q.trim()) return; $("#medOut").innerHTML = `<div class="card"><span class="dots">Looking up ${esc(q)}</span></div>`;
  const m = await medInfo(q); $("#medOut").innerHTML = medHTML(m);
}
window.zcMed = q => { show("med"); $("#medQ").value = q; searchMed(q); };
$("#medGo").onclick = () => searchMed($("#medQ").value);
$("#medQ").onkeydown = e => { if (e.key === "Enter") searchMed(e.target.value); };
$("#medChips").innerHTML = ["Dolo 650", "Combiflam", "Pan 40", "Cetirizine", "Azithromycin", "Metformin", "Montair LC", "Ibuprofen", "Digene", "Shelcal"].map(x => `<button class="chip">${x}</button>`).join("");
$("#medChips").onclick = e => { if (e.target.matches(".chip")) { $("#medQ").value = e.target.textContent; searchMed(e.target.textContent); } };

// ---------- symptoms
const SYMS = ["fever", "cold", "cough", "sore throat", "headache", "body ache", "acidity", "gas", "loose motions", "vomiting", "constipation", "back pain", "joint pain", "period pain", "burning urine", "rash", "itching", "toothache", "red eyes", "can't sleep", "stress", "weakness"];
const on = new Set();
const EMO = { fever: "🌡️", cold: "🤧", cough: "😷", "sore throat": "🗣️", headache: "🤕", "body ache": "💪", acidity: "🔥", gas: "🎈", "loose motions": "🚽", vomiting: "🤢", constipation: "🧱", "back pain": "🦴", "joint pain": "🦵", "period pain": "🩸", "burning urine": "💧", rash: "🔴", itching: "🖐️", toothache: "🦷", "red eyes": "👁️", "can't sleep": "😴", stress: "😟", weakness: "🥱" };
$("#symChips").innerHTML = SYMS.map(s => `<button class="chip" data-s="${s}">${EMO[s] || ""} ${s}</button>`).join("");
$("#symChips").onclick = e => { if (!e.target.matches(".chip")) return; const s = e.target.dataset.s; on.has(s) ? on.delete(s) : on.add(s); e.target.classList.toggle("on"); runSym(); };
function runSym() {
  const text = [...on, $("#symQ").value].join(" "); if (!text.trim()) { $("#symOut").innerHTML = ""; return; }
  const em = emergency(text), cs = matchConds(text);
  $("#symOut").innerHTML = emHTML(em) + (cs.length ? `<p class="hint">Possible matches — not a diagnosis</p>` + cs.map(condHTML).join("") : `<div class="card"><p>I couldn't match that. Try simpler words, or ask the AI on the Ask tab.</p></div>`);
}
$("#symGo").onclick = runSym; $("#symQ").onkeydown = e => { if (e.key === "Enter") runSym(); };

// ---------- first aid
const FA = [["❤️ CPR (adult not breathing)", "Call 108/112. Push hard and fast in the centre of the chest — 100–120 per minute, 5–6 cm deep. Don't stop until help arrives. Use an AED if available."],
 ["😮 Choking", "If they can't cough or speak: 5 firm back blows between the shoulder blades, then 5 abdominal thrusts (Heimlich). Repeat. Call 112 if it doesn't clear."],
 ["🔥 Burns", "Cool under running tap water for 20 minutes. Remove rings. Cover with cling film or clean cloth. No ice, toothpaste or butter. Hospital for large, deep, face or hand burns."],
 ["🩸 Bleeding", "Press firmly on the wound with a clean cloth for 10 minutes without lifting. Raise the limb. Call 108 if it doesn't stop."],
 ["🐍 Snake bite", "Keep calm and still, remove rings, keep the limb below heart level, go to hospital immediately for anti-venom. No cutting, sucking or tight tourniquet."],
 ["🌡️ High fever in a child", "Paracetamol syrup by weight (15 mg/kg), light clothes, fluids. Hospital for babies under 3 months, fits, drowsiness, rash or breathing trouble."],
 ["☀️ Heat stroke", "Move to shade, cool with water and fan, ice packs in armpits/groin, call 108."],
 ["🤕 Head injury", "Hospital if they were knocked out, vomit, are confused, drowsy, have a severe headache or bleeding from ear/nose."]];
$("#firstAid").innerHTML = `<div class="card"><h2>First aid</h2>${FA.map(([t, x]) => `<details class="acc"><summary>${t}</summary><div class="lt">${x}</div></details>`).join("")}</div>`;

// ---------- chat
const chat = $("#chat");
// ---------- chat sessions, saved only in this browser (localStorage) — never uploaded
const store = { get: k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
let chats = store.get("zcChats") || [], cur = null;
const saveChats = () => store.set("zcChats", chats.slice(0, 60));
function persist() {
  if (!cur.m.length) return;
  cur.at = Date.now(); if (!cur.title || cur.title === "New chat") cur.title = (cur.m.find(x => x.r === "me")?.t || "Chat").slice(0, 48);
  if (!chats.includes(cur)) chats.unshift(cur); chats.sort((a, b) => b.at - a.at); saveChats(); drawList();
}
function openChat(c) { cur = c; $("#welcome").style.display = c.m.length ? "none" : ""; chat.innerHTML = cur.m.map(x => `<div class="msg ${x.r}"><div class="b">${x.h}</div></div>`).join(""); chat.lastElementChild?.scrollIntoView({ block: "end" }); }
function newChat(focus) { openChat({ id: Date.now().toString(36), title: "New chat", at: Date.now(), m: [] }); if (focus === true) $("#q").focus(); }
const ago = t => { const s = (Date.now() - t) / 1000; return s < 3600 ? Math.max(1, Math.round(s / 60)) + " min ago" : s < 86400 ? Math.round(s / 3600) + " h ago" : new Date(t).toLocaleDateString(); };
function drawList() {
  const l = $("#chatList"); if (!l) return;
  l.innerHTML = chats.length ? chats.map(c => `<div class="ci${c === cur ? " on" : ""}" data-id="${c.id}"><span><b>${esc(c.title)}</b><small>${ago(c.at)} · ${c.m.length} messages</small></span><button data-del="${c.id}" aria-label="Delete">🗑</button></div>`).join("") : `<p class="sub">No saved chats yet.</p>`;
}
const PANEL = `<div class="card"><div style="display:flex;align-items:center;gap:8px"><h3 style="margin:0;flex:1">Your chats</h3><button class="btn" id="newBtn2" style="padding:8px 12px">＋ New</button></div>
<p class="sub" style="font-size:12.5px">🔒 Saved only in this browser on this device — never uploaded. Nobody on another device or network can see them.</p><div id="chatList"></div>
<div class="chips" style="margin-top:10px"><button class="chip" id="clearAll">Delete all chats</button><button class="chip" id="aiOff">Turn AI off</button></div></div>`;
const wide = matchMedia("(min-width:1040px)");
function mountPanel() { (wide.matches ? $("#side") : $("#drawerPanel")).innerHTML = PANEL; (wide.matches ? $("#drawerPanel") : $("#side")).innerHTML = ""; wirePanel(); drawList(); }
$("#chatsBtn").onclick = () => { $("#drawer").classList.add("open"); drawList(); };
$("#drawer").onclick = e => { if (e.target.id === "drawer") $("#drawer").classList.remove("open"); };
$("#newBtn").onclick = () => newChat(true);
function wirePanel() {
  $("#newBtn2").onclick = () => { newChat(true); $("#drawer").classList.remove("open"); };
  $("#clearAll").onclick = () => { if (confirm("Delete all your saved chats on this device?")) { chats = []; saveChats(); newChat(); drawList(); } };
  $("#aiOff").onclick = () => { localStorage.zcAiOff = "1"; AI.on = false; aiBox(); };
}
document.addEventListener("click", e => { if (!e.target.closest("#chatList")) return;
  const d = e.target.closest("[data-del]"); if (d) { chats = chats.filter(c => c.id !== d.dataset.del); saveChats(); if (cur.id === d.dataset.del) newChat(); drawList(); return; }
  const c = chats.find(x => x.id === e.target.closest(".ci")?.dataset.id); if (c) { openChat(c); $("#drawer").classList.remove("open"); show("ask"); }
});
wide.addEventListener("change", mountPanel);
const ASK = ["Fever and body ache since yesterday", "What is Dolo 650?", "Acidity after dinner", "Diet for diabetes", "Home remedy for cough", "Pan 40 side effects"];
$("#askChips").innerHTML = ASK.map(x => `<button class="chip">${x}</button>`).join("");
$("#askChips").onclick = e => { if (e.target.matches(".chip")) { $("#q").value = e.target.textContent; send(); } };
function add(who, html, text) {
  const d = document.createElement("div"); d.className = "msg " + who; d.innerHTML = `<div class="b">${html}</div>`; chat.appendChild(d); d.scrollIntoView({ behavior: "smooth", block: "end" });
  $("#welcome").style.display = "none";
  const rec = { r: who, h: html, t: text ?? d.innerText.slice(0, 1500) }; cur.m.push(rec); persist(); d.firstChild.rec = rec; return d.firstChild;
}
function md(t) {
  t = esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/^#{1,4}\s*(.+)$/gm, "<h4>$1</h4>");
  return t.split(/\n{2,}/).map(b => /^\s*([-*•]|\d+\.)\s/m.test(b) ? b.replace(/^(?!\s*([-*•]|\d+\.)\s)(.+)$/gm, "<p>$2</p>").replace(/^\s*(?:[-*•]|\d+\.)\s+(.+)$/gm, "<li>$1</li>").replace(/(<li>.*<\/li>)/s, "<ul>$1</ul>") : b.startsWith("<h4>") ? b.replace(/\n/g, "<br>") : `<p>${b.replace(/\n/g, "<br>")}</p>`).join("");
}
function findMedIn(text) {
  const t = " " + norm(text) + " ";
  for (const b of Object.keys(BR).sort((a, b) => b.length - a.length)) if (t.includes(" " + b + " ")) return b;
  const m = t.match(/\b(?:what is|about|side effects of|dose of|uses of|use of|tell me about|info on)\s+([a-z0-9 .-]{3,30}?)(?:\s+(?:tablet|used|for|side|dose|uses)|\?|$)/);
  if (m) return m[1].trim();
  const generics = ["paracetamol", "ibuprofen", "aspirin", "cetirizine", "metformin", "amoxicillin", "azithromycin", "omeprazole", "pantoprazole", "diclofenac", "levothyroxine", "amlodipine", "atorvastatin", "montelukast", "ondansetron", "loperamide", "dextromethorphan", "fexofenadine", "losartan", "telmisartan", "ciprofloxacin", "metronidazole", "prednisolone", "insulin", "salbutamol", "ranitidine", "famotidine", "domperidone", "albendazole", "fluconazole", "clotrimazole"];
  return generics.find(g => t.includes(g)) || null;
}
// Unknown words: ask openFDA whether any of them is a medicine.
async function guessMed(text) {
  const words = cleanName(text).split(" ").filter(w => w.length >= 5 && !/^(fever|pain|about|what|which|tablet|medicine|having|since|after|before|night|morning|stomach|headache|throat|cough|daily|taking|should|could|would|there|their|these|those)$/.test(w)).slice(0, 3);
  for (const w of words) { const L = await fda(w); if (L) return w; }
  return null;
}
async function send() {
  const q = $("#q").value.trim(); if (!q) return; $("#q").value = ""; add("me", esc(q), q);
  const em = emergency(q); if (em.length) add("ai", emHTML(em).replace(/class="card red"/g, 'class="red"'));
  const conds = matchConds(q, 2);
  let medName = findMedIn(q); if (!medName && !conds.length && !em.length) medName = await guessMed(q);
  let med = null; if (medName) med = await medInfo(medName).catch(() => null);
  if (AI.engine) return aiAnswer(q, med, conds);
  if (med) add("ai", medHTML(med).replace('class="card"', 'class=""'));
  else if (conds.length) add("ai", `<p class="sub">Possible match — not a diagnosis:</p>` + conds.map(c => condHTML(c).replace('class="card"', 'class=""')).join("<hr>"));
  else if (!em.length) add("ai", `<p>I couldn't find that in my offline guide. Try the <b>Medicines</b> or <b>Symptoms</b> tab, or turn on the <b>AI assistant</b> above for free-form questions.</p>`);
}
$("#send").onclick = send; $("#q").onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } };
window.zcAskAbout = n => { show("ask"); $("#q").value = `Tell me about ${n}: uses, dose, side effects and precautions`; send(); };

// ---------- AI assistant (cloud, Cloudflare Workers AI — nothing is downloaded to the device)
const AI = { url: window.ZC_AI_URL || "", on: localStorage.zcAiOff !== "1" };
Object.defineProperty(AI, "engine", { get: () => AI.url && AI.on });
const SYS = `You are Zestcare, a careful, friendly health assistant (not a doctor). Answer in clear simple English, under 220 words, with short headings and bullet points.
For symptoms give: possible common causes (say it is not a diagnosis), self-care, common over-the-counter medicines with typical adult doses and key cautions, what to eat and avoid, then optional "Ayurveda (traditional)" and "Homeopathy (no proven benefit beyond placebo)" lines, and "See a doctor if" red flags.
For medicines give: what it is, uses, usual adult dose, side effects, who should avoid it, interactions.
Rules: never prescribe antibiotics, steroids, sleeping pills, opioids or other prescription-only medicines — say a doctor must decide. Ask about age, pregnancy, allergies and other illnesses when it matters. For emergencies tell them to call 108/112. Users are mostly in India, where dengue, malaria and typhoid are common causes of fever — never call them rare. Prefer the doses in the REFERENCE below; never invent unusual doses. If unsure, say so.`;
function aiBox() {
  $("#aiBox").innerHTML = !AI.url ? `<span class="ico">🤖</span><span><b>AI assistant — coming soon</b><br><span class="sub" style="font-size:13px">Medicines, symptoms and SOS work right now.</span></span>`
    : AI.on ? `<span class="ico">🤖</span><span><b>AI assistant is on</b><br><span class="sub" style="font-size:13px">Ask anything in your own words. Chats stay only in this browser.</span></span>`
    : `<b>🤖 AI assistant is off</b> <button class="chip" id="aiOn">Turn on</button>`;
  $("#aiOn") && ($("#aiOn").onclick = () => { localStorage.removeItem("zcAiOff"); AI.on = true; aiBox(); });
  $("#aiPill").textContent = AI.engine ? "AI on" : "AI off";
}
async function aiAnswer(q, med, conds) {
  let ref = "";
  for (const c of conds) ref += `\n[${c.n}] ${c.about} Red flags: ${c.red.join("; ")}. Self-care: ${c.self.join("; ")}. OTC: ${c.otc.map(o => o.g + " " + o.d).join("; ") || "none — needs doctor"}. ${c.warn || ""} Eat: ${c.eat.join(", ")}. Avoid: ${c.avoid.join(", ")}. Ayurveda: ${c.ay.join(", ")}. Homeopathy: ${c.ho.join(", ")}.`;
  if (med) { ref += `\n[Medicine ${med.brand || med.main}] contains ${med.generic}.`; const L = med.label; if (L) for (const k of ["indications_and_usage", "purpose", "dosage_and_administration", "directions", "contraindications", "warnings", "adverse_reactions"]) if (L[k]) ref += ` ${k}: ${L[k][0].slice(0, 500)}`; if (med.wk?.extract) ref += ` Summary: ${med.wk.extract.slice(0, 500)}`; }
  const hist = cur.m.filter(x => x.t && !x.sys).slice(-7, -0 || undefined).map(x => ({ role: x.r === "me" ? "user" : "assistant", content: x.t.slice(0, 1200) }));
  const box = add("ai", `<span class="typing"><i></i><i></i><i></i></span>`, "");
  const msgs = [{ role: "system", content: SYS + (ref ? "\n\nREFERENCE:" + ref : "") }, ...hist];
  let out = "", err = "";
  try {
    const r = await fetch(AI.url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: msgs }) });
    if (!r.ok) { let m = ""; try { m = (await r.json()).error; } catch {} throw new Error(m || "AI unavailable (" + r.status + ")"); }
    const rd = r.body.getReader(), dec = new TextDecoder(); let buf = "";
    for (;;) {
      const { value, done } = await rd.read(); if (done) break;
      buf += dec.decode(value, { stream: true }); const lines = buf.split("\n"); buf = lines.pop();
      for (const l of lines) { const d = l.replace(/^data:\s*/, "").trim(); if (!d || d === "[DONE]" || !l.startsWith("data:")) continue; try { const j = JSON.parse(d); out += j.response ?? j.choices?.[0]?.delta?.content ?? ""; } catch {} }
      box.innerHTML = md(out);
    }
  } catch (e) { err = e.message || String(e); }
  const verified = (med ? medHTML(med).replace('class="card"', 'class=""') : "") + conds.map(c => condHTML(c).replace('class="card"', 'class=""')).join("<hr>");
  box.innerHTML = (err && !out ? `<p>Sorry — ${esc(err)}</p><p class="sub">Here is the checked guide instead:</p>` : md(out)) + `<p class="sub" style="font-size:12px;margin-top:8px">AI can be wrong. Not medical advice — confirm with a doctor or pharmacist.</p>` + (verified ? `<details class="acc"><summary>📗 Zestcare checked guide (doses & warnings)</summary>${verified}</details>` : "");
  box.rec.h = box.innerHTML; box.rec.t = out; persist();
}
mountPanel(); newChat(); if (chats[0] && Date.now() - chats[0].at < 6 * 3600e3) openChat(chats[0]); drawList();
{ const h = new Date().getHours(); $("#greet").textContent = (h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening") + " 👋"; }
document.querySelectorAll(".tile").forEach(t => t.onclick = () => { if (t.dataset.go) show(t.dataset.go); else { $("#q").value = t.dataset.ask; send(); } });
const qa = $("#q"); qa.addEventListener("input", () => { qa.style.height = "42px"; qa.style.height = Math.min(140, qa.scrollHeight) + "px"; });
$("#medList").innerHTML = Object.keys(BR).filter(k => k.length > 3).map(k => `<option value="${k.replace(/\b./g, c => c.toUpperCase())}">`).join("");
aiBox();
