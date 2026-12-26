// pack.mjs BUILD_DIR ART_DIR ROOM: compresses a finished room for the game,
// with a light copy (colour and light maps only, half size) for phones.
// Needs the same packages as ../pack.mjs.
import { mkdirSync, statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const [build, art, room] = process.argv.slice(2);
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(`${build}/room.glb`);
await doc.transform(
  dedup({ propertyTypes: ['Accessor', 'Mesh', 'Texture'] }), // finishes differ only by name
  prune({ keepAttributes: true, keepLeaves: true }),
  weld(),
  // Light maps need finer coordinates than colour does.
  // One grid for the whole room, or hairline gaps open between its pieces.
  quantize({
    quantizationVolume: 'scene',
    quantizePosition: 15,
    quantizeNormal: 8,
    quantizeTexcoord: 14,
  }),
  reorder({ encoder: MeshoptEncoder, target: 'size' }),
);
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({
  method: EXTMeshoptCompression.EncoderMethod.FILTER,
});
const full = `${art}/rooms/${room}`;
const lite = `${art}/lite/rooms/${room}`;
for (const dir of [full, lite]) mkdirSync(dir, { recursive: true });
for (const dir of [full, lite]) await io.write(`${dir}/room.glb`, doc);
const image = (name, to, size, quality) =>
  sharp(`${build}/${name}.webp`)
    .resize(size, size, { withoutEnlargement: true })
    .webp({ quality, effort: 6 })
    .toFile(`${to}/${name}.webp`);
await Promise.all([
  image('props_diff', full, 2048, 80),
  image('props_nor', full, 2048, 82),
  image('props_arm', full, 1024, 76),
  image('light_battery', full, 2048, 86),
  image('light_mains', full, 2048, 86),
  image('props_diff', lite, 1024, 78),
  image('light_battery', lite, 1024, 86),
  image('light_mains', lite, 1024, 86),
]);
for (const dir of [full, lite]) {
  const files = ['room.glb', 'props_diff.webp', 'light_battery.webp', 'light_mains.webp'];
  if (dir === full) files.push('props_nor.webp', 'props_arm.webp');
  console.log(
    dir,
    files.map((f) => `${f} ${(statSync(`${dir}/${f}`).size / 1024).toFixed(0)}K`).join('  '),
  );
}
