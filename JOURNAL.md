# 📝 Journal des décisions

Pour chaque choix : la raison, l'alternative écartée et la limite que ça induit.

## Cadrage

- **PWA plutôt qu'une appli native.** Raison : c'est gratuit, avec un seul code pour iPhone et Android. Alternative écartée : Flutter ou React Native publiés sur les stores. Limite : l'App Store est payant, et sur iPhone les notifications ne marchent que si l'appli est installée sur l'écran d'accueil.
- **Supabase pour la base de données.** Raison : SQL, comptes et temps réel inclus dans l'offre gratuite. Alternative écartée : Firebase (pas du SQL). Limite : on dépend d'un service tiers, et le projet se met en pause s'il reste inutilisé (durée à vérifier dans la doc officielle).
- **GitHub Pages pour l'hébergement.** Raison : gratuit et utilisable depuis l'interface web. Alternative écartée : Netlify. Limite : le dépôt est public, donc le code est visible.
- **FullCalendar et rrule pour le calendrier.** Raison : les vues jour, semaine et mois, le glisser-déposer et les récurrences sont déjà prêts. Alternative écartée : tout coder à la main. Limite : dépendance externe, et le comportement au changement d'heure est à tester.
- **Tout le monde modifie tout, pas d'événements privés.** Raison : simplicité. Alternative écartée : des droits par calendrier. Limite : aucune confidentialité entre vous deux.
- **Récurrences : une modification change toute la série, mais on peut supprimer une seule date.** Raison : simplicité. Alternative écartée : modifier « cette occurrence seulement ». Limite : pour changer une seule date, il faut la supprimer puis créer un événement séparé.
- **Hors connexion en lecture seule.** Raison : simplicité. Alternative écartée : écrire hors ligne et synchroniser plus tard. Limite : pas de modification sans réseau.

## Étape 1 : tests préalables (13/11/2026) ✅

- **Synchro en temps réel validée** entre l'iPhone (Safari) et l'Android (Chrome), y compris après un passage en arrière-plan.
- **Temps réel : à chaque changement, on recharge toute la liste**, et on la recharge aussi quand on revient sur la page. Raison : c'est simple, et ça rattrape ce qui a été raté quand le téléphone a coupé la connexion en arrière-plan. Alternative écartée : appliquer chaque changement un par un. Limite : un peu plus de données échangées à chaque modification (sans importance à deux).
- **supabase-js figé en version 2.119.0, avec une empreinte (`integrity`).** Raison : la même version partout, et le navigateur refuse le fichier s'il a été modifié sur le CDN. Alternative écartée : `supabase-js@2` (« la dernière 2.x »). Limite : pour mettre à jour, il faut changer à la main le numéro de version et l'empreinte.
- **Accès aux tables donnés par `grant` dans les scripts SQL.** Raison : les nouveaux projets Supabase n'ouvrent plus les tables automatiquement, et on garde la main sur ce qui est exposé. Alternative écartée : laisser « Automatically expose new tables » activé. Limite : chaque nouvelle table a besoin de sa ligne `grant`.
- **Dans `config.js`, l'URL Supabase est l'adresse de base** (`https://<id>.supabase.co`), sans `/rest/v1`. Avec `/rest/v1`, toutes les requêtes échouent (erreur PGRST125).
- **Table de test `test_synchro` ouverte à tous, puis supprimée** à la fin de l'étape. Raison : tester vite, sans comptes. Limite : n'importe qui avec la clé publique pouvait écrire dedans pendant le test.

## Étape 2 : base de données (13/11/2026) ✅

