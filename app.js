// Seed Data aligned with Group 3 HMIS Case Study
const STAFF_ACCOUNTS = [
  { name: "Dr. Demo", role: "Doctor", department: "General Medicine", email: "doctor@example.org", password: "demo", onDuty: true },
  { name: "Pharmacist Demo", role: "Pharmacist", department: "Central Dispensary", email: "pharmacist@example.org", password: "demo", onDuty: true },
  { name: "Admin Demo", role: "Admin", department: "Hospital Administration", email: "admin@example.org", password: "demo", onDuty: true },
  { name: "Patient One", role: "Patient", department: "OPD Patient", email: "patient@example.org", password: "demo", patientId: "P-1001" }
];

const MEDICINES = [
  { id: "M-01", name: "Paracetamol 650mg", price: 25.0, stock: 120 },
  { id: "M-02", name: "Amoxicillin 500mg", price: 85.0, stock: 45 },
  { id: "M-03", name: "Cetirizine 10mg", price: 32.5, stock: 80 },
  { id: "M-04", name: "Pantoprazole 40mg", price: 60.0, stock: 0 },
  { id: "M-05", name: "Azithromycin 500mg", price: 110.0, stock: 30 }
];

const LAB_TESTS = ["Complete Blood Count (CBC)", "Lipid Profile", "Thyroid Function (TFT)", "Blood Sugar Fasting", "Chest X-Ray"];

const PATIENTS = {
  "P-1001": {
    id: "P-1001",
    name: "Patient One",
    age: 22,
    gender: "Not specified",
    bloodGroup: "Not specified",
    history: "Fictional demo record only. No real patient information.",
    prescriptions: [
      { rxNo: "RX-20260910-01", date: "10 Sep 2026", doctor: "Dr. Demo", meds: [{ name: "Paracetamol 650mg", dosage: "1-0-1 SOS", duration: "3 days" }, { name: "Cetirizine 10mg", dosage: "0-0-1 at night", duration: "5 days" }], tests: ["Complete Blood Count (CBC)"] },
      { rxNo: "RX-20260814-09", date: "14 Aug 2026", doctor: "Dr. Demo", meds: [{ name: "Pantoprazole 40mg", dosage: "1-0-0 before breakfast", duration: "7 days" }], tests: [] }
    ],
    lastBill: { billNo: "BL-20260910-114", amount: 142.50 },
    appointments: [
      { date: "20 Sep 2026", doctor: "Dr. Demo", dept: "General Medicine", status: "Confirmed" }
    ]
  },
  "P-1002": {
    id: "P-1002",
    name: "Patient Two",
    age: 34,
    gender: "Not specified",
    bloodGroup: "Not specified",
    history: "Fictional demo record only. No real patient information.",
    prescriptions: [
      { rxNo: "RX-20260912-04", date: "12 Sep 2026", doctor: "Dr. Demo", meds: [{ name: "Azithromycin 500mg", dosage: "1-0-0 after lunch", duration: "3 days" }], tests: ["Lipid Profile"] }
    ],
    lastBill: { billNo: "BL-20260912-119", amount: 110.00 },
    appointments: []
  }
};

const DISCOUNT_RULES = [
  { category: "Senior Citizen (60+)", discount: 15 },
  { category: "Hospital Staff / Student", discount: 20 },
  { category: "General OPD", discount: 0 },
  { category: "GST / Medical Tax", discount: 5 }
];

// State
let currentUser = null;
let docLoadedPatient = null;
let docDraftMeds = [];
let docSelectedTests = new Set();
let pharmLoadedPatient = null;

// DOM Helpers
const $ = (id) => document.getElementById(id);
const show = (id) => $(id).classList.remove("hidden");
const hide = (id) => $(id).classList.add("hidden");

// Validation helpers
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function isValidPatientId(pid) {
  return /^P-\d+$/.test(pid);
}

