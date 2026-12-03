const http = require("node:http");
const fs = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const nodemailer = require("nodemailer");

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, "data");
const DATA_FILE = path.join(DATA_DIR, "enquiries.csv");
const AUTH_FILE = path.join(DATA_DIR, "admin-auth.json");
const CERT_FILE = path.join(DATA_DIR, "certificates.json");
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";

const DEFAULT_ADMIN_USER = process.env.ADMIN_USERNAME || "kkadmin";
const DEFAULT_ADMIN_PASS = process.env.ADMIN_PASSWORD || "KKJournals@2026";
const GMAIL_USER = process.env.GMAIL_USER || "kkjournals2014@gmail.com";
const GMAIL_APP_PASSWORD = process.env.GMAIL_APP_PASSWORD || "miusbeccxelyauyg";
const ENQUIRY_TO_EMAIL = "kkjournals2014@gmail.com";

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: GMAIL_USER,
    pass: GMAIL_APP_PASSWORD,
  },
});

const activeSessions = new Map();
const loginAttempts = new Map();
let currentOtp = null;
const SESSION_DURATION_MS = 12 * 60 * 60 * 1000;

function hashPassword(password, salt) {
  return crypto.scryptSync(String(password), salt, 64).toString("hex");
}

function safeCompare(a, b) {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function getAdminCredentials() {
  try {
    const raw = await fs.readFile(AUTH_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (parsed.username && parsed.salt && parsed.hash) return parsed;
  } catch {}
  const salt = crypto.randomBytes(16).toString("hex");
  const creds = {
    username: DEFAULT_ADMIN_USER,
    salt,
    hash: hashPassword(DEFAULT_ADMIN_PASS, salt),
  };
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(AUTH_FILE, JSON.stringify(creds, null, 2), "utf8");
  return creds;
}

async function saveNewAdminPassword(newPassword) {
  const current = await getAdminCredentials();
  const salt = crypto.randomBytes(16).toString("hex");
  const updated = {
    username: current.username,
    salt,
    hash: hashPassword(newPassword, salt),
    updatedAt: new Date().toISOString(),
  };
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(AUTH_FILE, JSON.stringify(updated, null, 2), "utf8");
  activeSessions.clear();
}

function getClientIp(request) {
  const forwarded = request.headers["x-forwarded-for"];
  const rawIp = forwarded ? String(forwarded).split(",")[0] : (request.socket.remoteAddress || "unknown");
  return rawIp.trim();
}

function parseCookies(request) {
  const header = request.headers.cookie || "";
  const cookies = {};
  header.split(";").forEach((part) => {
    const idx = part.indexOf("=");
    if (idx > -1) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      if (k) cookies[k] = decodeURIComponent(v);
    }
  });
  return cookies;
}

function isAuthenticated(request) {
  const cookies = parseCookies(request);
  const token = cookies.kk_admin_session;
  if (!token) return false;
  const expiresAt = activeSessions.get(token);
  if (!expiresAt || Date.now() > expiresAt) {
    activeSessions.delete(token);
    return false;
  }
  return true;
}

const CSV_HEADER = "Submitted At,Form Type,Name,Email,Phone,Alternate Phone,City,State,Qualification,Service,Requirements\r\n";
const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
};

function sendJson(response, status, body, extraHeaders = {}) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    ...extraHeaders,
  });
  response.end(JSON.stringify(body));
}

function csvCell(value) {
  let text = String(value ?? "").replace(/[\r\n]+/g, " ").trim();
  if (/^[=+@-]/.test(text)) text = "'" + text;
  return `"${text.replace(/"/g, '""')}"`;
}

function parseCsvLine(line) {
  const result = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        result.push(cur);
        cur = "";
      } else {
        cur += ch;
      }
    }
  }
  result.push(cur);
  return result;
}

async function readAllEnquiries() {
  try {
    const content = await fs.readFile(DATA_FILE, "utf8");
    const lines = content.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length <= 1) return [];
    const rows = [];
    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      rows.push({
        id: i,
        submittedAt: cols[0] || "",
        formType: cols[1] || "",
        name: cols[2] || "",
        email: cols[3] || "",
        phone: cols[4] || "",
        alternatePhone: cols[5] || "",
        city: cols[6] || "",
        state: cols[7] || "",
        qualification: cols[8] || "",
        service: cols[9] || "",
        requirements: cols[10] || "",
        rawLine: lines[i],
      });
    }
    return rows;
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }
}

