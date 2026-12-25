import {
  AudioLines,
  Plus,
  FileUp,
  NotebookPen,
  FolderPlus,
  ListPlus,
  ArrowUpRight,
  Sparkles,
  CalendarDays,
  History,
  CircleCheck,
  Folder,
  StickyNote,
  Files,
} from 'lucide-react';
import { Ink, WorkspaceGlobe } from './Scene';
import { dateLabel } from './common';
export function Overview({ data, go, edit, open, render, voice }) {
  const { tasks, projects, notes, files, activity, name } = data;
  const todo = tasks
    .filter((t) => !t.done)
    .sort((a, b) => (a.dueDate || 'z').localeCompare(b.dueDate || 'z'));
  const hour = new Date().getHours();
  return (
    <div className="stack">
      <section className="hero">
        <Ink />
        <WorkspaceGlobe />
        <div className="heroCopy">
          <div className="row muted">
            <CalendarDays />
            {new Date().toLocaleDateString('en', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
              year: 'numeric',
            })}
          </div>
          <h1>
            Good {hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening'}, {name}.
          </h1>
          <p>
            {todo.length
              ? 'You have ' + todo.length + ' open task' + (todo.length === 1 ? '' : 's') + '. '
              : ''}
            What would you like to work on?
          </p>
          <div className="row">
            <button className="primary" onClick={() => go('ai')}>
              <Sparkles />
              Ask ORU
            </button>
            <button onClick={voice}>
              <AudioLines />
              Voice mode
            </button>
          </div>
        </div>
      </section>
      <div className="quick">
        {[
          [FolderPlus, 'New project', 'project'],
          [ListPlus, 'Add task', 'task'],
          [NotebookPen, 'Write note', 'note'],
          [FileUp, 'Upload file', 'file'],
        ].map(([I, label, type]) => (
          <button key={type} onClick={() => edit(type)}>
            <I />
            {label}
            <Plus />
          </button>
        ))}
      </div>
      <div className="grid">
        {[
          [
            Folder,
            'Recent projects',
            'projects',
            projects,
            'Create a project to group tasks, notes and files.',
          ],
          [CircleCheck, 'Open tasks', 'tasks', todo, 'Your task list is clear.'],
          [StickyNote, 'Notes', 'notes', notes, 'Save an idea or pin a reference.'],
          [Files, 'Documents', 'files', files, 'Upload documents for private review.'],
        ].map(([I, label, page, list, empty]) => (
          <section key={page} className="panel">
            <div className="between">
              <h2>
                <I />
                {label} <small>{list.length}</small>
              </h2>
              <button className="link" onClick={() => go(page)}>
                View all <ArrowUpRight />
              </button>
            </div>
            {list.length ? (
              list.slice(0, 3).map(render)
            ) : (
              <button className="empty" onClick={() => edit(page.slice(0, -1))}>
                <Plus />
                {empty}
              </button>
            )}
          </section>
        ))}
      </div>
      <section className="panel">
        <div className="between">
          <h2>
            <History />
            Recent activity
          </h2>
          <button className="link" onClick={() => open('activity')}>
            View log
          </button>
        </div>
        {activity.slice(0, 5).map((a) => (
          <div className="line between" key={a.id}>
            {a.title}
            <small>{dateLabel(a.time)}</small>
          </div>
        ))}
      </section>
    </div>
  );
}
