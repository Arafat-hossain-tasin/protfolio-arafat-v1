import { useState } from 'react';
import {
  Trash2,
  Pin,
  Plus,
  Folder,
  StickyNote,
  FileText,
  MessageCircle,
  Workflow,
  Flag,
  FlaskConical,
  ArrowUpRight,
} from 'lucide-react';
import { api, match, dateLabel, Dialog, Busy, Icon, today } from './common';
const icons = {
  note: StickyNote,
  project: Folder,
  file: FileText,
  thread: MessageCircle,
  workflow: Workflow,
  campaign: Flag,
  experiment: FlaskConical,
};
const date = ['dueDate', 'Deadline', 'date'],
  project = ['projectId', 'Project', 'project'],
  category = ['category', 'Category'],
  detail = ['description', 'Details', 'textarea'],
  channel = ['channel', 'Channel'];
const fields = {
  project: [
    ['status', 'Status', ['Planned', 'Active', 'Paused', 'Complete']],
    date,
    detail,
    ['milestones', 'Milestones · one per line', 'textarea'],
  ],
  task: [
    project,
    date,
    ['priority', 'Priority', ['Normal', 'Low', 'High', 'Urgent']],
    ['status', 'Status', ['To do', 'In progress', 'Done']],
    ['notes', 'Notes', 'textarea'],
  ],
  note: [
    category,
    project,
    ['tags', 'Tags · comma separated'],
    ['url', 'Reference URL', 'url'],
    ['description', 'Content', 'textarea'],
    ['pinned', 'Pin this note', 'checkbox'],
    ['verified', 'I verified the reference', 'checkbox'],
  ],
  file: [category, project],
  campaign: [
    channel,
    ['audience', 'Audience'],
    ['dueDate', 'Calendar date', 'date'],
    ['status', 'Status', ['Draft', 'Planned', 'Active', 'Finished']],
    ['visits', 'Visits', 'number'],
    ['conversions', 'Converted visits', 'number'],
    ['description', 'Plan and content', 'textarea'],
  ],
  experiment: [
    channel,
    date,
    ['status', 'Status', ['Planned', 'Running', 'Concluded']],
    ['description', 'Hypothesis, results and next steps', 'textarea'],
  ],
  workflow: [
    [
      'trigger',
      'Trigger',
      ['Manual', 'Task completed', 'Note created', 'Project created', 'File uploaded'],
    ],
    ['action', 'Action', ['Notify', 'Create task', 'Create note']],
    ['detail', 'Notification or item title'],
    ['enabled', 'Enable workflow', 'checkbox'],
    ['approval', 'Ask for approval on every run', 'checkbox'],
  ],
};
export const endpoint = (item) =>
  'oru/items/' + item.type + (item.id ? '/' + encodeURIComponent(item.id) : '');
