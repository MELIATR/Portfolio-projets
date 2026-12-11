/* ==========================================================================
   TP TPRO (TD5 – Exercice 5) : le taquin 4×4 avec A* et WA*
   - file de priorité : tas binaire O(log n) contre liste naïve O(n)
   - heuristiques : h1 = tuiles mal placées, h2 = somme des distances de Manhattan
   - WA* : f(x) = g(x) + p·h(x) avec p > 1
   ========================================================================== */
"use strict";
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

const BUT = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 0];   // 0 = case vide
const LIMITE_MS = 10000;          // une recherche est arrêtée après 10 s de calcul…
const LIMITE_NOEUDS = 2000000;    // … ou 2 millions de nœuds générés (mémoire)

/* ====================== état ====================== */
let depart = BUT.slice();         // configuration de départ (tableau de 16 cases)
let affiche = BUT.slice();        // configuration affichée sur le plateau
let choix = { algo: "astar", heur: "h2", file: "tas" };
let res = null;                   // résultat de la dernière recherche
let run = null;                   // recherche en cours
let rejeu = null;                 // animation de la solution

/* ====================== utilitaires ====================== */
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const valeurP = () => $("#p").value / 10;
function fmtGrand(x) { return Math.round(x).toLocaleString("fr-FR"); }
function fmtTemps(ms) {
  if (ms == null) return "—";
  if (ms < 1) return (ms * 1000).toFixed(0) + " µs";
  if (ms < 1000) return ms.toFixed(1) + " ms";
  return (ms / 1000).toFixed(2) + " s";
}
function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("visible"); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("visible"), 2600); }
const nomMethode = (c) => (c.algo === "astar" ? "A*" : `WA* (p = ${c.p})`);
const nomHeur = (h) => (h === "h1" ? "Tuiles mal placées" : "Manhattan");
const nomFile = (f) => (f === "tas" ? "Tas binaire" : "Liste naïve");

/* ====================== heuristiques ====================== */
// MD[v][pos] = distance de Manhattan de la tuile v placée en pos jusqu'à sa place finale (v−1)
const MD = Array.from({ length: 16 }, (_, v) => Array.from({ length: 16 }, (_, pos) =>
  v === 0 ? 0 : Math.abs((pos >> 2) - ((v - 1) >> 2)) + Math.abs((pos & 3) - ((v - 1) & 3))));

// h1 : nombre de tuiles mal placées (la case vide ne compte pas)
function h1(t) { let s = 0; for (let i = 0; i < 16; i++) if (t[i] !== 0 && t[i] !== i + 1) s++; return s; }
// h2 : somme des distances de Manhattan des tuiles à leur place finale
function h2(t) { let s = 0; for (let i = 0; i < 16; i++) s += MD[t[i]][i]; return s; }

// variation de h quand la tuile v passe de la case a à la case b (calcul incrémental)
const deltaH = {
  h1: (v, a, b) => (b === v - 1 ? 0 : 1) - (a === v - 1 ? 0 : 1),
  h2: (v, a, b) => MD[v][b] - MD[v][a],
};

// voisins de la case vide : haut, bas, gauche, droite
const VOISINS = Array.from({ length: 16 }, (_, i) => {
  const v = [];
  if (i >= 4) v.push(i - 4);
  if (i < 12) v.push(i + 4);
  if (i & 3) v.push(i - 1);
  if ((i & 3) < 3) v.push(i + 1);
  return v;
});

/* ==========================================================================
   FILES DE PRIORITÉ
   On range des numéros de nœuds ; la priorité est f, puis h en cas d'égalité.
   ========================================================================== */
