(() => {
  "use strict";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const progress = document.createElement("div");
  progress.className = "reading-progress";
  progress.setAttribute("aria-hidden", "true");
  document.body.append(progress);
  const top = document.createElement("button");
  top.className = "back-to-top";
  top.type = "button";
  top.textContent = "↑";
  top.setAttribute("aria-label", "Back to top");
  top.hidden = true;
  document.body.append(top);
  top.addEventListener("click", () =>
    window.scrollTo({
      top: 0,
      behavior: reduce.matches ? "instant" : "smooth",
    }),
  );
  let pending = false;
  function update() {
    const extent = document.documentElement.scrollHeight - innerHeight;
    progress.style.transform =
      "scaleX(" + (extent > 0 ? Math.min(1, scrollY / extent) : 0) + ")";
    top.hidden = scrollY < 600;
    document.body.classList.toggle("page-scrolled", scrollY > 20);
    pending = false;
  }
  addEventListener(
    "scroll",
    () => {
      if (!pending) {
        pending = true;
        requestAnimationFrame(update);
      }
    },
    { passive: true },
  );
  update();
  const cards = document.querySelectorAll(
    ".service-card,.feature-card,.flow-node,.contact-box",
  );
  if ("IntersectionObserver" in window && !reduce.matches) {
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("is-visible");
            observer.unobserve(e.target);
          }
        }),
      { threshold: 0.07 },
    );
    cards.forEach((el) => {
      el.classList.add("reveal-card");
      observer.observe(el);
    });
  }
  document.querySelectorAll("img").forEach((img) => {
    img.decoding = "async";
    if (!img.closest(".home-slider,header,.hero,.site-header"))
      img.loading = "lazy";
    function ready() {
      img.classList.add("image-ready");
    }
    if (img.complete) ready();
    else {
      img.classList.add("image-loading");
      img.addEventListener("load", ready, { once: true });
      img.addEventListener("error", ready, { once: true });
    }
  });
  const nav = document.querySelector("[data-menu]"),
    toggle = document.querySelector("[data-menu-toggle]");
  function closeMenu() {
    nav?.classList.remove("open");
    toggle?.setAttribute("aria-expanded", "false");
  }
  nav
    ?.querySelectorAll("a")
    .forEach((a) => a.addEventListener("click", closeMenu));
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && nav?.classList.contains("open")) {
      closeMenu();
      toggle?.focus();
    }
  });
  document.addEventListener("click", (e) => {
    if (nav && !nav.contains(e.target) && !toggle?.contains(e.target))
      closeMenu();
  });
  const slider = document.querySelector(".home-slider");
  if (slider) {
    slider.setAttribute("tabindex", "0");
    slider.addEventListener("keydown", (e) => {
      if (e.target.closest("a,button,input,select,textarea")) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        slider
          .querySelector(
            e.key === "ArrowRight" ? "[data-slide-next]" : "[data-slide-prev]",
          )
          .click();
      }
    });
    const status = document.createElement("span");
    status.className = "slider-position";
    status.textContent = "1 / " + slider.querySelectorAll(".home-slide").length;
    slider.querySelector(".home-slider-controls").append(status);
    new MutationObserver(() => {
      const selected = Array.from(
        slider.querySelectorAll("[data-slide-to]"),
      ).findIndex((d) => d.getAttribute("aria-pressed") === "true");
      status.textContent =
        selected + 1 + " / " + slider.querySelectorAll(".home-slide").length;
    }).observe(slider.querySelector(".home-dots"), {
      attributes: true,
      subtree: true,
      attributeFilter: ["aria-pressed"],
    });
  }
})();
(() => {
  const root = document.querySelector(".science-carousel");
  if (!root) return;
  const slides = [...root.querySelectorAll(".science-slide")],
    pause = root.querySelector("[data-science-pause]"),
    count = root.querySelector("[data-science-count]");
  let index = 0,
    paused = matchMedia("(prefers-reduced-motion: reduce)").matches,
    timer;
  function show(n) {
    index = (n + slides.length) % slides.length;
    slides.forEach((s, i) => (s.hidden = i !== index));
    count.textContent = index + 1 + " / " + slides.length;
  }
  function start() {
    clearInterval(timer);
    if (!paused && !document.hidden)
      timer = setInterval(() => {
        if (!root.matches(":hover") && !root.contains(document.activeElement))
          show(index + 1);
      }, 2000);
  }
  root.querySelector("[data-science-prev]").addEventListener("click", () => {
    show(index - 1);
    start();
  });
  root.querySelector("[data-science-next]").addEventListener("click", () => {
    show(index + 1);
    start();
  });
  pause.textContent = paused ? "Play" : "Pause";
  pause.addEventListener("click", () => {
    paused = !paused;
    pause.textContent = paused ? "Play" : "Pause";
    start();
  });
  document.addEventListener("visibilitychange", start);
  start();
})();

document.querySelectorAll("[data-service-explorer]").forEach((explorer) => {
  let category = "All";
  const input = explorer.querySelector("[data-service-search]"),
    cards = [...explorer.querySelectorAll("[data-service-category]")];
  function filter() {
    let count = 0;
    const term = input.value.trim().toLocaleLowerCase();
    cards.forEach((card) => {
      card.hidden =
        !(category === "All" || card.dataset.serviceCategory === category) ||
        !card.textContent.toLocaleLowerCase().includes(term);
      if (!card.hidden) {
        count++;
        card.classList.add("is-visible");
      }
    });
    explorer.querySelector(".service-result-count").textContent =
      count + (count === 1 ? " service" : " services");
    explorer.querySelector("[data-service-empty]").hidden = count !== 0;
  }
  input.addEventListener("input", filter);
  explorer.querySelectorAll("[data-service-filter]").forEach((button) =>
    button.addEventListener("click", () => {
      category = button.dataset.serviceFilter;
      explorer
        .querySelectorAll("[data-service-filter]")
        .forEach((b) => b.setAttribute("aria-pressed", String(b === button)));
      filter();
    }),
  );
});
