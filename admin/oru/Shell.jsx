import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Sparkles,
  Folder,
  CodeXml,
  Microscope,
  Megaphone,
  Workflow,
  Files,
  NotebookText,
  ListChecks,
  Settings,
  PanelLeft,
  Search,
  Bell,
  LogOut,
  X,
} from 'lucide-react';
import { Brand, Icon } from './common';
export const pages = {
  overview: ['Overview', LayoutDashboard],
  ai: ['ORU AI', Sparkles],
  projects: ['Projects', Folder],
  coding: ['Coding Studio', CodeXml],
  research: ['Research Lab', Microscope],
  marketing: ['Marketing Studio', Megaphone],
  automation: ['Automation Center', Workflow],
  files: ['Files & Documents', Files],
  notes: ['Notes & Knowledge', NotebookText],
  tasks: ['Tasks & Planning', ListChecks],
  settings: ['Settings', Settings],
};
export function Shell({ alerts, page, go, open, data, logout, children }) {
  const [mini, collapse] = useState(false),
    [menu, show] = useState(false);
  useEffect(() => {
    function key(e) {
      if (e.key === 'Escape') show(false);
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        open('search');
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [open]);
  return (
    <div className={'shell ' + (mini ? 'mini ' : '') + (menu ? 'opened' : '')}>
      {menu && <div className="scrim mobile" onClick={() => show(false)} />}
      <aside>
        <div className="between">
          <Brand />
          <div className="mobile">
            <Icon label="Close menu" icon={X} onClick={() => show(false)} />
          </div>
        </div>
        <nav>
          {Object.entries(pages).map(([id, [title, I]]) => (
            <button
              title={title}
              aria-label={title}
              aria-current={page === id ? 'page' : undefined}
              key={id}
              onClick={() => {
                go(id);
                show(false);
              }}
            >
              <I />
              <span>{title}</span>
            </button>
          ))}
        </nav>
        <div className="owner row">
          <button
            className="bare"
            title="Owner settings"
            onClick={() => {
              go('settings');
              show(false);
            }}
          >
            <img src="/assets/arafat-hossain.jpg" alt="" />
            <span>
              {data.name}
              <small>Personal account</small>
            </span>
          </button>
          {!mini && <Icon icon={LogOut} label="Sign out" onClick={logout} />}
        </div>
      </aside>
      <header className="top between">
        <div className="row">
          <Icon
            icon={PanelLeft}
            label="Toggle sidebar"
            onClick={() => (matchMedia('(max-width:900px)').matches ? show(!menu) : collapse(!mini))}
          />
          <h2>{pages[page][0]}</h2>
        </div>
        <div className="row">
          <button className="search" aria-label="Search workspace" onClick={() => open('search')}>
            <Search />
            <span>Search workspace</span>
            <kbd>Ctrl K</kbd>
          </button>
          <div className={alerts ? 'notice' : ''}>
            <Icon label="Notifications" icon={Bell} onClick={() => open('alerts')} />
          </div>
        </div>
      </header>
      <main className="content">{children}</main>
    </div>
  );
}
