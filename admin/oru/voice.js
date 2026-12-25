import { api } from './common';
export function browserVoice(session) {
  const { signal, lang, status, say, error, stream, thread } = session;
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition || !window.speechSynthesis)
    throw Error('Speech recognition or playback is unavailable in this browser.');
  let rec,
    request,
    muted = false,
    generation = 0,
    timer,
    locale = lang === 'Bengali' || lang === 'Banglish' ? 'bn-BD' : 'en-US';
  const synth = window.speechSynthesis;
  function cancel() {
    generation++;
    clearTimeout(timer);
    request?.abort();
    rec?.abort();
    synth.cancel();
  }
  signal.addEventListener('abort', cancel);
  function listen() {
    if (signal.aborted || muted) return;
    const current = ++generation;
    const stale = () => signal.aborted || generation !== current;
    status('Listening');
    rec = new Recognition();
    rec.lang = locale;
    rec.continuous = false;
    let captured = false;
    rec.onend = () => {
      if (!captured && !stale()) timer = setTimeout(listen, 300);
    };
    rec.onerror = (e) => {
      if (!stale() && !['aborted', 'no-speech'].includes(e.error))
        error('Speech recognition failed (' + e.error + '). Check microphone and browser settings.');
    };
    rec.onresult = async (event) => {
      if (stale() || captured) return;
      const question = event.results[0][0].transcript.trim();
      if (!question) return;
      captured = true;
      rec.stop();
      say('You', question);
      status('Thinking');
      request = new AbortController();
      try {
        if (!thread.current)
          thread.current = (
            await api(
              'oru/items/thread',
              { title: question.slice(0, 80), studio: 'ai' },
              'PUT',
              request.signal,
            )
          ).id;
        if (stale()) return;
        const instruction =
          lang === 'Automatic' ? question : '[Voice language preference ' + lang + '] ' + question;
        const { reply } = await api(
          'oru/chat/' + thread.current,
          { question: instruction, voice: true },
          'POST',
          request.signal,
        );
        if (stale()) return;
        say('ORU', reply);
        status('Speaking');
        const speech = new SpeechSynthesisUtterance(reply);
        const bengali = /[\u0980-\u09ff]/.test(reply);
        speech.lang = bengali || lang === 'Banglish' ? 'bn-BD' : 'en-US';
        if (lang === 'Automatic') locale = speech.lang;
        const voice =
          synth.getVoices().find((v) => v.lang === speech.lang) ||
          synth.getVoices().find((v) => v.lang.startsWith(speech.lang.slice(0, 2)));
        if (voice) speech.voice = voice;
        speech.onend = () => {
          if (!stale()) listen();
        };
        speech.onerror = () => {
          if (!stale()) error('Playback failed. Check the installed speech voices.');
        };
        synth.speak(speech);
      } catch (e) {
        if (!stale()) error(e.message);
      }
    };
    try {
      rec.start();
    } catch {
      error('Speech recognition could not start.');
    }
  }
  listen();
  return {
    interrupt() {
      cancel();
      listen();
    },
    mute(value) {
      muted = value;
      stream.getAudioTracks().forEach((t) => (t.enabled = !value));
      cancel();
      if (!value) listen();
    },
  };
}
export async function realtimeVoice({ signal, stream, lang, status, say, error }) {
  const pc = new RTCPeerConnection(),
    audio = new Audio();
  const events = pc.createDataChannel('oai-events');
  signal.addEventListener('abort', () => {
    events.close();
    pc.close();
    audio.pause();
    audio.srcObject = null;
  });
  pc.ontrack = (e) => {
    audio.srcObject = e.streams[0] || new MediaStream([e.track]);
    audio.play().catch(() => {
      if (!signal.aborted) error('Allow audio playback to hear ORU.');
    });
  };
  pc.onconnectionstatechange = () => {
    if (!signal.aborted && ['failed', 'disconnected'].includes(pc.connectionState))
      error('Voice connection lost. Resume to reconnect.');
  };
  pc.addTrack(stream.getAudioTracks()[0], stream);
  let generating = false;
  const timeout = setTimeout(
    () => error('Voice connection timed out. Check network access and retry.'),
    20000,
  );
  signal.addEventListener('abort', () => clearTimeout(timeout));
  events.onclose = () => {
    if (!signal.aborted) error('Voice channel closed. Resume to reconnect.');
  };
  events.onopen = () => {
    clearTimeout(timeout);
    status('Listening');
  };
  events.onmessage = (e) => {
    if (signal.aborted) return;
    const msg = JSON.parse(e.data);
    switch (msg.type) {
      case 'conversation.item.input_audio_transcription.completed':
        say('You', msg.transcript);
        break;
      case 'response.output_audio_transcript.done':
        say('ORU', msg.transcript);
        break;
      case 'input_audio_buffer.speech_started':
        status('Listening');
        break;
      case 'response.created':
        generating = true;
        status('Thinking');
        break;
      case 'response.done':
        generating = false;
        if (msg.response?.status === 'failed')
          error('Realtime response failed. Check the model configuration.');
        break;
      case 'output_audio_buffer.started':
        status('Speaking');
        break;
      case 'output_audio_buffer.cleared':
      case 'output_audio_buffer.stopped':
        status('Listening');
        break;
      case 'error':
        if (msg.error?.code !== 'response_cancel_not_active')
          error('Realtime service reported an error. Check configuration.');
        break;
    }
  };
  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  const { sdp } = await api('oru/chat/voice', { sdp: offer.sdp, language: lang }, 'POST', signal);
  await pc.setRemoteDescription({ type: 'answer', sdp });
  return {
    interrupt() {
      if (events.readyState !== 'open') return;
      if (generating) events.send(JSON.stringify({ type: 'response.cancel' }));
      events.send(JSON.stringify({ type: 'output_audio_buffer.clear' }));
      status('Listening');
    },
    mute(value) {
      stream.getAudioTracks().forEach((t) => (t.enabled = !value));
    },
  };
}
export function waveform(stream, canvas, signal) {
  const audio = new AudioContext(),
    analyser = audio.createAnalyser();
  analyser.fftSize = 256;
  audio.createMediaStreamSource(stream).connect(analyser);
  const samples = new Uint8Array(analyser.frequencyBinCount);
  const c = canvas.getContext('2d');
  function draw() {
    if (signal.aborted) return;
    analyser.getByteFrequencyData(samples);
    c.fillStyle = '#8ecbff';
    c.clearRect(0, 0, 320, 60);
    for (let i = 0; i < 64; i++) {
      const h = 2 + samples[Math.abs(32 - i)] * 0.21;
      c.fillRect(i * 5, 30 - h / 2, 3, h);
    }
    requestAnimationFrame(draw);
  }
  signal.addEventListener('abort', () => {
    audio.close();
    c.clearRect(0, 0, 320, 60);
  });
  draw();
}