// Parses a duration string. Must be a number (of days).
// Accepts: "5", "5 days", "5 day", "10days"
// Rejects: "five days", "abc", "5 weeks", "", pure text
function parseDuration(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return { valid: false, error: "Duration is required. Enter a number of days (e.g. 5)." };

  // Extract the numeric part and the unit part
  const match = trimmed.match(/^(\d+)\s*(days?)?$/i);
  if (!match) {
    // Check if they typed something with letters but no valid number
    if (/[a-zA-Z]/.test(trimmed) && !/^\d/.test(trimmed)) {
      return { valid: false, error: "Duration must be a number. Enter a value in days (e.g. 5 or 5 days)." };
    }
    // Check for other units like weeks, months
    if (/\d+\s*(weeks?|months?|hours?|hrs?|mins?|minutes?)/i.test(trimmed)) {
      return { valid: false, error: "Duration must be in days only (e.g. 5 or 5 days). Other units are not accepted." };
    }
    // Contains decimal or negative
    if (/^-/.test(trimmed)) {
      return { valid: false, error: "Duration cannot be negative. Enter a positive number of days." };
    }
    if (/\./.test(trimmed)) {
      return { valid: false, error: "Duration must be a whole number of days (e.g. 5), not a decimal." };
    }
    return { valid: false, error: "Invalid duration. Enter a number of days (e.g. 5 or 5 days)." };
  }

  const num = parseInt(match[1], 10);
  if (num <= 0) return { valid: false, error: "Duration must be at least 1 day." };
  if (num > 365) return { valid: false, error: "Duration cannot exceed 365 days." };

  return { valid: true, value: num + " days" };
}

// Validates dosage: must be a non-empty text string, should not be purely numeric
function validateDosage(raw) {
  const trimmed = raw.trim();
  if (!trimmed) return { valid: false, error: "Dosage is required. Enter dosage instructions (e.g. 1-0-1 after food)." };
  // Pure number with no instructions is not a valid dosage
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    return { valid: false, error: "Dosage must include instructions, not just a number (e.g. 1-0-1 after food)." };
  }
  return { valid: true, value: trimmed };
}

// Hide a group of error element IDs
function hideErrors(...ids) {
  ids.forEach(id => hide(id));
}

// Initialize Login Demo Buttons
function initLogin() {
  const container = $("demo-account-list");
  container.innerHTML = STAFF_ACCOUNTS.map(acc => `
    <button type="button" class="demo-btn" data-email="${acc.email}">
      <strong>${acc.role}</strong>
      <span>${acc.name}</span>
    </button>
  `).join("");

  container.querySelectorAll(".demo-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      $("login-email").value = btn.dataset.email;
      $("login-password").value = "demo";
      hideErrors("login-error", "login-empty-error", "login-email-format-error");
    });
  });

  $("login-form").addEventListener("submit", (e) => {
    e.preventDefault();
    hideErrors("login-error", "login-empty-error", "login-email-format-error");

    const email = $("login-email").value.trim();
    const pwd = $("login-password").value;

    // Empty fields check
    if (!email || !pwd) {
      show("login-empty-error");
      return;
    }

    // Email format check
    if (!isValidEmail(email)) {
      show("login-email-format-error");
      return;
    }

    // Credential check
    const user = STAFF_ACCOUNTS.find(u => u.email.toLowerCase() === email.toLowerCase() && u.password === pwd);
    if (!user) {
      show("login-error");
      return;
    }

    loginAs(user);
  });

  $("logout-btn").addEventListener("click", () => {
    currentUser = null;
    ["doctor-view", "pharmacy-view", "admin-view", "patient-view", "topbar"].forEach(hide);
    show("login-view");
    // Reset login form
    $("login-form").reset();
    hideErrors("login-error", "login-empty-error", "login-email-format-error");
  });

  document.querySelectorAll(".quick-pid").forEach(link => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      $(link.dataset.target).value = link.dataset.pid;
    });
  });
}

