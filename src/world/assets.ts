/**
 * Composite low-poly medieval 3D asset builders (PS1/PS2 aesthetic)
 * modeled faithfully after the three attached reference sheets:
 * 1. Expedition Party Character Lineup (Scout, Courier, Advisor, Guard, Traveler)
 * 2. Medieval Settlement Modular Asset Sheet (walls, gatehouse, towers, cottages, barns, scaffolds)
 * 3. Logistics & Waystation Asset Sheet (carts, crates, beacons, runestones, faceted trees, rocks)
 */

import * as THREE from 'three';
import type { ProceduralTextureSet } from './textures';
import type { SilhouetteVariant, SpeciesId, UndeadForm } from '../sim/types';

export interface MaterialPalette {
  stone: THREE.MeshStandardMaterial;
  stoneDark: THREE.MeshStandardMaterial;
  timberPlaster: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  woodDark: THREE.MeshStandardMaterial;
  thatch: THREE.MeshStandardMaterial;
  shingle: THREE.MeshStandardMaterial;
  iron: THREE.MeshStandardMaterial;
  goldBrass: THREE.MeshStandardMaterial;
  flame: THREE.MeshBasicMaterial;
  emberCore: THREE.MeshBasicMaterial;
  clothLinen: THREE.MeshStandardMaterial;
  clothMoss: THREE.MeshStandardMaterial;
  clothTaupe: THREE.MeshStandardMaterial;
  clothBrown: THREE.MeshStandardMaterial;
  clothBanner: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  fur: THREE.MeshStandardMaterial;
  shadowDisc: THREE.MeshBasicMaterial;
  smoke: THREE.MeshBasicMaterial;
  grain: THREE.MeshStandardMaterial;
  foliageA: THREE.MeshStandardMaterial;
  foliageB: THREE.MeshStandardMaterial;
  pine: THREE.MeshStandardMaterial;
  water: THREE.MeshStandardMaterial;
  wool: THREE.MeshStandardMaterial;
  pigSkin: THREE.MeshStandardMaterial;
  dispose: () => void;
}

export function createMaterialPalette(tex: ProceduralTextureSet): MaterialPalette {
  const stone = new THREE.MeshStandardMaterial({
    map: tex.stoneMap,
    bumpMap: tex.stoneBump,
    bumpScale: 0.14,
    roughness: 0.9,
    metalness: 0.04,
    color: 0xffffff,
  });
  const stoneDark = new THREE.MeshStandardMaterial({
    map: tex.stoneMap,
    bumpMap: tex.stoneBump,
    bumpScale: 0.16,
    roughness: 0.92,
    metalness: 0.06,
    color: 0xbcb7aa,
  });
  const timberPlaster = new THREE.MeshStandardMaterial({
    map: tex.timberPlasterMap,
    roughness: 0.88,
    metalness: 0.02,
    color: 0xffffff,
  });
  const wood = new THREE.MeshStandardMaterial({
    map: tex.woodMap,
    bumpMap: tex.woodBump,
    bumpScale: 0.09,
    roughness: 0.84,
    metalness: 0.04,
    color: 0xffffff,
  });
  const woodDark = new THREE.MeshStandardMaterial({
    map: tex.woodMap,
    bumpMap: tex.woodBump,
    bumpScale: 0.1,
    roughness: 0.86,
    metalness: 0.05,
    color: 0x927860,
  });
  const thatch = new THREE.MeshStandardMaterial({
    map: tex.thatchMap,
    roughness: 0.96,
    metalness: 0.0,
    color: 0xffffff,
  });
  const shingle = new THREE.MeshStandardMaterial({
    map: tex.shingleMap,
    roughness: 0.88,
    metalness: 0.02,
    color: 0xffffff,
  });
  const iron = new THREE.MeshStandardMaterial({
    color: 0x4b5056,
    roughness: 0.36,
    metalness: 0.82,
  });
  const goldBrass = new THREE.MeshStandardMaterial({
    color: 0xd9a042,
    roughness: 0.32,
    metalness: 0.78,
    emissive: 0x5c360c,
    emissiveIntensity: 0.35,
  });
  const flame = new THREE.MeshBasicMaterial({ color: 0xffa638 });
  const emberCore = new THREE.MeshBasicMaterial({ color: 0xfff0a6 });
  const clothLinen = new THREE.MeshStandardMaterial({ color: 0xc2b294, roughness: 0.92, metalness: 0 });
  const clothMoss = new THREE.MeshStandardMaterial({ color: 0x52643e, roughness: 0.9, metalness: 0 });
  const clothTaupe = new THREE.MeshStandardMaterial({ color: 0x867a64, roughness: 0.9, metalness: 0 });
  const clothBrown = new THREE.MeshStandardMaterial({ color: 0x6f4f36, roughness: 0.88, metalness: 0 });
  const clothBanner = new THREE.MeshStandardMaterial({ color: 0x9a4032, roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  const skin = new THREE.MeshStandardMaterial({ color: 0xd9b392, roughness: 0.78, metalness: 0 });
  const fur = new THREE.MeshStandardMaterial({ color: 0x9e8c72, roughness: 0.95, metalness: 0 });
  const shadowDisc = new THREE.MeshBasicMaterial({
    map: tex.shadowDiscMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.65,
  });
  const smoke = new THREE.MeshBasicMaterial({
    color: 0xc9cec6,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const grain = new THREE.MeshStandardMaterial({ color: 0xc5a866, roughness: 0.94, metalness: 0 });
  const foliageA = new THREE.MeshStandardMaterial({ color: 0x5f7443, roughness: 0.9, metalness: 0, flatShading: true });
  const foliageB = new THREE.MeshStandardMaterial({ color: 0x485c37, roughness: 0.92, metalness: 0, flatShading: true });
  const pine = new THREE.MeshStandardMaterial({ color: 0x3a4f36, roughness: 0.92, metalness: 0, flatShading: true });
  const water = new THREE.MeshStandardMaterial({
    color: 0x4c6f78,
    roughness: 0.24,
    metalness: 0.14,
    transparent: true,
    opacity: 0.8,
    side: THREE.DoubleSide,
  });
  const wool = new THREE.MeshStandardMaterial({ color: 0xe1dac9, roughness: 0.96, metalness: 0, flatShading: true });
  const pigSkin = new THREE.MeshStandardMaterial({ color: 0xd09e8d, roughness: 0.86, metalness: 0, flatShading: true });

  const all = [
    stone, stoneDark, timberPlaster, wood, woodDark, thatch, shingle, iron, goldBrass,
    flame, emberCore, clothLinen, clothMoss, clothTaupe, clothBrown, clothBanner,
    skin, fur, shadowDisc, smoke, grain, foliageA, foliageB, pine, water, wool, pigSkin,
  ];
  return {
    stone, stoneDark, timberPlaster, wood, woodDark, thatch, shingle, iron, goldBrass,
    flame, emberCore, clothLinen, clothMoss, clothTaupe, clothBrown, clothBanner,
    skin, fur, shadowDisc, smoke, grain, foliageA, foliageB, pine, water, wool, pigSkin,
    dispose: () => all.forEach((m) => m.dispose()),
  };
}

function addShadows(obj: THREE.Object3D): void {
  obj.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      const m = c as THREE.Mesh;
      if (m.material instanceof THREE.MeshStandardMaterial) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    }
  });
}

export function createContactShadow(radius: number, mat: THREE.Material): THREE.Mesh {
  const geo = new THREE.CircleGeometry(radius, 12);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.04;
  return mesh;
}

/** Modular crenellated stone wall segment */
export function buildCastleWall(length: number, height: number, mats: MaterialPalette, damaged = false): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(length, height, 1.8), mats.stone);
  base.position.y = height / 2;
  g.add(base);

  // Wooden wallwalk ledge
  const walk = new THREE.Mesh(new THREE.BoxGeometry(length, 0.25, 2.3), mats.woodDark);
  walk.position.set(0, height - 0.5, -0.3);
  g.add(walk);

  // Crenellations / merlons
  const merlonCount = Math.max(2, Math.floor(length / 2.2));
  for (let i = 0; i < merlonCount; i++) {
    if (damaged && i === Math.floor(merlonCount / 2)) continue;
    const m = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.95, 0.7), mats.stoneDark);
    m.position.set(-length / 2 + 1.1 + i * (length / merlonCount), height + 0.45, 0.55);
    g.add(m);
  }
  addShadows(g);
  return g;
}

