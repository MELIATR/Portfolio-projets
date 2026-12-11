/* ==========================================================================
   TP2 TPRO (TD3 – Exercice 6) : Problème du Voyageur de Commerce (PVC)
   Méthode exacte par énumération (O(n!)) contre Bellman-Held-Karp (O(n²·2ⁿ))
   ========================================================================== */
"use strict";
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);

const COUL = { ambre: "#ffb547", or: "#ffd98a", violet: "#8e7bff", corail: "#ff5c7a", texte: "#eeeaff", doux: "#9a95c8", encre: "#0d0f24" };
const MONDE = { L: 100, H: 60 };   // coordonnées « monde » : le poids par défaut = distance dans ce repère
const MAX_VILLES = 15;             // limite de l'interface (Held-Karp reste instantané)
const LIMITE_MS = 10000;           // la force brute est arrêtée après 10 s de calcul

/* ====================== état ====================== */
let villes = [];          // [{x, y}] en coordonnées monde
let W = [];               // matrice des poids (symétrique)
let manuel = [];          // manuel[i][j] = true si le poids a été saisi à la main
let mode = "ajout";       // "ajout" | "poids"
let res = { bf: null, hk: null };
let affiche = null;       // "bf" | "hk" : tournée affichée
let essai = null;         // cycle en cours de test pendant l'animation
let run = null;           // exécution en cours de la force brute
let survolArete = null, survolVille = -1, areteEditee = null;
let glisse = null, ignorerClic = false;
let etiquettes = [];      // poids affichés : [{i, j, x, y, w, h}]

const scene = $("#scene"), canevas = $("#canevas"), ctx = canevas.getContext("2d");
let L = 0, H = 0, ech = 1, ox = 0, oy = 0;

/* ====================== utilitaires ====================== */
const nom = (k) => String.fromCharCode(65 + k);
const fmtTour = (c) => (c ? Array.from(c).concat(0).map(nom).join(" → ") : "—");
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const image = () => new Promise(requestAnimationFrame);
function fact(n) { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; }
function fmtGrand(x) { return x >= 1e9 ? x.toExponential(2).replace("e+", "·10^") : Math.round(x).toLocaleString("fr-FR"); }
function fmtTemps(ms) {
  if (ms == null) return "—";
  if (ms < 1) return (ms * 1000).toFixed(1) + " µs";
  if (ms < 1000) return ms.toFixed(2) + " ms";
  return (ms / 1000).toFixed(2) + " s";
}
function fmtDuree(ms) {           // pour les estimations (très grandes durées)
  const s = ms / 1000;
  if (s < 60) return s.toFixed(1) + " s";
  if (s < 3600) return (s / 60).toFixed(1) + " min";
  if (s < 86400) return (s / 3600).toFixed(1) + " h";
  if (s < 365 * 86400) return (s / 86400).toFixed(1) + " jours";
  return fmtGrand(s / (365 * 86400)) + " ans";
}
function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("visible"); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("visible"), 2600); }

/* ==========================================================================
   ALGORITHME 1 : méthode exacte par énumération — O(n!)
   On part de la ville 0 (A) et on parcourt l'arbre des chemins partiels :
   les fils d'un nœud sont les villes pas encore visitées. Les feuilles sont
   les (n−1)! cycles hamiltoniens ; on calcule le coût de chacun (retour à A
   compris) et on garde le minimum.
   Le parcours est fait en profondeur avec une pile explicite : mémoire O(n),
   et on peut l'interrompre puis le reprendre (animation, arrêt après 10 s).
   (Un parcours en largeur garderait toute une génération de l'arbre dans la
   file, soit jusqu'à (n−1)! chemins en mémoire : impossible au-delà de n ≈ 11.)
   ========================================================================== */
function enumerateur(W) {
  const n = W.length;
  const chemin = new Int32Array(n), prochain = new Int32Array(n + 1);
  const vu = new Uint8Array(n), coutPref = new Float64Array(n + 1);
  vu[0] = 1; prochain[1] = 1;
  let d = 1;                          // nombre de villes déjà placées dans le chemin
  const en = { examines: 0, meilleur: Infinity, cycle: null, dernier: null, fini: false };

  // examine au plus `max` cycles ; si trace, garde le dernier cycle testé (animation)
  en.avancer = function (max, trace) {
    let k = 0;
    while (k < max) {
      if (d === n) {                                    // feuille : cycle hamiltonien complet
        const total = coutPref[n] + W[chemin[n - 1]][0];
        en.examines++; k++;
        if (total < en.meilleur) { en.meilleur = total; en.cycle = Array.from(chemin); }
        if (trace) en.dernier = Array.from(chemin);
        d--; vu[chemin[d]] = 0;                         // retour arrière
        continue;
      }
      let v = prochain[d];
      while (v < n && vu[v]) v++;                       // prochain fils non visité
      if (v >= n) {                                     // tous les fils de ce nœud ont été vus
        if (d === 1) { en.fini = true; break; }
        d--; vu[chemin[d]] = 0;
        continue;
      }
      prochain[d] = v + 1;
      chemin[d] = v; vu[v] = 1;
      coutPref[d + 1] = coutPref[d] + W[chemin[d - 1]][v];
      d++;
      if (d < n) prochain[d] = 1;
    }
    return k;
  };
  return en;
}

