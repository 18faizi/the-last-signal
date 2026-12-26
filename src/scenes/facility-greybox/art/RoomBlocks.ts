import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { SubMesh } from '@babylonjs/core/Meshes/subMesh';
import { twin } from './twin';
import { zoneAt } from './zones';
import type { FinishedRoomId } from './FinishedRoom';

/** Edge of the squares a room's furniture is divided into, in metres. */
const BLOCK = 4;
/** Models with fewer triangles than this are not worth dividing. */
const WORTHWHILE = 6000;

/** Places where one storey of the control building can be seen from the other. */
const STAIR_OPENINGS = [
  { minX: 3.6, maxX: 7.6, minZ: 12.2, maxZ: 14.2 },
  { minX: -8.6, maxX: -4.6, minZ: 25.35, maxZ: 26.8 },
] as const;
/** How far around an opening the other storey is kept. */
const THROUGH_STAIRS = 2.5;

/**
 * Divides a room-sized mesh into squares that can be left out one by one when
 * they are behind the viewer. The squares share the vertices of the original,
 * which is removed.
 */
export function divideIntoBlocks(mesh: AbstractMesh): AbstractMesh[] {
  if (!(mesh instanceof Mesh)) return [mesh];
  const indices = mesh.getIndices();
  const points = mesh.getVerticesData(VertexBuffer.PositionKind);
  if (indices === null || points === null || indices.length < WORTHWHILE * 3) return [mesh];

  const world = mesh.computeWorldMatrix(true);
  const at = new Vector3();
  const squares = new Map<string, number[]>();
  for (let i = 0; i < indices.length; i += 3) {
    const corner = (indices[i] ?? 0) * 3;
    Vector3.TransformCoordinatesFromFloatsToRef(
      points[corner] ?? 0,
      points[corner + 1] ?? 0,
      points[corner + 2] ?? 0,
      world,
      at,
    );
    const key = `${Math.floor(at.x / BLOCK)},${Math.floor(at.z / BLOCK)}`;
    let square = squares.get(key);
    if (square === undefined) squares.set(key, (square = []));
    square.push(indices[i] ?? 0, indices[i + 1] ?? 0, indices[i + 2] ?? 0);
  }

  const sorted = new Uint32Array(indices.length);
  const ranges: Array<{ start: number; count: number; min: Vector3; max: Vector3 }> = [];
  let start = 0;
  for (const square of squares.values()) {
    sorted.set(square, start);
    const min = new Vector3(Infinity, Infinity, Infinity);
    const max = min.negate();
    for (const index of square) {
      const p = index * 3;
      min.minimizeInPlaceFromFloats(points[p] ?? 0, points[p + 1] ?? 0, points[p + 2] ?? 0);
      max.maximizeInPlaceFromFloats(points[p] ?? 0, points[p + 1] ?? 0, points[p + 2] ?? 0);
    }
    ranges.push({ start, count: square.length, min, max });
    start += square.length;
  }
  const vertices = mesh.getTotalVertices();
  mesh.setIndices(sorted, vertices);

  const blocks = ranges.map((range, i) => {
    const block = twin(mesh, `${mesh.name}-${i}`);
    block.parent = mesh.parent;
    block.subMeshes = [];
    new SubMesh(0, 0, vertices, range.start, range.count, block);
    block.buildBoundingInfo(range.min, range.max, block.computeWorldMatrix(true));
    block.subMeshes[0]?.setBoundingInfo(block.getBoundingInfo());
    block.isPickable = false;
    return block;
  });
  mesh.dispose();
  return blocks;
}

/** Whether walls and floors surely hide all of a room from the viewer. */
export function isWalledOff(id: FinishedRoomId, eye: Vector3): boolean {
  const zone = zoneAt(eye.x, eye.y, eye.z);
  switch (zone) {
    case undefined:
    case 'outside':
    case 'booth':
      return false;
    case 'lobby': // its door may stand open
      return false;
    case 'generator':
      return id === 'booth' || id === 'control' || id === 'upper' || id === 'office';
    case 'kitchen':
    case 'dormitory':
      return id === 'booth' || id === 'control' || id === 'upper';
    case 'office':
      return id === 'booth' || id === 'control' || id === 'upper' || id === 'generator';
    case 'tunnel':
    case 'basement':
      return id === 'booth' || id === 'upper' || id === 'office';
    default:
      return id !== 'control' && id !== 'upper';
  }
}

/** Whether a block on the other storey is out of sight of every stairwell. */
export function isOnOtherStorey(id: FinishedRoomId, eye: Vector3, block: AbstractMesh): boolean {
  if (id !== 'control' && id !== 'upper') return false;
  if (zoneAt(eye.x, Math.min(eye.y, 5.9), eye.z) === undefined) return false; // through windows
  if (eye.y > 2.6 && eye.y < 4.3) return false; // on the stairs
  if (eye.y > 3 === (id === 'upper')) return false;
  const { minimumWorld: min, maximumWorld: max } = block.getBoundingInfo().boundingBox;
  return !STAIR_OPENINGS.some(
    (open) =>
      max.x > open.minX - THROUGH_STAIRS &&
      min.x < open.maxX + THROUGH_STAIRS &&
      max.z > open.minZ - THROUGH_STAIRS &&
      min.z < open.maxZ + THROUGH_STAIRS,
  );
}
