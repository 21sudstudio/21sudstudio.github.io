// AUSTI OS and its tools: the language switch (English / French, remembered) and
// the download buttons, filled from the latest GitHub release of each tool.

const OWNER = "21sudstudio";
// The community's Discord invite: the Discord buttons stay hidden while empty.
const DISCORD = "https://discord.gg/Tw2jDEnrnD";

// ---- language ----
function setLanguage(lang) {
  document.documentElement.dataset.lang = lang;
  document.documentElement.lang = lang;
  document.querySelectorAll(".lang button").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.setLang === lang));
  });
  try {
    localStorage.setItem("austi-lang", lang);
  } catch (error) {
    // private window: the choice is simply not remembered
  }
}

function initLanguage() {
  let lang = "en";
  try {
    // a choice made under the site's first name is kept
    lang = localStorage.getItem("austi-lang") || localStorage.getItem("austral-lang") || "en";
  } catch (error) {
    lang = "en";
  }
  setLanguage(lang === "fr" ? "fr" : "en");
  document.querySelectorAll(".lang button").forEach((button) => {
    button.addEventListener("click", () => setLanguage(button.dataset.setLang));
  });
}

// ---- Discord ----
function initDiscord() {
  document.querySelectorAll("[data-discord]").forEach((element) => {
    if (DISCORD) {
      element.href = DISCORD;
    } else {
      element.hidden = true;
    }
  });
}

// ---- downloads ----
const PLATFORMS = {
  windows: /-windows\.zip$/i,
  linux: /-linux-x86_64\.tar\.gz$/i,
  macos: /-macos-arm64\.zip$/i,
};

function size(bytes) {
  return bytes > 1e6 ? (bytes / 1e6).toFixed(1) + " MB" : Math.round(bytes / 1e3) + " KB";
}

function comingSoon() {
  document.querySelectorAll("[data-download]").forEach((link) => {
    link.removeAttribute("href");
    link.classList.add("disabled");
    link.setAttribute("aria-disabled", "true");
    link.innerHTML = '<span lang="en">Coming soon</span><span lang="fr">Bientôt disponible</span>';
  });
}

async function initDownloads() {
  const box = document.querySelector("[data-repo]");
  if (!box) {
    return;
  }
  const repo = box.dataset.repo;
  const page = `https://github.com/${OWNER}/${repo}/releases/latest`;
  // Until the release is read (or if GitHub does not answer): the release page.
  document.querySelectorAll("[data-download]").forEach((link) => {
    link.href = page;
  });
  try {
    const answer = await fetch(`https://api.github.com/repos/${OWNER}/${repo}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json" },
    });
    if (answer.status === 404) {
      // No release yet: say so instead of leading to an empty page.
      comingSoon();
      return;
    }
    if (!answer.ok) {
      return;
    }
    const release = await answer.json();
    document.querySelectorAll("[data-version]").forEach((element) => {
      element.textContent = release.tag_name || "";
    });
    for (const [platform, pattern] of Object.entries(PLATFORMS)) {
      const asset = (release.assets || []).find((item) => pattern.test(item.name));
      if (!asset) {
        continue;
      }
      document.querySelectorAll(`[data-download="${platform}"]`).forEach((link) => {
        link.href = asset.browser_download_url;
      });
      document.querySelectorAll(`[data-meta="${platform}"]`).forEach((element) => {
        element.textContent = `${asset.name} · ${size(asset.size)}`;
      });
    }
  } catch (error) {
    // offline or rate limited: the buttons keep the release page
  }
}

// ---- screenshots: a viewer that closes (X, Escape, a click beside the
// picture) and goes through the pictures with the arrows ----
function initLightbox() {
  const links = Array.from(document.querySelectorAll(".shots a"));
  if (!links.length) {
    return;
  }
  const box = document.createElement("div");
  box.className = "lightbox";
  box.hidden = true;
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.innerHTML = '<button type="button" class="lb-close" aria-label="Close">×</button>' +
    '<button type="button" class="lb-prev" aria-label="Previous">‹</button>' +
    '<figure><img alt=""><figcaption></figcaption></figure>' +
    '<button type="button" class="lb-next" aria-label="Next">›</button>';
  document.body.appendChild(box);
  const img = box.querySelector("img");
  const caption = box.querySelector("figcaption");
  let current = 0;
  const show = (index) => {
    current = (index + links.length) % links.length;
    const link = links[current];
    img.src = link.href;
    const thumb = link.querySelector("img");
    img.alt = thumb ? thumb.alt : "";
    const lang = document.documentElement.dataset.lang;
    const text = link.parentElement.querySelector(`figcaption [lang="${lang}"]`);
    caption.textContent = text ? text.textContent : "";
  };
  const close = () => {
    box.hidden = true;
    document.body.classList.remove("lb-open");
    links[current].focus();
  };
  links.forEach((link, index) => {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      show(index);
      box.hidden = false;
      document.body.classList.add("lb-open");
      box.querySelector(".lb-close").focus();
    });
  });
  box.querySelector(".lb-close").addEventListener("click", close);
  box.querySelector(".lb-prev").addEventListener("click", (event) => { event.stopPropagation(); show(current - 1); });
  box.querySelector(".lb-next").addEventListener("click", (event) => { event.stopPropagation(); show(current + 1); });
  box.addEventListener("click", (event) => {
    if (event.target === box) {
      close();
    }
  });
  document.addEventListener("keydown", (event) => {
    if (box.hidden) {
      return;
    }
    if (event.key === "Escape") {
      close();
    } else if (event.key === "ArrowLeft") {
      show(current - 1);
    } else if (event.key === "ArrowRight") {
      show(current + 1);
    }
  });
}

document.addEventListener("DOMContentLoaded", () => {
  initLanguage();
  initLightbox();
  initDiscord();
  initDownloads();
});
