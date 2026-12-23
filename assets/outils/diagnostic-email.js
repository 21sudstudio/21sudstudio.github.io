/* Diagnostic e-mail d'un domaine — 21° Sud Studio
   Tout se passe dans le navigateur du visiteur : on lit les enregistrements DNS publics
   (MX, SPF, DMARC, DKIM, MTA-STS, TLS-RPT) via le DNS sur HTTPS de Cloudflare, ou de Google en secours.
   Rien n'est envoyé au studio, aucun e-mail n'est envoyé, aucun serveur n'est sondé. */
(() => {
  const form = document.getElementById("de-form");
  if (!form) return;
  const champ = document.getElementById("de-domaine");
  const zone = document.getElementById("de-resultats");
  const bouton = form.querySelector("button");
  const RESOLVEURS = [
    (n, t) => `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(n)}&type=${t}`,
    (n, t) => `https://dns.google/resolve?name=${encodeURIComponent(n)}&type=${t}`,
  ];
  const TYPES = { A: 1, CNAME: 5, MX: 15, TXT: 16 };
  const cache = new Map();

  async function dns(nom, type) {
    const cle = nom + "|" + type;
    if (cache.has(cle)) return cache.get(cle);
    let derniere;
    for (const url of RESOLVEURS) {
      try {
        const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 8000);
        const r = await fetch(url(nom, type), { headers: { accept: "application/dns-json" }, signal: ctrl.signal });
        clearTimeout(t);
        if (!r.ok) throw new Error("HTTP " + r.status);
        const j = await r.json();
        const res = { status: j.Status, answers: (j.Answer || []).filter(a => a.type === TYPES[type]).map(a => a.data) };
        cache.set(cle, res); return res;
      } catch (e) { derniere = e; }
    }
    throw derniere || new Error("DNS injoignable");
  }
  const txt = d => d.replace(/^"|"$/g, "").replace(/"\s*"/g, "");
  const echapper = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function nettoyerDomaine(v) {
    v = v.trim().toLowerCase();
    if (v.includes("@")) v = v.split("@").pop();
    v = v.replace(/^[a-z]+:\/\//, "").split(/[\/?#:]/)[0].replace(/^www\./, "").replace(/\.$/, "");
    try { v = new URL("http://" + v).hostname; } catch (e) { return null; }
    return /^(?=.{3,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9-]{2,63}$/.test(v) ? v : null;
  }

  // --- fournisseurs reconnus d'après les serveurs MX
  const FOURNISSEURS = [
    [/google\.com\.?$|googlemail\.com\.?$/, "Google Workspace"],
    [/protection\.outlook\.com\.?$|outlook\.com\.?$/, "Microsoft 365"],
    [/ovh\.net\.?$|ovh\.com\.?$/, "OVHcloud"],
    [/gandi\.net\.?$/, "Gandi"], [/ionos\.|1and1\./, "IONOS"], [/zoho\./, "Zoho Mail"],
    [/protonmail\.ch\.?$/, "Proton Mail"], [/mimecast\./, "Mimecast"], [/pphosted\.com\.?$/, "Proofpoint"],
    [/o365\.|office365/, "Microsoft 365"],
    [/mailinblack\./, "Mailinblack (filtrage antispam)"], [/vadesecure\.|\.vade\.com\.?$/, "Vade (filtrage antispam)"],
    [/altospam\./, "Altospam (filtrage antispam)"], [/barracudanetworks\.com\.?$/, "Barracuda (filtrage antispam)"],
    [/hornetsecurity\./, "Hornetsecurity (filtrage antispam)"], [/mailcontrol\.com\.?$/, "Forcepoint (filtrage antispam)"],
    [/trendmicro\./, "Trend Micro (filtrage antispam)"], [/spamtitan\./, "SpamTitan (filtrage antispam)"], [/infomaniak\./, "Infomaniak"], [/orange\.fr\.?$|wanadoo/, "Orange"],
  ];

  // --- SPF : compte des recherches DNS (limite de 10)
  async function compterSPF(domaine, profondeur = 0, vus = new Set()) {
    if (profondeur > 6 || vus.has(domaine)) return 0;
    vus.add(domaine);
    let enr;
    try { enr = (await dns(domaine, "TXT")).answers.map(txt).find(t => /^v=spf1\b/i.test(t)); } catch (e) { return 0; }
    if (!enr) return 0;
    let n = 0;
    for (const m of enr.split(/\s+/)) {
      const t = m.replace(/^[+~?-]/, "").toLowerCase();
      if (t.startsWith("include:")) { n += 1 + await compterSPF(t.slice(8), profondeur + 1, vus); }
      else if (t.startsWith("redirect=")) { n += 1 + await compterSPF(t.slice(9), profondeur + 1, vus); }
      else if (/^(a|mx|ptr|exists)(:|\/|$)/.test(t)) n += 1;
    }
    return n;
  }

  const SELECTEURS = ["google", "selector1", "selector2", "default", "dkim", "mail", "k1", "k2", "s1", "s2", "smtp", "mx", "key1", "sig1", "brevo1", "brevo2", "ovhmo-selector-1", "ovhmo-selector-2", "ovhmo1", "ovhmo2", "ovhex", "fm1", "fm2", "fm3", "hs1", "hs2", "zmail", "resend", "protonmail3", "mailjet", "sendgrid", "mandrill", "zoho", "protonmail", "protonmail2", "everlytickey1", "scph0921"];

  async function analyser(domaine) {
    const res = { domaine, points: [] };
    const ajouter = (rubrique, niveau, titre, detail, conseil) => res.points.push({ rubrique, niveau, titre, detail, conseil });

    // Existence du domaine
    const mx = await dns(domaine, "MX");
    if (mx.status === 3) { res.inexistant = true; return res; }

    // MX
    const serveurs = mx.answers.map(a => { const [p, h] = a.split(/\s+/); return { p: +p, h: (h || "").replace(/\.$/, "") }; }).sort((a, b) => a.p - b.p);
    const mxNul = serveurs.length === 1 && serveurs[0].h === "" && serveurs[0].p === 0;
    res.sansMail = mxNul;
    if (mxNul) {
      ajouter("MX", "vert", "Domaine sans messagerie (MX nul)", "Ce domaine déclare volontairement qu'il ne reçoit aucun e-mail (MX « 0 . »). C'est le bon réglage pour un domaine qui ne sert pas à la messagerie, par exemple un domaine réservé, redirigé ou en vente.", "Si vos adresses e-mail utilisent un autre domaine, testez plutôt celui qui figure après le @.");
    } else if (!serveurs.length || (serveurs.length === 1 && serveurs[0].h === "")) {
      ajouter("MX", "rouge", "Aucun serveur de messagerie déclaré", "Ce domaine ne déclare pas de serveur pour recevoir des e-mails (enregistrement MX) : un e-mail envoyé à une adresse de ce domaine ne peut pas être distribué.", "Vérifiez que vous avez testé le domaine qui figure après le @ de vos adresses e-mail. Si c'est bien lui, il faut ajouter les enregistrements MX de votre fournisseur ou de votre filtre antispam dans la zone DNS.");
    } else {
      const f = [...new Set(serveurs.map(s => (FOURNISSEURS.find(([re]) => re.test(s.h)) || [, null])[1]).filter(Boolean))];
      ajouter("MX", "vert", "Serveurs de messagerie trouvés", serveurs.map(s => `${s.h} (priorité ${s.p})`).join(", ") + (f.length ? `. Fournisseur reconnu : ${f.join(", ")}.` : "."), "");
    }

    // SPF
    const txts = (await dns(domaine, "TXT")).answers.map(txt);
    const spfs = txts.filter(t => /^v=spf1\b/i.test(t));
    if (!spfs.length) {
      ajouter("SPF", "rouge", "Pas d'enregistrement SPF", "Rien n'indique quels serveurs ont le droit d'envoyer des e-mails au nom de ce domaine.", "N'importe qui peut plus facilement se faire passer pour vous, et vos e-mails risquent de finir en spam. Ajoutez un enregistrement SPF qui liste vos serveurs d'envoi.");
    } else if (spfs.length > 1) {
      ajouter("SPF", "rouge", "Plusieurs enregistrements SPF", "Le domaine publie " + spfs.length + " enregistrements SPF : la norme n'en autorise qu'un seul, et les serveurs destinataires considèrent alors le SPF comme invalide.", "Fusionnez-les en un seul enregistrement.");
    } else {
      const s = spfs[0], fin = (s.match(/\s([+~?-]?)all\b/i) || [])[1];
      const n = await compterSPF(domaine);
      let niveau = "vert", titre = "SPF présent et strict", conseil = "";
      if (fin === undefined && !/redirect=/i.test(s)) { niveau = "orange"; titre = "SPF sans règle finale"; conseil = "Terminez l'enregistrement par « -all » (ou « ~all » le temps de vérifier) pour indiquer quoi faire des autres serveurs."; }
      else if (fin === "+" || fin === "") { niveau = "rouge"; titre = "SPF qui autorise tout le monde"; conseil = "« +all » autorise n'importe quel serveur à envoyer en votre nom : remplacez-le par « -all » ou « ~all »."; }
      else if (fin === "?") { niveau = "orange"; titre = "SPF neutre"; conseil = "« ?all » ne protège pas vraiment : préférez « ~all », puis « -all »."; }
      else if (fin === "~") { niveau = "vert"; titre = "SPF présent (mode souple)"; conseil = "« ~all » est correct. Une fois vos envois vérifiés, « -all » est plus strict."; }
      if (n > 10) { niveau = "rouge"; titre = "SPF trop complexe"; conseil = `L'enregistrement demande ${n} recherches DNS alors que la limite est de 10 : il est alors considéré comme invalide. Il faut le simplifier.`; }
      else if (n >= 8 && niveau === "vert") { niveau = "orange"; conseil = (conseil ? conseil + " " : "") + `Attention : ${n} recherches DNS sur 10 autorisées, vous approchez de la limite.`; }
      ajouter("SPF", niveau, titre, s + ` (${n} recherche${n > 1 ? "s" : ""} DNS sur 10 autorisées)`, conseil);
    }

    // DMARC
    const dm = (await dns("_dmarc." + domaine, "TXT")).answers.map(txt).filter(t => /^v=DMARC1\b/i.test(t));
    if (!dm.length) {
      ajouter("DMARC", "rouge", "Pas de politique DMARC", "Le domaine ne dit pas aux destinataires quoi faire d'un e-mail qui usurpe son nom, et vous ne recevez aucun rapport.", "Commencez par une politique DMARC « p=none » avec une adresse de rapports (rua), observez quelques semaines, puis passez à « quarantine » puis « reject ».");
    } else {
      const d = dm[0], tag = k => ((d.match(new RegExp("(?:^|;)\\s*" + k + "\\s*=\\s*([^;]+)", "i")) || [])[1] || "").trim().toLowerCase();
      const p = tag("p"), pct = tag("pct"), rua = tag("rua");
      let niveau = "vert", titre = "DMARC en protection maximale", conseil = "";
      if (p === "none") { niveau = "orange"; titre = "DMARC en observation seulement"; conseil = "« p=none » ne bloque rien : les e-mails usurpés passent. Analysez les rapports, puis passez à « quarantine » puis « reject »."; }
      else if (p === "quarantine") { niveau = "vert"; titre = "DMARC actif (quarantaine)"; conseil = "Les e-mails usurpés partent en spam. L'étape suivante est « p=reject »."; }
      else if (p !== "reject") { niveau = "rouge"; titre = "DMARC mal formé"; conseil = "La politique (p=) est absente ou inconnue : l'enregistrement risque d'être ignoré."; }
      if (pct && pct !== "100" && niveau === "vert") { niveau = "orange"; conseil = (conseil ? conseil + " " : "") + `La politique ne s'applique qu'à ${pct} % des e-mails.`; }
      if (!rua) conseil = (conseil ? conseil + " " : "") + "Aucune adresse de rapports (rua) : vous ne savez pas qui envoie en votre nom.";
      if (dm.length > 1) { niveau = "rouge"; titre = "Plusieurs enregistrements DMARC"; conseil = "Un seul enregistrement DMARC est autorisé : les autres rendent la politique invalide."; }
      ajouter("DMARC", niveau, titre, d, conseil);
    }

    // DKIM (sélecteurs courants)
    const trouves = [];
    await Promise.all(SELECTEURS.map(async sel => {
      try {
        const n = `${sel}._domainkey.${domaine}`;
        const t = (await dns(n, "TXT")).answers.map(txt);
        if (t.some(x => /v=DKIM1|k=rsa|k=ed25519|p=/i.test(x))) { trouves.push(sel); return; }
        const c = (await dns(n, "CNAME")).answers;
        if (c.length) trouves.push(sel);
      } catch (e) { /* sélecteur absent */ }
    }));
    if (trouves.length) ajouter("DKIM", "vert", "Signature DKIM trouvée", "Sélecteur" + (trouves.length > 1 ? "s" : "") + " : " + trouves.sort().join(", ") + ".", "");
    else if (res.sansMail) ajouter("DKIM", "gris", "Pas de signature DKIM", "Aucune clé DKIM : normal pour un domaine qui n'envoie pas d'e-mails.", "");
    else ajouter("DKIM", "orange", "Signature DKIM non trouvée", "Aucune clé DKIM parmi les noms les plus courants. C'est normal si votre fournisseur utilise un nom spécifique : seul l'en-tête d'un e-mail envoyé permet de le vérifier à coup sûr.", "Vérifiez que la signature DKIM est activée chez votre fournisseur de messagerie et chez vos outils d'envoi (newsletter, facturation…).");

    // Bonus
    const sts = (await dns("_mta-sts." + domaine, "TXT")).answers.map(txt).some(t => /^v=STSv1/i.test(t));
    const tlsrpt = (await dns("_smtp._tls." + domaine, "TXT")).answers.map(txt).some(t => /^v=TLSRPTv1/i.test(t));
    ajouter("Chiffrement", sts ? "vert" : "gris", sts ? "MTA-STS activé" : "MTA-STS non activé", sts ? "Les serveurs qui vous écrivent doivent utiliser une connexion chiffrée." : "Option avancée : elle impose le chiffrement des e-mails qui vous sont envoyés.", tlsrpt ? "Rapports TLS (TLS-RPT) activés." : "");
    return res;
  }

  const ICONES = { vert: "✓", orange: "!", rouge: "✕", gris: "–" };
  const COURT = {
    "Aucun serveur de messagerie déclaré": "Absent", "Serveurs de messagerie trouvés": "En place", "Domaine sans messagerie (MX nul)": "Aucun e-mail", "Pas de signature DKIM": "Sans objet",
    "Pas d'enregistrement SPF": "Absent", "Plusieurs enregistrements SPF": "En double", "SPF présent et strict": "Strict",
    "SPF sans règle finale": "Incomplet", "SPF qui autorise tout le monde": "Ouvert à tous", "SPF neutre": "Neutre",
    "SPF présent (mode souple)": "Souple", "SPF trop complexe": "Trop complexe",
    "Pas de politique DMARC": "Absent", "DMARC en protection maximale": "Rejet", "DMARC en observation seulement": "Observation",
    "DMARC actif (quarantaine)": "Quarantaine", "DMARC mal formé": "Mal formé", "Plusieurs enregistrements DMARC": "En double",
    "Signature DKIM trouvée": "Trouvée", "Signature DKIM non trouvée": "Non trouvée",
    "MTA-STS activé": "Activé", "MTA-STS non activé": "Optionnel"
  };
  const NOMS = { MX: "Réception", SPF: "Expéditeurs autorisés", DKIM: "Signature", DMARC: "Anti-usurpation", Chiffrement: "Chiffrement" };
  const POIDS = { MX: 15, SPF: 30, DKIM: 20, DMARC: 30, Chiffrement: 5 };
  const RANG = { rouge: 0, orange: 1, vert: 2, gris: 3 };
  const doux = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;

  function afficher(r) {
    if (r.inexistant) { zone.innerHTML = `<div class="de-carte de-rouge"><strong>Ce domaine n'existe pas.</strong> Vérifiez l'orthographe de « ${echapper(r.domaine)} ».</div>`; return; }
    // Domaine sans messagerie : DKIM et MTA-STS ne comptent pas
    const brut = r.points.reduce((t, p) => t + (POIDS[p.rubrique] || 0) * (p.niveau === "vert" ? 1 : p.niveau === "orange" ? .5 : 0), 0);
    const score = Math.round(brut * 100 / (r.sansMail ? 75 : 100));
    const note = score >= 90 ? "A" : score >= 75 ? "B" : score >= 55 ? "C" : score >= 35 ? "D" : "E";
    const rouges = r.points.filter(p => p.niveau === "rouge").length, oranges = r.points.filter(p => p.niveau === "orange").length;
    const ton = rouges ? "rouge" : oranges ? "orange" : "vert";
    const verdict = rouges ? [`${rouges} point${rouges > 1 ? "s" : ""} à corriger en priorité`, "Vos e-mails risquent de finir en spam et votre domaine peut plus facilement être usurpé."]
      : oranges ? ["Une bonne base, à renforcer", "La configuration fonctionne, mais quelques réglages amélioreraient la protection de votre domaine."]
      : ["Configuration solide", "Les protections essentielles sont en place. Pensez à suivre les rapports DMARC dans la durée."];
    const mx = r.points.find(p => p.rubrique === "MX"), four = mx && (mx.detail.match(/Fournisseur reconnu : ([^.]+)/) || [])[1];
    const tuiles = r.points.map(p => `<a class="de-tuile de-${p.niveau}" href="#de-${p.rubrique.toLowerCase()}"><span class="de-pt" aria-hidden="true"></span><span class="de-tn">${NOMS[p.rubrique] || p.rubrique}</span><strong>${COURT[p.titre] || echapper(p.titre)}</strong><span class="mono">${p.rubrique === "Chiffrement" ? "MTA-STS" : p.rubrique}</span></a>`).join("");
    const tries = [...r.points].sort((a, b) => RANG[a.niveau] - RANG[b.niveau]);
    const cartes = tries.map(p => `<article class="de-carte de-${p.niveau}" id="de-${p.rubrique.toLowerCase()}"><div class="de-tete"><span class="de-icone" aria-hidden="true">${ICONES[p.niveau]}</span><div><span class="mono">${p.rubrique === "Chiffrement" ? "MTA-STS" : p.rubrique} · ${NOMS[p.rubrique] || ""}</span><h4>${echapper(p.titre)}</h4></div></div>` +
      (p.conseil ? `<p class="de-conseil">${echapper(p.conseil)}</p>` : "") +
      `<details class="de-tech"><summary>Voir le détail technique</summary><p class="de-detail">${echapper(p.detail)}</p></details></article>`).join("");
    const aFaire = rouges + oranges;
    zone.innerHTML =
      `<div class="de-score de-${ton}"><div class="de-jauge" style="--v:0"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52"/><circle class="de-arc" cx="60" cy="60" r="52" pathLength="100"/></svg><div class="de-note"><b>${note}</b><span><span class="de-compte">0</span>/100</span></div></div>` +
      `<div class="de-verdict"><span class="mono">Résultat pour ${echapper(r.domaine)}</span><h3>${verdict[0]}</h3><p>${verdict[1]}</p>${four ? `<p class="de-four">Messagerie hébergée chez <strong>${echapper(four)}</strong></p>` : ""}</div></div>` +
      `<div class="de-tuiles">${tuiles}</div>` +
      `<h3 class="de-titre">${aFaire ? `${aFaire} réglage${aFaire > 1 ? "s" : ""} à revoir, puis ce qui va bien` : "Le détail, point par point"}</h3>` +
      `<div class="de-cartes">${cartes}</div>` +
      `<div class="de-suite"><p><strong>Ce test ne voit que la surface.</strong> Il lit les informations publiques de votre domaine. Pour vérifier vos envois réels, vos outils et votre messagerie, réservez un diagnostic avec Nicolas.</p><div class="de-btns">${window.Analyses21 ? Analyses21.bouton() : ""}<a class="btn" href="https://calendly.com/21sudstudio/30min" target="_blank" rel="noopener">Réserver un diagnostic</a></div></div>`;
    if (window.Analyses21) {
      const revoir = r.points.filter(p => p.niveau === "rouge" || p.niveau === "orange").map(p => p.titre);
      const enPlace = r.points.filter(p => p.niveau === "vert").map(p => p.rubrique);
      const perdus = r.points.filter(p => p.niveau !== "vert" && POIDS[p.rubrique] && !(r.sansMail && p.rubrique !== "MX" && p.rubrique !== "SPF" && p.rubrique !== "DMARC"))
        .map(p => `${p.rubrique === "Chiffrement" ? "MTA-STS" : p.rubrique} « ${COURT[p.titre] || p.titre} » −${p.niveau === "orange" ? POIDS[p.rubrique] / 2 : POIDS[p.rubrique]}`);
      Analyses21.enregistrer("email", r.domaine, `Diagnostic e-mail du domaine ${r.domaine} : note ${note} (${score}/100). ` +
        (revoir.length ? `À revoir : ${revoir.join(" ; ")}.` : "Aucun réglage à revoir.") + (enPlace.length ? ` En place : ${enPlace.join(", ")}.` : "") + (four ? ` Messagerie hébergée chez ${four}.` : "") +
        ` Barème sur 100 : MX 15, SPF 30, DKIM 20, DMARC 30, MTA-STS 5 (option) ; un réglage à renforcer compte pour moitié.` + (perdus.length ? ` Points perdus : ${perdus.join(", ")}.` : ""));
    }
    const j = zone.querySelector(".de-jauge"), c = zone.querySelector(".de-compte");
    if (!doux()) { j.style.setProperty("--v", score); c.textContent = score; return; }
    requestAnimationFrame(() => requestAnimationFrame(() => j.style.setProperty("--v", score)));
    const t0 = performance.now(); (function pas(t) { const k = Math.min(1, (t - t0) / 1100); c.textContent = Math.round(score * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(pas); })(t0);
  }

  function attente(d) {
    zone.innerHTML = `<div class="de-score de-gris de-charge"><div class="de-jauge"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="52"/><circle class="de-arc" cx="60" cy="60" r="52" pathLength="100"/></svg><div class="de-note"><b>…</b></div></div><div class="de-verdict"><span class="mono">Analyse en cours</span><h3>Lecture des enregistrements publics de ${echapper(d)}</h3><p>Réception, expéditeurs autorisés, signature, anti-usurpation : quelques secondes.</p></div></div>` +
      `<div class="de-tuiles">${["MX", "SPF", "DKIM", "DMARC", "Chiffrement"].map(k => `<div class="de-tuile de-gris de-charge"><span class="de-pt"></span><span class="de-tn">${NOMS[k]}</span><strong>…</strong><span class="mono">${k === "Chiffrement" ? "MTA-STS" : k}</span></div>`).join("")}</div>`;
  }

  async function lancer(v) {
    const d = nettoyerDomaine(v);
    if (!d) { zone.innerHTML = '<div class="de-carte de-orange">Indiquez un nom de domaine valide, par exemple <strong>votre-entreprise.fr</strong>, ou une adresse e-mail.</div>'; champ.focus(); return; }
    // Frein léger (navigateur) : 5 s entre deux analyses, 10 analyses par tranche de 10 minutes
    const now = Date.now(); let h = [];
    try { h = JSON.parse(localStorage.getItem("de-historique") || "[]").filter(t => now - t < 600000); } catch (e) { }
    if (h.length && now - h[h.length - 1] < 5000) { zone.innerHTML = '<div class="de-carte de-orange">Une analyse vient d\'être lancée : patientez quelques secondes avant la suivante.</div>'; return; }
    if (h.length >= 10) {
      const min = Math.max(1, Math.ceil((600000 - (now - h[0])) / 60000));
      zone.innerHTML = `<div class="de-carte de-orange"><strong>Beaucoup de tests d'un coup.</strong> Réessayez dans ${min} minute${min > 1 ? "s" : ""}, ou <a href="https://calendly.com/21sudstudio/30min" target="_blank" rel="noopener">réservez un diagnostic</a> pour analyser plusieurs domaines ensemble.</div>`;
      return;
    }
    h.push(now); try { localStorage.setItem("de-historique", JSON.stringify(h)); } catch (e) { }
    champ.value = d; bouton.disabled = true; bouton.textContent = "Analyse…";
    attente(d);
    zone.scrollIntoView({ behavior: doux() ? "smooth" : "auto", block: "start" });
    cache.clear();
    try { afficher(await analyser(d)); }
    catch (err) { zone.innerHTML = '<div class="de-carte de-orange">Les serveurs DNS publics n\'ont pas répondu. Vérifiez votre connexion, puis réessayez.</div>'; }
    bouton.disabled = false; bouton.textContent = "Analyser";
  }

  form.addEventListener("submit", e => { e.preventDefault(); lancer(champ.value); });
  // Domaine transmis depuis une autre page (?domaine= ou mini-formulaire des pages de service)
  let transmis = new URLSearchParams(location.search).get("domaine");
  try { transmis = transmis || sessionStorage.getItem("de-domaine"); sessionStorage.removeItem("de-domaine"); } catch (e) { }
  if (transmis) lancer(transmis);
})();
