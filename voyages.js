// voyages.js — Onglet Voyages
// Souvenirs : carte, lieux, trajets, photos. Préparation : points « à voir », programme du jour
// (liens Google Maps), réservations, budget.
// Utilise ce que app.js a préparé : client, lireReglage, ecrireReglage, estErreurReseau, texteErreur,
// afficherMessage, confirmer, horsLigne, passerHorsLigne, sansSession, calendriers.
// Tout est enfermé dans une fonction : aucun nom ne peut entrer en conflit avec les autres fichiers.
// Seules les fonctions appelées par app.js sont rendues visibles (window.…, tout en bas).
(() => {
"use strict";

const SEAU = "voyages";                 // espace de stockage privé (sql/08_voyages.sql)
const CLE_COPIE = "copieVoyages";       // copie hors connexion (effacée à la déconnexion)
const TAILLE_PHOTO = 2048;              // grand côté d'une photo envoyée (px) : belle en plein écran
const TAILLE_MINIATURE = 480;           // miniature pour les grilles
const TAILLE_DOCUMENT = 1600;           // photo d'un document (pièce jointe)
const MAX_FICHIER = 5 * 1024 * 1024;    // 5 Mo, comme la limite de l'espace de stockage
const ARRETS_PAR_LIEN = 4;              // Google Maps : 3 étapes + la destination dans un navigateur mobile
const TUILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const CREDIT_OSM = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
const OR_ETOILE = "#8A6508";            // étoiles des points à voir (texte blanc lisible)

// Couleurs des voyages : toutes lisibles avec un chiffre blanc dessus (contraste ≥ 4,5)
const COULEURS = ["#C0503A", "#2F6FB0", "#7A5FC9", "#C0447A", "#2E8540", "#A85C12"];

const TRANSPORTS = {
  voiture: "🚗 Voiture", avion: "✈️ Avion", bateau: "⛴️ Bateau", train: "🚆 Train",
  bus: "🚌 Bus", a_pied: "🚶 À pied", velo: "🚲 Vélo", autre: "➜ Autre",
};
const MODES = {
  marche:     { texte: "À pied", icone: "🚶", google: "walking" },
  transports: { texte: "Transports en commun", icone: "🚇", google: "transit" },
  voiture:    { texte: "Voiture", icone: "🚗", google: "driving" },
  velo:       { texte: "Vélo", icone: "🚲", google: "bicycling" },
};
const TYPES_RESA = {
  logement: "🛏️ Logement", vol: "✈️ Vol", train: "🚆 Train", bateau: "⛴️ Bateau",
  voiture: "🚗 Voiture", activite: "🎟️ Activité", autre: "📌 Autre",
};
const CATEGORIES = { repas: "🍽️ Repas", transport: "🚗 Transport", activite: "🎟️ Activité", shopping: "🛍️ Shopping", autre: "📌 Autre" };
const NOMS_MOMENTS = ["Matin", "Midi", "Après-midi", "Soir"];
const CATEGORIES_AVOIR = {
  monument: "🏛️ Monument", musee: "🖼️ Musée", resto: "🍽️ Resto", cafe: "☕ Café / bar",
  plage: "🏖️ Plage", nature: "🌳 Nature", shopping: "🛍️ Shopping", autre: "📍 Autre",
};
const RUBRIQUES = { vetements: "👕 Vêtements", toilette: "🧴 Toilette", papiers: "📄 Papiers", electronique: "🔌 Électronique", divers: "🎒 Divers" };
const PARTIES = ["lieux", "carnet", "valise", "reservations", "budget"];
const emojiDe = (texte) => texte.split(" ")[0];

// Tables chargées (sql/08_voyages.sql) et tri pour lire par paquets
const TABLES = {
  voyages: ["voyages", "id"], taux: ["taux_devises", "voyage_id,devise"], lieux: ["lieux", "id"],
  photos: ["photos_lieux", "id"], points: ["points_a_voir", "id"], moments: ["moments", "id"],
  arrets: ["arrets_moment", "moment_id,point_id"], reservations: ["reservations", "id"],
  pieces: ["pieces_jointes", "id"], depenses: ["depenses_voyage", "id"], randos: ["randonnees", "id"],
  modeles: ["valise_modeles", "id"], modelesObjets: ["valise_modeles_objets", "id"], valise: ["valise_objets", "id"],
  carnet: ["carnet_jours", "voyage_id,jour"],
};

let donnees = videDonnees();
let membres = [];               // [{ user_id, prenom }] pour « Payé par »
let canal = null;
let minuteurChargement = null;
// Où on en est dans l'onglet ; la pile sert au bouton retour (et au retour d'Android)
let etat = { ecran: "accueil", voyageId: null, lieuId: null, partie: "lieux", jour: null };
const pile = [];
let affichage = lireReglage("affichageVoyages", "carte");   // « Carte » ou « Liste » sur l'accueil

function videDonnees() {
  return { voyages: [], taux: [], lieux: [], photos: [], points: [], moments: [], arrets: [], reservations: [], pieces: [], depenses: [], randos: [],
    modeles: [], modelesObjets: [], valise: [], carnet: [] };
}


// ---------- Petits outils ----------

const $ = (id) => document.getElementById(id);

// Crée un élément avec une classe et un texte (toujours en textContent : pas d'injection possible)
function el(balise, classe, texte) {
  const element = document.createElement(balise);
  if (classe) element.className = classe;
  if (texte !== undefined && texte !== null) element.textContent = texte;
  return element;
}
function bouton(classe, texte, quandClic) {
  const b = el("button", classe, texte);
  b.type = "button";
  if (quandClic) b.addEventListener("click", quandClic);
  return b;
}
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Aujourd'hui à Bruxelles, ex. "2026-12-16"
function aujourdhui() { return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Brussels" }).format(new Date()); }
// "2026-08-03" -> Date à minuit UTC (on affiche en UTC : aucun décalage de jour possible)
function versDate(texte) { return new Date(`${texte.slice(0, 10)}T00:00:00Z`); }
function joursEntre(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000); }
function ajouterJours(texte, n) { return new Date(Date.parse(texte) + n * 86400000).toISOString().slice(0, 10); }

const fmt = (options) => new Intl.DateTimeFormat("fr-BE", { ...options, timeZone: "UTC" });
const fmtJour = fmt({ day: "numeric" });
const fmtJourMois = fmt({ day: "numeric", month: "short" });
const fmtJourMoisAn = fmt({ day: "numeric", month: "short", year: "numeric" });
const fmtCourt = fmt({ weekday: "short", day: "numeric", month: "short" });
const fmtLong = fmt({ weekday: "long", day: "numeric", month: "long" });
const fmtSemaine = fmt({ weekday: "short" });

// « 3 – 17 août 2026 », « 28 juil. – 3 août 2026 », « 30 déc. 2026 – 2 janv. 2027 »
function periode(debut, fin) {
  if (!debut && !fin) return "";
  if (!debut || !fin || debut === fin) return fmtJourMoisAn.format(versDate(debut ?? fin));
  const [a, b] = [versDate(debut), versDate(fin)];
  if (debut.slice(0, 7) === fin.slice(0, 7)) return `${fmtJour.format(a)} – ${fmtJourMoisAn.format(b)}`;
  if (debut.slice(0, 4) === fin.slice(0, 4)) return `${fmtJourMois.format(a)} – ${fmtJourMoisAn.format(b)}`;
  return `${fmtJourMoisAn.format(a)} – ${fmtJourMoisAn.format(b)}`;
}
// Heure locale d'une réservation : "2027-03-10T14:00:00" -> « 14:00 » (aucun calcul de fuseau)
function heureDe(texte) { return texte ? texte.slice(11, 16) : ""; }

// Montants
function formatMontant(montant, devise = "EUR") {
  try {
    return new Intl.NumberFormat("fr-BE", { style: "currency", currency: devise }).format(Number(montant));
  } catch {
    return `${montant} ${devise}`;
  }
}
const euros = (montant) => formatMontant(montant, "EUR");
// « 27,50 » -> 27.5 ; vide -> null ; invalide -> NaN (décimales : 2 pour un montant, 4 pour un taux)
function lireNombre(texte, decimales = 2) {
  const propre = String(texte ?? "").trim().replace(/\s|€/g, "").replace(",", ".");
  if (propre === "") return null;
  const motif = new RegExp(`^\\d+(\\.\\d{1,${decimales}})?$`);
  const nombre = Number(propre);
  return motif.test(propre) && nombre <= 99999999 ? nombre : NaN;
}
function ecrireNombre(n) { return n === null || n === undefined ? "" : String(Number(n)).replace(".", ","); }
function lireDevise(texte) {
  const devise = String(texte ?? "").trim().toUpperCase() || "EUR";
  return /^[A-Z]{3}$/.test(devise) ? devise : null;
}
// Montant en euros grâce au taux du voyage ; null si le taux manque
function enEuros(montant, devise, voyageId) {
  if (montant === null || montant === undefined) return 0;
  if (devise === "EUR") return Number(montant);
  const t = donnees.taux.find((x) => x.voyage_id === voyageId && x.devise === devise);
  return t ? Number(montant) / Number(t.pour_un_euro) : null;
}

// Un lien n'est cliquable que s'il commence par http(s):// (la base le vérifie aussi)
function lienSur(texte) { return /^https?:\/\//i.test(texte ?? "") ? texte : null; }

function prenomDe(userId) { return membres.find((m) => m.user_id === userId)?.prenom ?? "Commun"; }
function couleurPayeur(userId) {
  const nom = userId ? prenomDe(userId) : "Nous";
  return calendriers.find((c) => c.nom === nom)?.couleur ?? "#DDDDDD";
}


// ---------- Données : accès rapide ----------

const voyageDe = (id) => donnees.voyages.find((v) => v.id === id);
const lieuDe = (id) => donnees.lieux.find((l) => l.id === id);
const pointDe = (id) => donnees.points.find((p) => p.id === id);

// Lieux d'un voyage dans l'ordre du trajet (par date d'arrivée ; sans date à la fin)
function lieuxDe(voyageId) {
  return donnees.lieux.filter((l) => l.voyage_id === voyageId)
    .sort((a, b) => (a.arrivee ?? "9999").localeCompare(b.arrivee ?? "9999") || a.id - b.id);
}
function photosDuLieu(lieuId) {
  return donnees.photos.filter((p) => p.lieu_id === lieuId).sort((a, b) => a.id - b.id);
}
function photosDuVoyage(voyageId) {
  const ids = new Set(lieuxDe(voyageId).map((l) => l.id));
  return donnees.photos.filter((p) => ids.has(p.lieu_id)).sort((a, b) => a.id - b.id);
}
function pointsDe(lieuId) {
  return donnees.points.filter((p) => p.lieu_id === lieuId).sort((a, b) => a.ordre - b.ordre || a.id - b.id);
}
function momentsDe(lieuId, jour) {
  return donnees.moments.filter((m) => m.lieu_id === lieuId && (!jour || m.jour === jour))
    .sort((a, b) => a.ordre - b.ordre || a.id - b.id);
}
function arretsDe(momentId) {
  return donnees.arrets.filter((a) => a.moment_id === momentId).sort((a, b) => a.ordre - b.ordre || a.point_id - b.point_id);
}
function reservationsDe(voyageId) {
  return donnees.reservations.filter((r) => r.voyage_id === voyageId)
    .sort((a, b) => (a.debut ?? "9999").localeCompare(b.debut ?? "9999") || a.id - b.id);
}
function depensesDe(voyageId) {
  return donnees.depenses.filter((d) => d.voyage_id === voyageId)
    .sort((a, b) => (b.jour ?? "").localeCompare(a.jour ?? "") || b.id - a.id);
}
function piecesDe(reservationId) { return donnees.pieces.filter((p) => p.reservation_id === reservationId); }
function randosDe(lieuId) {
  return donnees.randos.filter((r) => r.lieu_id === lieuId).sort((a, b) => (a.jour ?? "9999").localeCompare(b.jour ?? "9999") || a.id - b.id);
}
function logementsDe(lieuId) { return donnees.reservations.filter((r) => r.lieu_id === lieuId && r.type === "logement"); }
const iconeType = (type) => TYPES_RESA[type].split(" ")[0];

// Numéro de chaque étape (1, 2, 3…) ; les étapes « juste pour dormir » n'en ont pas (🛏️)
function numerosDe(voyageId) {
  const numeros = new Map();
  let n = 0;
  for (const l of lieuxDe(voyageId)) numeros.set(l.id, l.juste_dormir ? null : ++n);
  return numeros;
}
// Étape « juste pour dormir » : le 🛏️ va à l'endroit précis du logement s'il est placé
function positionAffichee(l) {
  const logement = l.juste_dormir ? logementsDe(l.id).find((r) => r.latitude !== null) : null;
  return logement ? [logement.latitude, logement.longitude] : [l.latitude, l.longitude];
}
function iconeEtape(l, numero, couleur) { return numero === null ? iconeEmoji("🛏️") : icone(couleur, String(numero)); }
// Étape d'où l'on part (et où l'on revient dormir) : la dernière étape avant, qui n'est pas une sortie
function baseDe(l, lieux) {
  const rang = lieux.findIndex((x) => x.id === l.id);
  for (let i = rang - 1; i >= 0; i--) if (!lieux[i].sortie_journee) return lieux[i];
  return null;
}
// Sorties d'une même journée depuis la même base : une seule boucle base → A → B → base.
// Les sorties sans date restent chacune un aller-retour.
function groupesSorties(lieux) {
  const groupes = [];
  let courant = null;
  for (const l of lieux) {
    const base = l.sortie_journee ? baseDe(l, lieux) : null;
    if (!base) { courant = null; continue; }
    if (courant && courant.base === base && l.arrivee && courant.jour === l.arrivee) courant.etapes.push(l);
    else { courant = { base, jour: l.arrivee, etapes: [l] }; groupes.push(courant); }
  }
  return groupes;
}

// Mode de transport en minuscules : « voiture », « à pied »…
const nomTransport = (cle) => TRANSPORTS[cle].split(" ").slice(1).join(" ").toLowerCase();

// Réservations à dessiner à part : pas le logement d'une étape « juste pour dormir » (déjà son 🛏️)
function reservationsADessiner(reservations) {
  return reservations.filter((r) => !(r.type === "logement" && lieuDe(r.lieu_id)?.juste_dormir));
}

// Tracé lu dans la base : on ne garde que des paires de nombres
function traceSure(trace) {
  return Array.isArray(trace) ? trace.filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])) : [];
}
const fmtKm = new Intl.NumberFormat("fr-BE", { maximumFractionDigits: 1 });
function resumeRando(r) {
  return [r.distance_m !== null ? `${fmtKm.format(r.distance_m / 1000)} km` : "", r.denivele_m !== null ? `↗ ${r.denivele_m} m` : "",
    r.jour ? fmtJourMois.format(versDate(r.jour)) : ""].filter(Boolean).join(" · ");
}

// À venir, en cours, ou souvenir
function statut(voyage) {
  const auj = aujourdhui();
  if (voyage.date_debut && voyage.date_debut > auj) {
    const j = joursEntre(auj, voyage.date_debut);
    return { texte: `À venir · J-${j}`, classe: "a-venir" };
  }
  if (voyage.date_debut && (voyage.date_fin ?? voyage.date_debut) >= auj) return { texte: "En cours", classe: "en-cours" };
  return null;
}


// ---------- Chargement, copie hors connexion, temps réel ----------

// Lit toute une table, par paquets de 1000 lignes (la limite de l'API)
async function toutLire(table, tri) {
  let lignes = [];
  for (let depart = 0; ; depart += 1000) {
    let requete = client.from(table).select("*");
    for (const colonne of tri.split(",")) requete = requete.order(colonne);
    const { data, error } = await requete.range(depart, depart + 999);
    if (error) throw error;
    lignes = lignes.concat(data);
    if (data.length < 1000) return lignes;
  }
}

function sauverCopie() { ecrireReglage(CLE_COPIE, { membres, donnees, le: Date.now() }); }

async function demarrerVoyages() {
  const copie = lireReglage(CLE_COPIE, null);
  if (copie?.donnees) {   // affichage immédiat de la copie, puis mise à jour par le réseau
    membres = copie.membres ?? [];
    donnees = { ...videDonnees(), ...copie.donnees };
    afficher();
  }
  if (sansSession) return;   // la suite quand le réseau revient (chargerVoyages)
  await chargerVoyages();
  ecouterVoyages();
}

function arreterVoyages() {
  if (canal) client.removeChannel(canal);
  canal = null;
  donnees = videDonnees();
  membres = [];
  cacheLiens.clear();
  pile.length = 0;
  etat = { ecran: "accueil", voyageId: null, lieuId: null, partie: "lieux", jour: null };
  afficher();
}

async function chargerVoyages() {
  if (!navigator.onLine) { passerHorsLigne(); return; }
  try {
    const noms = Object.keys(TABLES);
    const [reponseMembres, ...tables] = await Promise.all([
      client.from("membres").select("user_id, prenom").order("prenom"),
      ...noms.map((nom) => toutLire(...TABLES[nom])),
    ]);
    if (reponseMembres.error) throw reponseMembres.error;
    membres = reponseMembres.data;
    const nouvelles = videDonnees();
    noms.forEach((nom, i) => { nouvelles[nom] = tables[i]; });
    donnees = nouvelles;
  } catch (erreur) {
    if (estErreurReseau(erreur)) { passerHorsLigne(); return; }   // on garde ce qui est affiché
    $("v-erreur").textContent = `Chargement des voyages : ${erreur.message}`;
    return;
  }
  $("v-erreur").textContent = "";
  sauverCopie();
  afficher();
}

// Plusieurs changements d'un coup (ex. suppression d'un voyage) : un seul rechargement
function programmerChargement() {
  clearTimeout(minuteurChargement);
  minuteurChargement = setTimeout(chargerVoyages, 300);
}

function ecouterVoyages() {
  if (canal) return;
  canal = client.channel("voyages");
  for (const [table] of Object.values(TABLES)) {
    canal.on("postgres_changes", { event: "*", schema: "public", table }, programmerChargement);
  }
  canal.subscribe((statutCanal) => { if (statutCanal === "SUBSCRIBED") programmerChargement(); });
}

// Hors connexion : lecture seule (même règle que le reste de l'appli)
function verifierEnLigne() {
  if (!horsLigne) return true;
  afficherMessage("Hors connexion : lecture seule.");
  return false;
}
function majLectureSeuleVoyages() {
  for (const id of ["v-nouveau-voyage", "v-ajouter-dans-voyage", "v-ajouter-moment", "v-modifier-voyage", "v-modifier-lieu"]) {
    $(id).classList.toggle("eteint", horsLigne);
  }
  document.querySelector(".v-bouton-photo").classList.toggle("eteint", horsLigne);
  document.querySelector(".v-bouton-gpx").classList.toggle("eteint", horsLigne);
  document.querySelector(".v-bouton-photo-rando").classList.toggle("eteint", horsLigne);
  $("v-ajouter-logement").classList.toggle("eteint", horsLigne);
}

// Écrit dans la base puis recharge ; renvoie l'erreur (texte) ou null
async function ecrire(requete) {
  const { data, error } = await requete;
  if (error) return { erreur: texteErreur(error) };
  programmerChargement();
  return { data };
}


// ---------- Fichiers : liens temporaires (photos, pièces jointes) ----------

