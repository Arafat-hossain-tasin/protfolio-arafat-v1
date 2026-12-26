import { useState, useEffect, useRef } from 'react';
import { AudioLines, Mic, MicOff, PhoneOff, Hand, ArrowLeft, NotebookPen } from 'lucide-react';

import { Orb } from './Orb';
import { browserVoice, realtimeVoice, waveform } from './voice.js';
export function Voice({ data, go, edit, refresh, notify, intent }) {
  const [live, mode] = useState(data.ai.realtime),
    [lang, language] = useState('Automatic'),
    [lines, append] = useState([]),
    [state, status] = useState('Ready'),
    [muted, mute] = useState(false),
    [error, fail] = useState('');
  const controller = useRef(),
    provider = useRef(),
    thread = useRef(intent.id),
    canvas = useRef(),
    end = useRef();
  const active = !['Ready', 'Stopped'].includes(state);
  useEffect(() => {
    const stop = () => controller.current?.abort();
    window.addEventListener('pagehide', stop);
    return () => {
      stop();
      window.removeEventListener('pagehide', stop);
    };
  }, []);
  useEffect(() => {
    if (lines.length) end.current.scrollIntoView({ block: 'nearest' });
  }, [lines]);
  function stop() {
    controller.current?.abort();
    provider.current = null;
    mute(false);
    status('Stopped');
    refresh().catch((e) => notify(e.message));
  }
  async function start() {
    fail('');
    status('Connecting');
    const job = (controller.current = new AbortController()),
      signal = job.signal;
    function error(message) {
      if (!signal.aborted) {
        fail(message);
        stop();
      }
    }
    try {
      if (!navigator.mediaDevices?.getUserMedia)
        throw Error('Use localhost or HTTPS to allow microphone access.');
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      const release = () => stream.getTracks().forEach((t) => t.stop());
      if (signal.aborted) return release();
      signal.addEventListener('abort', release);
      waveform(stream, canvas.current, signal);
      const connection = await (live ? realtimeVoice : browserVoice)({
        stream,
        lang,
        thread,
        signal,
        status: (s) => {
          if (!signal.aborted) status(s);
        },
        say: (who, text) => {
          if (text) append((items) => [...items, { who, text }]);
        },
        error,
      });
      if (!signal.aborted) provider.current = connection;
    } catch (e) {
      error(
        e.name === 'NotAllowedError'
          ? 'Microphone permission denied. Allow access in your browser and retry.'
          : e.name === 'NotFoundError'
            ? 'No microphone found. Connect a microphone and retry.'
            : e.message,
      );
    }
  }
  return (
    <section className="panel stack call">
      <div className="between">
        <button
          className="link"
          onClick={() => {
            stop();
            go('ai', { id: thread.current });
          }}
        >
          <ArrowLeft />
          Back to chat
        </button>
        <select
          aria-label="Voice provider"
          value={live ? 'live' : 'browser'}
          onChange={(e) => mode(e.target.value === 'live')}
          disabled={active}
        >
          <option value="live" disabled={!data.ai.realtime}>
            Realtime WebRTC
          </option>
          <option value="browser">Browser voice fallback</option>
        </select>
      </div>
      <div className="art">
        <Orb active={active && !muted} />
      </div>
      <div>
        <h1>{muted ? 'Microphone muted' : state}</h1>
        <canvas width="320" height="60" ref={canvas} aria-label="Microphone waveform" />
      </div>
      <div className="row">
        <select
          disabled={active}
          aria-label="Speech language"
          value={lang}
          onChange={(e) => language(e.target.value)}
        >
          {['Automatic', 'English', 'Bengali', 'Banglish'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        {active ? (
          <>
            <button
              disabled={state === 'Connecting'}
              onClick={() => {
                provider.current?.mute(!muted);
                mute(!muted);
              }}
            >
              {muted ? <MicOff /> : <Mic />}
              {muted ? 'Unmute' : 'Mute'}
            </button>
            <button
              disabled={muted || state === 'Connecting'}
              onClick={() => provider.current?.interrupt()}
            >
              <Hand />
              Interrupt
            </button>
            <button className="danger" onClick={stop}>
              <PhoneOff />
              Stop
            </button>
          </>
        ) : (
          <button className="primary" disabled={!live && !data.ai.chat} onClick={start}>
            <AudioLines />
            {state === 'Stopped' ? 'Resume' : 'Start voice conversation'}
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {!live && data.ai.free?.connected && <small>Voice transcripts go to OpenRouter and the model provider. They may retain them.</small>}
      {!live && !data.ai.chat && (
        <p className="alert">
          {data.ai.free?<a className="link" href="#settings">Connect OpenRouter in Settings to use browser voice.</a>:'Set ORU_API_KEY and ORU_MODEL for browser voice, or configure realtime credentials in .env.'}
        </p>
      )}
      <small>
        {live
          ? 'Audio streams to OpenAI. Speech interrupts ORU. Resuming reconnects in a fresh session. Save the transcript before leaving.'
          : 'Turn-based browser speech. Your browser may send audio to its speech service. Automatic starts in English. Choose Bengali for বাংলা or Banglish for mixed speech. Recognition and voices vary by device. Use Interrupt to speak over ORU.'}
      </small>
      <div className="transcript">
        <h2>Transcript</h2>
        {lines.map(({ who, text }, i) => (
          <p key={i}>
            <b>{who}</b> {text}
          </p>
        ))}
        <div ref={end} />
      </div>
      {!!lines.length && !active && (
        <button
          onClick={() =>
            edit('note', {
              title: 'Voice · ' + new Date().toLocaleDateString(),
              category: 'Voice',
              description: lines.map((l) => l.who + ' — ' + l.text).join('\n'),
            })
          }
        >
          <NotebookPen />
          Save transcript
        </button>
      )}
    </section>
  );
}
