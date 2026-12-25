const starterTasks = [
  ['Review this week’s priorities','Personal','High'],['Break a study topic into small sessions','Study','Normal'],
  ['Practice one coding problem','Study','Normal'],['Move one project task forward','Project','High'],
  ['Update a project progress note','Project','Low'],['Review career materials','Career','Low'],
  ['Plan a break and movement','Health','Normal'],['Clear one pending errand','Errands','Low']
];
const plannerModes = ['Calendar','Week','Pinboard','Focus','List'];
const categories = ['Personal','Study','Project','Career','Health','Errands','Other'];
const colors = ['Lilac','Rose','Mint','Amber'];
function dateKey(date) {
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
}
const asDate = key => new Date(key + 'T12:00:00');
const labelDate = (date, options) => date.toLocaleDateString('en',options);
function offsetDate(date, days) { const next = new Date(date); next.setDate(next.getDate()+days); return next; }
const planner = { mode:'Calendar', day:dateKey(new Date()), editor:null, status:'all', search:'', category:'all', pinnedOnly:false };
const selectedTasks = day => state.todoTasks.filter(task => task.dueDate === day);
const selectOptions = (values, selected) => values.map(v => `<option ${v === selected ? 'selected' : ''}>${esc(v)}</option>`).join('');
const tint = task => colors.includes(task.color) ? task.color.toLowerCase() : 'lilac';

function plannerEditor() {
  if (planner.editor === null) return '';
  const task = state.todoTasks.find(task => task.id === planner.editor);
  return `<form id="planner-editor" class="admin-form task-form">
    <h3>${task ? 'Edit task' : 'New task'}</h3>
    <label>Task<input name="title" required maxlength="160" value="${esc(task?.title)}"></label>
    <div class="admin-grid"><label>Due date<input type="date" name="dueDate" value="${esc(task ? task.dueDate : planner.day)}"></label>
    <label>Priority<select name="priority">${selectOptions(['Low','Normal','High','Urgent'],task?.priority || 'Normal')}</select></label>
    <label>Category<select name="category">${selectOptions(categories,task?.category || 'Personal')}</select></label>
    <label>Note color<select name="color">${selectOptions(colors,task?.color || 'Lilac')}</select></label></div>
    <label>Notes<textarea name="notes" maxlength="1200" rows="3">${esc(task?.notes)}</textarea></label>
    <label class="share-option"><input type="checkbox" name="pinned" ${task?.pinned ? 'checked' : ''}> Pin this task</label>
    <div class="library-actions"><button class="button primary">Save task</button><button type="button" class="button ghost" data-planner="cancel">Cancel</button></div></form>`;
}

