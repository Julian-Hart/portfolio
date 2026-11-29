// The whole portfolio as plain semantic HTML: read by screen readers and
// search engines, visually hidden behind the arcade.

import { EDUCATION, EXPERIENCE, PROFILE, PROJECTS, SKILLS } from "../data/resume";

export function ScreenReaderContent() {
  return (
    <main className="sr-only">
      <h1>
        {PROFILE.name}, {PROFILE.title}
      </h1>
      {PROFILE.bio.map((p) => (
        <p key={p}>{p}</p>
      ))}
      <p>
        <a href={PROFILE.resumeUrl} target="_blank" rel="noopener noreferrer">
          Open resume (PDF)
        </a>{" "}
        <a href={PROFILE.resumeUrl} download={PROFILE.resumeFileName}>
          Download resume
        </a>
      </p>
      <h2>Education</h2>
      <p>
        {EDUCATION.degree}, concentration in {EDUCATION.concentration}. {EDUCATION.school}, graduating {EDUCATION.graduation}.
      </p>
      <h2>Experience</h2>
      {EXPERIENCE.map((job) => (
        <section key={job.role + job.company}>
          <h3>
            {job.role}, {job.company}
          </h3>
          <p>{job.dates}</p>
          <ul>
            {job.bullets.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </section>
      ))}
      <h2>Projects</h2>
      {PROJECTS.map((p) => (
        <section key={p.title}>
          <h3>{p.title}</h3>
          <p>{p.details}</p>
          <p>Built with {p.tech.join(", ")}.</p>
          {p.repo && <a href={p.repo}>Source code for {p.title}</a>}
        </section>
      ))}
      <h2>Skills</h2>
      {SKILLS.map((g) => (
        <p key={g.name}>
          {g.name}: {g.items.join(", ")}
        </p>
      ))}
      <h2>Contact</h2>
      <ul>
        <li>
          <a href={`mailto:${PROFILE.email}`}>{PROFILE.email}</a>
        </li>
        <li>
          <a href={PROFILE.github}>GitHub</a>
        </li>
        <li>
          <a href={PROFILE.linkedin}>LinkedIn</a>
        </li>
      </ul>
    </main>
  );
}
