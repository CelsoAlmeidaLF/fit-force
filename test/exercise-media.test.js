import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ExerciseMediaModel } from '../src/domain/models/ExerciseMediaModel.js';
import { ExerciseMediaStore } from '../src/infrastructure/storage/ExerciseMediaStore.js';
import { ExerciseEditorSheet } from '../src/ui/components/ExerciseEditorSheet.js';

test('ExerciseMediaModel: aceita JPG/PNG/WebP/GIF/MP4/WebM e bloqueia image/svg+xml (XSS) e excesso de tamanho', () => {
  assert.equal(ExerciseMediaModel.validateFile({ type: 'image/jpeg', size: 500_000 }).kind, 'image');
  assert.equal(ExerciseMediaModel.validateFile({ type: 'image/gif', size: 2_000_000 }).kind, 'gif');
  assert.equal(ExerciseMediaModel.validateFile({ type: 'video/mp4', size: 6_000_000 }).kind, 'video');
  assert.equal(ExerciseMediaModel.validateFile({ type: 'video/webm', size: 4_000_000 }).kind, 'video');

  // Segurança: SVG embutido deve ser rejeitado
  const svgRes = ExerciseMediaModel.validateFile({ type: 'image/svg+xml', size: 1024 });
  assert.equal(svgRes.ok, false);

  // Limite de tamanho
  const bigImg = ExerciseMediaModel.validateFile({ type: 'image/png', size: 10 * 1024 * 1024 });
  assert.equal(bigImg.ok, false);
  const bigVid = ExerciseMediaModel.validateFile({ type: 'video/mp4', size: 20 * 1024 * 1024 });
  assert.equal(bigVid.ok, false);
  const empty = ExerciseMediaModel.validateFile({ type: 'image/webp', size: 0 });
  assert.equal(empty.ok, false);
});

test('ExerciseMediaStore: salva, consulta em cache síncrono e remove mídia em modo local', async () => {
  const store = new ExerciseMediaStore({ dbName: 'test-media-db' });
  const fakeBlob = new Blob(['fake-video-bytes'], { type: 'video/mp4' });

  const saved = await store.save('x0', fakeBlob);
  assert.equal(saved.ok, true);
  assert.equal(saved.entry.kind, 'video');
  assert.equal(store.has('x0'), true);
  assert.equal(store.getCached('x0').mimeType, 'video/mp4');

  const removed = await store.remove('x0');
  assert.equal(removed, true);
  assert.equal(store.has('x0'), false);
  assert.equal(store.getCached('x0'), null);
});

test('ExerciseEditorSheet.renderMediaElement: renderiza <img> para imagem/GIF e <video> em loop mudo para vídeo', () => {
  const imgHtml = ExerciseEditorSheet.renderMediaElement({ url: 'blob:http://localhost/1', kind: 'gif' });
  assert.ok(imgHtml.startsWith('<img '));
  assert.ok(!imgHtml.includes('onerror='));

  const vidHtml = ExerciseEditorSheet.renderMediaElement({ url: 'blob:http://localhost/2', kind: 'video' });
  assert.ok(vidHtml.startsWith('<video '));
  assert.ok(vidHtml.includes('autoplay loop muted playsinline'));
});

test('Fit Força index.html permite media-src blob: na CSP para vídeos curtos locais', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes("media-src 'self' blob: data:"));
});

test('ExerciseMediaStore suporta chave de card de músculo (muscle:<id>) para substituição na aba Músculos', async () => {
  const store = new ExerciseMediaStore({ dbName: 'test-muscle-media-db' });
  const gifBlob = new Blob(['GIF89a'], { type: 'image/gif' });
  const saved = await store.save('muscle:peitoral-maior', gifBlob);
  assert.equal(saved.ok, true);
  assert.equal(saved.entry.kind, 'gif');
  assert.equal(store.getCached('muscle:peitoral-maior').kind, 'gif');
  await store.remove('muscle:peitoral-maior');
  assert.equal(store.getCached('muscle:peitoral-maior'), null);
});
