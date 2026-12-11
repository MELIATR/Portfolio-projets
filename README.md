# Amelia Tararbit — Portfolio

Portfolio en ligne : **https://meliatr.github.io/Portfolio-projets**

Étudiante en 2CS (Génie logiciel, SIL) à l'ESI Alger. Le site présente mes compétences et mes projets : backend, web, IA et algorithmique.

## Projets présentés
| Projet | Technologies |
|---|---|
| Road Safety | Node.js, Express, MongoDB, WebSocket |
| ESI International Portal (stage 2CS) | Node.js, Express, PostgreSQL / Supabase, MVC, RBAC |
| The Refactoring Swarm | Python, LangChain, LangGraph, Gemini |
| Algorithms & Game AI (TP TPRO) | JavaScript, Python : Held-Karp, A* / WA*, MinMax α-β. Démos jouables dans `public/demos/` |
| Temacina Hackathon | GitHub Actions, Vitest |
| University Wellness Platform | UML, architecture logicielle |
| Transport Ticket Management | Java, JavaFX |

## Technologies du site
React 19 (Create React App), Tailwind CSS, icônes lucide-react.

## Lancer en local
```bash
npm install
npm start          # http://localhost:3000
```

## Déploiement
Le site est publié sur GitHub Pages à partir de la branche `gh-pages`, qui contient le dossier `build`.
Pour publier une nouvelle version après une modification :
```bash
npm run deploy     # = npm run build, puis envoi de build/ sur la branche gh-pages
```
