# Akhet, le secret des pyramides

Jeu éducatif en 3D, dans le navigateur. On marche dans les pyramides d’Égypte à taille réelle, puis on remonte le temps pour voir leur chantier, guidé par Khep, un scarabée d’or.

## Lancer

```bash
npm install
npm run dev
```

Puis ouvrir http://localhost:5196. `npm run build` prépare la version publiable dans `dist/`.

## Jouer

| Action | Touche |
| --- | --- |
| Marcher, courir | Z Q S D ou flèches, Maj |
| Regarder | Souris |
| Sauter, se baisser | Espace, C |
| Changer de vue (épaule, recul, yeux) | V, molette pour s’éloigner |
| Agir | E |
| Cadran du temps, carte, carnet | T, M, J (dévoilés au fil de l’histoire) |
| Passer une réplique | Entrée |
| Pause et réglages | Échap |

Le personnage (explorateur ou exploratrice) se choisit dans les réglages. Manette et écran tactile sont prévus, mais pas encore testés sur de vrais appareils. La progression est enregistrée dans le navigateur.

## L’aventure

1. **Le gardien de sable** : Gizeh aujourd’hui. Réveiller Khep, toucher la première pierre, voir la pyramide à côté de l’Arc de triomphe, entrer par la brèche, monter la Grande Galerie, trouver la cuve.
2. **Le grand chantier** : −2570. La plateforme à ciel ouvert, la rampe, l’inspecteur Merer, un bloc à tirer en rythme, puis la pyramide achevée.
3. **Les brouillons** : la carte ouvre Saqqarah, puis Dahchour.
4. **Trois rois** : Gizeh en −2500. Ensuite, exploration libre : 15 époques et 19 pages de carnet.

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
- La forme des rampes est une hypothèse : aucun texte ne la décrit. Khep le dit dans le jeu.
- Le nombre de personnes visibles, les campements et le tracé du port sont une évocation.

## Technique

Three.js, Vite et TypeScript, sans moteur de jeu. Relief et matières calculés dans les shaders, ombre exacte des pyramides, foule animée par texture, finesse d’image ajustée en continu. La musique est composée en direct dans le navigateur.

| Dossier | Contenu |
| --- | --- |
| `src/core` | rendu, matières, sons, commandes |
| `src/world` | sites, relief, pyramides, intérieur, chantier, foule, Khep |
| `src/story` | étapes, répliques, carnet |
| `src/ui` | interface, cartes, cadran |
| `src/world/kheops.ts`, `khephren.ts`, `rouge.ts` | plans des intérieurs, assemblés par `masonry.ts` |
| `tools` | textures, modèles Blender, voix, bruitages, captures |

Pour essayer une étape précise : `/?dev&etape=galerie` (ou `eveil`, `pierre`, `breche`, `chantier`, `attelage`, `horizon`, `saqqarah`, `dahchour`, `epilogue`, `libre`).

## Crédits

Textures : Poly Haven (CC0). Corps et vêtements : MakeHuman / MPFB (CC0). Voix et bruitages : ElevenLabs, offre gratuite (usage non commercial, avec mention). Polices : IM Fell DW Pica et Alegreya Sans (OFL).