// Tas binaire (min-tas) : insertion et extraction en O(log n)
class Tas {
  constructor(F, H) { this.t = []; this.F = F; this.H = H; }
  get taille() { return this.t.length; }
  avant(a, b) { return this.F[a] < this.F[b] || (this.F[a] === this.F[b] && this.H[a] < this.H[b]); }
  inserer(x) {                                   // on monte le nouvel élément
    const t = this.t; let i = t.length; t.push(x);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!this.avant(x, t[p])) break;
      t[i] = t[p]; i = p;
    }
    t[i] = x;
  }
  extraire() {                                   // on retire la racine, le dernier descend
    const t = this.t, min = t[0], x = t.pop(), n = t.length;
    if (n > 0) {
      let i = 0;
      while (true) {
        let f = 2 * i + 1;
        if (f >= n) break;
        if (f + 1 < n && this.avant(t[f + 1], t[f])) f++;
        if (!this.avant(t[f], x)) break;
        t[i] = t[f]; i = f;
      }
      t[i] = x;
    }
    return min;
  }
}

// Liste naïve (version de départ) : insertion O(1), extraction O(n) par parcours
class ListeNaive {
  constructor(F, H) { this.t = []; this.F = F; this.H = H; }
  get taille() { return this.t.length; }
  inserer(x) { this.t.push(x); }
  extraire() {
    const t = this.t, F = this.F, H = this.H;
    let k = 0;
    for (let i = 1; i < t.length; i++)
      if (F[t[i]] < F[t[k]] || (F[t[i]] === F[t[k]] && H[t[i]] < H[t[k]])) k = i;
    const min = t[k];
    t[k] = t[t.length - 1]; t.pop();
    return min;
  }
}

/* ==========================================================================
   A* / WA*   (A* = WA* avec p = 1)
   Chaque nœud x garde : l'état, g(x) = nombre de coups depuis le départ,
   h(x), f(x) = g(x) + p·h(x), son père et la position de la case vide.
   On développe toujours le nœud de plus petit f. Un état déjà atteint avec
   un g plus petit ou égal n'est pas remis dans la file.
   La recherche est « reprenable » : avancer(k) développe au plus k nœuds.
   ========================================================================== */
function creerRecherche(t0, heur, p, typeFile) {
  const etats = [], G = [], H = [], F = [], PERE = [], VIDE = [];
  const meilleurG = new Map();                       // état → plus petit g connu
  const file = typeFile === "tas" ? new Tas(F, H) : new ListeNaive(F, H);
  const dh = deltaH[heur];
  const r = { explores: 0, generes: 1, frontMax: 1, fini: false, but: -1 };

  const s0 = String.fromCharCode(...t0);
  etats.push(s0); G.push(0); H.push(heur === "h1" ? h1(t0) : h2(t0)); F.push(p * H[0]); PERE.push(-1); VIDE.push(t0.indexOf(0));
  meilleurG.set(s0, 0); file.inserer(0);

  r.avancer = function (max) {
    let k = 0;
    while (k < max) {
      if (file.taille === 0) { r.fini = true; return k; }       // impossible si la configuration est résoluble
      const x = file.extraire();
      if (G[x] > meilleurG.get(etats[x])) continue;           // entrée périmée : meilleur chemin déjà trouvé
      k++; r.explores++;
      if (H[x] === 0) { r.fini = true; r.but = x; return k; } // h = 0 seulement pour l'état final
      const s = etats[x], v0 = VIDE[x], g = G[x] + 1;
      for (const b of VOISINS[v0]) {                           // la tuile en b glisse dans la case vide v0
        if (PERE[x] >= 0 && b === VIDE[PERE[x]]) continue;     // inutile de revenir à l'état père
        const v = s.charCodeAt(b);
        const i = Math.min(v0, b), j = Math.max(v0, b);
        const ns = s.slice(0, i) + s[j] + s.slice(i + 1, j) + s[i] + s.slice(j + 1);
        const connu = meilleurG.get(ns);
        if (connu !== undefined && connu <= g) continue;
        meilleurG.set(ns, g);
        const h = H[x] + dh(v, b, v0);
        const id = etats.length;
        etats.push(ns); G.push(g); H.push(h); F.push(g + p * h); PERE.push(x); VIDE.push(b);
        file.inserer(id);
        r.generes++;
      }
      if (file.taille > r.frontMax) r.frontMax = file.taille;
    }
    return k;
  };

  // chemin solution : suite des états, du départ à l'état final
  r.chemin = function () {
    const c = [];
    for (let x = r.but; x >= 0; x = PERE[x]) c.push(Array.from(etats[x], (ch) => ch.charCodeAt(0)));
    return c.reverse();
  };
  return r;
}

