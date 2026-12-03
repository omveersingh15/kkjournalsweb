let allData = [];
let filteredData = [];
let allCerts = [];

const loginSection = document.getElementById("loginSection");
const dashboardSection = document.getElementById("dashboardSection");
const loginError = document.getElementById("loginError");

async function initDashboard() {
  try {
    const res = await fetch("/api/admin/enquiries", { credentials: "same-origin" });
    if (!res.ok) {
      loginSection.classList.remove("hidden");
      dashboardSection.classList.add("hidden");
      return;
    }
    const data = await res.json();
    allData = data.enquiries || [];
    loginSection.classList.add("hidden");
    dashboardSection.classList.remove("hidden");
    applyFilters();
    await fetchCertificates();
    initCertificateDefaults();
  } catch {
    loginSection.classList.remove("hidden");
  }
}

initDashboard();

// Login Form Submit
document.getElementById("loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  loginError.textContent = "";
  const btn = document.getElementById("loginBtn");
  btn.disabled = true;
  btn.textContent = "Verifying...";

  try {
    const res = await fetch("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        username: document.getElementById("adminUserInput").value.trim(),
        password: document.getElementById("adminPassInput").value,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Login failed.");
    document.getElementById("adminPassInput").value = "";
    await initDashboard();
  } catch (err) {
    loginError.textContent = err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = "Secure Login";
  }
});

// Toggle Forgot Password View
const loginView = document.getElementById("loginView");
const forgotView = document.getElementById("forgotView");
const forgotMsg = document.getElementById("forgotMsg");

document.getElementById("showForgotBtn").addEventListener("click", () => {
  loginView.classList.add("hidden");
  forgotView.classList.remove("hidden");
  forgotMsg.textContent = "";
});

document.getElementById("backToLoginBtn").addEventListener("click", () => {
  forgotView.classList.add("hidden");
  loginView.classList.remove("hidden");
  loginError.textContent = "";
});

// Send OTP
document.getElementById("sendOtpBtn").addEventListener("click", async () => {
  const btn = document.getElementById("sendOtpBtn");
  btn.disabled = true;
  btn.textContent = "Sending OTP...";
  forgotMsg.textContent = "";
  try {
    const res = await fetch("/api/admin/forgot-otp", { method: "POST" });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to send OTP.");
    forgotMsg.style.color = "#059669";
    forgotMsg.textContent = data.message;
  } catch (err) {
    forgotMsg.style.color = "#dc2626";
    forgotMsg.textContent = err.message;
  } finally {
    btn.disabled = false;
    btn.textContent = "Resend OTP to Admin Gmail";
  }
});

// Reset Password with OTP
document.getElementById("resetOtpForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = document.getElementById("resetPassSubmitBtn");
  btn.disabled = true;
  forgotMsg.textContent = "";
  try {
    const res = await fetch("/api/admin/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        otp: document.getElementById("otpInput").value.trim(),
        newPassword: document.getElementById("resetNewPassInput").value,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Reset failed.");
    forgotMsg.style.color = "#059669";
    forgotMsg.textContent = data.message;
    document.getElementById("resetOtpForm").reset();
    setTimeout(() => {
      forgotView.classList.add("hidden");
      loginView.classList.remove("hidden");
    }, 1800);
  } catch (err) {
    forgotMsg.style.color = "#dc2626";
    forgotMsg.textContent = err.message;
  } finally {
    btn.disabled = false;
  }
});

// Change Password Modal
const changePassModal = document.getElementById("changePassModal");
const changePassMsg = document.getElementById("changePassMsg");

document.getElementById("openChangePassBtn").addEventListener("click", () => {
  changePassMsg.textContent = "";
  document.getElementById("changePassForm").reset();
  changePassModal.classList.remove("hidden");
});

document.getElementById("closeChangePassBtn").addEventListener("click", () => {
  changePassModal.classList.add("hidden");
});

document.getElementById("changePassForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  changePassMsg.textContent = "";
  try {
    const res = await fetch("/api/admin/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        oldPassword: document.getElementById("oldPassInput").value,
        newPassword: document.getElementById("newPassInput").value,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to update password.");
    changePassMsg.style.color = "#059669";
    changePassMsg.textContent = data.message;
    setTimeout(() => location.reload(), 1500);
  } catch (err) {
    changePassMsg.style.color = "#dc2626";
    changePassMsg.textContent = err.message;
  }
});

// Logout
document.getElementById("logoutBtn").addEventListener("click", async () => {
  await fetch("/api/admin/logout", { method: "POST", credentials: "same-origin" });
  location.reload();
});

// --- TAB SWITCHING (ENQUIRIES vs CERTIFICATES) ---
const tabEnquiriesBtn = document.getElementById("tabEnquiriesBtn");
const tabCertsBtn = document.getElementById("tabCertsBtn");
const enquiriesTabPanel = document.getElementById("enquiriesTabPanel");
const certsTabPanel = document.getElementById("certsTabPanel");