function loginAs(user) {
  currentUser = user;
  hide("login-view");
  show("topbar");
  $("active-role-badge").textContent = user.role;
  $("active-user-name").textContent = user.name;

  ["doctor-view", "pharmacy-view", "admin-view", "patient-view"].forEach(hide);
  if (user.role === "Doctor") { show("doctor-view"); initDoctorConsole(); }
  if (user.role === "Pharmacist") { show("pharmacy-view"); initPharmacyConsole(); }
  if (user.role === "Admin") { show("admin-view"); initAdminConsole(); }
  if (user.role === "Patient") { show("patient-view"); initPatientConsole(); }
}

// ─── DOCTOR CONSOLE ─────────────────────────────────────────────
function initDoctorConsole() {
  // Reset state for fresh session
  docLoadedPatient = null;
  docDraftMeds = [];
  docSelectedTests.clear();

  $("doc-med-select").innerHTML = MEDICINES.map(m => `<option value="${m.name}">${m.name} (${m.stock > 0 ? "In Stock" : "Out of Stock"})</option>`).join("");
  $("doc-lab-options").innerHTML = LAB_TESTS.map(t => `<span class="chip" data-test="${t}">${t}</span>`).join("");

  $("doc-lab-options").querySelectorAll(".chip").forEach(chip => {
    chip.addEventListener("click", () => {
      const t = chip.dataset.test;
      if (docSelectedTests.has(t)) { docSelectedTests.delete(t); chip.classList.remove("active"); }
      else { docSelectedTests.add(t); chip.classList.add("active"); }
      $("doc-lab-count").textContent = docSelectedTests.size;
    });
  });

  // Reset display
  $("doc-patient-history").innerHTML = `<span class="empty-state">No patient loaded yet — fetch a patient ID above.</span>`;
  $("doc-med-tbody").innerHTML = "";
  $("doc-med-count").textContent = "0";
  $("doc-lab-count").textContent = "0";
  $("doc-rx-no").textContent = "—";
  $("doc-rx-patient").textContent = "—";
  hideErrors("doc-lookup-error", "doc-pid-empty-error", "doc-pid-format-error", "doc-med-error", "doc-save-error");
  hide("doc-save-success");
}

$("doc-fetch-btn").addEventListener("click", () => {
  hideErrors("doc-lookup-error", "doc-pid-empty-error", "doc-pid-format-error");

  const raw = $("doc-patient-id").value.trim();

  // Empty check
  if (!raw) {
    show("doc-pid-empty-error");
    docLoadedPatient = null;
    $("doc-patient-history").innerHTML = `<span class="empty-state">No patient loaded yet — fetch a patient ID above.</span>`;
    return;
  }

  const pid = raw.toUpperCase();

  // Format check
  if (!isValidPatientId(pid)) {
    show("doc-pid-format-error");
    docLoadedPatient = null;
    $("doc-patient-history").innerHTML = `<span class="empty-state">No patient loaded yet — fetch a patient ID above.</span>`;
    return;
  }

  // Lookup
  const pat = PATIENTS[pid];
  if (!pat) {
    show("doc-lookup-error");
    docLoadedPatient = null;
    $("doc-patient-history").innerHTML = `<span class="empty-state">No patient loaded yet — fetch a patient ID above.</span>`;
    return;
  }

  docLoadedPatient = pat;
  $("doc-rx-patient").textContent = `${pat.name} (${pat.id})`;
  $("doc-patient-history").innerHTML = `
    <p><strong>${pat.name}</strong> · ${pat.age} yrs, ${pat.gender} · Blood Group: <strong>${pat.bloodGroup}</strong></p>
    <p style="margin-top:0.35rem;color:var(--muted)">${pat.history}</p>
    <p style="margin-top:0.5rem;font-size:0.84rem"><strong>Past Prescriptions:</strong> ${pat.prescriptions.length} recorded</p>
  `;
  hide("doc-save-error");
  hide("doc-save-success");
});

