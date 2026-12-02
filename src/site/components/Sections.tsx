import { Fragment } from 'react';

import { Icon } from '../../component-lab/components/Icon';
import {
  a11yCheckerExamples,
  a11yCheckerText,
  aboutText,
  iaapName,
  iaapUrl,
  labCards,
  resumeUrl,
  storybookUrl,
} from '../data/content';
import { certifications, employers } from '../data/experience';
import { ExternalLink } from './ExternalLink';

export function About() {
  const [beforeIaap, afterIaap] = aboutText.split(iaapName);

  return (
    <section id="about" aria-labelledby="about-heading">
      <h2 id="about-heading">About</h2>
      <p>
        {beforeIaap}
        <ExternalLink className="about-link" href={iaapUrl}>
          {iaapName}
        </ExternalLink>
        {afterIaap}
      </p>
    </section>
  );
}

export function Experience() {
  return (
    <section id="experience" aria-labelledby="experience-heading">
      <h2 id="experience-heading">Experience</h2>
      <p>
        <a className="resume-link" href={resumeUrl}>
          <Icon name="download" />
          Download resume (PDF)
        </a>
      </p>
      {employers.map((employer, index) => (
        <Fragment key={employer.name}>
          {index > 0 ? <hr className="item-rule" /> : null}
          <article className="employer">
            <h3>{employer.name}</h3>
            <p className="meta">
              {employer.location} · {employer.dates}
            </p>
            {employer.summary ? <p>{employer.summary}</p> : null}
            {employer.roles.map((role) => (
              <div key={role.title} className="role">
                <h4>{role.title}</h4>
                <p className="meta">
                  {role.start} – {role.end}
                </p>
                <ul>
                  {role.bullets.map((bullet) => (
                    <li key={bullet}>{bullet}</li>
                  ))}
                </ul>
              </div>
            ))}
          </article>
        </Fragment>
      ))}
      <h3>Certification</h3>
      <ul>
        {certifications.map((cert) => (
          <li key={cert.name}>
            {cert.name} - {cert.issuer}, {cert.year}
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The projects, each as its own demo under one section. The lab keeps its
 * `component-lab` id so older links still land on it.
 */
export function WorkDemos() {
  return (
    <section id="work-demos" aria-labelledby="work-demos-heading">
      <h2 id="work-demos-heading">Work demos</h2>
      <section
        id="component-lab"
        className="demo"
        aria-labelledby="component-lab-heading"
      >
        <h3 id="component-lab-heading">Component lab</h3>
        <p>
          A small design system, documented in Storybook the same way I document
          one at work: tokens, accessible components, and both themes.
        </p>
        <ul className="card-list">
          {labCards.map((card) => (
            <li key={card.title} className="card">
              <h4>
                <a href={`${storybookUrl}${card.path}`}>{card.title}</a>
              </h4>
              <p>{card.description}</p>
              {card.more ? (
                <ul className="card-more">
                  {card.more.map((link) => (
                    <li key={link.label}>
                      <a href={`${storybookUrl}${link.path}`}>{link.label}</a>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
      <hr className="item-rule" />
      <section
        id="a11y-checker"
        className="demo"
        aria-labelledby="a11y-checker-heading"
      >
        <h3 id="a11y-checker-heading">Accessibility checker</h3>
        <p>{a11yCheckerText}</p>
        <ul className="card-list">
          {a11yCheckerExamples.map((example) => (
            <li key={example.href} className="card">
              <h4>
                <ExternalLink href={example.href}>{example.title}</ExternalLink>
              </h4>
              <p>{example.description}</p>
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}