// calcul à pleine vitesse, par tranches pour garder la page réactive ;
// renvoie le temps de calcul pur (ms), arrêté à limiteMs
async function calculRapide(en, limiteMs, etat) {
  let acc = 0;
  while (!en.fini && acc < limiteMs && !(etat && etat.stop)) {
    const t0 = performance.now();
    do en.avancer(20000, false); while (!en.fini && performance.now() - t0 < 40);
    acc += performance.now() - t0;
    if (etat && etat.progres) etat.progres(acc);
    await pause(0);
  }
  return acc;
}

/* ==========================================================================
   ALGORITHME 2 : Bellman-Held-Karp (programmation dynamique) — O(n²·2ⁿ)
   C(S, j) = coût minimal pour partir de 0, visiter exactement S et finir en j.
     Initialisation : C({0, j}, j) = d(0, j)                     pour j ≠ 0
     Récurrence     : C(S, j) = min_{i∈S, i≠j} [ C(S−{j}, i) + d(i, j) ]
     Solution       : min_{j≠0} [ C({0..n−1}, j) + d(j, 0) ]
   Les ensembles S sont codés par des masques de bits (bit k = ville k).
   ========================================================================== */
function heldKarp(W) {
  const n = W.length, N = 1 << n;
  const C = new Float64Array(N * n).fill(Infinity);   // C[S*n + j]
  const P = new Int8Array(N * n).fill(-1);            // prédécesseur de j dans S
  const taille = new Uint8Array(N);                   // |S| pour chaque masque
  for (let m = 1; m < N; m++) taille[m] = taille[m >> 1] + (m & 1);
  let operations = 0;

  for (let j = 1; j < n; j++) { C[(1 | (1 << j)) * n + j] = W[0][j]; P[(1 | (1 << j)) * n + j] = 0; }

  for (let t = 3; t <= n; t++)                               // boucle 1 : taille de S, de 3 à n
    for (let S = 1; S < N; S += 2) {                         // boucle 2 : sous-ensembles contenant 0
      if (taille[S] !== t) continue;
      for (let j = 1; j < n; j++) {                          // boucle 3 : ville d'arrivée j ∈ S
        if (!((S >> j) & 1)) continue;
        const prec = S ^ (1 << j);                           // S − {j}
        let best = Infinity, arg = -1;
        for (let i = 1; i < n; i++) {                        // boucle 4 : ville précédente i ∈ S, i ≠ j
          if (i === j || !((prec >> i) & 1)) continue;
          operations++;
          const v = C[prec * n + i] + W[i][j];
          if (v < best) { best = v; arg = i; }
        }
        C[S * n + j] = best; P[S * n + j] = arg;
      }
    }

  const plein = N - 1;
  let cout = Infinity, fin = -1;
  for (let j = 1; j < n; j++) {
    const v = C[plein * n + j] + W[j][0];
    if (v < cout) { cout = v; fin = j; }
  }
  // reconstruction du cycle en remontant les prédécesseurs
  const cycle = [];
  let S = plein, j = fin;
  while (j > 0) { cycle.push(j); const i = P[S * n + j]; S ^= 1 << j; j = i; }
  cycle.push(0);
  return { cout, cycle: cycle.reverse(), operations };
}

// répète la mesure quand elle est trop courte pour être précise
function mesurer(f) {
  let k = 0, r;
  const t0 = performance.now();
  do { r = f(); k++; } while (performance.now() - t0 < 20 && k < 2000);
  return { r, temps: (performance.now() - t0) / k };
}

/* ====================== dessin ====================== */
function redimensionner() {
  const r = scene.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  L = r.width; H = r.height;
  canevas.width = L * dpr; canevas.height = H * dpr;
  canevas.style.width = L + "px"; canevas.style.height = H + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ech = Math.min((L - 80) / MONDE.L, (H - 90) / MONDE.H);
  ox = (L - MONDE.L * ech) / 2; oy = (H - MONDE.H * ech) / 2 - 6;
  dessiner();
}
new ResizeObserver(redimensionner).observe(scene);
const versEcran = (p) => ({ x: ox + p.x * ech, y: oy + p.y * ech });
const versMonde = (x, y) => ({ x: (x - ox) / ech, y: (y - oy) / ech });
const cle = (i, j) => (i < j ? i * 64 + j : j * 64 + i);

function aretesDuCycle(c) {
  const s = new Set();
  if (c) for (let k = 0; k < c.length; k++) s.add(cle(c[k], c[(k + 1) % c.length]));
  return s;
}

function tracerCycle(cycle, couleur, largeur, pointille, lueur) {
  if (!cycle || cycle.length < 2) return;
  ctx.save();
  ctx.strokeStyle = couleur; ctx.lineWidth = largeur; ctx.setLineDash(pointille ? [6, 6] : []);
  if (lueur) { ctx.shadowColor = couleur; ctx.shadowBlur = 14; }
  ctx.beginPath();
  Array.from(cycle).concat(0).forEach((k, idx) => { const p = versEcran(villes[k]); idx ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y); });
  ctx.stroke();
  ctx.restore();
}