$("doc-add-med-btn").addEventListener("click", () => {
  hide("doc-med-error");

  const name = $("doc-med-select").value;

  // Validate dosage (must be a text string with instructions)
  const dosageResult = validateDosage($("doc-med-dosage").value);
  if (!dosageResult.valid) {
    $("doc-med-error").textContent = dosageResult.error;
    show("doc-med-error");
    return;
  }

  // Validate duration (must be a number, only in days)
  const durationResult = parseDuration($("doc-med-duration").value);
  if (!durationResult.valid) {
    $("doc-med-error").textContent = durationResult.error;
    show("doc-med-error");
    return;
  }

  // Check for duplicate medicine in the current draft
  if (docDraftMeds.some(m => m.name === name)) {
    $("doc-med-error").textContent = `${name} is already added to this prescription.`;
    show("doc-med-error");
    return;
  }

  docDraftMeds.push({ name, dosage: dosageResult.value, duration: durationResult.value });
  $("doc-med-dosage").value = "";
  $("doc-med-duration").value = "";
  renderDocMeds();
});

function renderDocMeds() {
  $("doc-med-count").textContent = docDraftMeds.length;
  $("doc-med-tbody").innerHTML = docDraftMeds.map((m, idx) => `
    <tr>
      <td>${m.name}</td><td>${m.dosage}</td><td>${m.duration}</td>
      <td><button type="button" class="btn btn-outline" onclick="removeDocMed(${idx})">Remove</button></td>
    </tr>
  `).join("");
}
window.removeDocMed = (idx) => { docDraftMeds.splice(idx, 1); renderDocMeds(); };

$("doc-save-rx-btn").addEventListener("click", () => {
  hide("doc-med-error");

  if (!docLoadedPatient) {
    $("doc-save-error").textContent = "Load a patient first by entering a Patient ID above.";
    show("doc-save-error");
    hide("doc-save-success");
    return;
  }

  if (docDraftMeds.length === 0 && docSelectedTests.size === 0) {
    $("doc-save-error").textContent = "Add at least one medicine or select a lab test before saving.";
    show("doc-save-error");
    hide("doc-save-success");
    return;
  }

  hide("doc-save-error");
  const rxNo = "RX-20260916-" + Math.floor(100 + Math.random() * 900);
  docLoadedPatient.prescriptions.unshift({
    rxNo,
    date: "16 Sep 2026",
    doctor: currentUser.name,
    meds: [...docDraftMeds],
    tests: [...docSelectedTests]
  });
  $("doc-rx-no").textContent = rxNo;
  show("doc-save-success");
  docDraftMeds = [];
  docSelectedTests.clear();
  renderDocMeds();
  $("doc-lab-count").textContent = "0";
  $("doc-lab-options").querySelectorAll(".chip").forEach(c => c.classList.remove("active"));
});

// ─── PHARMACY CONSOLE ───────────────────────────────────────────
function initPharmacyConsole() {
  pharmLoadedPatient = null;
  $("pharm-patient-details").innerHTML = `<span class="empty-state">No patient loaded yet — fetch a patient ID above.</span>`;
  $("pharm-med-list").innerHTML = `<span class="empty-state">Medicine list will appear once a patient is loaded.</span>`;
  $("pharm-test-list").innerHTML = `<span class="empty-state">Lab tests will appear once a patient is loaded.</span>`;
  $("pharm-test-count").textContent = "0 tests";
  $("pharm-item-count").textContent = "0";
  $("pharm-subtotal").textContent = "₹0.00";
  $("pharm-total").textContent = "₹0.00";
  $("pharm-discount").value = "0";
  $("pharm-bill-no").textContent = "—";
  $("pharm-bill-time").textContent = "—";
  $("pharm-bill-patient").textContent = "—";
  $("pharm-bill-pid").textContent = "—";
  $("pharm-bill-paid").textContent = "₹0.00";
  hideErrors("pharm-lookup-error", "pharm-pid-empty-error", "pharm-pid-format-error", "pharm-bill-error", "pharm-discount-error");
  hide("pharm-bill-success");
}