const cacheLiens = new Map();   // chemin -> { lien, expire }

// Liens valables 1 h, gardés en mémoire pour ne pas les redemander à chaque affichage
async function liensSignes(chemins) {
  const maintenant = Date.now();
  const manquants = [...new Set(chemins)].filter((c) => !(cacheLiens.get(c)?.expire > maintenant + 60000));
  if (manquants.length && !horsLigne) {
    const { data, error } = await client.storage.from(SEAU).createSignedUrls(manquants, 3600);
    if (!error) {
      for (const ligne of data) {
        if (ligne.signedUrl) cacheLiens.set(ligne.path, { lien: ligne.signedUrl, expire: maintenant + 3600000 });
      }
    }
  }
  return new Map(chemins.map((c) => [c, cacheLiens.get(c)?.lien ?? null]));
}

// Réduit une image (grand côté max, JPEG). Renvoie { blob, largeur, hauteur }.
async function reduireImage(fichier, tailleMax, qualite) {
  const image = await createImageBitmap(fichier);
  const echelle = Math.min(1, tailleMax / Math.max(image.width, image.height));
  const toile = document.createElement("canvas");
  toile.width = Math.round(image.width * echelle);
  toile.height = Math.round(image.height * echelle);
  toile.getContext("2d").drawImage(image, 0, 0, toile.width, toile.height);
  image.close?.();
  const blob = await new Promise((ok, echec) =>
    toile.toBlob((b) => (b ? ok(b) : echec(new Error("compression"))), "image/jpeg", qualite));
  return { blob, largeur: toile.width, hauteur: toile.height };
}

function nomFichier(voyageId, extension) { return `${voyageId}/${crypto.randomUUID()}${extension}`; }

// Supprime des fichiers par paquets de 100 ; renvoie le texte d'erreur ou null
async function supprimerFichiers(chemins) {
  for (let i = 0; i < chemins.length; i += 100) {
    const { error } = await client.storage.from(SEAU).remove(chemins.slice(i, i + 100));
    if (error) return texteErreur(error);
  }
  return null;
}

// Tous les fichiers du dossier d'un voyage (y compris ceux qu'aucune ligne ne référence plus)
async function fichiersDuVoyage(voyageId) {
  let chemins = [];
  for (let depart = 0; ; depart += 1000) {
    const { data, error } = await client.storage.from(SEAU).list(String(voyageId), { limit: 1000, offset: depart });
    if (error) return null;
    chemins = chemins.concat(data.filter((f) => f.id !== null).map((f) => `${voyageId}/${f.name}`));
    if (data.length < 1000) return chemins;
  }
}


// ---------- Cartes (Leaflet + OpenStreetMap) ----------

const cartes = {};   // une carte par conteneur, créée la première fois qu'il est visible

function carte(idConteneur, quandToucher) {
  if (cartes[idConteneur]) return cartes[idConteneur];
  const c = L.map(idConteneur, { zoomControl: false, attributionControl: true, worldCopyJump: true });
  L.tileLayer(TUILES, { maxZoom: 19, attribution: CREDIT_OSM }).addTo(c);
  c.attributionControl.setPrefix(false);
  c.setView([30, 10], 2);
  c.calque = L.layerGroup().addTo(c);   // épingles et trajet, effacés à chaque affichage
  if (quandToucher) {
    // Toucher (ou appui long) la carte place l'épingle
    c.on("click", (e) => quandToucher(e.latlng));
    c.on("contextmenu", (e) => quandToucher(e.latlng));
  }
  cartes[idConteneur] = c;
  return c;
}

// Pastille ronde (chiffre) ou étoile, en HTML construit sans texte libre
function icone(couleur, texte, classe = "") {
  const pastille = el("span", `pastille-carte ${classe}`, texte);
  pastille.style.background = couleur;
  return L.divIcon({ html: pastille, className: "epingle-v", iconSize: [28, 28], iconAnchor: [14, 14] });
}

// Logements, randonnées… : un emoji dans un rond blanc
function iconeEmoji(emoji) { return icone("#FFFFFF", emoji, "emoji"); }

// Randonnées (tracé + 🥾 au départ) et réservations placées (🛏️ logement…) sur une carte.
// Renvoie les points à garder dans le cadrage.
// actif(type, objet) : false = dessiné en très pâle (ligne du temps) ; renvoie seulement les points actifs
const PALE = 0.18;
function dessinerExtras(c, couleur, randos, reservations, actif = () => true) {
  const coords = [];
  for (const r of randos) {
    const trace = traceSure(r.trace);
    if (trace.length < 2) continue;
    const allume = actif("rando", r);
    const ligne = L.polyline(trace, { color: couleur, weight: 4, opacity: allume ? 0.85 : PALE }).addTo(c.calque);
    ligne.on("click", () => ouvrirRando(r));
    const depart = L.marker(trace[0], { icon: iconeEmoji("🥾"), title: r.nom, opacity: allume ? 1 : PALE }).addTo(c.calque);
    depart.on("click", () => ouvrirRando(r));
    if (allume) coords.push(...trace.filter((_, i) => i % 20 === 0), trace[trace.length - 1]);
  }
  for (const r of reservations.filter((x) => x.latitude !== null)) {
    const allume = actif("reservation", r);
    const marque = L.marker([r.latitude, r.longitude], { icon: iconeEmoji(iconeType(r.type)), title: r.titre, opacity: allume ? 1 : PALE }).addTo(c.calque);
    marque.on("click", () => ouvrirReservation(r));
    if (allume) coords.push([r.latitude, r.longitude]);
  }
  return coords;
}

// Recadre la carte sur des points [lat, lng] (après que le conteneur a sa taille)
function cadrer(c, points, zoomMax) {
  c.invalidateSize();
  if (points.length === 0) c.setView([30, 10], 2);
  else if (points.length === 1) c.setView(points[0], Math.min(zoomMax, 11));
  else c.fitBounds(points, { padding: [28, 28], maxZoom: zoomMax });
}


// ---------- Navigation dans l'onglet ----------

const ECRANS = ["accueil", "voyage", "lieu", "programme", "stats"];

function allerA(changement) {
  pile.push({ ...etat });
  etat = { ...etat, ...changement };
  history.pushState({ ensembleVoyages: pile.length }, "");
  afficher(true);
}
function retour() {
  if (pile.length) history.back();   // popstate fait le reste
}
window.addEventListener("popstate", () => {
  if (!pile.length) return;
  etat = pile.pop();
  afficher(true);
});
for (const b of document.querySelectorAll("[data-v-retour]")) b.addEventListener("click", retour);

// Affiche l'écran courant. nouveauEcran : on remonte en haut (sinon la position est gardée)
function afficher(nouveauEcran = false) {
  // L'objet affiché a pu être supprimé (par l'autre téléphone) : on remonte à l'accueil
  if (!["accueil", "stats"].includes(etat.ecran) && !voyageDe(etat.voyageId)) {
    revenirAccueil();
  } else if (etat.lieuId && !lieuDe(etat.lieuId) && ["lieu", "programme"].includes(etat.ecran)) {
    while (pile.length && pile[pile.length - 1].ecran !== "voyage") pile.pop();
    etat = { ...etat, ecran: "voyage", lieuId: null };
  }
  for (const nom of ECRANS) $(`v-${nom}`).hidden = nom !== etat.ecran;
  const defile = $(`v-${etat.ecran}`).querySelector(".defile");
  const position = defile.scrollTop;
  ({ accueil: afficherAccueil, voyage: afficherVoyage, lieu: afficherLieu, programme: afficherProgramme, stats: afficherStats })[etat.ecran]();
  defile.scrollTop = nouveauEcran ? 0 : position;
  majLectureSeuleVoyages();
  if (fenetreRando.open && randoEnCours) afficherPhotosRando();
  if (fenetreModeles.open) afficherListeModeles();
  if (fenetreModele.open) afficherObjetsModele();
}

function revenirAccueil() {
  pile.length = 0;   // les pas restants dans l'historique du navigateur ne font plus rien
  etat = { ecran: "accueil", voyageId: null, lieuId: null, partie: "lieux", jour: null };
}

// L'onglet devient visible : les cartes reprennent leur taille
function quandOngletVoyages() { setTimeout(() => afficher(), 50); }


// ---------- Écran 1 : accueil (carte de tous les voyages + liste) ----------

function afficherAccueil() {
  const voyages = [...donnees.voyages].sort((a, b) =>
    (b.date_debut ?? "9999").localeCompare(a.date_debut ?? "9999") || b.id - a.id);
  const nbLieux = donnees.lieux.length;
  $("v-compte").textContent = voyages.length
    ? `${voyages.length} voyage${voyages.length > 1 ? "s" : ""} · ${nbLieux} lieu${nbLieux > 1 ? "x" : ""}` : "";
  for (const b of document.querySelectorAll("[data-v-affichage]")) {
    b.setAttribute("aria-pressed", String(b.dataset.vAffichage === affichage));
  }

  // Carte : tous les lieux, de la couleur de leur voyage ; toucher une épingle ouvre le voyage
  const zoneCarte = $("v-carte-accueil");
  zoneCarte.hidden = affichage !== "carte";
  if (!zoneCarte.hidden) {
    const c = carte("v-carte-accueil");
    c.calque.clearLayers();
    const points = [];
    for (const v of voyages) {
      const numeros = numerosDe(v.id);
      for (const l of lieuxDe(v.id)) {
        const position = positionAffichee(l);
        const marque = L.marker(position, { icon: iconeEtape(l, numeros.get(l.id), v.couleur), title: `${v.titre} · ${l.nom}` });
        marque.on("click", () => allerA({ ecran: "voyage", voyageId: v.id, partie: "lieux" }));
        marque.addTo(c.calque);
        points.push(position);
      }
    }
    cadrer(c, points, 7);
  }

  const liste = $("v-liste-voyages");
  if (voyages.length === 0) {
    liste.replaceChildren(el("p", "vide-onglet",
      "Aucun voyage pour l'instant. Touche + pour ajouter un souvenir ou préparer un voyage."));
    return;
  }
  const couvertures = [];
  liste.replaceChildren(el("h2", "titre-section", "Nos voyages"), ...voyages.map((v) => {
    const carteVoyage = bouton("carte-voyage", null, () => allerA({ ecran: "voyage", voyageId: v.id, partie: "lieux" }));
    const vignette = el("span", "couverture");
    vignette.style.background = v.couleur;
    const premiere = photosDuVoyage(v.id)[0];
    if (premiere) couvertures.push([vignette, premiere.chemin_miniature]);
    const texte = el("span", "texte-carte");
    const titre = el("strong", null, v.titre);
    const s = statut(v);
    if (s) titre.append(" ", el("span", `badge ${s.classe}`, s.texte));
    const lieux = lieuxDe(v.id);
    const nbPhotos = photosDuVoyage(v.id).length;
    texte.append(titre, el("span", "detail", periode(v.date_debut, v.date_fin) || "Dates à choisir"),
      el("span", "detail", `${lieux.length} lieu${lieux.length > 1 ? "x" : ""} · ${nbPhotos} photo${nbPhotos > 1 ? "s" : ""}`));
    carteVoyage.append(vignette, texte);
    return carteVoyage;
  }));
  afficherCouvertures(couvertures);
}

// Première photo de chaque voyage en couverture (liens demandés en une fois)
async function afficherCouvertures(couvertures) {
  if (!couvertures.length || horsLigne) return;
  const liens = await liensSignes(couvertures.map(([, chemin]) => chemin));
  for (const [vignette, chemin] of couvertures) {
    const lien = liens.get(chemin);
    if (!lien || !vignette.isConnected) continue;
    const image = el("img");
    image.src = lien;
    image.alt = "";
    image.loading = "lazy";
    vignette.replaceChildren(image);
  }
}

for (const b of document.querySelectorAll("[data-v-affichage]")) {
  b.addEventListener("click", () => {
    affichage = b.dataset.vAffichage;
    ecrireReglage("affichageVoyages", affichage);
    afficher();
  });
}


// ---------- Écran 2 : un voyage (lieux, réservations, budget) ----------

function afficherVoyage() {
  const v = voyageDe(etat.voyageId);
  if (!v) return;
  $("v-titre-voyage").textContent = v.titre;
  $("v-titre-voyage").style.setProperty("--couleur", v.couleur);
  const s = statut(v);
  $("v-dates-voyage").replaceChildren(periode(v.date_debut, v.date_fin) || "Dates à choisir");
  if (s) $("v-dates-voyage").append(" ", el("span", `badge ${s.classe}`, s.texte));
  for (const b of document.querySelectorAll("[data-v-partie]")) {
    b.setAttribute("aria-pressed", String(b.dataset.vPartie === etat.partie));
  }
  for (const partie of PARTIES) $(`v-partie-${partie}`).hidden = partie !== etat.partie;
  $("v-ajouter-dans-voyage").hidden = etat.partie === "carnet";   // le carnet se remplit jour par jour
  $("v-ajouter-dans-voyage").setAttribute("aria-label",
    { lieux: "Nouveau lieu", carnet: "", valise: "Nouvel objet", reservations: "Nouvelle réservation", budget: "Nouvelle dépense" }[etat.partie]);
  if (etat.partie === "lieux") afficherLieuxDuVoyage(v);
  if (etat.partie === "carnet") afficherCarnet(v);
  if (etat.partie === "valise") afficherValise(v);
  if (etat.partie === "reservations") afficherReservations(v);
  if (etat.partie === "budget") afficherBudget(v);
}

for (const b of document.querySelectorAll("[data-v-partie]")) {
  b.addEventListener("click", () => {
    etat.partie = b.dataset.vPartie;
    afficher();
    b.scrollIntoView({ block: "nearest", inline: "center" });   // l'onglet choisi reste visible dans la bande
  });
}
$("v-ajouter-dans-voyage").addEventListener("click", () => {
  if (etat.partie === "lieux") ouvrirLieu(null);
  if (etat.partie === "reservations") ouvrirReservation(null);
  if (etat.partie === "budget") ouvrirDepense(null);
  if (etat.partie === "valise") ouvrirObjet(null);
});
$("v-modifier-voyage").addEventListener("click", () => ouvrirVoyage(voyageDe(etat.voyageId)));
$("v-nouveau-voyage").addEventListener("click", () => ouvrirVoyage(null));

function afficherLieuxDuVoyage(v) {
  const lieux = lieuxDe(v.id);
  const c = carte("v-carte-voyage");
  c.calque.clearLayers();
  const numeros = numerosDe(v.id);
  const points = lieux.map(positionAffichee);

  // Ligne du temps : null = tout le voyage, sinon un jour "2026-08-05"
  const jours = joursDuVoyage(v);
  if (ligneTemps.voyageId !== v.id) ligneTemps = { voyageId: v.id, rang: 0 };
  ligneTemps.rang = Math.min(ligneTemps.rang, jours.length);
  const jour = ligneTemps.rang > 0 ? jours[ligneTemps.rang - 1] : null;
  majLigneTemps(jours, jour);
  const auJour = (debut, fin) => !jour || (debut && debut <= jour && (fin ?? debut) >= jour);
  const groupes = groupesSorties(lieux);
  const sortiesDuJour = new Set(groupes.filter((g) => jour && g.jour === jour).flatMap((g) => g.etapes.map((l) => l.id)));
  // Étapes du jour : celles où l'on est ce jour-là (on y dort, on en part, on y arrive) et les sorties du jour
  const etapeActive = (l) => (l.sortie_journee ? (!jour || sortiesDuJour.has(l.id)) : auJour(l.arrivee, l.depart));
  const actifs = [];

  // Le trajet relie les étapes où l'on avance (un segment par trajet, allumé le jour de l'arrivée)
  const avance = lieux.map((l, i) => i).filter((i) => !lieux[i].sortie_journee);
  for (let k = 1; k < avance.length; k++) {
    const [i, j] = [avance[k - 1], avance[k]];
    const allume = !jour || lieux[j].arrivee === jour;
    L.polyline([points[i], points[j]], { color: v.couleur, weight: 3, dashArray: "6 8", opacity: allume ? 1 : PALE }).addTo(c.calque);
  }
  // Une sortie à la journée est un aller-retour (ou une boucle) depuis sa base
  for (const groupe of groupes) {
    const depart = positionAffichee(groupe.base);
    const allume = !jour || groupe.jour === jour;
    L.polyline([depart, ...groupe.etapes.map(positionAffichee), depart],
      { color: v.couleur, weight: 2, dashArray: "2 6", opacity: allume ? 0.8 : PALE }).addTo(c.calque);
  }
  lieux.forEach((l, i) => {
    const allume = etapeActive(l);
    if (allume) actifs.push(points[i]);
    // Les étapes restent au-dessus des icônes (logement, rando) quand elles se chevauchent
    const marque = L.marker(points[i], {
      icon: iconeEtape(l, numeros.get(l.id), v.couleur), title: l.nom, zIndexOffset: allume ? 1000 : 0, opacity: allume ? 1 : PALE,
    });
    marque.on("click", () => allerA({ ecran: "lieu", lieuId: l.id }));
    marque.addTo(c.calque);
  });
  const extras = dessinerExtras(c, v.couleur, lieux.flatMap((l) => randosDe(l.id)), reservationsADessiner(reservationsDe(v.id)),
    (type, objet) => !jour || (type === "rando" ? objet.jour === jour : auJour(objet.debut?.slice(0, 10), objet.fin?.slice(0, 10))));
  const cadre = jour ? [...actifs, ...extras] : [...points, ...extras];
  cadrer(c, cadre.length ? cadre : points, jour ? 13 : 12);

  const liste = $("v-liste-lieux");
  if (!lieux.length) {
    liste.replaceChildren(el("p", "vide-onglet", "Aucun lieu. Touche + pour ajouter la première étape."));
    return;
  }
  const elements = [];
  // Pour chaque sortie : son groupe de la journée et sa place dedans
  const sorties = new Map();
  for (const groupe of groupesSorties(lieux)) groupe.etapes.forEach((l, rang) => sorties.set(l.id, { groupe, rang }));
  lieux.forEach((l, i) => {
    // Entre deux lieux : comment on a fait le trajet
    const sortie = sorties.get(l.id);
    const enTransport = l.transport_arrivee ? ` en ${nomTransport(l.transport_arrivee)}` : "";
    if (sortie?.rang === 0) {
      const boucle = sortie.groupe.etapes.length > 1;
      elements.push(el("p", "trajet", `↔ ${boucle ? "Boucle" : "Aller-retour"}${enTransport} depuis ${sortie.groupe.base.nom}`));
    } else if (sortie) {
      elements.push(el("p", "trajet", `→ puis${enTransport || " …"}`));
    } else if (i > 0 && l.transport_arrivee) {
      elements.push(el("p", "trajet", TRANSPORTS[l.transport_arrivee]));
    }
    const ligne = bouton("ligne-lieu", null, () => allerA({ ecran: "lieu", lieuId: l.id }));
    const numero = numeros.get(l.id) === null ? el("span", "pastille-carte emoji", "🛏️") : el("span", "pastille-carte", String(numeros.get(l.id)));
    if (numeros.get(l.id) !== null) numero.style.background = v.couleur;
    const texte = el("span", "texte-carte");
    const nbPhotos = photosDuLieu(l.id).length;
    const nbPoints = pointsDe(l.id).length;
    const details = [periode(l.arrivee, l.depart), nbPoints ? `${nbPoints} à voir` : "", nbPhotos ? `${nbPhotos} photo${nbPhotos > 1 ? "s" : ""}` : ""]
      .filter(Boolean).join(" · ");
    texte.append(el("strong", null, l.nom), el("span", "detail", details));
    ligne.append(numero, texte);
    elements.push(ligne);
    // Sous l'étape : ses logements et ses randonnées
    for (const r of logementsDe(l.id)) {
      elements.push(ligneSecondaire("🛏️", r.titre, quandReservation(r), () => ouvrirReservation(r)));
    }
    for (const r of randosDe(l.id)) {
      elements.push(ligneSecondaire("🥾", r.nom, resumeRando(r), () => ouvrirRando(r)));
    }
  });
  liste.replaceChildren(...elements);
}


