/* 21° Sud Studio — test de mot de passe.
   La robustesse est calculée dans le navigateur. La recherche dans les fuites utilise la méthode
   « k-anonymity » de Have I Been Pwned : seuls les 5 premiers caractères de l'empreinte SHA-1
   quittent le navigateur, jamais le mot de passe ni son empreinte complète. Rien n'est conservé. */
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
  let fuite = null; // null = non vérifié, nombre sinon

  function afficher() {
    const mdp = champ.value;
    if (!mdp) { zone.innerHTML = ""; return; }
    const a = analyser(mdp);
    let [, ton, nom, seg] = NIVEAUX.find(([m]) => a.bits < m);
    if (fuite > 0) { ton = "rouge"; nom = "Compromis"; seg = 1; }
    const c = a.classes, conseils = [];
    if (fuite > 0) conseils.push(`Ce mot de passe apparaît <strong>${fuite.toLocaleString("fr-FR")} fois</strong> dans des fuites de données connues. Les pirates l'essaient en premier : ne l'utilisez plus nulle part, et changez-le partout où il sert.`);
    if (a.n < 12) conseils.push("Allongez-le : visez 14 caractères ou plus. La longueur compte plus que les symboles.");
    if (a.motifs.length) conseils.push("Il contient " + a.motifs.map(echapper).join(", ") + " : ces motifs sont testés très tôt.");
    if ([c.min, c.maj, c.chi, c.sym].filter(Boolean).length < 3 && a.n < 16) conseils.push("Mélangez au moins trois types de caractères, ou utilisez une phrase de passe d'au moins 5 mots sans lien entre eux.");
    if (!conseils.length) conseils.push("Bon mot de passe. Gardez-le unique à ce compte, rangez-le dans un gestionnaire de mots de passe et activez la double authentification quand c'est possible.");
    const puce = (ok, t) => `<span class="mdp-puce${ok ? " ok" : ""}">${ok ? "✓" : "–"} ${t}</span>`;
    zone.innerHTML =
      `<div class="mdp-bilan de-${ton}"><div class="mdp-tete"><strong class="mdp-niveau">${nom}</strong><span>Temps pour le casser : <b>${fuite > 0 ? "instantanément (déjà connu)" : duree(a.bits)}</b></span></div>` +
      `<div class="mdp-barre" aria-hidden="true">${[1, 2, 3, 4, 5].map(i => `<i${i <= seg ? ' class="on"' : ""}></i>`).join("")}</div>` +
      `<div class="mdp-puces">${puce(a.n >= 12, a.n + " caractère" + (a.n > 1 ? "s" : ""))}${puce(c.min, "minuscules")}${puce(c.maj, "majuscules")}${puce(c.chi, "chiffres")}${puce(c.sym, "symboles ou espaces")}</div>` +
      `<p class="mdp-fuite ${fuite === null ? "" : fuite > 0 ? "de-rouge" : "de-vert"}">${fuite === null ? "Fuites connues : pas encore vérifié. Cliquez sur « Vérifier les fuites »." : fuite > 0 ? `<b>Trouvé dans des fuites</b> : ${fuite.toLocaleString("fr-FR")} fois.` : "<b>Absent des fuites connues</b> (plus de 900 millions de mots de passe vérifiés)."}</p></div>` +
      `<ul class="mdp-conseils">${conseils.map(x => `<li>${x}</li>`).join("")}</ul>`;
  }

  async function sha1(t) {
    const b = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(t));
    return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("").toUpperCase();
  }

  champ.addEventListener("input", () => { fuite = null; afficher(); });
  voir && voir.addEventListener("click", () => {
    const v = champ.type === "password"; champ.type = v ? "text" : "password";
    voir.textContent = v ? "Masquer" : "Afficher"; voir.setAttribute("aria-pressed", v);
  });
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if (!champ.value) { champ.focus(); return; }
    bouton.disabled = true; bouton.textContent = "Vérification…";
    try {
      const h = await sha1(champ.value), pre = h.slice(0, 5), suf = h.slice(5);
      const r = await fetch("https://api.pwnedpasswords.com/range/" + pre, { headers: { "Add-Padding": "true" } });
      if (!r.ok) throw new Error(r.status);
      const ligne = (await r.text()).split(/\r?\n/).find(l => l.startsWith(suf + ":"));
      fuite = ligne ? parseInt(ligne.split(":")[1], 10) || 0 : 0;
    } catch (err) {
      fuite = null;
      zone.insertAdjacentHTML("afterbegin", '<div class="de-carte de-orange" style="margin-bottom:12px">Le service de vérification des fuites n\'a pas répondu. Réessayez dans un instant.</div>');
      bouton.disabled = false; bouton.textContent = "Vérifier les fuites"; return;
    }
    bouton.disabled = false; bouton.textContent = "Vérifier les fuites";
    afficher();
  });
  // Ne rien laisser traîner : le champ est vidé quand on quitte la page
  addEventListener("pagehide", () => { champ.value = ""; });
})();