/** Arched castle gatehouse with flanking pilasters */
export function buildGatehouse(mats: MaterialPalette): THREE.Group {
  const g = new THREE.Group();
  const pillarL = new THREE.Mesh(new THREE.BoxGeometry(3.2, 6.8, 3.6), mats.stone);
  pillarL.position.set(-3.2, 3.4, 0);
  const pillarR = new THREE.Mesh(new THREE.BoxGeometry(3.2, 6.8, 3.6), mats.stone);
  pillarR.position.set(3.2, 3.4, 0);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(9.72, 2.6, 3.84), mats.stone);
  lintel.position.set(0, 5.5, 0);
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(10.1, 0.45, 4.2), mats.woodDark);
  roofCap.position.set(0, 6.95, 0);
  // Open timber portcullis arch bar
  const archBeam = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.5, 0.45), mats.iron);
  archBeam.position.set(0, 4.0, 0.8);

  g.add(pillarL, pillarR, lintel, roofCap, archBeam);
  for (let i = -2; i <= 2; i++) {
    const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 0.8), mats.stoneDark);
    merlon.position.set(i * 2.0, 7.6, 1.4);
    g.add(merlon);
  }
  addShadows(g);
  return g;
}

/** Defensive square or round watchtower with overhanging timber gallery & shingle spire */
export function buildGuardTower(
  mats: MaterialPalette,
  height = 10.5,
  round = false,
  withBanner = false,
): THREE.Group {
  const g = new THREE.Group();
  if (round) {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(2.0, 2.35, height, 8), mats.stone);
    shaft.position.y = height / 2;
    const gallery = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.15, 2.2, 8), mats.wood);
    gallery.position.y = height + 0.6;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.2, 3.4, 8), mats.shingle);
    roof.position.y = height + 3.4;
    const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.4, 5), mats.iron);
    finial.position.y = height + 5.4;
    g.add(shaft, gallery, roof, finial);
  } else {
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(4.2, height, 4.2), mats.stone);
    shaft.position.y = height / 2;
    const collar = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.45, 4.7), mats.woodDark);
    collar.position.y = height - 0.3;
    const gallery = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.1, 4.8), mats.wood);
    gallery.position.y = height + 0.9;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.8, 3.2, 4), mats.shingle);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = height + 3.55;
    g.add(shaft, collar, gallery, roof);
  }

  // Timber stairs / accent plinth
  const plinth = new THREE.Mesh(
    round ? new THREE.CylinderGeometry(2.65, 2.8, 0.9, 8) : new THREE.BoxGeometry(4.8, 0.9, 4.8),
    mats.stoneDark,
  );
  plinth.position.y = 0.45;
  g.add(plinth);

  if (withBanner) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.2, 5), mats.woodDark);
    pole.position.set(0, height + 5.2, 0);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.85), mats.clothBanner);
    flag.position.set(0.95, height + 6.2, 0);
    flag.name = 'banner-flag';
    g.add(pole, flag);
  }

  addShadows(g);
  return g;
}

/** Timber-framed medieval cottage with thatched or shingle roof */
export function buildTimberCottage(mats: MaterialPalette, style: 'thatch' | 'shingle' = 'thatch'): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.75, 4.2), mats.stoneDark);
  base.position.y = 0.37;
  const body = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.8, 4.0), mats.timberPlaster);
  body.position.y = 2.1;

  // Pitched prism roof built with extruded triangle shape
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-2.55, 0);
  roofShape.lineTo(0, 2.45);
  roofShape.lineTo(2.55, 0);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 6.2, bevelEnabled: false });
  roofGeo.rotateY(Math.PI / 2);
  roofGeo.translate(-3.1, 3.45, 0);
  const roof = new THREE.Mesh(roofGeo, style === 'thatch' ? mats.thatch : mats.shingle);

  const door = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.85, 0.22), mats.woodDark);
  door.position.set(-0.6, 1.65, 2.02);

  const winFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.82, 0.14),
    mats.woodDark,
  );
  winFrame.position.set(1.25, 2.25, 2.02);
  const windowGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.58, 0.16),
    mats.goldBrass,
  );
  windowGlow.position.set(1.25, 2.25, 2.03);
  const winBarV = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.64, 0.19), mats.woodDark);
  winBarV.position.set(1.25, 2.25, 2.04);
  const winBarH = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.08, 0.19), mats.woodDark);
  winBarH.position.set(1.25, 2.25, 2.04);

  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.6, 0.75), mats.stone);
  chimney.position.set(1.75, 4.4, -0.8);

  g.add(base, body, roof, door, winFrame, windowGlow, winBarV, winBarH, chimney);
  g.add(createContactShadow(4.2, mats.shadowDisc));
  addShadows(g);
  return g;
}

