import { useState, useEffect, useRef } from 'react';
import {
  AudioLines,
  Plus,
  Trash2,
  ArrowUp,
  Square,
  Paperclip,
  NotebookPen,
  Upload,
  Download,
  Settings2,
  Copy,
} from 'lucide-react';
import { api, Busy, Icon, Dialog } from './common';
import { ManageUsage } from './ChatPlan';
import { Orb } from './Orb';
export function Setup({local,free}) {
  if(free)return <div className="setup"><strong>Free AI</strong><p><a className="link" href="#settings">Connect OpenRouter in Settings</a> to start chatting. No credit purchase required.</p></div>;
  return (
    <div className="setup">
      <b>Chat setup required</b>
      <p>
        {local && <><a href="#settings" className="link">Connect ChatGPT in Settings</a> to use your plan here. </>}
        For an API provider, set ORU_API_KEY and ORU_MODEL in the server’s .env file and restart.
      </p>
    </div>
  );
}
export function Preview({ item, close, edit, ask }) {
  const url = 'oru/files/' + item.id,
    image = item.mime.startsWith('image/');
  const [text, set] = useState(null);
  useEffect(() => {
    if (!image)
      api(url + '?preview=text')
        .then((r) => set(r.text || 'No text layer found. Download to view the original.'))
        .catch((e) => set(e.message));
  }, []);
  return (
    <Dialog title={item.title} close={close} wide>
      <div className="stack">
        <div className="row">
          <a className="btn" href={'/api/' + url} download>
            <Download />
            Download
          </a>
          <button onClick={() => edit('file', item)}>
            <Settings2 />
            Organize or delete
          </button>
          <button
            className="primary"
            onClick={() =>
              ask(
                image ? 'Describe this image.' : 'Summarize this document and list key takeaways.',
                item.id,
              )
            }
          >
            Ask ORU
          </button>
        </div>
        {image ? (
          <img className="preview" alt={item.title} src={'/api/' + url + '?preview=image'} />
        ) : (
          <>
            <small>Text preview · first 120,000 characters</small>
            <pre>{text ?? 'Reading…'}</pre>
          </>
        )}
      </div>
    </Dialog>
  );
}
export function Chat({ data, refresh, edit, notify, studio = 'ai', intent = {}, voice, children }) {
  if (intent.studio && intent.studio !== studio) intent = {};
  const threads = data.threads.filter((t) => t.studio === studio);
  const [id, choose] = useState(threads.find((t) => t.id === intent.id)?.id || ''),
    [turns, set] = useState([]),
    [draft, write] = useState(intent.prompt || ''),
    [file, attach] = useState(intent.file || ''),
    [error, fail] = useState(''),
    [busy, wait] = useState(false),
    [pending, queue] = useState(''),
    end = useRef(),
    controller = useRef();
  const area = useRef(),
    active = useRef(id);
  const main = studio === 'ai';
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (turns.length || pending) end.current?.scrollIntoView({ block: 'nearest' });
  }, [turns, pending]);
  async function load(key) {
    if (busy) return;
    active.current = key;
    choose(key);
    set([]);
    fail('');
    write('');
    attach('');
    if (key)
      try {
        const list = await api('oru/chat/' + key);
        if (active.current === key) set(list);
      } catch (e) {
        fail(e.message);
      }
  }
  useEffect(() => {
    if (intent.id && threads.some((t) => t.id === intent.id)) load(intent.id);
  }, []);
  async function send() {
    const question = draft.trim();
    if (busy || !question || !data.ai.chat) return;
    if (file && data.ai.free && !confirm('Send document text to OpenRouter and the model provider? They may retain this content.'))return;
    wait(true);
    fail('');
    queue(question);
    const job = (controller.current = new AbortController());
    try {
      let key = id;
      if (!key) {
        key = (
          await api('oru/items/thread', { title: question.slice(0, 80), studio }, 'PUT', job.signal)
        ).id;
        active.current = key;
        choose(key);
        await refresh();
      }
      const result = await api(
        'oru/chat/' + key,
        { question, file: file || undefined },
        'POST',
        job.signal,
      );
      set(result.turns);
      write('');
      attach('');
      await refresh();
    } catch (e) {
      if (e.name !== 'AbortError') fail(e.message);
    } finally {
      wait(false);
      queue('');
    }
  }
  async function remove() {
    if (!confirm('Delete this conversation and its history?')) return;
    try {
      await api('oru/items/thread/' + id, undefined, 'DELETE');
      load('');
      await refresh();
    } catch (e) {
      fail(e.message);
    }
  }
  function preset(text, append = false) {
    write((current) => (append && current ? current + '\n' + text : text));
    area.current.focus();
  }
  return (
    <div className="panel stack conversation">
      <div className="row filters">
        <select
          aria-label="Conversation"
          value={id}
          disabled={busy}
          onChange={(e) => load(e.target.value)}
        >
          <option value="">New conversation</option>
          {threads.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
        <Icon label="New conversation" icon={Plus} disabled={busy} onClick={() => load('')} />
        {id && <Icon label="Delete conversation" icon={Trash2} disabled={busy} onClick={remove} />}
        {main && (
          <button onClick={() => voice(id)} disabled={busy}>
            <AudioLines />
            Voice mode
          </button>
        )}
      </div>
      {children?.(preset, attach)}
      {!data.ai.chat && <Setup local={!!data.ai.plan} free={data.ai.free} />}
      {!turns.length && !pending && main && (
        <div className="welcome">
          <div>
            <Orb />
          </div>
          <h2>What’s on your mind?</h2>
          <p>English · বাংলা · Banglish</p>
          <div className="row">
            {['Plan my week', 'Explain a concept', 'একটা পরিকল্পনা তৈরি করো'].map((s) => (
              <button key={s} onClick={() => preset(s + ' ')}>
                {s}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="transcript" aria-live="polite">
        {turns.map((t) => (
          <article key={t.id}>
            <div className="question">
              {t.question}
              {t.attachment && <small> · {t.attachment}</small>}
            </div>
            <h3>ORU</h3>
            {t.reply
              .split('```')
              .map((block, i) => (i % 2 ? <pre key={i}>{block}</pre> : <div key={i}>{block}</div>))}
            <div className="row">
              <button
                className="link"
                onClick={() =>
                  edit('note', {
                    title: t.question.slice(0, 100),
                    description: t.reply.slice(0, 40000),
                    category:
                      studio === 'coding' ? 'Snippet' : studio === 'research' ? 'Research' : 'ORU draft',
                    tags: 'AI generated',
                  })
                }
              >
                <NotebookPen />
                Save as note
              </button>
              <Icon
                label="Copy reply"
                icon={Copy}
                onClick={() =>
                  navigator.clipboard
                    .writeText(t.reply)
                    .then(() => notify('Copied'))
                    .catch(() => notify('Clipboard unavailable'))
                }
              />
            </div>
          </article>
        ))}
        {pending && (
          <>
            <div className="question">{pending}</div>
            <Busy />
          </>
        )}
        <div ref={end} />
      </div>
      {error && <p role="alert">{error}</p>}
      {data.ai.plan?.connected && <small className="row">Using ChatGPT plan · <ManageUsage /></small>}
      {data.ai.free?.connected && <small className="row">{data.ai.free.model} · Prompts may be retained. <a href="#settings" className="link">Details</a></small>}
      <div className="composer">
        <textarea
          ref={area}
          disabled={busy}
          value={draft}
          onChange={(e) => write(e.target.value)}
          maxLength={20000}
          placeholder="Message ORU…"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
        />
        <div className="row">
          <Icon
            icon={Upload}
            label="Upload attachment"
            disabled={busy}
            onClick={() => edit('file', { onUploaded: attach })}
          />
          <Paperclip />
          <select
            aria-label="Attach file"
            disabled={busy}
            value={file}
            onChange={(e) => attach(e.target.value)}
          >
            <option value="">No file attached</option>
            {data.files.map((f) => (
              <option key={f.id} value={f.id}>
                {f.title}
              </option>
            ))}
          </select>
          {busy ? (
            <Icon label="Stop generating" icon={Square} onClick={() => controller.current?.abort()} />
          ) : (
            <Icon
              label="Send message"
              className="primary"
              icon={ArrowUp}
              disabled={!draft.trim() || !data.ai.chat}
              onClick={send}
            />
          )}
        </div>
      </div>
      <small>
        Messages, recent turns and the selected file go to the configured model. Reattach for follow-up
        analysis. Check AI conclusions against original sources.
      </small>
    </div>
  );
}
