const $=s=>document.querySelector(s), esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function card(item){return `<article class="entry-card"><p class="meta">${esc(item.meta||'')}</p><h3>${esc(item.title)}</h3><p>${esc(item.description||'')}</p>${item.url?`<a class="project-detail-link" href="${esc(item.url)}" target="_blank" rel="noreferrer">Learn more ↗</a>`:''}</article>`;}
function skills(items){const root=$('#skill-list'),filter=$('#skill-filters');if(!root||!filter)return;const groups=['All',...new Set(items.map(x=>x.meta||'Other'))];filter.innerHTML=groups.map((g,i)=>`<button class="${i===0?'active':''}" data-filter="${esc(g)}">${esc(g)}</button>`).join('');const icons={'javascript':'🟨','js':'🟨','react':'⚛️','html':'🌐','css':'🎨','node':'🟢','python':'🐍','git':'🌿','sql':'🗄️','typescript':'🔷'};const draw=g=>root.innerHTML=items.filter(x=>g==='All'||(x.meta||'Other')===g).map(x=>{const key=x.title.toLowerCase();const icon=Object.entries(icons).find(([k])=>key.includes(k))?.[1]||'✦';return `<article class="skill-card"><span class="skill-symbol" aria-hidden="true">${icon}</span><strong>${esc(x.title)}</strong></article>`}).join('')||'<p class="empty">No skills added yet.</p>';draw('All');filter.addEventListener('click',e=>{const b=e.target.closest('[data-filter]');if(!b)return;filter.querySelectorAll('button').forEach(x=>x.classList.toggle('active',x===b));draw(b.dataset.filter);});}

export function renderSubpages({ content, profile }) {
  const about = content.find(item => item.section === 'about');
  if (about) $('#page-copy').textContent = about.description;
  $('#about-content [data-entry-list]').innerHTML = [
    { title: 'How I work', meta: 'APPROACH', description: 'Understand the context, identify a clear next step, build carefully, and keep improving from feedback.' },
    { title: 'Outside the editor', meta: 'PERSONAL', description: 'I enjoy solving programming problems, learning new tools, and exploring ideas by building small experiments.' }
  ].map(card).join('');

  for (const section of ['education', 'experience']) {
    const entries = content.filter(item => item.section === section);
    $(`#${section}-content [data-entry-list]`).innerHTML = entries.map(card).join('') ||
      '<p class="empty">Details will be added here soon.</p>';
  }
  skills(content.filter(item => item.section === 'skills'));

  const socials = {
    email: profile.email && 'mailto:' + profile.email,
    github: profile.github,
    linkedin: profile.linkedin,
    facebook: profile.facebook
  };
  document.querySelectorAll('[data-social]').forEach(link => {
    const key = link.dataset.social;
    if (!socials[key]) {
      link.style.display = 'none';
      return;
    }
    link.href = socials[key];
    link.target = key === 'email' ? '_self' : '_blank';
    link.rel = 'noreferrer';
    link.querySelector('em').textContent = key === 'email' ? 'Send me an email' : 'Open profile ↗';
  });
}

export function bindContactForm() {
  const toast = $('#toast');
  $('#contact-form').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    if (values.get('websiteUrl')) return;
    const kind = values.get('kind');
    const type = kind === 'Project discussion' ? 'project' : 'hire';
    const details = type === 'project' ? {
      projectType: 'Other', budget: 'Flexible', timeline: 'Flexible', description: values.get('message')
    } : {
      company: kind === 'Internship or opportunity' ? 'Opportunity inquiry' : 'Personal contact',
      role: kind, employmentType: 'Other', message: values.get('message')
    };
    const button = form.querySelector('button');
    button.disabled = true;
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type, name: values.get('name'), email: values.get('replyEmail'),
          websiteUrl: values.get('websiteUrl'), details
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not send.');
      toast.textContent = 'Thanks — your message is in my workspace inbox.';
      form.reset();
    } catch (error) {
      toast.textContent = error.message;
    } finally {
      button.disabled = false;
      toast.classList.add('show');
      setTimeout(() => toast.classList.remove('show'), 3500);
    }
  });
}