tabEnquiriesBtn.addEventListener("click", () => {
  tabEnquiriesBtn.classList.add("active");
  tabCertsBtn.classList.remove("active");
  enquiriesTabPanel.classList.remove("hidden");
  certsTabPanel.classList.add("hidden");
});

tabCertsBtn.addEventListener("click", () => {
  tabCertsBtn.classList.add("active");
  tabEnquiriesBtn.classList.remove("active");
  certsTabPanel.classList.remove("hidden");
  enquiriesTabPanel.classList.add("hidden");
  updateCertificatePreview();
});

// --- ENQUIRIES FILTERS & TABLE ---
document.getElementById("monthFilter").addEventListener("change", () => {
  if (document.getElementById("monthFilter").value) document.getElementById("dayFilter").value = "";
  applyFilters();
});
document.getElementById("dayFilter").addEventListener("change", () => {
  if (document.getElementById("dayFilter").value) document.getElementById("monthFilter").value = "";
  applyFilters();
});

["searchInput", "typeFilter", "sortOrder"].forEach((id) => {
  document.getElementById(id).addEventListener("input", applyFilters);
});

document.getElementById("resetFiltersBtn").addEventListener("click", () => {
  document.getElementById("searchInput").value = "";
  document.getElementById("monthFilter").value = "";
  document.getElementById("dayFilter").value = "";
  document.getElementById("typeFilter").value = "";
  document.getElementById("sortOrder").value = "newest";
  applyFilters();
});

function toLocalYMD(isoStr) {
  const d = new Date(isoStr);
  if (isNaN(d)) return "";
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function applyFilters() {
  const q = document.getElementById("searchInput").value.toLowerCase().trim();
  const monthVal = document.getElementById("monthFilter").value;
  const dayVal = document.getElementById("dayFilter").value;
  const typeVal = document.getElementById("typeFilter").value;
  const sortVal = document.getElementById("sortOrder").value;

  filteredData = allData.filter((item) => {
    const localDate = toLocalYMD(item.submittedAt);
    if (monthVal && !localDate.startsWith(monthVal)) return false;
    if (dayVal && localDate !== dayVal) return false;
    if (typeVal && item.formType !== typeVal) return false;
    if (q) {
      const blob = `${item.name} ${item.email} ${item.phone} ${item.alternatePhone} ${item.city} ${item.state} ${item.service}`.toLowerCase();
      if (!blob.includes(q)) return false;
    }
    return true;
  });

  filteredData.sort((a, b) => {
    const tA = new Date(a.submittedAt).getTime() || 0;
    const tB = new Date(b.submittedAt).getTime() || 0;
    return sortVal === "newest" ? tB - tA : tA - tB;
  });

  renderTable();
}

function escapeHtml(str) {
  return String(str || "").replace(/[&<>"']/g, (m) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[m]));
}

function renderTable() {
  document.getElementById("statTotal").textContent = filteredData.length;
  document.getElementById("statContact").textContent = filteredData.filter((x) => x.formType === "Contact").length;
  document.getElementById("statAdmission").textContent = filteredData.filter((x) => x.formType === "Admission").length;

  const tbody = document.getElementById("tableBody");
  if (filteredData.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center; padding: 2rem; color: #6b7280;">No enquiries found for the selected filter.</td></tr>`;
    return;
  }

  tbody.innerHTML = filteredData
    .map((item) => {
      const dateObj = new Date(item.submittedAt);
      const formattedDate = isNaN(dateObj)
        ? item.submittedAt
        : dateObj.toLocaleString("en-IN", {
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          });
      const badgeClass = item.formType === "Admission" ? "badge-admission" : "badge-contact";

      return `
      <tr>
        <td style="white-space:nowrap;">${escapeHtml(formattedDate)}</td>
        <td><span class="badge ${badgeClass}">${escapeHtml(item.formType)}</span></td>
        <td>
          <strong>${escapeHtml(item.name)}</strong><br/>
          <small style="color:#6b7280;">${escapeHtml(item.qualification)}</small>
        </td>
        <td>
          <div>📞 ${escapeHtml(item.phone)}</div>
          ${item.alternatePhone ? `<div style="font-size:0.8rem; color:#059669;">💬 ${escapeHtml(item.alternatePhone)}</div>` : ""}
          <div style="font-size:0.82rem;"><a href="mailto:${escapeHtml(item.email)}">${escapeHtml(item.email)}</a></div>
        </td>
        <td>${escapeHtml(item.city)}${item.state ? ", " + escapeHtml(item.state) : ""}</td>
        <td><strong>${escapeHtml(item.service)}</strong></td>
        <td><div class="req-text">${escapeHtml(item.requirements)}</div></td>
        <td>
          <button class="btn btn-danger" onclick="deleteEnquiry('${escapeHtml(item.submittedAt)}')">Delete</button>
        </td>
      </tr>
    `;
    })
    .join("");
}

async function deleteEnquiry(submittedAt) {
  if (!confirm("Kya aap is enquiry ko permanent delete karna chahte hain?")) return;
  try {
    const res = await fetch("/api/admin/enquiries", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ submittedAt }),
    });
    if (!res.ok) throw new Error("Delete failed");
    allData = allData.filter((item) => item.submittedAt !== submittedAt);
    applyFilters();
  } catch (err) {
    alert("Could not delete enquiry: " + err.message);
  }
}

