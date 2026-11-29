// The content screens, built from resume data.

import { EDUCATION, EXPERIENCE, PROFILE, PROJECTS, SKILLS } from "../data/resume";
import { C } from "./gfx";
import { blank, bulleted, heading, para, DocPage, type DocLine, type Selectable } from "./doc";
import type { Arcade } from "./machine";

const pad2 = (n: number) => String(n).padStart(2, "0");

function statRow(label: string, value: string, cols: number, valueColor: string = C.white): DocLine[] {
  const labelW = 8;
  const rows = para(value, cols - labelW, valueColor, 0, 0);
  return rows.map((r, i) => ({
    spans: [{ t: (i === 0 ? label : "").padEnd(labelW), c: C.gray }, ...r.spans],
    gap: i === rows.length - 1 ? 3 : 0,
  }));
}

function linkRow(label: string, value: string, cols: number, sel: Selectable, labelColor: string = C.white): DocLine[] {
  const labelW = Math.min(12, label.length + 2);
  if (cols >= labelW + value.length) {
    return [{ spans: [{ t: label.padEnd(labelW), c: labelColor }, { t: value }], sel, gap: 8 }];
  }
  const rows = para(value, cols - 2, C.white, 2, 8);
  return [{ spans: [{ t: label, c: labelColor }], sel }, ...rows.map((r) => ({ ...r, sel }))];
}

// ---- About -----------------------------------------------------------------

export function aboutPage(m: Arcade) {
  return new DocPage(m, {
    id: "about",
    title: "ABOUT",
    right: () => "PLAYER 1",
    build: (cols) => [
      ...statRow("NAME", PROFILE.name.toUpperCase(), cols, C.light),
      ...statRow("CLASS", PROFILE.title.toUpperCase(), cols),
      ...statRow("GUILD", "UCONN COMPUTER SCIENCE", cols),
      ...statRow("SPEC", "ALGORITHMS & THEORY", cols),
      ...statRow("LEVEL", `CLASS OF ${EDUCATION.graduation}`, cols),
      ...statRow("BASE", PROFILE.location.toUpperCase(), cols),
      ...statRow("QUEST", "QUANTUM NETWORKS + UAV DIAGNOSTICS", cols, C.white),
      blank(4),
      heading("Bio"),
      ...PROFILE.bio.flatMap((p) => para(p, cols)),
      blank(2),
      heading("Education"),
      ...para(EDUCATION.degree, cols, C.light, 0, 0),
      ...para(`Concentration in ${EDUCATION.concentration}`, cols, C.white, 0, 0),
      ...para(`${EDUCATION.school}, ${EDUCATION.location}`, cols, C.gray, 0, 0),
      ...para(`Graduating ${EDUCATION.graduation}`, cols, C.gray),
    ],
  });
}

// ---- Experience --------------------------------------------------------------

export function experienceList(m: Arcade) {
  return new DocPage(m, {
    id: "experience",
    title: "EXPERIENCE",
    right: () => `${EXPERIENCE.length} STAGES`,
    build: (cols) => {
      const lines: DocLine[] = [...para("Pick a stage to see the full mission log.", cols, C.gray, 0, 8)];
      EXPERIENCE.forEach((job, i) => {
        const sel: Selectable = { run: () => m.push(jobPage(m, i)) };
        const num = `${pad2(i + 1)} `;
        const roleRows = para(job.role, cols - num.length, C.white, 0, 0);
        roleRows.forEach((r, k) =>
          lines.push({ spans: [{ t: k === 0 ? num : "   ", c: C.white }, ...r.spans], sel }),
        );
        lines.push({ spans: [{ t: "   " }, { t: job.company, c: C.light }], sel });
        lines.push({ spans: [{ t: "   " }, { t: job.dates, c: C.gray }], sel, gap: 8 });
      });
      return lines;
    },
  });
}