$("pharm-fetch-btn").addEventListener("click", () => {
  hideErrors("pharm-lookup-error", "pharm-pid-empty-error", "pharm-pid-format-error");

  const raw = $("pharm-patient-id").value.trim();

  // Empty check
  if (!raw) {
    show("pharm-pid-empty-error");
    pharmLoadedPatient = null;
    $("pharm-patient-details").innerHTML = `<span class="empty-state">No patient loaded yet — fetch a patient ID above.</span>`;
    $("pharm-med-list").innerHTML = `<span class="empty-state">Medicine list will appear once a patient is loaded.</span>`;
    $("pharm-test-list").innerHTML = `<span class="empty-state">Lab tests will appear once a patient is loaded.</span>`;
    $("pharm-test-count").textContent = "0 tests";
    return;
  }

  const pid = raw.toUpperCase();

  // Format check
  if (!isValidPatientId(pid)) {
    show("pharm-pid-format-error");
    pharmLoadedPatient = null;
    return;
  }

  // Lookup
  const pat = PATIENTS[pid];
  if (!pat) {
    show("pharm-lookup-error");
    pharmLoadedPatient = null;
    return;
  }

  hide("pharm-bill-error");
  hide("pharm-bill-success");
  hide("pharm-discount-error");
  pharmLoadedPatient = pat;
  $("pharm-patient-details").innerHTML = `<strong>${pat.name}</strong> (${pat.id}) · ${pat.age} yrs, ${pat.gender}`;
  $("pharm-bill-patient").textContent = pat.name;
  $("pharm-bill-pid").textContent = pat.id;

  const latestRx = pat.prescriptions[0];

  // ── Prescribed medicines ──
  if (!latestRx || latestRx.meds.length === 0) {
    $("pharm-med-list").innerHTML = `<span class="empty-state">No prescribed medicines found for the latest prescription.</span>`;
  } else {
    $("pharm-med-list").innerHTML = latestRx.meds.map((m) => {
      const catalog = MEDICINES.find(item => item.name === m.name) || { price: 50, stock: 10 };
      const inStock = catalog.stock > 0;
      return `
        <div class="list-item" style="display:flex;justify-content:space-between;align-items:center">
          <label style="display:flex;align-items:center;gap:0.5rem;cursor:pointer">
            <input type="checkbox" class="pharm-med-chk" data-price="${catalog.price}" ${inStock ? "checked" : "disabled"} style="width:auto" />
            <span><strong>${m.name}</strong> (${m.dosage}, ${m.duration})</span>
          </label>
          <span>₹${catalog.price.toFixed(2)} · <span class="badge ${inStock ? "ok" : "low"}">${inStock ? "Available" : "Out of Stock"}</span></span>
        </div>
      `;
    }).join("");

    document.querySelectorAll(".pharm-med-chk").forEach(chk => chk.addEventListener("change", recalcPharmacyBill));
    recalcPharmacyBill();
  }

  // ── Prescribed lab tests (pharmacist can now see these) ──
  if (!latestRx || !latestRx.tests || latestRx.tests.length === 0) {
    $("pharm-test-list").innerHTML = `<span class="empty-state">No lab tests prescribed in the latest prescription.</span>`;
    $("pharm-test-count").textContent = "0 tests";
  } else {
    $("pharm-test-count").textContent = latestRx.tests.length + " test" + (latestRx.tests.length > 1 ? "s" : "");
    $("pharm-test-list").innerHTML = latestRx.tests.map(t => `
      <div class="list-item" style="display:flex;justify-content:space-between;align-items:center">
        <span><strong>${t}</strong></span>
        <span class="badge">Prescribed</span>
      </div>
    `).join("");
  }
});

$("pharm-discount").addEventListener("input", () => {
  const val = $("pharm-discount").value.trim();
  if (val !== "" && (isNaN(val) || parseFloat(val) < 0 || parseFloat(val) > 100)) {
    show("pharm-discount-error");
  } else {
    hide("pharm-discount-error");
  }
  recalcPharmacyBill();
});