/** Wooden barn + optional hay mound */
export function buildBarn(mats: MaterialPalette): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.55, 5.2), mats.stoneDark);
  base.position.y = 0.27;
  const body = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.6, 4.8), mats.wood);
  body.position.y = 2.3;

  const roofShape = new THREE.Shape();
  roofShape.moveTo(-3.0, 0);
  roofShape.lineTo(0, 2.6);
  roofShape.lineTo(3.0, 0);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: 7.6, bevelEnabled: false });
  roofGeo.rotateY(Math.PI / 2);
  roofGeo.translate(-3.8, 4.0, 0);
  const roof = new THREE.Mesh(roofGeo, mats.shingle);

  const doorL = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.6, 0.25), mats.woodDark);
  doorL.position.set(0, 1.8, 2.42);
  const leanTo = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.22, 4.0), mats.woodDark);
  leanTo.position.set(4.3, 2.4, 0);
  leanTo.rotation.z = -0.26;

  g.add(base, body, roof, doorL, leanTo);
  g.add(createContactShadow(5.4, mats.shadowDisc));
  addShadows(g);
  return g;
}

/** Wooden scaffolding & hoist crane */
export function buildScaffoldCrane(mats: MaterialPalette): THREE.Group {
  const g = new THREE.Group();
  const posts = [
    [-1.4, -1.0],
    [1.4, -1.0],
    [-1.4, 1.0],
    [1.4, 1.0],
  ];
  for (const [px, pz] of posts) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.6, 0.22), mats.woodDark);
    post.position.set(px, 2.3, pz);
    g.add(post);
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.2, 2.4), mats.wood);
  deck.position.y = 2.6;
  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.32, 6.2, 0.32), mats.woodDark);
  mast.position.set(2.3, 3.1, 0);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.24, 0.24), mats.woodDark);
  arm.position.set(3.4, 5.7, 0);
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 4), mats.clothLinen);
  rope.position.set(4.7, 4.5, 0);
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 0.85), mats.wood);
  crate.position.set(4.7, 3.1, 0);
  g.add(deck, mast, arm, rope, crate);
  addShadows(g);
  return g;
}

/** Timber & stone signal beacon tower with roaring fire & rising smoke puffs */
export function buildSignalBeacon(mats: MaterialPalette): {
  group: THREE.Group;
  flameGroup: THREE.Group;
  smokePuffs: THREE.Mesh[];
} {
  const g = new THREE.Group();
  const stoneBase = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.1, 2.8), mats.stone);
  stoneBase.position.y = 1.55;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.55, 0.2), mats.woodDark);
  door.position.set(0, 0.85, 1.42);

  for (const sx of [-1.0, 1.0]) {
    for (const sz of [-1.0, 1.0]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.8, 0.28), mats.woodDark);
      leg.position.set(sx, 4.9, sz);
      g.add(leg);
    }
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.28, 2.6), mats.wood);
  deck.position.y = 6.75;
  const rail = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.5, 2.7), mats.woodDark);
  rail.position.y = 7.05;
  const brazier = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.65, 0.85, 6), mats.iron);
  brazier.position.y = 7.55;

  const flameGroup = new THREE.Group();
  flameGroup.position.y = 8.05;
  const f1 = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2.1, 6), mats.flame);
  f1.position.y = 0.85;
  const f2 = new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.4, 5), mats.emberCore);
  f2.position.y = 0.65;
  flameGroup.add(f1, f2);

  const smokePuffs: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const p = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55 + i * 0.14, 0), mats.smoke);
    p.position.set(i * 0.35, 9.6 + i * 1.45, -i * 0.2);
    smokePuffs.push(p);
    g.add(p);
  }

  g.add(stoneBase, door, deck, rail, brazier, flameGroup);
  g.add(createContactShadow(2.4, mats.shadowDisc));
  addShadows(g);
  return { group: g, flameGroup, smokePuffs };
}

/** Carved waymarker runestone from Logistics & Waystation sheet */
export function buildWaymarkerStone(mats: MaterialPalette): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 0.35, 6), mats.stoneDark);
  base.position.y = 0.17;
  const slab = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.1, 0.45), mats.stone);
  slab.position.y = 1.2;
  slab.rotation.z = 0.04;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.65, 4), mats.stoneDark);
  cap.rotation.y = Math.PI / 4;
  cap.position.y = 2.52;
  g.add(base, slab, cap);
  g.add(createContactShadow(0.95, mats.shadowDisc));
  addShadows(g);
  return g;
}

/** Material piles: logs, stone blocks, haystack, crates/barrels */
export function buildMaterialPile(
  kind: 'timber' | 'stone' | 'hay' | 'crates',
  mats: MaterialPalette,
): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'timber') {
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 3 - row; i++) {
        const log = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 3.0, 6), mats.wood);
        log.rotation.z = Math.PI / 2;
        log.position.set(0, 0.24 + row * 0.42, (i - (2 - row) / 2) * 0.52);
        g.add(log);
      }
    }
  } else if (kind === 'stone') {
    const pos = [
      [-0.5, 0.35, -0.35],
      [0.45, 0.35, -0.3],
      [-0.1, 0.35, 0.45],
      [-0.2, 0.95, -0.1],
      [0.35, 0.9, 0.2],
    ];
    for (const [x, y, z] of pos) {
      const blk = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.62, 0.72), mats.stone);
      blk.position.set(x, y, z);
      g.add(blk);
    }
  } else if (kind === 'hay') {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(1.5, 2.1, 7), mats.thatch);
    cone.position.y = 1.05;
    g.add(cone);
  } else {
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.9), mats.wood);
    c1.position.set(-0.5, 0.45, 0);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.75), mats.woodDark);
    c2.position.set(0.42, 0.38, 0.35);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.95, 8), mats.wood);
    barrel.position.set(0.35, 0.48, -0.5);
    g.add(c1, c2, barrel);
  }
  g.add(createContactShadow(1.6, mats.shadowDisc));
  addShadows(g);
  return g;
}

/** Four-wheeled wooden supply cart with animated wheels & visible cargo */
export function buildSupplyCart(mats: MaterialPalette): {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  cargoGrain: THREE.Mesh;
  cargoTimber: THREE.Mesh;
  cargoStone: THREE.Mesh;
} {
  const g = new THREE.Group();
  const bed = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.22, 3.1), mats.woodDark);
  bed.position.y = 0.85;
  const sideL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.78, 3.1), mats.wood);
  sideL.position.set(-0.9, 1.32, 0);
  const sideR = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.78, 3.1), mats.wood);
  sideR.position.set(0.9, 1.32, 0);
  const front = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.78, 0.14), mats.wood);
  front.position.set(0, 1.32, 1.48);
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.65, 0.14), mats.wood);
  back.position.set(0, 1.25, -1.48);

  const shaftL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.7), mats.woodDark);
  shaftL.position.set(-0.55, 0.82, 2.3);
  const shaftR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.7), mats.woodDark);
  shaftR.position.set(0.55, 0.82, 2.3);

  const wheels: THREE.Mesh[] = [];
  const wheelGeo = new THREE.CylinderGeometry(0.58, 0.58, 0.16, 8);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [
    [-1.08, 0.9],
    [1.08, 0.9],
    [-1.08, -0.9],
    [1.08, -0.9],
  ]) {
    const w = new THREE.Mesh(wheelGeo, mats.woodDark);
    w.position.set(wx, 0.58, wz);
    wheels.push(w);
    g.add(w);
  }

  const cargoGrain = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.62, 1.25), mats.grain);
  cargoGrain.position.set(0, 1.32, -0.45);
  const cargoTimber = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 2.2, 6), mats.wood);
  cargoTimber.rotation.x = Math.PI / 2;
  cargoTimber.position.set(0, 1.35, 0.15);
  const cargoStone = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.6, 0.9), mats.stone);
  cargoStone.position.set(0, 1.28, 0.55);

  g.add(bed, sideL, sideR, front, back, shaftL, shaftR, cargoGrain, cargoTimber, cargoStone);
  g.add(createContactShadow(2.1, mats.shadowDisc));
  addShadows(g);
  return { group: g, wheels, cargoGrain, cargoTimber, cargoStone };
}

