# Julian Hart: Arcade Portfolio

My portfolio as a playable 3D arcade cabinet, alone in a dark void. Click the machine to step up to it, then browse
my experience, projects, skills and resume from the cabinet's CRT screen, or play **Bug Blaster**,
a small space shooter with a local high-score table.

## Stack

- React 19 + Vite + TypeScript
- Three.js via react-three-fiber, all in grayscale. Grain and vignette are CSS layers, and the arcade screen redraws on its own loop (15–60 fps as needed) so the 3D scene stays cheap
- Everything is generated in code: the cabinet model, every texture, the CRT shader, and all
  sound effects and chiptune music (Web Audio). The only static assets are the pixel font and the resume PDF.

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Move / navigate | Arrow keys | D-pad |
| Select / fire | A, Enter, Space, Z | A |
| Back / pause | B, Esc, Backspace, X | B |
| Start | Enter or P | START |

The mouse works on the cabinet screen too: hover and click menu items, and scroll pages with the wheel.

## Where things live

- `src/data/resume.ts`: all portfolio content (edit this to update the site)
- `src/arcade/`: the screen "OS": menu, pages, the game, audio, high scores
- `src/three/`: the 3D room, cabinet model, procedural textures and CRT shader
- `src/ui/`: DOM overlay: touch controls, phone view, screen-reader content
- `public/Julian-Hart-Resume.pdf`: the resume served by the Resume screen

## Develop

```sh
npm install
npm run dev
npm run build
```
