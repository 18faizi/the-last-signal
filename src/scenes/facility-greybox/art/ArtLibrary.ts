import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import '@babylonjs/core/Meshes/instancedMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import { MeshoptCompression } from '@babylonjs/core/Meshes/Compression/meshoptCompression';
import type { Material } from '@babylonjs/core/Materials/material';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { Scene } from '@babylonjs/core/scene';
import '@babylonjs/loaders/glTF/glTFFileLoader';
import '@babylonjs/loaders/glTF/2.0/glTFLoader';
import '@babylonjs/loaders/glTF/2.0/Extensions/EXT_meshopt_compression';
import '@babylonjs/loaders/glTF/2.0/Extensions/EXT_texture_webp';
import '@babylonjs/loaders/glTF/2.0/Extensions/KHR_mesh_quantization';
import '@babylonjs/loaders/glTF/2.0/Extensions/KHR_materials_emissive_strength';
import type { GraphicsTier } from '../../../core/engine/graphicsTier';
import { twin } from './twin';
import type { LightZone } from './StationLights';

/** Meshes whose material has been cloned for them alone. */
const OWN_MATERIAL = new WeakSet<AbstractMesh>();

/** Assets live in `public/art`; the decoder is served locally, not from a CDN. */
export const ART_ROOT = `${import.meta.env.BASE_URL}art/`;

/** The simple tier uses a light copy of the art: colour maps only, smaller. */
export function artRootFor(tier: GraphicsTier): string {
  return tier.pbr ? ART_ROOT : `${ART_ROOT}lite/`;
}

/** Unpacking everything at once can exhaust a phone's memory. */
const PARALLEL_LOADS = 6;

interface TemplatePart {
  readonly pivot: Vector3;
  readonly meshes: readonly Mesh[];
}

type Template = ReadonlyMap<string, TemplatePart>;

export interface PlacementOptions {
  readonly position?: Vector3;
  readonly yaw?: number;
  readonly pitch?: number;
  readonly roll?: number;
  readonly scale?: number | Vector3;
  readonly parent?: TransformNode;
  readonly zone: LightZone;
  /** Parts that move or change colour on their own; the rest are instanced. */
  readonly live?: readonly string[];
  /** Hide beyond this distance (metres). */
  readonly drawDistance?: number;
  readonly pickable?: boolean;
}

/** One copy of a model in the world, with its named moving parts. */
export class PlacedArt {
  constructor(
    readonly root: TransformNode,
    private readonly parts: ReadonlyMap<string, TransformNode>,
    readonly meshes: readonly AbstractMesh[],
  ) {}

  part(name: string): TransformNode | undefined {
    return this.parts.get(name);
  }

  /** Materials of a live part, cloned so this copy can change on its own. */
  materials(name: string): readonly Material[] {
    const node = this.parts.get(name);
    if (node === undefined) return [];
    const result: Material[] = [];
    for (const mesh of node.getChildMeshes(true)) {
      if (mesh.material === null) continue;
      if (!OWN_MATERIAL.has(mesh)) {
        mesh.material = mesh.material.clone(`${mesh.material.name}-own`);
        OWN_MATERIAL.add(mesh);
      }
      if (mesh.material !== null) result.push(mesh.material);
    }
    return result;
  }
}

/**
 * Loads the model files and places copies of them. Models face +Z, are in
 * metres and are split into named parts whose pivots are kept, so a lever
 * can turn around its own axle.
 */
export class ArtLibrary {
  private readonly templates = new Map<string, Template>();
  private readonly rooms = new Map<string, Template>();
  private readonly sources = new Map<string, Mesh>();
  private readonly materials = new Map<string, Material>();

  constructor(
    private readonly scene: Scene,
    private readonly tier: GraphicsTier,
  ) {
    if (!tier.pbr) scene.ambientColor.setAll(1); // scaled by each material's own
    MeshoptCompression.Configuration.decoder.url = `${ART_ROOT}meshopt_decoder.js`;
  }