// Place les poids sans qu'ils se chevauchent : d'abord l'arête survolée, puis
// celles de la tournée, puis celles de la ville survolée, puis les autres.
// Si le milieu de l'arête est occupé, on essaie un peu plus loin sur l'arête ;
// sinon le poids n'est pas affiché (il reste visible au survol et dans la matrice).
function placerEtiquettes(P, tourCles) {
  const n = villes.length, ordre = [], vus = new Set();
  const ajouter = (i, j, force) => { const k = cle(i, j); if (!vus.has(k)) { vus.add(k); ordre.push({ i: Math.min(i, j), j: Math.max(i, j), force }); } };
  if (survolArete) ajouter(survolArete.i, survolArete.j, true);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (tourCles.has(cle(i, j))) ajouter(i, j, false);
  if (survolVille >= 0) for (let j = 0; j < n; j++) if (j !== survolVille) ajouter(survolVille, j, false);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) ajouter(i, j, false);

  ctx.font = "600 11px 'JetBrains Mono', monospace";
  const places = [];
  const libre = (x, y, w, h) =>
    places.every((r) => Math.abs(r.x - x) > (r.w + w) / 2 + 2 || Math.abs(r.y - y) > (r.h + h) / 2 + 2) &&
    P.every((p) => Math.abs(p.x - x) > w / 2 + 15 || Math.abs(p.y - y) > h / 2 + 15);
  for (const e of ordre) {
    const a = P[e.i], b = P[e.j], w = ctx.measureText(String(W[e.i][e.j])).width + 10, h = 18;
    let pos = null;
    for (const t of [0.5, 0.4, 0.6, 0.32, 0.68]) {
      const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
      if (libre(x, y, w, h)) { pos = { x, y }; break; }
    }
    if (!pos && e.force) pos = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    if (pos) places.push({ ...e, x: pos.x, y: pos.y, w, h });
  }
  return places;
}

function dessiner() {
  ctx.clearRect(0, 0, L, H);
  const n = villes.length, P = villes.map(versEcran);
  const r = affiche && res[affiche];
  const tourCles = aretesDuCycle(r && r.cycle);
  const coulTour = affiche === "hk" ? COUL.violet : COUL.ambre;

  // arêtes du graphe complet
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    const sv = survolArete && survolArete.i === i && survolArete.j === j;
    const deVille = survolVille === i || survolVille === j;
    ctx.strokeStyle = sv ? COUL.ambre : deVille ? "rgba(255,217,138,0.45)" : "rgba(140,130,220,0.20)";
    ctx.lineWidth = sv ? 2.5 : deVille ? 1.5 : 1;
    ctx.beginPath(); ctx.moveTo(P[i].x, P[i].y); ctx.lineTo(P[j].x, P[j].y); ctx.stroke();
  }

  // cycle testé (animation) puis meilleur cycle
  if (essai) tracerCycle(essai, COUL.corail, 1.6, true, false);
  if (r && r.cycle) tracerCycle(r.cycle, coulTour, 3.5, false, true);

  // poids des arêtes
  etiquettes = n >= 2 ? placerEtiquettes(P, tourCles) : [];
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineWidth = 1;
  for (const e of etiquettes) {
    const sv = survolArete && survolArete.i === e.i && survolArete.j === e.j;
    const tour = tourCles.has(cle(e.i, e.j));
    ctx.fillStyle = sv ? "rgba(255,181,71,0.25)" : "rgba(13,15,36,0.9)";
    ctx.strokeStyle = sv ? COUL.ambre : tour ? coulTour : "rgba(140,130,220,0.30)";
    ctx.beginPath(); ctx.roundRect(e.x - e.w / 2, e.y - e.h / 2, e.w, e.h, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = sv ? COUL.or : tour ? COUL.texte : manuel[e.i][e.j] ? COUL.ambre : COUL.doux;
    ctx.fillText(String(W[e.i][e.j]), e.x, e.y + 0.5);
  }

  // villes
  ctx.font = "700 13px Sora, sans-serif";
  P.forEach((p, k) => {
    const depart = k === 0, sv = k === survolVille;
    ctx.save();
    ctx.shadowColor = depart ? COUL.ambre : COUL.violet; ctx.shadowBlur = sv ? 18 : 10;
    ctx.beginPath(); ctx.arc(p.x, p.y, 15, 0, Math.PI * 2);
    ctx.fillStyle = depart ? COUL.ambre : COUL.encre; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = depart || sv ? COUL.or : "#b8adff"; ctx.stroke();
    ctx.restore();
    ctx.fillStyle = depart ? "#1c1000" : COUL.texte;
    ctx.fillText(nom(k), p.x, p.y + 0.5);
  });
}

/* ====================== modèle du graphe ====================== */
function poidsDefaut(a, b) { return Math.max(1, Math.round(Math.hypot(a.x - b.x, a.y - b.y))); }