async function emailEnquiry(fields) {
  if (!GMAIL_APP_PASSWORD) {
    return { sent: false, reason: "Gmail App Password is not configured on the server." };
  }

  const lines = [
    `Form: ${fields.formType}`,
    `Name: ${fields.name}`,
    `Email: ${fields.email}`,
    `Phone: ${fields.phone || "Not provided"}`,
    fields.alternatePhone ? `Alternate phone: ${fields.alternatePhone}` : "",
    fields.city ? `City: ${fields.city}` : "",
    fields.state ? `State: ${fields.state}` : "",
    fields.qualification ? `Qualification: ${fields.qualification}` : "",
    `Service: ${fields.service}`,
    "",
    "Requirements:",
    fields.requirements,
  ].filter(Boolean);

  await transporter.sendMail({
    from: `"KK Journals Website" <${GMAIL_USER}>`,
    to: ENQUIRY_TO_EMAIL,
    replyTo: fields.email,
    subject: `New ${fields.formType} enquiry from ${fields.name}`,
    text: lines.join("\n"),
  });

  return { sent: true };
}

async function sendSecurityEmail({ subject, messageLines }) {
  if (!GMAIL_APP_PASSWORD) return;
  const timeIST = new Date().toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "medium",
  });

  await transporter.sendMail({
    from: `"KK Journals Security" <${GMAIL_USER}>`,
    to: ENQUIRY_TO_EMAIL,
    subject,
    text: [...messageLines, `• Time (IST): ${timeIST}`].join("\n"),
  });
}

async function readJsonBody(request, maxBytes = 16_000) {
  let raw = "";
  for await (const chunk of request) {
    raw += chunk;
    if (raw.length > maxBytes) throw new Error("PAYLOAD_TOO_LARGE");
  }
  return JSON.parse(raw);
}

async function saveEnquiry(request, response) {
  let input;
  try {
    input = await readJsonBody(request);
  } catch (e) {
    sendJson(response, e.message === "PAYLOAD_TOO_LARGE" ? 413 : 400, { error: "Please send a valid enquiry." });
    return;
  }

  const formType = input.formType === "admission" ? "Admission" : "Contact";
  const value = (key, limit) => String(input[key] ?? "").trim().slice(0, limit);
  const name = value("name", 180);
  const email = value("email", 180);
  const phone = value("phone", 40);
  const alternatePhone = value("alternatePhone", 40);
  const city = value("city", 120);
  const state = value("state", 120);
  const qualification = value("qualification", 180);
  const service = value("service", 180);
  const requirements = value("requirements", 5000);

  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !service || requirements.length < 15) {
    sendJson(response, 400, { error: "Please check the required fields and try again." });
    return;
  }
  if (input.agree !== true || (formType === "Admission" && (!phone || !city || !state || !qualification))) {
    sendJson(response, 400, { error: "Please complete the required admission enquiry fields." });
    return;
  }

  const row = [new Date().toISOString(), formType, name, email, phone, alternatePhone, city, state, qualification, service, requirements]
    .map(csvCell)
    .join(",") + "\r\n";

  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    let needsHeader = false;
    try {
      const stat = await fs.stat(DATA_FILE);
      needsHeader = stat.size === 0;
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      needsHeader = true;
    }
    await fs.appendFile(DATA_FILE, (needsHeader ? CSV_HEADER : "") + row, "utf8");
    try {
      const delivery = await emailEnquiry({
        formType, name, email, phone, alternatePhone, city, state, qualification, service, requirements,
      });
      sendJson(response, 201, {
        saved: true,
        emailed: delivery.sent,
        message: delivery.sent
          ? "Your enquiry has been sent to KK Journals."
          : "Your enquiry was saved, but automatic email delivery is not ready yet.",
      });
    } catch (error) {
      console.error("Could not email enquiry:", error.message);
      sendJson(response, 201, {
        saved: true,
        emailed: false,
        message: "Your enquiry was saved, but the email could not be sent. Please contact us by email or phone.",
      });
    }
  } catch (error) {
    console.error("Could not save enquiry:", error.message);
    sendJson(response, 500, { error: "The enquiry could not be saved. Please contact us by email or phone." });
  }
}

