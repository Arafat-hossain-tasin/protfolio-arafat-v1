import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import GooeyNav from './widgets/GooeyNav.jsx';
import Counter from './widgets/Counter.jsx';
import ChromaGrid from './widgets/ChromaGrid.jsx';
import Folder from './widgets/Folder.jsx';
import './widgets-entry.css';
import StaggeredMenu from './widgets/StaggeredMenu.jsx';
import './widgets/StaggeredMenu.css';

const menuItems = [
  { label: 'Home', href: '/' }, { label: 'About', href: '/about.html' },
  { label: 'Education', href: '/education.html' }, { label: 'Experience', href: '/experience.html' },
  { label: 'Skills', href: '/skills.html' }, { label: 'Projects', href: '/projects.html' },
  { label: 'Contact', href: '/contact.html' },
];
const menuItemsMobile = [
  { label: 'Home', ariaLabel: 'Go to home page', link: '/' },
  { label: 'About', ariaLabel: 'About Arafat', link: '/about.html' },
  { label: 'Education', ariaLabel: 'Education', link: '/education.html' },
  { label: 'Experience', ariaLabel: 'Experience', link: '/experience.html' },
  { label: 'Skills', ariaLabel: 'Skills', link: '/skills.html' },
  { label: 'Projects', ariaLabel: 'Projects', link: '/projects.html' },
  { label: 'Repository', ariaLabel: 'Public repository', link: '/repository.html' },
  { label: 'Contact', ariaLabel: 'Contact', link: '/contact.html' },
  { label: 'Log in', ariaLabel: 'Log in to workspace', link: '/admin' },
];

function MobileMenu() {
  return <div className="mobile-menu-wrap"><button className="mobile-menu-trigger" aria-controls="mobile-menu-panel" aria-expanded="false">Menu <span>＋</span></button><div id="mobile-menu-panel" className="mobile-menu-panel" aria-hidden="true"><nav aria-label="Mobile navigation">{menuItemsMobile.map((item, i) => <a key={item.label} href={item.link}><small>{String(i + 1).padStart(2, '0')}</small>{item.label}<span>↗</span></a>)}</nav><div className="mobile-menu-foot"><span>Md Arafat Hossain</span><a href="/admin">Workspace login ↗</a></div></div></div>;
}

function Navigation() {
  const current=menuItems.findIndex(item=>item.href===(location.pathname==='/'?'/':location.pathname));
  return <><div className="gooey-nav-mount"><GooeyNav items={menuItems} initialActiveIndex={Math.max(0,current)} theme="dark" size="sm" frame colors={['#c3a3ff','#8256bf']} color="#c5a6ff" activeTextColor="#180f22" particleCount={9} spread={38} animationTime={520} hoverEffect /></div><div className="mobile-staggered-menu"><StaggeredMenu position="right" colors={['#311943','#160e20']} items={menuItemsMobile} socialItems={[{label:'GitHub',link:'https://github.com'},{label:'Email',link:'/contact.html'}]} displaySocials displayItemNumbering menuButtonColor="#eadcff" openMenuButtonColor="#eadcff" changeMenuColorOnOpen accentColor="#c5a1ff" logoUrl="/assets/arafat-mark.svg" isFixed closeOnClickAway /></div></>;
}

function usePortfolio() {
  const [data, setData] = useState({ profile: {}, content: [], resources: [] });
  useEffect(() => { fetch('/api/site').then(r => r.json()).then(setData).catch(() => {}); }, []);
  return data;
}

const projectImage = item => {
  const url = item.image || item.url || '';
  return item.image || /\.(jpg|jpeg|png|webp|avif|gif)(\?.*)?$/i.test(url) ? url : '/assets/project-cover.svg';
};
const palette = ['#c5a1ff','#9b75e2','#7f9cff','#dda1ff','#91d6c5'];