function taskRow(task) {
  return `<article class="task-card ${task.done ? 'task-done' : ''}">
    <label class="task-check"><input type="checkbox" data-done="${esc(task.id)}" aria-label="Complete ${esc(task.title)}" ${task.done?'checked':''}></label>
    <div class="task-copy"><div class="task-titleline"><h3>${esc(task.title)}</h3><span class="priority priority-${esc((task.priority||'Normal').toLowerCase())}">${esc(task.priority||'Normal')}</span></div>
    ${task.notes ? `<p>${esc(task.notes)}</p>` : ''}<div class="task-meta">${esc(task.category||'Personal')} · ${esc(task.dueDate||'Unscheduled')}</div></div>
    <div class="task-actions"><button data-edit="${esc(task.id)}">Edit</button><button data-delete="${esc(task.id)}">Delete</button></div></article>`;
}
function dateNav() {
  return '<div class="planner-arrows"><button data-period="-1" aria-label="Previous period">‹</button><button data-planner="today">Today</button><button data-period="1" aria-label="Next period">›</button></div>';
}
function calendarPage() {
  const day = asDate(planner.day);
  const first = new Date(day.getFullYear(), day.getMonth(), 1, 12);
  const start = offsetDate(first, -((first.getDay()+6)%7));
  const total = Math.ceil((((first.getDay()+6)%7) + new Date(day.getFullYear(),day.getMonth()+1,0).getDate())/7)*7;
  const due = selectedTasks(planner.day);
  const cells = Array.from({length:total},(_,i) => {
    const date = offsetDate(start,i), key = dateKey(date), items = selectedTasks(key);
    return `<button data-day="${key}" class="calendar-day ${date.getMonth()!==day.getMonth()?'outside':''}" aria-pressed="${key===planner.day}"
      aria-label="${labelDate(date,{dateStyle:'full'})}, ${items.length} tasks"><span>${date.getDate()}</span>
      ${items.length ? `<small class="day-note note-${tint(items[0])}">${esc(items[0].title)}</small>${items.length>1 ? `<i>+${items.length-1}</i>` : ''}` : ''}</button>`;
  }).join('');
  return `<div class="calendar-layout"><section class="calendar-book">
    <div class="calendar-cover"><div><small>${day.getFullYear()}</small><h3>${labelDate(day,{month:'long'})}</h3></div>${dateNav()}</div>
    <div class="month-grid">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=>'<b>'+d+'</b>').join('')}${cells}</div></section>
    <aside class="day-agenda"><div class="day-heading"><strong>${day.getDate()}</strong><div><h3>${labelDate(day,{weekday:'long'})}</h3><small>${due.length} scheduled</small></div></div>
    ${due.map(taskRow).join('') || '<p class="planner-empty">No tasks scheduled.</p>'}<button class="button ghost" data-planner="new">+ Add task</button>
    <button class="mini-clock" data-mode="Focus">Focus timer <b id="mini-time">${timeLabel(timerRemaining())}</b> ↗</button></aside></div>`;
}
function weekPage() {
  const date=asDate(planner.day), start=offsetDate(date,-((date.getDay()+6)%7));
  const days=Array.from({length:7},(_,i)=>{
    const day=offsetDate(start,i), key=dateKey(day), tasks=selectedTasks(key);
    return `<section class="week-day"><button class="week-date" data-agenda="${key}">${labelDate(day,{weekday:'short',day:'numeric',month:'short'})}</button>
    ${tasks.map(task=>`<button class="week-task" data-edit="${esc(task.id)}">${task.done?'✓':'○'} ${esc(task.title)}</button>`).join('') || '<small>No tasks</small>'}
    <button class="week-add" aria-label="Add task on ${key}" data-new-day="${key}">+</button></section>`;
  });
  return `<div class="planner-subhead"><h3>Week of ${labelDate(start,{day:'numeric',month:'long',year:'numeric'})}</h3>${dateNav()}</div>
    <div class="week-spread"><div>${days.slice(0,4).join('')}</div><div>${days.slice(4).join('')}</div></div>`;
}
function boardPage() {
  const tasks = state.todoTasks.filter(t => !planner.pinnedOnly || t.pinned).sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned));
  return `<div class="planner-subhead"><h3>Pinboard</h3><button class="button ghost" data-planner="pins" aria-pressed="${planner.pinnedOnly}">${planner.pinnedOnly?'Pinned only':'All notes'} ▾</button></div>
    <div class="pin-board">${tasks.map(t=>`<article class="pin-note note-${tint(t)}">
      <button class="pin-toggle" data-pin="${esc(t.id)}" aria-pressed="${!!t.pinned}">${t.pinned?'Unpin':'Pin'}</button><small>${esc(t.dueDate||'Unscheduled')}</small>
      <button class="note-body" data-edit="${esc(t.id)}"><b>${esc(t.title)}</b><span>${esc(t.notes)}</span></button>
      <label><input type="checkbox" data-done="${esc(t.id)}" ${t.done?'checked':''}> ${t.done?'Completed':'Complete'}</label></article>`).join('') || '<p class="planner-empty">No notes here yet.</p>'}</div>`;
}

function listPage() {
  const today=dateKey(new Date());
  const visible=state.todoTasks.filter(t => (planner.status==='all' || (planner.status==='open' && !t.done) || (planner.status==='done' && t.done) ||
    (planner.status==='today' && !t.done && t.dueDate===today) || (planner.status==='overdue' && !t.done && t.dueDate && t.dueDate<today)) &&
    (planner.category==='all' || (t.category||'Personal')===planner.category) && [t.title,t.notes,t.category].join(' ').toLowerCase().includes(planner.search.toLowerCase()))
    .sort((a,b)=>Number(a.done)-Number(b.done)||(a.dueDate||'9999').localeCompare(b.dueDate||'9999'));
  return `<section class="task-list-panel"><div class="task-toolbar"><label>Search<input id="task-search" type="search" value="${esc(planner.search)}"></label>
    <label>Status<select id="task-status">${['all','open','today','overdue','done'].map(x=>`<option value="${x}" ${planner.status===x?'selected':''}>${({all:'All tasks',open:'Open',today:'Due today',overdue:'Overdue',done:'Completed'})[x]}</option>`).join('')}</select></label>
    <label>Category<select id="task-category"><option value="all">All categories</option>${selectOptions(categories,planner.category)}</select></label></div>
    ${visible.map(taskRow).join('')||(state.todoTasks.length ? '<p class="planner-empty">No matching tasks.</p>' : '<div class="empty-inbox"><p>No tasks yet.</p><button class="button ghost" data-planner="starter">Add a starter checklist</button></div>')}</section>`;
}