// Petite ligne sous une étape (logement, randonnée)
function ligneSecondaire(emoji, titre, detail, quandClic) {
  const ligne = bouton("ligne-secondaire", null, quandClic);
  const texte = el("span", "texte-carte");
  texte.append(el("strong", null, titre));
  if (detail) texte.append(el("span", "detail", detail));
  ligne.append(el("span", "emoji-ligne", emoji), texte);
  return ligne;
}


// ---------- Écran 3 : un lieu (logement, à voir, randonnées, photos) ----------

function afficherLieu() {
  const l = lieuDe(etat.lieuId);
  const v = l && voyageDe(l.voyage_id);
  if (!l || !v) return;
  const lieux = lieuxDe(v.id);
  const rang = lieux.findIndex((x) => x.id === l.id);
  $("v-retour-lieu-texte").textContent = v.titre;
  $("v-nom-lieu").textContent = l.nom;
  $("v-dates-lieu").textContent = periode(l.arrivee, l.depart);
  const base = baseDe(l, lieux);
  const enTransport = l.transport_arrivee ? ` en ${nomTransport(l.transport_arrivee)}` : "";
  $("v-arrivee-lieu").textContent = l.sortie_journee && base
    ? `Sortie à la journée depuis ${base.nom}${enTransport}`
    : (l.transport_arrivee ? `Arrivée${enTransport}${base ? ` depuis ${base.nom}` : ""}` : "");
  $("v-note-lieu").textContent = l.note ?? "";

  // Carte : le lieu et ses points à voir (étoiles)
  const points = pointsDe(l.id);
  const c = carte("v-carte-lieu");
  c.calque.clearLayers();
  const position = positionAffichee(l);
  L.marker(position, { icon: iconeEtape(l, numerosDe(v.id).get(l.id), v.couleur), title: l.nom }).addTo(c.calque);
  const coords = [position];
  for (const p of points.filter((x) => x.latitude !== null)) {
    const marque = L.marker([p.latitude, p.longitude], {
      icon: icone("#FFFFFF", emojiDe(CATEGORIES_AVOIR[p.categorie ?? "autre"]), `emoji${p.deja_vu ? " vu" : ""}`), title: p.nom,
    });
    marque.on("click", () => ouvrirPoint(p));
    marque.addTo(c.calque);
    coords.push([p.latitude, p.longitude]);
  }
  coords.push(...dessinerExtras(c, v.couleur, randosDe(l.id), reservationsADessiner(donnees.reservations.filter((r) => r.lieu_id === l.id))));
  cadrer(c, coords, 15);

  // Logement(s)
  const logements = logementsDe(l.id);
  $("v-liste-logements").replaceChildren(...(logements.length
    ? logements.map((r) => ligneSecondaire("🛏️", r.titre,
        [quandReservation(r), r.latitude === null ? "pas encore sur la carte" : ""].filter(Boolean).join(" · "), () => ouvrirReservation(r)))
    : [el("p", "note", "Hôtel, riad, appartement… touche « Ajouter ».")]));

  // Randonnées
  const randos = randosDe(l.id);
  $("v-titre-randos").textContent = randos.length ? `Randonnées · ${randos.length}` : "Randonnées";
  $("v-liste-randos").replaceChildren(...(randos.length
    ? randos.map((r) => ligneSecondaire("🥾", r.nom, resumeRando(r), () => ouvrirRando(r)))
    : [el("p", "note", "Importe un fichier GPX (ex. exporté depuis Komoot).")]));

  // À voir
  const vus = points.filter((p) => p.deja_vu).length;
  $("v-titre-a-voir").textContent = points.length ? `À voir · ${vus} / ${points.length}` : "À voir";
  // Filtre par catégorie (seulement celles présentes, s'il y en a au moins deux)
  const presentes = Object.keys(CATEGORIES_AVOIR).filter((c) => points.some((p) => (p.categorie ?? "autre") === c));
  if (filtreAVoir.lieuId !== l.id || !presentes.includes(filtreAVoir.categorie)) filtreAVoir = { lieuId: l.id, categorie: null };
  const filtres = $("v-filtres-a-voir");
  filtres.hidden = presentes.length < 2;
  filtres.replaceChildren(...[null, ...presentes].map((c) => {
    const b = bouton("puce-texte", c ? CATEGORIES_AVOIR[c] : "Tout", () => { filtreAVoir.categorie = c; afficher(); });
    b.setAttribute("aria-pressed", String(filtreAVoir.categorie === c));
    return b;
  }));
  const affiches = points.filter((p) => !filtreAVoir.categorie || (p.categorie ?? "autre") === filtreAVoir.categorie);
  $("v-liste-a-voir").replaceChildren(...(affiches.length ? affiches.map((p) => lignePoint(p)) :
    [el("p", "note", "Monuments, musées, restos, plages… touche « Ajouter ».")]));

  // Photos (miniatures demandées en une fois)
  const photos = photosDuLieu(l.id);
  $("v-titre-photos").textContent = `Photos · ${photos.length}`;
  remplirGrille($("v-grille-photos"), photos, true);
}

// Grille de miniatures (liens demandés en une fois) ; marquerRandos : petit 🥾 sur les photos d'une rando
function remplirGrille(grille, photos, marquerRandos) {
  if (horsLigne) { grille.replaceChildren(el("p", "note", "Photos indisponibles hors connexion.")); return; }
  const cases = photos.map((photo, i) => {
    const caseImage = bouton("case-photo", null, () => ouvrirVisionneuse(photos, i));
    caseImage.setAttribute("aria-label", `Photo ${i + 1}`);
    return [caseImage, photo];
  });
  grille.replaceChildren(...cases.map(([caseImage]) => caseImage));
  if (!cases.length) return;
  liensSignes(photos.map((p) => p.chemin_miniature)).then((liens) => {
    for (const [caseImage, photo] of cases) {
      const lien = liens.get(photo.chemin_miniature);
      if (!lien) continue;
      const image = el("img");
      image.src = lien;
      image.alt = "";
      image.loading = "lazy";
      caseImage.replaceChildren(image);
      if (marquerRandos && photo.randonnee_id) caseImage.append(el("span", "marque-rando", "🥾"));
    }
  });
}

let filtreAVoir = { lieuId: null, categorie: null };

function lignePoint(p) {
  const ligne = el("div", "ligne-point");
  const ouvrir = bouton("ouvrir-point", null, () => ouvrirPoint(p));
  const texte = el("span", "texte-carte");
  texte.append(el("strong", null, p.nom));
  if (p.description) texte.append(el("span", "detail deux-lignes", p.description));
  const etoile = el("span", `pastille-carte emoji${p.deja_vu ? " vu" : ""}`, emojiDe(CATEGORIES_AVOIR[p.categorie ?? "autre"]));
  ouvrir.append(etoile, texte);
  // Coche « Déjà vu » sans ouvrir la fiche
  const vu = bouton("coche-vu", p.deja_vu ? "✓" : "", async () => {
    if (!verifierEnLigne()) return;
    const r = await ecrire(client.from("points_a_voir").update({ deja_vu: !p.deja_vu }).eq("id", p.id));
    if (r.erreur) afficherMessage(`Enregistrement impossible : ${r.erreur}`);
  });
  vu.setAttribute("aria-label", p.deja_vu ? "Déjà vu (toucher pour décocher)" : "Marquer comme déjà vu");
  vu.setAttribute("aria-pressed", String(p.deja_vu));
  ligne.append(ouvrir, vu);
  return ligne;
}

$("v-modifier-lieu").addEventListener("click", () => ouvrirLieu(lieuDe(etat.lieuId)));
$("v-ajouter-point").addEventListener("click", () => ouvrirPoint(null));
$("v-ajouter-logement").addEventListener("click", () => {
  const l = lieuDe(etat.lieuId);
  ouvrirReservation(null, { type: "logement", lieu_id: l.id, debutJour: l.arrivee, finJour: l.depart });
});
$("v-ouvrir-programme").addEventListener("click", () => allerA({ ecran: "programme", jour: null }));


// ---------- Écran 4 : programme du jour ----------

// Les jours du séjour dans ce lieu (sinon ceux du voyage), plus ceux qui ont déjà un programme
function joursDuLieu(l, v) {
  const debut = l.arrivee ?? v.date_debut;
  const fin = l.depart ?? (l.arrivee ? l.arrivee : v.date_fin) ?? debut;
  const jours = new Set(momentsDe(l.id).map((m) => m.jour));
  if (debut) {
    for (let j = debut, n = 0; j <= fin && n < 60; j = ajouterJours(j, 1), n++) jours.add(j);
  }
  if (!jours.size) jours.add(aujourdhui());
  return [...jours].sort();
}

function afficherProgramme() {
  const l = lieuDe(etat.lieuId);
  const v = l && voyageDe(l.voyage_id);
  if (!l || !v) return;
  $("v-retour-programme-texte").textContent = l.nom;
  const jours = joursDuLieu(l, v);
  // Jour affiché : aujourd'hui pendant le séjour, sinon le premier jour qui a un programme
  if (!jours.includes(etat.jour)) {
    etat.jour = jours.includes(aujourdhui()) ? aujourdhui() : (momentsDe(l.id).map((m) => m.jour).sort()[0] ?? jours[0]);
  }

  $("v-jours").replaceChildren(...jours.map((j) => {
    const b = bouton("jour", null, () => { etat.jour = j; afficher(); });
    b.append(el("span", null, fmtSemaine.format(versDate(j))), el("strong", null, fmtJour.format(versDate(j))));
    b.setAttribute("aria-pressed", String(j === etat.jour));
    return b;
  }));
  $("v-titre-jour").textContent = fmtLong.format(versDate(etat.jour));
  // Le jour choisi reste visible dans la bande des jours
  $("v-jours").querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest", inline: "center" });

  const moments = momentsDe(l.id, etat.jour);
  $("v-moments").replaceChildren(...(moments.length ? moments.map((m) => carteMoment(m, l)) :
    [el("p", "vide-onglet", "Rien de prévu ce jour-là. Touche « + Moment » (Matin, Après-midi…).")]));
}

function carteMoment(m, l) {
  const carteM = el("article", "carte-moment");
  const entete = el("div", "entete-moment");
  entete.append(bouton("nom-moment", m.nom, () => ouvrirMoment(m)));
  // Mode de déplacement de ce moment
  const modes = el("div", "modes");
  for (const [cle, mode] of Object.entries(MODES)) {
    const b = bouton("mode", mode.icone, async () => {
      if (cle === m.mode || !verifierEnLigne()) return;
      const r = await ecrire(client.from("moments").update({ mode: cle }).eq("id", m.id));
      if (r.erreur) afficherMessage(`Enregistrement impossible : ${r.erreur}`);
    });
    b.setAttribute("aria-label", mode.texte);
    b.setAttribute("aria-pressed", String(cle === m.mode));
    modes.append(b);
  }
  entete.append(modes);
  carteM.append(entete);

  const arrets = arretsDe(m.id);
  const liste = el("div", "arrets");
  arrets.forEach((a, i) => {
    const p = pointDe(a.point_id);
    if (!p) return;
    const ligne = el("div", "ligne-arret");
    const numero = el("span", "pastille-carte", String(i + 1));
    numero.style.background = OR_ETOILE;
    const haut = bouton("petit", "↑", () => deplacerArret(arrets, i, -1));
    haut.setAttribute("aria-label", `Monter ${p.nom}`);
    haut.disabled = i === 0;
    const bas = bouton("petit", "↓", () => deplacerArret(arrets, i, 1));
    bas.setAttribute("aria-label", `Descendre ${p.nom}`);
    bas.disabled = i === arrets.length - 1;
    const retirer = bouton("petit", "×", async () => {
      if (!verifierEnLigne()) return;
      const r = await ecrire(client.from("arrets_moment").delete().eq("moment_id", m.id).eq("point_id", p.id));
      if (r.erreur) afficherMessage(`Suppression impossible : ${r.erreur}`);
    });
    retirer.setAttribute("aria-label", `Retirer ${p.nom}`);
    ligne.append(numero, el("span", "nom-arret", p.nom), haut, bas, retirer);
    liste.append(ligne);
  });
  carteM.append(liste, bouton("ajout-arret", "+ Arrêt", () => ouvrirChoixArret(m, l)));

  // Boutons Google Maps (un par partie de 4 arrêts ; un par arrêt en transports en commun)
  const points = arrets.map((a) => pointDe(a.point_id)).filter(Boolean);
  for (const lien of liensGoogleMaps(points, m.mode, l)) {
    const a = el("a", "bouton-google");
    a.href = lien.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.append(el("span", null, "🗺️"), el("span", null, lien.texte));
    carteM.append(a);
  }
  return carteM;
}

// Liens Google Maps sans point de départ : Google part de la position du moment.
// Doc officielle : jusqu'à 3 étapes (waypoints) dans un navigateur mobile → 4 arrêts par lien.
function liensGoogleMaps(points, mode, l) {
  if (!points.length) return [];
  const adresse = (p) => (p.latitude !== null ? `${p.latitude},${p.longitude}` : `${p.nom}, ${l.nom}`);
  const lien = (morceau) => {
    const params = new URLSearchParams({ api: "1", destination: adresse(morceau[morceau.length - 1]), travelmode: MODES[mode].google });
    if (morceau.length > 1) params.set("waypoints", morceau.slice(0, -1).map(adresse).join("|"));
    return `https://www.google.com/maps/dir/?${params}`;
  };
  // Transports en commun : Google Maps ne fait pas d'itinéraire à plusieurs arrêts → un lien par arrêt
  const taille = mode === "transports" ? 1 : ARRETS_PAR_LIEN;
  const morceaux = [];
  for (let i = 0; i < points.length; i += taille) morceaux.push(points.slice(i, i + taille));
  if (morceaux.length === 1 && taille > 1) return [{ url: lien(morceaux[0]), texte: "Ouvrir dans Google Maps" }];
  return morceaux.map((morceau, i) => ({
    url: lien(morceau),
    texte: taille === 1 ? `Aller à : ${morceau[0].nom}`
      : morceau.length === 1 ? `Partie ${i + 1} · arrêt ${i * taille + 1}`
      : `Partie ${i + 1} · arrêts ${i * taille + 1} à ${i * taille + morceau.length}`,
  }));
}

async function deplacerArret(arrets, i, sens) {
  if (!verifierEnLigne()) return;
  const ordre = [...arrets];
  [ordre[i], ordre[i + sens]] = [ordre[i + sens], ordre[i]];
  const resultats = await Promise.all(ordre.map((a, rang) => a.ordre === rang ? { error: null } :
    client.from("arrets_moment").update({ ordre: rang }).eq("moment_id", a.moment_id).eq("point_id", a.point_id)));
  const echec = resultats.find((r) => r.error);
  if (echec) afficherMessage(`Enregistrement impossible : ${texteErreur(echec.error)}`);
  programmerChargement();
}

// Choisir un point « à voir » à ajouter au moment
const fenetreArret = $("v-fenetre-arret");
function ouvrirChoixArret(m, l) {
  if (!verifierEnLigne()) return;
  const dejaLa = new Set(arretsDe(m.id).map((a) => a.point_id));
  const choix = pointsDe(l.id).filter((p) => !dejaLa.has(p.id));
  const liste = $("v-liste-choix-arret");
  if (!pointsDe(l.id).length) liste.replaceChildren(el("p", "note", "Ajoute d'abord des lieux à voir dans la fiche du lieu."));
  else if (!choix.length) liste.replaceChildren(el("p", "note", "Tous les lieux à voir sont déjà dans ce moment."));
  else {
    liste.replaceChildren(...choix.map((p) => bouton("ligne-groupe", `★ ${p.nom}${p.deja_vu ? " (déjà vu)" : ""}`, async () => {
      const ordre = Math.max(-1, ...arretsDe(m.id).map((a) => a.ordre)) + 1;
      const r = await ecrire(client.from("arrets_moment").insert({ moment_id: m.id, point_id: p.id, lieu_id: l.id, ordre }));
      if (r.erreur) { afficherMessage(`Enregistrement impossible : ${r.erreur}`); return; }
      fenetreArret.close();
    })));
  }
  fenetreArret.showModal();
}
$("v-fermer-arret").addEventListener("click", () => fenetreArret.close());

$("v-ajouter-moment").addEventListener("click", () => ouvrirMoment(null));


// ---------- Réservations ----------

function afficherReservations(v) {
  const resas = reservationsDe(v.id);
  const aPayer = resas.filter((r) => !r.paye).length;
  const zone = $("v-partie-reservations");
  if (!resas.length) {
    zone.replaceChildren(el("p", "vide-onglet", "Aucune réservation. Touche + pour ajouter un logement, un vol, une activité…"));
    return;
  }
  zone.replaceChildren(
    el("p", "resume-ligne", `${resas.length} réservation${resas.length > 1 ? "s" : ""}${aPayer ? ` · ${aPayer} à payer` : ""}`),
    ...resas.map((r) => carteReservation(r, v)),
  );
}

function quandReservation(r) {
  if (!r.debut) return "";
  const jourDebut = r.debut.slice(0, 10);
  const jourFin = r.fin?.slice(0, 10);
  if (r.type === "logement" && jourFin && jourFin !== jourDebut) {
    const nuits = joursEntre(jourDebut, jourFin);
    return `${periode(jourDebut, jourFin)} · ${nuits} nuit${nuits > 1 ? "s" : ""}${heureDe(r.debut) !== "00:00" ? ` · arrivée dès ${heureDe(r.debut)}` : ""}`;
  }
  const debut = `${fmtCourt.format(versDate(jourDebut))} · ${heureDe(r.debut)}`;
  if (!r.fin) return debut;
  return jourFin === jourDebut ? `${debut} → ${heureDe(r.fin)}` : `${debut} → ${fmtCourt.format(versDate(jourFin))} · ${heureDe(r.fin)}`;
}

