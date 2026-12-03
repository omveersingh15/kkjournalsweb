const CONFIG = {
  contactEmail: "kkjournals2014@gmail.com",
  whatsappNumber: "919990091467",
};

const toggle = document.querySelector("[data-menu-toggle]");
toggle?.addEventListener("click", () => {
  const menu = document.querySelector("[data-menu]");
  const open = menu.classList.toggle("open");
  toggle.setAttribute("aria-expanded", String(open));
});
document.querySelectorAll("[data-contact-email]").forEach((a) => {
  a.textContent = CONFIG.contactEmail;
  a.href = "mailto:" + CONFIG.contactEmail;
});
document
  .querySelectorAll("[data-whatsapp]")
  .forEach((a) => (a.href = "https://wa.me/" + CONFIG.whatsappNumber));
document
  .querySelectorAll("[data-year]")
  .forEach((a) => (a.textContent = new Date().getFullYear()));

async function submitLocalEnquiry(form, payload, status) {
  const submit = form.querySelector('[type="submit"]');
  const originalLabel = submit.textContent;
  submit.disabled = true;
  submit.textContent = "Sending…";
  status.textContent = "";
  try {
    if (location.protocol === "file:") {
      throw new Error(
        "Please open the contact page from the website server: http://127.0.0.1:3000/contact.html",
      );
    }
    const response = await fetch("/api/enquiries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok)
      throw new Error(result.error || "The enquiry could not be saved.");
    status.textContent = result.message || "Your enquiry was received.";
    if (result.emailed) {
      form.reset();
    } else if (result.saved) {
      const body = [
        `Name: ${payload.name}`,
        `Email: ${payload.email}`,
        payload.phone ? `Phone: ${payload.phone}` : "",
        payload.alternatePhone ? `Alternate Phone: ${payload.alternatePhone}` : "",
        payload.city ? `City: ${payload.city}` : "",
        payload.state ? `State: ${payload.state}` : "",
        payload.qualification ? `Qualification: ${payload.qualification}` : "",
        `Service: ${payload.service}`,
        "",
        payload.requirements,
      ]
        .filter(Boolean)
        .join("\n");
      const link = document.createElement("a");
      link.href = `mailto:${CONFIG.contactEmail}?subject=${encodeURIComponent(`Website enquiry from ${payload.name}`)}&body=${encodeURIComponent(body)}`;
      link.textContent = "Open an email draft to send this enquiry";
      link.style.display = "block";
      link.style.marginTop = "0.5rem";
      status.append(document.createElement("br"), link);
    }
  } catch (error) {
    status.textContent =
      error instanceof TypeError
        ? "Could not reach the website server. Open the site at http://127.0.0.1:3000/contact.html and try again."
        : error.message || "Could not send the enquiry. Please try again.";
  } finally {
    submit.disabled = false;
    submit.textContent = originalLabel;
  }
}

const form = document.querySelector("[data-enquiry-form]");
if (form) {
  const service = new URLSearchParams(location.search).get("service");
  if (
    service &&
    Array.from(form.elements.service.options).some(
      (option) => option.value === service,
    )
  )
    form.elements.service.value = service;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const data = new FormData(form);
    submitLocalEnquiry(
      form,
      {
        formType: "contact",
        name: data.get("name"),
        email: data.get("email"),
        phone: data.get("phone"),
        alternatePhone: data.get("altMobile"),
        city: data.get("city"),
        state: data.get("state"),
        qualification: data.get("qualification"),
        service: data.get("service"),
        requirements: data.get("message"),
        agree: data.get("agree") === "on",
      },
      document.querySelector("[data-form-status]"),
    );
  });
}

const admission = document.querySelector("[data-admission-form]");
if (admission) {
  const status = document.querySelector("[data-admission-status]");
  admission.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!admission.reportValidity()) return;
    const data = new FormData(admission);
    submitLocalEnquiry(
      admission,
      {
        formType: "admission",
        name: data.get("fullName"),
        email: data.get("email"),
        phone: data.get("mobile"),
        alternatePhone: data.get("altMobile"),
        city: data.get("city"),
        state: data.get("state"),
        qualification: data.get("qualification"),
        service: data.get("service"),
        requirements: data.get("message"),
        agree: data.get("agree") === "on",
      },
      status,
    );
  });
}

(() => {
  const carousel = document.querySelector(".home-slider");
  if (!carousel) return;
  const slides = [...carousel.querySelectorAll(".home-slide")],
    dots = [...carousel.querySelectorAll("[data-slide-to]")],
    pause = carousel.querySelector("[data-slide-pause]");
  let index = 0,
    paused = matchMedia("(prefers-reduced-motion: reduce)").matches,
    timer;
  function show(n) {
    index = (n + slides.length) % slides.length;
    slides.forEach((s, i) => (s.hidden = i !== index));
    dots.forEach((d, i) => d.setAttribute("aria-pressed", String(i === index)));
  }
  function stop() {
    clearInterval(timer);
  }
  function start() {
    stop();
    if (!paused && !document.hidden)
      timer = setInterval(() => {
        if (
          !carousel.matches(":hover") &&
          !carousel.contains(document.activeElement)
        )
          show(index + 1);
      }, 2000);
  }
  function manual(n) {
    show(n);
    start();
  }
  carousel
    .querySelector("[data-slide-prev]")
    .addEventListener("click", () => manual(index - 1));
  carousel
    .querySelector("[data-slide-next]")
    .addEventListener("click", () => manual(index + 1));
  dots.forEach((d, i) => d.addEventListener("click", () => manual(i)));
  pause.textContent = paused ? "Play" : "Pause";
  pause.addEventListener("click", () => {
    paused = !paused;
    pause.textContent = paused ? "Play" : "Pause";
    start();
  });
  document.addEventListener("visibilitychange", start);
  let touchX;
  carousel.addEventListener(
    "touchstart",
    (e) => (touchX = e.changedTouches[0].clientX),
    { passive: true },
  );
  carousel.addEventListener(
    "touchend",
    (e) => {
      const delta = e.changedTouches[0].clientX - touchX;
      if (Math.abs(delta) > 50) manual(index + (delta < 0 ? 1 : -1));
    },
    { passive: true },
  );
  start();
})();

// About dropdown: supports mouse, touch and keyboard.
document.querySelectorAll(".nav-dropdown-toggle").forEach((button) => {
  button.addEventListener("click", () => {
    const dropdown = button.closest(".nav-dropdown");
    const open = dropdown.classList.toggle("open");
    button.setAttribute("aria-expanded", String(open));
  });
});
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    document.querySelectorAll(".nav-dropdown.open").forEach((dropdown) => {
      dropdown.classList.remove("open");
      dropdown
        .querySelector(".nav-dropdown-toggle")
        ?.setAttribute("aria-expanded", "false");
    });
  }
});