// le graphe a changé : les résultats ne sont plus valables
function invaliderResultats() {
  arreterRun();
  res = { bf: null, hk: null }; affiche = null; essai = null;
  rendreCartes();
}
function grapheModifie() {
  invaliderResultats();
  const n = villes.length;
  $("#statN").textContent = n;
  $("#statCycles").textContent = n >= 3 ? fmtGrand(fact(n - 1)) : 0;
  $("#statHK").textContent = n >= 3 ? fmtGrand(n * n * 2 ** n) : 0;
  $("#messageVide").hidden = n > 0;
  rendreMatrice(); dessiner();
}

function ajouterVille(p) {
  if (villes.length >= MAX_VILLES) { toast(`${MAX_VILLES} villes au maximum`); return; }
  villes.push(p);
  const k = villes.length - 1;
  W.forEach((ligne, i) => ligne.push(poidsDefaut(villes[i], p)));
  W.push(villes.map((v, i) => (i === k ? 0 : poidsDefaut(v, p))));
  manuel.forEach((ligne) => ligne.push(false));
  manuel.push(new Array(k + 1).fill(false));
  grapheModifie();
}

function retirerVille(k) {
  villes.splice(k, 1);
  for (const M of [W, manuel]) { M.splice(k, 1); M.forEach((l) => l.splice(k, 1)); }
  grapheModifie();
}

// après un déplacement, seuls les poids non saisis à la main suivent la distance
function majPoidsVille(k) {
  for (let j = 0; j < villes.length; j++)
    if (j !== k && !manuel[k][j]) W[k][j] = W[j][k] = poidsDefaut(villes[k], villes[j]);
}

function exempleTD() {
  // disposition en hexagone : A en haut, B C à gauche, D en bas, E F à droite
  const cx = MONDE.L / 2, cy = MONDE.H / 2, r = 24;
  villes = [-90, -150, 150, 90, 30, -30].map((a) => ({ x: cx + r * 1.5 * Math.cos(a * Math.PI / 180), y: cy + r * Math.sin(a * Math.PI / 180) }));
  W = [
    [0, 12, 10, 19, 8, 9],
    [12, 0, 3, 7, 2, 11],
    [10, 3, 0, 6, 20, 4],
    [19, 7, 6, 0, 4, 13],
    [8, 2, 20, 4, 0, 17],
    [9, 11, 4, 13, 17, 0],
  ];
  manuel = W.map((l) => l.map(() => true));   // poids imposés : ils ne suivent pas les déplacements
  grapheModifie();
  toast("Exemple du TD chargé — poids modifiables sur le graphe ou dans l'onglet Matrice");
}

function choisirMode(m) {
  mode = m;
  $$("[data-mode]").forEach((b) => b.classList.toggle("actif", b.dataset.mode === m));
  scene.classList.toggle("mode-poids", m === "poids");
  $("#aideMode").textContent = m === "ajout"
    ? "Cliquez pour ajouter une ville (A est la ville de départ). Glissez une ville pour la déplacer, clic droit pour la retirer. Le poids proposé est la distance entre les deux villes."
    : "Cliquez sur une arête (ou sur son poids) pour saisir un nouveau poids, puis Entrée. Survolez une ville pour voir tous ses poids. Vous pouvez aussi tout remplir dans l'onglet « Matrice des poids ».";
  fermerEditeur(false);
  dessiner();
}

/* ====================== interactions souris ====================== */
function villeSous(x, y) {
  for (let k = villes.length - 1; k >= 0; k--) { const p = versEcran(villes[k]); if (Math.hypot(p.x - x, p.y - y) <= 17) return k; }
  return -1;
}
function distSegment(px, py, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / l2)) : 0;
  return Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
}
function areteSous(x, y) {
  const e = etiquettes.find((r) => Math.abs(x - r.x) <= r.w / 2 && Math.abs(y - r.y) <= r.h / 2);
  if (e) return { i: e.i, j: e.j };
  let best = null, dmin = 8;
  for (let i = 0; i < villes.length; i++) for (let j = i + 1; j < villes.length; j++) {
    const d = distSegment(x, y, versEcran(villes[i]), versEcran(villes[j]));
    if (d < dmin) { dmin = d; best = { i, j }; }
  }
  return best;
}
function position(e) { const r = canevas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }

canevas.addEventListener("mousedown", (e) => {
  if (e.button !== 0 || areteEditee) return;
  const { x, y } = position(e), k = villeSous(x, y);
  if (k >= 0) glisse = { k, x0: x, y0: y, bouge: false };
});
window.addEventListener("mousemove", (e) => {
  const { x, y } = position(e);
  if (glisse) {
    if (!glisse.bouge && Math.hypot(x - glisse.x0, y - glisse.y0) < 4) return;
    if (!glisse.bouge) { glisse.bouge = true; invaliderResultats(); scene.classList.add("glisse"); }
    const p = versMonde(x, y);
    villes[glisse.k] = { x: Math.max(0, Math.min(MONDE.L, p.x)), y: Math.max(0, Math.min(MONDE.H, p.y)) };
    majPoidsVille(glisse.k);
    survolVille = glisse.k; survolArete = null;
    dessiner();
    return;
  }
  if (e.target !== canevas) return;
  survolVille = villeSous(x, y);
  survolArete = areteEditee || (mode === "poids" && survolVille < 0 ? areteSous(x, y) : null);
  scene.classList.toggle("sur-arete", !!survolArete && mode === "poids");
  scene.classList.toggle("sur-ville", survolVille >= 0);
  dessiner();
});
window.addEventListener("mouseup", () => {
  if (!glisse) return;
  if (glisse.bouge) { ignorerClic = true; scene.classList.remove("glisse"); grapheModifie(); }
  glisse = null;
});
canevas.addEventListener("mouseleave", () => { if (glisse) return; survolVille = -1; if (!areteEditee) survolArete = null; dessiner(); });
canevas.addEventListener("click", (e) => {
  if (ignorerClic) { ignorerClic = false; return; }
  const { x, y } = position(e);
  if (villeSous(x, y) >= 0) return;
  if (mode === "ajout") {
    const p = versMonde(x, y);
    if (p.x < 0 || p.y < 0 || p.x > MONDE.L || p.y > MONDE.H) return;
    ajouterVille(p);
  } else {
    const a = areteSous(x, y);
    if (a) ouvrirEditeur(a);
  }
});
canevas.addEventListener("contextmenu", (e) => {
  e.preventDefault();
  const { x, y } = position(e), k = villeSous(x, y);
  if (k >= 0) retirerVille(k);
});

/* ---- saisie d'un poids sur le graphe ---- */
const editeur = $("#editeur");
function lirePoids(txt) {
  const v = Number(String(txt).replace(",", "."));
  return String(txt).trim() !== "" && isFinite(v) && v >= 0 ? v : null;
}
function fixerPoids(i, j, v) {
  W[i][j] = W[j][i] = v;
  manuel[i][j] = manuel[j][i] = true;
}
function ouvrirEditeur(a) {
  areteEditee = a; survolArete = a;
  const e = etiquettes.find((r) => r.i === a.i && r.j === a.j);
  const p = versEcran(villes[a.i]), q = versEcran(villes[a.j]);
  editeur.style.left = (e ? e.x : (p.x + q.x) / 2) + "px";
  editeur.style.top = (e ? e.y : (p.y + q.y) / 2) + "px";
  editeur.value = W[a.i][a.j]; editeur.hidden = false;
  editeur.focus(); editeur.select();
  dessiner();
}
function fermerEditeur(valider) {
  if (!areteEditee) return;
  const a = areteEditee;
  areteEditee = null; survolArete = null; editeur.hidden = true;
  if (valider) {
    const v = lirePoids(editeur.value);
    if (v === null) toast("Poids invalide : entrez un nombre positif");
    else if (v !== W[a.i][a.j] || !manuel[a.i][a.j]) {
      fixerPoids(a.i, a.j, v);
      grapheModifie();
      toast(`d(${nom(a.i)}, ${nom(a.j)}) = ${v}`);
      return;
    }
  }
  dessiner();
}
editeur.addEventListener("keydown", (e) => { if (e.key === "Enter") fermerEditeur(true); if (e.key === "Escape") fermerEditeur(false); });
editeur.addEventListener("blur", () => fermerEditeur(true));

/* ====================== matrice des poids ====================== */
function rendreMatrice() {
  const n = villes.length, t = $("#tabMatrice");
  if (!n) { t.innerHTML = '<tr><td class="na">Ajoutez des villes sur le graphe (ou chargez l\'exemple du TD).</td></tr>'; return; }
  const r = affiche && res[affiche], tour = aretesDuCycle(r && !r.enCours ? r.cycle : null);
  let h = "<tr><th></th>" + villes.map((_, j) => `<th>${nom(j)}</th>`).join("") + "</tr>";
  for (let i = 0; i < n; i++) {
    h += `<tr><th>${nom(i)}</th>`;
    for (let j = 0; j < n; j++) {
      if (i === j) { h += '<td class="diag">—</td>'; continue; }
      const cls = [manuel[i][j] ? "manuel" : "", tour.has(cle(i, j)) ? "tour" : ""].join(" ").trim();
      h += `<td class="${cls}"><input inputmode="decimal" data-i="${i}" data-j="${j}" value="${W[i][j]}" aria-label="d(${nom(i)}, ${nom(j)})"></td>`;
    }
    h += "</tr>";
  }
  t.innerHTML = h;
}
// on ne redessine pas toute la matrice pendant la saisie, pour ne pas perdre le curseur
$("#tabMatrice").addEventListener("change", (e) => {
  const inp = e.target; if (!inp.dataset.i) return;
  const i = +inp.dataset.i, j = +inp.dataset.j, v = lirePoids(inp.value);
  if (v === null) { toast("Poids invalide : entrez un nombre positif"); inp.value = W[i][j]; return; }
  fixerPoids(i, j, v);
  const sym = $(`#tabMatrice input[data-i="${j}"][data-j="${i}"]`);
  sym.value = v;
  inp.parentElement.classList.add("manuel"); sym.parentElement.classList.add("manuel");
  $$("#tabMatrice td.tour").forEach((td) => td.classList.remove("tour"));
  invaliderResultats(); dessiner();
});
$("#tabMatrice").addEventListener("keydown", (e) => {   // Entrée : case suivante
  if (e.key !== "Enter" || !e.target.dataset.i) return;
  const tous = [...$$("#tabMatrice input")], k = tous.indexOf(e.target);
  e.target.blur();
  if (tous[k + 1]) { tous[k + 1].focus(); tous[k + 1].select(); }
});
$("#btnPoidsDistances").addEventListener("click", () => {
  for (let i = 0; i < villes.length; i++) for (let j = 0; j < villes.length; j++) {
    manuel[i][j] = false;
    W[i][j] = i === j ? 0 : poidsDefaut(villes[i], villes[j]);
  }
  grapheModifie();
  toast("Tous les poids valent de nouveau la distance entre les villes");
});