// exécution par tranches (la page reste réactive), arrêtée par les limites
async function executer(t0, cfg, etat, progres) {
  const r = creerRecherche(t0, cfg.heur, cfg.p, cfg.file);
  let temps = 0;
  while (!r.fini && !(etat && etat.stop) && temps < LIMITE_MS && r.generes < LIMITE_NOEUDS) {
    const d = performance.now();
    do r.avancer(500); while (!r.fini && r.generes < LIMITE_NOEUDS && performance.now() - d < 40);
    temps += performance.now() - d;
    if (progres) progres(r, temps);
    await pause(0);
  }
  return {
    phase: r.but >= 0 ? "fini" : etat && etat.stop ? "arrete" : "limite",
    explores: r.explores, generes: r.generes, frontMax: r.frontMax, temps,
    chemin: r.but >= 0 ? r.chemin() : null,
  };
}

/* ====================== configuration ====================== */
function resoluble(t) {
  // 4×4 : résoluble si (nombre d'inversions + ligne de la case vide, comptée depuis 0 en haut) est impair
  let inv = 0;
  const v = t.filter((x) => x !== 0);
  for (let i = 0; i < 15; i++) for (let j = i + 1; j < 15; j++) if (v[i] > v[j]) inv++;
  return (inv + (t.indexOf(0) >> 2)) % 2 === 1;
}
function melanger(k) {
  // marche aléatoire depuis l'état final : la configuration obtenue est toujours résoluble
  let t = BUT.slice(), vide = 15, prec = -1;
  for (let n = 0; n < k; n++) {
    const choix = VOISINS[vide].filter((b) => b !== prec);
    const b = choix[Math.floor(Math.random() * choix.length)];
    t[vide] = t[b]; t[b] = 0; prec = vide; vide = b;
  }
  return t;
}
function nouveauDepart(t) {
  arreterTout();
  depart = t.slice(); affiche = t.slice(); res = null;
  $("#saisie").value = depart.join(" ");
  $("#statH1").textContent = h1(depart);
  $("#statH2").textContent = h2(depart);
  $("#legendePlateau").textContent = "Configuration de départ";
  rendrePlateau(); rendreCartes();
}

/* ====================== plateau ====================== */
const plateau = $("#plateau");
function creerTuiles(el) {
  for (let v = 1; v <= 15; v++) { const d = document.createElement("div"); d.className = "tuile"; d.dataset.v = v; d.textContent = v; el.appendChild(d); }
}
function placer(el, t, pad, gap) {
  el.querySelectorAll(".tuile").forEach((d) => {
    const pos = t.indexOf(+d.dataset.v);
    d.style.left = `calc(${pad}px + ${pos & 3} * (100% - ${2 * pad}px) / 4 + ${gap}px)`;
    d.style.top = `calc(${pad}px + ${pos >> 2} * (100% - ${2 * pad}px) / 4 + ${gap}px)`;
    d.classList.toggle("bien", pos === +d.dataset.v - 1);
  });
}
function rendrePlateau() { placer(plateau, affiche, 8, 3); }
creerTuiles(plateau); creerTuiles($("#plateauBut")); placer($("#plateauBut"), BUT, 4, 2);

plateau.addEventListener("click", (e) => {
  const d = e.target.closest(".tuile");
  if (!d || run) return;
  const t = affiche.slice(), b = t.indexOf(+d.dataset.v), vide = t.indexOf(0);
  if (!VOISINS[vide].includes(b)) return;
  t[vide] = t[b]; t[b] = 0;
  nouveauDepart(t);
});

