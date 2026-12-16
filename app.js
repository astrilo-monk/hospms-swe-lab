"use strict";
/* HMIS demo prototype — Group 3 (Hospital Management Information System).
   Structure follows the Level-1 DFD stores/processes and the UML class diagram:
   User → Patient / Doctor / Admin (+ Pharmacist), Appointment, Prescription, Test, Bill, Medicine.
   All data is fictional and kept in localStorage (falls back to memory if unavailable). */

const APP_VERSION = "3";
const STORE_KEY = "hmis.demo.v3";
const LOW_STOCK = 20;

// ─── helpers ────────────────────────────────────────────────────
const $ = (id) => document.getElementById(id);
const show = (id) => $(id).classList.remove("hidden");
const hide = (id) => $(id).classList.add("hidden");
const hideErrors = (...ids) => ids.forEach(hide);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const money = (n) => "₹" + Number(n).toFixed(2);
const pad = (n, w = 2) => String(n).padStart(w, "0");
const isoDate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayISO = () => isoDate(new Date());
const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return isoDate(d); };
const compact = (iso) => iso.slice(0, 10).replace(/-/g, "");
function fmtDate(v) {
  const d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(v + "T00:00:00") : new Date(v);
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
function fmtDateTime(v) {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
const isValidEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const isValidPatientId = (p) => /^P-\d+$/.test(p);
// Accepts "P-1001", "p1001", "1001" → "P-1001"
const normalizePid = (raw) => { const m = raw.trim().match(/^p?-?\s*(\d+)$/i); return m ? `P-${m[1]}` : raw.trim().toUpperCase(); };

// Safe binding: a missing element never stops the rest of the app from starting.
const missing = [];
function on(id, evt, fn) {
  const el = $(id);
  if (!el) { missing.push(id); return; }
  el.addEventListener(evt, fn);
}
function reportProblem(msg) {
  const box = $("app-error");
  if (!box) return;
  box.textContent = msg;
  box.classList.remove("hidden");
}
window.addEventListener("error", (e) => reportProblem(`Something went wrong: ${e.message}. Reload the page; if it persists, re-upload ALL project files.`));

// ─── data store ─────────────────────────────────────────────────
function seedDB() {
  return {
    version: 3,
    users: [
      { name: "Dr. Demo", role: "Doctor", department: "General Medicine", email: "doctor@example.org", password: "demo", onDuty: true },
      { name: "Dr. Meera Iyer", role: "Doctor", department: "Cardiology", email: "doctor2@example.org", password: "demo", onDuty: false },
      { name: "Pharmacist Demo", role: "Pharmacist", department: "Central Dispensary", email: "pharmacist@example.org", password: "demo" },
      { name: "Admin Demo", role: "Admin", department: "Hospital Administration", email: "admin@example.org", password: "demo" },
      { name: "Patient One", role: "Patient", department: "OPD Patient", email: "patient@example.org", password: "demo", patientId: "P-1001" },
      { name: "Patient Two", role: "Patient", department: "OPD Patient", email: "patient2@example.org", password: "demo", patientId: "P-1002" }
    ],
    departments: ["General Medicine", "Cardiology", "Central Dispensary", "Hospital Administration", "OPD Patient"],
    medicines: [
      { id: "M-01", name: "Paracetamol 650mg", price: 25.0, stock: 120 },
      { id: "M-02", name: "Amoxicillin 500mg", price: 85.0, stock: 45 },
      { id: "M-03", name: "Cetirizine 10mg", price: 32.5, stock: 80 },
      { id: "M-04", name: "Pantoprazole 40mg", price: 60.0, stock: 0 },
      { id: "M-05", name: "Azithromycin 500mg", price: 110.0, stock: 30 }
    ],
    labTests: ["Complete Blood Count (CBC)", "Lipid Profile", "Thyroid Function (TFT)", "Blood Sugar Fasting", "Chest X-Ray"],
    patients: {
      "P-1001": { id: "P-1001", name: "Patient One", age: 22, phone: "", gender: "Not specified", bloodGroup: "Not specified", history: "Fictional demo record only. No real patient information." },
      "P-1002": { id: "P-1002", name: "Patient Two", age: 34, phone: "", gender: "Not specified", bloodGroup: "Not specified", history: "Fictional demo record only. No real patient information." }
    },
    prescriptions: [
      { rxNo: "RX-20260910-001", patientId: "P-1001", date: "2026-09-10", doctor: "Dr. Demo", notes: "Seasonal allergy with mild fever.", followUp: "",
        meds: [{ name: "Paracetamol 650mg", dosage: "1-0-1 SOS", duration: "3 days", dispensed: false }, { name: "Cetirizine 10mg", dosage: "0-0-1 at night", duration: "5 days", dispensed: false }],
        tests: [{ name: "Complete Blood Count (CBC)", status: "Completed", result: "Within normal limits (demo)" }] },
      { rxNo: "RX-20260814-009", patientId: "P-1001", date: "2026-08-14", doctor: "Dr. Demo", notes: "Acidity.", followUp: "",
        meds: [{ name: "Pantoprazole 40mg", dosage: "1-0-0 before breakfast", duration: "7 days", dispensed: true }], tests: [] },
      { rxNo: "RX-20260912-004", patientId: "P-1002", date: "2026-09-12", doctor: "Dr. Demo", notes: "Throat infection.", followUp: "",
        meds: [{ name: "Azithromycin 500mg", dosage: "1-0-0 after lunch", duration: "3 days", dispensed: false }],
        tests: [{ name: "Lipid Profile", status: "Pending", result: "" }] }
    ],
    appointments: [
      { id: "AP-1", patientId: "P-1001", date: addDays(7), doctor: "Dr. Demo", dept: "General Medicine", reason: "Routine check-up", status: "Confirmed" }
    ],
    bills: [
      { billNo: "BL-20260814-099", patientId: "P-1001", rxNo: "RX-20260814-009", time: "2026-08-14T10:00:00", by: "Pharmacist Demo",
        items: [{ name: "Pantoprazole 40mg", price: 60 }], subtotal: 60, discountLabel: "General OPD", discountPct: 0, discountAmt: 0, gstPct: 5, gstAmt: 3, total: 63 }
    ],
    restocks: [],
    equipment: [
      { id: "EQ-1", name: "ECG Machine", status: "Operational" },
      { id: "EQ-2", name: "Ventilator (ICU-2)", status: "Under Maintenance" },
      { id: "EQ-3", name: "X-Ray Unit", status: "Operational" }
    ],
    discountRules: [
      { category: "General OPD", discount: 0 },
      { category: "Senior Citizen (60+)", discount: 15 },
      { category: "Hospital Staff / Student", discount: 20 }
    ],
    gstRate: 5,
    counters: { rx: 4, bill: 119, patient: 1002, appt: 1, equip: 3, restock: 0 }
  };
}

let storageOK = true;
function loadDB() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (raw) { const d = JSON.parse(raw); if (d && d.version === 3) return d; }
  } catch (e) { storageOK = false; }
  return seedDB();
}
function saveDB() {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(DB)); storageOK = true; }
  catch (e) { storageOK = false; }
  $("storage-warning").classList.toggle("hidden", storageOK);
  return storageOK;
}
let DB = loadDB();
const nextId = (kind) => ++DB.counters[kind];

