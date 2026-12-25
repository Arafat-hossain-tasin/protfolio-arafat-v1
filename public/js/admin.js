const $=s=>document.querySelector(s), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])), id=()=>crypto.randomUUID();
async function api(path, options={}) {
  const headers = {...options.headers};
  if (!(options.body instanceof FormData)) headers['Content-Type']='application/json';
  headers['X-ORU']='1';
  const response = await fetch('/api'+path,{cache:'no-store',...options,headers});
  if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('The server is unavailable. Try again.');
  const data = await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error || 'Request failed.'),{status:response.status});
  return data;
}
const toast=message=>{const box=$('#toast');box.textContent=message;box.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>box.classList.remove('show'),3200)};
let state = null, active = 'overview', messages = [], editingId = '', saving = false;
function go(tab) {
  if (saving) return;
  active = tab;
  document.querySelectorAll('.admin-nav button').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  draw();
}
async function runSave(change, onSaved = draw, onFailed) {
  if (saving) return;
  saving = true;
  const workspace = $('#workspace');
  workspace.inert = true;
  workspace.setAttribute('aria-busy','true');
  const staged = [];
  let saved = false;
  try {
    const draft = structuredClone(state);
    const stage = async (file, resourceId = id()) => {
      if (file.size > 25*1024*1024) throw new Error('Uploads must be under 25 MB.');
      const form = new FormData();
      form.append('id',resourceId);
      form.append('file',file,file.name);
      const result = await api('/admin/uploads',{method:'POST',body:form});
      staged.push(resourceId);
      return result;
    };
    await change(draft,stage);
    const version = await api('/admin/data',{method:'PUT',body:JSON.stringify({data:draft})});
    state = version.revision===draft.revision+1?{...draft,...version}:await api('/admin/data');
    saved = true;
  } catch (error) {
    await Promise.allSettled(staged.map(id => api('/admin/uploads/'+encodeURIComponent(id),{method:'DELETE'})));
    if (error.status === 409) {
      try { state = await api('/admin/data'); fileAction=''; planner.editor=null; editingId=''; draw(); }
      catch { toast('Refresh to load the latest saved workspace.'); return; }
    } else onFailed?.();
    toast(error.message);
  } finally {
    workspace.inert = false;
    workspace.removeAttribute('aria-busy');
    saving = false;
  }
  if (saved) { onSaved(); toast('Saved.'); }
}
function profilePage(){const p=state.profile;return `<h2>Profile and contact</h2><form id="profile-form" class="admin-form"><div class="admin-grid"><label>Name<input name="name" value="${esc(p.name)}" required maxlength="55"></label><label>Designation<input name="designation" value="${esc(p.designation)}" required maxlength="70"></label></div><label>Introduction<textarea name="intro" rows="4" required maxlength="500">${esc(p.intro)}</textarea></label><div class="admin-grid"><label>Profile photo URL<input name="imageUrl" value="${esc(p.imageUrl)}"></label><label>Upload profile photo<input name="photo" type="file" accept="image/png,image/jpeg,image/webp"><small class="help">Recommended image dimensions: 900 × 1125 px.</small></label><label>CV URL<input name="cvUrl" value="${esc(p.cvUrl)}"></label><label>Upload CV (PDF)<input name="cv" type="file" accept="application/pdf"></label></div><div class="admin-grid"><label>Email<input name="email" type="email" value="${esc(p.email)}"></label><label>Phone / WhatsApp<input name="phone" value="${esc(p.phone)}"></label><label>Location<input name="location" value="${esc(p.location)}"></label><label>Website<input name="website" value="${esc(p.website)}"></label><label>GitHub<input name="github" value="${esc(p.github)}"></label><label>LinkedIn<input name="linkedin" value="${esc(p.linkedin)}"></label><label>Facebook<input name="facebook" value="${esc(p.facebook)}"></label></div><button class="button primary">Publish profile</button></form>`;}
function contentPage(){const groups=[['about','About'],['education','Education'],['experience','Experience'],['skills','Skills'],['projects','Projects']];const item=state.content.find(row=>row.id===editingId);return `<h2>Portfolio content</h2><form id="entry-form" class="admin-form"><div class="admin-grid"><label>Section<select name="section">${groups.map(([value,label])=>`<option value="${value}" ${item?.section===value?'selected':''}>${label}</option>`).join('')}</select></label><label>Title<input name="title" value="${esc(item?.title)}" required maxlength="140"></label></div><label>Details<textarea name="description" rows="3" required maxlength="2500">${esc(item?.description)}</textarea></label><div class="admin-grid"><label>Meta / category / tech tags<input name="meta" value="${esc(item?.meta)}" placeholder="Example: 2025 – Present or HTML, CSS"></label><label>Project URL<input name="url" value="${esc(item?.url)}"></label><label>GitHub URL<input name="github" value="${esc(item?.github)}"></label></div><label>Upload cover image (PNG, JPG, or WebP)<input name="cover" type="file" accept="image/png,image/jpeg,image/webp"></label>${item?.image?'<p class="help">A cover image is saved. Choose another file to replace it.</p>':''}<label class="inline"><input type="checkbox" name="published" ${item?.published!==false?'checked':''}> Publish this entry</label><div class="inline"><button class="button primary">${item?'Save changes':'Add entry'}</button>${item?'<button class="button" type="button" id="cancel-edit">Cancel edit</button>':''}</div></form><div class="admin-list">${state.content.map(record=>`<article class="admin-row"><div><span class="status-unread">${esc(record.section.toUpperCase())} · ${record.published?'PUBLISHED':'DRAFT'}</span><h3>${esc(record.title)}</h3><p>${esc(record.meta)}${record.meta?' · ':''}${esc(record.description.slice(0,130))}</p></div><div class="inline" style="flex:0 0 auto"><button data-edit-entry="${esc(record.id)}">Edit</button><button data-delete-entry="${esc(record.id)}">Delete</button></div></article>`).join('')}</div>`;}
async function messagesPage(){try{messages=await api('/admin/messages')}catch(error){toast(error.message)}return `<h2>Contact inbox</h2>${messages.map(message=>`<article class="admin-row"><div><span class="status-unread">${esc(message.kind)} · ${message.read?'READ':'UNREAD'} · ${esc(message.createdAt)}</span><h3>${esc(message.name)} · <a href="mailto:${esc(message.email)}">${esc(message.email)}</a></h3><p>${esc(message.body).replace(/\n/g,'<br>')}</p></div><div class="inline" style="flex:0 0 auto"><button data-toggle-message="${esc(message.id)}">${message.read?'Mark unread':'Mark read'}</button><button data-delete-message="${esc(message.id)}">Delete</button></div></article>`).join('')||'<p class="empty-inbox">No contact messages yet.</p>'}`;}
async function draw() {
  const root = $('#admin-content');
  root.onclick = root.onchange = null;
  if (active === 'overview') {
    const open = state.todoTasks.filter(t => !t.done).length;
    root.innerHTML = `<h2>Welcome, ${esc(state.profile.name)}</h2><p class="muted">${open} open tasks · ${state.resources.length} repository items</p>
      <div class="library-actions overview-links"><button class="button primary" id="open-tasks">Open planner</button>
      <button class="button ghost" id="open-files">Open folders</button></div>`;
    $('#open-tasks').onclick=()=>go('tasks'); $('#open-files').onclick=()=>enterFolder('');
    return;
  }
  if (active === 'repository') { root.innerHTML=repositoryPage();bindRepository();return; }
  if (active === 'tasks') { root.innerHTML=tasksPage();bindTasks();return; }
  if (active === 'messages') {
    const html=await messagesPage();
    if (active !== 'messages' || !state) return;
    root.innerHTML=html;
  } else root.innerHTML = active === 'profile' ? profilePage() : contentPage();
  bind();
}
async function optimizeImage(file){if(!file?.type?.startsWith('image/')||typeof createImageBitmap!=='function')return file;try{const bitmap=await createImageBitmap(file),scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale);canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close?.();const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',.82));if(!blob||blob.size>=file.size)return file;return new File([blob],`${file.name.replace(/\.[^.]+$/,'')}.webp`,{type:'image/webp',lastModified:Date.now()})}catch{return file}}
function bind() {
  $('#profile-form')?.addEventListener('submit',event=>{
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    runSave(async (draft,stage)=>{
      for (const key of ['name','designation','intro','imageUrl','cvUrl','email','phone','location','website','github','linkedin','facebook'])
        draft.profile[key]=String(form.get(key)||'').trim();
      for (const [field,key] of [['photo','imageUrl'],['cv','cvUrl']]) {
        const file=form.get(field);
        if (file?.size) draft.profile[key]=(await stage(field==='photo' ? await optimizeImage(file) : file)).url;
      }
    });
  });
  $('#entry-form')?.addEventListener('submit',event=>{
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    runSave(async (draft,stage)=>{
      const previous=draft.content.find(row=>row.id===editingId);
      const record=previous || {id:id(),image:''};
      for(const key of ['section','title','description','meta','url','github'])record[key]=String(form.get(key)||'').trim();
      record.published=form.has('published');record.placeholder=false;
      const cover=form.get('cover');
      if(cover?.size)record.image=(await stage(await optimizeImage(cover))).url;
      if(!previous)draft.content.push(record);
    },()=>{editingId='';draw();});
  });
  document.querySelectorAll('[data-edit-entry]').forEach(b=>b.onclick=()=>{editingId=b.dataset.editEntry;draw();});
  $('#cancel-edit')?.addEventListener('click',()=>{editingId='';draw();});
  document.querySelectorAll('[data-delete-entry]').forEach(b=>b.onclick=()=>runSave(draft=>{
    draft.content=draft.content.filter(item=>item.id!==b.dataset.deleteEntry);
  },()=>{editingId='';draw();}));
document.querySelectorAll('[data-toggle-message]').forEach(button=>button.onclick=async()=>{const item=messages.find(row=>row.id===button.dataset.toggleMessage);try{await api(`/admin/messages/${encodeURIComponent(item.id)}`,{method:'PATCH',body:JSON.stringify({read:!item.read})});go('messages')}catch(error){toast(error.message)}});
document.querySelectorAll('[data-delete-message]').forEach(button=>button.onclick=async()=>{try{await api(`/admin/messages/${encodeURIComponent(button.dataset.deleteMessage)}`,{method:'DELETE'});go('messages')}catch(error){toast(error.message)}});
}
async function openWorkspace(){try{state=await api('/admin/data');restoreTimer();syncTimer();state.todoTasks ||= [];state.resources ||= [];state.content ||= [];$('#login').hidden=true;$('#workspace').hidden=false;go(active);}catch(error){$('#login-error').textContent=error.message;if(error.status===401)location.replace('/admin');$('#login').hidden=false;$('#workspace').hidden=true;}}
$('#login').addEventListener('submit',async event=>{event.preventDefault();const form=new FormData(event.currentTarget);const error=$('#login-error');error.textContent='';try{const result=await api('/auth/login',{method:'POST',body:JSON.stringify({email:form.get('email'),password:form.get('password')})});await openWorkspace()}catch(err){error.textContent=err.message}});
$('.admin-nav').addEventListener('click',event=>{const button=event.target.closest('[data-tab]');if(button)go(button.dataset.tab)});
$('#logout').addEventListener('click',async()=>{try{await api('/auth/logout',{method:'POST'});sessionStorage.removeItem(timerKey);if(window.BroadcastChannel)new BroadcastChannel('oru-session').postMessage('logout');location.replace('/admin')}catch(e){toast(e.message)}});
if(window.BroadcastChannel)new BroadcastChannel('oru-session').onmessage=()=>location.replace('/admin');
window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
sessionStorage.removeItem('arafat-admin-token');
openWorkspace();