/* ====================== vitesse de l'animation ====================== */
// curseur 1..100 → de ~1 à 100 000 cycles testés par seconde (échelle logarithmique)
const cyclesParSeconde = () => Math.pow(10, $("#vitesse").value / 20);
function majVitesse() {
  const v = cyclesParSeconde();
  $("#valVitesse").textContent = (v < 10 ? v.toFixed(1) : fmtGrand(Math.round(v))) + " cycles/s";
}
$("#vitesse").addEventListener("input", majVitesse);

/* ====================== exécution ====================== */
function verifier() {
  if (villes.length < 3) { toast("Placez au moins 3 villes"); return false; }
  return true;
}
function occupe(b) {
  ["#btnBF", "#btnHK", "#btnLesDeux", "#btnBench"].forEach((s) => ($(s).disabled = b));
  $("#controleBF").hidden = !b;
}
function arreterRun() {           // abandon complet (le graphe a changé)
  if (!run) return;
  run.stop = true; run.annule = true; run = null;
  essai = null; occupe(false);
}

function lancerHK() {
  if (!verifier()) return;
  const m = mesurer(() => heldKarp(W));
  res.hk = { ...m.r, temps: m.temps };
  affiche = "hk";
  rendreCartes(); rendreMatrice(); dessiner();
}

async function lancerBF() {
  if (!verifier() || run) return;
  const n = villes.length, total = fact(n - 1);
  const etat = (run = { stop: false, rapide: false, annule: false });
  const en = enumerateur(W);
  const suivre = (phase) => { res.bf = { phase, cout: en.meilleur, cycle: en.cycle, examines: en.examines, total }; };
  suivre("animation"); affiche = "bf"; occupe(true);

  // 1) animation : quelques cycles par image, selon la vitesse choisie
  let budget = 0, prec = performance.now();
  while (!en.fini && !etat.stop && !etat.rapide) {
    await image();
    const now = performance.now();
    budget += cyclesParSeconde() * Math.min(now - prec, 100) / 1000; prec = now;
    const k = Math.floor(budget); budget -= k;
    if (k > 0) { en.avancer(k, true); essai = en.dernier; }
    suivre("animation"); rendreCartes(); dessiner();
  }
  if (etat.annule) return;

  // 2) « Pleine vitesse » : le calcul continue sans animation, au plus 10 s
  let tempsRapide = 0;
  const avant = en.examines;
  if (!en.fini && !etat.stop) {
    essai = null;
    etat.progres = (acc) => { suivre("rapide"); res.bf.chrono = acc; rendreCartes(); dessiner(); };
    etat.progres(0);
    tempsRapide = await calculRapide(en, LIMITE_MS, etat);
    if (etat.annule) return;
  }

  // 3) bilan
  run = null; occupe(false); essai = null;
  suivre(en.fini ? "fini" : etat.stop ? "arrete" : "limite");
  const vitesse = (en.examines - avant) / Math.max(tempsRapide, 1e-6);   // cycles par ms à pleine vitesse
  if (en.fini) {
    // temps réel de l'algorithme complet, sans animation
    const part = (en.examines - avant) / total;
    if (part > 0.9 || total > 5e6) res.bf.temps = tempsRapide / Math.max(part, 1e-9);
    else res.bf.temps = mesurer(() => { const e = enumerateur(W); e.avancer(Infinity, false); return e; }).temps;
  } else if (!etat.stop) {
    res.bf.temps = tempsRapide;
    res.bf.estimation = total / vitesse;
  }
  rendreCartes(); rendreMatrice(); dessiner();
}

async function lancerLesDeux() {
  if (!verifier() || run) return;
  lancerHK();
  await pause(500);
  await lancerBF();
}

