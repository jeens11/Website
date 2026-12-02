// The non-3D view as a walk through the park: the opening landscape moves in
// gentle parallax, an elevation line under the header shows how far along the
// trail you are (with a marker per section), and the switchback trail in
// "How my design grew" draws itself as it scrolls into view.
// Everything is skipped for reduced motion except the static progress line.

const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const PROFILE = 'M0 30 L60 27 L110 28 L150 22 L190 25 L240 16 L280 21 L330 12 L370 18 L420 8 L460 15 L510 6 L550 13 L600 4 L640 11 L690 7 L740 14 L780 9 L840 16 L900 12 L1000 18';

export function initJourney() {
  const site = document.getElementById('classicSite');
  const header = site?.querySelector('.portfolio-header');
  const content = document.getElementById('classicContent');
  if (!site || !header || !content) return;

  // Elevation progress: a mountain profile that fills in as you scroll.
  const progress = document.createElement('div');
  progress.className = 'trail-progress';
  progress.innerHTML = `<svg viewBox="0 0 1000 34" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path class="tp-base" d="${PROFILE}" vector-effect="non-scaling-stroke"/>
      <clipPath id="tpClip"><rect id="tpRect" x="0" y="0" width="0" height="34"/></clipPath>
      <path class="tp-done" d="${PROFILE}" clip-path="url(#tpClip)" vector-effect="non-scaling-stroke"/>
    </svg><nav class="tp-stops" aria-label="Trail progress"></nav>`;
  header.append(progress);
  const rect = progress.querySelector('#tpRect');
  const stops = progress.querySelector('.tp-stops');

  const hero = site.querySelector('.alpine-hero');
  const layers = hero ? [...hero.querySelectorAll('.ah-layer')] : [];
  let trail = null;
  let sections = [];

  function buildStops() {
    sections = [...content.querySelectorAll('.classic-section')];
    stops.replaceChildren();
    sections.forEach((section) => {
      const link = document.createElement('a');
      link.href = `#${section.dataset.section}`;
      link.dataset.area = section.dataset.section;
      link.className = `tp-stop tp-stop--${section.dataset.section}`;
      link.title = section.getAttribute('aria-label') || section.dataset.section;
      link.innerHTML = `<span class="sr-only">${link.title}</span>`;
      stops.append(link);
    });
    trail = content.querySelector('.trail-reveal path');
    place();
  }

  function place() {
    const total = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    sections.forEach((section, index) => {
      const y = section.getBoundingClientRect().top + scrollY;
      stops.children[index].style.left = `${Math.min(98, (y / total) * 100)}%`;
    });
  }

  let ticking = false;
  function frame() {
    ticking = false;
    if (!document.body.classList.contains('portfolio-mode')) return;
    const total = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    rect.setAttribute('width', String(Math.min(1, scrollY / total) * 1000));
    if (!REDUCED) {
      const heroHeight = hero?.offsetHeight || 0;
      if (scrollY < heroHeight * 1.2) {
        layers.forEach((layer) => {
          layer.style.transform = `translateY(${(scrollY * Number(layer.dataset.depth || 0)).toFixed(1)}px)`;
        });
      }
    }
    if (trail) {
      const box = trail.ownerSVGElement.getBoundingClientRect();
      const t = REDUCED ? 1 : Math.min(1, Math.max(0, (innerHeight - box.top) / (innerHeight * 0.75 + box.height * 0.5)));
      trail.style.strokeDashoffset = String(1 - t);
    }
  }
  const request = () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(frame);
    }
  };
  addEventListener('scroll', request, { passive: true });
  addEventListener('resize', () => { place(); request(); });

  new MutationObserver(() => {
    if (content.querySelector('.classic-section') && sections.length !== content.querySelectorAll('.classic-section').length) {
      buildStops();
      request();
    }
  }).observe(content, { childList: true });
  if (content.querySelector('.classic-section')) buildStops();
  // Images and fonts change the page height after load.
  addEventListener('load', () => { place(); request(); });
  request();
}
