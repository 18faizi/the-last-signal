// pack.mjs BUILD_DIR ART_DIR ROOM: compresses a finished room for the game,
// with a light copy (colour and light maps only, half size) for phones.
// Needs the same packages as ../pack.mjs.
import { existsSync, mkdirSync, statSync } from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import {
  dedup,
  prune,
  quantize,
  reorder,
  simplifyPrimitive,
  weld,
} from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [build, art, room] = process.argv.slice(2);
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const full = `${art}/rooms/${room}`;
const lite = `${art}/lite/rooms/${room}`;

/** Triangles kept, and how far (in room sizes) a surface may move for it. */
async function model(dir, ratio, error) {
  const doc = await io.read(`${build}/room.glb`);
  let triangles = 0;
  doc.setLogger({ debug() {}, info() {}, warn() {}, error: console.error });
  await doc.transform(
    dedup({ propertyTypes: ['Accessor', 'Mesh', 'Texture'] }), // finishes differ only by name
    prune({ keepAttributes: true, keepLeaves: true }),
    weld(),
    () => {
      for (const mesh of doc.getRoot().listMeshes()) {
        for (const part of mesh.listPrimitives()) {
          // Walls stay exact, or gaps open along their edges.
          if (part.getMaterial()?.getName() === 'props') {
            // A few slivers have no place in the texture; any will do.
            const at = part.getAttribute('TEXCOORD_0');
            at?.setArray(at.getArray().map((v) => Math.min(1, Math.max(0, v))));
            simplifyPrimitive(part, { simplifier: MeshoptSimplifier, ratio, error });
          }
          triangles += (part.getIndices()?.getCount() ?? 0) / 3;
        }
      }
    },
    prune({ keepAttributes: true, keepLeaves: true }),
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
  mkdirSync(dir, { recursive: true });
  await io.write(`${dir}/room.glb`, doc);
  console.log(room, `${triangles} triangles`);
}
await model(full, 0.55, 0.00015);
await model(lite, 0.3, 0.0004);
const image = (name, to, size, quality) =>
  sharp(`${build}/${name}.webp`)
    .resize(size, size, { withoutEnlargement: true })
    .webp({ quality, effort: 6, smartSubsample: name.startsWith('light') })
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
// One sheet of printed things for all rooms.
if (existsSync(`${build}/printed.webp`)) {
  const sheet = (to, width, quality) =>
    sharp(`${build}/printed.webp`)
      .resize(width, width / 2)
      .webp({ quality, effort: 6 })
      .toFile(`${art}/${to}rooms/printed.webp`);
  await Promise.all([sheet('', 4096, 78), sheet('lite/', 2048, 78)]);
}
for (const dir of [full, lite]) {
  const files = ['room.glb', 'props_diff.webp', 'light_battery.webp', 'light_mains.webp'];
  if (dir === full) files.push('props_nor.webp', 'props_arm.webp');
  console.log(
    dir,
    files.map((f) => `${f} ${(statSync(`${dir}/${f}`).size / 1024).toFixed(0)}K`).join('  '),
  );
}
