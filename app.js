// HMIS prototype — Group 3 case study
// Data stores follow the DFD:  D1 patients (history) · D2 appointments & duty roster
// D3 prescriptions & lab tests · D4 pharmacy stock & sales · D5 staff, equipment & billing rules

// ─── Seed data & persistence ────────────────────────────────────
const STORE_KEY = "hmis-demo-v2";

function seedDB() {
  return {
    staff: [
      { name: "Dr. Demo", role: "Doctor", department: "General Medicine", email: "doctor@example.org", password: "demo", onDuty: true, demo: true },
      { name: "Pharmacist Demo", role: "Pharmacist", department: "Central Dispensary", email: "pharmacist@example.org", password: "demo", demo: true },
      { name: "Admin Demo", role: "Admin", department: "Hospital Administration", email: "admin@example.org", password: "demo", demo: true },
      { name: "Patient One", role: "Patient", department: "OPD Patient", email: "patient@example.org", password: "demo", patientId: "P-1001", demo: true }
    ],
    medicines: [
      { id: "M-01", name: "Paracetamol 650mg", price: 25.0, stock: 120 },
      { id: "M-02", name: "Amoxicillin 500mg", price: 85.0, stock: 45 },
      { id: "M-03", name: "Cetirizine 10mg", price: 32.5, stock: 80 },
      { id: "M-04", name: "Pantoprazole 40mg", price: 60.0, stock: 0 },
      { id: "M-05", name: "Azithromycin 500mg", price: 110.0, stock: 30 }
    ],
    patients: {
      "P-1001": {
        id: "P-1001", name: "Patient One", age: 22, gender: "Not specified", bloodGroup: "Not specified", phone: "",
        history: "Fictional demo record only. No real patient information.",
        prescriptions: [
          { rxNo: "RX-20260910-01", date: "2026-09-10", doctor: "Dr. Demo", summary: "Fever and cold for two days. Advised rest and fluids.", followUp: "", billNo: "BL-20260910-114",
            meds: [{ id: "M-01", name: "Paracetamol 650mg", dosage: "1-0-1 SOS", duration: "3 days" }, { id: "M-03", name: "Cetirizine 10mg", dosage: "0-0-1 at night", duration: "5 days" }],
            tests: [{ name: "Complete Blood Count (CBC)", status: "Report ready", result: "Hb 13.2 g/dL, WBC normal" }] },
          { rxNo: "RX-20260814-09", date: "2026-08-14", doctor: "Dr. Demo", summary: "Acidity after meals.", followUp: "", billNo: "",
            meds: [{ id: "M-04", name: "Pantoprazole 40mg", dosage: "1-0-0 before breakfast", duration: "7 days" }], tests: [] }
        ],
        appointments: [{ date: "2026-12-20", doctor: "Dr. Demo", dept: "General Medicine", status: "Confirmed", reason: "Routine check-up" }]
      },
      "P-1002": {
        id: "P-1002", name: "Patient Two", age: 34, gender: "Not specified", bloodGroup: "Not specified", phone: "",
        history: "Fictional demo record only. No real patient information.",
        prescriptions: [
          { rxNo: "RX-20260912-04", date: "2026-09-12", doctor: "Dr. Demo", summary: "Chest infection, started antibiotics.", followUp: "", billNo: "BL-20260912-119",
            meds: [{ id: "M-05", name: "Azithromycin 500mg", dosage: "1-0-0 after lunch", duration: "3 days" }],
            tests: [{ name: "Lipid Profile", status: "Pending", result: "" }] }
        ],
        appointments: []
      }
    },
    rules: [
      { category: "Senior Citizen (60+)", rate: 15, kind: "discount" },
      { category: "Hospital Staff / Student", rate: 20, kind: "discount" },
      { category: "General OPD", rate: 0, kind: "discount" },
      { category: "GST / Medical Tax", rate: 5, kind: "tax" }
    ],
    equipment: [
      { name: "Ventilator", qty: 4, status: "Working" },
      { name: "ECG Machine", qty: 3, status: "Working" },
      { name: "Defibrillator", qty: 2, status: "Under maintenance" }
    ],
    bills: [
      { billNo: "BL-20260910-114", date: "2026-09-10", time: "11:20 AM", patientId: "P-1001", patientName: "Patient One", items: [{ name: "Pharmacy medicines", price: 142.5 }], subtotal: 142.5, discountPct: 0, gstPct: 0, total: 142.5, by: "Pharmacist Demo" },
      { billNo: "BL-20260912-119", date: "2026-09-12", time: "04:05 PM", patientId: "P-1002", patientName: "Patient Two", items: [{ name: "Pharmacy medicines", price: 110 }], subtotal: 110, discountPct: 0, gstPct: 0, total: 110, by: "Pharmacist Demo" }
    ],
    seq: { rx: 1, bill: 1, patient: 1003 }
  };
}

// If the browser blocks storage the app still works (data lives in memory only).
let storageOK = true;
try { localStorage.setItem("hmis-probe", "1"); localStorage.removeItem("hmis-probe"); } catch (e) { storageOK = false; }

function loadDB() {
  if (storageOK) {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* fall through to seed data */ }
  }
  return seedDB();
}
let DB = loadDB();

// Returns false only when a real write fails (e.g. storage full).
function persist() {
  if (!storageOK) return true;
  try { localStorage.setItem(STORE_KEY, JSON.stringify(DB)); return true; } catch (e) { return false; }
}

const LAB_TESTS = ["Complete Blood Count (CBC)", "Lipid Profile", "Thyroid Function (TFT)", "Blood Sugar Fasting", "Chest X-Ray"];

// ─── State & helpers ────────────────────────────────────────────
let currentUser = null;
let docPatient = null;
let docDraftMeds = [];
let docSelectedTests = new Set();
let pharmPatient = null;

const $ = (id) => document.getElementById(id);
const show = (id) => $(id).classList.remove("hidden");
const hide = (id) => $(id).classList.add("hidden");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const inr = (n) => "₹" + Number(n).toFixed(2);
const pad = (n, w = 2) => String(n).padStart(w, "0");

