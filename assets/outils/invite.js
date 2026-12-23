/* 21° Sud Studio — invitation vers le diagnostic e-mail gratuit, sur les pages de service liées.
   Usage : <script src=".../assets/outils/invite.js" data-outils="../../outils/" data-texte="..." defer></script> */
(function () {
  const moi = document.currentScript, base = moi.dataset.outils || "/outils/";
  const cible = base + (location.pathname.endsWith(".html") ? "index.html" : "");
  const texte = moi.dataset.texte || "Vos e-mails sont-ils bien protégés ? Testez votre domaine gratuitement.";

  // Mini-formulaires intégrés dans la page : le domaine est transmis à la page Outils
  document.querySelectorAll("form.de-mini").forEach(f => f.addEventListener("submit", ev => {
    ev.preventDefault();
    const v = (f.querySelector("input").value || "").trim();
    try { if (v) sessionStorage.setItem("de-domaine", v); } catch (e) { }
    location.href = cible + (v ? "?domaine=" + encodeURIComponent(v) : "");
  }));

  // Invitation flottante : une fois par session, après un peu de lecture
  let vue = false;
  try { vue = sessionStorage.getItem("de-invite") === "1"; } catch (e) { }
  if (vue) return;
  const el = document.createElement("aside");
  el.className = "de-invite"; el.setAttribute("aria-label", "Outil gratuit");
  el.innerHTML = `<span class="de-invite-ic" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/></svg></span>` +
    `<div><span class="de-invite-eb">Outil gratuit</span><p></p><a href="${cible}">Tester mon domaine <span aria-hidden="true">→</span></a></div>` +
    `<button type="button" aria-label="Fermer">×</button>`;
  el.querySelector("p").textContent = texte;
  const fermer = () => { el.classList.remove("visible"); try { sessionStorage.setItem("de-invite", "1"); } catch (e) { } };
  el.querySelector("button").addEventListener("click", fermer);
  el.querySelector("a").addEventListener("click", () => { try { sessionStorage.setItem("de-invite", "1"); } catch (e) { } });
  document.body.appendChild(el);
  let montre = false;
  const voir = force => {
    if (montre) return;
    const h = document.documentElement.scrollHeight - innerHeight;
    if (force !== true && h > 0 && scrollY / h < .3) return;
    const mini = document.querySelector(".de-mini");
    if (mini && estVisible(mini)) return;
    montre = true; el.classList.add("visible"); removeEventListener("scroll", voir);
  };
  const estVisible = n => { const r = n.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; };
  addEventListener("scroll", voir, { passive: true });
  setTimeout(() => voir(true), 15000);
  addEventListener("keydown", ev => { if (ev.key === "Escape" && el.classList.contains("visible")) fermer(); });
})();