function carteReservation(r, v) {
  const carteR = bouton("carte-resa", null, () => ouvrirReservation(r));
  const haut = el("span", "haut-resa");
  haut.append(el("strong", null, `${TYPES_RESA[r.type].split(" ")[0]} ${r.titre}`));
  if (r.montant !== null) {
    const prix = el("span", "prix", formatMontant(r.montant, r.devise));
    if (r.devise !== "EUR") {
      const e = enEuros(r.montant, r.devise, v.id);
      prix.append(el("span", "detail", e === null ? `taux ${r.devise} manquant` : `≈ ${euros(e)}`));
    }
    haut.append(prix);
  }
  carteR.append(haut);
  const lieu = r.lieu_id ? lieuDe(r.lieu_id) : null;
  const quand = [quandReservation(r), lieu?.nom].filter(Boolean).join(" · ");
  if (quand) carteR.append(el("span", "detail", quand));
  const bas = el("span", "bas-resa");
  if (r.code) {
    // Toucher le code le copie (pratique au comptoir)
    const code = el("span", "code-resa", r.code);
    code.setAttribute("role", "button");
    code.setAttribute("aria-label", `Copier le code ${r.code}`);
    code.addEventListener("click", (e) => {
      e.stopPropagation();
      navigator.clipboard?.writeText(r.code).then(() => afficherMessage("Code copié."), () => {});
    });
    bas.append(code);
  }
  const etatPaye = el("span", `etat-paye ${r.paye ? "paye" : "a-payer"}`,
    `${r.paye ? "Payé" : "À payer"} · ${prenomDe(r.paye_par)}`);
  bas.append(etatPaye);
  if (piecesDe(r.id).length) bas.append(el("span", "detail", `📎 ${piecesDe(r.id).length}`));
  carteR.append(bas);
  return carteR;
}


// ---------- Budget ----------

function afficherBudget(v) {
  const resas = reservationsDe(v.id);
  const depenses = depensesDe(v.id).filter((d) => d.categorie !== "reglement");   // les remboursements ne sont pas des dépenses
  const manquants = new Set();
  // Toutes les lignes en euros : { euros, paye, payePar }
  const lignes = [
    ...resas.filter((r) => r.montant !== null).map((r) => ({ montant: r.montant, devise: r.devise, paye: r.paye, payePar: r.paye_par })),
    ...depenses.map((d) => ({ montant: d.montant, devise: d.devise, paye: true, payePar: d.paye_par })),
  ].map((x) => {
    const e = enEuros(x.montant, x.devise, v.id);
    if (e === null) manquants.add(x.devise);
    return { ...x, euros: e ?? 0 };
  });
  const somme = (liste) => liste.reduce((t, x) => t + x.euros, 0);
  const total = somme(lignes);
  const paye = somme(lignes.filter((x) => x.paye));

  const zone = $("v-partie-budget");
  const elements = [];

  // Enveloppe
  const enveloppe = bouton("carte-budget", null, () => ouvrirVoyage(v));
  if (v.budget !== null) {
    const reste = Number(v.budget) - total;
    enveloppe.append(el("span", "detail", "Budget prévu"), el("strong", "gros", euros(v.budget)));
    const barre = el("span", "barre-budget");
    const rempli = el("span");
    rempli.style.width = `${Math.min(100, (total / Number(v.budget)) * 100 || 0)}%`;
    if (reste < 0) rempli.classList.add("depasse");
    barre.append(rempli);
    enveloppe.append(barre, el("span", "detail", `${euros(total)} réservés ou dépensés · ${reste >= 0 ? `il reste ${euros(reste)}` : `dépassé de ${euros(-reste)}`}`));
  } else {
    enveloppe.append(el("span", "detail", "Pas de budget prévu (toucher pour en mettre un)"), el("strong", "gros", euros(total)),
      el("span", "detail", "réservés ou dépensés"));
  }
  elements.push(enveloppe);

  // Payé / à payer, et qui paie
  const deux = el("div", "grille-budget");
  const case_ = (titre, montant) => { const c = el("div", "case-budget"); c.append(el("span", "detail", titre), el("strong", null, euros(montant))); return c; };
  deux.append(case_("Payé", paye), case_("À payer", total - paye));
  elements.push(deux);
  const qui = el("div", "grille-budget trois");
  for (const userId of [...membres.map((m) => m.user_id), null]) {
    const c = case_(prenomDe(userId), somme(lignes.filter((x) => (x.payePar ?? null) === userId)));
    c.style.setProperty("--couleur", couleurPayeur(userId));
    c.classList.add("pastel");
    qui.append(c);
  }
  elements.push(qui);
  if (manquants.size) {
    elements.push(el("p", "erreur", `Taux manquant pour ${[...manquants].join(", ")} : ces montants ne sont pas comptés.`));
  }
  elements.push(blocComptes(v));

  // Taux de change
  const taux = donnees.taux.filter((t) => t.voyage_id === v.id);
  const blocTaux = el("div", "bloc-section");
  const enteteTaux = el("div", "entete-section");
  enteteTaux.append(el("h3", null, "Taux de change"), bouton("lien", "Ajouter", () => ouvrirTaux(null, [...manquants][0])));
  blocTaux.append(enteteTaux);
  if (taux.length) {
    const groupe = el("div", "groupe");
    for (const t of taux) groupe.append(bouton("ligne-groupe", `1 € = ${ecrireNombre(t.pour_un_euro)} ${t.devise}`, () => ouvrirTaux(t)));
    blocTaux.append(groupe);
  } else {
    blocTaux.append(el("p", "note", "Seulement si vous payez dans une autre devise (ex. 1 € = 10,9 MAD)."));
  }
  elements.push(blocTaux);

  // Autres dépenses
  const blocDep = el("div", "bloc-section");
  const enteteDep = el("div", "entete-section");
  enteteDep.append(el("h3", null, `Autres dépenses · ${euros(somme(lignes.slice(resas.filter((r) => r.montant !== null).length)))}`),
    bouton("lien", "Ajouter", () => ouvrirDepense(null)));
  blocDep.append(enteteDep);
  if (depenses.length) {
    const groupe = el("div", "groupe");
    for (const d of depenses) {
      const ligne = bouton("ligne-depense", null, () => ouvrirDepense(d));
      const gauche = el("span", "texte-carte");
      gauche.append(el("strong", null, d.libelle),
        el("span", "detail", [CATEGORIES[d.categorie].split(" ").slice(1).join(" "), prenomDe(d.paye_par),
          d.pour_qui ? `pour ${prenomDe(d.pour_qui)}` : "", d.jour ? fmtJourMois.format(versDate(d.jour)) : ""].filter(Boolean).join(" · ")));
      const droite = el("span", "prix", formatMontant(d.montant, d.devise));
      if (d.devise !== "EUR") {
        const e = enEuros(d.montant, d.devise, v.id);
        droite.append(el("span", "detail", e === null ? "taux manquant" : `≈ ${euros(e)}`));
      }
      ligne.append(gauche, droite);
      groupe.append(ligne);
    }
    blocDep.append(groupe);
  } else {
    blocDep.append(el("p", "note", "Essence, restaurants, souvenirs…"));
  }
  elements.push(blocDep);
  zone.replaceChildren(...elements);
}


// ---------- Formulaires : petits outils communs ----------

// Puces à choix unique (radio) : [valeur, texte]
function remplirPuces(zone, nom, choix, valeur) {
  zone.replaceChildren(...choix.map(([v, texte]) => {
    const label = el("label");
    const radio = el("input");
    radio.type = "radio";
    radio.name = nom;
    radio.value = v;
    radio.checked = v === valeur;
    label.append(radio, el("span", null, texte));
    return label;
  }));
}
function valeurPuces(nom) { return document.querySelector(`input[name="${nom}"]:checked`)?.value ?? null; }

// « Payé par » : Emma, Mattia, Commun (valeur vide)
function remplirPayePar(zone, nom, valeur) {
  remplirPuces(zone, nom, [...membres.map((m) => [m.user_id, m.prenom]), ["", "Commun"]], valeur ?? "");
  for (const label of zone.querySelectorAll("label")) {
    label.style.setProperty("--couleur", couleurPayeur(label.querySelector("input").value || null));
  }
}

// « Pour » : vous deux (valeur vide), Emma ou Mattia
function remplirPour(zone, nom, valeur) {
  remplirPuces(zone, nom, [["", "Les deux"], ...membres.map((m) => [m.user_id, m.prenom])], valeur ?? "");
  for (const label of zone.querySelectorAll("label")) {
    label.style.setProperty("--couleur", couleurPayeur(label.querySelector("input").value || null));
  }
}

function preparerSuppression(boutonSuppr, texte) {
  boutonSuppr.classList.remove("confirmer");
  boutonSuppr.textContent = texte;
}

// Lien enregistré : cliquable seulement s'il commence par http(s)://
function brancherLien(idChamp, idLien) {
  const maj = () => {
    const lien = lienSur($(idChamp).value.trim());
    $(idLien).hidden = !lien;
    if (lien) $(idLien).href = lien;
  };
  $(idChamp).addEventListener("input", maj);
  return maj;
}
const majLienPoint = brancherLien("v-champ-lien-point", "v-ouvrir-lien-point");
const majLienResa = brancherLien("v-champ-lien-resa", "v-ouvrir-lien-resa");

for (const b of document.querySelectorAll("[data-v-fermer]")) {
  b.addEventListener("click", () => b.closest("dialog").close());
}


// ---------- Formulaire : un voyage ----------

const fenetreVoyage = $("v-fenetre-voyage");
let voyageEnCours = null;

function ouvrirVoyage(v) {
  if (!verifierEnLigne()) return;
  voyageEnCours = v;
  $("v-titre-fenetre-voyage").textContent = v ? "Voyage" : "Nouveau voyage";
  $("v-champ-titre-voyage").value = v?.titre ?? "";
  $("v-champ-debut-voyage").value = v?.date_debut ?? "";
  $("v-champ-fin-voyage").value = v?.date_fin ?? "";
  $("v-champ-budget").value = ecrireNombre(v?.budget);
  $("v-champ-notes-voyage").value = v?.notes ?? "";
  // Nouveau voyage : la première couleur pas encore prise
  const prises = new Set(donnees.voyages.map((x) => x.couleur));
  const couleur = v?.couleur ?? COULEURS.find((c) => !prises.has(c)) ?? COULEURS[0];
  const zone = $("v-choix-couleur");
  zone.replaceChildren(...COULEURS.map((c) => {
    const label = el("label");
    label.style.setProperty("--couleur", c);
    const radio = el("input");
    radio.type = "radio";
    radio.name = "v-couleur";
    radio.value = c;
    radio.checked = c === couleur;
    radio.setAttribute("aria-label", `Couleur ${COULEURS.indexOf(c) + 1}`);
    label.append(radio);
    return label;
  }));
  $("v-erreur-voyage").textContent = "";
  $("v-supprimer-voyage").hidden = !v;
  preparerSuppression($("v-supprimer-voyage"), "Supprimer le voyage");
  fenetreVoyage.showModal();
}

$("v-enregistrer-voyage").addEventListener("click", async () => {
  if (!verifierEnLigne()) return;
  const erreur = $("v-erreur-voyage");
  const titre = $("v-champ-titre-voyage").value.trim();
  const debut = $("v-champ-debut-voyage").value || null;
  const fin = $("v-champ-fin-voyage").value || null;
  const budget = lireNombre($("v-champ-budget").value);
  if (!titre) { erreur.textContent = "Donne un nom au voyage (ex. Sicile)."; return; }
  if (debut && fin && fin < debut) { erreur.textContent = "La fin est avant le début."; return; }
  if (Number.isNaN(budget)) { erreur.textContent = "Budget invalide (ex. 1500)."; return; }
  const champs = {
    titre, couleur: valeurPuces("v-couleur") ?? COULEURS[0], date_debut: debut, date_fin: fin ?? debut,
    budget, notes: $("v-champ-notes-voyage").value.trim() || null,
  };
  if (champs.date_debut === null && fin) champs.date_debut = fin;
  const r = await ecrire(voyageEnCours
    ? client.from("voyages").update(champs).eq("id", voyageEnCours.id)
    : client.from("voyages").insert(champs).select().single());
  if (r.erreur) { erreur.textContent = `Enregistrement impossible : ${r.erreur}`; return; }
  fenetreVoyage.close();
  if (!voyageEnCours) {
    donnees.voyages.push(r.data);   // affichage tout de suite, le rechargement suit
    allerA({ ecran: "voyage", voyageId: r.data.id, partie: "lieux" });
  }
});

$("v-supprimer-voyage").addEventListener("click", async () => {
  if (!verifierEnLigne()) return;
  const b = $("v-supprimer-voyage");
  if (!confirmer(b, "Confirmer : tout le voyage, ses photos et ses fichiers")) return;
  const erreur = $("v-erreur-voyage");
  // D'abord les fichiers (la base ne les supprime pas toute seule), puis le voyage et tout son contenu
  const chemins = await fichiersDuVoyage(voyageEnCours.id);
  if (chemins === null) { erreur.textContent = "Suppression des fichiers impossible pour le moment."; return; }
  const echecFichiers = await supprimerFichiers(chemins);
  if (echecFichiers) { erreur.textContent = `Suppression des fichiers impossible : ${echecFichiers}`; return; }
  const r = await ecrire(client.from("voyages").delete().eq("id", voyageEnCours.id));
  if (r.erreur) { erreur.textContent = `Suppression impossible : ${r.erreur}`; return; }
  fenetreVoyage.close();
  afficherMessage("Voyage supprimé.");
  revenirAccueil();
  afficher(true);
});


// ---------- Formulaire : un lieu (recherche Nominatim, épingle sur la carte) ----------

const fenetreLieu = $("v-fenetre-lieu");
let lieuEnCours = null;
let positionLieu = null;   // { lat, lng }
let marqueLieu = null;
let derniereRecherche = 0;

function placerLieu(position, zoom) {
  positionLieu = { lat: Number(position.lat.toFixed(6)), lng: Number(position.lng.toFixed(6)) };
  const c = carte("v-carte-form-lieu", placerLieu);
  if (marqueLieu) marqueLieu.setLatLng(positionLieu);
  else marqueLieu = L.marker(positionLieu, { icon: icone(couleurVoyageEnCours(), "●") }).addTo(c);
  if (zoom) c.setView(positionLieu, zoom);
}
function couleurVoyageEnCours() { return voyageDe(etat.voyageId)?.couleur ?? COULEURS[0]; }

let paysLieu = null;   // code du pays (« it »), trouvé par la recherche
const codePays = (code) => (/^[a-z]{2}$/.test(code ?? "") ? code : null);

function ouvrirLieu(l) {
  if (!verifierEnLigne()) return;
  const v = voyageDe(l?.voyage_id ?? etat.voyageId);
  if (!v) return;
  lieuEnCours = l;
  paysLieu = l?.pays ?? null;
  $("v-titre-fenetre-lieu").textContent = l ? "Lieu" : "Nouveau lieu";
  $("v-dans-voyage").textContent = `Dans le voyage : ${v.titre}`;
  $("v-champ-recherche-lieu").value = "";
  $("v-resultats-lieu").replaceChildren();
  $("v-champ-nom-lieu").value = l?.nom ?? "";
  // Nouveau lieu : il commence là où le précédent s'arrête
  const dernier = lieuxDe(v.id).at(-1);
  $("v-champ-arrivee").value = l ? (l.arrivee ?? "") : (dernier?.depart ?? v.date_debut ?? "");
  $("v-champ-depart").value = l?.depart ?? "";
  remplirPuces($("v-choix-transport"), "v-transport", [["", "Aucun"], ...Object.entries(TRANSPORTS)], l?.transport_arrivee ?? "");
  $("v-champ-note-lieu").value = l?.note ?? "";
  $("v-champ-juste-dormir").checked = Boolean(l?.juste_dormir);
  $("v-champ-sortie").checked = Boolean(l?.sortie_journee);
  $("v-erreur-lieu").textContent = "";
  $("v-supprimer-lieu").hidden = !l;
  preparerSuppression($("v-supprimer-lieu"), "Supprimer le lieu");
  fenetreLieu.showModal();
  // La carte du formulaire : sur le lieu, sinon sur le dernier lieu du voyage
  const c = carte("v-carte-form-lieu", placerLieu);
  c.invalidateSize();
  setTimeout(() => c.invalidateSize(), 200);   // la fenêtre a fini de s'ouvrir
  if (marqueLieu) { marqueLieu.remove(); marqueLieu = null; }
  positionLieu = null;
  if (l) placerLieu({ lat: l.latitude, lng: l.longitude }, 11);
  else if (dernier) c.setView([dernier.latitude, dernier.longitude], 7);
  else c.setView([46, 8], 4);
}

// Recherche Nominatim : seulement quand on appuie sur « Chercher », 1 recherche par seconde au plus
// Branche un champ + bouton « Chercher » + zone de résultats ; quandChoisi(resultat) au toucher
function brancherRecherche(idChamp, idBouton, idZone, quandChoisi) {
  const chercher = async () => {
    const texte = $(idChamp).value.trim();
    const zone = $(idZone);
    if (texte.length < 2) return;
    const b = $(idBouton);
    b.disabled = true;
    const attente = 1100 - (Date.now() - derniereRecherche);   // 1 recherche par seconde au plus (toute l'appli)
    if (attente > 0) await pause(attente);
    derniereRecherche = Date.now();
    zone.replaceChildren(el("p", "note", "Recherche…"));
    try {
      const params = new URLSearchParams({ q: texte, format: "jsonv2", limit: "5", addressdetails: "1", "accept-language": "fr" });
      const reponse = await fetch(`https://nominatim.openstreetmap.org/search?${params}`);
      if (!reponse.ok) throw new Error(`erreur ${reponse.status}`);
      const resultats = await reponse.json();
      if (!resultats.length) { zone.replaceChildren(el("p", "note", "Rien trouvé. Essaie autrement, ou touche la carte.")); return; }
      zone.replaceChildren(...resultats.map((res) => {
        const nom = res.name || res.display_name.split(",")[0];
        const ligne = bouton("resultat-lieu", null, () => { quandChoisi({ ...res, nom }); zone.replaceChildren(); });
        ligne.append(el("strong", null, nom), el("span", "detail", res.display_name));
        return ligne;
      }));
    } catch (erreur) {
      zone.replaceChildren(el("p", "erreur", `Recherche impossible : ${texteErreur(erreur)}`));
    } finally {
      b.disabled = false;
    }
  };
  $(idBouton).addEventListener("click", chercher);
  $(idChamp).addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); chercher(); } });
}
// « Juste pour dormir » et « Sortie à la journée » ne vont pas ensemble
$("v-champ-juste-dormir").addEventListener("change", (e) => { if (e.target.checked) $("v-champ-sortie").checked = false; });
$("v-champ-sortie").addEventListener("change", (e) => { if (e.target.checked) $("v-champ-juste-dormir").checked = false; });
brancherRecherche("v-champ-recherche-lieu", "v-chercher-lieu", "v-resultats-lieu", (res) => {
  if (!$("v-champ-nom-lieu").value.trim()) $("v-champ-nom-lieu").value = res.nom.slice(0, 100);
  paysLieu = codePays(res.address?.country_code) ?? paysLieu;
  placerLieu({ lat: Number(res.lat), lng: Number(res.lon) }, 11);
});

$("v-enregistrer-lieu").addEventListener("click", async () => {
  if (!verifierEnLigne()) return;
  const erreur = $("v-erreur-lieu");
  const nom = $("v-champ-nom-lieu").value.trim();
  const arrivee = $("v-champ-arrivee").value || null;
  const depart = $("v-champ-depart").value || null;
  if (!positionLieu) { erreur.textContent = "Place le lieu : cherche-le, ou touche la carte."; return; }
  if (!nom) { erreur.textContent = "Donne un nom au lieu."; return; }
  if (arrivee && depart && depart < arrivee) { erreur.textContent = "Le départ est avant l'arrivée."; return; }
  const champs = {
    nom, latitude: positionLieu.lat, longitude: positionLieu.lng, arrivee, depart,
    transport_arrivee: valeurPuces("v-transport") || null, note: $("v-champ-note-lieu").value.trim() || null, pays: paysLieu,
    juste_dormir: $("v-champ-juste-dormir").checked,
    sortie_journee: $("v-champ-sortie").checked,
  };
  const r = await ecrire(lieuEnCours
    ? client.from("lieux").update(champs).eq("id", lieuEnCours.id)
    : client.from("lieux").insert({ ...champs, voyage_id: etat.voyageId }).select().single());
  if (r.erreur) { erreur.textContent = `Enregistrement impossible : ${r.erreur}`; return; }
  fenetreLieu.close();
  if (!lieuEnCours) {
    donnees.lieux.push(r.data);
    allerA({ ecran: "lieu", lieuId: r.data.id });
    afficherMessage("Enregistré. Tu peux ajouter les photos et les lieux à voir.");
  }
});

