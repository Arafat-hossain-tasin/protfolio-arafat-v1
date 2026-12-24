const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const splitName=name=>{const words=String(name||'Md Arafat Hossain').trim().split(/\s+/);if(words[0]?.toLowerCase()==='md')words.shift();const family=words.pop()||'';return words.length ? [words.join(' '),family] : [family,'']};
function swappedWord(text,alternate){return `<span class="swap-word" aria-hidden="true">${[...text].map((letter,i)=>`<span class="swap-letter" style="--letter-index:${i}"><span class="swap-face">${letter===' '?'&nbsp;':esc(letter)}</span><span class="swap-face swap-face-back">${esc([...alternate][i]||letter)}</span></span>`).join('')}</span>`;}
export function renderHome(profile) {
  const name=profile.name || 'Md Arafat Hossain';
  const [first,last]=splitName(name);
  const heading=document.querySelector('#hero-name');
  heading.innerHTML=swappedWord(first.toUpperCase(),'BUILDS')+(last?swappedWord(last.toUpperCase(),'CREATOR'):'');
  heading.setAttribute('aria-label',name);
  document.querySelector('.hero-name-pre').textContent=/^md\b/i.test(name)?'MD':'';
  document.querySelector('#hero-intro').textContent=profile.intro || '';
  const designation=document.querySelector('#hero-designation');
  designation.replaceChildren();
  String(profile.designation || '').split('·').forEach((part,index)=>{
    if(index){const divider=document.createElement('em');divider.textContent='·';designation.append(' ',divider,' ');}
    designation.append(part.trim());
  });
  const location=document.querySelector('#hero-location');
  location.textContent=profile.location || '';
  location.hidden=!profile.location;
  const cv=document.querySelector('#cv-link');
  if(profile.cvUrl){cv.href=profile.cvUrl;cv.hidden=false;}
  return name + ' — Full-Stack Developer';
}
