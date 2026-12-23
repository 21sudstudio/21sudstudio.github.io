/* 21° Sud Studio — résumés des analyses faites avec les outils gratuits.
   Gardés uniquement dans l'onglet du visiteur, le temps de sa visite (effacés à la fermeture de l'onglet, 4 au plus), pour que l'assistant IA puisse les expliquer
   et, si le visiteur le souhaite, les joindre à sa demande à Nicolas. Jamais d'adresse e-mail ni de mot de passe. */
(function () {
  const CLE = "21sud-analyses", DUREE = 864e5;
  try { localStorage.removeItem(CLE); } catch (e) { }   // ancienne version : conservation 24 h
  function lire() {
    try { return JSON.parse(sessionStorage.getItem(CLE) || "[]").filter(a => a && Date.now() - a.t < DUREE); } catch (e) { return []; }
  }
  function enregistrer(outil, id, texte) {
    try {
      const l = lire().filter(a => !(a.outil === outil && a.id === id));
      l.push({ outil, id, texte: String(texte).slice(0, 680), t: Date.now() });
      sessionStorage.setItem(CLE, JSON.stringify(l.slice(-4)));
      dispatchEvent(new CustomEvent("a21:analyse"));
    } catch (e) { }
  }
  // Bouton à placer sous un résultat : ouvre l'assistant sur le formulaire « Envoyer à Nicolas »
  const bouton = () => `<button class="ghost de-a-nicolas" type="button">Envoyer ce résultat à Nicolas</button>`;
  document.addEventListener("click", e => { if (e.target.closest(".de-a-nicolas")) dispatchEvent(new CustomEvent("a21:demande")); });
  window.Analyses21 = { lire, enregistrer, bouton };
})();