function todayISO() { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function stamp() { return todayISO().replace(/-/g, ""); }
function nowTime() { return new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }); }
function fmtDate(iso) {
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso + "T00:00:00" : iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
function greeting() { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; }
const ageText = (p) => (p.age === null || p.age === undefined || p.age === "" ? "age not recorded" : p.age + " yrs");

// ─── Validation helpers ─────────────────────────────────────────
const NAME_RE = /^[A-Za-z][A-Za-z .'-]{1,59}$/;
const DEPT_RE = /^[A-Za-z][A-Za-z &-]{1,39}$/;
const isValidEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const isValidPatientId = (p) => /^P-\d+$/.test(p);
const emailTaken = (email) => DB.staff.some((u) => u.email.toLowerCase() === email.toLowerCase());

// Duration must be a whole number of days: "5", "5 days", "10days".
function parseDuration(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return { valid: false, error: "Duration is required. Enter a number of days (e.g. 5)." };
  const match = trimmed.match(/^(\d+)\s*(days?)?$/i);
  if (!match) {
    if (/^-/.test(trimmed)) return { valid: false, error: "Duration cannot be negative. Enter a positive number of days." };
    if (/\./.test(trimmed)) return { valid: false, error: "Duration must be a whole number of days (e.g. 5), not a decimal." };
    if (/\d+\s*(weeks?|months?|hours?|hrs?|mins?|minutes?)/i.test(trimmed)) return { valid: false, error: "Duration must be in days only (e.g. 5 or 5 days). Other units are not accepted." };
    if (/[a-zA-Z]/.test(trimmed) && !/^\d/.test(trimmed)) return { valid: false, error: "Duration must be a number. Enter a value in days (e.g. 5 or 5 days)." };
    return { valid: false, error: "Invalid duration. Enter a number of days (e.g. 5 or 5 days)." };
  }
  const num = parseInt(match[1], 10);
  if (num <= 0) return { valid: false, error: "Duration must be at least 1 day." };
  if (num > 365) return { valid: false, error: "Duration cannot exceed 365 days." };
  return { valid: true, value: num + " days" };
}

function validateDosage(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return { valid: false, error: "Dosage is required. Enter dosage instructions (e.g. 1-0-1 after food)." };
  if (/^\d+(\.\d+)?$/.test(trimmed)) return { valid: false, error: "Dosage must include instructions, not just a number (e.g. 1-0-1 after food)." };
  return { valid: true, value: trimmed };
}

// ─── Popups (all errors, confirmations and success messages) ────
let popupState = null;

function openPopup(o) {
  popupState = o;
  const type = o.type || "error";
  $("popup-box").className = "popup " + type;
  $("popup-icon").textContent = { error: "!", success: "✓", confirm: "?", info: "i" }[type] || "!";
  $("popup-title").textContent = o.title;
  $("popup-msg").textContent = o.message;
  $("popup-ok").textContent = o.okText || "OK";
  if (o.cancelText) { $("popup-cancel").textContent = o.cancelText; show("popup-cancel"); } else hide("popup-cancel");
  show("popup-overlay");
  $("popup-ok").focus();
}

function closePopup(accepted) {
  const o = popupState;
  if (!o) return;
  popupState = null;
  hide("popup-overlay");
  const cb = accepted ? o.onOk : o.onCancel;
  if (cb) cb();
  if (o.focusId && $(o.focusId)) $(o.focusId).focus();
}

// Error popup; marks the offending field red and returns focus to it on close.
function fail(title, message, fieldId) {
  if (fieldId && $(fieldId)) {
    const el = $(fieldId);
    el.classList.add("field-error");
    el.addEventListener("input", () => el.classList.remove("field-error"), { once: true });
    el.addEventListener("change", () => el.classList.remove("field-error"), { once: true });
  }
  openPopup({ type: "error", title, message, focusId: fieldId });
  return false;
}
const notify = (title, message, onOk) => openPopup({ type: "success", title, message, onOk });
const ask = (title, message, okText, onOk) => openPopup({ type: "confirm", title, message, okText, cancelText: "Cancel", onOk });

function bindPopup() {
  $("popup-ok").addEventListener("click", () => closePopup(true));
  $("popup-cancel").addEventListener("click", () => closePopup(false));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && popupState) closePopup(false); });
}

// Patient-ID check shared by doctor and pharmacy. Returns the patient or false.
function lookupPatient(raw, fieldId) {
  const value = raw.trim();
  if (!value) return fail("Patient ID required", "Please enter a Patient ID before fetching.", fieldId);
  const pid = value.toUpperCase();
  if (!isValidPatientId(pid)) return fail("Invalid Patient ID", 'Patient ID must start with "P-" followed by digits (e.g. P-1001).', fieldId);
  const pat = DB.patients[pid];
  if (!pat) return fail("Patient not found", `No patient with ID ${pid} exists. Check the ID and try again.`, fieldId);
  return pat;
}

function renderQuickIds(containerId, targetId) {
  const ids = Object.keys(DB.patients).slice(-4);
  $(containerId).innerHTML = ids.map((id) => `<a href="#" class="quick-pid" data-target="${targetId}" data-pid="${esc(id)}">${esc(id)}</a>`).join(", ");
}

function createPatient({ name, age = null, gender = "Not specified", bloodGroup = "Not specified", phone = "", history = "" }) {
  const id = "P-" + DB.seq.patient++;
  DB.patients[id] = { id, name, age, gender, bloodGroup, phone, history: history || "No history recorded yet.", prescriptions: [], appointments: [] };
  return id;
}

// ─── Login / logout ─────────────────────────────────────────────
function renderDemoButtons() {
  $("demo-account-list").innerHTML = DB.staff.filter((u) => u.demo).map((acc) => `
    <button type="button" class="demo-btn" data-email="${esc(acc.email)}">
      <strong>${esc(acc.role)}</strong>
      <span>${esc(acc.name)}</span>
    </button>`).join("");
}

function bindLogin() {
  try { $("login-email").value = localStorage.getItem("hmis-last-email") || ""; } catch (e) { /* ignore */ }

  $("demo-account-list").addEventListener("click", (e) => {
    const btn = e.target.closest(".demo-btn");
    if (!btn) return;
    $("login-email").value = btn.dataset.email;
    $("login-password").value = "demo";
  });

  $("reset-demo").addEventListener("click", (e) => {
    e.preventDefault();
    ask("Reset demo data?", "All patients, prescriptions, bills and users you added will be erased and the original demo data restored.", "Reset", () => {
      if (storageOK) { try { localStorage.removeItem(STORE_KEY); } catch (err) { /* ignore */ } }
      DB = seedDB();
      renderDemoButtons();
      notify("Demo data reset", "The original demo accounts and records have been restored.");
    });
  });

  $("login-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const email = $("login-email").value.trim();
    const pwd = $("login-password").value;
    if (!email && !pwd) return fail("Login details missing", "Please enter your email address and password.", "login-email");
    if (!email) return fail("Email missing", "Please enter your email address.", "login-email");
    if (!pwd) return fail("Password missing", "Please enter your password.", "login-password");
    if (!isValidEmail(email)) return fail("Invalid email format", "Please enter a valid email address, e.g. name@example.org.", "login-email");
    const user = DB.staff.find((u) => u.email.toLowerCase() === email.toLowerCase() && u.password === pwd);
    if (!user) return fail("Sign-in failed", "The email or password is incorrect. Use one of the demo accounts below if you are unsure.", "login-password");
    try { localStorage.setItem("hmis-last-email", email); } catch (err) { /* ignore */ }
    loginAs(user);
  });

  $("logout-btn").addEventListener("click", () => {
    currentUser = null; docPatient = null; pharmPatient = null;
    ["doctor-view", "pharmacy-view", "admin-view", "patient-view", "topbar"].forEach(hide);
    show("login-view");
    $("login-password").value = "";
  });

  document.addEventListener("click", (e) => {
    const link = e.target.closest(".quick-pid");
    if (!link) return;
    e.preventDefault();
    $(link.dataset.target).value = link.dataset.pid;
  });
}

