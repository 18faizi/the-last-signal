// pack.mjs IN_DIR OUT_DIR: shrinks geometry (meshopt) and mask textures.
// Needs @gltf-transform/{core,functions,extensions}, meshoptimizer and sharp.
import { readdirSync, statSync, mkdirSync } from 'node:fs';
import { cpus } from 'node:os';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import {
  dedup,
  prune,
  quantize,
  reorder,
  simplify,
  textureCompress,
  weld,
} from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [input, output] = process.argv.slice(2);
const SIMPLIFY = { equipment_rack: 0.35, battery_bank: 0.5, switchgear: 0.7 };
mkdirSync(output, { recursive: true });
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const quiet = new Logger(Logger.Verbosity.WARN);
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });

const files = readdirSync(input).filter((f) => f.endsWith('.glb'));
let total = 0;
async function worker() {
  for (let file = files.pop(); file; file = files.pop()) {
    const doc = await io.read(`${input}/${file}`).catch((e) => {
      throw new Error(`${file}: ${e.message}`);
    });
    doc.setLogger(quiet);
    const ratio = SIMPLIFY[file.replace('.glb', '')];
    await doc.transform(
      dedup(),
      prune(),
      weld(),
      ...(ratio ? [simplify({ simplifier: MeshoptSimplifier, ratio, error: 0.004 })] : []),
      textureCompress({
        encoder: sharp,
        targetFormat: 'webp',
        slots: /metallicRoughness|occlusion/i,
        resize: [512, 512],
        quality: 76,
      }),
      reorder({ encoder: MeshoptEncoder }),
      // Positions stay as floats: quantizing them would move the node pivots
      // that levers, needles and doors turn around.
      quantize({ pattern: /^(NORMAL|TANGENT|TEXCOORD)(_\d+)?$/ }),
    );
    doc
      .createExtension(EXTMeshoptCompression)
      .setRequired(true)
      .setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
    await io.write(`${output}/${file}`, doc);
    total += statSync(`${output}/${file}`).size;
  }
}
await Promise.all(Array.from({ length: Math.min(4, cpus().length) }, worker));
console.log(`${(total / 1048576).toFixed(1)} MB packed`);