$("v-supprimer-lieu").addEventListener("click", async () => {
  if (!verifierEnLigne()) return;
  const b = $("v-supprimer-lieu");
  if (!confirmer(b, "Confirmer : le lieu, ses photos et son programme")) return;
  const erreur = $("v-erreur-lieu");
  const photos = photosDuLieu(lieuEnCours.id);
  const echec = await supprimerFichiers(photos.flatMap((p) => [p.chemin, p.chemin_miniature]));
  if (echec) { erreur.textContent = `Suppression des photos impossible : ${echec}`; return; }
  const r = await ecrire(client.from("lieux").delete().eq("id", lieuEnCours.id));
  if (r.erreur) { erreur.textContent = `Suppression impossible : ${r.erreur}`; return; }
  fenetreLieu.close();
  afficherMessage("Lieu supprimé.");
  if (etat.ecran === "lieu") retour();
});


// ---------- Formulaire : un point « à voir » (avec le résumé Wikipédia) ----------

const fenetrePoint = $("v-fenetre-point");
let pointEnCours = null;
let positionPoint = null;
let marquePoint = null;
let sourcePoint = null;   // lien de l'article Wikipédia (crédit)

function placerPoint(position, zoom) {
  positionPoint = position ? { lat: Number(position.lat.toFixed(6)), lng: Number(position.lng.toFixed(6)) } : null;
  const c = carte("v-carte-form-point", placerPoint);
  if (marquePoint) { marquePoint.remove(); marquePoint = null; }
  if (positionPoint) marquePoint = L.marker(positionPoint, { icon: iconeEmoji("📍") }).addTo(c);
  if (positionPoint && zoom) c.setView(positionPoint, zoom);
  $("v-retirer-position").hidden = !positionPoint;
}

function majSource() {
  const zone = $("v-source-point");
  zone.replaceChildren();
  const lien = lienSur(sourcePoint);
  if (!lien) return;
  const a = el("a", null, "Wikipédia");
  a.href = lien;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  const retirer = bouton("lien", "Retirer", () => { sourcePoint = null; majSource(); });
  zone.append("Source : ", a, " (CC BY-SA) · ", retirer);
}

function ouvrirPoint(p) {
  if (!p && !verifierEnLigne()) return;
  const l = lieuDe(p?.lieu_id ?? etat.lieuId);
  if (!l) return;
  pointEnCours = p;
  $("v-titre-fenetre-point").textContent = p ? "À voir" : "Nouveau · à voir";
  $("v-dans-lieu").textContent = `Dans : ${l.nom} · ${voyageDe(l.voyage_id)?.titre ?? ""}`;
  $("v-champ-nom-point").value = p?.nom ?? "";
  $("v-champ-description").value = p?.description ?? "";
  $("v-champ-lien-point").value = p?.lien ?? "";
  majLienPoint();
  $("v-champ-deja-vu").checked = Boolean(p?.deja_vu);
  remplirPuces($("v-choix-categorie-point"), "v-categorie-point", Object.entries(CATEGORIES_AVOIR), p?.categorie ?? filtreAVoir.categorie ?? "monument");
  sourcePoint = p?.source_description ?? null;
  majSource();
  $("v-note-wikipedia").textContent = "";
  $("v-erreur-point").textContent = "";
  $("v-supprimer-point").hidden = !p;
  preparerSuppression($("v-supprimer-point"), "Supprimer");
  $("v-enregistrer-point").disabled = horsLigne;
  fenetrePoint.showModal();
  const c = carte("v-carte-form-point", placerPoint);
  c.invalidateSize();
  setTimeout(() => c.invalidateSize(), 200);
  if (p?.latitude !== null && p?.latitude !== undefined) placerPoint({ lat: p.latitude, lng: p.longitude }, 15);
  else { placerPoint(null); c.setView([l.latitude, l.longitude], 13); }
}

$("v-retirer-position").addEventListener("click", () => placerPoint(null));

// Résumé Wikipédia : l'API officielle de Wikipédia (Action API, origin=* pour un appel depuis l'appli)
$("v-bouton-wikipedia").addEventListener("click", async () => {
  if (!verifierEnLigne()) return;
  const nom = $("v-champ-nom-point").value.trim();
  const note = $("v-note-wikipedia");
  if (!nom) { note.textContent = "Écris d'abord le nom (ex. Jardin Majorelle)."; return; }
  const l = lieuDe(pointEnCours?.lieu_id ?? etat.lieuId);
  note.textContent = "Recherche sur Wikipédia…";
  try {
    const params = new URLSearchParams({
      action: "query", format: "json", formatversion: "2", origin: "*", redirects: "1",
      generator: "search", gsrsearch: `${nom} ${l?.nom ?? ""}`.trim(), gsrlimit: "1",
      prop: "extracts|info", exintro: "1", explaintext: "1", exsentences: "3", inprop: "url",
    });
    const reponse = await fetch(`https://fr.wikipedia.org/w/api.php?${params}`);
    if (!reponse.ok) throw new Error(`erreur ${reponse.status}`);
    const page = (await reponse.json()).query?.pages?.[0];
    if (!page?.extract) { note.textContent = "Aucun article trouvé. Tu peux écrire la description toi-même."; return; }
    const champ = $("v-champ-description");
    const ancien = champ.value.trim();
    champ.value = `${page.extract.trim()}${ancien ? `\n\n${ancien}` : ""}`.slice(0, 5000);
    sourcePoint = lienSur(page.fullurl);
    majSource();
    note.textContent = `Article : « ${page.title} ». Vérifie que c'est le bon, tout reste modifiable.`;
  } catch (erreur) {
    note.textContent = `Wikipédia ne répond pas : ${texteErreur(erreur)}`;
  }
});

$("v-enregistrer-point").addEventListener("click", async () => {
  if (!verifierEnLigne()) return;
  const erreur = $("v-erreur-point");
  const nom = $("v-champ-nom-point").value.trim();
  const lien = $("v-champ-lien-point").value.trim() || null;
  if (!nom) { erreur.textContent = "Donne un nom (ex. Jardin Majorelle)."; return; }
  if (lien && !lienSur(lien)) { erreur.textContent = "Le lien doit commencer par https://"; return; }
  const champs = {
    nom, description: $("v-champ-description").value.trim() || null, source_description: lienSur(sourcePoint),
    lien, deja_vu: $("v-champ-deja-vu").checked, categorie: valeurPuces("v-categorie-point") ?? "autre",
    latitude: positionPoint?.lat ?? null, longitude: positionPoint?.lng ?? null,
  };
  let requete;
  if (pointEnCours) requete = client.from("points_a_voir").update(champs).eq("id", pointEnCours.id);
  else {
    const lieuId = etat.lieuId;
    const ordre = Math.max(-1, ...pointsDe(lieuId).map((p) => p.ordre)) + 1;
    requete = client.from("points_a_voir").insert({ ...champs, lieu_id: lieuId, ordre });
  }
  const r = await ecrire(requete);
  if (r.erreur) { erreur.textContent = `Enregistrement impossible : ${r.erreur}`; return; }
  fenetrePoint.close();
});

$("v-supprimer-point").addEventListener("click", async () => {
  if (!verifierEnLigne()) return;
  if (!confirmer($("v-supprimer-point"), "Confirmer la suppression")) return;
  const r = await ecrire(client.from("points_a_voir").delete().eq("id", pointEnCours.id));
  if (r.erreur) { $("v-erreur-point").textContent = `Suppression impossible : ${r.erreur}`; return; }
  fenetrePoint.close();
});


// ---------- Formulaire : un moment du programme ----------

const fenetreMoment = $("v-fenetre-moment");
let momentEnCours = null;

function ouvrirMoment(m) {
  if (!verifierEnLigne()) return;
  const l = lieuDe(etat.lieuId);
  momentEnCours = m;
  const dejaPris = new Set(momentsDe(l.id, etat.jour).map((x) => x.nom));
  $("v-titre-fenetre-moment").textContent = m ? "Moment" : `Nouveau moment · ${fmtCourt.format(versDate(etat.jour))}`;
  $("v-champ-nom-moment").value = m?.nom ?? (NOMS_MOMENTS.find((n) => !dejaPris.has(n)) ?? "");
  $("v-suggestions-moment").replaceChildren(...NOMS_MOMENTS.map((n) =>
    bouton("puce-texte", n, () => { $("v-champ-nom-moment").value = n; })));
  remplirPuces($("v-choix-mode"), "v-mode", Object.entries(MODES).map(([cle, mode]) => [cle, `${mode.icone} ${mode.texte}`]), m?.mode ?? "marche");
  // Changer de jour (seulement pour un moment existant)
  const jours = joursDuLieu(l, voyageDe(l.voyage_id));
  const choixJour = $("v-champ-jour-moment");
  choixJour.replaceChildren(...jours.map((j) => { const o = el("option", null, fmtCourt.format(versDate(j))); o.value = j; return o; }));
  choixJour.value = m?.jour ?? etat.jour;
  $("v-ligne-jour-moment").hidden = !m;
  $("v-erreur-moment").textContent = "";
  $("v-supprimer-moment").hidden = !m;
  preparerSuppression($("v-supprimer-moment"), "Supprimer");
  fenetreMoment.showModal();
}

$("v-enregistrer-moment").addEventListener("click", async () => {
  if (!verifierEnLigne()) return;
  const nom = $("v-champ-nom-moment").value.trim();
  if (!nom) { $("v-erreur-moment").textContent = "Donne un nom (ex. Matin)."; return; }
  const mode = valeurPuces("v-mode") ?? "marche";
  let requete;
  if (momentEnCours) {
    requete = client.from("moments").update({ nom, mode, jour: $("v-champ-jour-moment").value }).eq("id", momentEnCours.id);
  } else {
    const ordre = Math.max(-1, ...momentsDe(etat.lieuId, etat.jour).map((x) => x.ordre)) + 1;
    requete = client.from("moments").insert({ lieu_id: etat.lieuId, jour: etat.jour, nom, mode, ordre });
  }
  const r = await ecrire(requete);
  if (r.erreur) { $("v-erreur-moment").textContent = `Enregistrement impossible : ${r.erreur}`; return; }
  fenetreMoment.close();
});

$("v-supprimer-moment").addEventListener("click", async () => {
  if (!verifierEnLigne()) return;
  if (!confirmer($("v-supprimer-moment"), "Confirmer")) return;
  const r = await ecrire(client.from("moments").delete().eq("id", momentEnCours.id));
  if (r.erreur) { $("v-erreur-moment").textContent = `Suppression impossible : ${r.erreur}`; return; }
  fenetreMoment.close();
});


// ---------- Formulaire : une réservation (avec pièces jointes) ----------

const fenetreResa = $("v-fenetre-reservation");
let resaEnCours = null;

// prerempli (nouvelle réservation) : { type, lieu_id, debutJour, finJour }
function ouvrirReservation(r, prerempli = {}) {
  if (!r && !verifierEnLigne()) return;
  const v = voyageDe(r?.voyage_id ?? etat.voyageId);
  if (!v) return;
  resaEnCours = r;
  const type = r?.type ?? prerempli.type ?? "logement";
  $("v-titre-fenetre-resa").textContent = r ? "Réservation" : (type === "logement" ? "Nouveau logement" : "Nouvelle réservation");
  remplirPuces($("v-choix-type-resa"), "v-type-resa", Object.entries(TYPES_RESA), type);
  $("v-champ-titre-resa").value = r?.titre ?? "";
  const choixLieu = $("v-champ-lieu-resa");
  const lieux = lieuxDe(v.id);
  choixLieu.replaceChildren(el("option", null, lieux.length ? "—" : "Aucun lieu : ajoute-les dans l'onglet Lieux"),
    ...lieux.map((l) => { const o = el("option", null, l.nom); o.value = l.id; return o; }));
  choixLieu.options[0].value = "";
  choixLieu.value = r?.lieu_id ?? prerempli.lieu_id ?? (etat.ecran === "lieu" ? etat.lieuId : "") ?? "";
  $("v-champ-debut-jour").value = r?.debut?.slice(0, 10) ?? prerempli.debutJour ?? "";
  $("v-champ-debut-heure").value = r?.debut ? heureDe(r.debut) : "";
  $("v-champ-fin-jour").value = r?.fin?.slice(0, 10) ?? prerempli.finJour ?? "";
  $("v-champ-fin-heure").value = r?.fin ? heureDe(r.fin) : "";
  $("v-champ-code").value = r?.code ?? "";
  $("v-champ-adresse").value = r?.adresse ?? "";
  $("v-champ-lien-resa").value = r?.lien ?? "";
  majLienResa();
  $("v-champ-montant-resa").value = ecrireNombre(r?.montant);
  $("v-champ-devise-resa").value = r?.devise ?? "EUR";
  $("v-champ-paye").checked = Boolean(r?.paye);
  remplirPayePar($("v-choix-paye-par"), "v-paye-par-resa", r ? r.paye_par : null);
  remplirPour($("v-choix-pour-resa"), "v-pour-resa", r?.pour_qui);
  $("v-champ-notes-resa").value = r?.notes ?? "";
  remplirDevises(v.id);
  $("v-erreur-resa").textContent = "";
  $("v-supprimer-resa").hidden = !r;
  preparerSuppression($("v-supprimer-resa"), "Supprimer la réservation");
  $("v-enregistrer-resa").disabled = horsLigne;
  afficherPieces();
  $("v-champ-recherche-resa").value = "";
  $("v-resultats-resa").replaceChildren();
  fenetreResa.showModal();
  // Carte : sur la réservation si elle est placée, sinon sur son lieu (ou le premier du voyage)
  const c = carte("v-carte-form-resa", placerResa);
  c.invalidateSize();
  setTimeout(() => c.invalidateSize(), 200);
  placerResa(null);
  const lieu = lieuDe(Number(choixLieu.value)) ?? lieux[0];
  if (r?.latitude !== null && r?.latitude !== undefined) placerResa({ lat: r.latitude, lng: r.longitude }, 16);
  else if (lieu) c.setView([lieu.latitude, lieu.longitude], 13);
  else c.setView([46, 8], 4);
}

let positionResa = null;
let marqueResa = null;
function placerResa(position, zoom) {
  positionResa = position ? { lat: Number(position.lat.toFixed(6)), lng: Number(position.lng.toFixed(6)) } : null;
  const c = carte("v-carte-form-resa", placerResa);
  if (marqueResa) { marqueResa.remove(); marqueResa = null; }
  if (positionResa) {
    marqueResa = L.marker(positionResa, { icon: iconeEmoji(iconeType(valeurPuces("v-type-resa") ?? "autre")) }).addTo(c);
    if (zoom) c.setView(positionResa, zoom);
  }
  $("v-retirer-position-resa").hidden = !positionResa;
}
$("v-retirer-position-resa").addEventListener("click", () => placerResa(null));
brancherRecherche("v-champ-recherche-resa", "v-chercher-resa", "v-resultats-resa", (res) => {
  placerResa({ lat: Number(res.lat), lng: Number(res.lon) }, 16);
  if (!$("v-champ-adresse").value.trim()) $("v-champ-adresse").value = res.display_name.slice(0, 300);
});

// Propositions de devises : EUR et celles du voyage
function remplirDevises(voyageId) {
  const devises = new Set(["EUR", ...donnees.taux.filter((t) => t.voyage_id === voyageId).map((t) => t.devise)]);
  $("v-liste-devises").replaceChildren(...[...devises].map((d) => { const o = el("option"); o.value = d; return o; }));
}

// "2027-03-10" + "14:00" -> "2027-03-10T14:00:00" (heure locale de l'endroit, sans fuseau)
function dateHeure(jour, heure) { return jour ? `${jour}T${heure || "00:00"}:00` : null; }

$("v-enregistrer-resa").addEventListener("click", async () => {
  if (!verifierEnLigne()) return;
  const erreur = $("v-erreur-resa");
  const titre = $("v-champ-titre-resa").value.trim();
  const montant = lireNombre($("v-champ-montant-resa").value);
  const devise = lireDevise($("v-champ-devise-resa").value);
  const lien = $("v-champ-lien-resa").value.trim() || null;
  const debut = dateHeure($("v-champ-debut-jour").value, $("v-champ-debut-heure").value);
  const fin = dateHeure($("v-champ-fin-jour").value, $("v-champ-fin-heure").value);
  if (!titre) { erreur.textContent = "Donne un titre (ex. Riad Dar Zaman, Vol Bruxelles → Marrakech)."; return; }
  if (Number.isNaN(montant)) { erreur.textContent = "Prix invalide (ex. 420 ou 189,90)."; return; }
  if (!devise) { erreur.textContent = "Devise : 3 lettres (EUR, MAD, GBP…)."; return; }
  if (lien && !lienSur(lien)) { erreur.textContent = "Le lien doit commencer par https://"; return; }
  if (fin && !debut) { erreur.textContent = "Choisis aussi la date de début."; return; }
  if (debut && fin && fin < debut) { erreur.textContent = "La fin est avant le début."; return; }
  const champs = {
    type: valeurPuces("v-type-resa") ?? "autre", titre, lieu_id: Number($("v-champ-lieu-resa").value) || null,
    debut, fin, code: $("v-champ-code").value.trim() || null, adresse: $("v-champ-adresse").value.trim() || null,
    lien, montant, devise, paye: $("v-champ-paye").checked, paye_par: valeurPuces("v-paye-par-resa") || null,
    notes: $("v-champ-notes-resa").value.trim() || null, pour_qui: valeurPuces("v-pour-resa") || null,
    latitude: positionResa?.lat ?? null, longitude: positionResa?.lng ?? null,
  };
  const r = await ecrire(resaEnCours
    ? client.from("reservations").update(champs).eq("id", resaEnCours.id)
    : client.from("reservations").insert({ ...champs, voyage_id: etat.voyageId }).select().single());
  if (r.erreur) { erreur.textContent = `Enregistrement impossible : ${r.erreur}`; return; }
  if (resaEnCours) { fenetreResa.close(); return; }
  // Création : on reste dans la fiche pour ajouter tout de suite la confirmation en PDF
  donnees.reservations.push(r.data);
  resaEnCours = r.data;
  $("v-titre-fenetre-resa").textContent = "Réservation";
  $("v-supprimer-resa").hidden = false;
  afficherPieces();
  afficherMessage("Enregistré. Tu peux ajouter la confirmation (PDF ou photo).");
});