async function handleAdminLogin(request, response) {
  const ip = getClientIp(request);
  const userAgent = String(request.headers["user-agent"] || "Unknown device").slice(0, 200);
  const record = loginAttempts.get(ip) || { count: 0, lockUntil: 0 };

  if (Date.now() < record.lockUntil) {
    const minsLeft = Math.ceil((record.lockUntil - Date.now()) / 60000);
    sendJson(response, 429, { error: `3 wrong attempts! Locked for ${minsLeft} minute(s). Use Forgot Password to reset.` });
    return;
  }

  let input;
  try {
    input = await readJsonBody(request, 2000);
  } catch {
    sendJson(response, 400, { error: "Invalid request." });
    return;
  }

  const creds = await getAdminCredentials();
  const enteredUser = String(input.username || "").trim();
  const enteredPass = String(input.password || "");

  const userOk = safeCompare(enteredUser, creds.username);
  const passOk = safeCompare(hashPassword(enteredPass, creds.salt), creds.hash);

  if (!userOk || !passOk) {
    record.count += 1;
    if (record.count >= 3) {
      record.lockUntil = Date.now() + 15 * 60 * 1000;
      record.count = 0;
      loginAttempts.set(ip, record);

      sendSecurityEmail({
        subject: "⚠️ ALERT: 3 Failed Admin Login Attempts — KK Journals",
        messageLines: [
          "Someone attempted to log in to KK Journals Admin Dashboard with wrong password 3 times (Locked for 15 minutes):",
          "",
          `• Attempted Username: ${enteredUser || "(empty)"}`,
          `• IP Address: ${ip}`,
          `• Device / Browser: ${userAgent}`,
          "",
          "Click 'Forgot / Reset Password?' on the Admin Login page to reset via Gmail OTP.",
        ],
      }).catch(() => {});

      sendJson(response, 429, { error: "3 wrong attempts! Security alert sent to Admin Gmail. Locked for 15 minutes." });
      return;
    }

    loginAttempts.set(ip, record);
    const left = 3 - record.count;
    sendJson(response, 401, { error: `Invalid username or password. (${left} attempt${left > 1 ? "s" : ""} left)` });
    return;
  }

  loginAttempts.delete(ip);
  const token = crypto.randomBytes(32).toString("hex");
  activeSessions.set(token, Date.now() + SESSION_DURATION_MS);

  sendSecurityEmail({
    subject: "🔔 Admin Login Alert — KK Journals Dashboard",
    messageLines: [
      "A successful login occurred in the KK Journals Admin Dashboard:",
      "",
      `• Username: ${enteredUser}`,
      `• IP Address: ${ip}`,
      `• Device / Browser: ${userAgent}`,
      "",
      "If this wasn't you, change your password immediately.",
    ],
  }).catch(() => {});

  const isHttps = request.headers["x-forwarded-proto"] === "https";
  const cookie = `kk_admin_session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_DURATION_MS / 1000}${isHttps ? "; Secure" : ""}`;
  sendJson(response, 200, { authenticated: true }, { "Set-Cookie": cookie });
}

async function handleForgotOtp(request, response) {
  const ip = getClientIp(request);
  const otpCode = String(crypto.randomInt(100000, 999999));
  currentOtp = {
    code: otpCode,
    expiresAt: Date.now() + 10 * 60 * 1000,
    tries: 0,
  };

  try {
    await sendSecurityEmail({
      subject: `🔐 Admin Password Reset OTP: ${otpCode} — KK Journals`,
      messageLines: [
        "OTP request received to reset KK Journals Admin Password:",
        "",
        `• Your 6-Digit OTP: ${otpCode}`,
        `• Valid for: 10 minutes`,
        `• Requested from IP: ${ip}`,
      ],
    });
    sendJson(response, 200, { sent: true, message: "6-digit OTP has been sent to kkjournals2014@gmail.com" });
  } catch {
    sendJson(response, 500, { error: "Could not send OTP email. Check server Gmail settings." });
  }
}