function loginAs(user) {
  currentUser = user;
  hide("login-view");
  show("topbar");
  $("active-role-badge").textContent = user.role;
  $("active-user-name").textContent = `${greeting()}, ${user.name}`;
  $("topbar-date").textContent = new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

  ["doctor-view", "pharmacy-view", "admin-view", "patient-view"].forEach(hide);
  if (user.role === "Doctor") { show("doctor-view"); initDoctorConsole(); }
  if (user.role === "Pharmacist") { show("pharmacy-view"); initPharmacyConsole(); }
  if (user.role === "Admin") { show("admin-view"); initAdminConsole(); }
  if (user.role === "Patient") { show("patient-view"); initPatientConsole(); }
}

// ─── DOCTOR CONSOLE ─────────────────────────────────────────────
function initDoctorConsole() {
  docPatient = null;
  docDraftMeds = [];
  docSelectedTests.clear();

  $("doc-med-select").innerHTML = DB.medicines.map((m) => `<option value="${esc(m.id)}">${esc(m.name)} (${m.stock > 0 ? m.stock + " in stock" : "Out of Stock"})</option>`).join("");
  $("doc-lab-options").innerHTML = LAB_TESTS.map((t) => `<button type="button" class="chip" data-test="${esc(t)}">${esc(t)}</button>`).join("");
  renderQuickIds("doc-quick-ids", "doc-patient-id");

  $("doc-patient-id").value = "";
  $("doc-med-dosage").value = "";
  $("doc-med-duration").value = "";
  $("doc-followup").value = "";
  $("doc-followup").min = todayISO();
  $("doc-notes").value = "";
  $("doc-patient-history").innerHTML = "No patient loaded yet — fetch a patient ID above.";
  $("doc-patient-history").className = "empty-state";
  $("doc-rx-no").textContent = "—";
  $("doc-rx-patient").textContent = "—";
  $("doc-rx-date").textContent = fmtDate(todayISO());
  $("doc-rx-by").textContent = currentUser.name;
  renderDocMeds();
  renderDocAppointments();
}

function docHasDraft() { return docDraftMeds.length > 0 || docSelectedTests.size > 0 || $("doc-notes").value.trim() !== ""; }

function resetDocDraft() {
  docDraftMeds = [];
  docSelectedTests.clear();
  $("doc-lab-options").querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
  $("doc-lab-count").textContent = "0";
  $("doc-notes").value = "";
  $("doc-followup").value = "";
  renderDocMeds();
}

function renderDocHistory(pat) {
  const visits = pat.prescriptions.slice(0, 3).map((rx) =>
    `<li>${esc(fmtDate(rx.date))} · ${esc(rx.rxNo)} — ${esc(rx.summary || "No case summary recorded")}</li>`).join("");
  $("doc-patient-history").className = "";
  $("doc-patient-history").innerHTML = `
    <p><strong>${esc(pat.name)}</strong> (${esc(pat.id)}) · ${esc(ageText(pat))}, ${esc(pat.gender)} · Blood Group: <strong>${esc(pat.bloodGroup)}</strong>${pat.phone ? " · " + esc(pat.phone) : ""}</p>
    <p style="margin-top:0.35rem;color:var(--muted)">${esc(pat.history)}</p>
    <p style="margin-top:0.5rem;font-size:0.84rem"><strong>Past prescriptions:</strong> ${pat.prescriptions.length} recorded</p>
    ${visits ? `<ul class="plain-list">${visits}</ul>` : ""}`;
}

function loadDocPatient(raw) {
  const pat = lookupPatient(raw, "doc-patient-id");
  if (!pat) { docPatient = null; return; }
  const apply = () => {
    if (docPatient && docPatient.id !== pat.id) resetDocDraft();
    docPatient = pat;
    $("doc-rx-patient").textContent = `${pat.name} (${pat.id})`;
    renderDocHistory(pat);
  };
  if (docPatient && docPatient.id !== pat.id && docHasDraft()) {
    ask("Discard current draft?", `You have an unsaved prescription for ${docPatient.name}. Loading ${pat.name} will discard it.`, "Discard & load", apply);
    return;
  }
  apply();
}

function renderDocMeds() {
  $("doc-med-count").textContent = docDraftMeds.length;
  $("doc-med-tbody").innerHTML = docDraftMeds.map((m, idx) => `
    <tr>
      <td>${esc(m.name)}</td><td>${esc(m.dosage)}</td><td>${esc(m.duration)}</td>
      <td><button type="button" class="btn btn-outline" data-remove="${idx}">Remove</button></td>
    </tr>`).join("");
}

// Appointments & visit requests from every patient (D2); doctor can confirm requests.
function renderDocAppointments() {
  const today = todayISO();
  const rows = [];
  Object.values(DB.patients).forEach((p) => p.appointments.forEach((a, idx) => {
    if (a.status === "Requested" || a.date >= today) rows.push({ p, a, idx });
  }));
  rows.sort((x, y) => x.a.date.localeCompare(y.a.date));
  $("doc-appt-count").textContent = rows.length;
  if (!rows.length) { $("doc-appt-list").className = "empty-state"; $("doc-appt-list").textContent = "No upcoming appointments."; return; }
  $("doc-appt-list").className = "";
  $("doc-appt-list").innerHTML = rows.map(({ p, a, idx }) => `
    <div class="list-item">
      <div class="row"><strong>${esc(fmtDate(a.date))}</strong><span class="badge${a.status === "Confirmed" ? " ok" : ""}">${esc(a.status)}</span></div>
      <small class="muted">${esc(p.name)} (${esc(p.id)}) · ${esc(a.reason || "Follow-up visit")}</small>
      ${a.status === "Requested" ? `<div style="margin-top:0.35rem"><button type="button" class="btn btn-secondary" data-confirm-pid="${esc(p.id)}" data-confirm-idx="${idx}">Confirm</button></div>` : ""}
    </div>`).join("");
}