// ─── session state ──────────────────────────────────────────────
let currentUser = null;
let docLoadedPatient = null;
let docDraftMeds = [];
let docSelectedTests = new Set();
let pharmLoadedPatient = null;

const doctors = () => DB.users.filter((u) => u.role === "Doctor");
const billsFor = (pid) => DB.bills.filter((b) => b.patientId === pid).sort((a, b) => b.time.localeCompare(a.time));
const rxFor = (pid) => DB.prescriptions.filter((r) => r.patientId === pid);
const medByName = (n) => DB.medicines.find((m) => m.name === n);
const badge = (text, cls = "") => `<span class="badge ${cls}">${esc(text)}</span>`;
const stockBadge = (m) => m.stock <= 0 ? badge("Out of Stock", "low") : m.stock < LOW_STOCK ? badge(`Low (${m.stock})`, "warn") : badge(`In Stock (${m.stock})`, "ok");
const testBadge = (t) => badge(t.status, t.status === "Completed" ? "ok" : "warn");

// ─── login / session ────────────────────────────────────────────
function initLogin() {
  $("demo-account-list").innerHTML = DB.users.map((u) => `
    <button type="button" class="demo-btn" data-action="fill-login" data-email="${esc(u.email)}">
      <strong>${esc(u.role)}</strong><span>${esc(u.name)}</span>
    </button>`).join("");
}

function loginAs(user) {
  currentUser = user;
  hide("login-view");
  show("topbar");
  $("active-role-badge").textContent = user.role;
  $("active-user-name").textContent = user.name;
  ["doctor-view", "pharmacy-view", "admin-view", "patient-view"].forEach(hide);
  const views = { Doctor: ["doctor-view", initDoctorConsole], Pharmacist: ["pharmacy-view", initPharmacyConsole], Admin: ["admin-view", initAdminConsole], Patient: ["patient-view", initPatientConsole] };
  const [view, init] = views[user.role];
  show(view);
  init();
  window.scrollTo(0, 0);
}

function logout() {
  currentUser = null;
  docLoadedPatient = null; pharmLoadedPatient = null; docDraftMeds = []; docSelectedTests.clear();
  ["doctor-view", "pharmacy-view", "admin-view", "patient-view", "topbar"].forEach(hide);
  closeBillModal();
  ["doc-patient-id", "pharm-patient-id", "doc-notes", "doc-followup", "doc-med-dosage", "doc-med-duration"].forEach((id) => { $(id).value = ""; });
  show("login-view");
  $("login-form").reset();
  hideErrors("login-error", "login-empty-error", "login-email-format-error");
}

function onLoginSubmit(e) {
  e.preventDefault();
  hideErrors("login-error", "login-empty-error", "login-email-format-error");
  const email = $("login-email").value.trim();
  const pwd = $("login-password").value;
  if (!email || !pwd) return show("login-empty-error");
  if (!isValidEmail(email)) return show("login-email-format-error");
  const user = DB.users.find((u) => u.email.toLowerCase() === email.toLowerCase() && u.password === pwd);
  if (!user) return show("login-error");
  loginAs(user);
}

// ─── DOCTOR ─────────────────────────────────────────────────────
function initDoctorConsole() {
  docLoadedPatient = null; docDraftMeds = []; docSelectedTests.clear();
  $("doc-med-select").innerHTML = DB.medicines.map((m) => `<option value="${esc(m.name)}">${esc(m.name)} (${m.stock > 0 ? "In Stock" : "Out of Stock"})</option>`).join("");
  $("doc-lab-options").innerHTML = DB.labTests.map((t) => `<span class="chip" data-action="toggle-test" data-test="${esc(t)}">${esc(t)}</span>`).join("");
  $("doc-followup").min = todayISO();
  resetDocPatientPanels();
  renderDocMeds();
  $("doc-rx-no").textContent = "—"; $("doc-rx-patient").textContent = "—";
  $("doc-rx-date").textContent = fmtDate(todayISO()); $("doc-rx-doctor").textContent = currentUser.name;
  hideErrors("doc-lookup-error", "doc-lookup-ok", "doc-pid-empty-error", "doc-pid-format-error", "doc-med-error", "doc-save-error", "doc-save-success", "reg-error", "reg-success");
  hide("doc-reg-form"); $("doc-reg-toggle").textContent = "+ Add patient";
  renderDocAppointments();
}

function resetDocPatientPanels() {
  $("doc-patient-history").innerHTML = `<span class="empty-state">No patient loaded yet — fetch a patient ID above.</span>`;
  $("doc-lab-status").innerHTML = `<span class="empty-state">Load a patient to see their lab tests.</span>`;
  $("doc-lab-total").textContent = "0";
}

function registerPatient(e) {
  e.preventDefault();
  hideErrors("reg-error", "reg-success");
  const fail = (msg) => { $("reg-error").textContent = msg; show("reg-error"); };
  const name = $("reg-name").value.trim();
  const ageRaw = $("reg-age").value.trim();
  const phone = $("reg-phone").value.trim();
  if (!name || !ageRaw) return fail("Name and age are required.");
  if (!/^\d+$/.test(ageRaw) || +ageRaw > 120) return fail("Enter a valid age (0–120).");
  if (phone && !/^\d{10}$/.test(phone)) return fail("Phone number must be 10 digits.");
  const id = `P-${nextId("patient")}`;
  DB.patients[id] = { id, name, age: +ageRaw, phone, gender: $("reg-gender").value, bloodGroup: $("reg-blood").value,
    history: $("reg-history").value.trim() || "New patient — no history recorded yet." };
  saveDB();
  $("doc-reg-form").reset();
  hide("doc-reg-form"); $("doc-reg-toggle").textContent = "+ Add patient";
  $("reg-success").textContent = `${name} registered with Patient ID ${id}. Loaded below — you can prescribe now.`;
  show("reg-success");
  $("doc-patient-id").value = id;
  fetchDocPatient();
}

