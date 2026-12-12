// Zestcare — medicines, symptoms, first aid and a private on-device AI (WebLLM). © 2026 Abhiram Upadrashta · Mr Zestaro & Co · MIT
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
  return `<div class="card"><h2>${esc(c.n)}</h2><p>${esc(c.about)}</p>
  <div class="red"><h3>⚠️ See a doctor urgently if</h3>${li(c.red)}</div>
  <h3>🏠 Self-care</h3>${li(c.self)}
  <h3>💊 Common over-the-counter medicines (adults)</h3>${c.otc.length ? `<div class="med">${c.otc.map(m => `<div><b>${esc(m.g)}</b>${esc(m.d)}${m.w ? `<div class="sub">${esc(m.w)}</div>` : ""}</div>`).join("")}</div>` : `<p class="sub">No safe self-medication — this needs a doctor's prescription.</p>`}
  ${c.warn ? `<div class="amb">⚠️ ${esc(c.warn)}</div>` : ""}
  <div class="amb">Check the label, your allergies and other medicines. Children, pregnancy, breastfeeding, elderly, kidney/liver disease: ask a doctor or pharmacist first.</div>
  <h3>🥗 Diet</h3><p><b>Eat:</b> ${esc(c.eat.join(" · "))}</p><p><b>Avoid:</b> ${esc(c.avoid.join(" · "))}</p>
  <div class="trad"><h3>🌿 Ayurveda</h3>${li(c.ay)}<p class="sub">${esc(window.ZC_AY_NOTE)}</p></div>
  <div class="trad"><h3>💧 Homeopathy</h3>${li(c.ho)}<p class="sub">${esc(window.ZC_HO_NOTE)}</p></div></div>`;
}
function matchConds(text, n = 3) {
  const t = " " + norm(text) + " ";
  return KB.map(c => ({ c, s: c.k.reduce((a, k) => a + (t.includes(" " + k + " ") || t.includes(k) ? k.split(" ").length + 1 : 0), 0) + (t.includes(c.n.toLowerCase()) ? 3 : 0) }))
    .filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, n).map(x => x.c);
}
function emergency(text) { const t = norm(text); return window.ZC_EMERGENCY.filter(e => e.k.some(k => t.includes(k))); }
const emHTML = es => es.map(e => `<div class="card red"><h3>🚨 Emergency</h3><p>${esc(e.t)}</p><p><a class="btn" style="text-decoration:none;display:inline-block;background:var(--red)" href="tel:112">Call 112</a> <a class="btn alt" style="text-decoration:none;display:inline-block;border-color:var(--red);color:var(--red)" href="tel:108">Ambulance 108</a></p></div>`).join("");

// ---------- medicines (openFDA + Wikipedia)
function resolveMed(q) {
  const n = norm(q).replace(/\b(\d+\s?(mg|ml|mcg|g))\b/g, "").replace(/\b(tablet|tablets|tab|syrup|capsule|cap|injection|cream|gel|drops)\b/g, "").trim();
  const keys = [n, n.replace(/\s?\d+$/, "").trim(), n.split(" ")[0]];
  for (const k of keys) if (BR[k]) return { brand: q, generic: BR[k] };
  return { brand: null, generic: n };
}
async function fda(name) {
  name = US[name] ?? name; if (!name) return null;
  const f = ["openfda.generic_name", "openfda.brand_name", "openfda.substance_name"];
  for (const k of f) {
    try { const r = await fetch(`https://api.fda.gov/drug/label.json?search=${k}:"${encodeURIComponent(name)}"&limit=1`); if (r.ok) { const j = await r.json(); if (j.results?.[0]) return j.results[0]; } } catch {}
  }
  return null;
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
  const secs = L ? SECS.filter(([k]) => L[k]?.[0]).map(([k, t], i) => { const x = L[k][0].replace(/^\s*[A-Z0-9 &]+:?\s/, ""); return `<details ${i < 3 ? "open" : ""}><summary>${t}</summary><div class="lt">${esc(x.length > 1800 ? x.slice(0, 1800) + "…" : x)}</div></details>`; }).join("") : "";
  return `<div class="card"><h2>${esc(m.brand || m.main.replace(/^./, c => c.toUpperCase()))}</h2>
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
$("#symChips").innerHTML = SYMS.map(s => `<button class="chip">${s}</button>`).join("");
$("#symChips").onclick = e => { if (!e.target.matches(".chip")) return; const s = e.target.textContent; on.has(s) ? on.delete(s) : on.add(s); e.target.classList.toggle("on"); runSym(); };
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
$("#firstAid").innerHTML = `<div class="card"><h2>First aid</h2>${FA.map(([t, x]) => `<details><summary>${t}</summary><div class="lt">${x}</div></details>`).join("")}</div>`;

// ---------- chat
const chat = $("#chat"), hist = [];
const ASK = ["Fever and body ache since yesterday", "What is Dolo 650?", "Acidity after dinner", "Diet for diabetes", "Home remedy for cough", "Pan 40 side effects"];
$("#askChips").innerHTML = ASK.map(x => `<button class="chip">${x}</button>`).join("");
$("#askChips").onclick = e => { if (e.target.matches(".chip")) { $("#q").value = e.target.textContent; send(); } };
function add(who, html) { const d = document.createElement("div"); d.className = "msg " + who; d.innerHTML = `<div class="b">${html}</div>`; chat.appendChild(d); d.scrollIntoView({ behavior: "smooth", block: "end" }); return d.firstChild; }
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
async function send() {
  const q = $("#q").value.trim(); if (!q) return; $("#q").value = ""; add("me", esc(q));
  const em = emergency(q); if (em.length) add("ai", emHTML(em).replace(/class="card red"/g, 'class="red"'));
  const medName = findMedIn(q), conds = matchConds(q, 2);
  let med = null; if (medName) med = await medInfo(medName).catch(() => null);
  if (AI.engine) return aiAnswer(q, med, conds);
  if (med) add("ai", medHTML(med).replace('class="card"', 'class=""'));
  else if (conds.length) add("ai", `<p class="sub">Possible match — not a diagnosis:</p>` + conds.map(c => condHTML(c).replace('class="card"', 'class=""')).join("<hr>"));
  else if (!em.length) add("ai", `<p>I couldn't find that in my offline guide. Try the <b>Medicines</b> or <b>Symptoms</b> tab, or turn on the <b>AI assistant</b> above for free-form questions.</p>`);
}
$("#send").onclick = send; $("#q").onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } };
window.zcAskAbout = n => { show("ask"); $("#q").value = `Tell me about ${n}: uses, dose, side effects and precautions`; send(); };