function bindDoctor() {
  $("doc-fetch-btn").addEventListener("click", () => loadDocPatient($("doc-patient-id").value));
  $("doc-patient-id").addEventListener("keydown", (e) => { if (e.key === "Enter") loadDocPatient($("doc-patient-id").value); });

  $("doc-lab-options").addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    const t = chip.dataset.test;
    if (docSelectedTests.has(t)) { docSelectedTests.delete(t); chip.classList.remove("active"); }
    else { docSelectedTests.add(t); chip.classList.add("active"); }
    $("doc-lab-count").textContent = docSelectedTests.size;
  });

  $("doc-med-tbody").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-remove]");
    if (!btn) return;
    docDraftMeds.splice(Number(btn.dataset.remove), 1);
    renderDocMeds();
  });

  $("doc-appt-list").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-confirm-pid]");
    if (!btn) return;
    const appt = DB.patients[btn.dataset.confirmPid].appointments[Number(btn.dataset.confirmIdx)];
    appt.status = "Confirmed";
    appt.doctor = currentUser.name;
    appt.dept = currentUser.department;
    persist();
    renderDocAppointments();
    notify("Appointment confirmed", `Visit on ${fmtDate(appt.date)} is now confirmed and the patient will see it.`);
  });

  // Register a new patient
  $("doc-reg-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = $("doc-reg-name").value.trim();
    const ageRaw = $("doc-reg-age").value.trim();
    const gender = $("doc-reg-gender").value;
    const blood = $("doc-reg-blood").value;
    const phone = $("doc-reg-phone").value.trim();
    const email = $("doc-reg-email").value.trim();
    const history = $("doc-reg-history").value.trim();

    if (!name) return fail("Patient name required", "Enter the patient's full name.", "doc-reg-name");
    if (!NAME_RE.test(name)) return fail("Invalid name", "Name may contain only letters, spaces, dots, hyphens and apostrophes (2–60 characters).", "doc-reg-name");
    if (!ageRaw) return fail("Age required", "Enter the patient's age.", "doc-reg-age");
    if (!/^\d+$/.test(ageRaw)) return fail("Invalid age", "Age must be a whole number (digits only).", "doc-reg-age");
    const age = parseInt(ageRaw, 10);
    if (age > 120) return fail("Invalid age", "Age must be between 0 and 120.", "doc-reg-age");
    if (!gender) return fail("Gender required", "Select the patient's gender.", "doc-reg-gender");
    if (!blood) return fail("Blood group required", "Select the patient's blood group (choose Unknown if not known).", "doc-reg-blood");
    if (!phone) return fail("Mobile number required", "Enter the patient's 10-digit mobile number.", "doc-reg-phone");
    if (!/^\d{10}$/.test(phone)) return fail("Invalid mobile number", "Mobile number must be exactly 10 digits (no spaces or symbols).", "doc-reg-phone");
    if (email && !isValidEmail(email)) return fail("Invalid email format", "Enter a valid email address, e.g. patient@example.org, or leave it blank.", "doc-reg-email");
    if (email && emailTaken(email)) return fail("Email already in use", "A user with this email already exists.", "doc-reg-email");
    if (Object.values(DB.patients).some((p) => p.phone === phone && p.name.toLowerCase() === name.toLowerCase())) {
      return fail("Patient already registered", "A patient with this name and mobile number is already on record. Look them up by ID instead.", "doc-reg-name");
    }

    const id = createPatient({ name, age, gender, bloodGroup: blood, phone, history });
    if (email) DB.staff.push({ name, role: "Patient", department: "OPD Patient", email, password: "demo", patientId: id });
    persist();
    $("doc-reg-form").reset();
    renderQuickIds("doc-quick-ids", "doc-patient-id");
    notify("Patient registered", `${name} has been registered with Patient ID ${id}.` + (email ? `\nPatient login: ${email} / demo` : ""), () => {
      $("doc-patient-id").value = id;
      loadDocPatient(id);
    });
  });

  $("doc-add-med-btn").addEventListener("click", () => {
    if (!docPatient) return fail("No patient loaded", "Fetch a patient before adding medicines.", "doc-patient-id");
    const med = DB.medicines.find((m) => m.id === $("doc-med-select").value);
    if (!med) return fail("Select a medicine", "Choose a medicine from the list.", "doc-med-select");
    if (med.stock <= 0) return fail("Medicine out of stock", `${med.name} is out of stock in the pharmacy. Choose an alternative medicine.`, "doc-med-select");
    const dosage = validateDosage($("doc-med-dosage").value);
    if (!dosage.valid) return fail("Invalid dosage", dosage.error, "doc-med-dosage");
    const duration = parseDuration($("doc-med-duration").value);
    if (!duration.valid) return fail("Invalid duration", duration.error, "doc-med-duration");
    if (docDraftMeds.some((m) => m.id === med.id)) return fail("Duplicate medicine", `${med.name} is already added to this prescription.`, "doc-med-select");

    docDraftMeds.push({ id: med.id, name: med.name, dosage: dosage.value, duration: duration.value });
    $("doc-med-dosage").value = "";
    $("doc-med-duration").value = "";
    renderDocMeds();
  });

  $("doc-save-rx-btn").addEventListener("click", () => {
    if (!docPatient) return fail("No patient loaded", "Load a patient first by entering a Patient ID above.", "doc-patient-id");
    if (docDraftMeds.length === 0 && docSelectedTests.size === 0) return fail("Nothing to prescribe", "Add at least one medicine or select a lab test before saving.", "doc-med-select");
    const notes = $("doc-notes").value.trim();
    if (notes.length < 5) return fail("Case summary required", "Enter the case summary (at least 5 characters) before saving.", "doc-notes");
    const followUp = $("doc-followup").value;
    if (followUp && followUp < todayISO()) return fail("Invalid follow-up date", "The follow-up date cannot be in the past.", "doc-followup");

    const review = [
      `Patient: ${docPatient.name} (${docPatient.id})`,
      `Medicines: ${docDraftMeds.length ? docDraftMeds.map((m) => m.name).join(", ") : "none"}`,
      `Lab tests: ${docSelectedTests.size ? [...docSelectedTests].join(", ") : "none"}`,
      `Follow-up: ${followUp ? fmtDate(followUp) : "not set"}`,
      "", "Save and send to pharmacy?"
    ].join("\n");
    ask("Review prescription", review, "Save & Send", () => commitPrescription(notes, followUp));
  });
}

function commitPrescription(notes, followUp) {
  const pat = docPatient;
  const rxNo = `RX-${stamp()}-${pad(DB.seq.rx++, 3)}`;
  const rx = {
    rxNo, date: todayISO(), doctor: currentUser.name, summary: notes, followUp: followUp || "", billNo: "",
    meds: docDraftMeds.map((m) => ({ ...m })),
    tests: [...docSelectedTests].map((name) => ({ name, status: "Pending", result: "" }))
  };
  pat.prescriptions.unshift(rx);
  let appt = null;
  if (followUp) {
    appt = { date: followUp, doctor: currentUser.name, dept: currentUser.department, status: "Confirmed", reason: "Follow-up visit" };
    pat.appointments.push(appt);
  }

  const trySave = () => {
    if (persist()) {
      $("doc-rx-no").textContent = rxNo;
      $("doc-rx-date").textContent = fmtDate(rx.date);
      resetDocDraft();
      renderDocHistory(pat);
      renderDocAppointments();
      notify("Prescription saved", `${rxNo} was saved to ${pat.name}'s record and sent to the pharmacy.`);
    } else {
      openPopup({
        type: "error", title: "Could not save prescription",
        message: "The record could not be saved (browser storage is full or blocked). You can retry now.",
        okText: "Retry", cancelText: "Cancel", onOk: trySave,
        onCancel: () => { pat.prescriptions.shift(); if (appt) pat.appointments.pop(); }
      });
    }
  };
  trySave();
}