function renderDocAppointments() {
  const mine = DB.appointments.filter((a) => a.doctor === currentUser.name && a.status !== "Cancelled" && a.status !== "Completed").sort((a, b) => a.date.localeCompare(b.date));
  $("doc-appt-count").textContent = mine.length;
  $("doc-appt-list").innerHTML = mine.length ? mine.map((a) => {
    const p = DB.patients[a.patientId];
    const actions = a.status === "Requested"
      ? `<button type="button" class="btn btn-sm btn-secondary" data-action="appt-status" data-id="${esc(a.id)}" data-status="Confirmed">Confirm</button>`
      : `<button type="button" class="btn btn-sm btn-secondary" data-action="appt-status" data-id="${esc(a.id)}" data-status="Completed">Mark done</button>`;
    return `<div class="list-item row-between">
      <div><strong>${esc(fmtDate(a.date))}</strong> · ${esc(p ? p.name : a.patientId)} (${esc(a.patientId)})<br><small class="muted">${esc(a.reason || "")}</small></div>
      <div class="row-gap">${badge(a.status, a.status === "Confirmed" ? "ok" : "warn")}${actions}
        <button type="button" class="btn btn-sm btn-outline" data-action="appt-status" data-id="${esc(a.id)}" data-status="Cancelled">Cancel</button>
        <button type="button" class="btn btn-sm btn-outline" data-action="quick-pid" data-target="doc-patient-id" data-pid="${esc(a.patientId)}" data-fetch="doc">Open</button></div>
    </div>`;
  }).join("") : `<div class="empty-state">No pending appointments.</div>`;
}

function fetchDocPatient() {
  hideErrors("doc-lookup-error", "doc-lookup-ok", "doc-pid-empty-error", "doc-pid-format-error", "doc-save-error", "doc-save-success");
  const raw = $("doc-patient-id").value.trim();
  docLoadedPatient = null;
  resetDocPatientPanels();
  if (!raw) return show("doc-pid-empty-error");
  const pid = normalizePid(raw);
  if (!isValidPatientId(pid)) return show("doc-pid-format-error");
  const pat = DB.patients[pid];
  if (!pat) return show("doc-lookup-error");
  docLoadedPatient = pat;
  $("doc-patient-id").value = pid;
  $("doc-rx-patient").textContent = `${pat.name} (${pat.id})`;
  renderDocHistory();
  renderDocLabs();
  $("doc-lookup-ok").textContent = `Loaded ${pat.name} (${pat.id}).`;
  show("doc-lookup-ok");
}

function renderDocHistory() {
  const pat = docLoadedPatient;
  const past = rxFor(pat.id).sort((a, b) => b.date.localeCompare(a.date));
  $("doc-patient-history").innerHTML = `
    <p><strong>${esc(pat.name)}</strong> · ${esc(pat.age)} yrs, ${esc(pat.gender)} · Blood Group: <strong>${esc(pat.bloodGroup)}</strong>${pat.phone ? ` · ${esc(pat.phone)}` : ""}</p>
    <p class="muted" style="margin-top:0.35rem">${esc(pat.history)}</p>
    <p style="margin-top:0.6rem;font-size:0.84rem"><strong>Past prescriptions:</strong> ${past.length} recorded</p>
    ${past.map((r) => `<div class="list-item"><div class="row-between"><strong>${esc(r.rxNo)}</strong><span>${esc(fmtDate(r.date))}</span></div>
      <small class="muted">By ${esc(r.doctor)}${r.notes ? ` · ${esc(r.notes)}` : ""}</small>
      <p>Medicines: ${esc(r.meds.map((m) => m.name).join(", ") || "None")}</p>
      ${r.followUp ? `<small class="muted">Follow-up: ${esc(fmtDate(r.followUp))}</small>` : ""}</div>`).join("")}`;
}

function renderDocLabs() {
  const items = [];
  rxFor(docLoadedPatient.id).forEach((r) => r.tests.forEach((t, i) => items.push({ r, t, i })));
  $("doc-lab-total").textContent = items.length;
  $("doc-lab-status").innerHTML = items.length ? items.map(({ r, t, i }) => `
    <div class="list-item"><div class="row-between"><span><strong>${esc(t.name)}</strong> <small class="muted">${esc(r.rxNo)}</small></span>${testBadge(t)}</div>
    ${t.status === "Completed"
      ? `<small class="muted">Result: ${esc(t.result)}</small>`
      : `<div class="inline-form" style="margin-top:0.4rem"><input type="text" placeholder="Enter result" data-result-input />
         <button type="button" class="btn btn-sm btn-secondary" data-action="save-result" data-rx="${esc(r.rxNo)}" data-idx="${i}">Record result</button></div>`}
    </div>`).join("") : `<div class="empty-state">No lab tests ordered for this patient.</div>`;
}

function renderDocMeds() {
  $("doc-med-count").textContent = docDraftMeds.length;
  $("doc-lab-count").textContent = docSelectedTests.size;
  $("doc-med-tbody").innerHTML = docDraftMeds.map((m, i) => `
    <tr><td>${esc(m.name)}</td><td>${esc(m.dosage)}</td><td>${esc(m.duration)}</td>
    <td><button type="button" class="btn btn-sm btn-outline" data-action="remove-med" data-idx="${i}">Remove</button></td></tr>`).join("");
}

// Duration: whole number of days only ("5" or "5 days").
function parseDuration(raw) {
  const t = raw.trim();
  if (!t) return { valid: false, error: "Duration is required. Enter a number of days (e.g. 5)." };
  const m = t.match(/^(\d+)\s*(days?)?$/i);
  if (!m) {
    if (/^-/.test(t)) return { valid: false, error: "Duration cannot be negative. Enter a positive number of days." };
    if (/^\d+\.\d+/.test(t)) return { valid: false, error: "Duration must be a whole number of days (e.g. 5), not a decimal." };
    if (/\d+\s*(weeks?|months?|hours?|hrs?|mins?|minutes?)/i.test(t)) return { valid: false, error: "Duration must be in days only (e.g. 5 or 5 days)." };
    return { valid: false, error: "Invalid duration. Enter a number of days (e.g. 5 or 5 days)." };
  }
  const n = parseInt(m[1], 10);
  if (n < 1) return { valid: false, error: "Duration must be at least 1 day." };
  if (n > 365) return { valid: false, error: "Duration cannot exceed 365 days." };
  return { valid: true, value: `${n} day${n === 1 ? "" : "s"}` };
}

function validateDosage(raw) {
  const t = raw.trim();
  if (!t) return { valid: false, error: "Dosage is required. Enter dosage instructions (e.g. 1-0-1 after food)." };
  if (/^\d+(\.\d+)?$/.test(t)) return { valid: false, error: "Dosage must include instructions, not just a number (e.g. 1-0-1 after food)." };
  if (t.length > 120) return { valid: false, error: "Dosage instructions are too long (max 120 characters)." };
  return { valid: true, value: t };
}

function addDocMed() {
  hide("doc-med-error");
  const fail = (msg) => { $("doc-med-error").textContent = msg; show("doc-med-error"); };
  const name = $("doc-med-select").value;
  const dosage = validateDosage($("doc-med-dosage").value);
  if (!dosage.valid) return fail(dosage.error);
  const duration = parseDuration($("doc-med-duration").value);
  if (!duration.valid) return fail(duration.error);
  if (docDraftMeds.some((m) => m.name === name)) return fail(`${name} is already added to this prescription.`);
  docDraftMeds.push({ name, dosage: dosage.value, duration: duration.value, dispensed: false });
  $("doc-med-dosage").value = ""; $("doc-med-duration").value = "";
  renderDocMeds();
}