/** Faceted low-poly deciduous tree with twisted trunk matching reference sheet */
export function buildLowPolyTree(mats: MaterialPalette, variant = 0): THREE.Group {
  const g = new THREE.Group();
  const trunkH = 2.6 + (variant % 3) * 0.55;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.42, trunkH, 5), mats.woodDark);
  trunk.position.y = trunkH / 2;
  trunk.rotation.z = variant % 2 === 0 ? 0.08 : -0.07;

  const folMat = variant % 2 === 0 ? mats.foliageA : mats.foliageB;
  const c1 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.65, 0), folMat);
  c1.position.set(0, trunkH + 0.9, 0);
  c1.scale.set(1.15, 0.85, 1.05);
  const c2 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 0), mats.foliageB);
  c2.position.set(0.95, trunkH + 0.5, 0.55);
  const c3 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.0, 0), mats.foliageA);
  c3.position.set(-0.85, trunkH + 0.35, -0.45);

  g.add(trunk, c1, c2, c3);
  g.add(createContactShadow(1.85, mats.shadowDisc));
  addShadows(g);
  return g;
}

/** Composite figure representing one of the 5 silhouettes from the Character Lineup sheet */
export interface SubjectRig {
  group: THREE.Group;
  legL: THREE.Mesh;
  legR: THREE.Mesh;
  armR: THREE.Group;
  talkRing: THREE.Mesh;
  selectRing: THREE.Mesh;
  courierMarker: THREE.Mesh;
  lanternGlow?: THREE.Mesh;
}

