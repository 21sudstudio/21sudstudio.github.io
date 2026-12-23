/* Bulle « Assistant IA de 21° Sud Studio » — version 3.6
   À inclure dans une page :  <script src="bulle-assistant.js" data-url="https://ADRESSE-TAILSCALE" defer></script>
   La conversation reste dans la page (aucun cookie, rien d'enregistré dans le navigateur).
   3.2 : « Envoyer ma demande à Nicolas » — l'IA propose un résumé, le visiteur le relit, remplit ses coordonnées
   et donne son accord ; la passerelle transmet à n8n, qui écrit uniquement à contact@21sudstudio.com.
   3.6 : boutons vers les outils gratuits ; l'assistant connaît les résumés des analyses faites avec ces outils
   (gardés dans l'onglet le temps de la visite par assets/outils/analyses.js, sans adresse e-mail ni mot de passe) et peut
   les joindre à la demande, si le visiteur le laisse coché. */
(() => {
  const s = document.currentScript;
  const URL_API = (s && s.dataset.url || "").replace(/\/$/, "");
  const CONTACT = "contact@21sudstudio.com";
  const LIENS = {
    APPEL: { fr: "Réserver un appel de 30 min", en: "Book a 30-min call", href: "https://calendly.com/21sudstudio/30min" },
    DISCORD: { fr: "Rejoindre le Discord du studio", en: "Join the studio Discord", href: "https://discord.gg/Tw2jDEnrnD" },
    OUTIL_EMAIL: { fr: "Tester mon domaine e-mail", en: "Test my email domain", href: "/outils/" },
    OUTIL_FUITE: { fr: "Vérifier mon adresse e-mail", en: "Check my email address", href: "/outils/adresse-email/" },
    OUTIL_MDP: { fr: "Tester un mot de passe", en: "Test a password", href: "/outils/mot-de-passe/" },
    OUTIL_CERT: { fr: "Vérifier mes certificats HTTPS", en: "Check my HTTPS certificates", href: "/outils/certificat/" },
  };
  // Résumés des analyses faites avec les outils du site (dans cet onglet, le temps de la visite)
  try { localStorage.removeItem("21sud-analyses"); } catch (e) { }
  const analyses = () => { try { return JSON.parse(sessionStorage.getItem("21sud-analyses") || "[]").filter(a => a && a.texte && Date.now() - a.t < 864e5); } catch (e) { return []; } };
  const T = {
    fr: {
      demande: "Envoyer ma demande à Nicolas",
      titre: "Votre demande pour Nicolas",
      intro: "Relisez et corrigez le résumé, puis indiquez comment vous répondre. Rien ne part sans votre accord.",
      resume: "Votre demande", prep: "Préparation du résumé…", nom: "Nom et prénom (ou société)", email: "E-mail",
      tel: "Téléphone (facultatif)",
      accord: "J'accepte que ces informations soient transmises à Nicolas Andres (21° Sud Studio) pour répondre à ma demande. Elles ne servent qu'à cela et ne sont jamais cédées à des tiers.",
      envoyer: "Envoyer à Nicolas", retour: "← Retour à la conversation", envoi: "Envoi…",
      ok: "Merci, votre demande est bien partie. Nicolas vous répondra par e-mail.",
      erreurChamps: "Vérifiez les champs signalés.",
      limite: "Vous avez déjà envoyé plusieurs demandes aujourd'hui. Vous pouvez aussi écrire à " + CONTACT + ".",
      echec: "L'envoi n'a pas fonctionné. Vous pouvez écrire directement à " + CONTACT + ".",
      direct: "Ou écrivez directement à " + CONTACT, conf: "Confidentialité",
      joindre: "Joindre les résultats de mes analyses", analyseVue: "J'ai vu votre analyse récente :",
      analyseSuite: "Je peux vous l'expliquer, ou préparer un envoi à Nicolas.",
      parDefaut: "Je souhaite un avis sur les résultats de mes analyses faites sur le site.",
    },
    en: {
      demande: "Send my request to Nicolas",
      titre: "Your request for Nicolas",
      intro: "Review and edit the summary, then tell us how to reply. Nothing is sent without your consent.",
      resume: "Your request", prep: "Preparing the summary…", nom: "Name (or company)", email: "Email",
      tel: "Phone (optional)",
      accord: "I agree that this information is sent to Nicolas Andres (21° Sud Studio) to answer my request. It is used for nothing else and never shared with third parties.",
      envoyer: "Send to Nicolas", retour: "← Back to the conversation", envoi: "Sending…",
      ok: "Thank you, your request has been sent. Nicolas will answer by email.",
      erreurChamps: "Please check the highlighted fields.",
      limite: "You have already sent several requests today. You can also write to " + CONTACT + ".",
      echec: "Sending failed. You can write directly to " + CONTACT + ".",
      direct: "Or write directly to " + CONTACT, conf: "Privacy",
      joindre: "Attach the results of my analyses", analyseVue: "I can see your recent analysis:",
      analyseSuite: "I can explain it, or prepare a message to Nicolas.",
      parDefaut: "I would like advice on the results of the analyses I ran on the website.",
    },
  };
  const PAUSE = "L'assistant est en pause. Réservez un appel ou écrivez à " + CONTACT + ".";
  const ACCUEIL = "Bonjour, je suis l'assistant IA de 21° Sud Studio. Je peux vous présenter les services, les produits et les jeux du studio. Je peux aussi vous orienter vers les outils gratuits du site. Quand vous le souhaitez, je résume notre échange : vous le relisez et l'envoyez directement à Nicolas. Que cherchez-vous ?";

  const css = `
  .a21{--fond:#0b1a24;--carte:#102532;--txt:#e8f1f2;--mu:#9fb4b8;--acc:#ff8a3d;--err:#ff6b6b;--bord:rgba(255,255,255,.12);font:15px/1.5 Inter,system-ui,sans-serif;color:var(--txt);text-align:left}
  .a21 *{box-sizing:border-box}
  .a21-bouton{position:fixed;right:20px;bottom:20px;z-index:9998;display:flex;align-items:center;gap:10px;padding:12px 18px;border-radius:999px;border:1px solid var(--bord);background:rgba(11,26,36,.85);backdrop-filter:blur(14px);color:var(--txt);font:600 15px Inter,system-ui,sans-serif;cursor:pointer;box-shadow:0 10px 30px rgba(0,0,0,.35)}
  .a21-bouton i{width:9px;height:9px;border-radius:50%;background:var(--acc);animation:a21-souffle 2.8s ease-in-out infinite}
  @keyframes a21-souffle{0%,100%{background:#ff8a3d;box-shadow:0 0 0 0 rgba(255,138,61,.55)}50%{background:#ffc46b;box-shadow:0 0 0 6px rgba(255,138,61,0)}}
  .a21-calme .a21-bouton i{animation:none}
  .a21 button:focus-visible,.a21 textarea:focus-visible,.a21 input:focus-visible,.a21 a:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
  .a21-panneau{position:fixed;right:20px;bottom:84px;z-index:9999;width:min(380px,calc(100vw - 24px));height:min(600px,calc(100vh - 110px));display:none;flex-direction:column;border-radius:18px;border:1px solid var(--bord);background:var(--fond);box-shadow:0 20px 60px rgba(0,0,0,.5);overflow:hidden}
  .a21-ouvert .a21-panneau{display:flex}
  .a21-tete{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:14px 16px;border-bottom:1px solid var(--bord)}
  .a21-tete b{font-size:15px}.a21-tete small{display:block;color:var(--mu);font-size:12px}
  .a21-fermer{background:none;border:0;color:var(--mu);font-size:22px;line-height:1;cursor:pointer;min-width:44px;min-height:44px}
  .a21-fil{flex:1;overflow-y:auto;padding:14px 16px;display:flex;flex-direction:column;gap:10px}
  .a21-msg{max-width:88%;padding:10px 13px;border-radius:14px;white-space:pre-wrap;overflow-wrap:anywhere}
  .a21-ia{align-self:flex-start;background:var(--carte);border:1px solid var(--bord)}
  .a21-moi{align-self:flex-end;background:var(--acc);color:#140904}
  .a21-lien{align-self:flex-start;display:inline-block;margin-top:2px;padding:9px 14px;border-radius:999px;border:0;background:var(--acc);color:#140904;font:600 15px Inter,system-ui,sans-serif;text-decoration:none;cursor:pointer}
  .a21-pied{border-top:1px solid var(--bord);padding:10px 12px}
  .a21-demande{display:block;width:100%;margin:0 0 8px;padding:8px 12px;border-radius:10px;border:1px solid var(--bord);background:transparent;color:var(--txt);font:600 14px Inter,system-ui,sans-serif;cursor:pointer;text-align:center}
  .a21-demande:hover{border-color:var(--acc)}
  .a21-demande[hidden]{display:none}
  .a21-form{display:flex;gap:8px}
  .a21-form textarea{flex:1;resize:none;height:44px;max-height:110px;padding:10px 12px;border-radius:12px;border:1px solid var(--bord);background:var(--carte);color:var(--txt);font:16px/1.4 Inter,system-ui,sans-serif}
  .a21-form button{min-width:44px;border:0;border-radius:12px;background:var(--acc);color:#140904;font-weight:700;cursor:pointer}
  .a21 button:disabled{opacity:.5;cursor:default}
  .a21-note{margin:8px 2px 0;color:var(--mu);font-size:12px}
  .a21-note a{color:var(--mu)}
  .a21-vue{flex:1;overflow-y:auto;padding:14px 16px;display:none;flex-direction:column;gap:12px}
  .a21-envoi .a21-fil,.a21-envoi .a21-pied{display:none}
  .a21-envoi .a21-vue{display:flex}
  .a21-vue>*{flex-shrink:0}
  .a21-vue h3{margin:0;font-size:16px}
  .a21-vue p{margin:0;color:var(--mu);font-size:13px}
  .a21-champ{display:flex;flex-direction:column;gap:5px;font-size:13px;color:var(--mu)}
  .a21-champ input,.a21-champ textarea{width:100%;padding:10px 12px;border-radius:10px;border:1px solid var(--bord);background:var(--carte);color:var(--txt);font:16px/1.4 Inter,system-ui,sans-serif}
  .a21-champ textarea{min-height:120px;resize:vertical}
  .a21-faux .a21-champ-in,.a21-faux input[type=checkbox]{border-color:var(--err);outline:1px solid var(--err)}
  .a21-accord{display:flex;gap:10px;align-items:flex-start;font-size:13px;color:var(--txt)}
  .a21-accord input{margin-top:3px;width:18px;height:18px;flex:none;accent-color:var(--acc)}
  .a21-piege{position:absolute!important;left:-9999px!important;width:1px;height:1px;overflow:hidden}
  .a21-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
  .a21-actions .a21-lien{margin:0}
  .a21-joint{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border-radius:10px;border:1px solid var(--bord);background:var(--carte);font-size:13px}
  .a21-joint ul{margin:0;padding-left:18px;color:var(--mu)}
  .a21-joint label{display:flex;gap:8px;align-items:flex-start;color:var(--txt)}
  .a21-joint input{margin-top:2px;width:18px;height:18px;flex:none;accent-color:var(--acc)}
  .a21-retour{align-self:flex-start;background:none;border:0;color:var(--mu);font:14px Inter,system-ui,sans-serif;cursor:pointer;padding:8px 0}
  .a21-etat{font-size:13px;color:var(--err);min-height:1em}
  .a21-vue a{color:var(--acc)}
  .a21-points::after{content:"…";animation:a21p 1s steps(3) infinite}
  @keyframes a21p{0%{content:"."}33%{content:".."}66%{content:"…"}}
  @media (prefers-reduced-motion:reduce){.a21-points::after,.a21-bouton i{animation:none}}
  @media (max-width:640px){.a21-bouton{right:12px;bottom:12px;padding:9px 14px;font-size:14px}.a21-panneau{right:12px;bottom:66px;width:calc(100vw - 24px);height:calc(100vh - 90px);height:calc(100dvh - 90px)}}`;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  const racine = document.createElement("div");
  racine.className = "a21";
  racine.innerHTML = `
    <button class="a21-bouton" type="button" aria-expanded="false" aria-controls="a21-panneau"><i></i>Assistant IA</button>
    <section class="a21-panneau" id="a21-panneau" role="dialog" aria-label="Assistant IA de 21° Sud Studio">
      <div class="a21-tete"><div><b>Assistant IA de 21° Sud Studio</b><small>Une IA, pas un humain · réponses à vérifier</small></div>
        <button class="a21-fermer" type="button" aria-label="Fermer">×</button></div>
      <div class="a21-fil" aria-live="polite"></div>
      <form class="a21-vue" novalidate></form>
      <div class="a21-pied"><button class="a21-demande" type="button" hidden></button>
        <form class="a21-form"><textarea maxlength="600" rows="1" placeholder="Votre question…" aria-label="Votre question"></textarea><button type="submit" aria-label="Envoyer">➤</button></form>
        <p class="a21-note">Ne partagez ni mot de passe ni donnée personnelle. Conversations anonymisées, conservées 30 jours. <a href="/confidentialite/" target="_blank" rel="noopener">Confidentialité</a></p></div>
    </section>`;
  document.body.appendChild(racine);
  setTimeout(() => majBoutonDemande(), 0);
  try { if (sessionStorage.getItem("21sud-bulle-vue")) racine.classList.add("a21-calme"); } catch (e) { }

  const bouton = racine.querySelector(".a21-bouton"), fil = racine.querySelector(".a21-fil"),
        form = racine.querySelector(".a21-form"), zone = form.querySelector("textarea"), envoi = form.querySelector("button"),
        vue = racine.querySelector(".a21-vue"), btnDemande = racine.querySelector(".a21-demande");
  const historique = [];
  let enCours = false, lgConv = "fr", demandeEnvoyee = false;

  const bulle = (texte, classe) => {
    const d = document.createElement("div"); d.className = "a21-msg " + classe; d.textContent = texte;
    fil.appendChild(d); fil.scrollTop = fil.scrollHeight; return d;
  };
  const lien = (cle, lg) => {
    if (cle === "EMAIL") {                       // « écrire au studio » ouvre le formulaire de demande
      if (demandeEnvoyee) return;
      const b = document.createElement("button"); b.type = "button"; b.className = "a21-lien a21-ouvre-demande";
      b.textContent = T[lg].demande; b.addEventListener("click", () => ouvrirDemande());
      fil.appendChild(b); fil.scrollTop = fil.scrollHeight; return;
    }
    const l = LIENS[cle]; if (!l) return;
    const a = document.createElement("a"); a.className = "a21-lien"; a.href = l.href; a.textContent = l[lg] || l.fr;
    a.target = "_blank"; if (!cle.startsWith("OUTIL_")) a.rel = "noopener";
    fil.appendChild(a); fil.scrollTop = fil.scrollHeight;
  };
  const langue = t => /[éèêàçùôîû]/i.test(t) ? "fr" :
    ((t.toLowerCase().match(/\b(the|is|are|you|do|what|how|can|your|website|hello|hi)\b/g) || []).length > 1 ? "en" : "fr");

  const ouvrir = () => {
    racine.classList.toggle("a21-ouvert");
    const o = racine.classList.contains("a21-ouvert");
    if (o) { racine.classList.add("a21-calme"); try { sessionStorage.setItem("21sud-bulle-vue", "1"); } catch (e) { } }
    bouton.setAttribute("aria-expanded", o);
    if (o && !fil.childElementCount) { bulle(ACCUEIL, "a21-ia"); signalerAnalyse(); }
    if (o && !racine.classList.contains("a21-envoi")) zone.focus();
  };
  bouton.addEventListener("click", ouvrir);
  racine.querySelector(".a21-fermer").addEventListener("click", ouvrir);
  zone.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });
  btnDemande.addEventListener("click", () => ouvrirDemande());

  // Signale la dernière analyse faite avec les outils, une seule fois par analyse
  let derniereVue = 0;
  try { derniereVue = +sessionStorage.getItem("21sud-analyse-vue") || 0; } catch (e) { }
  const marquerVue = t => { derniereVue = t; try { sessionStorage.setItem("21sud-analyse-vue", t); } catch (e) { } };
  function signalerAnalyse() {
    const a = analyses().pop();
    if (!a || a.t <= derniereVue || demandeEnvoyee) return;
    marquerVue(a.t);
    const t = T[lgConv];
    bulle(t.analyseVue + "\n« " + a.texte + " »\n" + t.analyseSuite, "a21-ia");
    lien("EMAIL", lgConv);
    majBoutonDemande();
  }
  addEventListener("a21:analyse", () => { if (racine.classList.contains("a21-ouvert")) signalerAnalyse(); else majBoutonDemande(); });
  addEventListener("storage", e => { if (e.key === "21sud-analyses") { if (racine.classList.contains("a21-ouvert")) signalerAnalyse(); else majBoutonDemande(); } });
  // « Envoyer ce résultat à Nicolas » depuis une page d'outil
  addEventListener("a21:demande", () => {
    if (!racine.classList.contains("a21-ouvert")) ouvrir();
    marquerVue(Math.max(derniereVue, ...analyses().map(a => a.t), 0));
    ouvrirDemande();
  });

  const majBoutonDemande = () => {
    btnDemande.hidden = demandeEnvoyee || (!historique.some(m => m.role === "user") && !analyses().length);
    btnDemande.textContent = "✉ " + T[lgConv].demande;
  };

  /* ---------- Vue « Envoyer ma demande à Nicolas » ---------- */
  const champ = (nom, libelle, html) => `<label class="a21-champ" data-champ="${nom}">${libelle}${html}</label>`;
  function ouvrirDemande() {
    if (demandeEnvoyee) return;
    const t = T[lgConv];
    vue.innerHTML = `
      <button class="a21-retour" type="button">${t.retour}</button>
      <h3>${t.titre}</h3><p>${t.intro}</p>
      ${champ("resume", t.resume, `<textarea class="a21-champ-in" name="resume" maxlength="2000"></textarea>`)}
      ${champ("nom", t.nom, `<input class="a21-champ-in" name="nom" maxlength="80" autocomplete="name">`)}
      ${champ("email", t.email, `<input class="a21-champ-in" name="email" type="email" maxlength="120" autocomplete="email">`)}
      ${champ("telephone", t.tel, `<input class="a21-champ-in" name="telephone" type="tel" maxlength="25" autocomplete="tel">`)}
      ${analyses().length ? `<div class="a21-joint"><label><input type="checkbox" name="joindre" checked><span>${t.joindre}</span></label><ul></ul></div>` : ""}
      <label class="a21-piege" aria-hidden="true">Site web<input name="site" tabindex="-1" autocomplete="off"></label>
      <label class="a21-accord" data-champ="consentement"><input type="checkbox" name="consentement"><span>${t.accord}</span></label>
      <div class="a21-etat" role="alert"></div>
      <div class="a21-actions"><button class="a21-lien" type="submit">${t.envoyer}</button></div>
      <p><a href="mailto:${CONTACT}">${t.direct}</a> · <a href="/confidentialite/" target="_blank" rel="noopener">${t.conf}</a></p>`;
    const ul = vue.querySelector(".a21-joint ul");
    if (ul) analyses().forEach(a => { const li = document.createElement("li"); li.textContent = a.texte; ul.appendChild(li); });
    racine.classList.add("a21-envoi");
    vue.querySelector(".a21-retour").addEventListener("click", fermerDemande);
    const zr = vue.querySelector("[name=resume]");
    zr.placeholder = t.prep; zr.disabled = true;
    const brut = historique.filter(m => m.role === "user").map(m => m.content).join("\n") || t.parDefaut;
    const finir = txt => { if (!zr.isConnected) return; zr.value = txt; zr.disabled = false; zr.placeholder = ""; };
    if (!URL_API || !historique.some(m => m.role === "user")) finir(brut);
    else fetch(URL_API + "/resume", { method: "POST", headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({ messages: historique.slice(-8), langue: lgConv }) })
      .then(r => r.ok ? r.json() : null).then(j => finir((j && j.resume) || brut)).catch(() => finir(brut));
    vue.addEventListener("input", e => { const c = e.target.closest("[data-champ]"); if (c) c.classList.remove("a21-faux"); if (!vue.querySelector(".a21-faux")) vue.querySelector(".a21-etat").textContent = ""; });
    vue.querySelector("[name=nom]").focus({ preventScroll: true }); vue.scrollTop = 0;
  }
  function fermerDemande() { racine.classList.remove("a21-envoi"); vue.innerHTML = ""; zone.focus(); }

  vue.addEventListener("submit", async e => {
    e.preventDefault();
    const t = T[lgConv], f = vue, etat = f.querySelector(".a21-etat"), b = f.querySelector("button[type=submit]");
    const v = n => (f.querySelector(`[name=${n}]`).value || "").trim();
    const d = { resume: v("resume"), nom: v("nom"), email: v("email"), telephone: v("telephone"), site: v("site"),
                consentement: f.querySelector("[name=consentement]").checked, langue: lgConv };
    const j = f.querySelector("[name=joindre]");
    if (j && j.checked) d.analyses = analyses().map(a => ({ outil: a.outil, texte: a.texte }));
    const faux = [];
    if (d.resume.length < 10) faux.push("resume");
    if (d.nom.length < 2) faux.push("nom");
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(d.email)) faux.push("email");
    if (d.telephone && !/^[+()\d .-]{6,25}$/.test(d.telephone)) faux.push("telephone");
    if (!d.consentement) faux.push("consentement");
    const marquer = liste => f.querySelectorAll("[data-champ]").forEach(c => c.classList.toggle("a21-faux", liste.includes(c.dataset.champ)));
    marquer(faux);
    if (faux.length) { etat.textContent = t.erreurChamps; return; }
    etat.textContent = ""; b.disabled = true; b.textContent = t.envoi;
    let msg = t.echec;
    try {
      const r = await fetch(URL_API + "/demande", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(d) });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) { demandeEnvoyee = true; msg = t.ok; }
      else if (r.status === 400 && j.champs) { marquer(j.champs); etat.textContent = t.erreurChamps; b.disabled = false; b.textContent = t.envoyer; return; }
      else if (r.status === 429) msg = t.limite;
    } catch (err) { /* message d'échec par défaut */ }
    if (!demandeEnvoyee) { etat.textContent = msg; b.disabled = false; b.textContent = t.envoyer; return; }
    fermerDemande(); racine.querySelectorAll(".a21-ouvre-demande").forEach(x => x.remove());
    bulle(msg, "a21-ia"); majBoutonDemande();
  });

  /* ---------- Conversation ---------- */
  form.addEventListener("submit", async e => {
    e.preventDefault();
    const q = zone.value.trim();
    if (!q || enCours) return;
    enCours = true; envoi.disabled = true; zone.value = "";
    bulle(q, "a21-moi");
    historique.push({ role: "user", content: q });
    const r = bulle("", "a21-ia a21-points");
    const lg = lgConv = langue(q);
    let texte = "", cle = null;
    try {
      if (!URL_API) throw new Error("adresse manquante");
      const rep = await fetch(URL_API + "/chat", { method: "POST", headers: { "Content-Type": "application/json" },
                                                     body: JSON.stringify({ messages: historique.slice(-8), analyses: analyses().map(a => ({ outil: a.outil, texte: a.texte })) }) });
      if (rep.status === 429) { const j = await rep.json(); texte = j.texte; cle = j.bouton; }
      else if (!rep.ok || !rep.body) throw new Error("indisponible");
      else {
        const lecteur = rep.body.getReader(), dec = new TextDecoder(); let reste = "";
        for (;;) {
          const { value, done } = await lecteur.read(); if (done) break;
          reste += dec.decode(value, { stream: true });
          const blocs = reste.split("\n\n"); reste = blocs.pop();
          for (const b of blocs) {
            const l = b.replace(/^data: /, ""); if (!l) continue;
            const ev = JSON.parse(l);
            if (ev.t) { texte += ev.t; r.classList.remove("a21-points"); r.textContent = texte.trim(); fil.scrollTop = fil.scrollHeight; }
            if (ev.fin) cle = ev.bouton;
          }
        }
      }
    } catch (err) { texte = PAUSE; cle = "APPEL"; }
    r.classList.remove("a21-points"); r.textContent = texte.trim() || PAUSE;
    historique.push({ role: "assistant", content: r.textContent });
    if (cle) lien(cle, lg);
    majBoutonDemande();
    enCours = false; envoi.disabled = false; zone.focus();
  });
})();