document.getElementById("exportBtn").addEventListener("click", () => {
  if (filteredData.length === 0) return alert("Download karne ke liye koi data nahi hai.");
  const headers = ["Submitted At", "Form Type", "Name", "Email", "Phone", "Alternate Phone", "City", "State", "Qualification", "Service", "Requirements"];
  const csvRows = [headers.join(",")];
  filteredData.forEach((r) => {
    const row = [r.submittedAt, r.formType, r.name, r.email, r.phone, r.alternatePhone, r.city, r.state, r.qualification, r.service, r.requirements].map(
      (v) => `"${String(v || "").replace(/"/g, '""')}"`
    );
    csvRows.push(row.join(","));
  });
  const blob = new Blob([csvRows.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `KK_Journals_Enquiries_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
});

// --- 100% BUILT-IN REAL SCANNABLE QR CODE GENERATOR (NO INTERNET / NO CDN NEEDED) ---
function createOfflineQrSvg(text) {
  const bytes = Array.from(new TextEncoder().encode(text));
  // Versions 1 to 5 (Level L, single block, up to 106 bytes)
  const VERSIONS = [
    { v: 1, size: 21, data: 19, ec: 7, align: [] },
    { v: 2, size: 25, data: 34, ec: 10, align: [6, 18] },
    { v: 3, size: 29, data: 55, ec: 15, align: [6, 22] },
    { v: 4, size: 33, data: 80, ec: 20, align: [6, 26] },
    { v: 5, size: 37, data: 108, ec: 26, align: [6, 30] },
  ];
  const cfg = VERSIONS.find((x) => bytes.length + 2 <= x.data) || VERSIONS[4];
  const N = cfg.size;

  // GF(256) math for Reed-Solomon Error Correction
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x = (x << 1) ^ (x & 0x80 ? 0x11d : 0);
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);

  // Generator polynomial
  let gen =Array.of(1);
  for (let i = 0; i < cfg.ec; i++) {
    const next = new Array(gen.length + 1).fill(0);
    for (let j = 0; j < gen.length; j++) {
      next[j] ^= gen[j];
      next[j + 1] ^= gfMul(gen[j], EXP[i]);
    }
    gen = next;
  }

  // Encode byte stream
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, 8);
  bytes.slice(0, cfg.data - 2).forEach((b) => pushBits(b, 8));
  pushBits(0, Math.min(4, cfg.data * 8 - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i + b];
    codewords.push(byte);
  }
  const pads = [0xec, 0x11];
  let pIdx = 0;
  while (codewords.length < cfg.data) {
    codewords.push(pads[pIdx % 2]);
    pIdx++;
  }

  // Compute EC codewords
  const rem = new Array(cfg.ec).fill(0);
  for (const cw of codewords) {
    const factor = cw ^ rem[0];
    rem.shift();
    rem.push(0);
    for (let i = 0; i < cfg.ec; i++) {
      rem[i] ^= gfMul(gen[i + 1], factor);
    }
  }
  const allCodewords = codewords.concat(rem);

  // Build QR Matrix
  const grid = Array.from({ length: N }, () => Array(N).fill(false));
  const func = Array.from({ length: N }, () => Array(N).fill(false));

  const setModule = (r, c, val, isFunc = true) => {
    if (r >= 0 && r < N && c >= 0 && c < N) {
      grid[r][c] = val;
      if (isFunc) func[r][c] = true;
    }
  };

  // Finder patterns + separators
  const drawFinder = (r0, c0) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const onBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const inCore = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        setModule(r0 + r, c0 + c, inOuter && (onBorder || inCore), true);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, N - 7);
  drawFinder(N - 7, 0);

  // Alignment patterns
  for (const r0 of cfg.align) {
    for (const c0 of cfg.align) {
      if ((r0 === 6 && c0 === 6) || (r0 === 6 && c0 === N - 7) || (r0 === N - 7 && c0 === 6)) continue;
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          const val = Math.abs(r) === 2 || Math.abs(c) === 2 || (r === 0 && c === 0);
          setModule(r0 + r, c0 + c, val, true);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < N - 8; i++) {
    setModule(6, i, i % 2 === 0, true);
    setModule(i, 6, i % 2 === 0, true);
  }

  // Reserve Format Info & Dark Module
  setModule(N - 8, 8, true, true);
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      func[8][i] = true;
      func[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    func[8][N - 1 - i] = true;
    func[N - 1 - i][8] = true;
  }

  // Place data bits with Mask 0: (r + c) % 2 === 0
  let bitIdx = 0;
  let up = true;
  for (let right = N - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < N; step++) {
      const r = up ? N - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (!func[r][c]) {
          const cw = allCodewords[bitIdx >> 3] || 0;
          const bit = (cw >> (7 - (bitIdx & 7))) & 1;
          const mask = (r + c) % 2 === 0 ? 1 : 0;
          grid[r][c] = Boolean(bit ^ mask);
          bitIdx++;
        }
      }
    }
    up = !up;
  }

  // Write Format Bits (Level L, Mask 0 -> 0x77C4)
  const fmt = 0x77c4;
  for (let i = 0; i < 15; i++) {
    const bit = Boolean((fmt >> i) & 1);
    if (i < 6) setModule(i, 8, bit, true);
    else if (i < 8) setModule(i + 1, 8, bit, true);
    else setModule(N - 15 + i, 8, bit, true);

    if (i < 8) setModule(8, N - 1 - i, bit, true);
    else if (i < 9) setModule(8, 15 - i, bit, true);
    else setModule(8, 15 - i, bit, true);
  }

  let rects = "";
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (grid[r][c]) rects += `<rect x="${c}" y="${r}" width="1" height="1" fill="#000"/>`;
    }
  }
  return `<svg xmlns="http://w3.org" viewBox="-2 -2 ${N + 4} ${N + 4}" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${N + 4}" height="${N + 4}" fill="#fff"/>${rects}</svg>`;
}



// --- CERTIFICATES & LETTERS CONFIG + AUTO-DURATION ---
const DOC_CONFIG = {
  "Training Certificate": { prefix: "KKJ/TR", mode: "landscape", title: "CERTIFICATE OF TRAINING" },
  "Workshop / Seminar Certificate": { prefix: "KKJ/WS", mode: "landscape", title: "CERTIFICATE OF WORKSHOP / SEMINAR" },
  "Training Letter": { prefix: "KKJ/TL", mode: "portrait", title: "TRAINING CONFIRMATION LETTER" },
  "Experience Letter": { prefix: "KKJ/EX", mode: "portrait", title: "TO WHOMSOEVER IT MAY CONCERN" },
  "Joining Letter cum Offer Letter": { prefix: "KKJ/OL", mode: "portrait", title: "JOINING CUM OFFER LETTER" },
};

function generateNextCertNo(type) {
  const cfg = DOC_CONFIG[type] || DOC_CONFIG["Training Certificate"];
  const year = new Date().getFullYear();
  const base = `${cfg.prefix}/${year}/`;
  let maxNum = 0;
  allCerts.forEach((c) => {
    if (c.certNo && c.certNo.startsWith(base)) {
      const numPart = parseInt(c.certNo.slice(base.length), 10);
      if (!isNaN(numPart) && numPart > maxNum) maxNum = numPart;
    }
  });
  return `${base}${String(maxNum + 1).padStart(3, "0")}`;
}

function calculateAutoDuration(startYmd, endYmd) {
  if (!startYmd || !endYmd) return "";
  const s = new Date(startYmd + "T00:00:00");
  const e = new Date(endYmd + "T00:00:00");
  if (isNaN(s) || isNaN(e) || e < s) return "";
  const diffDays = Math.round((e - s) / (1000 * 60 * 60 * 24)) + 1;
  if (diffDays <= 14) return `${diffDays} Day${diffDays > 1 ? "s" : ""}`;
  const months = Math.max(1, Math.round(diffDays / 30));
  return `${months} Month${months > 1 ? "s" : ""}`;
}

function formatDisplayDate(ymd) {
  if (!ymd) return "—";
  const d = new Date(ymd + "T00:00:00");
  if (isNaN(d)) return ymd;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

function initCertificateDefaults() {
  const today = new Date().toISOString().slice(0, 10);
  if (!document.getElementById("certIssueInput").value) {
    document.getElementById("certIssueInput").value = today;
  }
  if (!document.getElementById("certOriginalNo").value && !document.getElementById("certNoInput").value) {
    const type = document.getElementById("certTypeInput").value;
    document.getElementById("certNoInput").value = generateNextCertNo(type);
  }
  updateCertificatePreview();
}

function updateCertificatePreview() {
  const type = document.getElementById("certTypeInput").value;
  const cfg = DOC_CONFIG[type] || DOC_CONFIG["Training Certificate"];
  const isLandscape = cfg.mode === "landscape";

  const sheet = document.getElementById("printableCertificate");
  const printStyle = document.getElementById("dynamicPrintPageStyle");
  const badge = document.getElementById("previewModeBadge");

  if (isLandscape) {
    sheet.classList.remove("is-portrait");
    sheet.classList.add("is-landscape");
    if (printStyle) printStyle.textContent = "@page { size: A4 landscape; margin: 0; }";
    if (badge) badge.textContent = `Live Preview — ${type} (A4 Landscape)`;
  } else {
    sheet.classList.remove("is-landscape");
    sheet.classList.add("is-portrait");
    if (printStyle) printStyle.textContent = "@page { size: A4 portrait; margin: 0; }";
    if (badge) badge.textContent = `Live Preview — ${type} (A4 Vertical)`;
  }

  const certNo = document.getElementById("certNoInput").value.trim() || "KKJ/TR/2026/001";
  const name = escapeHtml(document.getElementById("certNameInput").value.trim() || "Candidate Name");
  const detail = escapeHtml(document.getElementById("certDetailInput").value.trim());
  const prog = escapeHtml(document.getElementById("certProgInput").value.trim() || "Programme / Role Name");
  const start = escapeHtml(formatDisplayDate(document.getElementById("certStartInput").value));
  const endRaw = document.getElementById("certEndInput").value;
  const end = escapeHtml(formatDisplayDate(endRaw));
  const duration = escapeHtml(document.getElementById("certDurationInput").value.trim());
  const loc = escapeHtml(document.getElementById("certLocationInput").value.trim());
  const stipend = escapeHtml(document.getElementById("certStipendInput").value.trim());
  const issue = escapeHtml(formatDisplayDate(document.getElementById("certIssueInput").value));
  const sign = document.getElementById("certSignInput").value.trim() || "Authorized Signatory";
  const signRole = document.getElementById("certSignRoleInput").value.trim() || "KK Journals";
  const customBody = document.getElementById("certCustomBodyInput").value.trim();

  // Header Switch (Landscape Certificate vs Vertical Letterhead)
  const headerEl = document.getElementById("prevDocHeader");
  if (isLandscape) {
    headerEl.innerHTML = `
      <img src="assets/kklogo.jpg" alt="KK Journals Logo" />
      <div class="doc-brand">
        <h2>KK JOURNALS</h2>
        <p>Research • Training • Publication</p>
        <span>https://kkjournals.com</span>
      </div>
    `;
  } else {
    headerEl.innerHTML = `
      <div class="doc-header-left">
        <img src="assets/kklogo.jpg" alt="KK Journals Logo" />
        <div class="doc-brand">
          <h2>KK JOURNALS</h2>
          <p>Research • Training • Publication</p>
          <span>https://kkjournals.com | kkjournals2014@gmail.com</span>
        </div>
      </div>
      <div class="doc-office-info">
        <div><strong>Offices:</strong></div>
        <div>Janakpuri, New Delhi</div>
        <div>Ratu Road, Ranchi</div>
        <div>+91 99900 91467</div>
      </div>
    `;
  }

  document.getElementById("prevCertTitle").textContent = cfg.title;
  document.getElementById("prevCertNo").textContent = certNo;
  document.getElementById("prevIssueDate").textContent = issue;
  document.getElementById("prevSignatory").textContent = sign;
  document.getElementById("prevSignRole").textContent = signRole;

  const bodyEl = document.getElementById("prevCertBody");
  const durPhrase = duration ? ` (Duration: <strong>${duration}</strong>)` : "";
  const locPhrase = loc ? ` at <strong>${loc}</strong>` : "";

  if (customBody) {
    bodyEl.innerHTML = escapeHtml(customBody).replace(/\n/g, "<br/>");
  } else if (type === "Training Certificate") {
    bodyEl.innerHTML = `
      This is to certify that
      <span class="doc-recipient">Mr./Ms. ${name}</span>
      has successfully completed the training programme entitled
      <span class="doc-highlight">“${prog}”</span>
      organized by KK Journals${locPhrase}, from <strong>${start}</strong> to <strong>${end}</strong>${durPhrase}.
      During the training programme, the participant demonstrated dedication, active participation and commitment towards developing professional and research skills.
      <br/><br/>
      We wish the participant continued success in all future academic and professional endeavours.
    `;
  } else if (type === "Workshop / Seminar Certificate") {
    bodyEl.innerHTML = `
      This is to certify that
      <span class="doc-recipient">Mr./Ms. ${name}</span>
      has actively participated in the Workshop / Seminar on
      <span class="doc-highlight">“${prog}”</span>
      organized by KK Journals${locPhrase}, from <strong>${start}</strong> to <strong>${end}</strong>${durPhrase}.
      The participant showed keen interest, sincerity, and active engagement throughout the academic sessions.
      <br/><br/>
      We wish the participant continued success in all future academic and professional endeavours.
    `;
  } else if (type === "Training Letter") {
    bodyEl.innerHTML = `
      <div class="letter-meta-row">
        <span>Ref No.: ${escapeHtml(certNo)}</span>
        <span>Date: ${issue}</span>
      </div>
      <div class="letter-to-box">
        <strong>To,</strong><br/>
        <strong>Mr./Ms. ${name}</strong>${detail ? `<br/>${detail}` : ""}
      </div>
      <div class="letter-subject">Subject: Confirmation of Training Programme — “${prog}”</div>
      <p>Dear <strong>${name}</strong>,</p>
      <p>
        We are pleased to confirm your enrollment for the training programme on <strong>“${prog}”</strong> at <strong>KK Journals</strong>${locPhrase}.
        Your training is scheduled from <strong>${start}</strong> to <strong>${end}</strong>${durPhrase}.
      </p>
      <p>
        During this period, you will work under the guidance of our academic and technical mentors and will be expected to maintain regular attendance, discipline, and confidentiality of research materials. Upon successful completion, a formal Training Certificate will be awarded.
      </p>
      <p>We welcome you to KK Journals and wish you a productive learning experience.</p>
    `;
  } else if (type === "Experience Letter") {
    bodyEl.innerHTML = `
      <div class="letter-meta-row">
        <span>Ref No.: ${escapeHtml(certNo)}</span>
        <span>Date: ${issue}</span>
      </div>
      <p>
        This is to certify that <strong>Mr./Ms. ${name}</strong>${detail ? ` (${detail})` : ""} was associated with <strong>KK Journals</strong> as <strong>“${prog}”</strong>${locPhrase} from <strong>${start}</strong> to <strong>${end}</strong>${durPhrase}.
      </p>
      <p>
        During their tenure with our organization, <strong>${name}</strong> handled assigned academic, editorial, and operational responsibilities with sincerity, professionalism, and dedication. Their conduct and performance throughout the association were found to be commendable.
      </p>
      <p>
        We appreciate their valuable contribution to KK Journals and wish them every success in all future professional endeavours.
      </p>
    `;
  } else if (type === "Joining Letter cum Offer Letter") {
    const endLine = endRaw ? ` till <strong>${end}</strong>` : "";
    const stipendLine = stipend ? `<br/>• <strong>Compensation / Stipend:</strong> ${stipend}` : "";
    bodyEl.innerHTML = `
      <div class="letter-meta-row">
        <span>Ref No.: ${escapeHtml(certNo)}</span>
        <span>Date: ${issue}</span>
      </div>
      <div class="letter-to-box">
        <strong>To,</strong><br/>
        <strong>Mr./Ms. ${name}</strong>${detail ? `<br/>${detail}` : ""}
      </div>
      <div class="letter-subject">Subject: Offer of Appointment &amp; Joining Letter — ${prog}</div>
      <p>Dear <strong>${name}</strong>,</p>
      <p>
        With reference to your application and subsequent discussion, <strong>KK Journals</strong> is pleased to offer you the position of <strong>“${prog}”</strong>. Your joining date will be <strong>${start}</strong>${endLine}${durPhrase}.
      </p>
      <p>
        <strong>Key Terms of Engagement:</strong><br/>
        • <strong>Designation / Role:</strong> ${prog}<br/>
        • <strong>Date of Joining:</strong> ${start}${duration ? ` (${duration})` : ""}${loc ? `<br/>• <strong>Work Location / Mode:</strong> ${loc}` : ""}${stipendLine}
      </p>
      <p>
        You are requested to report on the joining date with copies of your academic and identity documents. Please sign and return a copy of this letter as a token of your acceptance.
      </p>
      <p>Welcome to the KK Journals team!</p>
    `;
  }

  // Generate Built-in Offline SVG QR Code
  const verifyUrl = `${window.location.origin}/verify.html?certNo=${encodeURIComponent(certNo)}`;
  const qrContainer = document.getElementById("prevQrBox");
  if (qrContainer) {
    qrContainer.innerHTML = createOfflineQrSvg(verifyUrl);
  }
}

// --- FORM LISTENERS, AUTO-DURATION, SAVE, EDIT & PRINT ---
function syncAutoDurationAndPreview() {
  const startVal = document.getElementById("certStartInput").value;
  const endVal = document.getElementById("certEndInput").value;
  const durInput = document.getElementById("certDurationInput");
  if (startVal && endVal) {
    durInput.value = calculateAutoDuration(startVal, endVal);
  }
  updateCertificatePreview();
}

document.getElementById("certStartInput").addEventListener("change", syncAutoDurationAndPreview);
document.getElementById("certEndInput").addEventListener("change", syncAutoDurationAndPreview);

[
  "certTypeInput",
  "certNoInput",
  "certNameInput",
  "certDetailInput",
  "certProgInput",
  "certDurationInput",
  "certIssueInput",
  "certLocationInput",
  "certStipendInput",
  "certSignInput",
  "certSignRoleInput",
  "certCustomBodyInput",
].forEach((id) => {
  document.getElementById(id).addEventListener("input", updateCertificatePreview);
});

document.getElementById("certTypeInput").addEventListener("change", () => {
  if (!document.getElementById("certOriginalNo").value) {
    document.getElementById("certNoInput").value = generateNextCertNo(document.getElementById("certTypeInput").value);
  }
  updateCertificatePreview();
});

document.getElementById("genCertNoBtn").addEventListener("click", () => {
  const type = document.getElementById("certTypeInput").value;
  document.getElementById("certNoInput").value = generateNextCertNo(type);
  updateCertificatePreview();
});

function resetCertForm() {
  document.getElementById("certForm").reset();
  document.getElementById("certOriginalNo").value = "";
  document.getElementById("certFormHeading").textContent = "Create New Certificate / Letter";
  document.getElementById("saveCertBtn").textContent = "💾 Save Document";
  document.getElementById("certFormMsg").textContent = "";
  initCertificateDefaults();
}

document.getElementById("resetCertFormBtn").addEventListener("click", resetCertForm);

document.getElementById("printCertBtn").addEventListener("click", () => {
  updateCertificatePreview();
  const sheet = document.getElementById("printableCertificate");
  const isLandscape = sheet.classList.contains("is-landscape");
  const pageSize = isLandscape ? "A4 landscape" : "A4 portrait";
  const sheetWidth = isLandscape ? "297mm" : "210mm";
  const sheetHeight = isLandscape ? "209mm" : "296mm";

  const printWin = window.open("", "_blank", "width=1000,height=750");
  printWin.document.write(`
    <!doctype html>
    <html>
    <head>
      <meta charset="utf-8" />
      <title>KK Journals Document</title>
      <link rel="stylesheet" href="assets/admin.css" />
      <style>
        @page { size: ${pageSize}; margin: 0; }
        html, body {
          margin: 0 !important;
          padding: 0 !important;
          background: #fff !important;
          width: ${sheetWidth};
          height: ${sheetHeight};
          overflow: hidden;
        }
        .doc-sheet {
          box-shadow: none !important;
          margin: 0 !important;
          width: ${sheetWidth} !important;
          height: ${sheetHeight} !important;
          min-height: ${sheetHeight} !important;
        }
        .doc-watermark { z-index: 0 !important; }
        .doc-frame-outer, .doc-frame-inner { z-index: 2 !important; background: transparent !important; }
      </style>
    </head>
    <body>
      ${sheet.outerHTML}
      <script>
        window.onload = function() {
          setTimeout(function() {
            window.print();
            window.close();
          }, 300);
        };
      <\/script>
    </body>
    </html>
  `);
  printWin.document.close();
});


// Save or Update Document
document.getElementById("certForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = document.getElementById("saveCertBtn");
  const msgEl = document.getElementById("certFormMsg");
  btn.disabled = true;
  msgEl.textContent = "";

  const payload = {
    originalCertNo: document.getElementById("certOriginalNo").value.trim(),
    certType: document.getElementById("certTypeInput").value,
    certNo: document.getElementById("certNoInput").value.trim(),
    participantName: document.getElementById("certNameInput").value.trim(),
    candidateDetail: document.getElementById("certDetailInput").value.trim(),
    programmeName: document.getElementById("certProgInput").value.trim(),
    startDate: document.getElementById("certStartInput").value,
    endDate: document.getElementById("certEndInput").value,
    durationText: document.getElementById("certDurationInput").value.trim(),
    locationText: document.getElementById("certLocationInput").value.trim(),
    stipendText: document.getElementById("certStipendInput").value.trim(),
    issueDate: document.getElementById("certIssueInput").value,
    signatoryName: document.getElementById("certSignInput").value.trim(),
    signatoryRole: document.getElementById("certSignRoleInput").value.trim(),
    customBody: document.getElementById("certCustomBodyInput").value.trim(),
  };

  try {
    const res = await fetch("/api/admin/certificates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Could not save document.");

    msgEl.style.color = "#059669";
    msgEl.textContent = payload.originalCertNo
      ? `✅ Document ${data.certificate.certNo} updated successfully!`
      : `✅ Document ${data.certificate.certNo} saved! Click "Print / Save PDF" to download.`;

    document.getElementById("certOriginalNo").value = data.certificate.certNo;
    document.getElementById("certFormHeading").textContent = `Editing: ${data.certificate.certNo}`;
    btn.textContent = "💾 Update Document";
    await fetchCertificates();
  } catch (err) {
    msgEl.style.color = "#dc2626";
    msgEl.textContent = err.message;
  } finally {
    btn.disabled = false;
  }
});

// Fetch & Render Issued Documents
async function fetchCertificates() {
  try {
    const res = await fetch("/api/admin/certificates", { credentials: "same-origin" });
    if (!res.ok) return;
    const data = await res.json();
    allCerts = data.certificates || [];
    renderCertTable();
  } catch {}
}

document.getElementById("certSearchInput").addEventListener("input", renderCertTable);
document.getElementById("certTypeFilter").addEventListener("change", renderCertTable);

function renderCertTable() {
  const q = document.getElementById("certSearchInput").value.toLowerCase().trim();
  const typeVal = document.getElementById("certTypeFilter").value;

  const list = allCerts.filter((c) => {
    if (typeVal && c.certType !== typeVal) return false;
    if (q) {
      const blob = `${c.certNo} ${c.participantName} ${c.programmeName} ${c.certType}`.toLowerCase();
      if (!blob.includes(q)) return false;
    }
    return true;
  });

  const tbody = document.getElementById("certTableBody");
  if (list.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding: 1.5rem; color: #6b7280;">No certificates or letters issued yet.</td></tr>`;
    return;
  }

  tbody.innerHTML = list
    .map(
      (c) => `
      <tr>
        <td><strong>${escapeHtml(c.certNo)}</strong></td>
        <td><span class="badge badge-contact">${escapeHtml(c.certType)}</span></td>
        <td><strong>${escapeHtml(c.participantName)}</strong></td>
        <td>${escapeHtml(c.programmeName)}</td>
        <td style="white-space:nowrap;">${escapeHtml(c.durationText || (formatDisplayDate(c.startDate) + (c.endDate ? " – " + formatDisplayDate(c.endDate) : "")))}</td>
        <td style="white-space:nowrap;">${escapeHtml(formatDisplayDate(c.issueDate))}</td>
        <td style="white-space:nowrap; display:flex; gap:0.35rem;">
          <button class="btn btn-edit" onclick="loadCertForEdit('${escapeHtml(c.certNo)}')">Edit / Print</button>
          <button class="btn btn-danger" onclick="deleteCertificate('${escapeHtml(c.certNo)}')">Delete</button>
        </td>
      </tr>
    `
    )
    .join("");
}

function loadCertForEdit(certNo) {
  const cert = allCerts.find((c) => c.certNo === certNo);
  if (!cert) return;
  document.getElementById("certOriginalNo").value = cert.certNo;
  document.getElementById("certTypeInput").value = cert.certType || "Training Certificate";
  document.getElementById("certNoInput").value = cert.certNo;
  document.getElementById("certNameInput").value = cert.participantName;
  document.getElementById("certDetailInput").value = cert.candidateDetail || "";
  document.getElementById("certProgInput").value = cert.programmeName;
  document.getElementById("certStartInput").value = cert.startDate;
  document.getElementById("certEndInput").value = cert.endDate || "";
  document.getElementById("certDurationInput").value = cert.durationText || "";
  document.getElementById("certLocationInput").value = cert.locationText || "";
  document.getElementById("certStipendInput").value = cert.stipendText || "";
  document.getElementById("certIssueInput").value = cert.issueDate;
  document.getElementById("certSignInput").value = cert.signatoryName || "";
  document.getElementById("certSignRoleInput").value = cert.signatoryRole || "";
  document.getElementById("certCustomBodyInput").value = cert.customBody || "";

  document.getElementById("certFormHeading").textContent = `Editing: ${cert.certNo}`;
  document.getElementById("saveCertBtn").textContent = "💾 Update Document";
  document.getElementById("certFormMsg").textContent = "";
  updateCertificatePreview();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

async function deleteCertificate(certNo) {
  if (!confirm(`Kya aap Document "${certNo}" ko permanent delete karna chahte hain?`)) return;
  try {
    const res = await fetch("/api/admin/certificates", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ certNo }),
    });
    if (!res.ok) throw new Error("Delete failed");
    allCerts = allCerts.filter((c) => c.certNo !== certNo);
    renderCertTable();
  } catch (err) {
    alert("Could not delete document: " + err.message);
  }
}

// Export Issued Certificates & Letters to Excel (.csv)
document.getElementById("exportCertsBtn").addEventListener("click", () => {
  const q = document.getElementById("certSearchInput").value.toLowerCase().trim();
  const typeVal = document.getElementById("certTypeFilter").value;

  const list = allCerts.filter((c) => {
    if (typeVal && c.certType !== typeVal) return false;
    if (q) {
      const blob = `${c.certNo} ${c.participantName} ${c.programmeName} ${c.certType}`.toLowerCase();
      if (!blob.includes(q)) return false;
    }
    return true;
  });

  if (list.length === 0) return alert("Download karne ke liye koi certificate/letter record nahi hai.");

  const headers = [
    "Document No",
    "Document Type",
    "Candidate Name",
    "Candidate Details",
    "Programme / Designation",
    "Start Date",
    "End Date",
    "Duration",
    "Location / Mode",
    "Stipend / Salary",
    "Issue Date",
    "Signatory Name",
    "Signatory Designation",
  ];

  const csvRows = [headers.join(",")];
  list.forEach((c) => {
    const row = [
      c.certNo,
      c.certType,
      c.participantName,
      c.candidateDetail,
      c.programmeName,
      c.startDate,
      c.endDate,
      c.durationText,
      c.locationText,
      c.stipendText,
      c.issueDate,
      c.signatoryName,
      c.signatoryRole,
    ].map((v) => `"${String(v || "").replace(/"/g, '""')}"`);
    csvRows.push(row.join(","));
  });

  const fileTag = typeVal ? typeVal.replace(/[^a-zA-Z0-9]+/g, "_") : "All_Documents";
  const blob = new Blob([csvRows.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `KK_Journals_${fileTag}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
});