/* ====================== cartes de résultat ====================== */
function rendreCartes() {
  const n = villes.length;
  for (const algo of ["bf", "hk"]) {
    const r = res[algo], el = algo === "bf" ? $("#carteBF") : $("#carteHK");
    const titre = algo === "bf" ? "Force brute" : "Bellman-Held-Karp";
    const cplx = algo === "bf" ? "O(n!)" : "O(n²·2ⁿ)";
    el.classList.toggle("choisie", affiche === algo);
    let h = `<header><h3><span class="puce ${algo}"></span>${titre}</h3><span class="cplx">${cplx}</span></header>`;
    if (!r) {
      h += `<p class="attente">Pas encore lancé.${algo === "bf" && n >= 13 ? ` Avec ${fmtGrand(fact(n - 1))} cycles, elle sera arrêtée après 10 s.` : ""}</p>`;
    } else if (algo === "hk") {
      h += `<div class="cout">${r.cout}<small>coût minimal</small></div><div class="tour">${fmtTour(r.cycle)}</div><dl>`;
      h += `<div><dt>Opérations C(S, j)</dt><dd>${fmtGrand(r.operations)}</dd></div>`;
      h += `<div><dt>Temps de calcul</dt><dd>${fmtTemps(r.temps)}</dd></div></dl>`;
    } else {
      const fini = r.phase === "fini";
      const legende = fini ? "coût minimal" : r.phase === "limite" || r.phase === "arrete" ? "meilleur trouvé (non garanti)" : "meilleur coût trouvé";
      h += `<div class="cout">${r.cout === Infinity ? "—" : r.cout}<small>${legende}</small></div>`;
      h += `<div class="tour">${fmtTour(r.cycle)}</div><dl>`;
      h += `<div><dt>Cycles examinés</dt><dd>${fmtGrand(r.examines)} / ${fmtGrand(r.total)}</dd></div>`;
      const tps = fini ? fmtTemps(r.temps) : r.phase === "rapide" ? fmtTemps(r.chrono) + " / 10 s" : r.phase === "limite" ? "> 10 s" : "—";
      h += `<div><dt>Temps de calcul (sans animation)</dt><dd>${tps}</dd></div></dl>`;
      h += `<div class="barre"><i style="width:${Math.max(0.3, 100 * r.examines / r.total).toFixed(2)}%"></i></div>`;
      if (r.phase === "rapide") h += `<p class="info-rapide">Calcul à pleine vitesse… (arrêt automatique après 10 s)</p>`;
      if (r.phase === "limite")
        h += `<p class="alerte"><b>Limite de 10 s atteinte${r.estimation > 3600e3 ? " : impossible en pratique" : ""}.</b> Arrêtée après 10 s : seulement ${(100 * r.examines / r.total).toPrecision(2)} % des ${fmtGrand(r.total)} cycles examinés. Il faudrait environ <b>${fmtDuree(r.estimation)}</b> pour tout examiner. Held-Karp résout ce graphe en quelques millisecondes.</p>`;
      if (r.phase === "arrete") h += `<p class="attente">Arrêtée avant la fin : ce coût n'est pas forcément le minimum.</p>`;
    }
    el.innerHTML = h;
  }
  const acc = $("#accord"), bf = res.bf, hk = res.hk;
  if (bf && hk && bf.phase === "fini") {
    const ok = bf.cout === hk.cout;
    acc.hidden = false; acc.classList.toggle("ko", !ok);
    acc.textContent = ok
      ? `✓ Les deux méthodes trouvent le même coût minimal (${hk.cout}). ${bf.temps > 2 * hk.temps ? "Held-Karp est ≈ " + fmtGrand(Math.round(bf.temps / hk.temps)) + " fois plus rapide." : "Sur un si petit graphe, l'écart de temps n'est pas encore visible."}`
      : "✗ Les coûts diffèrent.";
  } else acc.hidden = true;
}
$$(".carte-res").forEach((el) => el.addEventListener("click", () => {
  if (res[el.dataset.algo] && !run) { affiche = el.dataset.algo; rendreCartes(); rendreMatrice(); dessiner(); }
}));

/* ====================== comparaison des temps ====================== */
function matriceAleatoire(n) {
  const M = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) M[i][j] = M[j][i] = 1 + Math.floor(Math.random() * 100);
  return M;
}