export function Editor({ item, data, close, save, edit, render }) {
  const { type, id } = item,
    [error, fail] = useState(''),
    [busy, set] = useState(false);
  const linked =
    type === 'project' && id
      ? [...data.tasks, ...data.notes, ...data.files].filter((i) => i.projectId === id)
      : [];
  async function act(fn) {
    set(true);
    try {
      const result = await fn();
      item.onUploaded?.(result.id);
      close();
    } catch (e) {
      fail(e.message);
      set(false);
    }
  }
  function submit(e) {
    e.preventDefault();
    const form = new FormData(e.target),
      body = Object.fromEntries(form);
    for (const [name, , kind] of fields[type]) {
      if (kind === 'checkbox') body[name] = form.has(name);
      if (kind === 'number') body[name] = Number(body[name]);
    }
    act(() => (type === 'file' && !id ? save('oru/files', form, 'POST') : save(endpoint(item), body)));
  }
  return (
    <Dialog title={(id ? 'Edit ' : type === 'file' ? 'Upload ' : 'New ') + type} close={close}>
      <form onSubmit={submit} className="stack editor">
        {type === 'file' ? (
          id ? (
            <b>{item.title}</b>
          ) : (
            <label>
              Choose a document, code file or image
              <input required type="file" name="file" />
              <small>Up to 8 MB · PDF, UTF-8 text and code, PNG, JPEG or WebP</small>
            </label>
          )
        ) : (
          <label>
            Title
            <input name="title" defaultValue={item.title} maxLength="160" required autoFocus />
          </label>
        )}
        {type === 'task' && (
          <small>
            Assigned to you{item.completedAt ? ' · Completed ' + dateLabel(item.completedAt) : ''}
          </small>
        )}
        <div className="grid">
          {fields[type].map(([name, label, kind]) => {
            const props = { name, defaultValue: item[name], required: name === 'detail' };
            if (kind === 'checkbox')
              return (
                <label className="row full" key={name}>
                  <input
                    type="checkbox"
                    name={name}
                    defaultChecked={item[name] ?? type === 'workflow'}
                  />
                  {label}
                </label>
              );
            return (
              <label className={kind === 'textarea' || name === 'detail' ? 'full' : ''} key={name}>
                {label}
                {kind === 'project' ? (
                  <select {...props}>
                    <option value="">No project</option>
                    {data.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                ) : Array.isArray(kind) ? (
                  <select {...props}>
                    {kind.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                ) : kind === 'textarea' ? (
                  <textarea
                    {...props}
                    rows={name === 'description' ? 7 : 3}
                    maxLength={name === 'notes' ? 1200 : name === 'milestones' ? 3000 : 40000}
                  />
                ) : (
                  <input
                    {...props}
                    type={kind || 'text'}
                    min={kind === 'number' ? 0 : undefined}
                    maxLength={kind === 'url' ? 2048 : 160}
                  />
                )}
              </label>
            );
          })}
        </div>
        {error && <p role="alert">{error}</p>}
        <div className="between">
          <button className="primary" disabled={busy}>
            {busy ? <Busy /> : type === 'file' && !id ? 'Upload file' : 'Save ' + type}
          </button>
          {id && (
            <button
              type="button"
              className="danger"
              disabled={busy}
              onClick={() =>
                confirm('Delete this ' + type + ' permanently?') &&
                act(() =>
                  save(type === 'file' ? 'oru/files/' + id : endpoint(item), undefined, 'DELETE'),
                )
              }
            >
              <Trash2 />
              Delete
            </button>
          )}
        </div>
      </form>
      {type === 'project' && id && (
        <>
          <hr />
          <h3>Related items</h3>
          {linked.map(render)}
          <div className="row">
            {['task', 'note', 'file'].map((t) => (
              <button key={t} onClick={() => edit(t, { projectId: id })}>
                <Plus />
                {t}
              </button>
            ))}
          </div>
        </>
      )}
    </Dialog>
  );
}
export function Item({ item, data, edit, save, notify, select }) {
  const { type, title, dueDate, done, pinned, status, id } = item,
    I = icons[type];
  const tasks = type === 'project' ? data.tasks.filter((t) => t.projectId === id) : [];
  const progress = tasks.length
    ? Math.round((100 * tasks.filter((t) => t.done).length) / tasks.length)
    : status === 'Complete'
      ? 100
      : 0;
  const meta = [
    type === 'workflow' ? (item.enabled ? 'Enabled' : 'Disabled') : status,
    item.trigger,
    item.priority,
    item.category,
    item.tags,
    item.channel,
    item.studio,
    item.verified && 'Owner verified',
    data.projects.find((p) => p.id === item.projectId)?.title,
    done ? 'Completed ' + dateLabel(item.completedAt) : dateLabel(dueDate),
    type === 'project' && progress + '% · ' + tasks.length + (tasks.length === 1 ? ' task' : ' tasks'),
    type === 'file' && Math.ceil(item.size / 1024) + ' KB',
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <div className="line row record">
      {type === 'task' ? (
        <input
          type="checkbox"
          aria-label={'Complete ' + title}
          checked={!!done}
          onChange={() =>
            save(endpoint(item), { ...item, status: done ? 'To do' : 'Done' }).catch((e) =>
              notify(e.message),
            )
          }
        />
      ) : pinned ? (
        <Pin />
      ) : (
        <I />
      )}
      <button className="bare copy" onClick={() => select(item)}>
        <strong className={done ? 'strike' : ''}>{title}</strong>
        {meta && (
          <small
            className={
              dueDate &&
              dueDate < today() &&
              !done &&
              !['Complete', 'Finished', 'Concluded'].includes(status)
                ? 'danger'
                : ''
            }
          >
            {meta}
          </small>
        )}
        {type === 'project' && <progress value={progress} max="100" />}
      </button>
      {item.url && /^https?:\/\//i.test(item.url) && (
        <a href={item.url} target="_blank" rel="noreferrer" title="Open source">
          <ArrowUpRight />
        </a>
      )}
    </div>
  );
}
export function Collection({
  type,
  data,
  render,
  edit,
  items = data[type + 's'],
  defaults = {},
  title,
  children,
}) {
  const [q, search] = useState(''),
    [filter, choose] = useState('');
  const keys = {
    note: 'category',
    file: 'category',
    task: 'status',
    project: 'status',
    campaign: 'channel',
    experiment: 'status',
  };
  const key = keys[type],
    options = [...new Set(items.map((i) => i[key]).filter(Boolean))];
  const results = items.filter((i) => match(i, q) && (!options.includes(filter) || filter === i[key]));
  return (
    <section className="panel stack">
      <div className="between">
        <h2>
          {title || type[0].toUpperCase() + type.slice(1) + 's'} <small>{results.length}</small>
        </h2>
        <button className="primary" onClick={() => edit(type, defaults)}>
          <Plus />
          {type === 'file' ? 'Upload file' : 'New ' + type}
        </button>
      </div>
      <div className="row filters">
        <input
          type="search"
          value={q}
          placeholder={'Search ' + type + 's'}
          onChange={(e) => search(e.target.value)}
        />
        {options.length > 0 && (
          <select aria-label="Filter" value={filter} onChange={(e) => choose(e.target.value)}>
            <option value="">
              All {key === 'category' ? 'categories' : key === 'status' ? 'statuses' : 'channels'}
            </option>
            {options.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        )}
      </div>
      {children}
      <div>
        {results.length ? (
          results.map(render)
        ) : (
          <p>{items.length ? 'No matches.' : 'No ' + type + 's yet.'}</p>
        )}
      </div>
    </section>
  );
}