export function buildSubjectFigure(
  silhouette: SilhouetteVariant,
  mats: MaterialPalette,
  species: SpeciesId = 'human',
  undeadForm?: UndeadForm,
): SubjectRig {
  const g = new THREE.Group();

  const bodyColorMat =
    silhouette === 'scout'
      ? mats.clothMoss
      : silhouette === 'courier'
        ? mats.clothLinen
        : silhouette === 'advisor'
          ? mats.clothTaupe
          : silhouette === 'guard'
            ? mats.clothLinen
            : mats.clothBrown;

  const isOrc = species === 'orc';
  const isElf = species === 'elf';
  const isUndead = species === 'undead';
  const form: UndeadForm | undefined = isUndead ? (undeadForm ?? 'skeleton') : undefined;

  const orcSkinMat = new THREE.MeshStandardMaterial({ color: 0x5c7c47, roughness: 0.78, metalness: 0.05 });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xd9d1be, roughness: 0.72, metalness: 0.04 });
  const zombieSkinMat = new THREE.MeshStandardMaterial({ color: 0x7a8068, roughness: 0.88, metalness: 0.02 });
  const wraithRobeMat = new THREE.MeshStandardMaterial({
    color: 0x3b4856,
    emissive: 0x1a3f4a,
    emissiveIntensity: 0.55,
    roughness: 0.45,
    metalness: 0.1,
    transparent: true,
    opacity: 0.78,
  });
  const elfRobeMat = new THREE.MeshStandardMaterial({ color: 0x4e7a6d, roughness: 0.55, metalness: 0.12 });
  const elfCrystalMat = new THREE.MeshStandardMaterial({
    color: 0x9ce3d8,
    emissive: 0x2f7d7a,
    emissiveIntensity: 0.45,
    roughness: 0.18,
    metalness: 0.35,
  });
  const orcHideMat = new THREE.MeshStandardMaterial({ color: 0x5b402f, roughness: 0.9, metalness: 0.04 });

  let legL: THREE.Mesh;
  let legR: THREE.Mesh;
  let torso: THREE.Mesh;
  let head: THREE.Mesh;
  const armR = new THREE.Group();
  let lanternGlow: THREE.Mesh | undefined;

  if (form === 'wraith') {
    // Floating translucent spectral silhouette — no solid legs
    const legGeo = new THREE.ConeGeometry(0.14, 0.45, 5);
    legL = new THREE.Mesh(legGeo, wraithRobeMat);
    legL.position.set(-0.1, 0.42, 0);
    legL.rotation.x = Math.PI;
    legR = new THREE.Mesh(legGeo, wraithRobeMat);
    legR.position.set(0.1, 0.42, 0);
    legR.rotation.x = Math.PI;

    torso = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.38, 6), wraithRobeMat);
    torso.position.y = 1.1;
    head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.28), wraithRobeMat);
    head.position.y = 1.88;

    const eyes = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.05, 0.06),
      new THREE.MeshBasicMaterial({ color: 0x9ef0ff }),
    );
    eyes.position.set(0, 1.9, 0.13);
    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.38, 5), mats.stoneDark);
    hood.position.set(0, 2.08, -0.02);
    g.add(eyes, hood);

    armR.position.set(0.34, 1.36, 0);
    lanternGlow = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), elfCrystalMat);
    lanternGlow.position.set(0.28, 1.55, 0.32);
    g.add(lanternGlow);
  } else if (form === 'skeleton') {
    // Distinct thin bone silhouette with visible ribs, skull & rusted blade
    const legGeo = new THREE.CylinderGeometry(0.055, 0.05, 0.72, 5);
    legL = new THREE.Mesh(legGeo, boneMat);
    legL.position.set(-0.13, 0.36, 0);
    legR = new THREE.Mesh(legGeo, boneMat);
    legR.position.set(0.13, 0.36, 0);

    torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.54, 0.2), boneMat);
    torso.position.y = 1.04;
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.18), boneMat);
    pelvis.position.y = 0.74;
    const ribA = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.07, 0.26), boneMat);
    ribA.position.y = 1.2;
    const ribB = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.07, 0.24), boneMat);
    ribB.position.y = 1.04;
    g.add(pelvis, ribA, ribB);

    head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.28), boneMat);
    head.position.y = 1.56;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.0, 0.12), mats.iron);
    blade.position.set(0, 0.35, 0.24);
    armR.position.set(0.3, 1.22, 0);
    armR.add(blade);
  } else if (form === 'zombie') {
    // Hunched rotting corpse with tattered cloak and mismatched shoulders
    const legGeo = new THREE.BoxGeometry(0.22, 0.64, 0.24);
    legL = new THREE.Mesh(legGeo, mats.stoneDark);
    legL.position.set(-0.15, 0.32, 0.02);
    legR = new THREE.Mesh(legGeo, mats.woodDark);
    legR.position.set(0.15, 0.32, -0.02);

    torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.72, 0.38), mats.clothTaupe);
    torso.position.set(0, 0.96, 0.04);
    torso.rotation.x = 0.18;
    head = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.33, 0.32), zombieSkinMat);
    head.position.set(0, 1.5, 0.12);
    armR.position.set(0.36, 1.12, 0.08);
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.52, 0.16), zombieSkinMat);
    forearm.position.set(0, -0.1, 0.26);
    forearm.rotation.x = -1.1;
    armR.add(forearm);
  } else if (isOrc) {
    // Broad, massive, green-skinned orc with bone pauldrons, hide mantle & heavy cleaver
    const legGeo = new THREE.BoxGeometry(0.28, 0.66, 0.3);
    legL = new THREE.Mesh(legGeo, orcHideMat);
    legL.position.set(-0.2, 0.33, 0);
    legR = new THREE.Mesh(legGeo, orcHideMat);
    legR.position.set(0.2, 0.33, 0);

    torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.84, 0.48), orcHideMat);
    torso.position.y = 1.06;
    const pauldronL = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.24, 5), boneMat);
    pauldronL.position.set(-0.44, 1.44, 0);
    const pauldronR = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.24, 5), boneMat);
    pauldronR.position.set(0.44, 1.44, 0);
    g.add(pauldronL, pauldronR);

    head = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.38, 0.38), orcSkinMat);
    head.position.set(0, 1.66, 0.05);
    const tuskL = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 4), boneMat);
    tuskL.position.set(-0.11, 1.56, 0.24);
    const tuskR = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 4), boneMat);
    tuskR.position.set(0.11, 1.56, 0.24);
    g.add(tuskL, tuskR);

    armR.position.set(0.48, 1.24, 0);
    const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 1.6, 5), mats.woodDark);
    haft.position.set(0, 0.2, 0.18);
    const cleaver = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.56, 0.36), mats.iron);
    cleaver.position.set(0, 0.85, 0.24);
    armR.add(haft, cleaver);
  } else if (isElf) {
    // Tall slender elongated proportions with organic mantle & crystalline staff
    const legGeo = new THREE.CylinderGeometry(0.08, 0.065, 0.9, 6);
    legL = new THREE.Mesh(legGeo, elfRobeMat);
    legL.position.set(-0.11, 0.45, 0);
    legR = new THREE.Mesh(legGeo, elfRobeMat);
    legR.position.set(0.11, 0.45, 0);

    torso = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.3, 0.96, 6), elfRobeMat);
    torso.position.y = 1.22;
    const mantle = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.45, 6), mats.clothMoss);
    mantle.position.set(0, 1.5, -0.04);
    g.add(mantle);

    head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.34, 0.26), mats.skin);
    head.position.y = 1.92;
    const circlet = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.28, 4), elfCrystalMat);
    circlet.position.set(0, 2.16, 0);
    g.add(circlet);

    armR.position.set(0.28, 1.46, 0);
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 2.35, 5), mats.wood);
    staff.position.set(0, 0.25, 0.16);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), elfCrystalMat);
    gem.position.set(0, 1.52, 0.16);
    lanternGlow = gem;
    armR.add(staff, gem);
  } else {
    // Human balanced composite silhouettes
    const legGeo = new THREE.BoxGeometry(0.2, 0.68, 0.22);
    legL = new THREE.Mesh(legGeo, mats.woodDark);
    legL.position.set(-0.14, 0.34, 0);
    legR = new THREE.Mesh(legGeo, mats.woodDark);
    legR.position.set(0.14, 0.34, 0);

    torso = new THREE.Mesh(
      silhouette === 'advisor'
        ? new THREE.CylinderGeometry(0.24, 0.38, 1.08, 6)
        : new THREE.BoxGeometry(0.52, 0.72, 0.34),
      bodyColorMat,
    );
    torso.position.y = silhouette === 'advisor' ? 0.92 : 1.02;

    head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.32), mats.skin);
    head.position.y = 1.6;

    if (silhouette === 'guard') {
      const helm = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.26, 6), mats.iron);
      helm.position.y = 1.82;
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.36, 0.06, 8), mats.iron);
      brim.position.y = 1.72;
      const cape = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.76, 0.08), mats.clothMoss);
      cape.position.set(0, 0.95, -0.22);
      g.add(helm, brim, cape);
    } else if (silhouette === 'scout' || silhouette === 'advisor') {
      const hood = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.32, 0.4), bodyColorMat);
      hood.position.set(0, 1.68, -0.04);
      g.add(hood);
    } else if (silhouette === 'traveler') {
      const furCollar = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.2, 0.4), mats.fur);
      furCollar.position.set(0, 1.38, 0);
      g.add(furCollar);
    } else {
      const hair = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.34), mats.woodDark);
      hair.position.set(0, 1.76, -0.02);
      g.add(hair);
    }

    if (silhouette !== 'advisor') {
      const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.26), mats.clothBrown);
      pack.position.set(0, 1.05, -0.28);
      const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.56, 6), mats.clothLinen);
      bedroll.rotation.z = Math.PI / 2;
      bedroll.position.set(0, 1.34, -0.28);
      g.add(pack, bedroll);
    }

    armR.position.set(0.34, 1.24, 0);
    if (silhouette === 'scout' || silhouette === 'traveler') {
      const spear = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 2.25, 5), mats.woodDark);
      spear.position.set(0, 0.2, 0.16);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 4), mats.iron);
      tip.position.set(0, 1.4, 0.16);
      lanternGlow = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), mats.flame);
      lanternGlow.position.set(-0.62, -0.25, 0.15);
      armR.add(spear, tip);
      g.add(lanternGlow);
    } else if (silhouette === 'courier') {
      const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 2.0, 5), mats.wood);
      staff.position.set(0, 0.15, 0.14);
      const pennant = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.26), mats.clothLinen);
      pennant.position.set(0.24, 0.98, 0.14);
      armR.add(staff, pennant);
    } else if (silhouette === 'advisor') {
      const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.15, 5), mats.woodDark);
      staff.position.set(0, 0.1, 0.18);
      lanternGlow = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), mats.goldBrass);
      lanternGlow.position.set(0.36, 1.85, 0.3);
      armR.add(staff);
      g.add(lanternGlow);
    } else if (silhouette === 'guard') {
      const halberd = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 2.55, 5), mats.woodDark);
      halberd.position.set(0, 0.38, 0.16);
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.38, 4), mats.iron);
      blade.position.set(0, 1.72, 0.16);
      armR.add(halberd, blade);
    }
  }

  // Subtle speech/talk ring & selection ground ring
  const talkRing = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.72, 16),
    new THREE.MeshBasicMaterial({ color: 0xe3a849, side: THREE.DoubleSide, transparent: true, opacity: 0.0, depthWrite: false }),
  );
  talkRing.rotation.x = -Math.PI / 2;
  talkRing.position.y = 0.09;

  const selectRing = new THREE.Mesh(
    new THREE.RingGeometry(0.68, 0.84, 20),
    new THREE.MeshBasicMaterial({ color: 0xede3c8, side: THREE.DoubleSide, transparent: true, opacity: 0.0, depthWrite: false }),
  );
  selectRing.rotation.x = -Math.PI / 2;
  selectRing.position.y = 0.08;

  const courierMarker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshBasicMaterial({ color: 0xf4b34d }),
  );
  courierMarker.position.set(0, 2.35, 0);
  courierMarker.visible = false;

  g.add(legL, legR, torso, head, armR, talkRing, selectRing, courierMarker);
  g.add(createContactShadow(isOrc ? 0.86 : 0.68, mats.shadowDisc));
  addShadows(g);

  return { group: g, legL, legR, armR, talkRing, selectRing, courierMarker, lanternGlow };
}