- **Accès réservé à une liste de membres** (table `membres`, vérifiée par la RLS sur chaque table). Raison : seuls nous deux voyons et modifions, même si un autre compte existait. Alternative écartée : faire confiance à « tout compte connecté ». Limite : un nouveau compte doit être ajouté dans `03_membres.sql` pour voir quelque chose.
- **Membres identifiés par leur identifiant Supabase, pas par leur e-mail.** Raison : le dépôt est public, nos e-mails n'ont rien à y faire. Limite : si le projet est recréé, il faut mettre les nouveaux identifiants dans `03_membres.sql`.
- **Comptes créés à la main, inscriptions fermées.** Raison : personne d'autre ne peut se créer un compte. Limite : pas de changement de mot de passe depuis l'appli en v1.
- **Connexion e-mail + mot de passe, une seule fois.** Raison : en offre gratuite, une session Supabase dure jusqu'à la déconnexion. Alternative écartée : lien magique par e-mail (il s'ouvre dans Safari, pas dans l'appli installée). Limite : sur iPhone, rester connecté suppose d'utiliser l'appli installée sur l'écran d'accueil (Safari efface les données d'un site après 7 jours sans visite).
- **3 calendriers fixes** : Emma (rose pastel), Mattia (vert pastel), Nous (bleu pastel). Un événement appartient à un seul calendrier. Limite : pas d'ajout de calendrier depuis l'appli.
- **Dates : heure fixe en UTC (`timestamptz`), journée entière en simples dates (`date`, fin exclusive).** Raison : une journée entière n'a pas d'heure, donc pas de décalage possible d'un jour à cause du fuseau. Alternative écartée : tout en `timestamptz`. Limite : deux façons de stocker, la contrainte `dates_coherentes` empêche de les mélanger.
- **Récurrence : une règle iCalendar (`FREQ=WEEKLY;BYDAY=TU`…) et une liste de dates supprimées (dates locales).** Raison : format standard, lu directement par FullCalendar. Limite : le calcul des occurrences se fait dans l'appli, en heure de Bruxelles ; le comportement au changement d'heure est à tester à l'étape 3.
- **Champs d'un événement : titre (obligatoire), lieu et notes (facultatifs).** Pas de notifications en v1.
- **Droits d'écriture colonne par colonne** : `cree_par`, `cree_le` et `modifie_le` sont remplis par la base, jamais par l'appli. Raison : impossible de falsifier qui a créé un événement.
- **Test de sécurité dans le SQL Editor** (`04_test_securite.sql`), en se faisant passer pour chaque compte. Résultat : nous deux voyons tout, le 3e compte et un visiteur non connecté ne voient rien et ne peuvent rien écrire ✅. Le compte de test est gardé pour les tests finaux.

## Étape 3 : l'appli, fonctionnalités (13/11/2026) ✅