  async load(names: readonly string[], onProgress?: (done: number) => void): Promise<void> {
    let finished = 0;
    const queue = [...names];
    const loadNext = async (): Promise<void> => {
      for (let name = queue.shift(); name !== undefined; name = queue.shift()) {
        this.templates.set(name, await this.loadTemplate(`models/${name}.glb`));
        onProgress?.(++finished / names.length);
      }
    };
    await Promise.all(Array.from({ length: PARALLEL_LOADS }, loadNext));
  }

  async loadRoom(id: string): Promise<void> {
    this.rooms.set(id, await this.loadTemplate(`rooms/${id}/room.glb`));
  }

  /** Shows a finished room where it was modelled; there is only ever one. */
  placeRoom(id: string): PlacedArt {
    const template = this.rooms.get(id);
    if (template === undefined) throw new Error(`Room not loaded: ${id}`);
    const root = new TransformNode(`room-${id}`, this.scene);
    const parts = new Map<string, TransformNode>();
    const meshes: AbstractMesh[] = [];
    for (const [name, part] of template) {
      const node = new TransformNode(`room-${id}-${name}`, this.scene);
      node.parent = root;
      node.position.copyFrom(part.pivot);
      parts.set(name, node);
      for (const mesh of part.meshes) {
        mesh.name = `room-${id}-${name}`;
        mesh.parent = node;
        mesh.setEnabled(true);
        meshes.push(mesh);
      }
    }
    return new PlacedArt(root, parts, meshes);
  }

  place(name: string, options: PlacementOptions): PlacedArt {
    const template = this.templates.get(name);
    if (template === undefined) throw new Error(`Model not loaded: ${name}`);
    const root = new TransformNode(`art-${name}`, this.scene);
    if (options.parent) root.parent = options.parent;
    if (options.position) root.position.copyFrom(options.position);
    root.rotation.set(options.pitch ?? 0, options.yaw ?? 0, options.roll ?? 0);
    if (typeof options.scale === 'number') root.scaling.setAll(options.scale);
    else if (options.scale) root.scaling.copyFrom(options.scale);

    const parts = new Map<string, TransformNode>();
    const meshes: AbstractMesh[] = [];
    const live = new Set(options.live);
    for (const [partName, part] of template) {
      const node = new TransformNode(`art-${name}-${partName}`, this.scene);
      node.parent = root;
      node.position.copyFrom(part.pivot);
      parts.set(partName, node);
      part.meshes.forEach((source, index) => {
        const key = `${name}/${partName}/${index}/${options.zone.id}`;
        let mesh: AbstractMesh;
        if (live.has(partName)) {
          const clone = twin(source, `art-${name}-${partName}-${index}`);
          clone.setEnabled(true);
          clone.isVisible = true;
          clone.material = this.materialFor(source.material, options.zone);
          options.zone.add(clone);
          mesh = clone;
        } else {
          mesh = this.sourceFor(key, source, options.zone).createInstance(`art-${key}`);
        }
        mesh.setEnabled(true); // copies inherit the hidden source's state
        mesh.parent = node;
        mesh.isPickable = options.pickable ?? false;
        meshes.push(mesh);
      });
    }
    return new PlacedArt(root, parts, meshes);
  }

  /** Whether a mesh is one of the hidden originals the copies are made from. */
  owns(mesh: AbstractMesh): boolean {
    for (const template of [...this.templates.values(), ...this.rooms.values()]) {
      for (const part of template.values()) if (part.meshes.includes(mesh as Mesh)) return true;
    }
    return false;
  }

  dispose(): void {
    for (const template of [...this.templates.values(), ...this.rooms.values()]) {
      for (const part of template.values()) {
        for (const mesh of part.meshes) mesh.dispose(false, true);
      }
    }
    this.templates.clear();
    this.rooms.clear();
    this.sources.clear();
    this.materials.clear();
  }

  /**
   * Instances share their source's lights, so each lighting zone gets its own
   * hidden source of a model.
   */
  private sourceFor(key: string, template: Mesh, zone: LightZone): Mesh {
    let source = this.sources.get(key);
    if (source === undefined) {
      source = twin(template, `src-${key}`);
      source.setEnabled(false);
      source.material = this.materialFor(template.material, zone);
      zone.add(source);
      this.sources.set(key, source);
    }
    return source;
  }