function jobPage(m: Arcade, i: number): DocPage {
  const job = EXPERIENCE[i];
  return new DocPage(m, {
    id: "experience-detail",
    title: `STAGE ${pad2(i + 1)}`,
    right: () => `${i + 1}/${EXPERIENCE.length}`,
    hint: "LEFT/RIGHT STAGE  B BACK",
    nudge: (dir) => {
      const next = (i + dir + EXPERIENCE.length) % EXPERIENCE.length;
      m.sfx("move");
      m.replace(jobPage(m, next));
    },
    build: (cols) => [
      ...para(job.role.toUpperCase(), cols, C.white, 0, 2),
      ...para(job.company, cols, C.light, 0, 0),
      ...para(job.dates, cols, C.gray, 0, 10),
      ...job.bullets.flatMap((b) => bulleted(b, cols)),
      blank(4),
      { spans: [{ t: "< PREV STAGE", c: C.dim }], gap: 0 },
      { spans: [{ t: "NEXT STAGE >".padStart(cols), c: C.dim }] },
    ],
  });
}

// ---- Projects ---------------------------------------------------------------

export function projectList(m: Arcade) {
  return new DocPage(m, {
    id: "projects",
    title: "PROJECTS",
    right: () => `${PROJECTS.length} CARTRIDGES`,
    build: (cols) => {
      const lines: DocLine[] = [...para("Insert a cartridge to boot the project.", cols, C.gray, 0, 8)];
      PROJECTS.forEach((p, i) => {
        const sel: Selectable = { run: () => m.push(projectPage(m, i)) };
        const num = `${pad2(i + 1)} `;
        lines.push({ spans: [{ t: num, c: C.white }, { t: p.title.toUpperCase() }], sel });
        para(p.summary, cols - 3, C.light, 0, 0).forEach((r) => lines.push({ spans: [{ t: "   " }, ...r.spans], sel }));
        para(p.tech.join(" / "), cols - 3, C.gray, 0, 0).forEach((r) =>
          lines.push({ spans: [{ t: "   " }, ...r.spans], sel }),
        );
        lines[lines.length - 1].gap = 10;
      });
      return lines;
    },
  });
}

function projectPage(m: Arcade, i: number): DocPage {
  const p = PROJECTS[i];
  return new DocPage(m, {
    id: "project-detail",
    title: `CART ${pad2(i + 1)}`,
    right: () => `${i + 1}/${PROJECTS.length}`,
    hint: p.repo ? "A SELECT  B BACK" : "LEFT/RIGHT CART  B BACK",
    nudge: (dir) => {
      const next = (i + dir + PROJECTS.length) % PROJECTS.length;
      m.sfx("move");
      m.replace(projectPage(m, next));
    },
    build: (cols) => {
      const lines: DocLine[] = [
        ...para(p.title.toUpperCase(), cols, C.white, 0, 2),
        ...para(p.summary, cols, C.light, 0, 10),
        ...para(p.details, cols, C.white, 0, 10),
        heading("Built with"),
        ...para(p.tech.join(" / "), cols, C.light, 0, 12),
      ];
      if (p.repo) {
        lines.push(blank(4), {
          spans: [{ t: cols >= 26 ? "VIEW SOURCE ON GITHUB" : "VIEW SOURCE", c: C.white }],
          center: true,
          boxed: C.white,
          sel: { run: () => m.openLink(p.repo!) },
          gap: 16,
        });
      }
      lines.push(blank(2), { spans: [{ t: cols >= 28 ? "< PREV   LEFT/RIGHT   NEXT >" : "< PREV    NEXT >", c: C.dim }], center: true });
      return lines;
    },
  });
}

// ---- Skills ---------------------------------------------------------------

export function skillsPage(m: Arcade) {
  const total = SKILLS.reduce((n, g) => n + g.items.length, 0);
  return new DocPage(m, {
    id: "skills",
    title: "SKILLS",
    right: () => `${total} ITEMS`,
    build: (cols) => {
      const lines: DocLine[] = [...para("Player inventory. All items equipped.", cols, C.gray, 0, 8)];
      const colW = 30;
      const perRow = Math.max(1, Math.floor(cols / colW));
      const palette = [C.light, C.white, C.light, C.light, C.light];
      SKILLS.forEach((group, gi) => {
        lines.push(heading(group.name, C.gray, 6));
        const color = palette[gi % palette.length];
        for (let i = 0; i < group.items.length; i += perRow) {
          const chunk = group.items.slice(i, i + perRow);
          if (perRow === 1) {
            lines.push(...bulleted(chunk[0], cols, color).map((l) => ({ ...l, gap: 2 })));
            continue;
          }
          const spans = chunk.flatMap((item, k) => [
            { t: "+ ", c: color },
            { t: k === chunk.length - 1 ? item : item.padEnd(colW - 2) },
          ]);
          lines.push({ spans, gap: 2 });
        }
        lines[lines.length - 1].gap = 12;
      });
      return lines;
    },
  });
}