/* ====================== résolution ====================== */
function cfgCourante() { return { algo: choix.algo, heur: choix.heur, file: choix.file, p: choix.algo === "astar" ? 1 : valeurP() }; }
function occupe(b) {
  ["#btnResoudre", "#btnBench", "#btnMelanger", "#btnBut"].forEach((s) => ($(s).disabled = b));
  $("#saisie").disabled = b;
  $("#controle").hidden = !b;
  plateau.classList.toggle("verrou", b);
}
function arreterTout() { if (run) run.stop = true; arreterRejeu(); }

async function resoudre() {
  if (run) return;
  arreterRejeu(); affiche = depart.slice(); rendrePlateau();
  const cfg = cfgCourante();
  const etat = (run = { stop: false });
  occupe(true);
  res = { cfg, phase: "recherche", explores: 0, generes: 0, frontMax: 0, temps: 0 };
  rendreCartes();
  const r = await executer(depart, cfg, etat, (x, t) => {
    Object.assign(res, { explores: x.explores, generes: x.generes, frontMax: x.frontMax, temps: t });
    rendreCartes();
  });
  run = null; occupe(false);
  res = { cfg, ...r };
  rendreCartes();
  if (r.phase === "fini") lancerRejeu(true);
}

/* ====================== animation de la solution ====================== */
const coupsParSeconde = () => +$("#vitesse").value;
$("#vitesse").addEventListener("input", () => { $("#valVitesse").textContent = coupsParSeconde() + " coups/s"; });

function lancerRejeu(depuisDebut) {
  if (!res || !res.chemin) return;
  arreterRejeu();
  const etat = (rejeu = { stop: false, i: depuisDebut || !rejeu ? 0 : 0 });
  (async () => {
    etat.i = 0; affiche = res.chemin[0].slice(); rendrePlateau(); rendreCartes();
    await pause(400);
    while (!etat.stop && etat.i < res.chemin.length - 1) {
      const dur = 1000 / coupsParSeconde();
      plateau.style.setProperty("--dur", Math.min(dur * 0.8, 300) + "ms");
      etat.i++;
      affiche = res.chemin[etat.i].slice();
      rendrePlateau(); rendreCartes();
      $("#legendePlateau").textContent = `Coup ${etat.i} / ${res.chemin.length - 1}`;
      await pause(dur);
    }
    if (!etat.stop) { rejeu = null; rendreCartes(); }
  })();
}
function arreterRejeu() { if (rejeu) { rejeu.stop = true; rejeu = null; } }

function fleches(c) {
  // déplacement de la case vide entre deux états successifs
  const out = [];
  for (let k = 1; k < c.length; k++) {
    const d = c[k].indexOf(0) - c[k - 1].indexOf(0);
    out.push(d === -4 ? "↑" : d === 4 ? "↓" : d === -1 ? "←" : "→");
  }
  return out;
}

