import { useEffect, useRef } from 'react';
import { X, LoaderCircle } from 'lucide-react';
export const api = async (path, body, method, signal) => {
  const form = body instanceof FormData;
  const res = await fetch('/api/' + path, {
    method: method || (body ? 'POST' : 'GET'),
    signal,
    headers: { 'X-ORU': '1', ...(!form && body ? { 'Content-Type': 'application/json' } : {}) },
    body: form ? body : JSON.stringify(body),
    cache: 'no-store',
  });
  if (res.status === 401 && path !== 'auth/login') location.replace('/admin');
  const data = await res.json().catch(() => null);
  if (!res.ok || !data)
    throw new Error(
      data?.error ||
        (res.status === 429 ? 'Too many requests. Please wait.' : 'Server unavailable. Please retry.'),
    );
  return data;
};
export function Brand() {
  return (
    <div className="brand">
      <img src="/api/ui/mark.svg" alt="" />
      ORU <span>Workspace</span>
    </div>
  );
}
export function Icon({ icon: I, label, ...props }) {
  return (
    <button type="button" className="icon" title={label} aria-label={label} {...props}>
      <I />
    </button>
  );
}
export function Busy() {
  return (
    <span className="row">
      <LoaderCircle className="spin" />
      Working…
    </span>
  );
}
export function Dialog({ title, close, children, wide }) {
  const ref = useRef();
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog className={wide ? 'wide' : ''} ref={ref} onCancel={close} aria-label={title}>
      <div className="between">
        <h2>{title}</h2>
        <Icon icon={X} label="Close" onClick={close} />
      </div>
      {children}
    </dialog>
  );
}
export const today = () =>
  new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const dateLabel = (d) =>
  d
    ? new Date(d.length === 10 ? d + 'T12:00' : d).toLocaleDateString('en', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : '';
export const match = (item, q) => Object.values(item).join(' ').toLowerCase().includes(q.toLowerCase());