function recalcPharmacyBill() {
  const checked = [...document.querySelectorAll(".pharm-med-chk:checked")];
  const subtotal = checked.reduce((sum, el) => sum + parseFloat(el.dataset.price), 0);
  const rawDisc = parseFloat($("pharm-discount").value);
  const discPct = (isNaN(rawDisc) || rawDisc < 0) ? 0 : Math.min(100, rawDisc);
  const total = subtotal * (1 - discPct / 100);
  $("pharm-item-count").textContent = checked.length;
  $("pharm-subtotal").textContent = `₹${subtotal.toFixed(2)}`;
  $("pharm-total").textContent = `₹${total.toFixed(2)}`;
}

$("pharm-gen-bill-btn").addEventListener("click", () => {
  hide("pharm-discount-error");

  // Discount validation
  const rawDisc = $("pharm-discount").value.trim();
  if (rawDisc !== "" && (isNaN(rawDisc) || parseFloat(rawDisc) < 0 || parseFloat(rawDisc) > 100)) {
    show("pharm-discount-error");
    hide("pharm-bill-success");
    return;
  }

  const checked = [...document.querySelectorAll(".pharm-med-chk:checked")];
  if (!pharmLoadedPatient || checked.length === 0) {
    show("pharm-bill-error");
    hide("pharm-bill-success");
    return;
  }
  hide("pharm-bill-error");
  const billNo = "BL-20260916-" + Math.floor(100 + Math.random() * 900);
  const totalText = $("pharm-total").textContent;
  $("pharm-bill-no").textContent = billNo;
  $("pharm-bill-time").textContent = "16 Sep 2026, 04:30 PM";
  $("pharm-bill-paid").textContent = totalText;
  pharmLoadedPatient.lastBill = { billNo, amount: parseFloat(totalText.replace("₹", "")) };
  show("pharm-bill-success");
});

// ─── ADMIN CONSOLE ──────────────────────────────────────────────
function initAdminConsole() {
  renderAdminTables();
  hideErrors("admin-user-error", "admin-email-error", "admin-dup-error");
}

function renderAdminTables() {
  $("admin-user-count").textContent = `${STAFF_ACCOUNTS.length} users`;
  $("admin-staff-tbody").innerHTML = STAFF_ACCOUNTS.map(u => `
    <tr><td>${u.name}</td><td>${u.role}</td><td>${u.department}</td><td>${u.email}</td></tr>
  `).join("");

  const doctors = STAFF_ACCOUNTS.filter(u => u.role === "Doctor");
  $("admin-roster-list").innerHTML = doctors.map(d => `
    <div class="list-item" style="display:flex;justify-content:space-between;align-items:center">
      <div><strong>${d.name}</strong><br><small style="color:var(--muted)">${d.department}</small></div>
      <span class="badge ${d.onDuty ? "ok" : "low"}">${d.onDuty ? "On Duty" : "Off Duty"}</span>
    </div>
  `).join("");

  $("admin-discount-tbody").innerHTML = DISCOUNT_RULES.map(r => `
    <tr><td>${r.category}</td><td>${r.discount}%</td></tr>
  `).join("");
}

$("admin-user-form").addEventListener("submit", (e) => {
  e.preventDefault();
  hideErrors("admin-user-error", "admin-email-error", "admin-dup-error");

  const name = $("admin-name").value.trim();
  const role = $("admin-role").value;
  const department = $("admin-dept").value.trim();
  const email = $("admin-email").value.trim();

  // Empty fields
  if (!name || !role || !department || !email) {
    show("admin-user-error");
    return;
  }

  // Email format
  if (!isValidEmail(email)) {
    show("admin-email-error");
    return;
  }

  // Duplicate email
  if (STAFF_ACCOUNTS.some(u => u.email.toLowerCase() === email.toLowerCase())) {
    show("admin-dup-error");
    return;
  }

  STAFF_ACCOUNTS.push({ name, role, department, email, password: "demo", onDuty: true });
  $("admin-user-form").reset();
  renderAdminTables();
});

