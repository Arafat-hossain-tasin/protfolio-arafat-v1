export const folderUrl = id => '/repository.html' + (id ? '?folder=' + encodeURIComponent(id) : '');

function element(tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}

export function setupRepository(items, navigate) {
  const search = document.querySelector('#repo-search');
  const type = document.querySelector('#repo-type');
  const list = document.querySelector('#repo-list');
  const path = document.querySelector('#repo-path');
  const folders = document.querySelector('portfolio-folders');
  let current;

  function folderModel(visibleFolders) {
    return {
      resources: items,
      folders: visibleFolders,
      openFolder: id => navigate(folderUrl(id)),
      openFile: id => {
        const file = items.find(item => item.id === id);
        if (file?.url) location.assign(file.url);
      }
    };
  }

  function draw() {
    const query = search.value.trim().toLowerCase();
    const matches = items.filter(item => (item.parentId || '') === current &&
      (type.value === 'all' || (item.kind === 'file' && item.type === type.value)) &&
      [item.name, item.description].join(' ').toLowerCase().includes(query)).sort((a,b) => a.name.localeCompare(b.name));
    const visibleFolders = matches.filter(item => item.kind === 'folder');
    folders.model = folderModel(visibleFolders);
    list.replaceChildren();
    for (const file of matches.filter(item => item.kind === 'file')) {
      const card = element('article', '');
      card.className = 'repo-item';
      const link = element('a', 'Open or download ↗');
      link.href = file.url;
      card.append(element('small', file.type || 'File'), element('h3', file.name), element('p', file.description || ''), link);
      list.append(card);
    }
    if (!matches.length) list.append(element('p', query || type.value !== 'all' ? 'No matching resources.' : 'This folder is empty.'));
  }

  function openFolder() {
    const folderId = location.pathname === '/repository.html' ? new URLSearchParams(location.search).get('folder') || '' : '';
    if (folderId === current) return;
    current = folderId;
    search.value = '';
    type.replaceChildren(new Option('All types', 'all'));
    search.disabled = type.disabled = false;
    const active = items.find(item => item.id === current && item.kind === 'folder');
    const trail = [];
    for (let folder = active; folder; folder = items.find(item => item.id === folder.parentId)) trail.unshift(folder);
    path.replaceChildren();
    for (const folder of [{ id:'', name:'All resources' }, ...trail]) {
      const link = element('a', folder.name);
      link.href = folderUrl(folder.id);
      if (path.childNodes.length) path.append(' / ');
      path.append(link);
    }
    if (current && !active) {
      folders.model = folderModel([]);
      list.textContent = 'This folder is unavailable.';
      search.disabled = type.disabled = true;
      return;
    }
    const types = new Set(items.filter(item => (item.parentId || '') === current && item.kind === 'file').map(item => item.type).filter(Boolean));
    for (const value of [...types].sort()) type.add(new Option(value, value));
    draw();
  }

  search.addEventListener('input', draw);
  type.addEventListener('change', draw);
  window.addEventListener('portfolio:page', () => {
    if (location.pathname === '/repository.html') openFolder();
  });
  openFolder();
  return folderModel(items.filter(item => item.kind === 'folder' && !item.parentId));
}