let mesures = [];
async function lancerBench() {
  occupe(true); $("#controleBF").hidden = true;
  mesures = [];
  const tbody = $("#tabBench tbody"); tbody.innerHTML = "";
  tracerCourbes();
  let tPrec = null;                                   // temps de la force brute pour n − 1
  for (let n = 3; n <= MAX_VILLES; n++) {
    $("#benchEtat").textContent = `Mesure en cours pour n = ${n}…`;
    await pause(40);
    const M = matriceAleatoire(n);
    const hk = mesurer(() => heldKarp(M));
    // force brute : mesurée tant que le temps prévu (≈ n − 1 fois le précédent) reste sous 10 s
    let bf = null, estime = null;
    if (tPrec !== null && tPrec * (n - 1) > LIMITE_MS) estime = tPrec * (n - 1);
    else if (n <= 9) {
      const m = mesurer(() => { const e = enumerateur(M); e.avancer(Infinity, false); return e; });
      bf = { temps: m.temps, cout: m.r.meilleur };
    } else {
      const e = enumerateur(M);
      const t = await calculRapide(e, LIMITE_MS);
      if (e.fini) bf = { temps: t, cout: e.meilleur };
      else estime = t * fact(n - 1) / e.examines;
    }
    tPrec = bf ? bf.temps : estime;
    mesures.push({ n, bf: bf && bf.temps, hk: hk.temps });
    const meme = bf ? (bf.cout === hk.r.cout ? "✓" : "✗") : "—";
    const tr = document.createElement("tr"); tr.className = "nouveau";
    tr.innerHTML = `<td>${n}</td><td>${fmtGrand(fact(n - 1))}</td><td>${fmtGrand(n * n * 2 ** n)}</td>`
      + (bf ? `<td>${fmtTemps(bf.temps)}</td>` : `<td class="estime" title="trop long : temps estimé">≈ ${fmtDuree(estime)}</td>`)
      + `<td>${fmtTemps(hk.temps)}</td><td class="${bf ? "ok" : "na"}">${meme}</td>`;
    tbody.appendChild(tr);
    tracerCourbes();
  }
  $("#benchEtat").textContent = "Terminé. Les temps en rouge (≈) sont estimés : la force brute aurait dépassé 10 s. Chaque ville en plus multiplie son temps par ≈ n, celui de Held-Karp par ≈ 2 à 2,5.";
  occupe(false);
}

// 10^e millisecondes → « 1 µs », « 10 ms », « 1 s »…
function etiquette(e) {
  const u = e < 0 ? ["µs", e + 3] : e < 3 ? ["ms", e] : ["s", e - 3];
  return 10 ** u[1] + " " + u[0];
}
function tracerCourbes() {
  const svg = $("#graphe"), G = { g: 64, d: 20, h: 20, b: 46, L: 720, H: 380 };
  const nMin = 3, nMax = MAX_VILLES;
  const vals = mesures.flatMap((m) => [m.bf, m.hk]).filter((v) => v > 0);
  const yMin = Math.floor(Math.log10(vals.length ? Math.min(...vals) : 1e-3));
  const yMax = Math.max(yMin + 1, Math.ceil(Math.log10(vals.length ? Math.max(...vals) : 1)));
  const X = (n) => G.g + (n - nMin) / (nMax - nMin) * (G.L - G.g - G.d);
  const Y = (t) => G.H - G.b - (Math.log10(t) - yMin) / (yMax - yMin) * (G.H - G.h - G.b);
  let s = "";
  for (let e = yMin; e <= yMax; e++) {
    const y = Y(10 ** e);
    s += `<line x1="${G.g}" x2="${G.L - G.d}" y1="${y}" y2="${y}" stroke="rgba(140,130,220,0.15)" stroke-width="1"/>`;
    s += `<text x="${G.g - 8}" y="${y + 4}" text-anchor="end">${etiquette(e)}</text>`;
  }
  for (let n = nMin; n <= nMax; n++) s += `<text x="${X(n)}" y="${G.H - G.b + 18}" text-anchor="middle">${n}</text>`;
  s += `<text class="titre-axe" x="${(G.g + G.L) / 2}" y="${G.H - 6}" text-anchor="middle">nombre de villes n</text>`;
  for (const [c, coul] of [["bf", COUL.ambre], ["hk", COUL.violet]]) {
    const pts = mesures.filter((m) => m[c] > 0).map((m) => [X(m.n), Y(m[c])]);
    if (pts.length > 1) s += `<polyline points="${pts.map((p) => p.join(",")).join(" ")}" fill="none" stroke="${coul}" stroke-width="2.5" stroke-linejoin="round"/>`;
    pts.forEach(([x, y]) => (s += `<circle cx="${x}" cy="${y}" r="4" fill="${COUL.encre}" stroke="${coul}" stroke-width="2"/>`));
  }
  if (!mesures.length) s += `<text x="${G.L / 2}" y="${G.H / 2}" text-anchor="middle" class="titre-axe">Lancez la mesure pour tracer les courbes</text>`;
  svg.innerHTML = s;
}

/* ====================== branchements ====================== */
$$("[data-mode]").forEach((b) => b.addEventListener("click", () => choisirMode(b.dataset.mode)));
$$(".onglet").forEach((b) => b.addEventListener("click", () => {
  $$(".onglet").forEach((o) => o.classList.toggle("actif", o === b));
  $$(".vue").forEach((v) => v.classList.toggle("actif", v.id === "vue-" + b.dataset.onglet));
}));
$("#btnExemple").addEventListener("click", exempleTD);
$("#btnVider").addEventListener("click", () => { villes = []; W = []; manuel = []; grapheModifie(); });
$("#btnBF").addEventListener("click", lancerBF);
$("#btnHK").addEventListener("click", lancerHK);
$("#btnLesDeux").addEventListener("click", lancerLesDeux);
$("#btnRapide").addEventListener("click", () => { if (run) run.rapide = true; });
$("#btnStop").addEventListener("click", () => { if (run) run.stop = true; });
$("#btnBench").addEventListener("click", lancerBench);

choisirMode("ajout");
majVitesse();
grapheModifie();
tracerCourbes();
