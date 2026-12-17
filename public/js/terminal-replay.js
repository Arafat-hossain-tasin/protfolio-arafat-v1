const host=document.querySelector('#terminal-replay-mount');
if(host){
const script=[
  {command:'cd ~/projects/portfolio',lines:['[muted]~/projects/portfolio[/]']},
  {command:'npm run build',lines:['> ar-fe-portfolio@1.0.0 build','[info] bundling pages and interactive components...[/]','[success] ✓ built in 1.42s[/]']},
  {command:'git status --short',lines:['[muted] M public/index.html[/]','[muted] M public/js/widgets-entry.jsx[/]','[muted] M public/css/portfolio.css[/]']},
  {command:'git add . && git commit -m "ship portfolio update"',lines:['[success] ✓ 12 files changed[/]','[success] ✓ ready to ship[/]']},
];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const tint=s=>esc(s).replace(/\[success\](.*?)\[\/\]/g,'<span class="terminal-success">$1</span>').replace(/\[info\](.*?)\[\/\]/g,'<span class="terminal-info">$1</span>').replace(/\[muted\](.*?)\[\/\]/g,'<span class="terminal-muted">$1</span>');
host.innerHTML='<div class="terminal-window"><div class="terminal-bar"><i class="terminal-dot"></i><i class="terminal-dot"></i><i class="terminal-dot"></i><span class="terminal-title">arafat — zsh</span></div><div class="terminal-replay-body" aria-live="polite"></div></div><div class="terminal-controls"><span>INTERACTIVE SESSION · CLICK REPLAY TO RUN AGAIN</span><button type="button" id="terminal-replay-button">Replay session ↻</button></div>';
const body=host.querySelector('.terminal-replay-body'),button=host.querySelector('#terminal-replay-button');let token=0;
async function play(){const run=++token;body.innerHTML='';for(const step of script){if(run!==token)return;const line=document.createElement('div');line.className='terminal-line terminal-command';line.innerHTML=`<span class="terminal-prompt">~/portfolio ❯ </span><span></span><i class="terminal-caret"></i>`;body.append(line);const text=line.querySelector('span:nth-child(2)');for(const char of step.command){if(run!==token)return;text.textContent+=char;await new Promise(r=>setTimeout(r,20+Math.random()*28));body.scrollTop=body.scrollHeight;}line.querySelector('.terminal-caret')?.remove();await new Promise(r=>setTimeout(r,230));for(const output of step.lines){if(run!==token)return;const row=document.createElement('div');row.className='terminal-line';row.innerHTML=tint(output);body.append(row);body.scrollTop=body.scrollHeight;await new Promise(r=>setTimeout(r,150));}await new Promise(r=>setTimeout(r,320));}if(run===token){const done=document.createElement('div');done.className='terminal-line';done.innerHTML='<span class="terminal-success">[success]Build complete. Ready for review.[/]</span>';body.append(done);}}
button.addEventListener('click',play);const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)&&!body.children.length)play();},{threshold:.25});observer.observe(host);
}
