const $ = (selector, root = document) => root.querySelector(selector);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const validUrl = value => { try { const url = new URL(value, location.origin); return ['http:','https:'].includes(url.protocol) ? url.href : ''; } catch { return ''; } };
const toast = message => { const item = $('#toast'); item.textContent = message; item.classList.add('show'); clearTimeout(toast.timer); toast.timer = setTimeout(() => item.classList.remove('show'), 3500); };
const imageOr = value => validUrl(value) || '/assets/arafat-hossain.jpg';
let profile = {};
let content = [];

function entryCard(item) {
  return `<article class="entry-card"><p class="meta">${esc(item.meta)}</p><h3>${esc(item.title)}</h3><p>${esc(item.description)}</p></article>`;
}
function renderSkills(items) {
  const filter = $('#skill-filters');
  const grid = $('#skill-list');
  const categories = [...new Set(items.map(item => item.meta || 'Other'))];
  const active = filter.querySelector('.active')?.dataset.category || 'All';
  filter.innerHTML = ['All',...categories].map(name => `<button data-category="${esc(name)}" class="${name === active ? 'active' : ''}">${esc(name)}</button>`).join('');
  const selected = active === 'All' ? items : items.filter(item => (item.meta || 'Other') === active);
  grid.innerHTML = selected.map(item => {
    const symbol = esc(item.title.split(/[\s(/-]/).filter(Boolean).slice(0,2).map(part => part[0]).join('').toUpperCase());
    return `<article class="skill-card"><span class="skill-symbol">${symbol}</span><strong>${esc(item.title)}</strong></article>`;
  }).join('') || '<p class="empty">No skills published yet.</p>';
}
function renderProjects(items) {
  $('#project-list').innerHTML = items.map(item => {
    const url = validUrl(item.url);
    const tags = (item.meta || '').split(',').map(tag => tag.trim()).filter(Boolean);
    const links = [url ? `<a href="${esc(url)}" target="_blank" rel="noreferrer">View project ↗</a>` : '', item.github ? `<a href="${esc(validUrl(item.github))}" target="_blank" rel="noreferrer">GitHub ↗</a>` : ''].filter(Boolean).join('');
    return `<article class="project-card">${url && /\.(jpg|jpeg|png|webp|avif|gif)(\?.*)?$/i.test(url) ? `<img class="project-image" src="${esc(url)}" alt="${esc(item.title)} screenshot" loading="lazy">` : '<div class="project-image" aria-hidden="true"></div>'}<div class="project-copy"><h3>${esc(item.title)}</h3><p>${esc(item.description)}</p><div class="tags">${tags.map(tag=>`<span>${esc(tag)}</span>`).join('')}</div><div class="project-links">${links}</div></div></article>`;
  }).join('') || '<p class="empty">Projects will appear here as they are published.</p>';
}
function renderContact(kind) {
  const panel = $('#contact-panel');
  const icons = {email:'✉', whatsapp:'◉', github:'⌘', linkedin:'in'};
  if (kind === 'talk') {
    const socials = [['Email',profile.email ? `mailto:${profile.email}` : ''],['WhatsApp',profile.phone ? `https://wa.me/${profile.phone.replace(/\D/g,'')}` : ''],['GitHub',profile.github],['LinkedIn',profile.linkedin],['Website',profile.website]].filter(([,href])=>href && (href.startsWith('mailto:') || href.startsWith('https://')));
    panel.innerHTML = `<h3>Talk With Me</h3><p>Reach out directly. I’m happy to make time for a quick conversation.</p><div class="quick-links">${socials.map(([label,href])=>`<a href="${esc(label==='Email'?href:validUrl(href))}" target="${label==='Email'?'_self':'_blank'}" rel="noreferrer">${icons[label.toLowerCase()]||'↗'} &nbsp;${esc(label)}</a>`).join('')||'<span class="muted">Add contact links in the workspace to show them here.</span>'}</div><div class="contact-info">${profile.location?`<span>⌖ ${esc(profile.location)}</span>`:''}${profile.email?`<span>${esc(profile.email)}</span>`:''}</div>`;
  } else {
    const project = kind === 'project';
    panel.innerHTML = `<h3>${project?'Discuss a Project':'Hire Me'}</h3><p>${project?'Tell me what you are working on and I will get back to you.':'Have a full-time, contract, or internship opportunity? Send me the details.'}</p>${!project&&profile.cvUrl?`<p><a class="button ghost" href="${esc(validUrl(profile.cvUrl))}" download>Download CV ↓</a></p>`:''}<form class="contact-form" data-kind="${kind}"><div class="form-row"><label>Your name<input name="name" autocomplete="name" required maxlength="100"></label><label>Your email<input type="email" name="replyEmail" autocomplete="email" required maxlength="160"></label></div>${project?`<label>Project type<select name="projectType" required><option value="" disabled selected>Select a type</option><option>Website</option><option>Web application</option><option>AI integration</option><option>Other</option></select></label><div class="form-row"><label>Budget range<select name="budget"><option>Flexible</option><option>Under ৳20,000</option><option>৳20,000–৳80,000</option><option>৳80,000+</option></select></label><label>Timeline<select name="timeline"><option>Flexible</option><option>Within 2 weeks</option><option>Within a month</option><option>1–3 months</option></select></label></div><label>Project details<textarea name="description" rows="4" required maxlength="2500"></textarea></label>`:`<div class="form-row"><label>Company name<input name="company" autocomplete="organization" required maxlength="140"></label><label>Role<input name="role" required maxlength="140"></label></div><label>Opportunity type<select name="employmentType"><option>Full-time</option><option>Contract</option><option>Internship</option></select></label><label>Message<textarea name="message" rows="4" required maxlength="2500"></textarea></label>`}<label class="hidden-trap">Leave this empty<input name="websiteUrl" tabindex="-1" autocomplete="off"></label><button class="button primary" type="submit">${project?'Send project details':'Send hiring inquiry'} ↗</button><small class="muted">Your message is saved to the secure site inbox.</small></form>`;
    panel.querySelector('form').addEventListener('submit', submitContact);
  }
  panel.hidden = false;
  panel.scrollIntoView({behavior:'smooth',block:'nearest'});
}
async function submitContact(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const values = new FormData(form);
  if (values.get('websiteUrl')) return;
  const kind = form.dataset.kind;
  const omit = new Set(['websiteUrl','name','replyEmail']);
  const details = Object.fromEntries([...values.entries()].filter(([key])=>!omit.has(key)));
  const button = form.querySelector('button'); button.disabled = true; button.textContent = 'Sending…';
  try {
    const result = await fetch('/api/contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:kind,name:values.get('name'),email:values.get('replyEmail'),websiteUrl:values.get('websiteUrl'),details})});
    const data = await result.json(); if (!result.ok) throw new Error(data.error || 'Could not send the message.');
    toast(data.emailSent ? 'Thanks — your message was sent.' : 'Thanks — your message was saved to my inbox.'); form.reset();
  } catch(error) { toast(error.message); }
  finally { button.disabled = false; button.textContent = kind==='project'?'Send project details ↗':'Send hiring inquiry ↗'; }
}
function render(data) {
  profile = data.profile || {}; content = data.content || [];
  document.documentElement.style.setProperty('--accent', data.theme?.accent || '#2563eb');
  const nameParts = String(profile.name || 'Md Arafat Hossain').trim().split(/\s+/);
  const familyName = nameParts.length > 1 ? nameParts.pop() : '';
  $('#hero-name').innerHTML = `<span class="name-line">${esc(nameParts.join(' '))}</span>${familyName ? `<span class="name-line name-accent">${esc(familyName)}</span>` : ''}`;
  document.title = `${profile.name || 'Md Arafat Hossain'} — Developer`;
  $('#hero-intro').textContent = profile.intro || '';
  const about = content.find(item => item.section === 'about'); if (about) $('#about-copy').textContent = about.description;
  const cv = validUrl(profile.cvUrl); if (cv) { const link = $('#cv-link'); link.href = cv; link.hidden = false; }
  for (const [id,section] of [['education-list','education'],['experience-list','experience']]) {
    const entries = content.filter(item=>item.section===section);
    $(`#${id}`).innerHTML = entries.map(entryCard).join('') || '<p class="empty">Details will be added soon.</p>';
  }
  renderSkills(content.filter(item=>item.section==='skills'));
  renderProjects(content.filter(item=>item.section==='projects'));
}
$('#skill-filters').addEventListener('click', event => { const button=event.target.closest('button[data-category]'); if(!button)return; $('#skill-filters').querySelectorAll('button').forEach(item=>item.classList.toggle('active',item===button)); renderSkills(content.filter(item=>item.section==='skills')); });
$('#contact-choices').addEventListener('click', event => { const button=event.target.closest('button[data-open]'); if(!button)return; $('#contact-choices').querySelectorAll('button').forEach(item=>item.classList.toggle('active',item===button)); renderContact(button.dataset.open); });
$('.menu-toggle').addEventListener('click',event=>{const nav=$('.nav');const open=nav.classList.toggle('open');event.currentTarget.setAttribute('aria-expanded',String(open));event.currentTarget.setAttribute('aria-label',open?'Close navigation':'Open navigation');});
$('.nav').addEventListener('click',event=>{if(event.target.closest('a'))$('.nav').classList.remove('open');});
// Bring sections and cards in smoothly as they enter the viewport.
document.documentElement.classList.add('reveal-ready');
if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach(entry => { if (entry.isIntersecting) { entry.target.classList.add('is-visible'); observer.unobserve(entry.target); } });
  }, { threshold: 0.12, rootMargin: '0px 0px -35px 0px' });
  const observeReveals = () => document.querySelectorAll('.section-kicker,.section h2,.about-grid>div,.entry-card,.skill-card,.project-card,.contact-choices>*').forEach(node => { if (!node.classList.contains('is-visible')) revealObserver.observe(node); });
  new MutationObserver(observeReveals).observe(document.querySelector('main'), { childList: true, subtree: true });
  observeReveals();
} else document.querySelectorAll('.section-kicker,.section h2,.about-grid>div,.entry-card,.skill-card,.project-card,.contact-choices>*').forEach(node => node.classList.add('is-visible'));
$('#year').textContent = new Date().getFullYear();
fetch('/api/site').then(response=>{if(!response.ok)throw new Error('The portfolio content is unavailable.');return response.json();}).then(render).catch(()=>toast('The site is offline. Start the backend to load the latest content.'));
