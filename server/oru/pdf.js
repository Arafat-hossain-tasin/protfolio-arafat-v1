import { parentPort, workerData } from 'node:worker_threads';
import { extractText, getDocumentProxy } from 'unpdf';
try {
  const pdf = await getDocumentProxy(new Uint8Array(workerData), {
    isEvalSupported: false,
    stopAtErrors: true,
  });
  if (pdf.numPages > 200) throw new Error();
  const { text } = await extractText(pdf, { mergePages: true });
  parentPort.postMessage(text.slice(0, 120000));
  await pdf.destroy();
} catch {
  parentPort.postMessage(null);
}
