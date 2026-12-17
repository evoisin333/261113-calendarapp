# 🐱 Ensemble

Une appli pour gérer la vie ensemble : gratuite, sans pub, sur iPhone et Android.
Un onglet par besoin : 📅 Calendrier, 🩺 Remboursements (mutuelle et DKV), 🧳 Voyages (souvenirs et préparation).
C'est une appli web installable (PWA), hébergée sur GitHub Pages, avec les données dans Supabase.

## 📁 Organisation du dépôt

- `index.html`, `app.js`, `style.css` : l'appli et l'onglet Calendrier (pas d'outil de compilation, les fichiers sont publiés tels quels).
- `remboursements.js` : l'onglet Remboursements (mutuelle et DKV). Un fichier par onglet.
- `voyages.js` : l'onglet Voyages (carte et ligne du temps, lieux, photos, à voir, programme du jour, carnet de bord, valise, réservations, budget et comptes, statistiques, carnet à imprimer).
- `manifest.json`, `icones/` : la fiche d'identité de l'appli installée (nom, icône, couleurs). Les PNG sont fabriqués à partir de `icones/icone.svg` (et `icone-masquable.svg` pour les icônes rondes d'Android).
- `sw.js` : le service worker, qui garde une copie des fichiers de l'appli sur le téléphone pour qu'elle s'ouvre sans réseau.
- `config.js` : l'adresse du projet Supabase et la clé publique (publishable). **Jamais** de clé secrète ici.
- `supabase/functions/calendrier-ics/index.ts` : l'Edge Function qui fabrique les liens d'abonnement `.ics` pour le Calendrier de l'iPhone. Copie de ce qui est déployé dans Supabase (à recoller à la main après chaque modification).
- `sql/` : tous les scripts SQL, numérotés, à lancer dans l'ordre. Chacun peut être relancé sans erreur.
- `test/recurrence.html` : page de contrôle des récurrences et du changement d'heure (7 lignes vertes attendues).
- `JOURNAL.md` : les décisions prises, avec leurs raisons et leurs limites.

## 📚 Bibliothèques (versions figées, chargées depuis jsDelivr avec empreinte `integrity`)

- supabase-js 2.119.0
- FullCalendar 7.1.5 (+ thème classic, langue fr, extension rrule 7.1.5)
- FullCalendar Scheduler 7.1.5 (Premium, pour la vue jour en colonnes) : utilisé sous licence AGPLv3
- rrule 2.8.1
- Leaflet 1.9.4 (carte de l'onglet Voyages), empreintes calculées sur le paquet officiel npm

Pour changer de version : changer le numéro **et** l'empreinte dans `index.html`, puis relancer `test/recurrence.html` sur les deux téléphones.

## ⚖️ Licence

- Le projet est sous licence **GNU AGPLv3** (fichier `LICENSE`). C'est la condition pour utiliser gratuitement FullCalendar Premium (vue jour avec une colonne par calendrier), avec la clé `AGPL-My-Frontend-And-Backend-Are-Open-Source` dans `app.js`.
- Usage perso, non commercial. Si l'appli devenait commerciale, il faudrait une licence payante FullCalendar.

## 🛠️ Réglages faits à la main

**GitHub**
- Settings → Pages : source « Deploy from a branch », branche `main`, dossier `/ (root)`.

**Supabase**
- Integrations → Data API : Data API activée, schéma `public` exposé.
- Integrations → Data API : « Automatically expose new tables » **désactivé** (les accès sont donnés par `grant` dans les scripts).
- Authentication → Users → Add user → Create new user : 3 comptes créés à la main (Emma, Mattia, compte de test), avec « Auto Confirm User » coché.
- Authentication → Sign In / Providers : « Allow new users to sign up » **désactivé** (inscriptions fermées).
- Edge Functions → Deploy a new function → Via Editor : fonction **`calendrier-ics`**, code collé depuis `supabase/functions/calendrier-ics/index.ts`.
- Edge Functions → `calendrier-ics` → onglet des détails : vérification JWT (« Verify JWT ») **désactivée**. Le Calendrier de l'iPhone ne sait pas se connecter : c'est le jeton secret du lien qui protège.

## 🚀 Tout réinstaller depuis zéro

1. Créer un projet Supabase et faire les réglages ci-dessus.
2. Dans Supabase → SQL Editor, lancer les scripts de `sql/` dans l'ordre. Avant `03_membres.sql`, y remplacer les identifiants par ceux des nouveaux comptes.
3. Mettre l'URL du projet et la clé publishable dans `config.js`.
4. Activer GitHub Pages comme ci-dessus.

## 📲 Installer l'appli sur le téléphone

- **iPhone** : ouvrir l'adresse dans **Safari** → bouton Partager → « Sur l'écran d'accueil » → Ajouter.
- **Android** : ouvrir l'adresse dans **Chrome** → menu ⋮ → « Installer l'appli » (ou « Ajouter à l'écran d'accueil »).
- Sur iPhone, l'appli installée a ses propres données, séparées de Safari : il faut s'y connecter une fois. Ensuite on reste connecté, et la règle de Safari « données effacées après 7 jours sans visite » ne s'applique pas à l'appli installée.

## 📴 Sans réseau

- L'appli s'ouvre quand même, avec les derniers événements chargés (copie gardée sur le téléphone), en **lecture seule** : bandeau « Hors connexion », pas de création, de modification ni de glisser. La recherche marche.
- Quand le réseau revient, tout se recharge tout seul.
- La copie des événements est effacée à la déconnexion.
- Onglet Voyages : les voyages, réservations (avec leurs codes), descriptions et programmes restent lisibles. Les photos, les pièces jointes et le fond de carte ne sont pas gardés sur le téléphone.

## 📅 Abonnement dans le Calendrier de l'iPhone

- Trois liens secrets, un par calendrier (couleurs réglées dans l'app Calendrier) :
  `https://npcopdfvmtfjcygifree.supabase.co/functions/v1/calendrier-ics?jeton=<JETON>&calendrier=1` (1 = Emma, 2 = Mattia, 3 = Nous).
- Le jeton s'affiche à la fin de `sql/05_flux_ics.sql`. **Il ne va jamais dans le dépôt** : quiconque a le lien voit les événements.
- Sur l'iPhone : Calendrier → Calendriers → Ajouter un calendrier → Ajouter un calendrier avec abonnement → coller le lien → nom, couleur, compte iCloud.
- Contenu : à partir d'aujourd'hui ; tout pour Emma et Nous ; pour Mattia, seulement les créneaux (titre « Mattia », sans lieu ni notes).
- Sens unique et lecture seule ; mise à jour quand l'iPhone (ou iCloud) le décide, pas en direct.
- Lien qui a fuité : dans `05_flux_ics.sql`, lancer la ligne `update … set jeton = default`, puis se réabonner avec le nouveau lien (l'ancien ne renvoie plus rien).

## 🧳 Onglet Voyages : services extérieurs (gratuits, sans clé)

- **Carte : tuiles OpenStreetMap** (`tile.openstreetmap.org`). Mention « © OpenStreetMap » obligatoire (en bas de chaque carte). Usage léger seulement ; pas de carte hors connexion.
- **Recherche de lieux : Nominatim** (OpenStreetMap). Seulement quand on touche « Chercher », 1 recherche par seconde au plus (règle de Nominatim). Le texte cherché est envoyé à OpenStreetMap.
- **Résumé Wikipédia** : l'API officielle de Wikipédia en français (`fr.wikipedia.org/w/api.php`). Le nom du lieu est envoyé à Wikipédia. Texte sous licence CC BY-SA : le lien vers l'article est gardé comme source.
- **Programme du jour : liens Google Maps** (`google.com/maps/dir/?api=1…`), sans clé. Rien n'est envoyé à Google tant qu'on ne touche pas le bouton. Sans point de départ : Google part de la position du téléphone. 4 arrêts maximum par lien (3 étapes + la destination, limite de Google Maps dans un navigateur de téléphone) ; en transports en commun, un lien par arrêt.
- **Fichiers** : espace privé `voyages` (un dossier par voyage). Photos réduites à 2048 px + une miniature (≈ 600 à 800 Ko par photo) ; pièces jointes en PDF ou photo, 5 Mo maximum. Le 1 Go gratuit de Supabase est partagé avec les documents de remboursement : un peu plus de 1 000 photos.
- **Heures des réservations** : heure locale de l'endroit (comme sur le bon), sans fuseau.
- **Randonnées : fichier GPX** (ex. exporté depuis Komoot), lu dans le téléphone. Seul le tracé est importé (pas les photos ni les Highlights). Komoot n'a pas d'API publique (réservée à ses partenaires) : pas de connexion directe. Pour exporter un GPX, la région de départ doit être débloquée dans le compte Komoot.
- **Logements sur la carte** : une réservation (souvent un logement) peut être placée en cherchant son adresse (Nominatim) ou en touchant la carte.
- **Étape « juste pour dormir »** (interrupteur dans la fiche du lieu) : affichée avec 🛏️ au lieu d'un numéro.
- **Étape « sortie à la journée »** (interrupteur dans la fiche du lieu) : un aller-retour depuis l'étape d'avant, où l'on revient dormir. Plusieurs sorties le même jour forment une boucle.
- **Photos d'une randonnée** : ajoutées depuis la fiche de la rando, visibles aussi dans le lieu (marquées 🥾).
- **Pays des lieux** : retrouvés avec Nominatim au moment de la recherche d'un lieu. Pour les lieux déjà créés : bouton « Compléter les pays » dans les Statistiques (recherche inverse, un lieu par seconde ; la position du lieu est envoyée à OpenStreetMap).
- **Ligne du temps** sous la carte d'un voyage : glisser pour voir un jour ; le reste du voyage pâlit. Il faut des dates au voyage (ou aux étapes).
- **Carnet de bord** : un texte et une photo du jour par jour du voyage.
- **Valise** : liste à cocher, remplie depuis des modèles (Plage, Rando, Ville, Hiver au départ, modifiables). Les modèles sont communs à tous les voyages.
- **Les comptes** (onglet Budget) : qui doit combien à qui, à partir de « Payé par » et « Pour ». Seul ce qui est déjà payé compte ; « Commun » = compte commun, personne ne doit rien. « C'est réglé » enregistre un remboursement.
- **Carnet à imprimer** : en bas d'un voyage. « Imprimer / PDF » ouvre l'impression du téléphone ; sur iPhone, écarter deux doigts sur l'aperçu d'impression pour l'enregistrer en PDF. Hors connexion : pas de carte ni de photos.

## 💡 Bon à savoir

- Dans `config.js`, l'URL doit être l'adresse de base, `https://<id>.supabase.co`, **sans** `/rest/v1` (même si la page Data API de Supabase l'affiche avec). Sinon toutes les requêtes échouent avec l'erreur PGRST125.
- Après une modification sur GitHub, la mise en ligne prend une à deux minutes (onglet Actions), et l'ancienne version peut rester en cache quelques minutes. Pour être sûr de voir la nouvelle : Ctrl + Maj + R.
- Le SQL Editor de Supabase ignore la RLS (il tourne en administrateur) : les tests de sécurité se font depuis l'appli, avec un compte normal.
- **À chaque mise à jour de `app.js`, `style.css` ou `config.js` : changer le numéro `?v=…` dans `index.html`** (aux 3 endroits). Sinon le téléphone peut garder l'ancien fichier en mémoire et mélanger les versions (écran vide).
- Mises à jour : la page est toujours redemandée au serveur (sauf sans réseau), donc une nouvelle version arrive **à l'ouverture suivante** de l'appli. Si un téléphone montre encore l'ancienne : fermer complètement l'appli (balayer vers le haut) et la rouvrir.
- `sw.js` n'a pas de numéro de version : il range chaque fichier sous son adresse avec `?v=…` et efface lui-même l'ancienne version.
- Mode diagnostic : ajouter `?debug` à l'adresse affiche en bas de l'écran le journal des gestes du doigt. À retirer avant la version finale.

## 👆 Utilisation

- Changer de jour, de semaine ou de mois : **glisser le doigt** vers la gauche ou la droite (ou les flèches ‹ ›).
- Vue jour : une colonne par calendrier. Glisser un événement dans une autre colonne change son calendrier.
- Vue mois : écarter deux doigts pour voir titres et heures (ou « Mois détaillé » dans le menu).
- Créer : **appui long** sur une heure (glisser pour allonger), ou le bouton **+**.
- Modifier : **appui court** sur un événement.
- Déplacer : **appui long** sur un événement puis glisser ; tirer le bord du bas pour la durée. Les événements récurrents ne se déplacent pas en glissant (passer par le formulaire).
- Une seule date d'une série : la toucher, puis « Supprimer cette date » ou « Détacher cette date ».
- Rechercher : la loupe 🔍 (titre, lieu, notes ; sans accents ni majuscules).
- **Anniversaires** : choisir le calendrier « Anniversaires » (jaune) coche tout seul « journée entière » et « chaque année ». Né un 29 février : affiché le 28 les années non bissextiles.
- Masquer un calendrier, se déconnecter : le menu (icône à gauche de la loupe).

### 🩺 Onglet Remboursements

- **+** : un rendez-vous simple (date, montant payé, mutuelle déjà retirée ou pas), ou une prescription avec **plusieurs séances** (kiné…) et le nombre de séances prévues.
- **+ Séance** sous une prescription : ajoute une séance avec le même prix que la précédente.
- Toucher une séance : cocher les étapes (envoyé / remboursé, mutuelle / DKV). La date du jour se met toute seule ; le montant remboursé est facultatif.
- **Sélectionner** : cocher plusieurs séances, puis « Envoyé mutuelle », « Remboursé DKV »… Un total remboursé est réparti à parts égales.
- Toucher le nom d'un soin : modifier, ajouter des **photos des documents** (attestation, facture, décompte), tout supprimer. Quand tout est remboursé, « Supprimer les documents » libère la place.
- **À faire** montre seulement ce qui reste à envoyer ou à recevoir ; **Tout** montre aussi ce qui est terminé.
- Puces : orange = à envoyer, bleu = envoyé (on attend), vert = fait. « DKV après » = la mutuelle d'abord.
- « Sans DKV » : séance d'avant le début de la DKV (19/10/2026, réglé dans `config.js` → `debutDkv`). Pas d'étapes DKV pour ces séances.