const timerKey='portfolio-focus-session';
const freshTimer=()=>({minutes:25, remaining:1500, end:0, taskId:''});
let timer=freshTimer(), ticker;
function restoreTimer() {
  try { timer=JSON.parse(sessionStorage.getItem(timerKey)) || freshTimer(); } catch { timer=freshTimer(); }
}
function storeTimer() { sessionStorage.setItem(timerKey,JSON.stringify(timer)); }
const timerRemaining=()=>timer.end ? Math.max(0,Math.ceil((timer.end-Date.now())/1000)) : timer.remaining;
const timeLabel=s=>Math.floor(s/60).toString().padStart(2,'0')+':'+(s%60).toString().padStart(2,'0');
function focusPage() {
  const tasks=state.todoTasks.filter(t=>!t.done);
  return `<div class="focus-deck"><div class="focus-copy"><h3>Focus timer</h3>
    <label class="focus-field">Working on<select id="focus-task"><option value="">Open session</option>${tasks.map(t=>`<option value="${esc(t.id)}" ${timer.taskId===t.id?'selected':''}>${esc(t.title)}</option>`).join('')}</select></label>
    <div class="focus-modes">${[5,15,25,45,60].map(n=>`<button data-minutes="${n}" class="${timer.minutes===n?'active':''}">${n} min</button>`).join('')}</div></div>
    <div class="timer-orb"><div id="focus-dial" role="slider" tabindex="0" aria-label="Set focus duration" aria-valuemin="1" aria-valuemax="60" aria-valuenow="${timer.minutes}" aria-valuetext="${timer.minutes} minutes" aria-disabled="${Boolean(timer.end)}" style="--angle:${timer.minutes*6}deg"></div><svg viewBox="0 0 180 180" aria-hidden="true"><circle class="timer-track" cx="90" cy="90" r="78"/><circle class="timer-progress" cx="90" cy="90" r="78"/></svg>
    <div class="timer-readout"><span>${timer.minutes===5?'Break':'Focus'}</span><strong id="timer-clock">${timeLabel(timerRemaining())}</strong>
    <button class="timer-action" data-planner="timer">${timer.end?'Pause':'Start'}</button></div></div><button class="timer-reset" data-planner="reset">Reset</button></div>`;
}
function paintClock() {
  const seconds=timerRemaining();
  if (timer.end && seconds===0) { timer.end=0;timer.remaining=0;storeTimer();toast('Session complete.'); }
  for (const clock of document.querySelectorAll('#timer-clock,#mini-time')) clock.textContent=timeLabel(seconds);
  const dial=$('#focus-dial'); if(dial)dial.setAttribute('aria-disabled',String(Boolean(timer.end)));
  const ring=$('.timer-progress');
  if (ring) { ring.style.strokeDasharray='490.1'; ring.style.strokeDashoffset=490.1*(1-seconds/(timer.minutes*60)); }
  const action=$('[data-planner="timer"]'); if(action)action.textContent=timer.end?'Pause':'Start';
  if (!timer.end) clearInterval(ticker);
}
function syncTimer() { clearInterval(ticker);paintClock();if(timer.end)ticker=setInterval(paintClock,300); }

function tasksPage() {
  const open=state.todoTasks.filter(t=>!t.done).length;
  const views={Calendar:calendarPage,Week:weekPage,Pinboard:boardPage,Focus:focusPage,List:listPage};
  return `<div class="library-heading"><div><h2>My planner</h2><p class="help">${open} open · ${state.todoTasks.length-open} completed</p></div>
    <button class="button primary" data-planner="new">+ New task</button></div>
    <nav class="planner-tabs" aria-label="Planner views">${plannerModes.map(mode=>`<button data-mode="${mode}" aria-pressed="${planner.mode===mode}">${mode}</button>`).join('')}</nav>
    ${plannerEditor()}<div class="planner-sheet">${views[planner.mode]()}</div>`;
}
function editTask(id) { planner.editor=id;draw();$('#planner-editor input[name="title"]').focus(); }
function bindDial() {
  const dial = $('#focus-dial');
  if (!dial) return;
  function setMinutes(value) {
    if (timer.end) return;
    timer.minutes = Math.min(60,Math.max(1,value));
    timer.remaining = timer.minutes * 60;
    dial.setAttribute('aria-valuenow',String(timer.minutes));
    dial.setAttribute('aria-valuetext',timer.minutes+' minutes');
    dial.style.setProperty('--angle',timer.minutes*6+'deg');
    document.querySelectorAll('[data-minutes]').forEach(b=>b.classList.toggle('active',Number(b.dataset.minutes)===timer.minutes));
    $('.timer-readout span').textContent=timer.minutes===5?'Break':'Focus';
    storeTimer();paintClock();
  }
  function atPointer(e) {
    const box = dial.getBoundingClientRect();
    const x=e.clientX-box.left-box.width/2, y=e.clientY-box.top-box.height/2;
    const turns=(Math.atan2(x,-y)/(2*Math.PI)+1)%1;
    setMinutes(Math.round(turns*60)||60);
  }
  dial.onpointerdown=e=>{
    if(timer.end)return;
    dial.setPointerCapture(e.pointerId);atPointer(e);
  };
  dial.onpointermove=e=>{if(dial.hasPointerCapture(e.pointerId))atPointer(e);};
  dial.onkeydown=e=>{
    const step={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1,PageUp:5,PageDown:-5}[e.key];
    if(step || e.key==='Home' || e.key==='End'){
      e.preventDefault();setMinutes(step ? timer.minutes+step : e.key==='Home'?1:60);
    }
  };
}

