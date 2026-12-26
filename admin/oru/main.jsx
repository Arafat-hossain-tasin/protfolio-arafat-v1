import { ChatPlan } from './ChatPlan';
import { Marketing } from './Marketing';
import { Automation } from './Automation';
import { Studio } from './Studios';
import { SearchWorkspace } from './Search';
import { Voice } from './Voice';
import { Chat, Setup, Preview } from './Chat';
import { createRoot } from 'react-dom/client';
import { useEffect, useState, useRef } from 'react';
import { Settings, ArrowUpRight, LogOut } from 'lucide-react';
import { api, Busy, Dialog, today } from './common';
import { Login } from './Login';
import { Shell, pages } from './Shell';
import { Overview } from './Overview';
import { Collection, Item, Editor } from './Records';
import './base.css';
import './work.css';
import './scene.css';
const pageId = () =>
  Object.hasOwn(pages, location.hash.slice(1)) ? location.hash.slice(1) : 'overview';
function App() {
  const [target, request] = useState({});
  const [auth, sign] = useState(),
    [data, set] = useState(),
    [error, fail] = useState(''),
    [page, navigate] = useState(pageId),
    [modal, open] = useState(),
    [message, show] = useState(''),
    timer = useRef();
  const notify = (text) => {
    show(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => show(''), 3500);
  };
  async function refresh() {
    set(await api('oru'));
  }
  async function save(url, body, method = 'PUT') {
    const result = await api(url, body, method);
    await refresh();
    notify(method === 'DELETE' ? 'Deleted' : 'Saved');
    return result;
  }
  async function logout() {
    try {
      await api('auth/logout', {});
      if (window.BroadcastChannel) new BroadcastChannel('oru-session').postMessage('logout');
      location.replace('/admin');
    } catch (e) {
      notify(e.message);
    }
  }
  useEffect(() => {
    api('auth/status')
      .then((a) => {
        sign(a);
        if (a.signedIn) return refresh();
      })
      .catch((e) => fail(e.message));
    const change = () => {
      navigate(pageId());
      open(null);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', change);
    const restore = (e) => {
      if (e.persisted) location.reload();
    };
    window.addEventListener('pageshow', restore);
    return () => {
      window.removeEventListener('hashchange', change);
      window.removeEventListener('pageshow', restore);
    };
  }, []);
  useEffect(() => {
    if (!auth?.signedIn) return;
    const expire = () => location.replace('/admin');
    const deadline = setTimeout(expire, Math.max(0, auth.expires - Date.now()));
    const channel = window.BroadcastChannel ? new BroadcastChannel('oru-session') : null;
    if (channel) channel.onmessage = expire;
    return () => {
      clearTimeout(deadline);
      channel?.close();
    };
  }, [auth]);
  if (error)
    return (
      <div className="panel stack">
        <p role="alert">{error}</p>
        <button onClick={() => location.reload()}>Try again</button>
      </div>
    );
  if (auth && !auth.signedIn) return <Login configured={auth.configured} />;
  if (!data)
    return (
      <main className="content">
        <Busy />
      </main>
    );
  const intent = target.page === page ? target : {};
  const close = () => {
    open(null);
  };
  function go(id, next = {}) {
    request({ ...next, page: id });
    close();
    location.hash = id;
    window.scrollTo(0, 0);
  }
  function ask(prompt, file) {
    go('ai', { prompt, file });
  }
  function edit(type, item = {}) {
    open({ ...item, type });
  }
  function select(item) {
    if (item.type === 'file') return open({ preview: item });
    if (item.type === 'thread')
      return go(item.studio === 'growth' ? 'marketing' : item.studio, {
        id: item.id,
        studio: item.studio,
      });
    edit(item.type, item);
  }
  const render = (item) => (
    <Item key={item.type + item.id} {...{ item, data, edit, save, notify, select }} />
  );
  const ctx = {
    intent,
    ask,
    data,
    render,
    edit,
    select,
    go,
    open,
    refresh,
    notify,
    save,
    close,
    page,
    voice: (id) => go('ai', { voice: true, id: typeof id === 'string' ? id : undefined }),
  };
  const items = [
    ...data.projects,
    ...data.notes,
    ...data.tasks,
    ...data.files,
    ...data.threads,
    ...data.campaigns,
    ...data.experiments,
    ...data.workflows,
  ];
  const due = items.filter(
    (i) =>
      i.dueDate &&
      i.dueDate <= today() &&
      !i.done &&
      !['Complete', 'Finished', 'Concluded'].includes(i.status),
  );
  const portfolio = (
    <a className="btn" href="/admin/portfolio">
      Portfolio editor, planner & inbox <ArrowUpRight />
    </a>
  );
  return (
    <Shell
      alerts={due.length + data.inbox + data.runs.filter((r) => r.status === 'Pending').length}
      {...ctx}
      logout={logout}
    >
      {page === 'ai' && intent.voice && <Voice {...ctx} />}
      {page === 'ai' && !intent.voice && <Chat key={intent.id || intent.file} {...ctx} />}
      {modal?.preview && <Preview item={modal.preview} {...ctx} />}
      {['coding', 'research'].includes(page) && <Studio key={page} {...ctx} />}
      {page === 'marketing' && <Marketing key={intent.id} {...ctx} />}
      {page === 'automation' && <Automation {...ctx} />}
      {page === 'overview' && <Overview {...ctx} />}
      {['notes', 'projects', 'tasks', 'files'].includes(page) && (
        <Collection key={page} type={page.slice(0, -1)} {...ctx} />
      )}
      {page === 'settings' && (
        <section className="panel stack">
          <h2>
            <Settings />
            Personal account
          </h2>
          <p>Signed in as {data.name}. Sessions expire after eight hours.</p>
          {portfolio}
          {data.ai.plan && <ChatPlan plan={data.ai.plan} refresh={refresh} />}
          {data.ai.provider ? <section className="setup stack">
            <strong>{data.ai.model} · {data.ai.provider}</strong>
            <p>Works online without your PC. No paid model fallback. Recent chat and selected document text go through Vercel AI Gateway to NVIDIA, which may retain prompts and replies for model improvement. Avoid sensitive data.</p>
            <a className="link" href="https://vercel.com/ai-gateway/models/nvidia/nemotron-3.5-lightning-free" target="_blank" rel="noreferrer">Model details and privacy</a>
          </section> : data.ai.plan?.connected ? null : !data.ai.chat ? (
            <Setup />
          ) : (
            <p>Chat provider configured · {data.ai.vision ? 'Image input enabled' : 'Text only'}</p>
          )}
          <p>{data.ai.realtime ? 'Realtime provider configured' : 'Browser voice fallback'}</p>
          <details>
            <summary>External integrations</summary>
            {data.integrations.map((i) => (
              <div className="between line" key={i.service}>
                {i.service}
                <small>
                  {i.scope} · {i.configured ? 'Configured' : 'Disconnected'}
                </small>
              </div>
            ))}
          </details>
          <button onClick={logout}>
            <LogOut />
            Sign out
          </button>
        </section>
      )}
      {modal?.type && <Editor key={modal.type + modal.id} item={modal} {...ctx} />}
      {modal === 'search' && <SearchWorkspace {...ctx} items={items} />}
      {modal === 'alerts' && (
        <Dialog title="Notifications" close={close}>
          {data.inbox > 0 && <p>{data.inbox} unread messages</p>}
          {portfolio}
          <button className="link" onClick={() => go('automation')}>
            {data.runs.filter((r) => r.status === 'Pending').length} pending approvals
          </button>
          <h3>Due by today</h3>
          {due.length ? due.map(render) : <p>All caught up.</p>}
          {data.activity
            .filter((a) => a.kind === 'alert')
            .map((a) => (
              <div className="line" key={a.id}>
                {a.title}
              </div>
            ))}
        </Dialog>
      )}
      {modal === 'activity' && (
        <Dialog title="Activity log" close={close}>
          {data.activity.map((a) => (
            <div className="line between" key={a.id}>
              {a.title}
              <small>{new Date(a.time).toLocaleString()}</small>
            </div>
          ))}
        </Dialog>
      )}
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </Shell>
  );
}
createRoot(document.getElementById('root')).render(<App />);
