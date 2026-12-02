// One ordered list drives every menu, tab, map marker and 3D platform, so the
// numbering is always 01 to 06 in the same order everywhere. `preview` is shown on
// the card that appears as the car drives up to a platform.
export const portfolioSections = [
  { id: 'projects',   number: '01', label: 'Work',       mapLabel: 'WORK',       summary: 'Case studies · Four-Part Harmony, AirSculpt & Toast Conductor', preview: 'Inside: three case studies, how my design grew, four data projects', file: 'sections/projects.html',   landmark: 'projects',   color: '#e07a55' },
  { id: 'skills',     number: '02', label: 'Skills',     mapLabel: 'SKILLS',     summary: 'What I learned in CPSC 581 & where I used it', preview: 'Inside: 9 course concepts, 6 readings of my own, methods per project', file: 'sections/skills.html',     landmark: 'skills',     color: '#8fb5a3' },
  { id: 'philosophy', number: '03', label: 'Philosophy', mapLabel: 'PHILOSOPHY', summary: 'My design values, approach & tools',           preview: 'Inside: five values, a six-step approach, tools I keep and drop, references', file: 'sections/philosophy.html', landmark: 'philosophy', color: '#8ea6c8' },
  { id: 'experience', number: '04', label: 'Experience', mapLabel: 'EXPERIENCE', summary: 'Event work & what it taught me about people',  preview: 'Inside: three event roles and what they taught me', file: 'sections/experience.html', landmark: 'people',     color: '#d39a5a' },
  { id: 'education',  number: '05', label: 'About',      mapLabel: 'ABOUT',      summary: 'Education & how this portfolio was made',                   preview: 'Inside: education, versions of this portfolio, feedback and changes', file: 'sections/education.html',  landmark: 'education',  color: '#cdb77a' },
  { id: 'contact',    number: '06', label: 'Contact',    mapLabel: 'CONTACT',    summary: 'Email & resume',                                preview: 'Inside: email and a resume download', file: 'sections/contact.html',    landmark: 'contact',    color: '#b8a6c9' },
];

export const sectionById = Object.fromEntries(
  portfolioSections.map((section) => [section.id, section]),
);
