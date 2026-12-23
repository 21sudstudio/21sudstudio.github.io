/* 21° Sud Studio — certificats HTTPS d'un domaine.
   Lit les journaux publics de certificats (Certificate Transparency) via l'API de Cert Spotter (SSLMate).
   Ne se connecte pas au site testé. Rien n'est envoyé au studio. */
(function () {
  const form = document.getElementById("ce-form"), champ = document.getElementById("ce-domaine"),
    zone = document.getElementById("ce-res"), bouton = form && form.querySelector("button");
  if (!form) return;

  const echapper = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const doux = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
  const JOUR = 86400000;
  const date = d => new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

  function nettoyerDomaine(v) {
    v = v.trim().toLowerCase();
    if (v.includes("@")) v = v.split("@").pop();
    v = v.replace(/^[a-z]+:\/\//, "").split(/[\/?#:]/)[0].replace(/^www\./, "").replace(/\.$/, "");
    try { v = new URL("http://" + v).hostname; } catch (e) { return null; }
    return /^(?=.{3,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/.test(v) ? v : null;
  }
  // Un certificat couvre-t-il ce nom ? (nom exact ou joker *.parent)
  const couvre = (noms, n) => noms.some(x => x === n || (x.startsWith("*.") && n.split(".").slice(1).join(".") === x.slice(2)));

  async function lire(d) {
    const u = "https://api.certspotter.com/v1/issuances?domain=" + encodeURIComponent(d) + "&include_subdomains=true&expand=dns_names&expand=issuer";
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 15000);
    try {
      const r = await fetch(u, { signal: ctl.signal });
      if (r.status === 429) throw new Error("limite");
      if (!r.ok) throw new Error("http " + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }

  function afficher(d, certs) {
    const maintenant = Date.now();
    const valides = certs.filter(c => !c.revoked && new Date(c.not_after) > maintenant && new Date(c.not_before) <= maintenant);
    const pour = n => valides.filter(c => couvre(c.dns_names || [], n)).sort((a, b) => new Date(b.not_after) - new Date(a.not_after))[0];
    const principal = pour(d), www = pour("www." + d);
    const jours = c => Math.floor((new Date(c.not_after) - maintenant) / JOUR);
    const points = [];
    let ton, titre, texte, note;
    if (!principal) {
      ton = "rouge"; note = "!"; titre = "Aucun certificat valide trouvé pour " + d;
      texte = "Aucun certificat en cours de validité n'est publié pour ce nom. Si un site répond à cette adresse en HTTPS, les visiteurs voient probablement une alerte de sécurité.";
    } else {
      const j = jours(principal);
      note = j;
      ton = j < 7 ? "rouge" : j < 21 ? "orange" : "vert";
      titre = j < 7 ? "Certificat sur le point d'expirer" : j < 21 ? "Renouvellement à surveiller" : "Certificat valide";
      texte = `Le certificat le plus récent pour ${d} expire le ${date(principal.not_after)}. Émis par ${principal.issuer?.friendly_name || principal.issuer?.name || "une autorité inconnue"}.`;
      const vie = Math.round((new Date(principal.not_after) - new Date(principal.not_before)) / JOUR);
      points.push(["Durée", vie <= 100 ? "vert" : "gris", vie <= 100 ? "Renouvellement automatique probable" : "Certificat longue durée",
        `Validité de ${vie} jours (du ${date(principal.not_before)} au ${date(principal.not_after)}).`,
        vie <= 100 ? (j < 21 ? "Les certificats courts se renouvellent d'habitude 30 jours avant l'échéance : si ce n'est pas fait, vérifiez le renouvellement automatique." : "") :
          "Pensez à noter l'échéance : à partir de 2026, la durée maximale des certificats diminue progressivement, et le renouvellement automatique devient la règle."]);
    }
    points.push(["www", www ? "vert" : "orange", www ? "L'adresse www est couverte" : "L'adresse www n'est pas couverte",
      www ? `www.${d} est couvert jusqu'au ${date(www.not_after)}.` : `Aucun certificat valide pour www.${d}.`,
      www ? "" : `Si des visiteurs tapent www.${d}, ils risquent une alerte de sécurité. Ajoutez ce nom au certificat, ou vérifiez que l'adresse n'est pas utilisée.`]);
    const revoques = certs.filter(c => c.revoked && new Date(c.not_after) > maintenant);
    if (revoques.length) points.push(["Révocation", "orange", revoques.length + " certificat" + (revoques.length > 1 ? "s révoqués" : " révoqué"), "Des certificats encore dans leur période de validité ont été révoqués.", "C'est normal après un remplacement ou une fuite de clé. S'il n'y a pas eu d'intervention connue, cela mérite d'être compris."]);
    const emetteurs = [...new Set(valides.map(c => c.issuer?.friendly_name || c.issuer?.name).filter(Boolean))];
    if (emetteurs.length) points.push(["Émetteurs", emetteurs.length > 3 ? "orange" : "vert", emetteurs.length + " autorité" + (emetteurs.length > 1 ? "s" : "") + " de certification", emetteurs.join(", ") + ".",
      emetteurs.length > 3 ? "Beaucoup d'émetteurs différents : vérifiez que chacun correspond à un service que vous connaissez. Un enregistrement CAA dans votre DNS permet de limiter qui peut émettre des certificats pour votre domaine." : ""]);

    // Inventaire des sous-domaines visibles publiquement
    const noms = new Map();
    for (const c of valides) for (const n of c.dns_names || []) {
      if (n === d || n === "www." + d || !n.endsWith("." + d)) continue;
      const e = noms.get(n);
      if (!e || new Date(c.not_after) > new Date(e.not_after)) noms.set(n, c);
    }
    const liste = [...noms.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    const lignes = liste.slice(0, 60).map(([n, c]) => { const j = jours(c); return `<tr><td>${echapper(n)}</td><td>${echapper(c.issuer?.friendly_name || "")}</td><td class="de-${j < 7 ? "rouge" : j < 21 ? "orange" : "vert"}">${date(c.not_after)} <span>(${j} j)</span></td></tr>`; }).join("");

    const ICONES = { vert: "✓", orange: "!", rouge: "✕", gris: "–" };
    const RANG = { rouge: 0, orange: 1, vert: 2, gris: 3 };
    zone.innerHTML =
      `<div class="de-score de-${ton}"><div class="de-jauge" style="--v:0"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52"/><circle class="de-arc" cx="60" cy="60" r="52" pathLength="100"/></svg><div class="de-note"><b>${principal ? note : "!"}</b><span>${principal ? "jour" + (note > 1 ? "s" : "") + " restant" + (note > 1 ? "s" : "") : "aucun"}</span></div></div>` +
      `<div class="de-verdict"><span class="mono">Résultat pour ${echapper(d)}</span><h3>${echapper(titre)}</h3><p>${echapper(texte)}</p></div></div>` +
      `<div class="de-cartes">${points.sort((a, b) => RANG[a[1]] - RANG[b[1]]).map(([r, n, t, det, cons]) => `<article class="de-carte de-${n}"><div class="de-tete"><span class="de-icone" aria-hidden="true">${ICONES[n]}</span><div><span class="mono">${r}</span><h4>${echapper(t)}</h4></div></div>${cons ? `<p class="de-conseil">${echapper(cons)}</p>` : ""}<details class="de-tech"><summary>Voir le détail</summary><p class="de-detail">${echapper(det)}</p></details></article>`).join("")}</div>` +
      (liste.length ? `<h3 class="de-titre">${liste.length} sous-domaine${liste.length > 1 ? "s" : ""} visible${liste.length > 1 ? "s" : ""} publiquement</h3><p class="ce-note">Ces adresses apparaissent dans les journaux publics de certificats, consultables par tout le monde, pirates compris. Vérifiez que chacune correspond à un service connu et entretenu : un ancien extranet ou un site de test oublié est une porte d'entrée classique.</p>` +
        `<div class="ce-table"><table><thead><tr><th>Adresse</th><th>Émetteur</th><th>Expire le</th></tr></thead><tbody>${lignes}</tbody></table></div>${liste.length > 60 ? `<p class="ce-note">… et ${liste.length - 60} autres.</p>` : ""}` : "") +
      `<p class="ce-note">Ce test lit les journaux publics de certificats. Il ne se connecte pas à votre site : un certificat publié n'est pas forcément celui qui est installé sur le serveur.</p>` +
      `<div class="de-suite"><p><strong>Un certificat valide ne suffit pas.</strong> Versions de TLS, en-têtes de sécurité, services exposés : pour un vrai bilan de ce que votre domaine montre à Internet, réservez un diagnostic avec Nicolas.</p><div class="de-btns">${window.Analyses21 ? Analyses21.bouton() : ""}<a class="btn" href="https://calendly.com/21sudstudio/30min" target="_blank" rel="noopener">Réserver un diagnostic</a></div></div>`;
    if (window.Analyses21) Analyses21.enregistrer("certificat", d, `Certificats HTTPS de ${d} : ` +
      (principal ? `${titre.toLowerCase()}, ${jours(principal)} jours restants (émis par ${principal.issuer?.friendly_name || "une autorité inconnue"}) ; adresse www ${www ? "couverte" : "non couverte"}` : "aucun certificat valide trouvé") +
      ` ; ${liste.length} sous-domaine${liste.length > 1 ? "s" : ""} visible${liste.length > 1 ? "s" : ""} publiquement.` +
      ` Cet outil ne donne pas de note sur 100 : la jauge montre les jours restants sur 90, durée habituelle d'un certificat renouvelé automatiquement, et se vide à l'approche de l'échéance ; c'est normal.` +
      (points.some(p => p[1] === "rouge" || p[1] === "orange") || !principal ? "" : " Rien à corriger."));
    const jg = zone.querySelector(".de-jauge"), v = principal ? Math.max(4, Math.min(100, Math.round(jours(principal) / 90 * 100))) : 100;
    if (doux()) requestAnimationFrame(() => requestAnimationFrame(() => jg.style.setProperty("--v", v))); else jg.style.setProperty("--v", v);
  }

  async function lancer(v) {
    const d = nettoyerDomaine(v);
    if (!d) { zone.innerHTML = '<div class="de-carte de-orange">Indiquez un nom de domaine valide, par exemple <strong>votre-entreprise.fr</strong>.</div>'; champ.focus(); return; }
    const now = Date.now(); let h = [];
    try { h = JSON.parse(localStorage.getItem("ce-historique") || "[]").filter(t => now - t < 600000); } catch (e) { }
    if (h.length && now - h[h.length - 1] < 5000) { zone.innerHTML = '<div class="de-carte de-orange">Une analyse vient d\'être lancée : patientez quelques secondes avant la suivante.</div>'; return; }
    if (h.length >= 10) { const m = Math.max(1, Math.ceil((600000 - (now - h[0])) / 60000)); zone.innerHTML = `<div class="de-carte de-orange"><strong>Beaucoup de tests d'un coup.</strong> Réessayez dans ${m} minute${m > 1 ? "s" : ""}.</div>`; return; }
    h.push(now); try { localStorage.setItem("ce-historique", JSON.stringify(h)); } catch (e) { }
    champ.value = d; bouton.disabled = true; bouton.textContent = "Analyse…";
    zone.innerHTML = `<div class="de-score de-gris de-charge"><div class="de-jauge"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52"/><circle class="de-arc" cx="60" cy="60" r="52" pathLength="100"/></svg><div class="de-note"><b>…</b></div></div><div class="de-verdict"><span class="mono">Analyse en cours</span><h3>Lecture des journaux publics de certificats pour ${echapper(d)}</h3><p>Quelques secondes.</p></div></div>`;
    zone.scrollIntoView({ behavior: doux() ? "smooth" : "auto", block: "start" });
    try { afficher(d, await lire(d)); }
    catch (err) {
      zone.innerHTML = `<div class="de-carte de-orange">${err.message === "limite" ? "Le service des journaux de certificats limite le nombre de recherches : réessayez dans une heure." : "Le service des journaux de certificats n'a pas répondu. Réessayez dans un instant."}</div>`;
    }
    bouton.disabled = false; bouton.textContent = "Analyser";
  }

  form.addEventListener("submit", e => { e.preventDefault(); lancer(champ.value); });
  const transmis = new URLSearchParams(location.search).get("domaine");
  if (transmis) lancer(transmis);
})();