// ---- Resume -------------------------------------------------------------------

export function resumePage(m: Arcade) {
  return new DocPage(m, {
    id: "resume",
    title: "RESUME",
    right: () => "PDF",
    build: (cols) => {
      const big = cols >= 40 ? 2 : 1;
      return [
        ...para("The full one-page resume, ready for your files.", cols, C.white, 0, 10),
        ...statRow("STAGES", `${EXPERIENCE.length} ROLES`, cols, C.light),
        ...statRow("CARTS", `${PROJECTS.length} PROJECTS`, cols, C.light),
        ...statRow("ITEMS", `${SKILLS.reduce((n, g) => n + g.items.length, 0)} SKILLS`, cols, C.light),
        blank(16),
        {
          spans: [{ t: "OPEN IN NEW TAB", c: C.white }],
          scale: big,
          center: true,
          boxed: C.white,
          sel: { run: () => m.openLink(PROFILE.resumeUrl) },
          gap: 22,
        },
        {
          spans: [{ t: "DOWNLOAD PDF", c: C.light }],
          scale: big,
          center: true,
          boxed: C.light,
          sel: {
            run: () => {
              m.download(PROFILE.resumeUrl, PROFILE.resumeFileName);
              m.toast("DOWNLOADING...");
            },
          },
          gap: 10,
        },
      ];
    },
  });
}

// ---- Contact ---------------------------------------------------------------

export function contactPage(m: Arcade) {
  return new DocPage(m, {
    id: "contact",
    title: "CONTACT",
    right: () => "2 PLAYER?",
    build: (cols) => [
      ...para("Want to team up? Send a message to player 1.", cols, C.white, 0, 12),
      ...linkRow("EMAIL", PROFILE.email, cols, {
        run: () => {
          window.location.href = `mailto:${PROFILE.email}`;
        },
      }),
      ...linkRow("COPY", "Copy email to clipboard", cols, {
        run: () => {
          void m.copy(PROFILE.email).then((ok) => m.toast(ok ? "EMAIL COPIED!" : "COPY FAILED"));
        },
      }),
      ...linkRow("GITHUB", PROFILE.github.replace("https://", ""), cols, { run: () => m.openLink(PROFILE.github) }),
      ...linkRow("LINKEDIN", "linkedin.com/in/julian-hart", cols, { run: () => m.openLink(PROFILE.linkedin) }),
    ],
  });
}

// ---- Settings --------------------------------------------------------------

export function settingsPage(m: Arcade) {
  const toggle = (key: "sfx" | "music" | "crt") => {
    m.updateSettings({ [key]: !m.settings[key] });
    if (key === "sfx" && m.settings.sfx) m.sfx("select");
    page.refresh();
  };
  const row = (label: string, on: boolean, cols: number): DocLine => {
    const value = on ? "ON " : "OFF";
    const dots = ".".repeat(Math.max(2, Math.min(cols, 34) - label.length - value.length - 2));
    return {
      spans: [{ t: label }, { t: ` ${dots} `, c: C.dim }, { t: value, c: on ? C.light : C.dim }],
    };
  };
  const sel = (key: "sfx" | "music" | "crt"): Selectable => ({ run: () => toggle(key), nudge: () => toggle(key) });
  const sfx = sel("sfx");
  const music = sel("music");
  const crt = sel("crt");
  const page: DocPage = new DocPage(m, {
    id: "settings",
    title: "SETTINGS",
    hint: "A TOGGLE  B BACK",
    build: (cols) => [
      ...para("Saved on this device.", cols, C.gray, 0, 10),
      { ...row("SOUND FX", m.settings.sfx, cols), sel: sfx, gap: 8 },
      { ...row("MUSIC", m.settings.music, cols), sel: music, gap: 8 },
      { ...row("CRT FILTER", m.settings.crt, cols), sel: crt, gap: 14 },
      ...para("CRT filter adds scanlines, screen curve and static. Turn it off for sharper text.", cols, C.dim),
    ],
  });
  return page;
}
