# Akhet, le secret des pyramides

Jeu éducatif en 3D, dans le navigateur. On marche dans les pyramides d’Égypte à taille réelle, puis on remonte le temps pour voir leur chantier, guidé par Khep, un scarabée d’or.

## Lancer

```bash
npm install
npm run dev
```

Puis ouvrir http://localhost:5196. `npm run build` prépare la version publiable dans `dist/`.

## Mise en ligne

Chaque push sur `main` construit le jeu et le publie sur GitHub Pages (`.github/workflows/pages.yml`) : https://milardv.github.io/pyramids/. À activer une fois dans le dépôt : Settings → Pages → Source : GitHub Actions.

## Jouer

| Action | Touche |
| --- | --- |
| Marcher, courir | Z Q S D ou flèches, Maj |
| Regarder | Souris |
| Sauter, se baisser | Espace, C |
| Escalader une pyramide, se hisser sur un rebord | Espace face à la pierre, puis Z et S, C pour s’élancer |
| Planer avec Khep | Espace en l’air, après un premier sommet |
| Souffle de Khep, qui révèle les amulettes | F |
| Changer de vue (épaule, recul, yeux) | V, molette pour s’éloigner |
| Agir, lire un écriteau | E |
| Appeler le char, y monter, en descendre | H (Maj pour le galop) |
| Cadran du temps, carte, carnet | T, M, J (dévoilés au fil de l’histoire) |
| Passer une réplique | Entrée |
| Accélérer un film ou un voyage | Espace maintenu |
| Pause et réglages | Échap |

Le personnage (explorateur ou exploratrice) se choisit dans les réglages. Manette et écran tactile sont prévus, mais pas encore testés sur de vrais appareils. La progression est enregistrée dans le navigateur.

## L’aventure

1. **Le gardien de sable** : Gizeh aujourd’hui. Réveiller Khep, toucher la première pierre, voir la pyramide à côté de l’Arc de triomphe, entrer par la brèche, monter la Grande Galerie, trouver la cuve.
2. **Le grand chantier** : −2570, puis −2600. La plateforme à ciel ouvert, la carrière, l’inspecteur Merer, la rampe, le nord cherché dans les étoiles, puis la pyramide achevée.
3. **Les brouillons** : la carte ouvre Saqqarah, puis Dahchour.
4. **Trois rois** : Gizeh en −2500, et le Sphinx à repeindre. Ensuite, exploration libre, guidée vers les pages manquantes du carnet : 15 époques et 20 pages.

## Les sept mystères

Chaque question se résout avec les mains. Un sceau s’ajoute au carnet, avec ce qui est prouvé et ce qu’on suppose.

| Mystère | Épreuve |
| --- | --- |
| Comment tailler sans fer ? | Suivre le trait rouge au ciseau de cuivre, changer d’outil quand il s’émousse |
| Comment tirer deux tonnes et demie ? | Mouiller le sable et tirer en rythme avec l’équipe |
| Comment hisser les blocs ? | Régler la pente d’une rampe pour vingt hommes |
| Comment trouver le nord sans boussole ? | Viser une étoile à son lever et à son coucher, puis couper l’angle en deux |
| Qui a eu l’idée ? | Empiler les étages de Djéser |
| Jusqu’où peut-on pencher ? | Choisir la pente avant que le sol ne cède |
| De quelle couleur était le Sphinx ? | Le repeindre, pot par pot |

## Exploits
- **Amulettes** : douze, sur les trois sites, dehors, dedans et au sommet. Certaines n’existent qu’à une époque. Le carnet donne un indice pour chacune. Quatre, huit et douze amulettes donnent les Sandales de vent, le Bond de gazelle et les Chevaux du soleil.
- **Médailles** : chaque épreuve est notée cuivre, argent ou or. Une fois l’histoire finie, elles se rejouent depuis la page « Les sept mystères » du carnet.
- **Courses de char** : une par site, aujourd’hui, au départ d’une arche turquoise.

| Course | Site | Or | Argent |
| --- | --- | --- | --- |
| Le tour des rois | Gizeh | 82 s | 100 s |
| L’escalier du ciel | Saqqarah | 38 s | 50 s |
| La route de Snéfrou | Dahchour | 78 s | 98 s |

Le calcaire poli ne se grimpe pas : ni les pyramides neuves, ni la coiffe de Khéphren. Djéser est trop friable. Escalader les vraies pyramides est interdit.

## Les écriteaux

31 écriteaux sont accrochés aux murs ou plantés devant les monuments, sous un œil doré. On les lit avec E : un dessin animé en trois temps, une phrase chacun, puis une anecdote. Suite avec E ou D, retour avec Q, fermeture avec Échap. Ceux qu’on a lus restent dans le carnet, et la carte montre où sont les autres. Certains n’existent qu’à une époque.

