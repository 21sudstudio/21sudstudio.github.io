/* 21° Sud Studio — test de mot de passe.
   La robustesse est calculée dans le navigateur. La recherche dans les fuites interroge trois bases
   (Have I Been Pwned, GWDG Password Check, XposedOrNot) par préfixe d'empreinte (k-anonymity) :
   jamais le mot de passe ni son empreinte complète. Rien n'est conservé. */
(function () {
  const form = document.getElementById("mdp-form"), champ = document.getElementById("mdp-champ"),
    voir = document.getElementById("mdp-voir"), zone = document.getElementById("mdp-res"), bouton = form && form.querySelector("button[type=submit]");
  if (!form) return;

  const COURANTS = ("123456 123456789 12345678 12345 1234567 1234567890 111111 000000 123123 654321 121212 112233 666666 " +
    "password passw0rd motdepasse azerty azertyuiop qwerty qwertyuiop abc123 iloveyou jetaime soleil bonjour doudou loulou " +
    "chouchou marseille paris nicolas camille thomas julien sophie marie admin administrateur root toor welcome bienvenue " +
    "football foot dragon monkey master shadow sunshine princess superman batman letmein trustno1 hello coucou secret " +
    "changeme default test test123 user utilisateur orange free freebox sfr bouygues wifi internet ordinateur chocolat " +
    "amour lapin chat chien maison famille vacances printemps ete hiver automne noel janvier fevrier mars avril mai juin " +
    "juillet aout septembre octobre novembre decembre lundi mardi mercredi jeudi vendredi samedi dimanche pokemon minecraft " +
    "fortnite liverpool chelsea arsenal barcelona realmadrid juventus psg olympique entreprise societe bureau travail").split(" ");
  const SUITES = ["abcdefghijklmnopqrstuvwxyz", "0123456789", "azertyuiop", "qsdfghjklm", "wxcvbn", "qwertyuiop", "asdfghjkl", "zxcvbnm"];
  const LEET = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s", "!": "i", "8": "b" };

  const sansAccents = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const normal = s => sansAccents(s.toLowerCase()).replace(/[0134578@$!]/g, c => LEET[c] || c);

  function analyser(mdp) {
    const motifs = [];
    const classes = { min: /[a-z]/.test(mdp), maj: /[A-Z]/.test(mdp), chi: /\d/.test(mdp), sym: /[^A-Za-z0-9\s]/.test(mdp) || /\s/.test(mdp) };
    let pool = (classes.min ? 26 : 0) + (classes.maj ? 26 : 0) + (classes.chi ? 10 : 0) + (classes.sym ? 33 : 0);
    if (/[^\x00-\x7f]/.test(mdp)) pool += 40;
    pool = Math.max(pool, 10);
    const n = [...mdp].length;
    // Longueur « réelle » : les morceaux prévisibles comptent peu
    let faibles = 0;
    const bas = normal(mdp);
    // mot courant, éventuellement suivi de chiffres ou symboles
    const brut = sansAccents(mdp.toLowerCase()).replace(/[^a-z]+$/, "").replace(/^[^a-z]+/, "");
    const coeur = COURANTS.includes(brut) ? brut : bas.replace(/[^a-z]+$/, "").replace(/^[^a-z]+/, "");
    if (COURANTS.includes(bas) || COURANTS.includes(coeur) || COURANTS.includes(mdp.toLowerCase())) { motifs.push("un mot de passe très courant"); faibles += Math.max(coeur.length, 4); }
    // suites (abcd, 1234, azerty…) dans les deux sens
    const vues = [];
    for (const s of SUITES) for (const t of [s, [...s].reverse().join("")]) for (let k = t.length; k >= 4; k--) {
      for (let i = 0; i + k <= t.length; i++) if (bas.includes(t.slice(i, i + k)) && !vues.some(x => x.includes(t.slice(i, i + k)))) { vues.push(t.slice(i, i + k)); motifs.push("une suite de touches ou de caractères (« " + t.slice(i, i + k) + " »)"); faibles += k - 1; k = 0; break; }
    }
    // répétitions (aaaa, 1111, abcabc)
    const rep = mdp.match(/(.+?)\1{2,}/);
    if (rep) { motifs.push("une répétition (« " + rep[0] + " »)"); faibles += rep[0].length - rep[1].length; }
    // années et dates
    const an = mdp.match(/(19[5-9]\d|20[0-4]\d)/);
    if (an) { motifs.push("une année (" + an[1] + ")"); faibles += 3; }
    if (/\d{2}[\/.-]?\d{2}[\/.-]?(\d{2}|\d{4})/.test(mdp) && !an) { motifs.push("une date"); faibles += 4; }
    // schéma « Mot123! »
    if (/^[A-Z]?[a-z]{3,}\d{1,4}[^A-Za-z0-9]?$/.test(mdp)) motifs.push("le schéma Mot + chiffres + symbole, le premier essayé par les logiciels de cassage");
    const efficace = Math.max(1, n - Math.min(faibles, n - 1));
    let bits = efficace * Math.log2(pool) + Math.min(faibles, n) * 1.5;
    if (COURANTS.includes(bas) || COURANTS.includes(mdp.toLowerCase())) bits = Math.min(bits, 10);
    else if (COURANTS.includes(coeur)) bits = Math.min(bits, 22);
    if (/^[A-Z]?[a-z]{3,}\d{1,4}[^A-Za-z0-9]?$/.test(mdp)) bits = Math.min(bits, 30);
    if (/^\d+$/.test(mdp)) bits = Math.min(bits, n * 3.32);
    // Phrase de passe : on compte environ 13 bits par mot (dictionnaire de ~10 000 mots)
    const mots = mdp.trim().split(/[\s\-_.]+/);
    if (mots.length >= 3 && mots.every(m => /^[a-zà-ÿ]+$/i.test(m))) bits = Math.min(bits, mots.length * 13 + (/[A-Z]/.test(mdp) ? 2 : 0));
    return { n, classes, bits: Math.max(0, bits), motifs: [...new Set(motifs)] };
  }

  function duree(bits) {
    // Attaque hors ligne sur une base volée : environ 10 milliards d'essais par seconde
    const s = Math.pow(2, Math.max(bits - 1, 0)) / 1e10;
    if (s < 1) return "instantanément";
    const u = [[60, "seconde"], [60, "minute"], [24, "heure"], [365, "jour"], [100, "an"], [1e9, "siècle"]];
    let v = s, i = 0;
    while (i < u.length - 1 && v >= u[i][0]) { v /= u[i][0]; i++; }
    if (i === u.length - 1 && v >= 1000) return "des milliers de siècles et plus";
    const k = Math.floor(v), nom = u[i][1];
    return "environ " + k.toLocaleString("fr-FR") + " " + nom + (k > 1 ? "s" : "");
  }

  const NIVEAUX = [[28, "rouge", "Très faible", 1], [36, "rouge", "Faible", 2], [60, "orange", "Correct", 3], [80, "vert", "Solide", 4], [Infinity, "vert", "Excellent", 5]];
  const echapper = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  // Résultats par source : undefined = non vérifié, null = pas de réponse, 0 = absent, >0 = trouvé
  const SOURCES = [
    ["hibp", "Have I Been Pwned", "la base de référence"],
    ["gwdg", "GWDG Password Check", "plus de 10 milliards de mots de passe"],
    ["xon", "XposedOrNot", "base indépendante"]
  ];
  let res = {};
  const verifie = () => SOURCES.some(([k]) => res[k] !== undefined);
  const trouve = () => SOURCES.some(([k]) => res[k] > 0);

  function afficher() {
    const mdp = champ.value;
    if (!mdp) { zone.innerHTML = ""; return; }
    const a = analyser(mdp);
    let [, ton, nom, seg] = NIVEAUX.find(([m]) => a.bits < m);
    if (a.n < 16 && seg > 3) { ton = "orange"; nom = "Trop court"; seg = 3; }
    if (trouve()) { ton = "rouge"; nom = "Compromis"; seg = 1; }
    const c = a.classes, conseils = [];
    if (trouve()) conseils.push(`Ce mot de passe apparaît dans <strong>${SOURCES.filter(([k]) => res[k] > 0).length} base${SOURCES.filter(([k]) => res[k] > 0).length > 1 ? "s" : ""} de fuites sur 3</strong>. Les pirates l'essaient en premier : ne l'utilisez plus nulle part, et changez-le partout où il sert.`);
    if (a.n < 16) conseils.push(`Allongez-le : <strong>16 caractères minimum</strong> (il en a ${a.n}). La longueur compte plus que les symboles.`);
    if (a.motifs.length) conseils.push("Il contient " + a.motifs.map(echapper).join(", ") + " : ces motifs sont testés très tôt.");
    if ([c.min, c.maj, c.chi, c.sym].filter(Boolean).length < 3 && a.n < 20) conseils.push("Mélangez au moins trois types de caractères, ou utilisez une phrase de passe d'au moins 5 mots sans lien entre eux.");
    if (!conseils.length) conseils.push("Bon mot de passe. Gardez-le unique à ce compte et activez la double authentification quand c'est possible.");
    const puce = (ok, t) => `<span class="mdp-puce${ok ? " ok" : ""}">${ok ? "✓" : "–"} ${t}</span>`;
    zone.innerHTML =
      `<div class="mdp-bilan de-${ton}"><div class="mdp-tete"><strong class="mdp-niveau">${nom}</strong><span>Temps pour le casser : <b>${trouve() ? "instantanément (déjà connu)" : duree(a.bits)}</b></span></div>` +
      `<div class="mdp-barre" aria-hidden="true">${[1, 2, 3, 4, 5].map(i => `<i${i <= seg ? ' class="on"' : ""}></i>`).join("")}</div>` +
      `<div class="mdp-puces">${puce(a.n >= 16, a.n + " caractère" + (a.n > 1 ? "s" : ""))}${puce(c.min, "minuscules")}${puce(c.maj, "majuscules")}${puce(c.chi, "chiffres")}${puce(c.sym, "symboles ou espaces")}</div>` +
      (verifie() ? `<ul class="mdp-sources">${SOURCES.map(([k, nom, taille]) => `<li class="${res[k] > 0 ? "de-rouge" : res[k] === 0 ? "de-vert" : "de-gris"}"><b>${res[k] > 0 ? "✕ Trouvé" : res[k] === 0 ? "✓ Absent" : "– Indisponible"}</b> ${nom}<span>${k === "hibp" && res[k] > 0 ? res[k].toLocaleString("fr-FR") + " fois" : taille}</span></li>`).join("")}</ul>`
        : `<p class="mdp-fuite">Fuites connues : pas encore vérifié. Cliquez sur « Vérifier les fuites » : trois bases indépendantes sont consultées.</p>`) + `</div>` +
      `<ul class="mdp-conseils">${conseils.map(x => `<li>${x}</li>`).join("")}</ul>` +
      `<a class="mdp-astuce" href="#coffre"><b>Un seul mot de passe à retenir.</b> Un gestionnaire de mots de passe crée et garde pour vous un mot de passe long et différent pour chaque compte. Voir comment ça marche <span aria-hidden="true">↓</span></a>` +
      (verifie() && window.Analyses21 ? `<div class="de-btns" style="margin-top:12px">${Analyses21.bouton()}</div>` : "");
    if (verifie() && window.Analyses21) {
      const n3 = SOURCES.filter(([k]) => res[k] > 0).length;
      Analyses21.enregistrer("mdp", "mdp", `Test de mot de passe (mot de passe non transmis) : niveau « ${nom} », ${a.n} caractères ; ` +
        (n3 ? `trouvé dans ${n3} base${n3 > 1 ? "s" : ""} de fuites sur 3.` : "absent des bases de fuites consultées.") +
        " Niveaux : très faible, faible, correct, solide, excellent, selon la longueur, les types de caractères et les motifs prévisibles ; moins de 16 caractères plafonne au niveau « Correct » (« Trop court ») ; trouvé dans une fuite = « Compromis ».");
    }
  }

  async function sha1(t) {
    const b = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(t));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("").toUpperCase();
  }

  champ.addEventListener("input", () => { res = {}; afficher(); });
  voir && voir.addEventListener("click", () => {
    const v = champ.type === "password"; champ.type = v ? "text" : "password";
    voir.textContent = v ? "Masquer" : "Afficher"; voir.setAttribute("aria-pressed", v);
  });
  const dossier = (document.currentScript && document.currentScript.src || "").replace(/[^/]*$/, "");
  let sha3 = null;
  const chargerSha3 = () => sha3 || (sha3 = new Promise((ok, ko) => {
    if (window.keccak512) return ok();
    const t = document.createElement("script"); t.src = dossier + "vendor/sha3-0.9.3.min.js"; t.onload = ok; t.onerror = ko; document.head.appendChild(t);
  }));
  const attendre = (p, ms) => Promise.race([p, new Promise((_, ko) => setTimeout(() => ko(new Error("délai")), ms))]);
  async function plage(url, suffixe) {
    const r = await fetch(url, { headers: url.includes("pwnedpasswords") ? { "Add-Padding": "true" } : {} });
    if (!r.ok) throw new Error(r.status);
    const l = (await r.text()).split(/\r?\n/).find(x => x.toUpperCase().startsWith(suffixe + ":"));
    return l ? Math.max(1, parseInt(l.split(":")[1], 10) || 1) : 0;
  }
  async function xon(mdp) {
    await chargerSha3();
    const pre = window.keccak512(mdp).slice(0, 10);
    const r = await fetch("https://passwords.xposedornot.com/api/v1/pass/anon/" + pre);
    if (r.status === 404) return 0;
    if (!r.ok) throw new Error(r.status);
    const j = await r.json();
    return parseInt(j && j.SearchPassAnon && j.SearchPassAnon.count, 10) > 0 ? 1 : 0;
  }
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (!champ.value) { champ.focus(); return; }
    const mdp = champ.value;
    bouton.disabled = true; bouton.textContent = "Vérification…";
    const h = await sha1(mdp), pre = h.slice(0, 5), suf = h.slice(5);
    const essais = {
      hibp: plage("https://api.pwnedpasswords.com/range/" + pre, suf),
      gwdg: plage("https://pwcheck.gwdg.de/range/" + pre, suf),
      xon: xon(mdp)
    };
    const r = {};
    await Promise.all(Object.entries(essais).map(async ([k, p]) => { try { r[k] = await attendre(p, 12000); } catch (err) { r[k] = null; } }));
    if (champ.value === mdp) { res = r; afficher(); }
    if (Object.values(r).every(v => v === null)) zone.insertAdjacentHTML("afterbegin", '<div class="de-carte de-orange" style="margin-bottom:12px">Aucun service de vérification des fuites n\'a répondu. Réessayez dans un instant.</div>');
    bouton.disabled = false; bouton.textContent = "Vérifier les fuites";
  });
  // Ne rien laisser traîner : le champ est vidé quand on quitte la page
  addEventListener("pagehide", () => { champ.value = ""; });
})();
