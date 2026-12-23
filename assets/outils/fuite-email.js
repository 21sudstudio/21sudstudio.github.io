/* 21° Sud Studio — une adresse e-mail a-t-elle fuité ?
   Interroge l'API publique gratuite d'XposedOrNot depuis le navigateur du visiteur.
   Rien n'est envoyé au studio, rien n'est conservé. Seules les fuites publiques (non sensibles) sont renvoyées. */
(function () {
  const form = document.getElementById("fe-form"), champ = document.getElementById("fe-email"),
    zone = document.getElementById("fe-res"), bouton = form && form.querySelector("button");
  if (!form) return;

  const echapper = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const doux = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DONNEES = {
    "Email addresses": "Adresses e-mail", "Passwords": "Mots de passe", "Names": "Noms", "Phone numbers": "Téléphones",
    "Physical addresses": "Adresses postales", "Dates of birth": "Dates de naissance", "Usernames": "Identifiants",
    "IP addresses": "Adresses IP", "Geographic locations": "Localisation", "Genders": "Sexe", "Job titles": "Postes",
    "Employers": "Employeurs", "Social media profiles": "Profils de réseaux sociaux", "Credit cards": "Cartes bancaires",
    "Partial credit card data": "Cartes bancaires (partiel)", "Bank account numbers": "Comptes bancaires",
    "Security questions and answers": "Questions de sécurité", "Auth Tokens": "Jetons de connexion", "Private Messages": "Messages privés",
    "Social security numbers": "Numéros de sécurité sociale", "Device information": "Appareils", "Website activity": "Activité sur le site",
    "Purchases": "Achats", "Spoken languages": "Langues", "Salutations": "Civilité", "Ages": "Âges", "Government issued IDs": "Pièces d'identité",
    "Passport numbers": "Numéros de passeport", "Historical passwords": "Anciens mots de passe", "Password hints": "Indices de mot de passe",
    "Instant messenger identities": "Messageries instantanées", "Browser user agent details": "Navigateurs", "Time zones": "Fuseaux horaires",
    "Education levels": "Niveaux d'études", "Marital statuses": "Situations familiales", "Income levels": "Revenus", "Credit status information": "Solvabilité",
    "Family members' names": "Noms des proches", "Religions": "Religions", "Ethnicities": "Origines", "Sexual orientations": "Orientations sexuelles",
    "Health insurance information": "Assurance santé", "Medical records": "Dossiers médicaux", "Vehicle details": "Véhicules", "Website URLs": "Sites web",
    "Avatars": "Photos de profil", "Biometric data": "Données biométriques", "Chat logs": "Conversations", "Customer feedback": "Avis clients"
  };
  const SENSIBLES = ["Passwords", "Historical passwords", "Credit cards", "Bank account numbers", "Security questions and answers", "Auth Tokens", "Social security numbers", "Government issued IDs", "Passport numbers", "Medical records"];
  const RISQUE = { critical: ["Critique", "rouge"], high: ["Élevé", "rouge"], medium: ["Moyen", "orange"], low: ["Faible", "vert"] };
  const MDP = { plaintext: ["Mot de passe en clair", "rouge"], easytocrack: ["Mot de passe facile à retrouver", "rouge"], hardtocrack: ["Mot de passe chiffré", "orange"], unknown: ["", ""] };
  const fr = d => DONNEES[d] || d;
  const SECTEURS = {
    "Retail": "commerce", "Information Technology": "informatique", "Entertainment": "divertissement", "Healthcare": "santé",
    "Finance": "finance", "Education": "éducation", "Food": "restauration", "Transport": "transport", "Telecommunications": "télécoms",
    "Government": "administration", "News": "presse", "Music": "musique", "Hospitality": "hôtellerie", "Manufacturing": "industrie",
    "Electronics": "électronique", "Energy": "énergie", "Sports": "sport", "Non-profit": "associatif", "Pharmaceutical": "pharmacie",
    "Construction": "construction", "Agriculture": "agriculture", "Aerospace": "aéronautique", "Mining": "mines", "Environment": "environnement",
    "Miscellaneous": "divers", "Social Media": "réseaux sociaux", "Gaming": "jeux vidéo", "Travel": "voyage", "Dating": "rencontres"
  };
  const ETAT_MDP = { plaintext: "Les mots de passe étaient stockés en clair : ils sont directement lisibles.", easytocrack: "Les mots de passe étaient mal protégés : ils se retrouvent facilement.", hardtocrack: "Les mots de passe étaient chiffrés avec une méthode robuste : difficiles à retrouver, sauf s'ils étaient simples." };
  // Résumé en français construit à partir des données de la fuite (la description fournie par la source est en anglais)
  function resume(b) {
    const nb = +b.xposed_records || 0, secteur = SECTEURS[b.industry] || (b.industry ? String(b.industry).toLowerCase() : "");
    const donnees = String(b.xposed_data || "").split(";").map(x => x.trim()).filter(Boolean).map(x => fr(x).toLowerCase());
    let t = `${b.breach}${b.domain ? " (" + b.domain + ")" : ""}${secteur ? ", secteur " + secteur : ""}, a subi une fuite de données${b.xposed_date ? " en " + b.xposed_date : ""}.`;
    if (nb) t += ` ${nb.toLocaleString("fr-FR")} compte${nb > 1 ? "s ont été exposés" : " a été exposé"}.`;
    if (donnees.length) t += ` Données concernées : ${donnees.join(", ")}.`;
    if (ETAT_MDP[b.password_risk] && /mots de passe/.test(donnees.join(" "))) t += " " + ETAT_MDP[b.password_risk];
    return t;
  }
  // Traduction automatique du récit détaillé, seulement si le navigateur sait traduire sur l'appareil (aucun envoi)
  let traducteur;
  async function traduire(texte) {
    try {
      if (!("Translator" in self)) return null;
      if (traducteur === undefined) {
        const dispo = await Translator.availability({ sourceLanguage: "en", targetLanguage: "fr" });
        traducteur = dispo === "available" ? await Translator.create({ sourceLanguage: "en", targetLanguage: "fr" }) : null;
      }
      return traducteur ? await traducteur.translate(texte) : null;
    } catch (e) { return null; }
  }

  function valide(v) {
    v = v.trim().toLowerCase();
    return /^[^\s@]{1,64}@([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/.test(v) ? v : null;
  }

  async function lire(email) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000);
    try {
      const r = await fetch("https://api.xposedornot.com/v1/breach-analytics?email=" + encodeURIComponent(email), { signal: ctl.signal });
      if (r.status === 429) throw new Error("limite");
      if (r.status === 404) return [];
      if (!r.ok) throw new Error("http " + r.status);
      const j = await r.json();
      return { liste: (j && j.ExposedBreaches && j.ExposedBreaches.breaches_details) || [], risque: j && j.BreachMetrics && j.BreachMetrics.risk && j.BreachMetrics.risk[0], collages: j && j.PastesSummary && +j.PastesSummary.cnt || 0 };
    } finally { clearTimeout(t); }
  }

  function afficher(email, r) {
    const liste = (r.liste || []).slice().sort((a, b) => String(b.xposed_date).localeCompare(String(a.xposed_date)) || String(b.added).localeCompare(String(a.added)));
    const n = liste.length;
    if (!n) {
      zone.innerHTML = `<div class="de-score de-vert"><div class="de-jauge" style="--v:100"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52"/><circle class="de-arc" cx="60" cy="60" r="52" pathLength="100"/></svg><div class="de-note"><b>0</b><span>fuite</span></div></div>` +
        `<div class="de-verdict"><span class="mono">Résultat pour ${echapper(email)}</span><h3>Aucune fuite publique connue</h3><p>Cette adresse n'apparaît dans aucune des fuites publiques recensées. Bonne nouvelle, mais pas une garantie : les identifiants volés par des logiciels espions et les bases revendues en privé n'y figurent pas.</p></div></div>`;
      if (window.Analyses21) Analyses21.enregistrer("fuite", "adresse", "Fuites d'adresse e-mail (adresse non transmise) : aucune fuite publique connue.");
      return;
    }
    // Types de données exposées : nombre de fuites par type
    const types = new Map();
    for (const b of liste) for (const d of String(b.xposed_data || "").split(";").map(x => x.trim()).filter(Boolean)) types.set(d, (types.get(d) || 0) + 1);
    const tri = [...types.entries()].filter(([d]) => d !== "Email addresses").sort((a, b) => (SENSIBLES.includes(b[0]) - SENSIBLES.includes(a[0])) || b[1] - a[1]);
    const avecMdp = liste.filter(b => /(^|;)\s*(Passwords|Historical passwords)\s*(;|$)/.test(b.xposed_data || "")).length;
    const enClair = liste.filter(b => b.password_risk === "plaintext" || b.password_risk === "easytocrack").length;
    const rq = r.risque && RISQUE[String(r.risque.risk_label || "").toLowerCase()];
    const ton = rq ? rq[1] : avecMdp ? "rouge" : "orange";
    const titre = avecMdp ? `Trouvée dans ${n} fuite${n > 1 ? "s" : ""}, dont ${avecMdp} avec des mots de passe` : `Trouvée dans ${n} fuite${n > 1 ? "s" : ""} de données`;
    const texte = avecMdp ? "Des mots de passe associés à cette adresse ont été volés. S'ils sont encore utilisés quelque part, ces comptes sont exposés : les pirates les essaient automatiquement sur des milliers de sites."
      : "Des informations associées à cette adresse circulent publiquement. Elles servent surtout à rendre crédibles des e-mails et des appels frauduleux.";
    const tuiles = tri.slice(0, 6).map(([d, c]) => `<div class="de-tuile de-${SENSIBLES.includes(d) ? "rouge" : "orange"}"><span class="de-pt" aria-hidden="true"></span><span class="de-tn">${echapper(fr(d))}</span><strong>${c} fuite${c > 1 ? "s" : ""}</strong></div>`).join("");
    const conseils = [];
    if (avecMdp) conseils.push(`<strong>Changez le mot de passe</strong> des comptes concernés, et partout où vous avez utilisé le même. ${enClair ? `Dans ${enClair} cas, le mot de passe était stocké en clair ou facile à retrouver : considérez-le comme connu.` : ""}`);
    conseils.push("<strong>Activez la double authentification</strong> sur votre messagerie, votre banque et vos outils de travail : un mot de passe volé ne suffit plus.");
    if (types.has("Phone numbers") || types.has("Physical addresses") || types.has("Names")) conseils.push("<strong>Méfiez-vous des messages trop bien renseignés</strong> : avec votre nom, votre téléphone ou votre adresse, un fraudeur peut se faire passer pour votre banque, un livreur ou un fournisseur.");
    conseils.push("<strong>Un mot de passe unique par compte</strong>, rangé dans un gestionnaire de mots de passe : la prochaine fuite ne touchera qu'un seul compte.");
    const ligne = b => {
      const m = MDP[b.password_risk] || MDP.unknown;
      const d = String(b.xposed_data || "").split(";").map(x => x.trim()).filter(Boolean).map(x => `<span class="${SENSIBLES.includes(x) ? "fe-sens" : ""}">${echapper(fr(x))}</span>`).join("");
      return `<li class="fe-fuite"><div class="fe-fuite-tete"><strong>${echapper(b.breach)}</strong><span class="mono">${echapper(b.xposed_date || "")}${b.domain ? " · " + echapper(b.domain) : ""}</span>${m[0] ? `<em class="de-${m[1]}">${m[0]}</em>` : ""}</div><div class="fe-donnees">${d}</div><details class="de-tech"${b.details ? ` data-recit="${echapper(b.details)}"` : ""}><summary>Que s'est-il passé ?</summary><p class="fe-details">${echapper(resume(b))}</p></details></li>`;
    };
    const PREMIERS = 10;
    zone.innerHTML =
      `<div class="de-score de-${ton}"><div class="de-jauge" style="--v:0"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52"/><circle class="de-arc" cx="60" cy="60" r="52" pathLength="100"/></svg><div class="de-note"><b>${n}</b><span>fuite${n > 1 ? "s" : ""}</span></div></div>` +
      `<div class="de-verdict"><span class="mono">Résultat pour ${echapper(email)}${rq ? " · risque " + rq[0].toLowerCase() : ""}</span><h3>${echapper(titre)}</h3><p>${echapper(texte)}</p></div></div>` +
      (tuiles ? `<h3 class="de-titre">Ce qui a fuité</h3><div class="de-tuiles">${tuiles}</div>` : "") +
      `<h3 class="de-titre">Que faire maintenant</h3><ul class="mdp-conseils">${conseils.map(c => `<li>${c}</li>`).join("")}</ul>` +
      `<h3 class="de-titre">Les fuites, de la plus récente à la plus ancienne</h3><ul class="fe-liste">${liste.slice(0, PREMIERS).map(ligne).join("")}</ul>` +
      (n > PREMIERS ? `<button class="ghost fe-plus" type="button">Afficher les ${n - PREMIERS} autres fuites</button>` : "") +
      `<div class="de-suite"><p><strong>Besoin d'aide pour réagir ?</strong> Nicolas peut regarder avec vous ce qui est exposé et sécuriser vos comptes, ou surveiller toutes les adresses de votre entreprise.</p><div class="de-btns">${window.Analyses21 ? Analyses21.bouton() : ""}<a class="btn" href="https://calendly.com/21sudstudio/30min" target="_blank" rel="noopener">Réserver un diagnostic</a></div></div>` +
      `<p class="ce-note">Source : XposedOrNot, base publique et gratuite de fuites de données. Pour un second avis, vous pouvez aussi vérifier votre adresse sur <a href="https://haveibeenpwned.com/" target="_blank" rel="noopener">haveibeenpwned.com</a>.</p>`;
    // À l'ouverture, ajoute le récit traduit si le navigateur le permet
    zone.addEventListener("toggle", async ev => {
      const d = ev.target;
      if (!d.open || !d.dataset || !d.dataset.recit || d.dataset.fait) return;
      d.dataset.fait = "1";
      const t = await traduire(d.dataset.recit);
      if (t) d.insertAdjacentHTML("beforeend", `<p class="fe-details">${echapper(t)} <span class="fe-auto">(traduction automatique)</span></p>`);
    }, true);
    if (window.Analyses21) Analyses21.enregistrer("fuite", "adresse", `Fuites d'adresse e-mail (adresse non transmise) : trouvée dans ${n} fuite${n > 1 ? "s" : ""}` +
      (avecMdp ? `, dont ${avecMdp} avec des mots de passe` : "") + (rq ? ` ; risque ${rq[0].toLowerCase()}${r.risque.risk_score ? " (indice " + r.risque.risk_score + "/100 calculé par XposedOrNot selon le nombre de fuites et la sensibilité des données)" : ""}` : "") +
      (tri.length ? `. Données exposées : ${tri.slice(0, 6).map(([d]) => fr(d).toLowerCase()).join(", ")}.` : "."));
    const plus = zone.querySelector(".fe-plus");
    plus && plus.addEventListener("click", () => { zone.querySelector(".fe-liste").insertAdjacentHTML("beforeend", liste.slice(PREMIERS).map(ligne).join("")); plus.remove(); });
    const jg = zone.querySelector(".de-jauge"), v = Math.max(8, Math.min(100, r.risque && +r.risque.risk_score || n * 10));
    if (doux()) requestAnimationFrame(() => requestAnimationFrame(() => jg.style.setProperty("--v", v))); else jg.style.setProperty("--v", v);
  }

  async function lancer(v) {
    const email = valide(v);
    if (!email) { zone.innerHTML = '<div class="de-carte de-orange">Indiquez une adresse e-mail valide, par exemple <strong>prenom@votre-entreprise.fr</strong>.</div>'; champ.focus(); return; }
    const now = Date.now(); let h = [];
    try { h = JSON.parse(localStorage.getItem("fe-historique") || "[]").filter(t => now - t < 600000); } catch (e) { }
    if (h.length && now - h[h.length - 1] < 5000) { zone.innerHTML = '<div class="de-carte de-orange">Une analyse vient d\'être lancée : patientez quelques secondes avant la suivante.</div>'; return; }
    if (h.length >= 10) { const m = Math.max(1, Math.ceil((600000 - (now - h[0])) / 60000)); zone.innerHTML = `<div class="de-carte de-orange"><strong>Beaucoup de tests d'un coup.</strong> Réessayez dans ${m} minute${m > 1 ? "s" : ""}, ou <a href="https://calendly.com/21sudstudio/30min" target="_blank" rel="noopener">parlez-nous de la veille pour toute votre équipe</a>.</div>`; return; }
    h.push(now); try { localStorage.setItem("fe-historique", JSON.stringify(h)); } catch (e) { }
    bouton.disabled = true; bouton.textContent = "Recherche…";
    zone.innerHTML = `<div class="de-score de-gris de-charge"><div class="de-jauge"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52"/><circle class="de-arc" cx="60" cy="60" r="52" pathLength="100"/></svg><div class="de-note"><b>…</b></div></div><div class="de-verdict"><span class="mono">Recherche en cours</span><h3>Recherche de ${echapper(email)} dans les fuites publiques</h3><p>Quelques secondes.</p></div></div>`;
    zone.scrollIntoView({ behavior: doux() ? "smooth" : "auto", block: "start" });
    try { afficher(email, await lire(email)); }
    catch (err) { zone.innerHTML = `<div class="de-carte de-orange">${err.message === "limite" ? "Le service de recherche limite le nombre de requêtes : réessayez dans quelques minutes." : "Le service de recherche des fuites n'a pas répondu. Réessayez dans un instant."}</div>`; }
    bouton.disabled = false; bouton.textContent = "Vérifier";
  }

  form.addEventListener("submit", e => { e.preventDefault(); lancer(champ.value); });
  addEventListener("pagehide", () => { champ.value = ""; });
})();