- **FullCalendar 7 plutôt que 6.** Raison : il gère le fuseau Europe/Brussels tout seul (sans extension). Alternative écartée : FullCalendar 6 + extension luxon. Limite : version récente, moins d'exemples sur internet, et un fichier lourd (~950 Ko).
- **Récurrences calculées en heure de Bruxelles** (départ donné sans fuseau). Testé avec `test/recurrence.html` sur iPhone et Android : 9h reste 9h après le changement d'heure ✅.
- **Pas d'outil de compilation, bibliothèques depuis jsDelivr avec versions figées et empreintes.** Raison : simple à publier depuis GitHub web. Limite : dépend de jsDelivr ; le hors connexion viendra avec la PWA (étape 4).
- **Thème clair/sombre qui suit le téléphone.** Les calendriers masqués et la dernière vue sont gardés sur chaque téléphone.
- **Tous les événements chargés d'un coup, par paquets de 1 000** (limite de l'API), et rechargés en entier à chaque changement en temps réel. Raison : simple et sûr à deux. Limite : avec des milliers d'événements, le chargement serait plus long.
- **Déconnexion de ce téléphone seulement** (l'autre reste connecté).
- **Création par appui long (+ glisser) ou bouton « + ».** Raison : sur iPhone, l'appui court se déclenchait dès que le doigt se posait et empêchait l'appui long. Limite : toucher une case vide ne fait rien (comme dans le Calendrier de l'iPhone).
- **Roue horaire maison, identique sur les deux téléphones, par pas de 5 minutes ; date avec le sélecteur du téléphone.** Limite : une heure comme 10h07 s'affiche arrondie à 10h05.
- **La fin suit le début en gardant la durée.**
- **Le clavier ne s'ouvre pas tout seul dans le formulaire**, mais il s'ouvre pour la recherche (astuce nécessaire sur iPhone).
- **Suppression en deux appuis** (« Supprimer » puis « Confirmer »).
- **Répétition : jamais, chaque jour, chaque semaine (un ou plusieurs jours), chaque mois (même date), chaque année ; pour toujours ou jusqu'à une date incluse.** Alternative écartée : « toutes les 2 semaines », « le 2e mardi du mois ». Limite : un événement le 31 saute les mois sans 31.
- **« Détacher cette date » ajouté en v1** (c'était la limite du cadrage) : la date est retirée de la série et devient un événement à part. Deux écritures ; si la deuxième échoue, la copie est supprimée pour éviter un doublon.
- **Glisser-déposer par appui long**, durée en tirant le bord du bas. Les événements récurrents sont bloqués avec un message, et on ne passe pas de « journée entière » à une heure en glissant.
- **Marque 🔁 dans le coin des événements récurrents.**
- **Recherche dans le téléphone** (titre, lieu, notes ; sans accents ni majuscules ; une ligne par série avec sa prochaine date). Raison : instantané, rien côté Supabase, marchera hors connexion.
- **Mode diagnostic `?debug`** gardé jusqu'aux tests finaux. Il a permis de régler l'appui long sur iPhone.

## Étape 3 : l'appli, apparence (13/11/2026) ✅

- **Style « C » choisi sur maquettes** : fond gris, blocs pastel pleins avec texte foncé, bande de la semaine en carte, grand titre du mois, boutons en pilules (« + » et recherche en haut). Clair/sombre suit le téléphone.
- **Vue jour en colonnes Emma | Mattia** (comme Cupla), avec la vue « ressources » de FullCalendar Premium. Raison : on voit d'un coup qui fait quoi. Alternative écartée : une seule colonne avec les couleurs. Limite : FullCalendar Premium est gratuit seulement si le projet est open source sous licence **AGPLv3** → fichier `LICENSE` dans le dépôt, et le code doit rester public.
- **Pas de colonne « Nous » : un événement Nous s'étale en bleu sur les deux colonnes, en un seul bloc.** Raison : plus lisible. Limite : si un événement Nous chevauche un autre événement, il reste affiché en deux morceaux (un par colonne).
- **Glisser un événement d'une colonne à l'autre change son calendrier** (Emma ↔ Mattia). Un événement Nous garde son calendrier.
- **Glisser le doigt à gauche/droite pour changer de jour, semaine ou mois.** Limite : dans Safari (pas l'appli installée), glisser depuis le bord gauche fait « page précédente ».
- **Vue mois : pincer/écarter pour passer en mois détaillé** (titres visibles), réglage aussi dans le menu.
- **Rebond et « retour arrière » du navigateur bloqués** (`overscroll-behavior: none`).
- **Numéro de version `?v=` sur les fichiers dans `index.html`.** Raison : sans ça, les téléphones gardaient l'ancien `style.css` ou `app.js` en mémoire et l'appli s'affichait cassée. Limite : il faut changer ce numéro à chaque mise à jour.

## Étape 4 : appli installable et hors connexion (13/11/2026) ✅

- **Appli installable (PWA)** : `manifest.json` (nom « Nous deux », plein écran), icônes PNG (trois ronds pastel sur fond gris foncé), dont une version « masquable » pour les icônes rondes d'Android et une 180 px pour l'iPhone.
- **Service worker `sw.js`** : la page est toujours redemandée au serveur (copie seulement sans réseau ou après 4 s d'attente) ; les fichiers avec numéro `?v=` et les bibliothèques sont pris dans la copie. Raison : l'appli s'ouvre sans réseau et les mises à jour arrivent seules à l'ouverture suivante. Alternative écartée : un bandeau « Nouvelle version, toucher pour recharger ». Limite : la nouvelle version n'apparaît qu'à la 2e ouverture si le réseau est très lent.
- **Les données Supabase ne passent jamais par le service worker.** La copie hors ligne des événements est dans le stockage du téléphone (`localStorage`). Raison : simple, et les droits restent vérifiés par Supabase à chaque échange. Limite vie privée : une copie des événements reste sur le téléphone ; elle est effacée à la déconnexion.
- **Hors connexion : lecture seule** (bandeau, « + », glisser et « Enregistrer » bloqués), comme prévu au cadrage.
- **Sans réseau, l'appli s'ouvre tout de suite avec la copie.** Raison : supabase-js réessaie pendant plusieurs secondes (jusqu'à ~30 s pour renouveler une session expirée) avant d'abandonner : sans ça, écran vide. Limite : sur un wifi sans internet, l'appli attend 3 s avant de prendre la copie.
- **Vue semaine : heures plus hautes** (28 px par demi-heure au lieu de 17, option `slotMinHeight`) et titres sur plusieurs lignes, en plus petit, avec césure des mots. Limite : dans les colonnes étroites, un mot long reste coupé.
- **Vue mois : le rond d'aujourd'hui ne décale plus le numéro ni les événements vers le bas.**
- **Rotation de l'écran** : la fusion des blocs « Nous » est refaite après chaque changement de taille (l'option `windowResize` n'existe plus dans FullCalendar 7).

## v2 : abonnement dans le Calendrier de l'iPhone (13/11/2026) ✅

- **Lien d'abonnement `.ics` fabriqué par une Edge Function Supabase** (`calendrier-ics`). Raison : une appli web ne peut pas écrire dans le Calendrier de l'iPhone, mais l'iPhone sait s'abonner à un lien `.ics`. Alternative écartée : appli native (payante). Limite : sens unique, lecture seule dans Apple, mise à jour avec du retard.
- **Trois liens, un par calendrier** (Emma, Mattia, Nous). Raison : dans le Calendrier Apple, la couleur se règle par abonnement. Limite : trois abonnements à ajouter.
- **Protection par un jeton secret de 64 caractères dans le lien**, rangé dans le schéma privé (invisible pour l'appli et l'API). Vérification JWT de la fonction désactivée, car le Calendrier ne sait pas se connecter. Limite : quiconque a le lien voit les événements → jeton remplaçable par une ligne SQL.
- **La fonction SQL `flux_ics` fait le tri côté base** : bon jeton d'un membre, à partir d'aujourd'hui, et pour Mattia seulement les créneaux (titre « Mattia », sans lieu ni notes). Raison : ce qui n'est pas envoyé ne peut pas fuiter. Seule l'Edge Function (clé secrète, côté serveur) peut l'appeler.
- **Jeton seulement pour Emma.** Mattia (Android) n'en a pas besoin pour l'instant.
- **Heures en Europe/Brussels avec description du fuseau, fin de série convertie en UTC** (exigé par la norme), dates supprimées transmises. Testé : 18h reste 18h après le changement d'heure.
- **Abonnement rangé dans iCloud** : c'est iCloud qui va chercher les mises à jour, et ça prend très peu de place. Limite : le lien secret est gardé par Apple.
- **Validé sur l'iPhone** : les 3 calendriers (Emma, Mattia, Nous) apparaissent dans le Calendrier Apple ✅.
- **Code de la fonction collé à la main dans Supabase** (éditeur du tableau de bord), copie dans `supabase/functions/`. Limite : pas d'historique des versions côté Supabase, il faut recoller après chaque modification.

## Tests finaux (13/11/2026)

- **Security Advisor de Supabase : 0 erreur.** Un seul avertissement, « Leaked password protection », qui n'est disponible qu'en offre Pro. Accepté : les inscriptions sont fermées et les deux mots de passe ont été choisis à la main. Limite : personne ne vérifie automatiquement si ces mots de passe ont fuité.
- **Sauvegarde** : l'offre gratuite n'en fait pas ; export CSV de `evenements` à la main de temps en temps (Table Editor).

## v2 : Ensemble, une appli à onglets (17/11/2026)

- **L'appli devient « Ensemble »** : gestion de la vie ensemble, avec un onglet par besoin. Le calendrier devient le premier onglet. Raison : une seule appli à installer et une seule connexion. Alternative écartée : une appli séparée par besoin. Limite : `app.js` grossit, donc chaque nouvel onglet a son propre fichier.
- **Nouvelle icône : un chat orange tout rond qui dort**, fond pêche. Choisi parmi plusieurs dessins.
- **Adresse et dépôt inchangés** (`261113-calendarapp`). Raison : l'appli installée et les liens restent valides. Limite : sur iPhone, le nouveau nom et la nouvelle icône n'apparaissent qu'après avoir supprimé l'icône de l'écran d'accueil et réinstallé l'appli.
- **Barre d'onglets en bas** (Calendrier, Remboursements). Le dernier onglet ouvert est gardé sur le téléphone.
- **Correction : le bloc « Nous » en vue jour** se cale maintenant en pourcentage de la colonne, et la copie en double est cachée par une classe. Raison : quand FullCalendar redessinait (changement d'onglet ou de vue), le bloc pouvait se décaler ou apparaître en double.

## Remboursements : la base (17/11/2026) ✅

- **Un dossier par soin, une ligne par séance** (`sql/06_remboursements.sql`). Un rendez-vous simple = un dossier avec une séance ; une prescription kiné = un dossier avec les séances prévues et une ligne par séance faite. Raison : pouvoir envoyer et suivre les séances une par une ou par petits groupes. Alternative écartée : une seule ligne par prescription (impossible de savoir quelles séances ont été envoyées).
- **Chaque étape est une date** (envoyé mutuelle, remboursé mutuelle, envoyé DKV, remboursé DKV) : vide = pas encore fait. Montants remboursés facultatifs.
- **Visible par vous deux**, avec un champ « Pour qui ». Même règle que le calendrier (membres seulement), testée avec les 3 comptes.
- **Photos des documents dans un espace Supabase privé** (`documents-soins`) : 5 Mo maximum par fichier, images ou PDF, seulement dans le dossier d'un soin qui existe. Raison : garder l'attestation et le décompte jusqu'au remboursement. Limite : l'offre gratuite a 1 Go pour les fichiers, d'où la compression des photos et le bouton pour les supprimer une fois tout remboursé.
- **Région du projet Supabase : en Europe** (vérifié), important pour des données de santé.

## Remboursements : l'onglet (17/11/2026)

- **Fichier à part `remboursements.js`**, branché sur le démarrage, la déconnexion, le hors connexion et le temps réel de `app.js`. Raison : `app.js` reste lisible, un fichier par onglet.
- **Rendez-vous simple encodé en un seul formulaire** (soin, pour qui, date, montant, mutuelle retirée). Après l'enregistrement, le dossier reste ouvert pour ajouter tout de suite les photos.
- **+ Séance reprend le prix et le réglage « mutuelle retirée » de la séance précédente.**
- **Étapes à cocher, date du jour automatique et modifiable.** Mutuelle retirée sur place : les étapes mutuelle disparaissent. La DKV est marquée « après » tant que la mutuelle n'est pas faite (elle demande le décompte de la mutuelle).
- **Envoi groupé : « Sélectionner », cocher, choisir l'action.** Un montant total est réparti à parts égales au centime près. Limite : si les séances n'ont pas été remboursées pareil, il faut corriger séance par séance.
- **Résumé « À envoyer » et « En attente »** compté séance par séance. Le reste à charge s'affiche quand les montants remboursés sont connus.
- **Photos réduites à 1 600 px en JPEG avant l'envoi** (≈ 300 Ko), PDF acceptés tels quels (5 Mo max). Liens d'affichage valables 1 h. Supprimer un soin supprime d'abord ses documents.
- **Hors connexion : lecture seule, avec une copie sur le téléphone** (effacée à la déconnexion). Les photos ne sont pas copiées.
- **Correction** : les boutons du calendrier ne réagissent plus aux boutons « À faire / Tout » (même style, rôle différent).

## Remboursements : début de la DKV (18/11/2026)

- **Séances d'avant le 19/10/2026 : « Sans DKV »** (date dans `config.js` → `debutDkv`, la même pour nous deux). Pas d'étapes DKV dans leur formulaire ; terminées dès que la mutuelle est faite ; ignorées (avec un message) dans un envoi groupé à la DKV. Raison : la DKV a commencé ce jour-là. Alternative écartée : une date par personne. Limite : si on change la date d'une séance pour avant le 19/10, ses dates DKV éventuelles sont effacées à l'enregistrement.
- **Thème toujours clair (gris clair)**, même si le téléphone est en mode sombre (17/11). Raison : préférence d'apparence. Limite : écran lumineux le soir.
- **Correction : la liste des remboursements défile** (les cartes étaient écrasées pour tenir dans l'écran).

## Calendrier : anniversaires (18/11/2026)

- **4e calendrier « Anniversaires », jaune pastel** (`sql/07_anniversaires.sql`), commun à nous deux, masquable dans le menu. En vue jour, un anniversaire s'étale sur les colonnes Emma et Mattia, comme « Nous ». Raison : les retrouver d'un coup d'œil et pouvoir les cacher. Alternative écartée : un anniversaire = un événement « Nous » qui se répète.
- **Choisir « Anniversaires » coche « journée entière » et « chaque année »** (modifiable ensuite).
- **Pas d'âge affiché** (pas d'année de naissance) et **pas dans l'abonnement du Calendrier de l'iPhone** (choix d'Emma).
- **Né un 29 février : affiché le dernier jour de février** (le 28 les années non bissextiles), avec la règle `FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1`.

## Voyages : les maquettes (16/12/2026) ✅

- **Onglet Voyages : souvenirs et préparation au même endroit.** Une carte avec nos voyages, puis pour chaque voyage ses lieux, les trajets entre eux et les photos ; pour un voyage à venir, les réservations, le budget, les lieux « à voir » et le programme du jour. 10 écrans validés sur maquette.
- 🗺️ **Carte : Leaflet + tuiles OpenStreetMap.** Raison : gratuit et sans clé. Alternative écartée : Google Maps intégré dans l'appli (clé et facturation). Limite : pas de carte hors connexion, et la mention « © OpenStreetMap » est obligatoire.
- 🔎 **Recherche de lieux : Nominatim, en appuyant sur « Chercher ».** Alternative écartée : la recherche au fil de la frappe (interdite par Nominatim). Limite : une recherche par seconde au maximum ; sinon on place le lieu par appui long sur la carte.
- 📍 **Lieux placés à la main.** Raison : l'iPhone retire la position GPS des photos quand on les envoie.
- 🧭 **Programme du jour : un lien Google Maps par moment (Matin, Après-midi…), chacun avec son mode de déplacement, sans point de départ** (donc depuis notre position). Alternative écartée : l'API Google Directions (clé payante). Limite : au-delà de 5 arrêts, le moment est coupé en « Partie 1 », « Partie 2 »… ; comportement à vérifier sur iPhone et sur Android.
- 📖 **Bouton « Résumé Wikipédia »** pour préremplir la description d'un point à voir, avec le lien vers l'article (crédit). Le texte reste modifiable.

## Voyages : la base (16/12/2026) ✅

- 🧳 **10 tables** (`sql/08_voyages.sql`) : voyages, taux de change, lieux, photos, points à voir, moments, arrêts, réservations, pièces jointes, autres dépenses. Toutes réservées aux membres par la RLS, testées avec les 3 comptes ✅.
- 🕒 **Heures des réservations : heure locale de l'endroit, sans fuseau.** Raison : on voit la même heure que sur le bon de réservation. Alternative écartée : le stockage en UTC (il faudrait connaître le fuseau de chaque lieu). Limite : ces heures ne peuvent pas aller telles quelles dans le calendrier.
- 💱 **Devises : un taux saisi une fois par devise et par voyage** (ex. 1 € = 10,9 MAD), l'appli calcule le ≈ €. Alternative écartée : le taux automatique de la Banque centrale européenne (un service extérieur en plus). Limite : si on change le taux, tous les ≈ € du voyage changent.
- 👛 **Payé par : Emma, Mattia ou vide pour Commun.**
- 🔒 **La base refuse les incohérences** : un arrêt du programme pris dans un autre lieu, une réservation rattachée au lieu d'un autre voyage, une fin avant le début. Supprimer un lieu garde ses réservations (sans lieu) ; supprimer un voyage efface tout ce qu'il contient.
- 🔗 **Seuls les liens `http(s)://` sont acceptés.** Raison : bloquer les faux liens qui lanceraient du code au clic.
- 🗂️ **Fichiers dans un espace privé `voyages`**, un dossier par voyage, 5 Mo maximum par fichier (PDF, JPEG, PNG), ajout seulement dans le dossier d'un voyage qui existe. Limite : la base n'efface pas les fichiers, c'est l'appli qui les supprime d'abord.
- 🖼️ **Photos en 2048 px + une miniature.** Raison : belles à voir sur le téléphone. Limite : environ 600 à 800 Ko par photo, donc un peu plus de 1 000 photos dans le 1 Go gratuit (partagé avec les documents de remboursement).

## Voyages : l'onglet (16/12/2026)

- **Fichier à part `voyages.js`**, enfermé dans une fonction : aucun nom ne peut entrer en conflit avec `app.js` ou `remboursements.js`. Branché comme les remboursements (démarrage, déconnexion, hors connexion, temps réel).
- **4 écrans** : l'accueil (carte de tous les voyages + liste), un voyage (Lieux / Réservations / Budget), un lieu (à voir, photos), le programme du jour. Le bouton retour d'Android et le bouton « ‹ » remontent d'un écran.
- **Chargement : chaque table lue en entier, puis tout rechargé à chaque changement** (comme le calendrier). Raison : simple et sûr à deux. Limite : un peu plus de données échangées.
- 🗺️ **Leaflet 1.9.4 figé avec ses empreintes**, tuiles OpenStreetMap. Épingles numérotées de la couleur du voyage, trajet en pointillés. Toucher la carte d'un formulaire place l'épingle (plus simple que l'appui long, qui marche aussi).
- 🎨 **6 couleurs de voyage**, toutes lisibles avec un chiffre blanc (contraste ≥ 4,5). La couleur turquoise de la maquette a été écartée (pas assez lisible).
- 🧭 **Programme du jour : 4 arrêts maximum par lien Google Maps** (et non 5 comme sur la maquette). Raison : la doc officielle de Google limite à 3 étapes + la destination dans un navigateur de téléphone. En transports en commun, un lien par arrêt (Google Maps ne fait pas d'itinéraire à plusieurs arrêts en transports, à vérifier sur vos téléphones). Arrêts remis dans l'ordre avec ↑ ↓ au lieu du glisser de la maquette. Raison : fiable sur iPhone comme sur Android.
- 📖 **Résumé Wikipédia** : l'API officielle de Wikipédia (Action API). Alternative écartée : l'ancienne API « page/summary », que Wikimedia est en train de retirer. Le texte s'ajoute au début de la description, et le titre de l'article trouvé est affiché pour vérifier.
- 🖼️ **Photos réduites dans le téléphone** (2048 px + miniature 480 px) avant l'envoi. Liens d'affichage valables 1 h, gardés en mémoire. Visionneuse plein écran (glisser pour changer de photo).
- 📎 **Pièces jointes ajoutées après l'enregistrement de la réservation** (comme les documents de remboursement). Liens préparés à l'avance : sur iPhone, ouvrir un onglet doit suivre directement le toucher.
- 📋 **Toucher un code de réservation le copie.**
- 🔗 **Liens cliquables seulement s'ils commencent par `http(s)://`**, vérifié dans l'appli et dans la base.
- 📴 **Hors connexion : lecture seule**, avec une copie des textes sur le téléphone (effacée à la déconnexion). Photos, pièces jointes et fond de carte indisponibles sans réseau.
- 🧪 **Testé ici** dans Chrome à la taille d'un iPhone, avec une fausse base : création, recherche, Wikipédia, programme, réservation, photos, suppression, hors connexion. Reste à tester sur vos deux téléphones (surtout les liens Google Maps).

## Voyages : randonnées et logements sur la carte (17/12/2026)

- 🥾 **Randonnées importées depuis un fichier GPX** (export Komoot), rattachées à un lieu (`sql/09_randonnees_logements.sql`). Raison : Komoot n'a pas d'API publique, l'accès est réservé à ses partenaires. Alternative écartée : les outils non officiels (ils demandent le mot de passe Komoot et cassent quand Komoot change). Limite : on exporte et on importe chaque rando à la main ; la région de départ doit être débloquée dans Komoot pour exporter.
- **Le GPX est lu dans le téléphone, sans bibliothèque** : distance (formule de haversine), dénivelé positif (on ignore les variations de moins de 3 m, le bruit du GPS) et tracé allégé à 1 000 points au plus. Testé : 9,4 km pour 9 373 m attendus, 304 m de dénivelé pour 300 m réels avec ±2 m de bruit.
- **Tracé gardé dans la base, pas le fichier GPX.** Raison : visible hors connexion et presque aucune place prise. Limite : on ne peut pas réexporter le GPX d'origine depuis l'appli (il reste dans Komoot).
- **Date de la rando** : celle du fichier seulement si elle tombe pendant le séjour (un itinéraire planifié porte la date de l'export), sinon la date d'arrivée dans le lieu. Modifiable.
- 🛏️ **Un logement = une réservation de type Logement qu'on peut placer sur la carte** (latitude et longitude facultatives sur les réservations). Raison : une seule saisie, qui apparaît dans Réservations, dans le budget et sur la carte. Alternative écartée : une table de logements à part (doublon avec les réservations).
- **« Ajouter » dans la partie Logement d'un lieu** ouvre une réservation déjà réglée sur Logement, sur ce lieu et sur ses dates. Une réservation déjà saisie se place après coup (recherche d'adresse ou toucher la carte).
- **Icônes sur les cartes** : chiffres pour les étapes, 🥾 au départ d'une rando (avec son tracé), 🛏️ pour un logement (et l'icône du type pour les autres réservations placées). Les étapes restent au-dessus quand elles se chevauchent ; il suffit de zoomer.
- **Sous chaque étape, dans Lieux** : une ligne par logement et par randonnée.
- **Voyage sans lieu** : la liste « Lieu » d'une réservation affiche « Aucun lieu : ajoute-les dans l'onglet Lieux ».

## Voyages : étapes « juste pour dormir » (17/12/2026)

- 🛏️ **Interrupteur « Juste pour dormir » dans la fiche d'un lieu** (`sql/10_lieux_dormir.sql`, colonne `juste_dormir`). L'étape s'affiche avec un lit au lieu d'un numéro, sur les cartes et dans la liste ; les autres étapes restent numérotées 1, 2, 3… sans trou, et le trajet en pointillés passe par le lit. Raison : l'appli ne peut pas deviner qu'une étape ne sert qu'à dormir. Alternative écartée : un réglage automatique (par ex. « une seule nuit »), qui se tromperait.
- **Un seul lit par étape** : à l'endroit précis du logement s'il est placé sur la carte, sinon à la position de l'étape. Le logement de cette étape n'est pas dessiné une deuxième fois.

## Voyages : sorties à la journée (17/12/2026)

- ↔ **Interrupteur « Sortie à la journée » dans la fiche d'un lieu** (`sql/11_sorties_journee.sql`, colonne `sortie_journee`). L'étape garde son numéro, mais le trajet du voyage ne passe plus par elle : la carte trace un aller-retour en petits pointillés depuis sa base (la dernière étape avant qui n'est pas une sortie, en général le logement). Dans la liste : « ↔ Aller-retour en voiture depuis Pianello ». Raison : on revenait dormir chaque soir au même hôtel. Alternative écartée : rattacher les randos directement au logement (on perdait les départs de rando comme étapes).
- **Une étape ne peut pas être à la fois « juste pour dormir » et « sortie à la journée »** (règle dans la base, et cocher l'une décoche l'autre).
- **« Arrivée depuis… »** d'une étape compte depuis sa base : les sorties à la journée sont ignorées.
- **Plusieurs sorties le même jour depuis la même base = une boucle** : base → A → B → base, dans l'ordre des étapes. Dans la liste : « ↔ Boucle en voiture depuis Pianello », puis « → puis à pied »… Raison : on peut enchaîner plusieurs endroits dans la journée et rentrer le soir. Limite : il faut une date d'arrivée sur chaque sortie ; deux sorties du même jour gardent l'ordre de création (pas de réordonnancement à la main).

## Voyages : photos d'une randonnée (17/12/2026)

- 🥾📷 **Une photo d'un lieu peut être rattachée à une de ses randos** (`sql/12_photos_randonnees.sql`, colonne `randonnee_id`). On les ajoute depuis la fiche de la rando ; elles apparaissent aussi dans les photos du lieu, avec un petit 🥾. Raison : retrouver les photos de chaque rando. Alternative écartée : un espace de photos à part pour les randos (deux galeries pour le même lieu).
- **La base vérifie que la rando est du même lieu que la photo.** Rando supprimée : ses photos restent dans le lieu (seul le lien vers la rando est effacé).
- **Nouvelle rando : la fiche reste ouverte après l'enregistrement** pour ajouter tout de suite les photos (comme pour les réservations).
- Pas de placement automatique des photos sur le tracé : l'iPhone retire la position GPS des photos à l'envoi.

## Voyages : valise, comptes, carnet, catégories, statistiques, impression (17/12/2026)

- 🗂️ **5 sous-onglets dans une bande qu'on fait glisser** : Lieux · Carnet · Valise · Résas · Budget. Raison : 5 boutons ne tiennent pas en largeur sur un téléphone. Alternative écartée : un menu « Plus » (une touche de plus à chaque fois).
- 🗺️ **Carte d'un voyage plus grande** (entre 320 et 480 px selon l'écran, au lieu de 250).
- 🕐 **Ligne du temps sous la carte** : un curseur « Tout le voyage » → J1, J2… et des flèches ‹ ›. Le jour choisi reste en couleur (étapes présentes ce jour-là, trajet du jour, sorties, logements réservés, randos du jour), le reste pâlit, et la carte se cadre dessus. Pas de résumé du jour sous la carte (demande d'Emma). Limite : il faut des dates ; 120 jours au plus.
- 🧳 **Valise** (`sql/13_voyages_plus.sql`, tables `valise_modeles`, `valise_modeles_objets`, `valise_objets`). Un objet a une rubrique (vêtements, toilette, papiers, électronique, divers), une personne (Emma, Mattia ou Commun) et une case « prêt ». « Depuis un modèle » ajoute les objets d'un ou plusieurs modèles, sans doublon (même nom). 4 modèles de départ : Plage, Rando, Ville, Hiver. Raison : refaire la même liste à chaque voyage. Alternative écartée : copier la valise d'un ancien voyage (moins clair que des modèles). Limite : modifier un modèle ne change pas les valises déjà remplies.
- 🤝 **Les comptes** (onglet Budget). Nouveau champ « Pour » (Les deux / Emma / Mattia) sur les réservations et les dépenses (colonne `pour_qui`). Payé par Emma pour les deux → Mattia doit la moitié ; pour Mattia seul → tout ; pour Emma seule → rien. « C'est réglé » enregistre une dépense de type `reglement` qui remet les compteurs à zéro ; elle n'entre pas dans le total du budget et s'annule avec ×. Raison : savoir qui doit quoi sans tableau à part. Alternative écartée : un compte par personne avec soldes (trop lourd pour deux). Limite : seul ce qui est payé compte ; les montants sans taux de change sont ignorés (avec un avertissement) ; « Commun » = payé par le compte commun.
- 📓 **Carnet de bord** (table `carnet_jours`, un texte par jour + la photo du jour choisie parmi les photos du voyage). La base refuse un jour en double et efface le lien si la photo est supprimée. Raison : garder les souvenirs au fil des jours. Alternative écartée : un seul grand texte par voyage (difficile à relire).
- 🏷️ **Catégories des « À voir »** (colonne `categorie` : monument, musée, resto, café, plage, nature, shopping, autre) : un emoji dans la liste et sur la carte du lieu, et des filtres au-dessus de la liste. Déjà vu = emoji pâle et gris.
- 📊 **Statistiques** (bouton sur l'accueil des voyages) : voyages, pays (drapeaux), nuits, km parcourus, km de rando, dénivelé, puis le détail par voyage. Nouvelle colonne `lieux.pays` (code à 2 lettres) remplie à la recherche d'un lieu. Limite : les km sont à vol d'oiseau entre les étapes (pas la route réelle) ; « Compléter les pays » envoie la position de chaque lieu sans pays à OpenStreetMap, un par seconde.
- 🖨️ **Carnet à imprimer** : un aperçu plein écran (titre, dates, carte, étapes avec logements, randos et « vus », carnet de bord avec photos, total du budget), puis l'impression du téléphone, qui sait faire un PDF. Raison : aucune bibliothèque PDF à ajouter. Alternative écartée : fabriquer le PDF dans l'appli (grosse bibliothèque). Limite : la mise en page dépend du navigateur ; hors connexion, ni carte ni photos.

## Voyages : points « à voir » placés à la main (17/12/2026)

- 📍 **Bouton « Chercher » dans le formulaire d'un point** (Nominatim, comme pour les logements), en plus de toucher la carte. Raison : les points sans position n'apparaissaient pas sur la carte du lieu, sans qu'on le voie. Limite : 1 recherche par seconde, le texte cherché est envoyé à OpenStreetMap.
- **« 📍 pas sur la carte »** sous le nom d'un point sans position, dans la liste.
- **Bouton « Résumé Wikipédia » retiré** (choix d'Emma : descriptions écrites à la main). Alternative écartée : prendre la position de l'article Wikipédia. Les descriptions déjà importées gardent leur lien source (obligatoire avec la licence CC BY-SA) ; « Retirer » l'enlève si le texte a été réécrit.
- **Les « À voir » restent seulement sur la carte du lieu**, pas sur celle du voyage. Raison : la carte du voyage deviendrait illisible avec plusieurs étapes.
- 👀 **Points « à voir » plus visibles** : rond blanc plus grand (36 px), bordé de la couleur du voyage, au-dessus des autres marques. Déjà vu = petite coche verte, au lieu d'un emoji pâle et gris qu'on ne voyait presque pas sur la carte. Même pastille dans la liste.

## Idées pour la v2 💡

- **Widget** : impossible pour une appli web (ni iPhone ni Android) ; avec l'abonnement `.ics`, le widget du Calendrier Apple afficherait nos événements. Alternative écartée : appli native (compte développeur Apple payant).