// ─── PHARMACY CONSOLE ───────────────────────────────────────────
const gstRule = () => DB.rules.find((r) => r.kind === "tax") || { category: "GST", rate: 0 };
const findMed = (m) => DB.medicines.find((x) => x.id === m.id || x.name === m.name);
const lastBillFor = (pid) => DB.bills.filter((b) => b.patientId === pid).slice(-1)[0] || null;
const billForPrescription = (rx) => rx && rx.billNo ? DB.bills.find((bill) => bill.billNo === rx.billNo) || null : null;

function initPharmacyConsole() {
  pharmPatient = null;
  renderQuickIds("pharm-quick-ids", "pharm-patient-id");
  $("pharm-patient-id").value = "";
  $("pharm-discount-cat").innerHTML = `<option value="">Select category (optional)</option>` +
    DB.rules.filter((r) => r.kind === "discount").map((r) => `<option value="${r.rate}">${esc(r.category)} (${r.rate}%)</option>`).join("");
  $("pharm-gst-label").textContent = `${gstRule().category} (${gstRule().rate}%)`;
  $("pharm-bill-by").textContent = currentUser.name;
  renderRestockSelect();
  clearPharmacyPatient();
}

function renderRestockSelect() {
  $("pharm-restock-med").innerHTML = DB.medicines.map((m) => `<option value="${esc(m.id)}">${esc(m.name)} (stock: ${m.stock})</option>`).join("");
}

function clearPharmacyPatient() {
  pharmPatient = null;
  $("pharm-patient-details").className = "empty-state";
  $("pharm-patient-details").textContent = "No patient loaded yet — fetch a patient ID above.";
  $("pharm-med-list").className = "empty-state";
  $("pharm-med-list").textContent = "Medicine list will appear once a patient is loaded.";
  $("pharm-test-list").className = "empty-state";
  $("pharm-test-list").textContent = "Lab tests will appear once a patient is loaded.";
  $("pharm-test-count").textContent = "0 tests";
  $("pharm-discount").value = "0";
  $("pharm-discount").disabled = false;
  $("pharm-discount-cat").value = "";
  $("pharm-discount-cat").disabled = false;
  $("pharm-item-count-label").textContent = "Items to bill";
  $("pharm-total-label").textContent = "Total payable";
  $("pharm-gen-bill-btn").disabled = false;
  $("pharm-gen-bill-btn").textContent = "Generate Final Bill";
  $("pharm-gst-label").textContent = `${gstRule().category} (${gstRule().rate}%)`;
  ["pharm-bill-no", "pharm-bill-time", "pharm-bill-patient", "pharm-bill-pid"].forEach((id) => { $(id).textContent = "—"; });
  $("pharm-bill-paid").textContent = "₹0.00";
  recalcPharmacyBill();
}

function renderPharmacyPatient() {
  const pat = pharmPatient;
  const rx = pat.prescriptions[0];
  const bill = billForPrescription(rx);
  const billed = !!(rx && rx.billNo);
  $("pharm-patient-details").className = "";
  $("pharm-patient-details").innerHTML = `<strong>${esc(pat.name)}</strong> (${esc(pat.id)}) · ${esc(ageText(pat))}, ${esc(pat.gender)}`;
  $("pharm-bill-patient").textContent = pat.name;
  $("pharm-bill-pid").textContent = pat.id;
  $("pharm-item-count-label").textContent = billed ? "Items billed" : "Items to bill";
  $("pharm-total-label").textContent = billed ? "Previously billed total" : "Total payable";
  $("pharm-discount").disabled = billed;
  $("pharm-discount-cat").disabled = billed;
  $("pharm-gen-bill-btn").disabled = billed;
  $("pharm-gen-bill-btn").textContent = billed ? "Already billed" : "Generate Final Bill";
  if (bill) {
    $("pharm-bill-no").textContent = bill.billNo;
    $("pharm-bill-time").textContent = `${fmtDate(bill.date)}, ${bill.time}`;
    $("pharm-bill-patient").textContent = bill.patientName;
    $("pharm-bill-pid").textContent = bill.patientId;
    $("pharm-bill-by").textContent = bill.by;
    $("pharm-bill-paid").textContent = inr(bill.total);
    $("pharm-discount").value = String(bill.discountPct);
    $("pharm-gst-label").textContent = `${gstRule().category} (${bill.gstPct}%)`;
  }

  if (!rx || rx.meds.length === 0) {
    $("pharm-med-list").className = "empty-state";
    $("pharm-med-list").textContent = "No prescribed medicines found for the latest prescription.";
  } else {
    const billed = !!rx.billNo;
    $("pharm-med-list").className = "";
    $("pharm-med-list").innerHTML =
      `<p class="hint" style="margin:0 0 0.4rem">Prescription ${esc(rx.rxNo)} · ${esc(fmtDate(rx.date))} · Dr. ${esc(String(rx.doctor).replace(/^Dr\.\s*/, ""))}${billed ? ` · <strong>already billed (${esc(rx.billNo)})</strong>` : ""}</p>` +
      rx.meds.map((m, idx) => {
        const cat = findMed(m);
        const inStock = !!cat && cat.stock > 0;
        const price = cat ? cat.price : 0;
        return `
        <div class="list-item row">
          <label class="row" style="justify-content:flex-start;cursor:pointer">
            <input type="checkbox" class="pharm-med-chk" data-idx="${idx}" data-price="${price}" ${inStock && !billed ? "checked" : "disabled"} style="width:auto" />
            <span><strong>${esc(m.name)}</strong> (${esc(m.dosage)}, ${esc(m.duration)})</span>
          </label>
          <span>${cat ? inr(price) : "n/a"} · <span class="badge ${inStock ? "ok" : "low"}">${!cat ? "Not in catalogue" : inStock ? "Available" : "Out of Stock"}</span></span>
        </div>`;
      }).join("");
  }

  const tests = rx && rx.tests ? rx.tests : [];
  $("pharm-test-count").textContent = tests.length + " test" + (tests.length === 1 ? "" : "s");
  if (!tests.length) {
    $("pharm-test-list").className = "empty-state";
    $("pharm-test-list").textContent = "No lab tests prescribed in the latest prescription.";
  } else {
    $("pharm-test-list").className = "";
    $("pharm-test-list").innerHTML = tests.map((t) => `
      <div class="list-item row"><span><strong>${esc(t.name)}</strong></span><span class="badge">Prescribed</span></div>`).join("");
  }
  recalcPharmacyBill();
}

