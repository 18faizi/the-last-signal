// lite.mjs ART_DIR: makes the light copy of the packed art used by the low
// quality level: colour maps only, at most 512 pixels a side.
// Needs the same packages as pack.mjs.
import { mkdirSync, readdirSync, statSync } from 'node:fs';
import { cpus } from 'node:os';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, textureCompress } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [root] = process.argv.slice(2);
const SIZE = 512;
for (const kind of ['models', 'surfaces', 'sky'])
  mkdirSync(`${root}/lite/${kind}`, { recursive: true });
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

async function model(file) {
  const doc = await io.read(`${root}/models/${file}`);
  doc.setLogger(new Logger(Logger.Verbosity.WARN));
  for (const material of doc.getRoot().listMaterials()) {
    material.setNormalTexture(null).setOcclusionTexture(null).setMetallicRoughnessTexture(null);
  }
  await doc.transform(
    prune({ keepAttributes: true, keepLeaves: true }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [SIZE, SIZE], quality: 80 }),
  );
  await io.write(`${root}/lite/models/${file}`, doc);
}

const shrink = (from, size) =>
  sharp(`${root}/${from}`)
    .resize(size, size, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toFile(`${root}/lite/${from}`);

const files = readdirSync(`${root}/models`).filter((f) => f.endsWith('.glb'));
await Promise.all(
  Array.from({ length: Math.min(4, cpus().length) }, async () => {
    for (let file = files.pop(); file; file = files.pop()) await model(file);
  }),
);
for (const file of readdirSync(`${root}/surfaces`)) {
  // Snow is nothing without its relief.
  if (file.endsWith('_diff.webp') || /^snow.*_nor/.test(file))
    await shrink(`surfaces/${file}`, SIZE);
}
await shrink('sky/night.webp', 2048);

let total = 0;
for (const kind of ['models', 'surfaces', 'sky'])
  for (const file of readdirSync(`${root}/lite/${kind}`))
    total += statSync(`${root}/lite/${kind}/${file}`).size;
console.log(`${(total / 1048576).toFixed(1)} MB in the light set`);
