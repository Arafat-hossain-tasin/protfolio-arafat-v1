import { useState, useEffect } from 'react';
import { Dialog, match, api } from './common';
import { pages } from './Shell';
export function SearchWorkspace({ close, items, render, go }) {
  const [text, type] = useState(''),
    [extra, found] = useState([]),
    [error, fail] = useState('');
  const query = text.trim();
  useEffect(() => {
    found([]);
    fail('');
    if (query.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(
      () =>
        api('oru/search', { query }, 'POST', controller.signal)
          .then((result) => found(result.ids))
          .catch((e) => {
            if (e.name !== 'AbortError') fail(e.message);
          }),
      250,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);
  const routes = Object.entries(pages).filter(([, p]) => match([p[0]], query));
  const matches = items.filter((i) => match(i, query) || extra.includes(i.id));
  return (
    <Dialog title="Search workspace" close={close}>
      <input
        type="search"
        placeholder="Search pages, documents, notes and chats"
        autoFocus
        value={text}
        maxLength={120}
        onChange={(e) => type(e.target.value)}
      />
      {routes.map(([id, [name, I]]) => (
        <button className="bare line" key={id} onClick={() => go(id)}>
          <I />
          {name}
        </button>
      ))}
      {matches.map(render)}
      {!matches.length && !routes.length && <p>No results found.</p>}
      {error && <p role="alert">{error}</p>}
    </Dialog>
  );
}