| Lieu | Écriteaux |
| --- | --- |
| Gizeh, dehors | 8 aujourd’hui, 4 au temps des rois |
| Dans Khéops | 9 |
| Dans Khéphren | 2 |
| Saqqarah | 4 |
| Dahchour | 4, dont 2 dans la pyramide rouge |

Pour en ajouter un : ses textes et sa place dans `src/story/ecriteaux.ts`, son dessin dans `src/story/visuels.ts`.

## Entrer dans les pyramides

| Pyramide | Où | À voir |
| --- | --- | --- |
| Khéops | Gizeh, aujourd’hui, par la brèche | tunnel d’al-Mamoun, Grande Galerie, chambres du roi, de la reine et du fond |
| Khéphren | Gizeh, aujourd’hui, escalier de la face nord | herse de granite, chambre et signature de Belzoni |
| Pyramide rouge | Dahchour, aujourd’hui, escalier de la face nord | descenderie, deux antichambres à encorbellement, escalier de bois, chambre haute |

## Ce qui est mesuré, ce qui est supposé

- Dimensions extérieures, positions et orientation des pyramides, couloirs et chambres : d’après les relevés publiés (Petrie pour l’intérieur de Khéops). Quelques passages sont élargis ou adoucis pour qu’on puisse y marcher.
- Aspect des intérieurs (pierres, enduits, passerelles, mains courantes, lampes) : modelé d’après des photos de Wikimedia Commons, non incluses dans le jeu. Les taches et les joints ne sont pas ceux de chaque pierre réelle. L’entrée basse de Khéphren n’est pas modelée, son long couloir est approché, et les graffitis de la pyramide rouge sont évoqués.
- Les dates sont approximatives, à quelques décennies près.
- Sphinx : volumes d’après les relevés et la reconstitution de Mark Lehner, et des photos de Wikimedia Commons. Des traces de rouge, de bleu et de jaune subsistent, mais leur date et leur étendue sont discutées ; la barbe a peut-être été ajoutée plus tard.
- Le char est un anachronisme assumé : l’Égypte ne le connaîtra que mille ans après Khéops. Khep le dit dans le jeu.
- La forme des rampes est une hypothèse : aucun texte ne la décrit. Khep le dit dans le jeu.
- Le nombre de personnes visibles, les campements et le tracé du port sont une évocation.

## Technique

Three.js, Vite et TypeScript, sans moteur de jeu. Relief et matières calculés dans les shaders, ombre exacte des pyramides, foule animée par texture, finesse d’image ajustée en continu. La musique est composée en direct dans le navigateur.

| Dossier | Contenu |
| --- | --- |
| `src/core` | rendu, matières, sons, commandes |
| `src/world` | sites, relief, pyramides, intérieur, chantier, foule, Khep |
| `src/story` | étapes, mystères et épreuves, répliques, carnet |
| `src/ui` | interface, cartes, cadran |
| `src/world/kheops.ts`, `khephren.ts`, `rouge.ts` | plans des intérieurs, assemblés par `masonry.ts` |
| `tools` | textures, modèles Blender, voix, bruitages, captures |

Pour essayer une étape précise : `/?dev&etape=galerie` (ou `eveil`, `pierre`, `breche`, `chantier`, `carriere`, `attelage`, `rampe`, `etoiles`, `horizon`, `saqqarah`, `dahchour`, `epilogue`, `couleurs`, `libre`).

## Crédits

## Rendu

- Matières : relief, rugosité et occlusion par texture, traces de ciseau et usure calculées selon l’époque.
- Lumière : ciels HDRI, ombres dont le bord s’élargit avec la distance, lumière volumétrique, occlusion ambiante, diffusion sous la peau.
- Reflets plans sur le Nil et sur le dallage de basalte à l’est de Khéops (il en reste des morceaux aujourd’hui).
- Particules : pas, outils, feux, torche, filets de sable dans les galeries.
- Étalonnage des couleurs par époque, flou de mouvement (réglable dans la pause).
- Sur une machine qui peine, les effets se coupent un à un avant que l’image perde en finesse. La qualité « Légère » s’en passe.

Les ciels se régénèrent avec `node tools/ciels.mjs`, les textures avec `node tools/textures.mjs`.

Textures et ciels : Poly Haven (CC0). Corps et vêtements : MakeHuman / MPFB (CC0). Voix et bruitages : ElevenLabs, offre gratuite (usage non commercial, avec mention). Polices : IM Fell DW Pica et Alegreya Sans (OFL).
