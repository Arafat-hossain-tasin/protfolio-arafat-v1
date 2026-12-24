import React from 'react';
import { createRoot } from 'react-dom/client';
import GooeyNav from './widgets/GooeyNav.jsx';
import Counter from './widgets/Counter.jsx';
import ChromaGrid from './widgets/ChromaGrid.jsx';
import Folder from './widgets/Folder.jsx';
import './widgets-entry.css';
import StaggeredMenu from './widgets/StaggeredMenu.jsx';
import './widgets/StaggeredMenu.css';

import { navigationTime, pageFor, pages, startNavigation } from './navigation.js';
import { renderHome } from './home.js';
import { renderSubpages, bindContactForm } from './subpage.js';
import { folderUrl, setupRepository } from './repository.js';

const menuItems = pages.filter(page => page.href !== '/repository.html');
const menuItemsMobile = [
  ...pages.map(({ label, href, ariaLabel }) => ({ label, link: href, ariaLabel: ariaLabel || label })),
  { label: 'Log in', ariaLabel: 'Log in to workspace', link: '/admin' },
];

function Navigation({ page }) {
  return <>
    <div className="gooey-nav-mount">
      <GooeyNav items={menuItems} activeIndex={menuItems.indexOf(page)} theme="dark" size="sm" frame
        colors={['#c3a3ff','#8256bf']} color="#c5a6ff" activeTextColor="#180f22"
        particleCount={9} spread={38} animationTime={navigationTime} hoverEffect />
    </div>
    <div className="mobile-staggered-menu">
      <StaggeredMenu position="right" colors={['#311943','#160e20']} items={menuItemsMobile}
        currentPath={page.href} socialItems={[{ label: 'GitHub', link: 'https://github.com' }, { label: 'Email', link: '/contact.html' }]}
        displaySocials displayItemNumbering menuButtonColor="#eadcff" openMenuButtonColor="#eadcff"
        changeMenuColorOnOpen accentColor="#c5a1ff" logoUrl="/assets/arafat-mark.svg" isFixed closeOnClickAway />
    </div>
  </>;
}

const projectImage = item => {
  const url = item.image || item.url || '';
  return item.image || /\.(jpg|jpeg|png|webp|avif|gif)(\?.*)?$/i.test(url) ? url : '/assets/project-cover.svg';
};
const palette = ['#c5a1ff','#9b75e2','#7f9cff','#dda1ff','#91d6c5'];

function ProjectGrid({ projects }) {
  const showcase = projects.length ? projects : [{ title:'Developer Portfolio & Workspace', description:'The site you are browsing: a full-stack portfolio with an interactive 3D ID card, private resource library, and a personal task workspace.', meta:'Full-stack · 3D · Express', url:'/' }];
  const cards = showcase.map((item, i) => {
    const url = item.github || item.url || '/projects.html';
    const destination = document.createElement('a');
    destination.href = url;
    return {
      image: projectImage(item), title: item.title, subtitle: item.meta || 'Selected build',
      accent: palette[i % palette.length], url, description: item.description,
      target: pageFor(destination) ? '_self' : '_blank'
    };
  });
  return <ChromaGrid items={cards} columns={3} minCardWidth={240} gap={18} radius={320} softness={0.68} damping={0.5} grayscale={0.72} dim={0.1} glow={0.65} borderGlow={1} frame theme="dark" />;
}

function Metrics({ data }) {
  const projects = Math.max(1,data.content.filter(x => x.section === 'projects').length);
  const skills = data.content.filter(x => x.section === 'skills').length;
  const folders = data.resources.filter(x => x.kind === 'folder').length;
  return <div className="metrics-grid"><article><Counter value={projects} fontSize="clamp(32px,4vw,54px)" fontWeight={700} textColor="#d0b5ff" /><span>Projects</span></article><article><Counter value={skills} fontSize="clamp(32px,4vw,54px)" fontWeight={700} textColor="#d0b5ff" /><span>Skills & tools</span></article><article><Counter value={folders} fontSize="clamp(32px,4vw,54px)" fontWeight={700} textColor="#d0b5ff" /><span>Open folders</span></article></div>;
}

