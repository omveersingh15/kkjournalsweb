document.getElementById("yr").textContent = new Date().getFullYear();

function escapeHtml(str) {
  return String(str || "").replace(/[&<>"']/g, (m) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[m]));
}

function formatDate(ymd) {
  if (!ymd) return "—";
  const d = new Date(ymd + "T00:00:00");
  if (isNaN(d)) return ymd;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

async function verifyDocument(certNo) {
  const box = document.getElementById("resultBox");
  const btn = document.getElementById("verifyBtn");
  const cleanNo = String(certNo || "").trim().toUpperCase();
  if (!cleanNo) return;

  btn.disabled = true;
  btn.textContent = "Checking...";
  box.className = "result-box";
  box.innerHTML = "";

  try {
    const res = await fetch(`/api/verify-certificate?certNo=${encodeURIComponent(cleanNo)}`);
    const data = await res.json();

    if (!res.ok || !data.valid) {
      box.className = "result-box result-invalid";
      box.innerHTML = `
        <div class="status-badge">❌ Invalid / Record Not Found</div>
        <div style="font-size:0.9rem;">No official certificate or letter was found matching <strong>${escapeHtml(cleanNo)}</strong>. Please check the number carefully and try again.</div>
      `;
      return;
    }

    const c = data.certificate;
    const durationDisplay = c.durationText
      ? `${c.durationText} (${formatDate(c.startDate)}${c.endDate ? " – " + formatDate(c.endDate) : ""})`
      : `${formatDate(c.startDate)}${c.endDate ? " – " + formatDate(c.endDate) : ""}`;

    box.className = "result-box result-valid";
    box.innerHTML = `
      <div class="status-badge">✅ Verified Official KK Journals Document</div>
      <div class="detail-grid">
        <div class="detail-row"><span>Document No.</span><strong>${escapeHtml(c.certNo)}</strong></div>
        <div class="detail-row"><span>Document Type</span><strong>${escapeHtml(c.certType)}</strong></div>
        <div class="detail-row"><span>Candidate Name</span><strong>${escapeHtml(c.participantName)}</strong></div>
        <div class="detail-row"><span>Programme / Role</span><strong>${escapeHtml(c.programmeName)}</strong></div>
        <div class="detail-row"><span>Duration / Period</span><strong>${escapeHtml(durationDisplay)}</strong></div>
        <div class="detail-row"><span>Date of Issue</span><strong>${escapeHtml(formatDate(c.issueDate))}</strong></div>
        <div class="detail-row"><span>Issued By</span><strong>${escapeHtml(c.signatoryName)} (KK Journals)</strong></div>
      </div>
    `;
  } catch {
    box.className = "result-box result-invalid";
    box.innerHTML = `<div class="status-badge">⚠️ Server Error</div><div>Could not connect to verification server. Please try again later.</div>`;
  } finally {
    btn.disabled = false;
    btn.textContent = "Verify Now";
  }
}

document.getElementById("verifyForm").addEventListener("submit", (e) => {
  e.preventDefault();
  verifyDocument(document.getElementById("certNoInput").value);
});

//Upon scanning a QR code, extract the relevant data from the URL and perform auto-verification.
const urlCertNo = new URLSearchParams(window.location.search).get("certNo");
if (urlCertNo) {
  document.getElementById("certNoInput").value = urlCertNo;
  verifyDocument(urlCertNo);
}