async function handleResetWithOtp(request, response) {
  let input;
  try {
    input = await readJsonBody(request, 2000);
  } catch {
    sendJson(response, 400, { error: "Invalid request." });
    return;
  }

  const otp = String(input.otp || "").trim();
  const newPassword = String(input.newPassword || "");

  if (!currentOtp || Date.now() > currentOtp.expiresAt) {
    currentOtp = null;
    sendJson(response, 400, { error: "OTP expired or not requested. Please request a new OTP." });
    return;
  }

  currentOtp.tries += 1;
  if (currentOtp.tries > 5) {
    currentOtp = null;
    sendJson(response, 429, { error: "Too many wrong OTP attempts. Request a new OTP." });
    return;
  }

  if (!safeCompare(otp, currentOtp.code)) {
    sendJson(response, 400, { error: "Invalid OTP. Please check your Gmail and try again." });
    return;
  }

  if (newPassword.length < 6) {
    sendJson(response, 400, { error: "New password must be at least 6 characters long." });
    return;
  }

  currentOtp = null;
  loginAttempts.clear();
  await saveNewAdminPassword(newPassword);

  sendSecurityEmail({
    subject: "✅ Admin Password Changed Successfully — KK Journals",
    messageLines: [
      "KK Journals Admin Dashboard password was reset via OTP.",
      `• IP Address: ${getClientIp(request)}`,
    ],
  }).catch(() => {});

  sendJson(response, 200, { reset: true, message: "Password updated! Please login with your new password." });
}

async function handleChangePassword(request, response) {
  if (!isAuthenticated(request)) {
    sendJson(response, 401, { error: "Unauthorized. Please login first." });
    return;
  }

  let input;
  try {
    input = await readJsonBody(request, 2000);
  } catch {
    sendJson(response, 400, { error: "Invalid request." });
    return;
  }

  const oldPassword = String(input.oldPassword || "");
  const newPassword = String(input.newPassword || "");
  const creds = await getAdminCredentials();

  if (!safeCompare(hashPassword(oldPassword, creds.salt), creds.hash)) {
    sendJson(response, 400, { error: "Current (old) password is incorrect." });
    return;
  }

  if (newPassword.length < 6) {
    sendJson(response, 400, { error: "New password must be at least 6 characters long." });
    return;
  }

  await saveNewAdminPassword(newPassword);

  sendSecurityEmail({
    subject: "✅ Admin Password Changed — KK Journals",
    messageLines: [
      "KK Journals Admin Dashboard password was changed from inside the dashboard.",
      `• IP Address: ${getClientIp(request)}`,
    ],
  }).catch(() => {});

  sendJson(response, 200, { changed: true, message: "Password changed! Please login again with new password." }, {
    "Set-Cookie": "kk_admin_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0"
  });
}

function handleAdminLogout(request, response) {
  const cookies = parseCookies(request);
  if (cookies.kk_admin_session) activeSessions.delete(cookies.kk_admin_session);
  sendJson(response, 200, { loggedOut: true }, {
    "Set-Cookie": "kk_admin_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0"
  });
}

async function handleAdminGet(request, response) {
  if (!isAuthenticated(request)) {
    sendJson(response, 401, { error: "Unauthorized. Please login." });
    return;
  }
  try {
    const rows = await readAllEnquiries();
    sendJson(response, 200, { enquiries: rows.map(({ rawLine, ...rest }) => rest) });
  } catch {
    sendJson(response, 500, { error: "Could not read enquiries." });
  }
}

async function handleAdminDelete(request, response) {
  if (!isAuthenticated(request)) {
    sendJson(response, 401, { error: "Unauthorized. Please login." });
    return;
  }
  let input;
  try {
    input = await readJsonBody(request, 2000);
  } catch {
    sendJson(response, 400, { error: "Invalid request." });
    return;
  }
  try {
    const rows = await readAllEnquiries();
    const filtered = rows.filter((r) => r.submittedAt !== input.submittedAt);
    const newContent = CSV_HEADER + filtered.map((r) => r.rawLine + "\r\n").join("");
    await fs.writeFile(DATA_FILE, newContent, "utf8");
    sendJson(response, 200, { deleted: true });
  } catch {
    sendJson(response, 500, { error: "Could not delete enquiry." });
  }
}

// --- CERTIFICATES & LETTERS API ---
async function readAllCertificates() {
  try {
    const raw = await fs.readFile(CERT_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }
}

async function writeAllCertificates(list) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(CERT_FILE, JSON.stringify(list, null, 2), "utf8");
}