// ---------- on-device AI (WebLLM)
const AI = { engine: null, loading: false };
const MODELS = [{ id: "Qwen2.5-1.5B-Instruct-q4f16_1-MLC", label: "Quick", size: "≈1 GB" }, { id: "Llama-3.2-3B-Instruct-q4f16_1-MLC", label: "Smarter", size: "≈2 GB" }, { id: "Phi-3.5-mini-instruct-q4f16_1-MLC", label: "Best (Phi-3.5)", size: "≈2.2 GB" }];
const SYS = `You are Zestcare, a careful, friendly health assistant (not a doctor). Answer in clear simple English, under 220 words, with short headings and bullet points.
For symptoms give: possible common causes (say it is not a diagnosis), self-care, common over-the-counter medicines with typical adult doses and key cautions, what to eat and avoid, then optional "Ayurveda (traditional)" and "Homeopathy (no proven benefit beyond placebo)" lines, and "See a doctor if" red flags.
For medicines give: what it is, uses, usual adult dose, side effects, who should avoid it, interactions.
Rules: never prescribe antibiotics, steroids, sleeping pills, opioids or other prescription-only medicines — say a doctor must decide. Ask about age, pregnancy, allergies and other illnesses when it matters. For emergencies tell them to call 108/112. Prefer the REFERENCE facts below; if unsure, say so.`;
function aiBox() {
  const gpu = !!navigator.gpu;
  const cached = localStorage.zcModel;
  $("#aiBox").innerHTML = AI.engine ? `<b>🤖 AI assistant is on</b> <span class="sub">— runs privately on this device (${esc(AI.label)}). Free-form questions welcome.</span>`
   : !gpu ? `<b>🤖 Private AI assistant</b><p class="sub">The on-device AI needs WebGPU — use Chrome or Edge on a laptop/desktop, or recent Chrome on Android. The medicine and symptom guides above work everywhere.</p>${ANDROID ? `<button class="btn alt" onclick="ZestcareAndroid.openUrl('https://zestaro.foo.ng/Zestcare/app/')">Open in Chrome</button>` : ""}`
   : `<b>🤖 Turn on the private AI assistant</b><p class="sub">A free open-source AI model downloads once and then runs fully on your device — your questions never leave it. ${cached ? "Already downloaded — starts in seconds." : "Use Wi-Fi."}</p><div class="chips">${MODELS.map((m, i) => `<button class="chip" data-m="${i}">${m.label} · ${m.size}</button>`).join("")}</div><div class="bar"><i id="aiBar"></i></div><div class="sub" id="aiMsg"></div>`;
  $("#aiBox").querySelectorAll("[data-m]").forEach(b => b.onclick = () => loadAI(+b.dataset.m));
  $("#aiPill").textContent = AI.engine ? "AI on" : "AI off";
}
async function loadAI(i) {
  if (AI.loading) return; AI.loading = true; const m = MODELS[i];
  try {
    $("#aiMsg").textContent = "Starting…";
    const webllm = await import("https://esm.run/@mlc-ai/web-llm");
    AI.engine = await webllm.CreateMLCEngine(m.id, { initProgressCallback: p => { $("#aiBar") && ($("#aiBar").style.width = Math.round((p.progress || 0) * 100) + "%"); $("#aiMsg") && ($("#aiMsg").textContent = p.text || ""); } });
    AI.label = m.label; localStorage.zcModel = i; aiBox(); add("ai", "<p>✅ AI assistant ready. Ask me anything about medicines, symptoms, diet or wellness.</p>");
  } catch (e) { $("#aiMsg").textContent = "Couldn't start the AI: " + (e.message || e) + ". Try the Quick model, or a desktop browser with WebGPU."; AI.engine = null; }
  AI.loading = false;
}
async function aiAnswer(q, med, conds) {
  let ref = "";
  for (const c of conds) ref += `\n[${c.n}] ${c.about} Red flags: ${c.red.join("; ")}. Self-care: ${c.self.join("; ")}. OTC: ${c.otc.map(o => o.g + " " + o.d).join("; ") || "none — needs doctor"}. ${c.warn || ""} Eat: ${c.eat.join(", ")}. Avoid: ${c.avoid.join(", ")}. Ayurveda: ${c.ay.join(", ")}. Homeopathy: ${c.ho.join(", ")}.`;
  if (med) { ref += `\n[Medicine ${med.brand || med.main}] contains ${med.generic}.`; const L = med.label; if (L) for (const k of ["indications_and_usage", "purpose", "dosage_and_administration", "directions", "contraindications", "warnings", "adverse_reactions"]) if (L[k]) ref += ` ${k}: ${L[k][0].slice(0, 500)}`; if (med.wk?.extract) ref += ` Summary: ${med.wk.extract.slice(0, 500)}`; }
  const box = add("ai", `<span class="dots">Thinking</span>`);
  hist.push({ role: "user", content: q });
  const msgs = [{ role: "system", content: SYS + (ref ? "\n\nREFERENCE:" + ref : "") }, ...hist.slice(-6)];
  let out = "";
  try {
    const stream = await AI.engine.chat.completions.create({ messages: msgs, stream: true, temperature: 0.3, max_tokens: 600 });
    for await (const ch of stream) { out += ch.choices[0]?.delta?.content || ""; box.innerHTML = md(out); }
  } catch (e) { box.innerHTML = "Sorry, the AI hit an error: " + esc(e.message || e); }
  box.innerHTML = md(out) + `<p class="sub" style="font-size:12px;margin-top:8px">AI can be wrong. Not medical advice — confirm with a doctor or pharmacist.</p>`;
  hist.push({ role: "assistant", content: out });
}
aiBox();
if (localStorage.zcModel && navigator.gpu) loadAI(+localStorage.zcModel);