function ProjectGrid({ projects }) {
  const showcase = projects.length ? projects : [{ title:'Developer Portfolio & Workspace', description:'The site you are browsing: a full-stack portfolio with an interactive 3D ID card, private resource library, and a personal task workspace.', meta:'Full-stack · 3D · Express', url:'/' }];
  const cards = showcase.map((item, i) => ({
    image: projectImage(item), title: item.title, subtitle: item.meta || 'Selected build',
    accent: palette[i % palette.length], url: item.github || item.url || '/projects.html', description: item.description
  }));
  return <ChromaGrid items={cards} columns={3} minCardWidth={240} gap={18} radius={320} softness={0.68} damping={0.5} grayscale={0.72} dim={0.1} glow={0.65} borderGlow={1} frame theme="dark" />;
}

function Metrics({ data }) {
  const projects = Math.max(1,data.content.filter(x => x.section === 'projects').length);
  const skills = data.content.filter(x => x.section === 'skills').length;
  const folders = data.resources.filter(x => x.kind === 'folder').length;
  return <div className="metrics-grid"><article><Counter value={projects} fontSize="clamp(32px,4vw,54px)" fontWeight={700} textColor="#d0b5ff" /><span>Projects</span></article><article><Counter value={skills} fontSize="clamp(32px,4vw,54px)" fontWeight={700} textColor="#d0b5ff" /><span>Skills & tools</span></article><article><Counter value={folders || 3} fontSize="clamp(32px,4vw,54px)" fontWeight={700} textColor="#d0b5ff" /><span>Open folders</span></article></div>;
}

function ResourceFolders({ data }) {
  const parent = new URLSearchParams(location.search).get('folder');
  const resources = data.resources.filter(x => x.kind === 'folder' && x.visibility === 'public' && x.published && (x.parentId || '') === (parent || ''));
  const folders = resources.length ? resources : [
    { id:'projects', name:'Projects', children:[{title:'Web applications',description:'Selected builds and demos.'},{title:'Source code',description:'GitHub projects and experiments.'}] },
    { id:'learning', name:'Learning', children:[{title:'Programming',description:'Practice, notes, and problem solving.'},{title:'Engineering',description:'Tools and techniques I am learning.'}] },
    { id:'resources', name:'Resources', children:[{title:'Notes',description:'Useful notes and references.'},{title:'Downloads',description:'Public files and documents.'}] },
  ];
  return <div className="folder-grid">{folders.map((folder, i) => {
    const nested = folder.children || data.resources.filter(item => item.parentId === folder.id).map(item => ({ id:item.id, kind:item.kind, title:item.name, description:item.description || item.type, image:item.kind === 'file' ? item.url : undefined, url:item.kind === 'file' ? item.url : undefined }));
    const pages = (nested.length ? nested : [{title:'Open folder',description:'Browse this collection in the public repository.'}]).slice(0,6);
    return <article className="folder-card" key={folder.id}><Folder mode="book" variant={i === 1 ? 'glass' : 'solid'} layout="spread" color={palette[i % palette.length]} label={folder.name} items={pages} theme="dark" size={0.68} onItemClick={item => { if(item?.kind==='folder')location.href=`/repository.html?folder=${encodeURIComponent(item.id)}`;else if(item?.url)window.open(item.url,'_blank','noopener');else if(item?.id)location.href=`/repository.html?folder=${encodeURIComponent(item.id)}`;else location.href='/repository.html'; }} /><p>{folder.description || `${pages.length} items · click to explore`}</p></article>;
  })}</div>;
}

function mount(id, node) { const root = document.getElementById(id); if (root) createRoot(root).render(node); }
mount('gooey-nav-root', <Navigation />);
const dataPromise = fetch('/api/site').then(r=>r.json()).catch(()=>({profile:{},content:[],resources:[]}));
dataPromise.then(data => {
  const projects = data.content.filter(x => x.section === 'projects' && x.published !== false);
  mount('metrics-root', <Metrics data={data} />);
  document.querySelectorAll('[data-project-grid]').forEach(el => createRoot(el).render(<ProjectGrid projects={projects} />));
  document.querySelectorAll('[data-folder-grid]').forEach(el => createRoot(el).render(<ResourceFolders data={data} />));
  const count=document.querySelector('[data-project-count]'); if(count){const total=Math.max(1,projects.length);count.textContent=`${total} featured project${total===1?'':'s'}`;}
  window.dispatchEvent(new Event('portfolio:content-ready'));
});

