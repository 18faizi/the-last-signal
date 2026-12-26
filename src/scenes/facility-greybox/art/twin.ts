import { Mesh } from '@babylonjs/core/Meshes/mesh';

/**
 * Another mesh with the same shape. Unlike `clone`, which works out one point
 * object for every vertex again, it costs next to no memory: with hundreds of
 * copies the difference is what a phone's browser has in all.
 */
export function twin(source: Mesh, name: string): Mesh {
  const copy = new Mesh(name, source.getScene());
  source.geometry?.applyToMesh(copy);
  copy.position.copyFrom(source.position);
  copy.rotation.copyFrom(source.rotation);
  copy.rotationQuaternion = source.rotationQuaternion?.clone() ?? null;
  copy.scaling.copyFrom(source.scaling);
  copy.material = source.material;
  copy.receiveShadows = source.receiveShadows;
  copy.sideOrientation = source.sideOrientation;
  return copy;
}
