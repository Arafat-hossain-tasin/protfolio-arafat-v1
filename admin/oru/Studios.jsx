import { useState } from 'react';
import { Braces, BookOpen, FileUp } from 'lucide-react';
import { Chat } from './Chat';
import { Collection } from './Records';
const options = {
  coding: {
    'Explain code':
      'Explain the attached code step by step. Include its inputs, outputs, complexity and edge cases.',
    'Debug an error':
      'Analyze this error, list likely causes in order and give a minimal fix with a regression test.\n',
    'Review a file':
      'Review the attached code. Prioritize correctness, reliability and maintainability. Cite line numbers when possible.',
    'Generate code': 'Write an implementation with example tests for this requirement.\n',
    'Plan a project': 'Break this project into milestones, dependencies, risks and acceptance tests.\n',
  },
  research: {
    'Explore a topic': 'Map this topic, define key concepts and suggest primary sources to check.\n',
    'Summarize PDF':
      'Summarize the attached PDF. Give key findings, evidence, limitations and open questions.',
    'Compare sources':
      'Create a comparison table. Identify agreements, gaps and contradictory evidence in the supplied sources.\n',
    'Research report':
      'Prepare a structured report with a question, method, evidence, limitations and conclusions.\n',
  },
};
export function Studio(ctx) {
  const { page, edit, data } = ctx,
    coding = page === 'coding';
  const categories = coding ? ['Development', 'Snippet'] : ['Research', 'Source'];
  const notes = data.notes.filter((n) => categories.includes(n.category));
  const [ref, choose] = useState('');
  const source = notes.find((n) => n.id === ref);
  return (
    <div className="stack">
      <Chat key={page + (ctx.intent.id || '')} studio={page} {...ctx}>
        {(preset, attach) => (
          <>
            <div className="row">
              {Object.entries(options[page]).map(([name, text]) => (
                <button key={name} onClick={() => preset(text)}>
                  {name}
                </button>
              ))}
            </div>
            <div className="row filters">
              <select aria-label="Saved material" onChange={(e) => choose(e.target.value)} value={ref}>
                <option value="">Choose {coding ? 'a snippet or note' : 'a source or note'}</option>
                {notes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.title}
                  </option>
                ))}
              </select>
              <button
                disabled={!source}
                onClick={() => preset([source.title, source.url, source.description].join('\n'), true)}
              >
                Use in prompt
              </button>
              <button onClick={() => edit('file', { category: categories[0], onUploaded: attach })}>
                <FileUp />
                Upload
              </button>
            </div>
            <small>
              {coding
                ? 'ORU reviews code as text. No code is run. GitHub is disconnected.'
                : 'Sources are owner supplied. “Owner verified” means you checked the reference. ORU cannot browse links. Paste supporting excerpts or attach a document.'}
            </small>
          </>
        )}
      </Chat>
      <Collection
        type="note"
        items={notes}
        title={coding ? 'Development notes' : 'Research notes & references'}
        defaults={{ category: categories[0] }}
        {...ctx}
      >
        <div className="row">
          <button onClick={() => edit('note', { category: categories[1] })}>
            {coding ? <Braces /> : <BookOpen />}New {categories[1].toLowerCase()}
          </button>
        </div>
      </Collection>
      {coding && (
        <section className="panel">
          <h2>
            <Braces />
            Snippet library
          </h2>
          {notes
            .filter((n) => n.category === 'Snippet')
            .map((n) => (
              <details key={n.id}>
                <summary>{n.title}</summary>
                <pre>{n.description}</pre>
                <button onClick={() => ctx.select(n)}>Edit snippet</button>
              </details>
            ))}
          {!notes.some((n) => n.category === 'Snippet') && <p>Save reusable code as a snippet.</p>}
        </section>
      )}
    </div>
  );
}