$("v-supprimer-resa").addEventListener("click", async () => {
  if (!verifierEnLigne()) return;
  if (!confirmer($("v-supprimer-resa"), "Confirmer : réservation et pièces jointes")) return;
  const echec = await supprimerFichiers(piecesDe(resaEnCours.id).map((p) => p.chemin));
  if (echec) { $("v-erreur-resa").textContent = `Suppression des pièces jointes impossible : ${echec}`; return; }
  const r = await ecrire(client.from("reservations").delete().eq("id", resaEnCours.id));
  if (r.erreur) { $("v-erreur-resa").textContent = `Suppression impossible : ${r.erreur}`; return; }
  fenetreResa.close();
});

// Pièces jointes : liens préparés à l'avance (sur iPhone, ouvrir un onglet doit suivre directement le toucher)
async function afficherPieces() {
  const zone = $("v-liste-pieces");
  const note = $("v-note-pieces");
  zone.replaceChildren();
  $("v-bloc-pieces").hidden = !resaEnCours;
  if (!resaEnCours) return;
  if (horsLigne) { note.textContent = "Pièces jointes indisponibles hors connexion."; return; }
  const pieces = piecesDe(resaEnCours.id);
  note.textContent = pieces.length ? "" : "Confirmation, billet, facture… (PDF ou photo, 5 Mo max)";
  if (!pieces.length) return;
  const resaAffichee = resaEnCours;
  const liens = await liensSignes(pieces.map((p) => p.chemin));
  if (resaEnCours !== resaAffichee) return;
  zone.replaceChildren(...pieces.map((p) => {
    const ligne = el("div", "ligne-piece");
    const a = el("a", null, `${p.chemin.endsWith(".pdf") ? "📄" : "🖼️"} ${p.nom_fichier}`);
    a.href = liens.get(p.chemin) ?? "#";
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    const retirer = bouton("petit", "×", async () => {
      if (!verifierEnLigne()) return;
      if (!confirmer(retirer, "Suppr. ?")) return;
      const echec = await supprimerFichiers([p.chemin]);
      if (echec) { $("v-erreur-resa").textContent = `Suppression impossible : ${echec}`; return; }
      const r = await ecrire(client.from("pieces_jointes").delete().eq("id", p.id));
      if (r.erreur) { $("v-erreur-resa").textContent = `Suppression impossible : ${r.erreur}`; return; }
      donnees.pieces = donnees.pieces.filter((x) => x.id !== p.id);
      afficherPieces();
    });
    retirer.setAttribute("aria-label", `Supprimer ${p.nom_fichier}`);
    ligne.append(a, retirer);
    return ligne;
  }));
}

$("v-champ-piece").addEventListener("change", async (e) => {
  const fichier = e.target.files[0];
  e.target.value = "";
  if (!fichier || !resaEnCours || !verifierEnLigne()) return;
  const erreur = $("v-erreur-resa");
  const note = $("v-note-pieces");
  erreur.textContent = "";
  const estPdf = fichier.type === "application/pdf";
  if (!estPdf && !fichier.type.startsWith("image/")) { erreur.textContent = "Seulement des PDF ou des photos."; return; }
  note.textContent = "Envoi…";
  let contenu = fichier;
  try {
    if (!estPdf) contenu = (await reduireImage(fichier, TAILLE_DOCUMENT, 0.8)).blob;
  } catch {
    note.textContent = "";
    erreur.textContent = "Cette image ne peut pas être lue (essaie en JPEG ou en capture d'écran).";
    return;
  }
  if (contenu.size > MAX_FICHIER) { note.textContent = ""; erreur.textContent = "Fichier trop lourd (5 Mo maximum)."; return; }
  const chemin = nomFichier(resaEnCours.voyage_id, estPdf ? ".pdf" : ".jpg");
  const envoi = await client.storage.from(SEAU).upload(chemin, contenu, { contentType: estPdf ? "application/pdf" : "image/jpeg" });
  if (envoi.error) { note.textContent = ""; erreur.textContent = `Envoi impossible : ${texteErreur(envoi.error)}`; return; }
  const r = await ecrire(client.from("pieces_jointes")
    .insert({ reservation_id: resaEnCours.id, chemin, nom_fichier: (fichier.name || "document").slice(0, 200) }).select().single());
  if (r.erreur) {
    await supprimerFichiers([chemin]);   // pas de fichier orphelin
    note.textContent = "";
    erreur.textContent = `Envoi impossible : ${r.erreur}`;
    return;
  }
  donnees.pieces.push(r.data);
  afficherPieces();
});


// ---------- Formulaire : une autre dépense ----------

const fenetreDepense = $("v-fenetre-depense");
let depenseEnCours = null;

function ouvrirDepense(d) {
  if (!verifierEnLigne()) return;
  depenseEnCours = d;
  $("v-titre-fenetre-depense").textContent = d ? "Dépense" : "Nouvelle dépense";
  $("v-champ-libelle").value = d?.libelle ?? "";
  remplirPuces($("v-choix-categorie"), "v-categorie", Object.entries(CATEGORIES), d?.categorie ?? "repas");
  $("v-champ-jour-depense").value = d?.jour ?? aujourdhui();
  $("v-champ-montant-depense").value = ecrireNombre(d?.montant);
  $("v-champ-devise-depense").value = d?.devise ?? "EUR";
  remplirPayePar($("v-choix-paye-par-depense"), "v-paye-par-depense", d ? d.paye_par : null);
  remplirPour($("v-choix-pour-depense"), "v-pour-depense", d?.pour_qui);
  remplirDevises(etat.voyageId);
  $("v-erreur-depense").textContent = "";
  $("v-supprimer-depense").hidden = !d;
  preparerSuppression($("v-supprimer-depense"), "Supprimer");
  fenetreDepense.showModal();
}

$("v-enregistrer-depense").addEventListener("click", async () => {
  if (!verifierEnLigne()) return;
  const erreur = $("v-erreur-depense");
  const libelle = $("v-champ-libelle").value.trim();
  const montant = lireNombre($("v-champ-montant-depense").value);
  const devise = lireDevise($("v-champ-devise-depense").value);
  if (!libelle) { erreur.textContent = "Donne un libellé (ex. Souk, Plein d'essence)."; return; }
  if (montant === null || Number.isNaN(montant)) { erreur.textContent = "Montant invalide (ex. 60 ou 12,50)."; return; }
  if (!devise) { erreur.textContent = "Devise : 3 lettres (EUR, MAD, GBP…)."; return; }
  const champs = {
    libelle, categorie: valeurPuces("v-categorie") ?? "autre", jour: $("v-champ-jour-depense").value || null,
    montant, devise, paye_par: valeurPuces("v-paye-par-depense") || null, pour_qui: valeurPuces("v-pour-depense") || null,
  };
  const r = await ecrire(depenseEnCours
    ? client.from("depenses_voyage").update(champs).eq("id", depenseEnCours.id)
    : client.from("depenses_voyage").insert({ ...champs, voyage_id: etat.voyageId }));
  if (r.erreur) { erreur.textContent = `Enregistrement impossible : ${r.erreur}`; return; }
  fenetreDepense.close();
});

$("v-supprimer-depense").addEventListener("click", async () => {
  if (!verifierEnLigne()) return;
  if (!confirmer($("v-supprimer-depense"), "Confirmer")) return;
  const r = await ecrire(client.from("depenses_voyage").delete().eq("id", depenseEnCours.id));
  if (r.erreur) { $("v-erreur-depense").textContent = `Suppression impossible : ${r.erreur}`; return; }
  fenetreDepense.close();
});


// ---------- Formulaire : un taux de change ----------

const fenetreTaux = $("v-fenetre-taux");
let tauxEnCours = null;

function ouvrirTaux(t, deviseProposee) {
  if (!verifierEnLigne()) return;
  tauxEnCours = t;
  $("v-champ-devise-taux").value = t?.devise ?? deviseProposee ?? "";
  $("v-champ-devise-taux").disabled = Boolean(t);
  $("v-champ-valeur-taux").value = ecrireNombre(t?.pour_un_euro);
  $("v-erreur-taux").textContent = "";
  $("v-supprimer-taux").hidden = !t;
  preparerSuppression($("v-supprimer-taux"), "Supprimer");
  fenetreTaux.showModal();
}

$("v-enregistrer-taux").addEventListener("click", async () => {
  if (!verifierEnLigne()) return;
  const erreur = $("v-erreur-taux");
  const devise = lireDevise($("v-champ-devise-taux").value);
  const valeur = lireNombre($("v-champ-valeur-taux").value, 4);
  if (!devise || devise === "EUR") { erreur.textContent = "Devise : 3 lettres, autre que EUR (ex. MAD)."; return; }
  if (!valeur) { erreur.textContent = "Taux invalide (ex. 10,9)."; return; }
  const r = await ecrire(tauxEnCours
    ? client.from("taux_devises").update({ pour_un_euro: valeur }).eq("voyage_id", tauxEnCours.voyage_id).eq("devise", tauxEnCours.devise)
    : client.from("taux_devises").insert({ voyage_id: etat.voyageId, devise, pour_un_euro: valeur }));
  if (r.erreur) {
    erreur.textContent = /duplicate|unique/i.test(r.erreur) ? `Il y a déjà un taux pour ${devise}.` : `Enregistrement impossible : ${r.erreur}`;
    return;
  }
  fenetreTaux.close();
});

$("v-supprimer-taux").addEventListener("click", async () => {
  if (!verifierEnLigne()) return;
  if (!confirmer($("v-supprimer-taux"), "Confirmer")) return;
  const r = await ecrire(client.from("taux_devises").delete().eq("voyage_id", tauxEnCours.voyage_id).eq("devise", tauxEnCours.devise));
  if (r.erreur) { $("v-erreur-taux").textContent = `Suppression impossible : ${r.erreur}`; return; }
  fenetreTaux.close();
});


// ---------- Randonnées : import d'un fichier GPX (ex. Komoot) ----------

const MAX_POINTS_TRACE = 1000;   // tracé allégé gardé dans la base (la base accepte jusqu'à 2000)
const SEUIL_DENIVELE = 3;        // m : on ignore les petites variations d'altitude (bruit du GPS)

// Distance entre deux points, en mètres (formule de haversine)
function distanceM(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

// Lit un GPX : nom, date, distance, dénivelé positif et tracé allégé ; null si illisible
function lireGpx(texte) {
  const doc = new DOMParser().parseFromString(texte, "application/xml");
  if (doc.getElementsByTagName("parsererror").length) return null;
  let balises = [...doc.getElementsByTagName("trkpt")];
  if (balises.length < 2) balises = [...doc.getElementsByTagName("rtept")];   // itinéraire planifié
  const points = balises.map((p) => ({
    lat: Number(p.getAttribute("lat")), lng: Number(p.getAttribute("lon")),
    ele: Number(p.getElementsByTagName("ele")[0]?.textContent ?? NaN),
    temps: p.getElementsByTagName("time")[0]?.textContent ?? "",
  })).filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180);
  if (points.length < 2) return null;

  let distance = 0;
  for (let i = 1; i < points.length; i++) distance += distanceM(points[i - 1], points[i]);
  // Dénivelé positif : on compte une montée seulement quand elle dépasse le seuil
  let montee = 0;
  let reference = null;
  for (const { ele } of points) {
    if (!Number.isFinite(ele)) continue;
    if (reference === null || ele < reference) reference = ele;
    else if (ele > reference + SEUIL_DENIVELE) { montee += ele - reference; reference = ele; }
  }
  const avecAltitude = points.some((p) => Number.isFinite(p.ele));
  const pas = Math.ceil(points.length / MAX_POINTS_TRACE);
  const trace = points.filter((_, i) => i % pas === 0 || i === points.length - 1)
    .map((p) => [Math.round(p.lat * 1e5) / 1e5, Math.round(p.lng * 1e5) / 1e5]);
  const nom = (doc.querySelector("trk > name")?.textContent || doc.querySelector("metadata > name")?.textContent || "").trim();
  const jour = /^\d{4}-\d{2}-\d{2}/.test(points[0].temps) ? points[0].temps.slice(0, 10) : null;
  return { nom, jour, distance_m: Math.round(distance), denivele_m: avecAltitude ? Math.round(montee) : null, trace };
}

$("v-champ-gpx").addEventListener("change", async (e) => {
  const fichier = e.target.files[0];
  e.target.value = "";
  const l = lieuDe(etat.lieuId);
  if (!fichier || !l || !verifierEnLigne()) return;
  if (fichier.size > 15 * 1024 * 1024) { afficherMessage("Fichier trop lourd pour un GPX."); return; }
  const gpx = lireGpx(await fichier.text());
  if (!gpx) { afficherMessage("Ce fichier n'est pas un GPX lisible (exporte la rando en GPX depuis Komoot)."); return; }
  // La date du fichier n'est gardée que si elle tombe pendant le séjour (un itinéraire planifié porte la date de l'export)
  const pendantSejour = gpx.jour && (!l.arrivee || gpx.jour >= l.arrivee) && (!l.depart || gpx.jour <= l.depart);
  ouvrirRando(null, {
    ...gpx, lieu_id: l.id, nom: (gpx.nom || fichier.name.replace(/\.gpx$/i, "")).slice(0, 120),
    jour: pendantSejour ? gpx.jour : l.arrivee,
  });
});

const fenetreRando = $("v-fenetre-rando");
let randoEnCours = null;    // rando enregistrée, ou null
let randoImportee = null;   // données lues dans le GPX (nouvelle rando)
const majLienRando = brancherLien("v-champ-lien-rando", "v-ouvrir-lien-rando");

function ouvrirRando(r, importee = null) {
  randoEnCours = r;
  randoImportee = importee;
  const source = r ?? importee;
  const l = lieuDe(source.lieu_id);
  const v = l && voyageDe(l.voyage_id);
  $("v-titre-fenetre-rando").textContent = r ? "Randonnée" : "Nouvelle randonnée";
  $("v-dans-lieu-rando").textContent = l ? `Dans : ${l.nom} · ${v?.titre ?? ""}` : "";
  $("v-champ-nom-rando").value = source.nom ?? "";
  $("v-champ-jour-rando").value = source.jour ?? "";
  $("v-champ-lien-rando").value = r?.lien ?? "";
  majLienRando();
  const stats = [source.distance_m !== null ? `${fmtKm.format(source.distance_m / 1000)} km` : "",
    source.denivele_m !== null ? `↗ ${source.denivele_m} m de dénivelé positif` : "altitude absente du fichier"].filter(Boolean);
  $("v-stats-rando").textContent = stats.join(" · ");
  $("v-erreur-rando").textContent = "";
  $("v-supprimer-rando").hidden = !r;
  preparerSuppression($("v-supprimer-rando"), "Supprimer la randonnée");
  $("v-enregistrer-rando").disabled = horsLigne;
  afficherPhotosRando();
  fenetreRando.showModal();
  // Aperçu du tracé
  const c = carte("v-carte-form-rando");
  c.calque.clearLayers();
  const trace = traceSure(source.trace);
  L.polyline(trace, { color: v?.couleur ?? COULEURS[0], weight: 4 }).addTo(c.calque);
  if (trace.length) L.marker(trace[0], { icon: iconeEmoji("🥾") }).addTo(c.calque);
  c.invalidateSize();
  setTimeout(() => cadrer(c, trace, 16), 200);
}

// Photos de la rando : seulement une fois la rando enregistrée
function afficherPhotosRando() {
  $("v-bloc-photos-rando").hidden = !randoEnCours;
  if (!randoEnCours) return;
  const photos = donnees.photos.filter((p) => p.randonnee_id === randoEnCours.id).sort((a, b) => a.id - b.id);
  $("v-titre-photos-rando").textContent = `Photos · ${photos.length}`;
  remplirGrille($("v-grille-photos-rando"), photos, false);
}

$("v-enregistrer-rando").addEventListener("click", async () => {
  if (!verifierEnLigne()) return;
  const erreur = $("v-erreur-rando");
  const nom = $("v-champ-nom-rando").value.trim();
  const lien = $("v-champ-lien-rando").value.trim() || null;
  if (!nom) { erreur.textContent = "Donne un nom à la randonnée."; return; }
  if (lien && !lienSur(lien)) { erreur.textContent = "Le lien doit commencer par https://"; return; }
  const champs = { nom, jour: $("v-champ-jour-rando").value || null, lien };
  const r = await ecrire(randoEnCours
    ? client.from("randonnees").update(champs).eq("id", randoEnCours.id)
    : client.from("randonnees").insert({
        ...champs, lieu_id: randoImportee.lieu_id, distance_m: randoImportee.distance_m,
        denivele_m: randoImportee.denivele_m, trace: randoImportee.trace,
      }).select().single());
  if (r.erreur) { erreur.textContent = `Enregistrement impossible : ${r.erreur}`; return; }
  if (randoEnCours) { fenetreRando.close(); return; }
  // Nouvelle rando : on reste dans la fiche pour ajouter tout de suite les photos
  donnees.randos.push(r.data);
  randoEnCours = r.data;
  randoImportee = null;
  $("v-titre-fenetre-rando").textContent = "Randonnée";
  $("v-supprimer-rando").hidden = false;
  afficherPhotosRando();
  afficherMessage("Enregistré. Tu peux ajouter les photos de la rando.");
});

$("v-supprimer-rando").addEventListener("click", async () => {
  if (!verifierEnLigne()) return;
  if (!confirmer($("v-supprimer-rando"), "Confirmer la suppression")) return;
  const r = await ecrire(client.from("randonnees").delete().eq("id", randoEnCours.id));
  if (r.erreur) { $("v-erreur-rando").textContent = `Suppression impossible : ${r.erreur}`; return; }
  fenetreRando.close();
});


// ---------- Photos : envoi et visionneuse ----------

$("v-champ-photos").addEventListener("change", (e) => {
  const fichiers = [...e.target.files];
  e.target.value = "";
  envoyerPhotos(fichiers, lieuDe(etat.lieuId), null, $("v-note-photos"));
});
$("v-champ-photos-rando").addEventListener("change", (e) => {
  const fichiers = [...e.target.files];
  e.target.value = "";
  if (randoEnCours) envoyerPhotos(fichiers, lieuDe(randoEnCours.lieu_id), randoEnCours.id, $("v-note-photos-rando"));
});

// Réduit et envoie des photos dans un lieu (et une rando de ce lieu si randoId)
async function envoyerPhotos(fichiers, l, randoId, note) {
  if (!fichiers.length || !l || !verifierEnLigne()) return;
  let reussies = 0;
  for (const [i, fichier] of fichiers.entries()) {
    note.textContent = `Envoi ${i + 1} / ${fichiers.length}…`;
    if (!fichier.type.startsWith("image/")) continue;
    let grande, petite;
    try {
      grande = await reduireImage(fichier, TAILLE_PHOTO, 0.82);
      petite = await reduireImage(fichier, TAILLE_MINIATURE, 0.7);
    } catch {
      afficherMessage(`Photo ${i + 1} illisible (essaie en JPEG).`);
      continue;
    }
    if (grande.blob.size > MAX_FICHIER) { afficherMessage(`Photo ${i + 1} trop lourde.`); continue; }
    const chemin = nomFichier(l.voyage_id, ".jpg");
    const cheminMini = chemin.replace(/\.jpg$/, "-mini.jpg");
    const options = { contentType: "image/jpeg" };
    const [envoi1, envoi2] = await Promise.all([
      client.storage.from(SEAU).upload(chemin, grande.blob, options),
      client.storage.from(SEAU).upload(cheminMini, petite.blob, options),
    ]);
    const ligne = envoi1.error || envoi2.error ? { error: envoi1.error ?? envoi2.error }
      : await client.from("photos_lieux").insert({
          lieu_id: l.id, randonnee_id: randoId, chemin, chemin_miniature: cheminMini, largeur: grande.largeur, hauteur: grande.hauteur,
        });
    if (ligne.error) {
      await supprimerFichiers([chemin, cheminMini]);   // pas de fichier orphelin
      note.textContent = "";
      afficherMessage(`Envoi impossible : ${texteErreur(ligne.error)}`);
      break;
    }
    reussies++;
  }
  note.textContent = "";
  if (reussies) afficherMessage(`${reussies} photo${reussies > 1 ? "s" : ""} ajoutée${reussies > 1 ? "s" : ""}.`);
  programmerChargement();
}