/* ====================== cartes de résultat ====================== */
function rendreCartes() {
  const cR = $("#carteRes"), cS = $("#carteSol");
  if (!res) {
    cR.innerHTML = `<header><h3><span class="puce bf"></span>Recherche</h3><span class="cplx">${nomMethode(cfgCourante())}</span></header>
      <p class="attente">Choisissez la méthode puis cliquez sur « Résoudre ».</p>`;
    cS.innerHTML = `<header><h3><span class="puce hk"></span>Solution</h3></header><p class="attente">Pas encore de solution.</p>`;
    return;
  }
  const c = res.cfg, fini = res.phase === "fini";
  let h = `<header><h3><span class="puce bf"></span>${nomMethode(c)}</h3><span class="cplx">${nomHeur(c.heur)} · ${nomFile(c.file)}</span></header>`;
  h += `<div class="cout">${fini ? res.chemin.length - 1 : "—"}<small>${fini ? (c.algo === "astar" ? "coups (solution optimale)" : "coups (pas forcément optimale)") : res.phase === "recherche" ? "recherche en cours…" : "pas de solution trouvée"}</small></div><dl>`;
  h += `<div><dt>Nœuds explorés</dt><dd>${fmtGrand(res.explores)}</dd></div>`;
  h += `<div><dt>Frontière max</dt><dd>${fmtGrand(res.frontMax)}</dd></div>`;
  h += `<div><dt>Nœuds générés</dt><dd>${fmtGrand(res.generes)}</dd></div>`;
  h += `<div><dt>Temps de calcul</dt><dd>${fmtTemps(res.temps)}</dd></div></dl>`;
  if (res.phase === "limite")
    h += `<p class="alerte"><b>Limite atteinte.</b> Recherche arrêtée après ${res.temps >= LIMITE_MS ? "10 s" : "2 millions de nœuds"}. Essayez la distance de Manhattan, le tas, ou WA* avec p > 1.</p>`;
  if (res.phase === "arrete") h += `<p class="attente">Recherche arrêtée avant la fin.</p>`;
  cR.innerHTML = h;

  let s = `<header><h3><span class="puce hk"></span>Solution</h3><span class="cplx">déplacements de la case vide</span></header>`;
  if (!fini) s += `<p class="attente">${res.phase === "recherche" ? "Recherche en cours…" : "Pas de solution à afficher."}</p>`;
  else if (res.chemin.length === 1) s += `<p class="attente">La configuration est déjà l'état final.</p>`;
  else {
    const i = rejeu ? rejeu.i : null;
    s += `<div class="coups">${fleches(res.chemin).map((f, k) => `<span class="${i === k + 1 ? "ici" : ""}">${f}</span>`).join(" ")}</div>`;
    s += `<div class="rejeu"><button class="btn" id="btnRejouer">▶ Rejouer</button><button class="btn" id="btnDepart">⏮ Départ</button>
      <span>${i !== null ? `coup ${i} / ${res.chemin.length - 1}` : `${res.chemin.length - 1} coups`}</span></div>`;
  }
  cS.innerHTML = s;
  const bR = $("#btnRejouer"), bD = $("#btnDepart");
  if (bR) bR.onclick = () => lancerRejeu(true);
  if (bD) bD.onclick = () => { arreterRejeu(); affiche = depart.slice(); rendrePlateau(); $("#legendePlateau").textContent = "Configuration de départ"; rendreCartes(); };
}

/* ====================== comparaison des méthodes ====================== */
const METHODES = [
  { groupe: "A* : effet de la file de priorité et de l'heuristique" },
  { algo: "astar", heur: "h1", file: "liste", p: 1 },
  { algo: "astar", heur: "h1", file: "tas", p: 1 },
  { algo: "astar", heur: "h2", file: "liste", p: 1 },
  { algo: "astar", heur: "h2", file: "tas", p: 1 },
  { groupe: "WA* : effet du poids p (Manhattan, tas)" },
  { algo: "wastar", heur: "h2", file: "tas", p: 1.2 },
  { algo: "wastar", heur: "h2", file: "tas", p: 1.5 },
  { algo: "wastar", heur: "h2", file: "tas", p: 2 },
  { algo: "wastar", heur: "h2", file: "tas", p: 3 },
  { algo: "wastar", heur: "h2", file: "tas", p: 5 },
];

async function comparer() {
  if (run) return;
  arreterRejeu();
  const etat = (run = { stop: false });
  occupe(true);
  const tbody = $("#tabBench tbody"); tbody.innerHTML = "";
  const lignes = [];
  for (const m of METHODES) {
    if (etat.stop) break;
    if (m.groupe) { tbody.insertAdjacentHTML("beforeend", `<tr class="groupe"><td colspan="7">${m.groupe}</td></tr>`); continue; }
    $("#benchEtat").textContent = `En cours : ${nomMethode(m)}, ${nomHeur(m.heur)}, ${nomFile(m.file)}…`;
    await pause(30);
    const r = await executer(depart, m, etat);
    const tr = document.createElement("tr"); tr.className = "nouveau";
    tbody.appendChild(tr);
    lignes.push({ m, r, tr });
    remplirTableau(lignes);
  }
  run = null; occupe(false);
  $("#benchEtat").textContent = etat.stop ? "Comparaison arrêtée."
    : "Terminé. Vert : solution optimale (même longueur que A*). Rouge : solution plus longue. La barre compare le nombre de nœuds explorés (échelle logarithmique).";
}