function bindTasks() {
  bindDial();
  syncTimer();
  const root=$('#admin-content');
  root.onclick=event=>{
    const button=event.target.closest('button');
    if(!button)return;
    const d=button.dataset;
    if(d.mode){planner.mode=d.mode;planner.editor=null;return draw();}
    if(d.edit)return editTask(d.edit);
    if(d.newDay){planner.day=d.newDay;return editTask('');}
    if(d.day || d.agenda){planner.day=d.day||d.agenda;planner.mode='Calendar';return draw();}
    if(d.period){
      const date=asDate(planner.day);
      if(planner.mode==='Week')planner.day=dateKey(offsetDate(date,Number(d.period)*7));
      else {const next=new Date(date.getFullYear(),date.getMonth()+Number(d.period),1,12); next.setDate(Math.min(date.getDate(),new Date(next.getFullYear(),next.getMonth()+1,0).getDate()));planner.day=dateKey(next);}
      draw();
      const sheet = $('.calendar-book, .week-spread');
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const forward = Number(d.period) > 0;
        sheet.style.transformOrigin = forward ? 'left center' : 'right center';
        sheet.animate([
          {transform:'perspective(1100px) rotateY('+(forward ? -12 : 12)+'deg)',opacity:.65},
          {transform:'perspective(1100px) rotateY(0deg)',opacity:1}
        ],{duration:360,easing:'cubic-bezier(.2,.7,.2,1)'});
      }
      return;
    }
    if(d.delete && confirm('Delete this task?'))return runSave(draft=>{draft.todoTasks=draft.todoTasks.filter(t=>t.id!==d.delete);},()=>{planner.editor=null;draw();});
    if(d.pin)return runSave(draft=>{const t=draft.todoTasks.find(t=>t.id===d.pin);t.pinned=!t.pinned;});
    if(d.minutes){timer.minutes=Number(d.minutes);timer.remaining=timer.minutes*60;timer.end=0;storeTimer();return draw();}
    switch(d.planner){
      case 'new': return editTask('');
      case 'cancel': planner.editor=null;return draw();
      case 'starter': return runSave(draft=>{draft.todoTasks.push(...starterTasks.map(([title,category,priority])=>({id:id(),title,category,priority,createdAt:new Date().toISOString(),dueDate:'',done:false})));});
      case 'today': planner.day=dateKey(new Date());return draw();
      case 'pins': planner.pinnedOnly=!planner.pinnedOnly;return draw();
      case 'timer': if(timer.end){timer.remaining=timerRemaining();timer.end=0;}else timer.end=Date.now()+(timer.remaining||timer.minutes*60)*1000;break;
      case 'reset': timer.end=0;timer.remaining=timer.minutes*60;break;
      default:return;
    }
    storeTimer();syncTimer();
  };
  root.onchange=event=>{
    const input=event.target;
    if(input.dataset.done)return runSave(draft=>{const task=draft.todoTasks.find(t=>t.id===input.dataset.done);task.done=input.checked;task.completedAt=task.done?new Date().toISOString():null;},draw,()=>{input.checked=!input.checked;});
    if(input.id==='focus-task'){timer.taskId=input.value;storeTimer();}
    if(input.id==='task-category'){planner.category=input.value;draw();}
    if(input.id==='task-status'){planner.status=input.value;draw();}
  };
  $('#task-search')?.addEventListener('input',e=>{planner.search=e.target.value;draw();$('#task-search').focus();$('#task-search').setSelectionRange(planner.search.length,planner.search.length);});
  $('#planner-editor')?.addEventListener('submit',event=>{
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const fields=Object.fromEntries(['title','notes','category','priority','dueDate','color'].map(k=>[k,String(form.get(k)||'').trim()]));
    if(!fields.title)return toast('Enter a task title.');
    runSave(draft=>{
      const task=draft.todoTasks.find(t=>t.id===planner.editor);
      fields.pinned=form.has('pinned');
      if(task)Object.assign(task,fields);
      else draft.todoTasks.unshift({...fields,id:id(),done:false,createdAt:new Date().toISOString()});
    },()=>{planner.editor=null;if(fields.dueDate)planner.day=fields.dueDate;else if(['Calendar','Week'].includes(planner.mode))planner.mode='List';draw();});
  });
}