const visionneuse = $("v-visionneuse");
let photosVues = [];
let rangVu = 0;

function ouvrirVisionneuse(photos, rang) {
  photosVues = [...photos];
  rangVu = rang;
  preparerSuppression($("v-supprimer-photo"), "Supprimer");
  montrerPhoto();
  visionneuse.showModal();
}
async function montrerPhoto() {
  const photo = photosVues[rangVu];
  if (!photo) { visionneuse.close(); return; }
  $("v-compteur-photo").textContent = `${rangVu + 1} / ${photosVues.length}`;
  $("v-photo-precedente").disabled = rangVu === 0;
  $("v-photo-suivante").disabled = rangVu === photosVues.length - 1;
  const image = $("v-image-grande");
  image.removeAttribute("src");
  // D'abord la miniature (déjà chargée), puis la grande photo
  const liens = await liensSignes([photo.chemin_miniature, photo.chemin]);
  if (photosVues[rangVu] !== photo) return;
  image.src = liens.get(photo.chemin_miniature) ?? "";
  const grande = new Image();
  grande.onload = () => { if (photosVues[rangVu] === photo) image.src = grande.src; };
  grande.src = liens.get(photo.chemin) ?? "";
}
$("v-photo-precedente").addEventListener("click", () => { rangVu--; preparerSuppression($("v-supprimer-photo"), "Supprimer"); montrerPhoto(); });
$("v-photo-suivante").addEventListener("click", () => { rangVu++; preparerSuppression($("v-supprimer-photo"), "Supprimer"); montrerPhoto(); });
$("v-fermer-photo").addEventListener("click", () => visionneuse.close());
// Glisser le doigt à gauche / à droite pour changer de photo
let departDoigt = null;
visionneuse.addEventListener("touchstart", (e) => { departDoigt = e.touches[0].clientX; }, { passive: true });
visionneuse.addEventListener("touchend", (e) => {
  if (departDoigt === null) return;
  const ecart = e.changedTouches[0].clientX - departDoigt;
  departDoigt = null;
  if (Math.abs(ecart) < 60) return;
  if (ecart < 0 && rangVu < photosVues.length - 1) { rangVu++; montrerPhoto(); }
  if (ecart > 0 && rangVu > 0) { rangVu--; montrerPhoto(); }
});
$("v-supprimer-photo").addEventListener("click", async () => {
  if (!verifierEnLigne()) return;
  const b = $("v-supprimer-photo");
  if (!confirmer(b, "Confirmer")) return;
  const photo = photosVues[rangVu];
  const echec = await supprimerFichiers([photo.chemin, photo.chemin_miniature]);
  if (echec) { afficherMessage(`Suppression impossible : ${echec}`); return; }
  const r = await ecrire(client.from("photos_lieux").delete().eq("id", photo.id));
  if (r.erreur) { afficherMessage(`Suppression impossible : ${r.erreur}`); return; }
  photosVues.splice(rangVu, 1);
  rangVu = Math.min(rangVu, photosVues.length - 1);
  preparerSuppression(b, "Supprimer");
  montrerPhoto();
});


// ---------- Ligne du temps sous la carte d'un voyage ----------

let ligneTemps = { voyageId: null, rang: 0 };   // rang 0 = tout le voyage, 1 = J1…

// Jours du voyage (dates du voyage, sinon celles des étapes), 120 jours au plus
function joursDuVoyage(v) {
  const lieux = lieuxDe(v.id);
  const debut = v.date_debut ?? lieux.map((l) => l.arrivee).filter(Boolean).sort()[0];
  const fin = v.date_fin ?? lieux.map((l) => l.depart ?? l.arrivee).filter(Boolean).sort().at(-1) ?? debut;
  const jours = [];
  if (debut) for (let j = debut; j <= fin && jours.length < 120; j = ajouterJours(j, 1)) jours.push(j);
  return jours;
}

function majLigneTemps(jours, jour) {
  $("v-ligne-temps").hidden = jours.length < 2;
  const curseur = $("v-curseur-jour");
  curseur.max = String(jours.length);
  curseur.value = String(ligneTemps.rang);
  $("v-libelle-jour").textContent = jour ? `J${ligneTemps.rang} · ${fmtCourt.format(versDate(jour))}` : "Tout le voyage";
  $("v-jour-precedent").disabled = ligneTemps.rang === 0;
  $("v-jour-suivant").disabled = ligneTemps.rang >= jours.length;
}
function allerAuJour(rang) {
  ligneTemps.rang = Math.max(0, rang);
  afficher();
}
$("v-curseur-jour").addEventListener("input", (e) => allerAuJour(Number(e.target.value)));
$("v-jour-precedent").addEventListener("click", () => allerAuJour(ligneTemps.rang - 1));
$("v-jour-suivant").addEventListener("click", () => allerAuJour(ligneTemps.rang + 1));


// ---------- Les comptes entre vous ----------

// Ce que la 1re personne doit à la 2e (négatif : l'inverse). On compte ce qui est déjà payé.
// Payé par Emma pour les deux → Mattia doit la moitié ; pour Mattia seul → tout ; Commun → rien.
function calculerComptes(v) {
  if (membres.length !== 2) return null;
  const [a, b] = membres.map((m) => m.user_id);
  const lignes = [
    ...reservationsDe(v.id).filter((r) => r.montant !== null && r.paye),
    ...depensesDe(v.id),   // remboursements compris : « payé par Mattia pour Emma »
  ];
  let aDoitAB = 0;
  let manque = false;
  for (const x of lignes) {
    if (x.paye_par !== a && x.paye_par !== b) continue;
    const montant = enEuros(x.montant, x.devise, v.id);
    if (montant === null) { manque = true; continue; }
    const autre = x.paye_par === a ? b : a;
    const part = !x.pour_qui ? montant / 2 : (x.pour_qui === autre ? montant : 0);
    aDoitAB += x.paye_par === b ? part : -part;
  }
  return { a, b, solde: Math.round(aDoitAB * 100) / 100, manque };
}

function blocComptes(v) {
  const bloc = el("div", "bloc-section");
  bloc.append(el("h3", null, "Les comptes"));
  const comptes = calculerComptes(v);
  if (!comptes) return bloc;
  const carteC = el("div", "carte-budget");
  const debiteur = comptes.solde > 0 ? comptes.a : comptes.b;
  const creancier = comptes.solde > 0 ? comptes.b : comptes.a;
  const montant = Math.abs(comptes.solde);
  if (montant < 0.01) {
    carteC.append(el("strong", null, "Vous êtes quittes ✅"));
  } else {
    carteC.append(el("strong", null, `${prenomDe(debiteur)} doit ${euros(montant)} à ${prenomDe(creancier)}`));
    const regle = bouton("bouton-clair", "C'est réglé", async () => {
      if (!verifierEnLigne() || !confirmer(regle, `Confirmer : ${euros(montant)} remboursés`)) return;
      const r = await ecrire(client.from("depenses_voyage").insert({
        voyage_id: v.id, libelle: "Remboursement", categorie: "reglement", jour: aujourdhui(),
        montant, devise: "EUR", paye_par: debiteur, pour_qui: creancier,
      }));
      if (r.erreur) afficherMessage(`Enregistrement impossible : ${r.erreur}`);
    });
    carteC.append(regle);
  }
  carteC.append(el("span", "detail", "On compte ce qui est déjà payé. « Commun » = compte commun : personne ne doit rien."));
  if (comptes.manque) carteC.append(el("span", "detail", "Certains montants n'ont pas de taux de change et ne sont pas comptés."));
  bloc.append(carteC);
  // Remboursements déjà faits
  const reglements = depensesDe(v.id).filter((d) => d.categorie === "reglement");
  if (reglements.length) {
    const groupe = el("div", "groupe");
    for (const d of reglements) {
      const ligne = el("div", "ligne-piece");
      ligne.append(el("span", "texte-carte",
        `↩ ${d.jour ? fmtJourMois.format(versDate(d.jour)) : ""} · ${prenomDe(d.paye_par)} → ${prenomDe(d.pour_qui)} · ${formatMontant(d.montant, d.devise)}`));
      const retirer = bouton("petit", "×", async () => {
        if (!verifierEnLigne() || !confirmer(retirer, "Suppr. ?")) return;
        const r = await ecrire(client.from("depenses_voyage").delete().eq("id", d.id));
        if (r.erreur) afficherMessage(`Suppression impossible : ${r.erreur}`);
      });
      retirer.setAttribute("aria-label", "Annuler ce remboursement");
      ligne.append(retirer);
      groupe.append(ligne);
    }
    bloc.append(groupe);
  }
  return bloc;
}


// ---------- Valise ----------

let filtreValise = null;   // null = tout, sinon user_id, ou "" pour Commun

function afficherValise(v) {
  const objets = donnees.valise.filter((o) => o.voyage_id === v.id);
  const zone = $("v-partie-valise");
  const prets = objets.filter((o) => o.coche).length;
  const elements = [];
  const entete = el("div", "entete-section");
  entete.append(el("p", "resume-ligne", objets.length ? `${prets} / ${objets.length} prêts` : "Valise vide"),
    bouton("lien", "Depuis un modèle", () => ouvrirModeles()));
  elements.push(entete);
  if (objets.length) {
    const barre = el("span", "barre-budget");
    const rempli = el("span");
    rempli.style.width = `${(prets / objets.length) * 100}%`;
    barre.append(rempli);
    elements.push(barre);
    // Filtre : tout, ou les affaires d'une personne
    const filtres = el("div", "puces-texte");
    for (const [valeur, texte] of [[null, "Tout"], ...membres.map((m) => [m.user_id, m.prenom]), ["", "Commun"]]) {
      const b = bouton("puce-texte", texte, () => { filtreValise = valeur; afficher(); });
      b.setAttribute("aria-pressed", String(filtreValise === valeur));
      filtres.append(b);
    }
    elements.push(filtres);
  } else {
    elements.push(el("p", "note", "Commence avec un modèle (Plage, Rando, Ville, Hiver…) ou touche + pour ajouter un objet."));
  }
  const affiches = objets.filter((o) => filtreValise === null || (o.a_qui ?? "") === filtreValise);
  for (const [rubrique, titre] of Object.entries(RUBRIQUES)) {
    const liste = affiches.filter((o) => o.rubrique === rubrique)
      .sort((x, y) => Number(x.coche) - Number(y.coche) || x.nom.localeCompare(y.nom, "fr"));
    if (!liste.length) continue;
    elements.push(el("h3", "titre-rubrique", titre));
    const groupe = el("div", "groupe");
    for (const o of liste) groupe.append(ligneObjet(o));
    elements.push(groupe);
  }
  zone.replaceChildren(...elements);
}

function ligneObjet(o) {
  const ligne = el("div", `ligne-objet${o.coche ? " coche" : ""}`);
  const case_ = bouton("case-objet", o.coche ? "✓" : "", async () => {
    if (!verifierEnLigne()) return;
    const r = await ecrire(client.from("valise_objets").update({ coche: !o.coche }).eq("id", o.id));
    if (r.erreur) afficherMessage(`Enregistrement impossible : ${r.erreur}`);
  });
  case_.setAttribute("aria-label", o.coche ? `${o.nom} : prêt (toucher pour décocher)` : `${o.nom} : à préparer`);
  case_.setAttribute("aria-pressed", String(o.coche));
  const ouvrir = bouton("ouvrir-objet", null, () => ouvrirObjet(o));
  ouvrir.append(el("span", "nom-objet", o.nom));
  const qui = el("span", "qui-objet", prenomDe(o.a_qui));
  qui.style.setProperty("--couleur", couleurPayeur(o.a_qui));
  ouvrir.append(qui);
  ligne.append(case_, ouvrir);
  return ligne;
}

const fenetreObjet = $("v-fenetre-objet");
let objetEnCours = null;

function ouvrirObjet(o) {
  if (!verifierEnLigne()) return;
  objetEnCours = o;
  $("v-titre-fenetre-objet").textContent = o ? "Objet" : "Nouvel objet";
  $("v-champ-nom-objet").value = o?.nom ?? "";
  remplirPuces($("v-choix-rubrique"), "v-rubrique", Object.entries(RUBRIQUES), o?.rubrique ?? "divers");
  remplirPayePar($("v-choix-a-qui"), "v-a-qui", o ? o.a_qui : (filtreValise || null));
  $("v-erreur-objet").textContent = "";
  $("v-supprimer-objet").hidden = !o;
  preparerSuppression($("v-supprimer-objet"), "Supprimer");
  fenetreObjet.showModal();
}

$("v-enregistrer-objet").addEventListener("click", async () => {
  if (!verifierEnLigne()) return;
  const nom = $("v-champ-nom-objet").value.trim();
  if (!nom) { $("v-erreur-objet").textContent = "Donne un nom (ex. Maillot de bain)."; return; }
  const champs = { nom, rubrique: valeurPuces("v-rubrique") ?? "divers", a_qui: valeurPuces("v-a-qui") || null };
  const r = await ecrire(objetEnCours
    ? client.from("valise_objets").update(champs).eq("id", objetEnCours.id)
    : client.from("valise_objets").insert({ ...champs, voyage_id: etat.voyageId }));
  if (r.erreur) { $("v-erreur-objet").textContent = `Enregistrement impossible : ${r.erreur}`; return; }
  fenetreObjet.close();
});

$("v-supprimer-objet").addEventListener("click", async () => {
  if (!verifierEnLigne() || !confirmer($("v-supprimer-objet"), "Confirmer")) return;
  const r = await ecrire(client.from("valise_objets").delete().eq("id", objetEnCours.id));
  if (r.erreur) { $("v-erreur-objet").textContent = `Suppression impossible : ${r.erreur}`; return; }
  fenetreObjet.close();
});

// Choisir un ou plusieurs modèles à ajouter à la valise du voyage
const fenetreModeles = $("v-fenetre-modeles");

function ouvrirModeles() {
  if (!verifierEnLigne()) return;
  afficherListeModeles();
  fenetreModeles.showModal();
}
function afficherListeModeles() {
  const modeles = [...donnees.modeles].sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
  const coches = new Set([...document.querySelectorAll('input[name="v-modele"]:checked')].map((c) => Number(c.value)));
  $("v-liste-modeles").replaceChildren(...(modeles.length ? modeles.map((m) => {
    const ligne = el("div", "ligne-modele");
    const label = el("label", "choix-modele");
    const coche = el("input");
    coche.type = "checkbox";
    coche.name = "v-modele";
    coche.value = m.id;
    coche.checked = coches.has(m.id);
    const nb = donnees.modelesObjets.filter((o) => o.modele_id === m.id).length;
    label.append(coche, el("span", null, `${m.nom} · ${nb} objet${nb > 1 ? "s" : ""}`));
    ligne.append(label, bouton("lien", "Modifier", () => ouvrirModele(m)));
    return ligne;
  }) : [el("p", "note", "Aucun modèle. Touche « Nouveau modèle ».")]));
}

$("v-ajouter-modeles").addEventListener("click", async () => {
  if (!verifierEnLigne()) return;
  const ids = [...document.querySelectorAll('input[name="v-modele"]:checked')].map((c) => Number(c.value));
  if (!ids.length) { afficherMessage("Coche au moins un modèle."); return; }
  // On n'ajoute pas un objet déjà dans la valise (même nom)
  const deja = new Set(donnees.valise.filter((o) => o.voyage_id === etat.voyageId).map((o) => o.nom.toLowerCase()));
  const nouveaux = [];
  for (const o of donnees.modelesObjets.filter((x) => ids.includes(x.modele_id))) {
    if (deja.has(o.nom.toLowerCase())) continue;
    deja.add(o.nom.toLowerCase());
    nouveaux.push({ voyage_id: etat.voyageId, nom: o.nom, rubrique: o.rubrique });
  }
  if (nouveaux.length) {
    const r = await ecrire(client.from("valise_objets").insert(nouveaux));
    if (r.erreur) { afficherMessage(`Ajout impossible : ${r.erreur}`); return; }
  }
  fenetreModeles.close();
  afficherMessage(nouveaux.length ? `${nouveaux.length} objet${nouveaux.length > 1 ? "s" : ""} ajouté${nouveaux.length > 1 ? "s" : ""}.` : "Tout était déjà dans la valise.");
});
$("v-nouveau-modele").addEventListener("click", () => ouvrirModele(null));
$("v-fermer-modeles").addEventListener("click", () => fenetreModeles.close());

// Modifier un modèle : son nom et ses objets
const fenetreModele = $("v-fenetre-modele");
let modeleEnCours = null;

function ouvrirModele(m) {
  if (!verifierEnLigne()) return;
  modeleEnCours = m;
  $("v-titre-fenetre-modele").textContent = m ? "Modèle" : "Nouveau modèle";
  $("v-champ-nom-modele").value = m?.nom ?? "";
  $("v-erreur-modele").textContent = "";
  $("v-supprimer-modele").hidden = !m;
  preparerSuppression($("v-supprimer-modele"), "Supprimer le modèle");
  const choix = $("v-rubrique-objet-modele");
  choix.replaceChildren(...Object.entries(RUBRIQUES).map(([cle, texte]) => { const o = el("option", null, texte); o.value = cle; return o; }));
  afficherObjetsModele();
  fenetreModele.showModal();
}
function afficherObjetsModele() {
  $("v-bloc-objets-modele").hidden = !modeleEnCours;
  if (!modeleEnCours) return;
  const objets = donnees.modelesObjets.filter((o) => o.modele_id === modeleEnCours.id)
    .sort((a, b) => a.rubrique.localeCompare(b.rubrique) || a.nom.localeCompare(b.nom, "fr"));
  $("v-liste-objets-modele").replaceChildren(...objets.map((o) => {
    const ligne = el("div", "ligne-piece");
    ligne.append(el("span", "texte-carte", `${emojiDe(RUBRIQUES[o.rubrique])} ${o.nom}`));
    const retirer = bouton("petit", "×", async () => {
      if (!verifierEnLigne()) return;
      const r = await ecrire(client.from("valise_modeles_objets").delete().eq("id", o.id));
      if (r.erreur) $("v-erreur-modele").textContent = `Suppression impossible : ${r.erreur}`;
    });
    retirer.setAttribute("aria-label", `Retirer ${o.nom}`);
    ligne.append(retirer);
    return ligne;
  }));
}