/** Medieval timber windmill with rotating four-blade sails */
export function buildWindmill(mats: MaterialPalette): { group: THREE.Group; sails: THREE.Group } {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.9, 1.8, 8), mats.stone);
  base.position.y = 0.9;
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.35, 6.2, 8), mats.timberPlaster);
  tower.position.y = 4.9;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(2.25, 2.1, 8), mats.shingle);
  cap.position.y = 8.95;
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.75, 0.2), mats.woodDark);
  door.position.set(0, 1.0, 2.5);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.85, 6), mats.woodDark);
  hub.rotation.x = Math.PI / 2;
  hub.position.set(0, 7.25, 2.05);

  const sails = new THREE.Group();
  sails.position.set(0, 7.25, 2.38);
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2;
    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.9, 0.14), mats.woodDark);
    spar.position.y = 2.45;
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.05, 3.85, 0.05), mats.clothLinen);
    cloth.position.set(0.55, 2.7, 0.04);
    arm.add(spar, cloth);
    sails.add(arm);
  }

  g.add(base, tower, cap, door, hub, sails);
  g.add(createContactShadow(3.6, mats.shadowDisc));
  addShadows(g);
  return { group: g, sails };
}

/** Arched timber bridge spanning the river channel */
export function buildWoodenBridge(mats: MaterialPalette, length = 11.5, width = 3.8): THREE.Group {
  const g = new THREE.Group();
  const deckSegs = 5;
  const segLen = length / deckSegs;
  for (let i = 0; i < deckSegs; i++) {
    const t = (i + 0.5) / deckSegs - 0.5;
    const archY = Math.cos(t * Math.PI) * 0.65;
    const slope = -Math.sin(t * Math.PI) * 0.18;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(width, 0.28, segLen + 0.18), mats.wood);
    plank.position.set(0, archY, t * length);
    plank.rotation.x = -slope;
    g.add(plank);

    for (const sx of [-width / 2 + 0.16, width / 2 - 0.16]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.3, 0.22), mats.woodDark);
      post.position.set(sx, archY + 0.65, t * length);
      g.add(post);
    }
  }
  for (const sx of [-width / 2 + 0.16, width / 2 - 0.16]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, length), mats.woodDark);
    rail.position.set(sx, 1.55, 0);
    g.add(rail);
  }
  // Support pilings going down into the riverbed
  for (const pz of [-length * 0.28, length * 0.28]) {
    for (const px of [-width / 2 + 0.3, width / 2 - 0.3]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 3.6, 6), mats.woodDark);
      piling.position.set(px, -1.45, pz);
      g.add(piling);
    }
  }
  addShadows(g);
  return g;
}

/** Wooden livestock enclosure pen */
export function buildFencePen(mats: MaterialPalette, w = 7.4, d = 6.2): THREE.Group {
  const g = new THREE.Group();
  const hw = w / 2;
  const hd = d / 2;
  const corners: Array<[number, number]> = [
    [-hw, -hd], [0, -hd], [hw, -hd],
    [-hw, hd], [0, hd], [hw, hd],
    [-hw, 0], [hw, 0],
  ];
  for (const [cx, cz] of corners) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.25, 0.18), mats.woodDark);
    post.position.set(cx, 0.62, cz);
    g.add(post);
  }
  for (const ry of [0.42, 0.92]) {
    const rN = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 0.1), mats.wood);
    rN.position.set(0, ry, -hd);
    const rS = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 0.1), mats.wood);
    rS.position.set(0, ry, hd);
    const rW = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, d), mats.wood);
    rW.position.set(-hw, ry, 0);
    const rE = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, d), mats.wood);
    rE.position.set(hw, ry, 0);
    g.add(rN, rS, rW, rE);
  }
  const trough = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.42, 0.65), mats.woodDark);
  trough.position.set(-hw + 1.3, 0.21, -hd + 1.0);
  g.add(trough);
  addShadows(g);
  return g;
}

/** Low-poly grazing livestock (sheep or pig) */
export function buildLivestock(mats: MaterialPalette, kind: 'sheep' | 'pig'): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = kind === 'sheep' ? mats.wool : mats.pigSkin;
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(kind === 'sheep' ? 0.68 : 0.56, kind === 'sheep' ? 0.58 : 0.46, kind === 'sheep' ? 0.96 : 0.84),
    bodyMat,
  );
  body.position.y = kind === 'sheep' ? 0.58 : 0.45;
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.3, 0.36),
    kind === 'sheep' ? mats.stoneDark : mats.pigSkin,
  );
  head.position.set(0, kind === 'sheep' ? 0.66 : 0.52, 0.56);
  for (const [lx, lz] of [[-0.2, -0.3], [0.2, -0.3], [-0.2, 0.3], [0.2, 0.3]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, 0.12), mats.woodDark);
    leg.position.set(lx, 0.17, lz);
    g.add(leg);
  }
  g.add(body, head);
  g.add(createContactShadow(0.65, mats.shadowDisc));
  addShadows(g);
  return g;
}