function remplirTableau(lignes) {
  const optimale = Math.min(...lignes.filter((l) => l.m.algo === "astar" && l.r.phase === "fini").map((l) => l.r.chemin.length - 1));
  const maxLog = Math.log10(Math.max(...lignes.map((l) => l.r.explores), 10));
  for (const { m, r, tr } of lignes) {
    const fini = r.phase === "fini", lg = fini ? r.chemin.length - 1 : null;
    const cls = !fini ? "na" : !isFinite(optimale) ? "" : lg === optimale ? "meilleur" : "pire";
    const larg = Math.max(2, 70 * Math.log10(Math.max(r.explores, 1)) / maxLog);
    tr.innerHTML = `<td>${nomMethode(m)}</td><td>${nomHeur(m.heur)}</td><td>${nomFile(m.file)}</td>`
      + `<td class="${cls}">${fini ? lg + (isFinite(optimale) && lg > optimale ? ` (+${lg - optimale})` : "") : r.phase === "limite" ? "limite atteinte" : "—"}</td>`
      + `<td><span class="barre-cell"><i style="width:${larg}px"></i>${fini ? "" : "> "}${fmtGrand(r.explores)}</span></td>`
      + `<td>${fmtGrand(r.frontMax)}</td><td>${fini ? "" : "> "}${fmtTemps(r.temps)}</td>`;
  }
}

/* ====================== branchements ====================== */
function majFormule() {
  $("#blocP").hidden = choix.algo !== "wastar";
  $("#valP").textContent = "p = " + valeurP().toFixed(1);
  $("#formule").textContent = choix.algo === "astar" ? "f(x) = g(x) + h(x)" : `f(x) = g(x) + ${valeurP().toFixed(1)} · h(x)`;
  if (!res && !run) rendreCartes();
}
$$(".bascule[data-choix]").forEach((grp) => grp.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
  if (run) return;
  choix[grp.dataset.choix] = b.dataset.val;
  grp.querySelectorAll("button").forEach((x) => x.classList.toggle("actif", x === b));
  majFormule();
})));
$("#p").addEventListener("input", majFormule);
$("#nbCoups").addEventListener("input", () => { $("#valCoups").textContent = $("#nbCoups").value + " coups"; });
$("#btnMelanger").addEventListener("click", () => {
  let t; do t = melanger(+$("#nbCoups").value); while (h1(t) === 0);
  nouveauDepart(t);
});
$("#btnBut").addEventListener("click", () => nouveauDepart(BUT));
$("#saisie").addEventListener("change", () => {
  const t = $("#saisie").value.trim().split(/[\s,;]+/).map(Number);
  const ok = t.length === 16 && [...t].sort((a, b) => a - b).every((v, i) => v === i);
  if (!ok) { toast("Il faut les 16 nombres de 0 à 15, chacun une fois (0 = case vide)"); $("#saisie").value = depart.join(" "); return; }
  if (!resoluble(t)) { toast("Cette configuration n'est pas résoluble (parité)"); $("#saisie").value = depart.join(" "); return; }
  nouveauDepart(t);
});
$("#btnResoudre").addEventListener("click", resoudre);
$("#btnBench").addEventListener("click", comparer);
$("#btnStop").addEventListener("click", () => { if (run) run.stop = true; });
$$(".onglet").forEach((b) => b.addEventListener("click", () => {
  $$(".onglet").forEach((o) => o.classList.toggle("actif", o === b));
  $$(".vue").forEach((v) => v.classList.toggle("actif", v.id === "vue-" + b.dataset.onglet));
}));

$("#valCoups").textContent = $("#nbCoups").value + " coups";
$("#valVitesse").textContent = coupsParSeconde() + " coups/s";
majFormule();
nouveauDepart(melanger(+$("#nbCoups").value));