$("v-enregistrer-modele").addEventListener("click", async () => {
  if (!verifierEnLigne()) return;
  const nom = $("v-champ-nom-modele").value.trim();
  if (!nom) { $("v-erreur-modele").textContent = "Donne un nom (ex. Ski)."; return; }
  const r = await ecrire(modeleEnCours
    ? client.from("valise_modeles").update({ nom }).eq("id", modeleEnCours.id)
    : client.from("valise_modeles").insert({ nom }).select().single());
  if (r.erreur) {
    $("v-erreur-modele").textContent = /duplicate|unique/i.test(r.erreur) ? "Ce nom existe déjà." : `Enregistrement impossible : ${r.erreur}`;
    return;
  }
  if (modeleEnCours) { fenetreModele.close(); return; }
  // Nouveau modèle : on reste pour ajouter ses objets
  donnees.modeles.push(r.data);
  modeleEnCours = r.data;
  $("v-titre-fenetre-modele").textContent = "Modèle";
  $("v-supprimer-modele").hidden = false;
  afficherObjetsModele();
});

$("v-ajouter-objet-modele").addEventListener("click", async () => {
  if (!verifierEnLigne() || !modeleEnCours) return;
  const nom = $("v-champ-objet-modele").value.trim();
  if (!nom) return;
  const r = await ecrire(client.from("valise_modeles_objets")
    .insert({ modele_id: modeleEnCours.id, nom, rubrique: $("v-rubrique-objet-modele").value }));
  if (r.erreur) {
    $("v-erreur-modele").textContent = /duplicate|unique/i.test(r.erreur) ? "Cet objet est déjà dans le modèle." : `Ajout impossible : ${r.erreur}`;
    return;
  }
  $("v-champ-objet-modele").value = "";
  $("v-erreur-modele").textContent = "";
});

$("v-supprimer-modele").addEventListener("click", async () => {
  if (!verifierEnLigne() || !confirmer($("v-supprimer-modele"), "Confirmer : le modèle et ses objets")) return;
  const r = await ecrire(client.from("valise_modeles").delete().eq("id", modeleEnCours.id));
  if (r.erreur) { $("v-erreur-modele").textContent = `Suppression impossible : ${r.erreur}`; return; }
  fenetreModele.close();
});


// ---------- Carnet de bord : un texte par jour + la photo du jour ----------

const carnetDe = (voyageId, jour) => donnees.carnet.find((c) => c.voyage_id === voyageId && c.jour === jour);

function afficherCarnet(v) {
  const zone = $("v-partie-carnet");
  const jours = [...new Set([...joursDuVoyage(v), ...donnees.carnet.filter((c) => c.voyage_id === v.id).map((c) => c.jour)])].sort();
  if (!jours.length) {
    zone.replaceChildren(el("p", "vide-onglet", "Ajoute les dates du voyage (Modifier) pour écrire le carnet jour par jour."));
    return;
  }
  const vignettes = [];
  zone.replaceChildren(...jours.map((jour, i) => {
    const entree = carnetDe(v.id, jour);
    const carteJ = bouton("carte-jour", null, () => ouvrirJour(v, jour));
    const vignette = el("span", "vignette-jour");
    const photo = entree?.photo_id ? donnees.photos.find((p) => p.id === entree.photo_id) : null;
    if (photo) vignettes.push([vignette, photo.chemin_miniature]);
    else vignette.textContent = "📓";
    const texte = el("span", "texte-carte");
    texte.append(el("strong", null, `J${i + 1} · ${fmtCourt.format(versDate(jour))}`),
      el("span", `detail trois-lignes${entree?.texte ? "" : " discret-texte"}`, entree?.texte || "Écrire…"));
    carteJ.append(vignette, texte);
    return carteJ;
  }));
  afficherCouvertures(vignettes);
}

const fenetreCarnet = $("v-fenetre-carnet");
let jourEnCours = null;   // { voyageId, jour, entree }
let photoDuJour = null;

function ouvrirJour(v, jour) {
  const entree = carnetDe(v.id, jour);
  jourEnCours = { voyageId: v.id, jour, entree };
  photoDuJour = entree?.photo_id ?? null;
  $("v-titre-fenetre-carnet").textContent = fmtLong.format(versDate(jour));
  $("v-champ-carnet").value = entree?.texte ?? "";
  $("v-erreur-carnet").textContent = "";
  $("v-supprimer-carnet").hidden = !entree;
  preparerSuppression($("v-supprimer-carnet"), "Effacer ce jour");
  $("v-enregistrer-carnet").disabled = horsLigne;
  afficherChoixPhotoDuJour(v);
  fenetreCarnet.showModal();
}

// Photos du voyage (celles du jour d'abord si les randos sont datées) ; toucher = choisir
function afficherChoixPhotoDuJour(v) {
  const grille = $("v-photos-carnet");
  const photos = photosDuVoyage(v.id);
  if (horsLigne) { grille.replaceChildren(el("p", "note", "Photos indisponibles hors connexion.")); return; }
  if (!photos.length) { grille.replaceChildren(el("p", "note", "Ajoute des photos dans les lieux du voyage pour en choisir une.")); return; }
  const aucune = bouton("case-photo case-aucune", "Aucune", () => { photoDuJour = null; afficherChoixPhotoDuJour(v); });
  aucune.setAttribute("aria-pressed", String(photoDuJour === null));
  const cases = photos.map((photo) => {
    const caseImage = bouton("case-photo", null, () => { photoDuJour = photo.id; afficherChoixPhotoDuJour(v); });
    caseImage.setAttribute("aria-pressed", String(photoDuJour === photo.id));
    caseImage.setAttribute("aria-label", "Choisir cette photo");
    return [caseImage, photo];
  });
  grille.replaceChildren(aucune, ...cases.map(([c]) => c));
  liensSignes(photos.map((p) => p.chemin_miniature)).then((liens) => {
    for (const [caseImage, photo] of cases) {
      const lien = liens.get(photo.chemin_miniature);
      if (!lien) continue;
      const image = el("img");
      image.src = lien;
      image.alt = "";
      image.loading = "lazy";
      caseImage.replaceChildren(image);
    }
  });
}

$("v-enregistrer-carnet").addEventListener("click", async () => {
  if (!verifierEnLigne()) return;
  const { voyageId, jour, entree } = jourEnCours;
  const champs = { texte: $("v-champ-carnet").value.trim() || null, photo_id: photoDuJour };
  const r = await ecrire(entree
    ? client.from("carnet_jours").update(champs).eq("voyage_id", voyageId).eq("jour", jour)
    : client.from("carnet_jours").insert({ ...champs, voyage_id: voyageId, jour }));
  if (r.erreur) { $("v-erreur-carnet").textContent = `Enregistrement impossible : ${r.erreur}`; return; }
  fenetreCarnet.close();
});

$("v-supprimer-carnet").addEventListener("click", async () => {
  if (!verifierEnLigne() || !confirmer($("v-supprimer-carnet"), "Confirmer")) return;
  const r = await ecrire(client.from("carnet_jours").delete().eq("voyage_id", jourEnCours.voyageId).eq("jour", jourEnCours.jour));
  if (r.erreur) { $("v-erreur-carnet").textContent = `Suppression impossible : ${r.erreur}`; return; }
  fenetreCarnet.close();
});


// ---------- Statistiques ----------

const drapeau = (code) => String.fromCodePoint(...code.toUpperCase().split("").map((c) => 127397 + c.charCodeAt(0)));
const nomsPays = new Intl.DisplayNames(["fr"], { type: "region" });
const enPoint = ([lat, lng]) => ({ lat, lng });

// Km parcourus à vol d'oiseau : le trajet entre les étapes + les sorties à la journée (aller-retour ou boucle)
function kmParcourus(v) {
  const lieux = lieuxDe(v.id);
  let metres = 0;
  const avance = lieux.filter((l) => !l.sortie_journee).map(positionAffichee);
  for (let i = 1; i < avance.length; i++) metres += distanceM(enPoint(avance[i - 1]), enPoint(avance[i]));
  for (const g of groupesSorties(lieux)) {
    const tour = [positionAffichee(g.base), ...g.etapes.map(positionAffichee), positionAffichee(g.base)];
    for (let i = 1; i < tour.length; i++) metres += distanceM(enPoint(tour[i - 1]), enPoint(tour[i]));
  }
  return metres / 1000;
}

function chiffresDe(v) {
  const lieux = lieuxDe(v.id);
  const randos = lieux.flatMap((l) => randosDe(l.id));
  return {
    nuits: v.date_debut && v.date_fin ? joursEntre(v.date_debut, v.date_fin) : 0,
    km: kmParcourus(v),
    kmRando: randos.reduce((t, r) => t + (r.distance_m ?? 0), 0) / 1000,
    denivele: randos.reduce((t, r) => t + (r.denivele_m ?? 0), 0),
    pays: new Set(lieux.map((l) => l.pays).filter(Boolean)),
  };
}

function afficherStats() {
  const voyages = [...donnees.voyages].sort((a, b) => (b.date_debut ?? "9999").localeCompare(a.date_debut ?? "9999"));
  const parVoyage = voyages.map((v) => [v, chiffresDe(v)]);
  const somme = (cle) => parVoyage.reduce((t, [, c]) => t + c[cle], 0);
  const pays = new Set(parVoyage.flatMap(([, c]) => [...c.pays]));
  const fmt0 = new Intl.NumberFormat("fr-BE", { maximumFractionDigits: 0 });
  const tuile = (emoji, valeur, texte) => {
    const c = el("div", "case-budget");
    c.append(el("span", "detail", `${emoji} ${texte}`), el("strong", null, valeur));
    return c;
  };
  const grille = el("div", "grille-budget");
  grille.append(tuile("🧳", String(voyages.length), "voyages"), tuile("🌍", String(pays.size), "pays"),
    tuile("🌙", fmt0.format(somme("nuits")), "nuits"), tuile("🚗", `${fmt0.format(somme("km"))} km`, "parcourus (vol d'oiseau)"),
    tuile("🥾", `${fmtKm.format(somme("kmRando"))} km`, "de rando"), tuile("⛰️", `${fmt0.format(somme("denivele"))} m`, "de dénivelé"));
  const elements = [grille];

  // Pays visités
  const blocPays = el("div", "bloc-section");
  blocPays.append(el("h3", null, "Pays"));
  blocPays.append(pays.size
    ? el("p", "liste-pays", [...pays].sort().map((c) => `${drapeau(c)} ${nomsPays.of(c.toUpperCase())}`).join("   "))
    : el("p", "note", "Pas encore de pays connu."));
  const sansPays = donnees.lieux.filter((l) => !l.pays);
  if (sansPays.length) {
    const b = bouton("bouton-clair", `Compléter les pays (${sansPays.length} lieu${sansPays.length > 1 ? "x" : ""})`, () => completerPays(b));
    blocPays.append(b, el("p", "note", "Retrouve le pays de chaque lieu avec OpenStreetMap, un lieu par seconde."));
  }
  elements.push(blocPays);

  // Par voyage
  const blocVoyages = el("div", "bloc-section");
  blocVoyages.append(el("h3", null, "Par voyage"));
  const groupe = el("div", "groupe");
  for (const [v, c] of parVoyage) {
    const ligne = bouton("ligne-depense", null, () => allerA({ ecran: "voyage", voyageId: v.id, partie: "lieux" }));
    const texte = el("span", "texte-carte");
    texte.append(el("strong", null, `${[...c.pays].map(drapeau).join(" ")} ${v.titre}`.trim()),
      el("span", "detail", [periode(v.date_debut, v.date_fin), c.nuits ? `${c.nuits} nuit${c.nuits > 1 ? "s" : ""}` : "",
        c.km ? `${fmt0.format(c.km)} km` : "", c.kmRando ? `🥾 ${fmtKm.format(c.kmRando)} km · ↗ ${fmt0.format(c.denivele)} m` : ""].filter(Boolean).join(" · ")));
    ligne.append(texte);
    groupe.append(ligne);
  }
  blocVoyages.append(voyages.length ? groupe : el("p", "note", "Aucun voyage."));
  elements.push(blocVoyages);
  $("v-contenu-stats").replaceChildren(...elements);
}

// Pays des lieux déjà créés : recherche inverse Nominatim, une par seconde (règle de Nominatim)
let completionEnCours = false;
async function completerPays(b) {
  if (completionEnCours || !verifierEnLigne()) return;
  completionEnCours = true;
  b.disabled = true;
  const lieux = donnees.lieux.filter((l) => !l.pays);
  let faits = 0;
  try {
    for (const l of lieux) {
      b.textContent = `Recherche ${faits + 1} / ${lieux.length}…`;
      const attente = 1100 - (Date.now() - derniereRecherche);
      if (attente > 0) await pause(attente);
      derniereRecherche = Date.now();
      const params = new URLSearchParams({ lat: l.latitude, lon: l.longitude, format: "jsonv2", zoom: "3", "accept-language": "fr" });
      const reponse = await fetch(`https://nominatim.openstreetmap.org/reverse?${params}`);
      if (!reponse.ok) throw new Error(`erreur ${reponse.status}`);
      const code = codePays((await reponse.json()).address?.country_code);
      if (code) {
        const { error } = await client.from("lieux").update({ pays: code }).eq("id", l.id);
        if (error) throw error;
      }
      faits++;
    }
    afficherMessage(`Pays complétés (${faits} lieu${faits > 1 ? "x" : ""}).`);
  } catch (erreur) {
    afficherMessage(`Arrêté après ${faits} lieu${faits > 1 ? "x" : ""} : ${texteErreur(erreur)}`);
  } finally {
    completionEnCours = false;
    programmerChargement();
  }
}

$("v-bouton-stats").addEventListener("click", () => allerA({ ecran: "stats" }));


// ---------- Carnet de voyage à imprimer (ou enregistrer en PDF) ----------

const apercu = $("v-apercu");

async function ouvrirApercu(v) {
  $("v-rangement-apercu").append($("v-carte-apercu"));   // la carte d'aperçu ne doit pas être effacée avec l'ancien contenu
  const lieux = lieuxDe(v.id);
  const numeros = numerosDe(v.id);
  const contenu = $("v-apercu-contenu");
  const elements = [el("h1", null, v.titre), el("p", "sous-titre-apercu", periode(v.date_debut, v.date_fin))];
  const zoneCarte = el("div", "carte-apercu");
  zoneCarte.id = "v-carte-apercu-zone";
  elements.push(zoneCarte);

  // Étapes, avec logements et randos
  elements.push(el("h2", null, "Étapes"));
  const groupes = groupesSorties(lieux);
  for (const l of lieux) {
    const n = numeros.get(l.id);
    const bloc = el("section", "etape-apercu");
    const base = l.sortie_journee ? groupes.find((g) => g.etapes.includes(l))?.base : null;
    bloc.append(el("h3", null, `${n === null ? "🛏️" : `${n}.`} ${l.nom}`),
      el("p", "detail", [periode(l.arrivee, l.depart), base ? `sortie à la journée depuis ${base.nom}` : "",
        l.transport_arrivee ? TRANSPORTS[l.transport_arrivee] : ""].filter(Boolean).join(" · ")));
    if (l.note) bloc.append(el("p", null, l.note));
    for (const r of logementsDe(l.id)) bloc.append(el("p", null, `🛏️ ${r.titre}`));
    for (const r of randosDe(l.id)) bloc.append(el("p", null, `🥾 ${r.nom} · ${resumeRando(r)}`));
    const vus = pointsDe(l.id).filter((p) => p.deja_vu);
    if (vus.length) bloc.append(el("p", "detail", `Vu : ${vus.map((p) => p.nom).join(", ")}`));
    elements.push(bloc);
  }

  // Carnet de bord
  const jours = donnees.carnet.filter((c) => c.voyage_id === v.id && (c.texte || c.photo_id)).sort((a, b) => a.jour.localeCompare(b.jour));
  const photosAImprimer = [];
  if (jours.length) {
    elements.push(el("h2", null, "Carnet de bord"));
    const tousLesJours = joursDuVoyage(v);
    for (const c of jours) {
      const bloc = el("section", "jour-apercu");
      const rang = tousLesJours.indexOf(c.jour);
      bloc.append(el("h3", null, `${rang >= 0 ? `J${rang + 1} · ` : ""}${fmtLong.format(versDate(c.jour))}`));
      const photo = c.photo_id ? donnees.photos.find((p) => p.id === c.photo_id) : null;
      if (photo) {
        const image = el("img", "photo-apercu");
        image.alt = "";
        photosAImprimer.push([image, photo.chemin]);
        bloc.append(image);
      }
      if (c.texte) bloc.append(el("p", "texte-apercu", c.texte));
      elements.push(bloc);
    }
  }

  // Budget
  const resas = reservationsDe(v.id).filter((r) => r.montant !== null);
  const depenses = depensesDe(v.id).filter((d) => d.categorie !== "reglement");
  const total = [...resas, ...depenses].reduce((t, x) => t + (enEuros(x.montant, x.devise, v.id) ?? 0), 0);
  if (total > 0) {
    elements.push(el("h2", null, "Budget"));
    elements.push(el("p", null, `${euros(total)} au total${v.budget !== null ? ` pour un budget de ${euros(v.budget)}` : ""}`));
  }
  contenu.replaceChildren(...elements);

  document.body.classList.add("impression");
  apercu.hidden = false;
  apercu.scrollTop = 0;

  // Carte de l'aperçu (créée une fois, déplacée dans la page)
  const zone = $("v-carte-apercu");
  zoneCarte.replaceWith(zone);
  const c = carte("v-carte-apercu");
  c.calque.clearLayers();
  const points = lieux.map(positionAffichee);
  const avance = points.filter((_, i) => !lieux[i].sortie_journee);
  if (avance.length > 1) L.polyline(avance, { color: v.couleur, weight: 3, dashArray: "6 8" }).addTo(c.calque);
  for (const g of groupes) {
    const depart = positionAffichee(g.base);
    L.polyline([depart, ...g.etapes.map(positionAffichee), depart], { color: v.couleur, weight: 2, dashArray: "2 6" }).addTo(c.calque);
  }
  lieux.forEach((l, i) => L.marker(points[i], { icon: iconeEtape(l, numeros.get(l.id), v.couleur), zIndexOffset: 1000 }).addTo(c.calque));
  const extras = dessinerExtras(c, v.couleur, lieux.flatMap((l) => randosDe(l.id)), reservationsADessiner(reservationsDe(v.id)));
  setTimeout(() => cadrer(c, [...points, ...extras], 12), 100);

  // Photos du jour en grand format
  if (photosAImprimer.length) {
    const liens = await liensSignes(photosAImprimer.map(([, chemin]) => chemin));
    for (const [image, chemin] of photosAImprimer) image.src = liens.get(chemin) ?? "";
  }
}

function fermerApercu() {
  apercu.hidden = true;
  document.body.classList.remove("impression");
  // La carte retourne dans sa cachette pour la prochaine fois
  $("v-rangement-apercu").append($("v-carte-apercu"));
}
$("v-fermer-apercu").addEventListener("click", fermerApercu);
$("v-imprimer-apercu").addEventListener("click", () => window.print());
$("v-bouton-imprimer").addEventListener("click", () => {
  const v = voyageDe(etat.voyageId);
  if (!v) return;
  if (horsLigne) afficherMessage("Hors connexion : carte et photos absentes de l'aperçu.");
  ouvrirApercu(v);
});


// ---------- Branchement sur app.js ----------

window.demarrerVoyages = demarrerVoyages;
window.arreterVoyages = arreterVoyages;
window.chargerVoyages = chargerVoyages;
window.majLectureSeuleVoyages = majLectureSeuleVoyages;
window.quandOngletVoyages = quandOngletVoyages;

// L'appli a pu démarrer avant que ce fichier soit chargé (lancement sans réseau)
if (appliDemarree) demarrerVoyages();
majLectureSeuleVoyages();
})();