async function handleCertList(request, response) {
  if (!isAuthenticated(request)) {
    sendJson(response, 401, { error: "Unauthorized. Please login." });
    return;
  }
  try {
    const certs = await readAllCertificates();
    sendJson(response, 200, { certificates: certs });
  } catch {
    sendJson(response, 500, { error: "Could not read documents." });
  }
}

async function handleCertSave(request, response) {
  if (!isAuthenticated(request)) {
    sendJson(response, 401, { error: "Unauthorized. Please login." });
    return;
  }
  let input;
  try {
    input = await readJsonBody(request, 16_000);
  } catch {
    sendJson(response, 400, { error: "Invalid document data." });
    return;
  }

  const certNo = String(input.certNo || "").trim().toUpperCase().slice(0, 80);
  const originalCertNo = String(input.originalCertNo || "").trim().toUpperCase();
  const certType = String(input.certType || "Training Certificate").trim().slice(0, 80);
  const participantName = String(input.participantName || "").trim().slice(0, 180);
  const candidateDetail = String(input.candidateDetail || "").trim().slice(0, 250);
  const programmeName = String(input.programmeName || "").trim().slice(0, 300);
  const startDate = String(input.startDate || "").trim().slice(0, 50);
  const endDate = String(input.endDate || "").trim().slice(0, 50);
  const durationText = String(input.durationText || "").trim().slice(0, 80);
  const locationText = String(input.locationText || "").trim().slice(0, 150);
  const stipendText = String(input.stipendText || "").trim().slice(0, 120);
  const issueDate = String(input.issueDate || "").trim().slice(0, 50);
  const signatoryName = String(input.signatoryName || "").trim().slice(0, 120);
  const signatoryRole = String(input.signatoryRole || "").trim().slice(0, 120);
  const customBody = String(input.customBody || "").trim().slice(0, 2500);

  if (!certNo || !participantName || !programmeName || !startDate || !issueDate) {
    sendJson(response, 400, { error: "Please fill all required document fields." });
    return;
  }

  try {
    const certs = await readAllCertificates();
    const editTarget = originalCertNo || certNo;
    const existingIdx = certs.findIndex((c) => c.certNo.toUpperCase() === editTarget);

    if (!originalCertNo && existingIdx !== -1) {
      sendJson(response, 409, { error: `Document No. "${certNo}" already exists! Use Edit or change number.` });
      return;
    }

    if (originalCertNo && originalCertNo !== certNo && certs.some((c) => c.certNo.toUpperCase() === certNo)) {
      sendJson(response, 409, { error: `Document No. "${certNo}" is already assigned to another candidate.` });
      return;
    }

    const record = {
      certNo,
      certType,
      participantName,
      candidateDetail,
      programmeName,
      startDate,
      endDate,
      durationText,
      locationText,
      stipendText,
      issueDate,
      signatoryName,
      signatoryRole,
      customBody,
      createdAt: existingIdx !== -1 ? certs[existingIdx].createdAt : new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    if (existingIdx !== -1) {
      certs[existingIdx] = record;
    } else {
      certs.unshift(record);
    }

    await writeAllCertificates(certs);
    sendJson(response, 200, { saved: true, certificate: record });
  } catch {
    sendJson(response, 500, { error: "Could not save document." });
  }
}

async function handleCertDelete(request, response) {
  if (!isAuthenticated(request)) {
    sendJson(response, 401, { error: "Unauthorized. Please login." });
    return;
  }
  let input;
  try {
    input = await readJsonBody(request, 2000);
  } catch {
    sendJson(response, 400, { error: "Invalid request." });
    return;
  }
  const certNo = String(input.certNo || "").trim().toUpperCase();
  try {
    const certs = await readAllCertificates();
    const filtered = certs.filter((c) => c.certNo.toUpperCase() !== certNo);
    await writeAllCertificates(filtered);
    sendJson(response, 200, { deleted: true });
  } catch {
    sendJson(response, 500, { error: "Could not delete document." });
  }
}

async function handlePublicCertVerify(request, response, url) {
  const certNo = String(url.searchParams.get("certNo") || "").trim().toUpperCase();
  if (!certNo) {
    sendJson(response, 400, { valid: false, error: "Please enter a Certificate / Document Number." });
    return;
  }
  try {
    const certs = await readAllCertificates();
    const found = certs.find((c) => c.certNo.toUpperCase() === certNo);
    if (!found) {
      sendJson(response, 404, { valid: false, error: "Document not found. Please check the number." });
      return;
    }
    sendJson(response, 200, {
      valid: true,
      certificate: {
        certNo: found.certNo,
        certType: found.certType,
        participantName: found.participantName,
        programmeName: found.programmeName,
        startDate: found.startDate,
        endDate: found.endDate,
        durationText: found.durationText,
        issueDate: found.issueDate,
        signatoryName: found.signatoryName || "Authorized Signatory",
      },
    });
  } catch {
    sendJson(response, 500, { valid: false, error: "Verification service error." });
  }
}

async function serveFile(request, response, pathname) {
  let relativePath;
  try {
    relativePath = decodeURIComponent(pathname).replace(/^[/\\]+/, "");
  } catch {
    response.writeHead(400).end("Bad request");
    return;
  }
  if (!relativePath) relativePath = "index.html";
  if (relativePath === "admin") relativePath = "admin.html";

  if (relativePath.split(/[\\/]/).some((part) => part.startsWith(".")) || relativePath.toLowerCase().startsWith("data/")) {
    response.writeHead(404).end("Not found");
    return;
  }

  const filePath = path.resolve(ROOT, relativePath);
  if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
    response.writeHead(403).end("Forbidden");
    return;
  }
  try {
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) throw new Error("Not a file");
    const contentType = MIME_TYPES[path.extname(filePath).toLowerCase()];
    if (!contentType || path.basename(filePath).toLowerCase() === "server.js") throw new Error("Not served");
    response.writeHead(200, {
      "Content-Type": contentType,
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "SAMEORIGIN",
    });
    if (request.method === "HEAD") response.end();
    else response.end(await fs.readFile(filePath));
  } catch {
    response.writeHead(404).end("Not found");
  }
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);

  if (url.pathname === "/api/enquiries") {
    if (request.method !== "POST") return response.writeHead(405, { Allow: "POST" }).end("Method not allowed");
    return await saveEnquiry(request, response);
  }
  if (url.pathname === "/api/admin/login") {
    if (request.method !== "POST") return response.writeHead(405, { Allow: "POST" }).end("Method not allowed");
    return await handleAdminLogin(request, response);
  }
  if (url.pathname === "/api/admin/forgot-otp") {
    if (request.method !== "POST") return response.writeHead(405, { Allow: "POST" }).end("Method not allowed");
    return await handleForgotOtp(request, response);
  }
  if (url.pathname === "/api/admin/reset-password") {
    if (request.method !== "POST") return response.writeHead(405, { Allow: "POST" }).end("Method not allowed");
    return await handleResetWithOtp(request, response);
  }
  if (url.pathname === "/api/admin/change-password") {
    if (request.method !== "POST") return response.writeHead(405, { Allow: "POST" }).end("Method not allowed");
    return await handleChangePassword(request, response);
  }
  if (url.pathname === "/api/admin/logout") {
    if (request.method !== "POST") return response.writeHead(405, { Allow: "POST" }).end("Method not allowed");
    return handleAdminLogout(request, response);
  }
  if (url.pathname === "/api/admin/enquiries") {
    if (request.method === "GET") return await handleAdminGet(request, response);
    if (request.method === "DELETE") return await handleAdminDelete(request, response);
    return response.writeHead(405, { Allow: "GET, DELETE" }).end("Method not allowed");
  }
  if (url.pathname === "/api/admin/certificates") {
    if (request.method === "GET") return await handleCertList(request, response);
    if (request.method === "POST") return await handleCertSave(request, response);
    if (request.method === "DELETE") return await handleCertDelete(request, response);
    return response.writeHead(405, { Allow: "GET, POST, DELETE" }).end("Method not allowed");
  }
  if (url.pathname === "/api/verify-certificate") {
    if (request.method !== "GET") return response.writeHead(405, { Allow: "GET" }).end("Method not allowed");
    return await handlePublicCertVerify(request, response, url);
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    return response.writeHead(405, { Allow: "GET, HEAD, POST, DELETE" }).end("Method not allowed");
  }
  await serveFile(request, response, url.pathname);
});

server.listen(PORT, HOST, () => {
  console.log(`KK Journals server running on port ${PORT}`);
  console.log(`Website URL: http://127.0.0.1:${PORT}`);
  console.log(`Admin URL:   http://127.0.0.1:${PORT}/admin`);
});
