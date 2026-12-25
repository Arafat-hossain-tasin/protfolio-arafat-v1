let currentFolder = '';
let fileAction = '';

function childFolders(resources, parent) {
  return resources.filter(item => item.kind === 'folder' && (item.parentId || '') === parent);
}

function folderTrail(resources, id) {
  const trail = [];
  for (let folder = resources.find(row => row.id === id); folder; folder = resources.find(row => row.id === folder.parentId)) {
    trail.unshift(folder);
  }
  return trail;
}

function resourceEditor(folder) {
  const settings = fileAction === 'settings';
  const folderForm = fileAction === 'folder' || settings;
  const uploading = fileAction === 'upload';
  const title = settings ? 'Folder settings' : folderForm ? 'New folder' : uploading ? 'Upload a file' : 'New text file';
  const item = settings ? folder : null;
  const published = item?.published && item.visibility === 'public';
  return `<form id="file-editor" class="admin-form library-editor">
    <h3>${title}</h3>
    ${uploading ? '<label>File (up to 25 MB)<input type="file" name="file" required></label>' : ''}
    <label>${uploading ? 'Display name (optional)' : 'Name'}<input name="name" maxlength="125" ${uploading ? '' : 'required'} value="${esc(item?.name)}" placeholder="${fileAction === 'text' ? 'notes.txt' : ''}"></label>
    ${fileAction === 'text' ? '<label>Contents<textarea name="contents" rows="5"></textarea></label>' : ''}
    <label>Description<input name="description" maxlength="600" value="${esc(item?.description)}"></label>
    <label class="share-option"><input type="checkbox" name="published" ${published ? 'checked' : ''}> Publish in the public repository</label>
    ${currentFolder && folderTrail(state.resources,currentFolder).some(row => !(settings && row.id===currentFolder) && (!row.published || row.visibility!=='public')) ? '<p class="help">This path contains a private folder. Publish its parent folders to share this item.</p>' : ''}
    <div class="library-actions"><button class="button primary">${settings ? 'Save settings' : title}</button><button class="button ghost" type="button" data-file-action="">Cancel</button></div>
  </form>`;
}

function repositoryPage() {
  const resources = state.resources;
  const folder = resources.find(row => currentFolder && row.id === currentFolder && row.kind === 'folder');
  if (!folder) currentFolder = '';
  const trail = folderTrail(resources, currentFolder);
  const files = resources.filter(row => row.kind === 'file' && (row.parentId || '') === currentFolder);
  const folders = childFolders(resources, currentFolder);
  const crumbs = [{id:'',name:'Repository'}, ...trail].map(row =>
    `<button type="button" data-go-folder="${esc(row.id)}">${esc(row.name)}</button>`).join(' / ');
  return `<nav class="library-path" aria-label="Folder path">${crumbs}</nav>
    <div class="library-heading"><h2>${esc(folder?.name || 'Personal repository')}</h2><div class="library-actions">
    <button class="button primary" data-file-action="upload">Upload file</button>
    <button class="button ghost" data-file-action="folder">New folder</button>
    <button class="button ghost" data-file-action="text">New text file</button></div></div>
    ${folder ? `<div class="library-actions"><button data-file-action="settings">Folder settings</button><button data-remove-file="${esc(folder.id)}" ${folders.length || files.length ? 'disabled title="Empty the folder before deleting it"' : ''}>Delete folder</button></div>` : ''}
    ${fileAction ? resourceEditor(folder) : ''}
    <portfolio-folders></portfolio-folders>
    <div class="admin-list">${files.map(file => `<article class="admin-row"><div><small class="status-unread">${esc(file.type || 'FILE')} · ${file.published && file.visibility === 'public' ? 'Published' : 'Private'}</small>
    <h3>${esc(file.name)}</h3><p>${esc(file.description)}</p></div><div class="library-actions">
    <button data-download-file="${esc(file.id)}">Download</button><button data-move-file="${esc(file.id)}">Move</button>
    <button data-share-file="${esc(file.id)}">${file.published && file.visibility === 'public' ? 'Make private' : 'Publish'}</button>
    <button data-remove-file="${esc(file.id)}">Delete</button></div></article>`).join('')}</div>
    ${!files.length && !folders.length ? '<p class="empty-inbox">This folder is empty.</p>' : ''}`;
}