function saveDocPrescription() {
  hideErrors("doc-med-error", "doc-save-error", "doc-save-success");
  const fail = (msg) => { $("doc-save-error").textContent = msg; show("doc-save-error"); };
  if (!docLoadedPatient) return fail("Load a patient first by entering a Patient ID above.");
  const notes = $("doc-notes").value.trim();
  const followUp = $("doc-followup").value;
  if (!notes) return fail("Enter the case summary before saving.");
  if (docDraftMeds.length === 0 && docSelectedTests.size === 0) return fail("Add at least one medicine or order a lab test before saving.");
  if (followUp && followUp < todayISO()) return fail("Follow-up date cannot be in the past.");

  const rxNo = `RX-${compact(todayISO())}-${pad(nextId("rx"), 3)}`;
  const rx = { rxNo, patientId: docLoadedPatient.id, date: todayISO(), doctor: currentUser.name, notes, followUp,
    meds: docDraftMeds.map((m) => ({ ...m })), tests: [...docSelectedTests].map((name) => ({ name, status: "Pending", result: "" })) };
  DB.prescriptions.unshift(rx);
  if (followUp) {
    DB.appointments.push({ id: `AP-${nextId("appt")}`, patientId: docLoadedPatient.id, date: followUp, doctor: currentUser.name,
      dept: currentUser.department, reason: `Follow-up (${rxNo})`, status: "Confirmed" });
  }
  saveDB();
  $("doc-rx-no").textContent = rxNo;
  show("doc-save-success");
  docDraftMeds = []; docSelectedTests.clear();
  $("doc-notes").value = ""; $("doc-followup").value = "";
  $("doc-lab-options").querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
  renderDocMeds(); renderDocHistory(); renderDocLabs(); renderDocAppointments();
}

// ─── PHARMACY ───────────────────────────────────────────────────
function initPharmacyConsole() {
  pharmLoadedPatient = null;
  resetPharmPanels();
  $("pharm-discount-cat").innerHTML = DB.discountRules.map((r, i) => `<option value="${i}">${esc(r.category)} — ${r.discount}%</option>`).join("");
  $("pharm-discount-cat").value = "0";
  $("pharm-bill-by").textContent = currentUser.name;
  hideErrors("pharm-lookup-error", "pharm-pid-empty-error", "pharm-pid-format-error", "pharm-bill-error", "pharm-bill-success", "pharm-restock-error", "pharm-restock-success");
  renderPharmStock();
  recalcPharmacyBill();
}

function resetPharmPanels() {
  $("pharm-patient-details").innerHTML = `<span class="empty-state">No patient loaded yet — fetch a patient ID above.</span>`;
  $("pharm-med-list").innerHTML = `<span class="empty-state">Medicine list will appear once a patient is loaded.</span>`;
  $("pharm-test-list").innerHTML = `<span class="empty-state">Lab tests will appear once a patient is loaded.</span>`;
  $("pharm-bill-history").innerHTML = `<span class="empty-state">Load a patient to see past bills. Duplicate copies can be issued from here.</span>`;
  $("pharm-rx-select").innerHTML = "";
  hide("pharm-rx-picker-wrap");
  $("pharm-test-count").textContent = "0 tests";
  $("pharm-bill-hist-count").textContent = "0";
  ["pharm-bill-no", "pharm-bill-time", "pharm-bill-patient", "pharm-bill-pid"].forEach((id) => { $(id).textContent = "—"; });
  $("pharm-bill-paid").textContent = money(0);
}