function ResourceFolders({ folders, resources, openFolder, openFile, workspace }) {
  return <div className="folder-grid">{folders.map((folder, index) => {
    const children = resources.filter(item => item.parentId === folder.id);
    const pages = children.slice(0, 6).map(item => ({
      id: item.id, kind: item.kind, title: item.name, description: item.description || item.type,
      image: !workspace && /^(png|jpe?g|webp|gif|avif)$/i.test(item.type) ? item.url : undefined,
    }));
    return <article className="folder-card" key={folder.id}>
      <Folder mode="book" layout="spread" color={palette[index % palette.length]}
        variant={index % 3 === 1 ? 'glass' : 'solid'} label={folder.name} items={pages}
        theme="dark" size={0.68} onItemClick={item => item.kind === 'folder' ? openFolder(item.id) : openFile(item.id)} />
      {workspace ? <button type="button" className="folder-link" onClick={() => openFolder(folder.id)}>{folder.name} ↗</button> :
        <a className="folder-link" href={folderUrl(folder.id)}>{folder.name} ↗</a>}
      <p>{children.length} {children.length === 1 ? 'item' : 'items'}{workspace ? ' · ' + (folder.published && folder.visibility === 'public' ? 'Published' : 'Private') : ''}</p>
    </article>;
  })}</div>;
}

class PortfolioFolders extends HTMLElement {
  connectedCallback() { this.root = createRoot(this); this.renderFolders(); }
  disconnectedCallback() { this.root?.unmount(); this.root = null; }
  set model(value) { this.folderModel = value; this.renderFolders(); }
  renderFolders() {
    if (!this.root || !this.folderModel) return;
    this.root.render(<ResourceFolders {...this.folderModel} />);
  }
}
customElements.define('portfolio-folders', PortfolioFolders);

function renderPortfolio(data, navigate) {
  const home = pages[0];
  home.title = renderHome(data.profile);
  if (!home.main.hidden) document.title = home.title;
  renderSubpages(data);
  const metrics = document.getElementById('metrics-root');
  if (metrics) createRoot(metrics).render(<Metrics data={data} />);

  const projects = data.content.filter(item => item.section === 'projects' && item.published !== false);
  document.querySelectorAll('[data-project-grid]').forEach(grid => {
    createRoot(grid).render(<ProjectGrid projects={projects} />);
  });
  const total = Math.max(1, projects.length);
  document.getElementById('project-count').textContent =
    `${total} FEATURED PROJECT${total === 1 ? '' : 'S'} · MOVE THE POINTER TO REVEAL`;

  const model = setupRepository(data.resources, navigate);
  const grid = document.querySelector('[data-folder-grid]');
  if (model.folders.length) createRoot(grid).render(<ResourceFolders {...model} />);
  else grid.textContent = 'No public folders yet.';
}

const navigation = document.getElementById('gooey-nav-root');
if (navigation) {
  const root = createRoot(navigation);
  const navigate = startNavigation(page => root.render(<Navigation page={page} />));
  bindContactForm();

  // The separately bundled ID card uses the same request as every public page.
  window.portfolioData = fetch('/api/site', { cache: 'no-store' }).then(response => {
    if (!response.ok) throw new Error('Site unavailable');
    return response.json();
  });
  window.portfolioData.then(data => renderPortfolio(data, navigate)).catch(error => {
    console.error(error);
    document.querySelectorAll('[data-folder-grid], #repo-list, [data-entry-list], #skill-list, [data-project-grid]')
      .forEach(element => { element.textContent = 'Could not load this content. Refresh to try again.'; });
  }).finally(() => {
    window.dispatchEvent(new Event('portfolio:profile-ready'));
    window.dispatchEvent(new Event('portfolio:content-ready'));
  });
}