function enterFolder(id) {
  currentFolder = id;
  fileAction = '';
  go('repository');
}

async function downloadResource(id) {
  try {
    const file = state.resources.find(row => row.id === id);
    const response = await fetch('/api/uploads/' + encodeURIComponent(id));
    if (!response.ok) throw new Error('Could not download this file.');
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = file.originalName || file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  } catch (error) { toast(error.message); }
}

function bindRepository() {
  const root = $('#admin-content');
  const grid = root.querySelector('portfolio-folders');
  customElements.whenDefined('portfolio-folders').then(() => {
    if (grid.isConnected) grid.model = { folders: childFolders(state.resources, currentFolder), resources: state.resources,
      workspace:true, openFolder:enterFolder, openFile:downloadResource };
  });
  root.onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    const action = button.dataset;
    if ('goFolder' in action) return enterFolder(action.goFolder);
    if ('fileAction' in action) { fileAction = action.fileAction; draw(); $('#file-editor input')?.focus(); }
    if (action.downloadFile) downloadResource(action.downloadFile);
    if (action.removeFile) {
      const target = state.resources.find(row => row.id === action.removeFile);
      if (!confirm('Delete “' + target.name + '”?')) return;
      runSave(draft => { draft.resources = draft.resources.filter(row => row.id !== target.id); },
        () => enterFolder(target.kind === 'folder' ? target.parentId || '' : currentFolder));
    }
    if (action.shareFile) runSave(draft => {
      const file = draft.resources.find(row => row.id === action.shareFile);
      file.published = !(file.published && file.visibility === 'public');
      file.visibility = file.published ? 'public' : 'private';
    });
    if (action.moveFile) {
      const select = document.createElement('select');
      select.setAttribute('aria-label','Move file to folder');
      select.add(new Option('Choose destination…','',true,true));
      select.options[0].disabled = true;
      for (const row of [{id:'',name:'Repository'}, ...state.resources.filter(row => row.kind === 'folder')]) {
        if (row.id !== currentFolder) select.add(new Option(row.id ? folderTrail(state.resources,row.id).map(x => x.name).join(' / ') : row.name, row.id));
      }
      select.onchange = () => runSave(draft => { draft.resources.find(row => row.id === action.moveFile).parentId = select.value || null; });
      button.replaceWith(select);
      select.focus();
    }
  };
  $('#file-editor')?.addEventListener('submit', event => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const published = form.has('published');
    const name = String(form.get('name') || '').trim();
    const description = String(form.get('description') || '').trim();
    const fields = {name, description, published, visibility: published ? 'public' : 'private'};
    runSave(async (draft, stage) => {
      if (fileAction !== 'upload' && !name) throw new Error('Enter a name.');
      if (fileAction === 'settings') return Object.assign(draft.resources.find(row => row.id === currentFolder), fields);
      const item = { ...fields, id:id(), kind:'folder', parentId:currentFolder || null, updated:new Date().toISOString() };
      if (fileAction !== 'folder') {
        const file = fileAction === 'text' ? new File([form.get('contents')], name, {type:'text/plain'}) : form.get('file');
        const saved = await stage(file, item.id);
        Object.assign(item,{kind:'file', name:name || file.name, originalName:file.name, url:saved.url, size:saved.size,
          type:(file.name.includes('.') ? file.name.split('.').pop() : file.type.split('/').pop() || 'file').toUpperCase()});
      }
      draft.resources.push(item);
    }, () => enterFolder(currentFolder));
  });
}