function renderPharmStock() {
  $("pharm-stock-tbody").innerHTML = DB.medicines.map((m) => `<tr><td>${esc(m.name)}</td><td>${stockBadge(m)}</td></tr>`).join("");
  $("pharm-restock-med").innerHTML = DB.medicines.map((m) => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join("");
}

function fetchPharmPatient() {
  hideErrors("pharm-lookup-error", "pharm-lookup-ok", "pharm-pid-empty-error", "pharm-pid-format-error", "pharm-bill-error", "pharm-bill-success");
  const raw = $("pharm-patient-id").value.trim();
  pharmLoadedPatient = null;
  resetPharmPanels();
  recalcPharmacyBill();
  if (!raw) return show("pharm-pid-empty-error");
  const pid = normalizePid(raw);
  if (!isValidPatientId(pid)) return show("pharm-pid-format-error");
  const pat = DB.patients[pid];
  if (!pat) return show("pharm-lookup-error");
  pharmLoadedPatient = pat;
  $("pharm-patient-id").value = pid;
  $("pharm-patient-details").innerHTML = `<strong>${esc(pat.name)}</strong> (${esc(pat.id)}) · ${esc(pat.age)} yrs, ${esc(pat.gender)}`;
  $("pharm-bill-patient").textContent = pat.name;
  $("pharm-bill-pid").textContent = pat.id;
  renderPharmRxPicker();
  renderPharmBillHistory();
  $("pharm-lookup-ok").textContent = `Loaded ${pat.name} (${pat.id}).`;
  show("pharm-lookup-ok");
}

function renderPharmRxPicker(selectedRx) {
  const all = rxFor(pharmLoadedPatient.id).sort((a, b) => b.date.localeCompare(a.date) || b.rxNo.localeCompare(a.rxNo));
  const pending = all.filter((r) => r.meds.some((m) => !m.dispensed));
  const forTests = all[0];
  if (pending.length === 0) {
    hide("pharm-rx-picker-wrap");
    $("pharm-med-list").innerHTML = `<span class="empty-state">${all.length ? "Nothing left to bill — every prescribed medicine has been dispensed. A doctor must write a new prescription." : "No prescriptions found for this patient. A doctor must prescribe first."}</span>`;
    recalcPharmacyBill();
  } else {
    show("pharm-rx-picker-wrap");
    $("pharm-rx-select").innerHTML = pending.map((r) => `<option value="${esc(r.rxNo)}">${esc(r.rxNo)} — ${esc(fmtDate(r.date))}</option>`).join("");
    if (selectedRx && pending.some((r) => r.rxNo === selectedRx)) $("pharm-rx-select").value = selectedRx;
    renderPharmMeds();
  }
  const tests = forTests ? forTests.tests : [];
  $("pharm-test-count").textContent = `${tests.length} test${tests.length === 1 ? "" : "s"}`;
  $("pharm-test-list").innerHTML = tests.length ? tests.map((t) => `<div class="list-item row-between"><strong>${esc(t.name)}</strong>${testBadge(t)}</div>`).join("")
    : `<span class="empty-state">No lab tests prescribed in the latest prescription.</span>`;
}

function currentPharmRx() {
  return pharmLoadedPatient ? DB.prescriptions.find((r) => r.rxNo === $("pharm-rx-select").value) : null;
}

function renderPharmMeds() {
  const rx = currentPharmRx();
  if (!rx) return;
  const rows = rx.meds.map((m, i) => ({ m, i })).filter(({ m }) => !m.dispensed);
  $("pharm-med-list").innerHTML = rows.map(({ m, i }) => {
    const cat = medByName(m.name);
    const inStock = !!cat && cat.stock > 0;
    return `<div class="list-item row-between">
      <label class="check-label"><input type="checkbox" class="pharm-med-chk" data-idx="${i}" data-price="${cat ? cat.price : 0}" ${inStock ? "checked" : "disabled"} />
        <span><strong>${esc(m.name)}</strong> (${esc(m.dosage)}, ${esc(m.duration)})</span></label>
      <span>${money(cat ? cat.price : 0)} · ${inStock ? badge("Available", "ok") : badge("Out of Stock", "low")}</span></div>`;
  }).join("");
  recalcPharmacyBill();
}

function billAmounts() {
  const checked = [...document.querySelectorAll(".pharm-med-chk:checked")];
  const subtotal = round2(checked.reduce((s, el) => s + parseFloat(el.dataset.price), 0));
  const rule = DB.discountRules[parseInt($("pharm-discount-cat").value, 10)] || { category: "None", discount: 0 };
  const discountAmt = round2(subtotal * rule.discount / 100);
  const gstAmt = round2((subtotal - discountAmt) * DB.gstRate / 100);
  return { checked, subtotal, rule, discountAmt, gstAmt, total: round2(subtotal - discountAmt + gstAmt) };
}

function recalcPharmacyBill() {
  const b = billAmounts();
  $("pharm-item-count").textContent = b.checked.length;
  $("pharm-subtotal").textContent = money(b.subtotal);
  $("pharm-discount-label").textContent = `Discount (${b.rule.discount}%)`;
  $("pharm-discount-amt").textContent = "−" + money(b.discountAmt);
  $("pharm-gst-label").textContent = `GST (${DB.gstRate}%)`;
  $("pharm-gst-amt").textContent = money(b.gstAmt);
  $("pharm-total").textContent = money(b.total);
}

function generateBill() {
  hideErrors("pharm-bill-error", "pharm-bill-success");
  const rx = currentPharmRx();
  const b = billAmounts();
  const err = (m) => { $("pharm-bill-error").textContent = m; show("pharm-bill-error"); };
  if (!pharmLoadedPatient) return err("Fetch a patient first (enter a Patient ID and tap Fetch).");
  if (!rx) return err("This patient has no undispensed prescription. A doctor must prescribe first.");
  if (b.checked.length === 0) return err("Tick at least one available medicine before generating the bill.");
  const items = [];
  for (const el of b.checked) {
    const med = rx.meds[parseInt(el.dataset.idx, 10)];
    const cat = medByName(med.name);
    if (!cat || cat.stock <= 0) { $("pharm-bill-error").textContent = `${med.name} is out of stock.`; return show("pharm-bill-error"); }
    items.push({ med, cat });
  }
  items.forEach(({ med, cat }) => { cat.stock -= 1; med.dispensed = true; });
  const bill = { billNo: `BL-${compact(todayISO())}-${pad(nextId("bill"), 3)}`, patientId: pharmLoadedPatient.id, rxNo: rx.rxNo, time: new Date().toISOString(), by: currentUser.name,
    items: items.map(({ cat }) => ({ name: cat.name, price: cat.price })), subtotal: b.subtotal, discountLabel: b.rule.category, discountPct: b.rule.discount,
    discountAmt: b.discountAmt, gstPct: DB.gstRate, gstAmt: b.gstAmt, total: b.total };
  DB.bills.push(bill);
  saveDB();
  $("pharm-bill-no").textContent = bill.billNo;
  $("pharm-bill-time").textContent = fmtDateTime(bill.time);
  $("pharm-bill-paid").textContent = money(bill.total);
  show("pharm-bill-success");
  renderPharmStock();
  renderPharmRxPicker(rx.rxNo);
  renderPharmBillHistory();
  openBillModal(bill, false);
}

function renderPharmBillHistory() {
  const bills = billsFor(pharmLoadedPatient.id);
  $("pharm-bill-hist-count").textContent = bills.length;
  $("pharm-bill-history").innerHTML = bills.length ? bills.map((b) => `
    <div class="list-item row-between"><div><strong>${esc(b.billNo)}</strong> · ${esc(fmtDateTime(b.time))}<br><small class="muted">${esc(b.rxNo)} · ${money(b.total)}</small></div>
    <button type="button" class="btn btn-sm btn-outline" data-action="view-bill" data-bill="${esc(b.billNo)}">Duplicate copy</button></div>`).join("")
    : `<span class="empty-state">No bills issued for this patient yet.</span>`;
}

function restock() {
  hideErrors("pharm-restock-error", "pharm-restock-success");
  const id = $("pharm-restock-med").value;
  const raw = $("pharm-restock-qty").value.trim();
  const qty = Number(raw);
  const med = DB.medicines.find((m) => m.id === id);
  if (!med) { $("pharm-restock-error").textContent = "Select a medicine."; return show("pharm-restock-error"); }
  if (!/^\d+$/.test(raw) || qty < 1 || qty > 10000) { $("pharm-restock-error").textContent = "Quantity must be a whole number between 1 and 10000."; return show("pharm-restock-error"); }
  med.stock += qty;
  DB.restocks.unshift({ id: nextId("restock"), medicine: med.name, qty, by: currentUser.name, time: new Date().toISOString() });
  saveDB();
  $("pharm-restock-qty").value = "";
  $("pharm-restock-success").textContent = `${med.name} restocked: +${qty} (now ${med.stock}).`;
  show("pharm-restock-success");
  renderPharmStock();
  if (pharmLoadedPatient) renderPharmRxPicker($("pharm-rx-select").value);
}

// ─── BILL MODAL ─────────────────────────────────────────────────
function openBillModal(bill, duplicate) {
  const pat = DB.patients[bill.patientId];
  $("bill-print-content").innerHTML = `
    <h2>HMIS — Pharmacy Bill ${duplicate ? `<span class="dup-tag">DUPLICATE COPY</span>` : ""}</h2>
    <p><strong>Bill No:</strong> ${esc(bill.billNo)} &nbsp; <strong>Date:</strong> ${esc(fmtDateTime(bill.time))}</p>
    <p><strong>Patient:</strong> ${esc(pat ? pat.name : bill.patientId)} (${esc(bill.patientId)}) &nbsp; <strong>Prescription:</strong> ${esc(bill.rxNo)}</p>
    <table class="data-table"><thead><tr><th>Item</th><th style="text-align:right">Price</th></tr></thead><tbody>
      ${bill.items.map((i) => `<tr><td>${esc(i.name)}</td><td style="text-align:right">${money(i.price)}</td></tr>`).join("")}
    </tbody></table>
    <div class="stat-row"><span>Subtotal</span><strong>${money(bill.subtotal)}</strong></div>
    <div class="stat-row"><span>Discount — ${esc(bill.discountLabel)} (${bill.discountPct}%)</span><strong>−${money(bill.discountAmt)}</strong></div>
    <div class="stat-row"><span>GST (${bill.gstPct}%)</span><strong>${money(bill.gstAmt)}</strong></div>
    <div class="stat-row total"><span>Total paid</span><strong>${money(bill.total)}</strong></div>
    <p class="hint">Billed by ${esc(bill.by)}. Fictional demo bill.</p>`;
  show("bill-modal-overlay");
}
function closeBillModal() { hide("bill-modal-overlay"); }

// ─── ADMIN ──────────────────────────────────────────────────────
function initAdminConsole() {
  $("admin-user-form").reset();
  toggleAdminPatientFields();
  hideErrors("admin-user-error", "admin-user-success", "admin-dept-error", "admin-rules-error", "admin-rules-success", "admin-equip-error");
  renderAdmin();
}

function renderAdmin() {
  const staff = DB.users.filter((u) => u.role !== "Patient");
  const monthPrefix = todayISO().slice(0, 7);
  const monthRev = DB.bills.filter((b) => b.time.slice(0, 7) === monthPrefix).reduce((s, b) => s + b.total, 0);
  $("admin-stat-staff").textContent = staff.length;
  $("admin-stat-on-duty").textContent = doctors().filter((d) => d.onDuty).length;
  $("admin-stat-patients").textContent = Object.keys(DB.patients).length;
  $("admin-stat-revenue").textContent = money(monthRev);
  $("admin-stat-revenue-all").textContent = money(DB.bills.reduce((s, b) => s + b.total, 0));
  renderAdminUsers();

  $("admin-roster-list").innerHTML = doctors().map((d) => `
    <div class="list-item row-between"><div><strong>${esc(d.name)}</strong><br><small class="muted">${esc(d.department)}</small></div>
    <button type="button" class="badge badge-btn ${d.onDuty ? "ok" : "low"}" data-action="toggle-duty" data-email="${esc(d.email)}" title="Toggle duty status">${d.onDuty ? "On Duty" : "Off Duty"}</button></div>`).join("")
    || `<div class="empty-state">No doctors registered.</div>`;

  $("dept-datalist").innerHTML = DB.departments.map((d) => `<option value="${esc(d)}"></option>`).join("");
  $("admin-dept-count").textContent = DB.departments.length;
  $("admin-dept-list").innerHTML = DB.departments.map((d) => `<span class="chip static">${esc(d)}</span>`).join("");

  $("admin-rules-form").innerHTML = DB.discountRules.map((r, i) => `
    <div class="stat-row"><label for="rule-${i}">${esc(r.category)} (%)</label><input type="number" id="rule-${i}" class="num-input" min="0" max="100" step="0.5" value="${r.discount}" /></div>`).join("")
    + `<div class="stat-row"><label for="rule-gst">GST / Medical tax (%)</label><input type="number" id="rule-gst" class="num-input" min="0" max="100" step="0.5" value="${DB.gstRate}" /></div>`;

  $("admin-equip-count").textContent = `${DB.equipment.length} item${DB.equipment.length === 1 ? "" : "s"}`;
  $("admin-equip-list").innerHTML = DB.equipment.map((e) => `
    <div class="list-item row-between"><strong>${esc(e.name)}</strong>
    <select class="mini-select" data-equip="${esc(e.id)}" aria-label="Status of ${esc(e.name)}">
      ${["Operational", "Under Maintenance", "Out of Service"].map((s) => `<option ${s === e.status ? "selected" : ""}>${s}</option>`).join("")}</select></div>`).join("");

  $("admin-restock-count").textContent = DB.restocks.length;
  $("admin-restock-list").innerHTML = DB.restocks.length ? DB.restocks.slice(0, 15).map((r) => `
    <div class="list-item row-between"><span><strong>${esc(r.medicine)}</strong> +${r.qty}</span><small class="muted">${esc(r.by)} · ${esc(fmtDateTime(r.time))}</small></div>`).join("")
    : `<div class="empty-state">No restocking recorded yet. Current stock: ${DB.medicines.map((m) => `${esc(m.name)} (${m.stock})`).join(", ")}.</div>`;
}

function renderAdminUsers() {
  const q = $("admin-staff-search").value.trim().toLowerCase();
  const rows = DB.users.filter((u) => !q || [u.name, u.role, u.department, u.email].some((f) => f.toLowerCase().includes(q)));
  $("admin-user-count").textContent = `${DB.users.length} users`;
  $("admin-staff-tbody").innerHTML = rows.map((u) => `
    <tr><td>${esc(u.name)}${u.patientId ? ` <small class="muted">(${esc(u.patientId)})</small>` : ""}</td><td>${esc(u.role)}</td><td>${esc(u.department)}</td><td>${esc(u.email)}</td>
    <td>${u.email === currentUser.email ? `<small class="muted">You</small>` : `<button type="button" class="btn btn-sm btn-outline" data-action="delete-user" data-email="${esc(u.email)}">Delete</button>`}</td></tr>`).join("")
    || `<tr><td colspan="5" class="empty-state">No matching users.</td></tr>`;
}

function toggleAdminPatientFields() {
  const isPatient = $("admin-role").value === "Patient";
  $("admin-dept-group").classList.toggle("hidden", isPatient);
  $("admin-age-group").classList.toggle("hidden", !isPatient);
  $("admin-phone-group").classList.toggle("hidden", !isPatient);
}

function onCreateUser(e) {
  e.preventDefault();
  hideErrors("admin-user-error", "admin-user-success");
  const fail = (msg) => { $("admin-user-error").textContent = msg; show("admin-user-error"); };
  const name = $("admin-name").value.trim();
  const role = $("admin-role").value;
  const email = $("admin-email").value.trim();
  const password = $("admin-password").value;
  const isPatient = role === "Patient";
  const department = isPatient ? "OPD Patient" : $("admin-dept").value.trim();
  if (!name || !role || !email || !password || !department) return fail("Fill in all required fields before creating a user.");
  if (!isValidEmail(email)) return fail("Please enter a valid email address (e.g. name@example.org).");
  if (DB.users.some((u) => u.email.toLowerCase() === email.toLowerCase())) return fail("A user with this email already exists.");
  if (password.length < 4) return fail("Password must be at least 4 characters.");
  const user = { name, role, department, email, password };
  let msg = `${role} account created for ${name}.`;
  if (isPatient) {
    const ageRaw = $("admin-age").value.trim();
    const phone = $("admin-phone").value.trim();
    if (!/^\d+$/.test(ageRaw) || +ageRaw > 120) return fail("Enter a valid age (0–120) for the patient.");
    if (phone && !/^\d{10}$/.test(phone)) return fail("Phone number must be 10 digits.");
    const id = `P-${nextId("patient")}`;
    DB.patients[id] = { id, name, age: +ageRaw, phone, gender: "Not specified", bloodGroup: "Not specified", history: "New patient — no history recorded yet." };
    user.patientId = id;
    msg += ` Unique patient ID: ${id}.`;
  } else if (!DB.departments.includes(department)) {
    DB.departments.push(department);
  }
  if (role === "Doctor") user.onDuty = false;
  DB.users.push(user);
  saveDB();
  $("admin-user-form").reset();
  toggleAdminPatientFields();
  $("admin-user-success").textContent = msg;
  show("admin-user-success");
  renderAdmin();
  initLogin();
}

function deleteUser(email) {
  const u = DB.users.find((x) => x.email === email);
  if (!u || u.email === currentUser.email) return;
  if (u.role === "Admin" && DB.users.filter((x) => x.role === "Admin").length <= 1) { window.alert("At least one Admin account must remain."); return; }
  if (!window.confirm(`Delete ${u.name} (${u.role})? ${u.patientId ? "The patient's medical records are kept." : ""}`)) return;
  DB.users = DB.users.filter((x) => x.email !== email);
  saveDB(); renderAdmin(); initLogin();
}

function saveRules() {
  hideErrors("admin-rules-error", "admin-rules-success");
  const read = (id) => { const v = $(id).value.trim(); const n = Number(v); return v !== "" && Number.isFinite(n) && n >= 0 && n <= 100 ? n : null; };
  const vals = DB.discountRules.map((_, i) => read(`rule-${i}`));
  const gst = read("rule-gst");
  if (vals.includes(null) || gst === null) return show("admin-rules-error");
  DB.discountRules.forEach((r, i) => { r.discount = vals[i]; });
  DB.gstRate = gst;
  saveDB();
  show("admin-rules-success");
}

// ─── PATIENT ────────────────────────────────────────────────────
function initPatientConsole() {
  const pat = DB.patients[currentUser.patientId];
  if (!pat) { $("pat-subtitle").textContent = "No patient record is linked to this account. Please contact the admin."; return; }
  $("pat-subtitle").textContent = `Patient ID ${pat.id} — view your prescriptions, lab tests, pharmacy bills, medicine availability and appointments.`;
  $("pat-stock-search").value = "";
  $("pat-visit-date").min = todayISO();
  $("pat-visit-doctor").innerHTML = doctors().filter((d) => d.onDuty).map((d) => `<option value="${esc(d.email)}">${esc(d.name)} — ${esc(d.department)}</option>`).join("")
    || `<option value="">No doctor on duty today</option>`;
  hideErrors("pat-visit-error", "pat-visit-success");
  renderPatient();
}

function renderPatient() {
  const pid = currentUser.patientId;
  const rxs = rxFor(pid).sort((a, b) => b.date.localeCompare(a.date));
  $("pat-rx-count").textContent = `${rxs.length} record${rxs.length === 1 ? "" : "s"}`;
  $("pat-rx-list").innerHTML = rxs.length ? rxs.map((r) => `
    <div class="list-item"><div class="row-between"><strong>${esc(r.rxNo)}</strong><span>${esc(fmtDate(r.date))}</span></div>
    <small class="muted">By ${esc(r.doctor)}</small>
    <p style="margin-top:0.25rem">Medicines: ${esc(r.meds.map((m) => `${m.name} (${m.dosage}, ${m.duration})`).join("; ") || "None")}</p>
    ${r.notes ? `<p class="muted" style="font-size:0.84rem">Doctor's notes: ${esc(r.notes)}</p>` : ""}
    ${r.followUp ? `<p class="muted" style="font-size:0.84rem">Follow-up: ${esc(fmtDate(r.followUp))}</p>` : ""}</div>`).join("") : `<div class="empty-state">No prescriptions found.</div>`;

  const labs = [];
  rxs.forEach((r) => r.tests.forEach((t) => labs.push({ r, t })));
  $("pat-lab-count").textContent = labs.length;
  $("pat-lab-list").innerHTML = labs.length ? labs.map(({ r, t }) => `
    <div class="list-item"><div class="row-between"><strong>${esc(t.name)}</strong>${testBadge(t)}</div>
    <small class="muted">${esc(r.rxNo)} · ${esc(fmtDate(r.date))}${t.status === "Completed" ? ` · Result: ${esc(t.result)}` : ""}</small></div>`).join("") : `<div class="empty-state">No lab tests ordered.</div>`;

  const bills = billsFor(pid);
  $("pat-bill-count").textContent = bills.length;
  $("pat-bill-list").innerHTML = bills.length ? bills.map((b) => `
    <div class="list-item row-between"><div><strong>${esc(b.billNo)}</strong> · ${esc(fmtDate(b.time))}<br><small class="muted">Amount paid ${money(b.total)}</small></div>
    <button type="button" class="btn btn-sm btn-outline" data-action="view-bill" data-bill="${esc(b.billNo)}">View</button></div>`).join("") : `<div class="empty-state">No bills yet.</div>`;

  renderPatientStock();
  renderPatientAppointments();
}

function renderPatientStock() {
  const q = $("pat-stock-search").value.trim().toLowerCase();
  const list = DB.medicines.filter((m) => m.name.toLowerCase().includes(q));
  $("pat-stock-tbody").innerHTML = list.map((m) => `<tr><td>${esc(m.name)}</td><td>${money(m.price)}</td><td>${m.stock > 0 ? badge("Available", "ok") : badge("Out of Stock", "low")}</td></tr>`).join("")
    || `<tr><td colspan="3" class="empty-state">No matching medicines.</td></tr>`;
}

function renderPatientAppointments() {
  const appts = DB.appointments.filter((a) => a.patientId === currentUser.patientId).sort((a, b) => a.date.localeCompare(b.date));
  $("pat-appt-count").textContent = appts.length;
  $("pat-appt-list").innerHTML = appts.length ? appts.map((a) => `
    <div class="list-item"><div class="row-between"><strong>${esc(fmtDate(a.date))}</strong>${badge(a.status, a.status === "Confirmed" ? "ok" : a.status === "Cancelled" ? "low" : "")}</div>
    <small class="muted">${esc(a.doctor)}${a.dept ? ` · ${esc(a.dept)}` : ""}${a.reason ? ` · ${esc(a.reason)}` : ""}</small>
    ${a.status === "Requested" || a.status === "Confirmed" ? `<div><button type="button" class="btn btn-sm btn-outline" data-action="patient-cancel" data-id="${esc(a.id)}">Cancel</button></div>` : ""}</div>`).join("")
    : `<div class="empty-state">No upcoming appointments.</div>`;
}

function onVisitRequest(e) {
  e.preventDefault();
  hideErrors("pat-visit-error", "pat-visit-success");
  const fail = (msg) => { $("pat-visit-error").textContent = msg; show("pat-visit-error"); };
  const doc = DB.users.find((u) => u.email === $("pat-visit-doctor").value && u.role === "Doctor");
  const date = $("pat-visit-date").value;
  const reason = $("pat-visit-reason").value.trim();
  if (!doc) return fail("No doctor is on duty today. Please try again later.");
  if (!date || !reason) return fail("Please fill in the date and reason for your visit.");
  if (date < todayISO()) return fail("Preferred date cannot be in the past.");
  DB.appointments.push({ id: `AP-${nextId("appt")}`, patientId: currentUser.patientId, date, doctor: doc.name, dept: doc.department, reason, status: "Requested" });
  saveDB();
  renderPatientAppointments();
  show("pat-visit-success");
  $("pat-visit-form").reset();
}

// ─── event wiring (once) ────────────────────────────────────────
const ACTIONS = {
  "fill-login": (d) => { $("login-email").value = d.email; $("login-password").value = "demo"; hideErrors("login-error", "login-empty-error", "login-email-format-error"); },
  "reset-demo": () => {
    if (!window.confirm("Reset all demo data to its original state?")) return;
    DB = seedDB(); saveDB(); initLogin();
  },
  "quick-pid": (d) => { $(d.target).value = d.pid; if (d.fetch === "doc") fetchDocPatient(); },
  "toggle-test": (d, el) => {
    docSelectedTests.has(d.test) ? docSelectedTests.delete(d.test) : docSelectedTests.add(d.test);
    el.classList.toggle("active", docSelectedTests.has(d.test));
    $("doc-lab-count").textContent = docSelectedTests.size;
  },
  "toggle-reg": () => {
    const f = $("doc-reg-form"); const opening = f.classList.contains("hidden");
    f.classList.toggle("hidden", !opening); $("doc-reg-toggle").textContent = opening ? "Cancel" : "+ Add patient"; hide("reg-success");
  },
  "remove-med": (d) => { docDraftMeds.splice(+d.idx, 1); renderDocMeds(); },
  "appt-status": (d) => {
    const a = DB.appointments.find((x) => x.id === d.id);
    if (a) { a.status = d.status; saveDB(); renderDocAppointments(); }
  },
  "save-result": (d, el) => {
    const result = el.closest(".list-item").querySelector("[data-result-input]").value.trim();
    if (!result) { window.alert("Enter a result before recording."); return; }
    const rx = DB.prescriptions.find((r) => r.rxNo === d.rx);
    if (!rx || !rx.tests[+d.idx]) return;
    Object.assign(rx.tests[+d.idx], { status: "Completed", result });
    saveDB(); renderDocLabs();
  },
  "view-bill": (d) => { const b = DB.bills.find((x) => x.billNo === d.bill); if (b) openBillModal(b, true); },
  "print-bill": () => window.print(),
  "close-bill": closeBillModal,
  "toggle-duty": (d) => { const u = DB.users.find((x) => x.email === d.email); if (u) { u.onDuty = !u.onDuty; saveDB(); renderAdmin(); } },
  "delete-user": (d) => deleteUser(d.email),
  "patient-cancel": (d) => {
    const a = DB.appointments.find((x) => x.id === d.id && x.patientId === currentUser.patientId);
    if (a) { a.status = "Cancelled"; saveDB(); renderPatientAppointments(); }
  }
};

function bindEvents() {
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-action]");
    if (!el || !ACTIONS[el.dataset.action]) return;
    e.preventDefault();
    ACTIONS[el.dataset.action](el.dataset, el);
  });
  on("bill-modal-overlay", "click", (e) => { if (e.target === $("bill-modal-overlay")) closeBillModal(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeBillModal(); });
  document.addEventListener("change", (e) => {
    if (e.target.dataset.equip) {
      const eq = DB.equipment.find((x) => x.id === e.target.dataset.equip);
      if (eq) { eq.status = e.target.value; saveDB(); }
    }
  });

  on("login-form", "submit", onLoginSubmit);
  on("logout-btn", "click", logout);

  on("doc-fetch-btn", "click", fetchDocPatient);
  on("doc-patient-id", "keydown", (e) => { if (e.key === "Enter") fetchDocPatient(); });
  on("doc-add-med-btn", "click", addDocMed);
  on("doc-save-rx-btn", "click", saveDocPrescription);
  on("doc-reg-form", "submit", registerPatient);

  on("pharm-fetch-btn", "click", fetchPharmPatient);
  on("pharm-patient-id", "keydown", (e) => { if (e.key === "Enter") fetchPharmPatient(); });
  on("pharm-rx-select", "change", renderPharmMeds);
  on("pharm-med-list", "change", (e) => { if (e.target.classList.contains("pharm-med-chk")) recalcPharmacyBill(); });
  on("pharm-discount-cat", "change", recalcPharmacyBill);
  on("pharm-gen-bill-btn", "click", generateBill);
  on("pharm-restock-btn", "click", restock);

  on("admin-role", "change", toggleAdminPatientFields);
  on("admin-user-form", "submit", onCreateUser);
  on("admin-staff-search", "input", renderAdminUsers);
  on("admin-add-dept-btn", "click", () => {
    hide("admin-dept-error");
    const v = $("admin-new-dept").value.trim();
    if (!v) { $("admin-dept-error").textContent = "Enter a department name."; return show("admin-dept-error"); }
    if (DB.departments.some((d) => d.toLowerCase() === v.toLowerCase())) { $("admin-dept-error").textContent = "That department already exists."; return show("admin-dept-error"); }
    DB.departments.push(v); saveDB(); $("admin-new-dept").value = ""; renderAdmin();
  });
  on("admin-rules-save", "click", saveRules);
  on("admin-equip-add", "click", () => {
    hide("admin-equip-error");
    const v = $("admin-equip-name").value.trim();
    if (!v) return show("admin-equip-error");
    DB.equipment.push({ id: `EQ-${nextId("equip")}`, name: v, status: "Operational" });
    saveDB(); $("admin-equip-name").value = ""; renderAdmin();
  });

  on("pat-stock-search", "input", renderPatientStock);
  on("pat-visit-form", "submit", onVisitRequest);
}

document.addEventListener("DOMContentLoaded", () => {
  $("storage-warning").classList.toggle("hidden", storageOK);
  initLogin();
  bindEvents();
  const meta = document.querySelector('meta[name="app-version"]');
  if (!meta || meta.content !== APP_VERSION) {
    reportProblem("index.html and app.js are different versions. Upload both files (and styles.css) again, then hard-refresh.");
  } else if (missing.length) {
    reportProblem(`Page is missing: ${missing.join(", ")}. Re-upload index.html.`);
  }
});
