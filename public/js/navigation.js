import home from '../index.html';
import about from '../about.html';
import education from '../education.html';
import experience from '../experience.html';
import skills from '../skills.html';
import projects from '../projects.html';
import contact from '../contact.html';
import repository from '../repository.html';

export const navigationTime = 520;
const exitTime = navigationTime * 0.32;
export const pages = [
  { label: 'Home', href: '/', html: home, ariaLabel: 'Go to home page' },
  { label: 'About', href: '/about.html', html: about, ariaLabel: 'About Arafat' },
  { label: 'Education', href: '/education.html', html: education },
  { label: 'Experience', href: '/experience.html', html: experience },
  { label: 'Skills', href: '/skills.html', html: skills },
  { label: 'Projects', href: '/projects.html', html: projects },
  { label: 'Repository', href: '/repository.html', html: repository, ariaLabel: 'Public repository' },
  { label: 'Contact', href: '/contact.html', html: contact }
];

export function pageFor(url) {
  if (url.origin !== location.origin) return;
  const path = url.pathname === '/index.html' ? '/' : url.pathname;
  return pages.find(page => page.href === path);
}

// Reuse the direct entry's markup and keep each other page mounted exactly once.
function preparePages(current) {
  const parser = new DOMParser();
  const footer = document.querySelector('.footer');
  for (const page of pages) {
    const source = page === current ? document : parser.parseFromString(page.html, 'text/html');
    page.main = source.querySelector('main');
    page.main.tabIndex = -1;
    page.title = source.title;
    page.description = source.querySelector('meta[name="description"]').content;
    if (page !== current) {
      page.main.hidden = true;
      page.main.removeAttribute('id');
      footer.before(page.main);
    }
  }
  current.main.id = 'main';
  document.getElementById('year').textContent = new Date().getFullYear();
}

export function startNavigation(renderMenu) {
  let current = pageFor(location);
  preparePages(current);
  const description = document.querySelector('meta[name="description"]');
  const repositoryButton = document.querySelector('.header-repository');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const scrollPositions = new Map();
  let entry = history.state?.entry ?? 0;
  let route = location.pathname + location.search;
  let animation;
  history.scrollRestoration = 'manual';
  history.replaceState({ entry }, '');

  function select(page) {
    renderMenu(page);
    if (page.href === repositoryButton.pathname) repositoryButton.setAttribute('aria-current', 'page');
    else repositoryButton.removeAttribute('aria-current');
  }
  select(current);

  function changePage(url, restore = false) {
    const next = pageFor(url);
    route = url.pathname + url.search;
    const direction = Math.sign(pages.indexOf(next) - pages.indexOf(current)) || 1;
    scrollPositions.set(entry, window.scrollY);
    if (restore) {
      entry = history.state?.entry ?? 0;
    } else {
      entry += 1;
      history.pushState({ entry }, '', url);
    }

    select(next);
    const previous = getComputedStyle(current.main);
    const start = { opacity: previous.opacity, transform: previous.transform };
    animation?.cancel();
    document.body.classList.remove('home-entering');
    const animate = !reducedMotion.matches && !!current.main.animate;

    function reveal() {
      current.main.hidden = true;
      current.main.removeAttribute('id');
      current = next;
      current.main.id = 'main';
      current.main.hidden = false;
      document.body.dataset.page = current.label.toLowerCase();
      document.body.classList.toggle('portfolio-home', current.href === '/');
      document.title = current.title;
      description.content = current.description;
      window.dispatchEvent(new Event('portfolio:page'));
      current.main.focus({ preventScroll: true });
      const anchor = url.hash && document.getElementById(url.hash.slice(1));
      if (anchor) anchor.scrollIntoView({ behavior: 'instant' });
      else window.scrollTo({ top: restore ? scrollPositions.get(entry) || 0 : 0, behavior: 'instant' });
      if (animate) {
        animation = current.main.animate([
          { opacity: 0, transform: `translateX(${direction * 24}px)` },
          { opacity: 1, transform: 'none' }
        ], { duration: navigationTime - exitTime, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
    }

    if (!animate) return reveal();
    const exit = current.main.animate([
      start,
      { opacity: 0, transform: `translateX(${-direction * 14}px)` }
    ], { duration: exitTime, easing: 'ease-in', fill: 'forwards' });
    animation = exit;
    exit.onfinish = () => {
      if (animation !== exit) return;
      exit.cancel();
      reveal();
    };
  }

  function navigate(href) {
    const url = new URL(href, location.href);
    if (url.href === location.href) {
      window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'instant' : 'smooth' });
      return;
    }
    changePage(url);
  }

  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href]');
    if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
    if (!pageFor(link) || link.getAttribute('href').startsWith('#')) return;
    event.preventDefault();
    if (link.matches('.button') && !reducedMotion.matches) {
      link.animate?.([{ scale: '1' }, { scale: '.94' }, { scale: '1' }], {
        duration: exitTime, easing: 'ease-out'
      });
    }
    navigate(link.href);
  });
  window.addEventListener('popstate', () => {
    // Native fragment links, including Skip to content, stay on the same page.
    if (route === location.pathname + location.search) return;
    changePage(new URL(location.href), true);
  });
  return navigate;
}