// Returns discount % or null (and shows a popup) when invalid.
function readDiscount(showError) {
  const raw = $("pharm-discount").value.trim();
  if (raw === "") return 0;
  if (!/^\d+(\.\d+)?$/.test(raw) || parseFloat(raw) > 100) {
    if (showError) fail("Invalid discount", "Discount must be a number between 0 and 100.", "pharm-discount");
    return null;
  }
  return parseFloat(raw);
}

function billTotals() {
  const checked = [...document.querySelectorAll(".pharm-med-chk:checked")];
  const subtotal = checked.reduce((s, el) => s + parseFloat(el.dataset.price), 0);
  const discPct = readDiscount(false) ?? 0;
  const afterDisc = subtotal * (1 - discPct / 100);
  const gstPct = gstRule().rate;
  const gst = afterDisc * gstPct / 100;
  return { checked, subtotal, discPct, gstPct, gst, total: afterDisc + gst };
}

function recalcPharmacyBill() {
  const rx = pharmPatient && pharmPatient.prescriptions[0];
  const bill = billForPrescription(rx);
  if (bill) {
    const afterDiscount = bill.subtotal * (1 - bill.discountPct / 100);
    $("pharm-item-count").textContent = bill.items.length;
    $("pharm-subtotal").textContent = inr(bill.subtotal);
    $("pharm-gst-amt").textContent = inr(afterDiscount * bill.gstPct / 100);
    $("pharm-total").textContent = inr(bill.total);
    return;
  }
  const t = billTotals();
  $("pharm-item-count").textContent = t.checked.length;
  $("pharm-subtotal").textContent = inr(t.subtotal);
  $("pharm-gst-amt").textContent = inr(t.gst);
  $("pharm-total").textContent = inr(t.total);
}

function billHTML(bill, duplicate) {
  return `
    <div class="bill-head">
      <h2>HMIS Hospital — Pharmacy Bill</h2>
      ${duplicate ? `<div class="dup-stamp">DUPLICATE COPY</div>` : ""}
    </div>
    <div class="bill-meta">
      <div><strong>Bill No:</strong> ${esc(bill.billNo)}</div>
      <div><strong>Date:</strong> ${esc(fmtDate(bill.date))}, ${esc(bill.time)}</div>
      <div><strong>Patient:</strong> ${esc(bill.patientName)} (${esc(bill.patientId)})</div>
      <div><strong>Billed by:</strong> ${esc(bill.by)}</div>
    </div>
    <table class="data-table">
      <thead><tr><th>Item</th><th style="text-align:right">Price</th></tr></thead>
      <tbody>${bill.items.map((i) => `<tr><td>${esc(i.name)}</td><td style="text-align:right">${inr(i.price)}</td></tr>`).join("")}</tbody>
    </table>
    <div class="stat-row"><span>Subtotal</span><strong>${inr(bill.subtotal)}</strong></div>
    <div class="stat-row"><span>Discount (${bill.discountPct}%)</span><strong>− ${inr(bill.subtotal * bill.discountPct / 100)}</strong></div>
    <div class="stat-row"><span>GST (${bill.gstPct}%)</span><strong>${inr(bill.subtotal * (1 - bill.discountPct / 100) * bill.gstPct / 100)}</strong></div>
    <div class="stat-row total"><span>Total paid</span><strong>${inr(bill.total)}</strong></div>
    <p class="hint" style="text-align:center;margin-top:1rem">Thank you. Get well soon.</p>`;
}

function openBillModal(bill, duplicate) {
  $("bill-print-content").innerHTML = billHTML(bill, duplicate);
  show("bill-modal-overlay");
}
function closeBillModal() {
  hide("bill-modal-overlay");
  if (pharmPatient && currentUser && currentUser.role === "Pharmacist") { renderRestockSelect(); renderPharmacyPatient(); }
}

function bindPharmacy() {
  const fetchPharm = () => {
    const pat = lookupPatient($("pharm-patient-id").value, "pharm-patient-id");
    clearPharmacyPatient();
    if (!pat) return;
    pharmPatient = pat;
    renderPharmacyPatient();
  };
  $("pharm-fetch-btn").addEventListener("click", fetchPharm);
  $("pharm-patient-id").addEventListener("keydown", (e) => { if (e.key === "Enter") fetchPharm(); });

  $("pharm-med-list").addEventListener("change", (e) => { if (e.target.classList.contains("pharm-med-chk")) recalcPharmacyBill(); });
  $("pharm-discount").addEventListener("input", recalcPharmacyBill);
  $("pharm-discount").addEventListener("change", () => {
    if (readDiscount(true) === null) { $("pharm-discount").value = "0"; recalcPharmacyBill(); }
  });
  $("pharm-discount-cat").addEventListener("change", (e) => {
    if (e.target.value !== "") { $("pharm-discount").value = e.target.value; recalcPharmacyBill(); }
  });

  $("pharm-gen-bill-btn").addEventListener("click", () => {
    if (!pharmPatient) return fail("No patient loaded", "Fetch a patient before generating a bill.", "pharm-patient-id");
    const rx = pharmPatient.prescriptions[0];
    if (!rx || rx.meds.length === 0) return fail("Nothing to bill", "The latest prescription has no medicines.");
    if (rx.billNo) return fail("Already billed", `Prescription ${rx.rxNo} was already billed (${rx.billNo}). Use "Reprint duplicate bill" for another copy.`);
    if (readDiscount(true) === null) return;
    const t = billTotals();
    if (t.checked.length === 0) return fail("No medicines selected", "Select at least one available medicine before generating the bill.");

    ask("Generate final bill?", `Patient: ${pharmPatient.name} (${pharmPatient.id})\nItems: ${t.checked.length}\nTotal payable: ${inr(t.total)}\n\nStock will be reduced for the supplied medicines.`, "Generate bill", () => {
      const items = t.checked.map((el) => {
        const m = rx.meds[Number(el.dataset.idx)];
        const cat = findMed(m);
        cat.stock = Math.max(0, cat.stock - 1);
        return { name: m.name, price: cat.price };
      });
      const bill = {
        billNo: `BL-${stamp()}-${pad(DB.seq.bill++, 3)}`, date: todayISO(), time: nowTime(),
        patientId: pharmPatient.id, patientName: pharmPatient.name, items,
        subtotal: t.subtotal, discountPct: t.discPct, gstPct: t.gstPct, total: t.total, by: currentUser.name
      };
      DB.bills.push(bill);
      rx.billNo = bill.billNo;
      persist();
      $("pharm-bill-no").textContent = bill.billNo;
      $("pharm-bill-time").textContent = `${fmtDate(bill.date)}, ${bill.time}`;
      $("pharm-bill-paid").textContent = inr(bill.total);
      openBillModal(bill, false);
    });
  });

  $("pharm-dup-bill-btn").addEventListener("click", () => {
    if (!pharmPatient) return fail("No patient loaded", "Fetch a patient before reprinting a bill.", "pharm-patient-id");
    const bill = lastBillFor(pharmPatient.id);
    if (!bill) return fail("No bill found", `${pharmPatient.name} has no bill on record yet.`);
    openBillModal(bill, true);
  });

  $("pharm-restock-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const raw = $("pharm-restock-qty").value.trim();
    if (!raw) return fail("Quantity required", "Enter the quantity to add to stock.", "pharm-restock-qty");
    if (!/^\d+$/.test(raw)) return fail("Invalid quantity", "Quantity must be a whole number (digits only).", "pharm-restock-qty");
    const qty = parseInt(raw, 10);
    if (qty < 1 || qty > 1000) return fail("Invalid quantity", "Quantity must be between 1 and 1000.", "pharm-restock-qty");
    const med = DB.medicines.find((m) => m.id === $("pharm-restock-med").value);
    med.stock += qty;
    persist();
    $("pharm-restock-qty").value = "";
    renderRestockSelect();
    if (pharmPatient) renderPharmacyPatient();
    notify("Stock updated", `${qty} units added. ${med.name} now has ${med.stock} in stock.`);
  });
}

