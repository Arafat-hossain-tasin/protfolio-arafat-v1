const esc = value => String(value ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let items = [];
const search = document.querySelector('#repo-search'), type = document.querySelector('#repo-type'), list = document.querySelector('#repo-list'), path = document.querySelector('#repo-path');
const current = new URLSearchParams(location.search).get('folder');
function draw(){
  const query=search.value.toLowerCase().trim();
  const selected=items.filter(item=>(item.parentId||'')===(current||'')&&item.kind==='file'&&(!query||`${item.name} ${item.description||''}`.toLowerCase().includes(query))&&(type.value==='all'||item.type===type.value)).sort((a,b)=>a.name.localeCompare(b.name));
  const folders=items.filter(item=>item.kind==='folder'&&item.parentId===(current||'')).sort((a,b)=>a.name.localeCompare(b.name));
  const folderCards=folders.map(item=>`<article class="repo-item repo-folder"><small>FOLDER · ${esc(item.updated||'')}</small><h3>${esc(item.name)}</h3><p>${esc(item.description||'Open this collection.')}</p><a href="/repository.html?folder=${encodeURIComponent(item.id)}">Open folder ↗</a></article>`).join('');
  const fileCards=selected.map(item=>`<article class="repo-item"><small>${esc(item.type||'FILE')} · ${esc(item.updated||'')}</small><h3>${esc(item.name)}</h3><p>${esc(item.description||'')}</p><a href="${esc(item.url)}" ${String(item.type).toUpperCase()==='PDF'?'target="_blank" rel="noreferrer"':'download'}>Open or download ↗</a></article>`).join('');
  list.innerHTML=folderCards+fileCards||'<p class="empty">This folder is empty, or no public files match.</p>';
}
fetch('/api/site').then(response=>response.json()).then(data=>{items=(data.resources||[]).filter(item=>item.published&&item.visibility==='public');const active=items.find(item=>item.id===current);path.innerHTML=current?`<a href="/repository.html">All resources</a> / ${esc(active?.name||'Folder')}`:'All public folders and files';const types=[...new Set(items.filter(item=>item.kind==='file'&&(item.parentId||'')===(current||'')).map(item=>item.type))].sort();type.innerHTML='<option value="all">All types</option>'+types.map(value=>`<option>${esc(value)}</option>`).join('');draw();}).catch(()=>list.innerHTML='<p class="empty">The repository is currently unavailable.</p>');
search.addEventListener('input',draw);type.addEventListener('change',draw);