  private materialFor(material: Material | null, zone: LightZone): Material | null {
    if (material === null) return null;
    const key = `${material.uniqueId}/${zone.indoor}`;
    let result = this.materials.get(key);
    if (result === undefined) {
      result = this.convert(material, zone);
      this.materials.set(key, result);
    }
    return result;
  }

  private convert(material: Material, zone: LightZone): Material {
    if (!(material instanceof PBRMaterial)) return material;
    if (!this.tier.pbr) {
      const simple = new StandardMaterial(`${material.name}-simple`, this.scene);
      simple.diffuseTexture = material.albedoTexture;
      simple.diffuseColor = material.albedoColor.clone();
      simple.emissiveColor = material.emissiveColor.clone();
      simple.emissiveTexture = material.emissiveTexture;
      // Stands in for the reflected light that keeps metal from going black.
      simple.ambientColor.setAll(0.13);
      simple.specularColor.setAll(0.04);
      simple.alpha = material.alpha;
      // Thin sheet parts, such as wheel discs, are drawn from behind too.
      simple.backFaceCulling = material.backFaceCulling;
      simple.twoSidedLighting = material.twoSidedLighting;
      simple.maxSimultaneousLights = this.tier.maxLightsPerSurface;
      return simple;
    }
    const copy = material.clone(`${material.name}-${zone.indoor ? 'in' : 'out'}`);
    copy.reflectionTexture = zone.environment;
    copy.environmentIntensity = zone.environmentIntensity;
    copy.maxSimultaneousLights = this.tier.maxLightsPerSurface;
    return copy;
  }

  private async loadTemplate(file: string): Promise<Template> {
    const container = await LoadAssetContainerAsync(`${artRootFor(this.tier)}${file}`, this.scene, {
      // Repeated parts (breakers, lamps) each need geometry of their own.
      pluginOptions: {
        gltf: {
          createInstances: false,
          // The simple materials on phones expect colours as stored; without
          // this they come out decoded, dark and red.
          useSRGBBuffers: this.tier.pbr,
        },
      },
    });
    const parts = new Map<string, { pivot: Vector3; meshes: Mesh[] }>();
    for (const node of container.transformNodes) node.computeWorldMatrix(true);
    for (const abstract of container.meshes) {
      const mesh = abstract as Mesh;
      if (mesh.getTotalVertices() === 0) continue;
      const primitive = /_primitive\d+$/.test(mesh.name) && mesh.parent !== null;
      const owner = primitive ? (mesh.parent as TransformNode) : mesh;
      const partName = owner.name;
      let part = parts.get(partName);
      if (part === undefined) {
        part = { pivot: owner.computeWorldMatrix(true).getTranslation(), meshes: [] };
        parts.set(partName, part);
      }
      const world = mesh.computeWorldMatrix(true).clone();
      const local = world.multiply(Matrix.Translation(-part.pivot.x, -part.pivot.y, -part.pivot.z));
      mesh.parent = null;
      mesh.rotationQuaternion = null;
      mesh.position.setAll(0);
      mesh.rotation.setAll(0);
      mesh.scaling.setAll(1);
      // Meshes in one file can share an index list, and mirroring edits it.
      const indices = mesh.getIndices(true);
      if (indices !== null) mesh.setIndices(indices.slice());
      mesh.bakeTransformIntoVertices(local);
      // The loader took the size from the file, where it is packed into -1..1;
      // left as is, pieces vanish while still in view.
      if (mesh.geometry !== null) mesh.geometry.useBoundingInfoFromGeometry = false;
      // The loader's mesh holds a point object for every vertex; a twin does not.
      const template = twin(mesh, mesh.name);
      template.refreshBoundingInfo({ updatePositionsArray: false });
      template.isPickable = false;
      part.meshes.push(template);
    }
    container.addAllToScene();
    for (const mesh of [...container.meshes]) mesh.dispose(true);
    for (const node of [...container.transformNodes]) node.dispose(true);
    for (const { meshes } of parts.values()) {
      for (const mesh of meshes) mesh.setEnabled(false); // templates only
    }
    return parts;
  }
}