// ─── ADMIN CONSOLE ──────────────────────────────────────────────
function initAdminConsole() {
  $("admin-staff-search").value = "";
  renderAdmin();
}

function renderAdmin() {
  const staff = DB.staff.filter((u) => u.role !== "Patient");
  const doctors = DB.staff.filter((u) => u.role === "Doctor");
  $("admin-stat-staff").textContent = staff.length;
  $("admin-stat-on-duty").textContent = doctors.filter((d) => d.onDuty).length;
  $("admin-stat-patients").textContent = Object.keys(DB.patients).length;
  $("admin-stat-revenue").textContent = inr(DB.bills.reduce((s, b) => s + b.total, 0));

  const q = $("admin-staff-search").value.trim().toLowerCase();
  const rows = DB.staff.filter((u) => !q || [u.name, u.role, u.department].some((v) => String(v).toLowerCase().includes(q)));
  $("admin-user-count").textContent = `${DB.staff.length} users`;
  $("admin-staff-tbody").innerHTML = rows.length ? rows.map((u) => `
    <tr><td>${esc(u.name)}</td><td>${esc(u.role)}</td><td>${esc(u.department)}</td><td>${esc(u.email)}</td>
    <td>${u.email === currentUser.email ? `<span class="muted">You</span>` : `<button type="button" class="btn btn-outline" data-del="${esc(u.email)}">Delete</button>`}</td></tr>`).join("")
    : `<tr><td colspan="5" class="empty-state">No staff match your search.</td></tr>`;

  $("admin-roster-list").innerHTML = doctors.length ? doctors.map((d) => `
    <div class="list-item row">
      <div><strong>${esc(d.name)}</strong><br><small class="muted">${esc(d.department)}</small></div>
      <button type="button" class="badge ${d.onDuty ? "ok" : "low"} badge-btn" data-duty="${esc(d.email)}">${d.onDuty ? "On Duty" : "Off Duty"}</button>
    </div>`).join("") : `<p class="empty-state">No doctors yet.</p>`;

  $("admin-discount-tbody").innerHTML = DB.rules.map((r, i) => `
    <tr><td>${esc(r.category)}</td><td><input type="text" id="rule-${i}" class="rate-input" value="${r.rate}" inputmode="decimal" /></td></tr>`).join("");

  $("admin-equip-count").textContent = `${DB.equipment.length} items`;
  $("admin-equip-list").innerHTML = DB.equipment.map((eq, i) => `
    <div class="list-item row">
      <div><strong>${esc(eq.name)}</strong><br><small class="muted">Qty: ${eq.qty}</small></div>
      <button type="button" class="badge ${eq.status === "Working" ? "ok" : "low"} badge-btn" data-equip="${i}">${esc(eq.status)}</button>
    </div>`).join("");
}

function bindAdmin() {
  $("admin-staff-search").addEventListener("input", renderAdmin);

  $("admin-staff-tbody").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-del]");
    if (!btn) return;
    const user = DB.staff.find((u) => u.email === btn.dataset.del);
    if (!user) return;
    if (user.role === "Admin" && DB.staff.filter((u) => u.role === "Admin").length === 1) {
      return fail("Cannot delete user", "At least one Admin account must remain.");
    }
    ask("Delete user?", `${user.name} (${user.role}) will no longer be able to sign in. Patient records are kept.`, "Delete", () => {
      DB.staff = DB.staff.filter((u) => u.email !== user.email);
      persist();
      renderAdmin();
    });
  });

  $("admin-roster-list").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-duty]");
    if (!btn) return;
    const doc = DB.staff.find((u) => u.email === btn.dataset.duty);
    doc.onDuty = !doc.onDuty;
    persist();
    renderAdmin();
  });

  $("admin-equip-list").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-equip]");
    if (!btn) return;
    const eq = DB.equipment[Number(btn.dataset.equip)];
    eq.status = eq.status === "Working" ? "Under maintenance" : "Working";
    persist();
    renderAdmin();
  });

  $("admin-equip-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = $("admin-equip-name").value.trim();
    const qtyRaw = $("admin-equip-qty").value.trim();
    if (!name) return fail("Equipment name required", "Enter the equipment name.", "admin-equip-name");
    if (!/^[A-Za-z0-9][A-Za-z0-9 .\/-]{1,39}$/.test(name)) return fail("Invalid equipment name", "Use 2–40 letters, digits or spaces.", "admin-equip-name");
    if (!qtyRaw) return fail("Quantity required", "Enter the quantity.", "admin-equip-qty");
    if (!/^\d+$/.test(qtyRaw) || +qtyRaw < 1 || +qtyRaw > 999) return fail("Invalid quantity", "Quantity must be a whole number between 1 and 999.", "admin-equip-qty");
    if (DB.equipment.some((x) => x.name.toLowerCase() === name.toLowerCase())) return fail("Duplicate equipment", `${name} is already in the list.`, "admin-equip-name");
    DB.equipment.push({ name, qty: parseInt(qtyRaw, 10), status: "Working" });
    persist();
    $("admin-equip-form").reset();
    renderAdmin();
  });

  $("admin-rules-save-btn").addEventListener("click", () => {
    const next = [];
    for (let i = 0; i < DB.rules.length; i++) {
      const raw = $("rule-" + i).value.trim();
      if (!/^\d+(\.\d+)?$/.test(raw) || parseFloat(raw) > 100) {
        return fail("Invalid rate", `"${DB.rules[i].category}" must be a number between 0 and 100.`, "rule-" + i);
      }
      next.push(parseFloat(raw));
    }
    next.forEach((r, i) => { DB.rules[i].rate = r; });
    persist();
    notify("Rates saved", "Discount and tax rates were updated. New bills will use them.");
  });

  $("admin-user-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const name = $("admin-name").value.trim();
    const role = $("admin-role").value;
    let department = $("admin-dept").value.trim();
    const email = $("admin-email").value.trim();

    if (!name) return fail("Name required", "Enter the user's full name.", "admin-name");
    if (!NAME_RE.test(name)) return fail("Invalid name", "Name may contain only letters, spaces, dots, hyphens and apostrophes (2–60 characters).", "admin-name");
    if (!role) return fail("Role required", "Select a role for the user.", "admin-role");
    if (role === "Patient" && !department) department = "OPD Patient";
    if (!department) return fail("Department required", "Enter the user's department.", "admin-dept");
    if (!DEPT_RE.test(department)) return fail("Invalid department", "Department may contain only letters, spaces, & and hyphens (2–40 characters).", "admin-dept");
    if (!email) return fail("Email required", "Enter the user's email address.", "admin-email");
    if (!isValidEmail(email)) return fail("Invalid email format", "Please enter a valid email address (e.g. name@example.org).", "admin-email");
    if (emailTaken(email)) return fail("Email already in use", "A user with this email already exists.", "admin-email");

    const user = { name, role, department, email, password: "demo" };
    if (role === "Doctor") user.onDuty = true;
    if (role === "Patient") user.patientId = createPatient({ name });
    DB.staff.push(user);
    persist();
    $("admin-user-form").reset();
    renderAdmin();
    notify("User created", `${name} was added as ${role}.\nLogin: ${email} / demo` + (user.patientId ? `\nPatient ID: ${user.patientId}` : ""));
  });
}