// ─── PATIENT CONSOLE ────────────────────────────────────────────
function renderPatientAppointments(patient) {
  const list = $("pat-appt-list");
  $("pat-appt-count").textContent = patient.appointments.length;
  list.replaceChildren();

  if (patient.appointments.length === 0) {
    const emptyState = document.createElement("p");
    emptyState.className = "empty-state";
    emptyState.textContent = "No upcoming appointments.";
    list.appendChild(emptyState);
    return;
  }

  patient.appointments.forEach(appointment => {
    const item = document.createElement("div");
    item.className = "list-item";

    const row = document.createElement("div");
    row.style.display = "flex";
    row.style.justifyContent = "space-between";

    const date = document.createElement("strong");
    const parsedDate = /^\d{4}-\d{2}-\d{2}$/.test(appointment.date)
      ? new Date(`${appointment.date}T00:00:00`)
      : new Date(appointment.date);
    date.textContent = Number.isNaN(parsedDate.getTime())
      ? appointment.date
      : parsedDate.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

    const status = document.createElement("span");
    status.className = `badge${appointment.status === "Confirmed" ? " ok" : ""}`;
    status.textContent = appointment.status;
    row.append(date, status);
    item.appendChild(row);

    const detailsText = appointment.doctor
      ? `${appointment.doctor} · ${appointment.dept}`
      : appointment.reason ? `Reason: ${appointment.reason}` : "";
    if (detailsText) {
      const details = document.createElement("small");
      details.style.color = "var(--muted)";
      details.textContent = detailsText;
      item.appendChild(details);
    }

    list.appendChild(item);
  });
}

function initPatientConsole() {
  const pat = PATIENTS[currentUser.patientId || "P-1001"];
  $("pat-rx-count").textContent = `${pat.prescriptions.length} records`;
  $("pat-rx-list").innerHTML = pat.prescriptions.map(rx => `
    <div class="list-item">
      <div style="display:flex;justify-content:space-between">
        <strong>${rx.rxNo}</strong><span>${rx.date}</span>
      </div>
      <small style="color:var(--muted)">By ${rx.doctor}</small>
      <p style="margin-top:0.25rem">Medicines: ${rx.meds.map(m => m.name).join(", ") || "None"}</p>
      ${rx.tests && rx.tests.length > 0 ? `<p style="margin-top:0.15rem;font-size:0.84rem;color:var(--muted)">Lab tests: ${rx.tests.join(", ")}</p>` : ""}
    </div>
  `).join("");

  $("pat-last-bill-no").textContent = pat.lastBill.billNo;
  $("pat-last-bill-amt").textContent = `₹${pat.lastBill.amount.toFixed(2)}`;

  const renderStock = (q = "") => {
    const filtered = MEDICINES.filter(m => m.name.toLowerCase().includes(q.toLowerCase()));
    $("pat-stock-tbody").innerHTML = filtered.map(m => `
      <tr>
        <td>${m.name}</td>
        <td>₹${m.price.toFixed(2)}</td>
        <td><span class="badge ${m.stock > 0 ? "ok" : "low"}">${m.stock > 0 ? `In Stock (${m.stock})` : "Out of Stock"}</span></td>
      </tr>
    `).join("");
  };

  renderStock();
  $("pat-stock-search").addEventListener("input", (e) => renderStock(e.target.value));

  // Upcoming appointments
  renderPatientAppointments(pat);

  // Visit request form
  $("pat-visit-form").addEventListener("submit", (e) => {
    e.preventDefault();
    hide("pat-visit-error");
    hide("pat-visit-success");

    const date = $("pat-visit-date").value;
    const reason = $("pat-visit-reason").value.trim();
    if (!date || !reason) {
      show("pat-visit-error");
      return;
    }

    pat.appointments.push({ date, reason, status: "Requested" });
    renderPatientAppointments(pat);
    show("pat-visit-success");
    $("pat-visit-form").reset();
  });
}

// INIT
document.addEventListener("DOMContentLoaded", initLogin);
