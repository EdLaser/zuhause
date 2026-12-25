import {
  DEFAULT_CEILING_HEIGHT,
  footprint,
  furnitureLook,
  roomLook,
  wallPanels,
  type Plan,
  type Point,
  type StyleId,
} from "@zuhause/core";
import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  RepeatWrapping,
  Scene,
  ShapeUtils,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type Camera,
  type Material,
  type Object3D,
  type Texture,
} from "three";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import type { Vec3 } from "./camera.ts";
import { furnitureParts } from "./furniture-parts.ts";
import { FLOORS, FURNITURE_FINISHES, WALLS, type Finish, type Pattern } from "./materials.ts";
import { roomPlane } from "./planes.ts";

/** The scene is in metres (plan millimetres / 1000): x to the right, y up, z down the plan. */
const M = 1 / 1000;
/** Height walls are cut at to see into the rooms, like the section plane of a floor plan. */
export const CUT_HEIGHT = 1000;

export interface Hit {
  kind: "furniture" | "room";
  id: string;
}

// --- patterns -------------------------------------------------------------------------------

/** Small deterministic random numbers, so a floor looks the same on every visit. */
function random(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** `base` made lighter (amount > 0) or darker (amount < 0), as a CSS colour. */
function shade(base: Color, amount: number): string {
  const c = base.clone().lerp(new Color(amount > 0 ? "#ffffff" : "#000000"), Math.abs(amount));
  return `#${c.getHexString()}`;
}

/** A repeating pattern in `base`, drawn so that one tile covers `metres` of surface. */
function patternTexture(pattern: Pattern, base: Color): Texture {
  const size = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const rand = random(7);
  ctx.fillStyle = shade(base, 0);
  ctx.fillRect(0, 0, size, size);
  let metres = 1;
  let rotation = 0;

  /** One board, lengthways along x or y, with a few grain lines and a joint around it. */
  const board = (x: number, y: number, w: number, h: number) => {
    const across = w >= h ? h : w;
    const tone = (rand() - 0.5) * 0.14;
    const lines = Array.from({ length: 5 }, () => [rand() * across, rand()] as const);
    // Boards running over the edge continue on the other side, so tiles join up.
    for (const dx of [0, -size])
      for (const dy of [0, -size]) {
        ctx.fillStyle = shade(base, tone);
        ctx.fillRect(x + dx, y + dy, w, h);
        ctx.fillStyle = shade(base, tone - 0.06);
        for (const [at, strength] of lines) {
          ctx.globalAlpha = 0.3 + strength * 0.5;
          if (w >= h) ctx.fillRect(x + dx, y + dy + at, w, 1.5);
          else ctx.fillRect(x + dx + at, y + dy, 1.5, h);
        }
        ctx.globalAlpha = 1;
        ctx.strokeStyle = shade(base, -0.3);
        ctx.lineWidth = 2;
        ctx.strokeRect(x + dx, y + dy, w, h);
      }
  };

  switch (pattern) {
    case "planks": {
      metres = 2.4;
      const rows = 12;
      const h = size / rows;
      for (let r = 0; r < rows; r++) {
        const start = rand() * size;
        board(start, r * h, size / 2, h);
        board((start + size / 2) % size, r * h, size / 2, h);
      }
      break;
    }
    case "herringbone": {
      // Boards five times as long as wide; the pattern repeats every ten board widths.
      metres = 1;
      rotation = Math.PI / 4;
      const n = 5;
      const cell = size / (2 * n);
      for (let i = 0; i < 2 * n; i++) {
        board(i * cell, i * cell, n * cell, cell);
        board(i * cell, ((i + 1) % (2 * n)) * cell, cell, n * cell);
      }
      break;
    }
    case "tiles": {
      metres = 1.2;
      const t = size / 2;
      for (const x of [0, 1])
        for (const y of [0, 1]) {
          ctx.fillStyle = shade(base, (rand() - 0.5) * 0.05);
          ctx.fillRect(x * t, y * t, t, t);
          ctx.strokeStyle = shade(base, -0.25);
          ctx.lineWidth = 5;
          ctx.strokeRect(x * t, y * t, t, t);
        }
      break;
    }
    case "grain": {
      metres = 1.2;
      for (let i = 0; i < 90; i++) {
        ctx.globalAlpha = 0.15 + rand() * 0.35;
        ctx.fillStyle = shade(base, rand() > 0.5 ? 0.12 : -0.16);
        ctx.fillRect(0, rand() * size, size, 1 + rand() * 7);
      }
      ctx.globalAlpha = 1;
      break;
    }
    case "speckle": {
      metres = 2.5;
      for (let i = 0; i < 9000; i++) {
        ctx.globalAlpha = 0.1 + rand() * 0.3;
        ctx.fillStyle = shade(base, rand() > 0.5 ? 0.25 : -0.25);
        const s = 1 + rand() * 4;
        ctx.fillRect(rand() * size, rand() * size, s, s);
      }
      ctx.globalAlpha = 1;
      break;
    }
    case "weave": {
      metres = 0.4;
      const step = size / 64;
      for (let x = 0; x < 64; x++)
        for (let y = 0; y < 64; y++) {
          ctx.fillStyle = shade(base, ((x + y) % 2 ? 0.05 : -0.05) + (rand() - 0.5) * 0.08);
          ctx.fillRect(x * step, y * step, step, step);
        }
      break;
    }
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  // Texture coordinates are in metres everywhere, so patterns keep their real size.
  texture.repeat.setScalar(1 / metres);
  texture.rotation = rotation;
  return texture;
}

// --- geometry ---------------------------------------------------------------------------------

/** A flat horizontal polygon facing up, with texture coordinates in metres. */
function floorGeometry(outline: readonly Point[], y = 0): BufferGeometry {
  const points = outline.map((p) => new Vector2(p.x * M, p.y * M));
  const triangles = ShapeUtils.triangulateShape(points, []).flatMap(([i, j, k]) => {
    const [a, b, c] = [points[i!]!, points[j!]!, points[k!]!];
    // Counter-clockwise seen from above, where the plan's y axis points towards the viewer.
    const turn = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    return turn < 0 ? [i!, j!, k!] : [i!, k!, j!];
  });
  const g = new BufferGeometry();
  g.setAttribute(
    "position",
    new Float32BufferAttribute(
      points.flatMap((p) => [p.x, y, p.y]),
      3,
    ),
  );
  g.setAttribute(
    "normal",
    new Float32BufferAttribute(
      points.flatMap(() => [0, 1, 0]),
      3,
    ),
  );
  g.setAttribute(
    "uv",
    new Float32BufferAttribute(
      points.flatMap((p) => [p.x, p.y]),
      2,
    ),
  );
  g.setIndex(triangles);
  return g;
}

/** A box whose texture coordinates are in metres, so patterns are not stretched. */
function boxGeometry(w: number, h: number, d: number): BoxGeometry {
  const g = new BoxGeometry(w, h, d);
  const uv = g.getAttribute("uv");
  // Four vertices per face, in the order +x, −x, +y, −y, +z, −z.
  const faces = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ] as const;
  for (let i = 0; i < uv.count; i++) {
    const [u, v] = faces[Math.floor(i / 4)]!;
    uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
  }
  return g;
}

/** The twelve edges of a box from `min` to `max`, as pairs of points. */
function boxEdges(min: Vector3, max: Vector3, matrix: Matrix4): number[] {
  const corner = (i: number) =>
    new Vector3(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).applyMatrix4(
      matrix,
    );
  const out: number[] = [];
  for (let i = 0; i < 8; i++)
    for (const bit of [1, 2, 4])
      if (!(i & bit)) out.push(...corner(i).toArray(), ...corner(i | bit).toArray());
  return out;
}

// --- the scene ----------------------------------------------------------------------------------

export interface PlanSceneOptions {
  style: StyleId;
  /** Walls cut at `CUT_HEIGHT` instead of reaching the ceiling. */
  cutWalls: boolean;
  /** Pieces that do not fit: hatched and heavily outlined, as on the 2D plan. */
  invalid: ReadonlySet<string>;
  selected?: Hit;
  /** Resolves a CSS custom property to its value. */
  cssColor: (property: string) => string;
}

export interface PlanScene {
  scene: Scene;
  /** Shows only the walls that face the camera, so one always looks into the rooms. */
  faceCamera: (camera: Camera) => void;
  /** What can be picked with a ray, walls in front included. */
  targets: () => Object3D[];
  dispose: () => void;
}

/** The plan as a three.js scene in one style. Rebuilt from scratch when the plan changes. */
export function buildPlanScene(plan: Plan, options: PlanSceneOptions): PlanScene {
  const { style, selected, cssColor } = options;
  // The drawing style is flat colour, as on the 2D plan; the others are lit.
  const lit = style !== "drawing";
  const scene = new Scene();
  const materials = new Set<Material>();
  const textures = new Map<string, Texture>();
  const keep = <T extends Material>(m: T) => {
    materials.add(m);
    return m;
  };

  const ink = cssColor("--ink");
  scene.background = new Color(cssColor("--ground"));

  const textureOf = (finish: Finish) => {
    if (!finish.pattern) return undefined;
    const key = `${finish.pattern}:${finish.color}`;
    let texture = textures.get(key);
    if (!texture) {
      texture = patternTexture(finish.pattern, new Color(cssColor(finish.color)));
      textures.set(key, texture);
    }
    return texture;
  };
  /** `tone` darkens unlit faces: height is drawn by face tone there, not by light. */
  const surface = (finish: Finish, tone = 1, color = cssColor(finish.color)) => {
    const map = textureOf(finish);
    const tint = map ? new Color(1, 1, 1) : new Color(color);
    // Faces sit a hair behind their ink edges, so the lines never flicker.
    const offset = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
    return keep(
      lit
        ? new MeshStandardMaterial({
            color: tint,
            roughness: finish.roughness,
            ...(map && { map }),
            ...offset,
          })
        : new MeshBasicMaterial({
            color: tint.multiplyScalar(tone),
            ...(map && { map }),
            ...offset,
          }),
    );
  };
  const line = (positions: number[], width: number) => {
    const geometry = new LineSegmentsGeometry();
    geometry.setPositions(positions);
    return new LineSegments2(geometry, keep(new LineMaterial({ color: ink, linewidth: width })));
  };

  // --- floors ---
  const pickable: Object3D[] = [];
  plan.rooms.forEach((room, index) => {
    const look = roomLook(style, room);
    const plane = look.floor === "plane";
    const finish = FLOORS[look.floor];
    // Room planes keep their exact colour from the 2D plan in every style.
    const material = plane
      ? keep(
          new MeshBasicMaterial({
            // Planes are given as `var(--name)`.
            color: cssColor(roomPlane(index).fill.slice(4, -1)),
            // Behind the wall standing on its edge, so no floor shows through along the seam.
            polygonOffset: true,
            polygonOffsetFactor: 2,
            polygonOffsetUnits: 4,
          }),
        )
      : surface(finish);
    const floor = new Mesh(floorGeometry(room.outline), material);
    floor.receiveShadow = true;
    floor.userData = { kind: "room", id: room.id } satisfies Hit;
    scene.add(floor);
    pickable.push(floor);

    const chosen = selected?.kind === "room" && selected.id === room.id;
    scene.add(
      line(
        room.outline.flatMap((a, i) => {
          const b = room.outline[(i + 1) % room.outline.length]!;
          return [a.x * M, 0.004, a.y * M, b.x * M, 0.004, b.y * M];
        }),
        chosen ? 4 : 1,
      ),
    );
  });

  // --- walls ---
  const height = (plan.ceilingHeight ?? DEFAULT_CEILING_HEIGHT) * M;
  const wallHeight = options.cutWalls ? Math.min(CUT_HEIGHT * M, height) : height;
  // Pushed further back than the wall's face in front of it, so the face always wins.
  const section = keep(
    new MeshBasicMaterial({
      color: ink,
      polygonOffset: true,
      polygonOffsetFactor: 2,
      polygonOffsetUnits: 4,
    }),
  );
  const walls: { group: Group; at: Vector3; inward: Vector3 }[] = [];
  const wallMaterials = plan.rooms.map((room) => surface(WALLS[roomLook(style, room).wall]));
  for (const panel of wallPanels(plan.rooms.map((r) => r.outline))) {
    const room = plan.rooms[panel.room]!;
    const a = new Vector3(panel.a.x * M, 0, panel.a.y * M);
    const b = new Vector3(panel.b.x * M, 0, panel.b.y * M);
    const along = b.clone().sub(a);
    const length = along.length();
    along.normalize();
    const inward = new Vector3(panel.inward.x, 0, panel.inward.y);
    const thickness = panel.thickness * M;

    const group = new Group();
    // The face is a plane whose own x axis runs along the wall and whose z axis points inward.
    const right = new Vector3(0, 1, 0).cross(inward);
    const middle = a.clone().add(b).multiplyScalar(0.5);
    const frame = new Matrix4().makeBasis(right, new Vector3(0, 1, 0), inward).setPosition(middle);

    const face = new Mesh(boxGeometry(length, wallHeight, 0.002), wallMaterials[panel.room]!);
    face.position.set(0, wallHeight / 2, -0.001);
    face.receiveShadow = true;
    face.userData = { kind: "room", id: room.id } satisfies Hit;

    const forward = along.dot(right) > 0;
    const before = (forward ? panel.extend.a : panel.extend.b) * M;
    const after = (forward ? panel.extend.b : panel.extend.a) * M;
    const body = new Mesh(new BoxGeometry(length + before + after, wallHeight, thickness), section);
    body.position.set((after - before) / 2, wallHeight / 2, -0.003 - thickness / 2);

    const edges = line(
      boxEdges(
        new Vector3(-length / 2, 0, 0),
        new Vector3(length / 2, wallHeight, 0),
        new Matrix4(),
      ),
      1,
    );
    group.add(face, body, edges);
    group.applyMatrix4(frame);
    scene.add(group);
    walls.push({ group, at: middle, inward });

    // The wall's footprint stays on the floor when the wall itself is hidden.
    const foot = new Mesh(
      floorGeometry(
        [
          [-length / 2 - before, 0],
          [length / 2 + after, 0],
          [length / 2 + after, -thickness],
          [-length / 2 - before, -thickness],
        ].map(([x, z]) => {
          const p = new Vector3(x, 0, z).applyMatrix4(frame);
          return { x: p.x / M, y: p.z / M };
        }),
        -0.002,
      ),
      section,
    );
    scene.add(foot);
  }

  // --- furniture ---
  const edges: number[] = [];
  const heavy: number[] = [];
  const byFinish = new Map<Finish, Material[]>();
  const materialsOf = (finish: Finish) => {
    let list = byFinish.get(finish);
    if (!list) {
      const [side, top, front] = [surface(finish, 0.62), surface(finish), surface(finish, 0.8)];
      list = [side, side, top, side, front, front];
      byFinish.set(finish, list);
    }
    return list;
  };
  let hatch: Material | undefined;
  for (const item of plan.furniture) {
    const look = furnitureLook(style, item);
    const group = new Group();
    group.position.set(item.position.x * M, 0, item.position.y * M);
    // The plan turns clockwise seen from above, three.js the other way round.
    group.rotation.y = (-item.rotation * Math.PI) / 180;
    group.updateMatrix();
    for (const part of furnitureParts(item)) {
      const [w, h, d] = part.size.map((v) => v * M) as Vec3;
      const [x, y, z] = part.min.map((v) => v * M) as Vec3;
      const mesh = new Mesh(boxGeometry(w, h, d), materialsOf(FURNITURE_FINISHES[look[part.role]]));
      mesh.position.set(x + w / 2, y + h / 2, z + d / 2);
      mesh.castShadow = mesh.receiveShadow = true;
      group.add(mesh);
      edges.push(...boxEdges(new Vector3(x, y, z), new Vector3(x + w, y + h, z + d), group.matrix));
    }

    const { width, depth, height: tall } = item.dimensions;
    const size = new Vector3(width, tall, depth).multiplyScalar(M);
    const bounds: Mesh = new Mesh(
      boxGeometry(size.x + 0.01, size.y + 0.005, size.z + 0.01),
      section,
    );
    bounds.position.y = size.y / 2;
    bounds.userData = { kind: "furniture", id: item.id } satisfies Hit;
    const invalid = options.invalid.has(item.id);
    if (invalid) {
      hatch ??= keep(hatchMaterial(ink, textures));
      bounds.material = hatch;
    } else {
      // Not drawn, only there to be picked: a gap under a table still belongs to the table.
      bounds.visible = false;
    }
    group.add(bounds);
    pickable.push(bounds);
    if (invalid || (selected?.kind === "furniture" && selected.id === item.id))
      heavy.push(
        ...boxEdges(
          new Vector3(-size.x / 2, 0.004, -size.z / 2),
          new Vector3(size.x / 2, size.y, size.z / 2),
          group.matrix,
        ),
      );
    scene.add(group);
  }
  if (edges.length) scene.add(line(edges, 1));
  if (heavy.length) scene.add(line(heavy, 3));

  // --- light ---
  if (lit && plan.rooms.length) {
    scene.add(new HemisphereLight("#ffffff", "#f1eee8", 2.5));
    const sun = new DirectionalLight("#fff6e8", 0.95);
    const points = [...plan.rooms.flatMap((r) => r.outline), ...plan.furniture.flatMap(footprint)];
    const xs = points.map((p) => p.x * M);
    const zs = points.map((p) => p.y * M);
    const [x0, x1] = [Math.min(...xs), Math.max(...xs)];
    const [z0, z1] = [Math.min(...zs), Math.max(...zs)];
    const radius = Math.hypot(x1 - x0, z1 - z0) / 2 + 1;
    sun.target.position.set((x0 + x1) / 2, 0, (z0 + z1) / 2);
    sun.position
      .copy(sun.target.position)
      .add(new Vector3(-0.45, 1, 0.3).normalize().multiplyScalar(radius + height + 2));
    // Only furniture casts shadows: walls would leave whole rooms in the dark.
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(2048);
    sun.shadow.normalBias = 0.02;
    Object.assign(sun.shadow.camera, {
      left: -radius,
      right: radius,
      top: radius,
      bottom: -radius,
      near: 0.1,
      far: 2 * radius + 2 * height + 4,
    });
    scene.add(sun, sun.target);
  }
  scene.updateMatrixWorld(true);

  const toCamera = new Vector3();
  return {
    scene,
    faceCamera(camera) {
      for (const { group, at, inward } of walls)
        group.visible = toCamera.copy(camera.position).sub(at).dot(inward) > 0;
    },
    targets: () => [
      ...pickable,
      ...walls.filter((w) => w.group.visible).map((w) => w.group.children[0]!),
    ],
    dispose() {
      scene.traverse((o) => {
        if (o instanceof Mesh) (o.geometry as BufferGeometry).dispose();
        if (o instanceof DirectionalLight) o.dispose();
      });
      for (const m of materials) m.dispose();
      for (const t of textures.values()) t.dispose();
    },
  };
}

/** Ink lines at 45° on nothing: laid over a piece that does not fit. */
function hatchMaterial(ink: string, textures: Map<string, Texture>): Material {
  const size = 64;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 9;
  ctx.beginPath();
  for (const o of [-size, 0, size]) {
    ctx.moveTo(o - 8, size + 8);
    ctx.lineTo(o + size + 8, -8);
  }
  ctx.stroke();
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.repeat.setScalar(1 / 0.12);
  textures.set("hatch", texture);
  return new MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
}