/** Dynamically spawned emergent outpost settlement camp */
export function buildOutpostCamp(mats: MaterialPalette): {
  group: THREE.Group;
  flame: THREE.Mesh;
} {
  const g = new THREE.Group();
  const shelter = buildTimberCottage(mats, 'thatch');
  shelter.scale.setScalar(0.8);
  shelter.position.set(-2.4, 0, -1.6);
  const crates = buildMaterialPile('crates', mats);
  crates.position.set(2.2, 0, -0.6);
  const logs = buildMaterialPile('timber', mats);
  logs.position.set(-1.0, 0, 2.8);
  const marker = buildWaymarkerStone(mats);
  marker.position.set(3.2, 0, 2.4);

  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.95, 0.25, 7), mats.stoneDark);
  ring.position.set(0.6, 0.12, 0.9);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.35, 5), mats.flame);
  flame.position.set(0.6, 0.85, 0.9);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 4.4, 5), mats.woodDark);
  pole.position.set(1.2, 2.2, -1.8);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), mats.clothBanner);
  flag.position.set(1.9, 3.9, -1.8);
  flag.name = 'banner-flag';

  g.add(shelter, crates, logs, marker, ring, flame, pole, flag);
  addShadows(g);
  return { group: g, flame };
}

/** Undead Barrow mound with bone arches, dark stone monoliths, and pale spectral brazier */
export function buildBarrowMound(mats: MaterialPalette): { group: THREE.Group; flame: THREE.Mesh } {
  const g = new THREE.Group();
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xd0c8b4, roughness: 0.78, metalness: 0.04 });
  const soulMat = new THREE.MeshStandardMaterial({ color: 0x7fd8e8, emissive: 0x2b7e94, emissiveIntensity: 0.7, roughness: 0.25 });

  const mound = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 5.8, 3.4, 9), mats.stoneDark);
  mound.position.y = 1.7;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(3.3, 1.4, 9), mats.stoneDark);
  cap.position.y = 4.0;
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.2, 0.8), new THREE.MeshStandardMaterial({ color: 0x16191e, roughness: 0.95 }));
  door.position.set(0, 1.1, 4.9);

  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(0.26, 2.8, 4), boneMat);
    spire.position.set(Math.cos(a) * 4.4, 1.4, Math.sin(a) * 4.4);
    g.add(spire);
  }
  const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), soulMat);
  flame.position.set(0, 5.2, 0);
  g.add(mound, cap, door, flame);
  addShadows(g);
  return { group: g, flame };
}

/** Orc Camp with hide tents, bone totems, rough spike palisade, and firepit */
export function buildOrcCamp(mats: MaterialPalette): { group: THREE.Group; flame: THREE.Mesh } {
  const g = new THREE.Group();
  const hideMat = new THREE.MeshStandardMaterial({ color: 0x5c3e2a, roughness: 0.9, metalness: 0.04 });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xd9d1be, roughness: 0.72, metalness: 0.04 });

  const tentA = new THREE.Mesh(new THREE.ConeGeometry(2.3, 3.2, 5), hideMat);
  tentA.position.set(-2.6, 1.6, -1.6);
  const tentB = new THREE.Mesh(new THREE.ConeGeometry(1.8, 2.6, 5), mats.clothBrown);
  tentB.position.set(2.8, 1.3, -1.8);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const stake = new THREE.Mesh(new THREE.ConeGeometry(0.16, 2.1, 4), mats.woodDark);
    stake.position.set(Math.cos(a) * 5.0, 1.0, Math.sin(a) * 5.0);
    g.add(stake);
  }
  const totem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 4.6, 5), boneMat);
  totem.position.set(0.2, 2.3, -2.6);
  const skull = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.5), boneMat);
  skull.position.set(0.2, 4.7, -2.6);
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.65, 1.6, 5), mats.flame);
  flame.position.set(0, 0.8, 0.8);
  g.add(tentA, tentB, totem, skull, flame);
  addShadows(g);
  return { group: g, flame };
}

/** Elven Spire: tall slender organic tower with crystalline finial */
export function buildElvenSpire(mats: MaterialPalette): { group: THREE.Group; flame: THREE.Mesh } {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x4e7568, roughness: 0.48, metalness: 0.14 });
  const crystalMat = new THREE.MeshStandardMaterial({ color: 0x9ce8d6, emissive: 0x2e8878, emissiveIntensity: 0.6, roughness: 0.15, metalness: 0.4 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.9, 2.6, 6), mats.stone);
  base.position.y = 1.3;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.65, 8.8, 6), bodyMat);
  shaft.position.y = 6.9;
  const spire = new THREE.Mesh(new THREE.ConeGeometry(1.0, 4.4, 6), bodyMat);
  spire.position.y = 13.4;
  const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.62, 0), crystalMat);
  flame.position.y = 16.0;

  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.26, 6.2, 0.5), crystalMat);
    rib.position.set(Math.cos(a) * 1.4, 4.6, Math.sin(a) * 1.4);
    g.add(rib);
  }
  g.add(base, shaft, spire, flame);
  addShadows(g);
  return { group: g, flame };
}

/** Cemetery gravestone cluster */
export function buildCemeteryMarker(mats: MaterialPalette): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const sx = (i - 2) * 1.1;
    const sz = Math.sin(i * 2.1) * 1.4;
    const stone = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.8 + (i % 2) * 0.25, 0.16), mats.stone);
    stone.position.set(sx, 0.45, sz);
    stone.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.08;
    g.add(stone);
  }
  addShadows(g);
  return g;
}

/** Battlefield fallen spears & scorched circle marker */
export function buildBattlefieldMarker(mats: MaterialPalette): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const spear = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 2.2, 5), mats.woodDark);
    spear.position.set(Math.cos(a) * 1.4, 0.9, Math.sin(a) * 1.4);
    spear.rotation.z = 0.38 * (i % 2 === 0 ? 1 : -1);
    g.add(spear);
  }
  const disc = new THREE.Mesh(
    new THREE.RingGeometry(0.6, 2.6, 12),
    new THREE.MeshBasicMaterial({ color: 0x5c2b26, side: THREE.DoubleSide, transparent: true, opacity: 0.45 }),
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.08;
  g.add(disc);
  return g;
}

/** Faceted low-poly pine/conifer tree for valley ridge depth */
export function buildPineTree(mats: MaterialPalette): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.34, 2.2, 5), mats.woodDark);
  trunk.position.y = 1.1;
  const tier1 = new THREE.Mesh(new THREE.ConeGeometry(1.75, 2.6, 6), mats.pine);
  tier1.position.y = 2.8;
  const tier2 = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.3, 6), mats.foliageB);
  tier2.position.y = 4.25;
  const tier3 = new THREE.Mesh(new THREE.ConeGeometry(0.82, 1.8, 6), mats.pine);
  tier3.position.y = 5.45;
  g.add(trunk, tier1, tier2, tier3);
  g.add(createContactShadow(1.6, mats.shadowDisc));
  addShadows(g);
  return g;
}