// ─── PATIENT CONSOLE ────────────────────────────────────────────
const currentPatient = () => DB.patients[currentUser.patientId];

function initPatientConsole() {
  const pat = currentPatient();
  $("pat-id-line").textContent = pat
    ? `${pat.name} · Patient ID ${pat.id} — view your prescriptions, bills, medicine availability and request visits.`
    : "No patient record is linked to this account.";
  $("pat-stock-search").value = "";
  $("pat-visit-date").min = todayISO();
  renderPatientRecords();
  renderPatientStock();
  renderPatientAppointments();
}

function testBadge(t) {
  return t.status === "Report ready"
    ? `<span class="badge ok">Report ready</span> <small class="muted">${esc(t.result)}</small>`
    : `<span class="badge">${esc(t.status)}</span>`;
}

function renderPatientRecords() {
  const pat = currentPatient();
  if (!pat) return;
  $("pat-rx-count").textContent = `${pat.prescriptions.length} records`;
  if (!pat.prescriptions.length) {
    $("pat-rx-list").className = "empty-state";
    $("pat-rx-list").textContent = "No prescriptions found.";
  } else {
    $("pat-rx-list").className = "";
    $("pat-rx-list").innerHTML = pat.prescriptions.map((rx) => `
      <div class="list-item">
        <div class="row"><strong>${esc(rx.rxNo)}</strong><span>${esc(fmtDate(rx.date))}</span></div>
        <small class="muted">By ${esc(rx.doctor)}</small>
        ${rx.summary ? `<p style="margin-top:0.25rem">${esc(rx.summary)}</p>` : ""}
        <p style="margin-top:0.25rem">Medicines: ${esc(rx.meds.map((m) => m.name).join(", ") || "None")}</p>
        ${rx.tests && rx.tests.length ? `<div style="margin-top:0.2rem;font-size:0.84rem">${rx.tests.map((t) => `<div>${esc(t.name)} — ${testBadge(t)}</div>`).join("")}</div>` : ""}
        ${rx.followUp ? `<small class="muted">Follow-up: ${esc(fmtDate(rx.followUp))}</small>` : ""}
      </div>`).join("");
  }
  const bill = lastBillFor(pat.id);
  $("pat-last-bill-no").textContent = bill ? bill.billNo : "—";
  $("pat-last-bill-amt").textContent = bill ? inr(bill.total) : "₹0.00";
}

function renderPatientStock() {
  const q = $("pat-stock-search").value.toLowerCase();
  $("pat-stock-tbody").innerHTML = DB.medicines.filter((m) => m.name.toLowerCase().includes(q)).map((m) => `
    <tr><td>${esc(m.name)}</td><td>${inr(m.price)}</td>
    <td><span class="badge ${m.stock > 0 ? "ok" : "low"}">${m.stock > 0 ? `In Stock (${m.stock})` : "Out of Stock"}</span></td></tr>`).join("");
}

function renderPatientAppointments() {
  const pat = currentPatient();
  const list = $("pat-appt-list");
  if (!pat) return;
  $("pat-appt-count").textContent = pat.appointments.length;
  if (!pat.appointments.length) { list.className = "empty-state"; list.textContent = "No upcoming appointments."; return; }
  list.className = "";
  list.innerHTML = pat.appointments.map((a) => {
    const details = a.doctor ? `${a.doctor} · ${a.dept}` : a.reason ? `Reason: ${a.reason}` : "";
    return `<div class="list-item">
      <div class="row"><strong>${esc(fmtDate(a.date))}</strong><span class="badge${a.status === "Confirmed" ? " ok" : ""}">${esc(a.status)}</span></div>
      ${details ? `<small class="muted">${esc(details)}</small>` : ""}</div>`;
  }).join("");
}

function bindPatient() {
  $("pat-stock-search").addEventListener("input", renderPatientStock);

  $("pat-visit-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const pat = currentPatient();
    if (!pat) return fail("No patient record", "This account is not linked to a patient record.");
    const date = $("pat-visit-date").value;
    const reason = $("pat-visit-reason").value.trim();
    if (!date) return fail("Date required", "Choose your preferred visit date.", "pat-visit-date");
    if (date < todayISO()) return fail("Invalid date", "The visit date cannot be in the past.", "pat-visit-date");
    if (!reason) return fail("Reason required", "Describe your reason for the visit.", "pat-visit-reason");
    if (reason.length < 5) return fail("Reason too short", "Please describe your reason in at least 5 characters.", "pat-visit-reason");
    if (reason.length > 200) return fail("Reason too long", "Please keep the reason under 200 characters.", "pat-visit-reason");
    if (pat.appointments.some((a) => a.date === date)) return fail("Duplicate request", "You already have a visit or request on this date.", "pat-visit-date");

    pat.appointments.push({ date, reason, status: "Requested" });
    persist();
    renderPatientAppointments();
    $("pat-visit-form").reset();
    notify("Visit request sent", `Your request for ${fmtDate(date)} was submitted. It shows as Requested until a doctor confirms it.`);
  });
}

// ─── Bill modal + start-up ──────────────────────────────────────
function bindModal() {
  $("bill-print-btn").addEventListener("click", () => window.print());
  $("bill-close-btn").addEventListener("click", closeBillModal);
  $("bill-modal-overlay").addEventListener("click", (e) => { if (e.target === $("bill-modal-overlay")) closeBillModal(); });
}

document.addEventListener("DOMContentLoaded", () => {
  bindPopup();
  bindLogin();
  bindDoctor();
  bindPharmacy();
  bindAdmin();
  bindPatient();
  bindModal();
  renderDemoButtons();
});
