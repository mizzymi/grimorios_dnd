import { pintar, type Encargo } from './pergamino';

export type Respuesta = { id: string; blob: Blob } | { id: string; error: string };
addEventListener('message', (ev: MessageEvent<Encargo>) => {
  const { id } = ev.data;
  pintar(ev.data).then(
    (blob) => postMessage({ id, blob } satisfies Respuesta),
    (e: unknown) => postMessage({ id, error: String(e) } satisfies Respuesta),
  );
});