/** Flat-bottomed medieval river barge carrying timber and grain crates */
export function buildRiverBarge(mats: MaterialPalette): {
  group: THREE.Group;
  cargoGrain: THREE.Mesh;
  cargoTimber: THREE.Mesh;
} {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.55, 2.0), mats.woodDark);
  hull.position.y = 0.22;
  const bow = new THREE.Mesh(new THREE.ConeGeometry(1.15, 1.5, 4), mats.woodDark);
  bow.rotation.z = -Math.PI / 2;
  bow.rotation.y = Math.PI / 4;
  bow.position.set(2.65, 0.28, 0);
  const stern = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.85, 2.0), mats.wood);
  stern.position.set(-2.1, 0.45, 0);
  const gunL = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.28, 0.14), mats.wood);
  gunL.position.set(0, 0.55, -0.94);
  const gunR = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.28, 0.14), mats.wood);
  gunR.position.set(0, 0.55, 0.94);
  const lanternPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.6, 5), mats.woodDark);
  lanternPost.position.set(-1.9, 1.2, 0.72);
  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), mats.flame);
  lantern.position.set(-1.9, 2.05, 0.72);

  const cargoGrain = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.65, 1.3), mats.grain);
  cargoGrain.position.set(-0.6, 0.68, 0);
  const cargoTimber = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 2.1, 6), mats.wood);
  cargoTimber.rotation.z = Math.PI / 2;
  cargoTimber.position.set(1.0, 0.72, 0.1);

  g.add(hull, bow, stern, gunL, gunR, lanternPost, lantern, cargoGrain, cargoTimber);
  addShadows(g);
  return { group: g, cargoGrain, cargoTimber };
}

/** Temporary stakes, crates, and banner marking an active expedition construction site */
export function buildExpeditionSite(mats: MaterialPalette): THREE.Group {
  const g = new THREE.Group();
  for (const [sx, sz] of [[-1.6, -1.4], [1.6, -1.4], [-1.6, 1.4], [1.6, 1.4]]) {
    const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.5, 5), mats.woodDark);
    stake.position.set(sx, 0.75, sz);
    g.add(stake);
  }
  const crates = buildMaterialPile('crates', mats);
  crates.scale.setScalar(0.85);
  crates.position.set(-0.5, 0, 0.2);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3.6, 5), mats.woodDark);
  pole.position.set(1.1, 1.8, -0.6);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.62), mats.goldBrass);
  flag.position.set(1.7, 3.2, -0.6);
  flag.name = 'banner-flag';
  g.add(crates, pole, flag);
  addShadows(g);
  return g;
}

/** Wooden river dock/pier with pilings, mooring bollard, and lantern post */
export function buildRiverPier(mats: MaterialPalette): THREE.Group {
  const g = new THREE.Group();
  const deck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.28, 3.2), mats.wood);
  deck.position.set(0, 0.72, 0);
  g.add(deck);
  for (const [px, pz] of [[-2.3, -1.2], [2.3, -1.2], [-2.3, 1.2], [2.3, 1.2], [0, 1.2], [0, -1.2]]) {
    const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 2.5, 6), mats.woodDark);
    piling.position.set(px, -0.35, pz);
    g.add(piling);
  }
  const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.65, 6), mats.woodDark);
  bollard.position.set(2.2, 1.12, 1.1);
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.75, 0.9), mats.wood);
  crate.position.set(-1.5, 1.2, -0.7);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.4, 5), mats.woodDark);
  post.position.set(-2.3, 1.9, 1.2);
  const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), mats.flame);
  lamp.position.set(-2.3, 3.15, 1.2);
  g.add(bollard, crate, post, lamp);
  addShadows(g);
  return g;
}

/** Standing timber lantern post illuminating bridges & crossroads at dusk/night */
export function buildLanternPost(mats: MaterialPalette): { group: THREE.Group; light: THREE.Mesh } {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.8, 5), mats.woodDark);
  post.position.y = 1.4;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.1, 0.1), mats.iron);
  arm.position.set(0.28, 2.7, 0);
  const light = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), mats.flame);
  light.position.set(0.55, 2.48, 0);
  g.add(post, arm, light);
  addShadows(g);
  return { group: g, light };
}

/** Seasonal market fair pavilion with warm cloth awning, crates, and brass trim */
export function buildMarketTent(mats: MaterialPalette): THREE.Group {
  const g = new THREE.Group();
  for (const [px, pz] of [[-1.85, -1.85], [1.85, -1.85], [-1.85, 1.85], [1.85, 1.85]]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.55, 6), mats.woodDark);
    post.position.set(px, 1.275, pz);
    g.add(post);
  }
  const trim = new THREE.Mesh(new THREE.BoxGeometry(4.32, 0.22, 4.32), mats.goldBrass);
  trim.position.set(0, 2.52, 0);
  const awning = new THREE.Mesh(new THREE.ConeGeometry(3.15, 1.45, 4), mats.clothBanner);
  awning.rotation.y = Math.PI / 4;
  awning.position.set(0, 3.35, 0);
  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), mats.goldBrass);
  finial.position.set(0, 4.18, 0);
  const table = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.78, 1.1), mats.wood);
  table.position.set(0, 0.42, 0);
  const sack = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.55, 0.6), mats.grain);
  sack.position.set(-0.7, 1.05, 0);
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 0.65), mats.woodDark);
  crate.position.set(0.75, 1.05, 0.05);
  g.add(trim, awning, finial, table, sack, crate);
  g.add(createContactShadow(3.1, mats.shadowDisc));
  addShadows(g);
  return g;
}

/** Stone courtyard/village well with recessed water, timber frame, crossbar, and shingle cap */
export function buildVillageWell(mats: MaterialPalette): THREE.Group {
  const g = new THREE.Group();
  const curb = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.85, 8), mats.stone);
  curb.position.y = 0.425;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.19, 6, 8), mats.stone);
  rim.rotation.x = Math.PI / 2;
  rim.rotation.z = Math.PI / 8;
  rim.position.y = 0.9;
  const waterPool = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.08, 8), mats.water);
  waterPool.position.y = 0.88;
  const pL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.35, 0.18), mats.woodDark);
  pL.position.set(-0.98, 1.65, 0);
  const pR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.35, 0.18), mats.woodDark);
  pR.position.set(0.98, 1.65, 0);
  const winch = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.05, 6), mats.wood);
  winch.rotation.z = Math.PI / 2;
  winch.position.y = 2.05;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.68, 1.22, 4), mats.shingle);
  cap.rotation.y = Math.PI / 4;
  cap.position.y = 3.22;
  g.add(curb, rim, waterPool, pL, pR, winch, cap);
  g.add(createContactShadow(1.6, mats.shadowDisc));
  addShadows(g);
  return g;
}




