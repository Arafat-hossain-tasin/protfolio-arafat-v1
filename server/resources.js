export function isPublicResource(item, resources) {
  const seen = new Set();
  let entry = item;
  while (entry && entry.published && entry.visibility === 'public' && !seen.has(entry.id)) {
    if (!entry.parentId) return true;
    seen.add(entry.id);
    entry = resources.find(parent => parent.id === entry.parentId && parent.kind === 'folder');
  }
  return false;
}

export function referencedUploads(state) {
  const ids = new Set();
  const urls = [state.profile?.imageUrl, state.profile?.cvUrl,
    ...state.content.map(item => item.image), ...state.resources.map(item => item.url)];
  for (const url of urls) {
    const match = /^\/api\/uploads\/([\w-]+)$/.exec(url || '');
    if (match) ids.add(match[1]);
  }
  for (const item of state.resources) if (item.kind === 'file') ids.add(item.id);
  return ids;
}

export function validateFolders(items) {
  const byId = new Map(items.map(item => [item.id, item]));
  if (byId.size !== items.length) throw Object.assign(new Error('Duplicate resource IDs.'), { status: 400 });
  for (const item of items) {
    let parent = item.parentId;
    const seen = new Set([item.id]);
    while (parent) {
      const folder = byId.get(parent);
      if (folder?.kind !== 'folder' || seen.has(parent)) {
        throw Object.assign(new Error('Choose an existing parent folder.'), { status: 400 });
      }
      seen.add(parent);
      parent = folder.parentId;
    }
  }
}
