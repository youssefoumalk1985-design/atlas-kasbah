// glTF Transform + meshoptimizer pipeline, ready for real .glb models.
import { NodeIO } from '@gltf-transform/core';
import { dedup, prune, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
const [input, output] = process.argv.slice(2);
if (!input || !output) { console.log('Usage: node tools/optimize-assets.mjs input.glb output.glb'); process.exit(0); }
await MeshoptEncoder.ready;
const io = new NodeIO();
const doc = await io.read(input);
await doc.transform(dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
await io.write(output, doc);
console.log('optimized', output);
