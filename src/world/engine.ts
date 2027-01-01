/**
 * RZX WORLD — Three.js 3D Scene Engine.
 * Decoupled from React reconciliation: mounts once in a ref container,
 * reads/advances the pure WorldState simulation, and emits throttled HUD snapshots.
 */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BUILDING_CATALOG } from '../sim/settlementCatalogs';
import { EXTENDED_BUILDING_BY_ID } from '../sim/extendedCatalogs';
import type { SettlementEconomyState } from '../sim/settlementEconomy';
import { getNpcVisualEquipmentSummary, resolveNpcLiveAnimState, type MaterialCultureState } from '../sim/materialCulture';
import type { ConstructionSkillsState } from '../sim/programmableSkills';
import { getOrInitFoodProcessing } from '../sim/physicalEconomy';
import {
  buildBarn,
  buildCastleWall,
  buildExpeditionSite,
  buildFencePen,
  buildGatehouse,
  buildGuardTower,
  buildLanternPost,
  buildLivestock,
  buildLowPolyTree,
  buildMarketTent,
  buildMaterialPile,
  buildBarrowMound,
  buildBattlefieldMarker,
  buildCemeteryMarker,
  buildElvenSpire,
  buildOrcCamp,
  buildOutpostCamp,
  buildRiverBarge,
  buildRiverPier,
  buildScaffoldCrane,
  buildSignalBeacon,
  buildSubjectFigure,
  buildSupplyCart,
  buildTimberCottage,
  buildVillageWell,
  buildWaymarkerStone,
  buildWindmill,
  buildWoodenBridge,
  createMaterialPalette,
  type MaterialPalette,
  type SubjectRig,
} from './assets';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';
import {
  riverCenterZ,
  riverHalfWidth,
  samplePolyline,
  terrainHeightAt,
  WATER_LEVEL,
  WORLD_RADIUS,
  PLAYABLE_WORLD_HALF,
} from '../sim/terrain';
import { stepWorld } from '../sim/world';
import { updateEngineFrameMetrics } from '../sim/frequencyLab';
import { SPECIES_BIOLOGY } from '../sim/multifaction';
import type { PlayerState, WorldState } from '../sim/types';

export interface EngineCallbacks {
  onSelectSubject: (subjectId: string | null) => void;
  onSelectHub: (hubId: string | null) => void;
  onHudTick: () => void;
  onNearestChange: (subjectId: string | null, distance: number) => void;
}

export interface WorldEngineHandle {
  setMode: (mode: 'title' | 'playing' | 'paused') => void;
  setCameraPreset: (preset: PlayerState['cameraPreset']) => void;
  focusPosition: (x: number, z: number, heightOffset?: number, distance?: number) => void;
  setSelectedSubject: (id: string | null) => void;
  dispose: () => void;
}

const CAMERA_PRESETS: Record<
  Exclude<PlayerState['cameraPreset'], 'free'>,
  { pos: [number, number, number]; yaw: number; pitch: number }
> = {
  tower: { pos: [-5.5, terrainHeightAt(0, 0) + 15.2, 13.8], yaw: -0.62, pitch: -0.22 },
  courtyard: { pos: [0.5, terrainHeightAt(0, 0) + 2.3, 9.5], yaw: -0.05, pitch: -0.04 },
  valley: { pos: [21, terrainHeightAt(21, -8) + 3.2, -5.5], yaw: 1.85, pitch: -0.06 },
  beacon: { pos: [33, terrainHeightAt(33, -10) + 4.8, -8], yaw: -0.82, pitch: -0.08 },
  crossing: { pos: [28, terrainHeightAt(28, -14) + 8.5, -14], yaw: 0.56, pitch: -0.28 },
  bastion: { pos: [46, terrainHeightAt(46, -46) + 9.2, -46], yaw: -0.78, pitch: -0.14 },
};

// Pre-allocated scratch math objects (zero GC in render loop)
const _vec3 = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _color = new THREE.Color();
const _ndc = new THREE.Vector2();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function mountWorldEngine(
  container: HTMLElement,
  getWorld: () => WorldState,
  callbacks: EngineCallbacks,
): WorldEngineHandle {
  const isSoftwareGl = detectSoftwareGl();

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setSize(container.clientWidth || 1280, container.clientHeight || 720);
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const fogColor = new THREE.Color('#b9c6c4');
  scene.background = fogColor.clone();
  const fog = new THREE.FogExp2(fogColor.getHex(), 0.0036);
  scene.fog = fog;

  // Studio environment reflections (RoomEnvironment) on every device
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(
    54,
    (container.clientWidth || 1280) / Math.max(1, container.clientHeight || 720),
    0.5,
    18000,
  );

  // Lighting rig: warm directional sun + cool hemisphere sky/ground + beacon point lights
  const hemiLight = new THREE.HemisphereLight(0xb7cde0, 0x5c523c, 0.95);
  hemiLight.position.set(0, 60, 0);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xffdfad, 2.05);
  sunLight.position.set(42, 48, 28);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 5;
  sunLight.shadow.camera.far = 165;
  sunLight.shadow.camera.left = -65;
  sunLight.shadow.camera.right = 65;
  sunLight.shadow.camera.top = 65;
  sunLight.shadow.camera.bottom = -65;
  sunLight.shadow.bias = -0.0006;
  sunLight.shadow.normalBias = 0.025;
  scene.add(sunLight);

  const rimLight = new THREE.DirectionalLight(0x88a8c7, 0.45);
  rimLight.position.set(-48, 24, -40);
  scene.add(rimLight);

  const textures: ProceduralTextureSet = createProceduralTextures(renderer.capabilities.getMaxAnisotropy());
  const mats: MaterialPalette = createMaterialPalette(textures);

  // Build 2-tier concentric terrain so the central valley stays crisp while the world spans 10x further
  const grassLow = new THREE.Color('#6f7e50');
  const grassMid = new THREE.Color('#5a6b41');
  const dirtRock = new THREE.Color('#7c715c');
  const ridgeStone = new THREE.Color('#747b78');

  const buildTerrainLayer = (size: number, segs: number, yOffset: number, castShadowRecv: boolean): THREE.Mesh => {
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(posAttr.count * 3);

    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      const h = terrainHeightAt(x, z) + yOffset;
      posAttr.setY(i, h);
      const dist = Math.hypot(x, z);
      const blendNoise = 0.5 + 0.5 * Math.sin(x * 0.11) * Math.cos(z * 0.09);

      if (h > 45) {
        _color.copy(dirtRock).lerp(ridgeStone, Math.min(1, (h - 45) / 55));
      } else if (h > 14 || dist > 4400) {
        _color.copy(grassMid).lerp(dirtRock, Math.min(1, Math.max(0, (h - 10) / 30)));
      } else {
        _color.copy(grassLow).lerp(grassMid, blendNoise * 0.65);
      }
      colors[i * 3] = _color.r;
      colors[i * 3 + 1] = _color.g;
      colors[i * 3 + 2] = _color.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.0,
      flatShading: true,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = castShadowRecv;
    return mesh;
  };

  // Tier 1: high-detail central valley (620x620m, ~3.8m quads) matched tightly to collision terrainHeightAt
  const innerTerrainMesh = buildTerrainLayer(620, 160, 0, true);
  scene.add(innerTerrainMesh);

  // Tier 2: vast outer frontier plains & 5600..7600m mountain rim depressed below Tier 1 to prevent poking above collision
  const outerTerrainMesh = buildTerrainLayer(WORLD_RADIUS * 2.2, 160, -0.95, false);
  const oPos = outerTerrainMesh.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < oPos.count; i++) {
    const ox = oPos.getX(i);
    const oz = oPos.getZ(i);
    if (Math.abs(ox) < 285 && Math.abs(oz) < 285) {
      oPos.setY(i, oPos.getY(i) - 4.0);
    }
  }
  oPos.needsUpdate = true;
  outerTerrainMesh.geometry.computeVertexNormals();
  scene.add(outerTerrainMesh);

  // Subtle mist layer plane hovering in low valley basin for atmospheric depth
  const valleyMistGeo = new THREE.PlaneGeometry(16500, 16500);
  valleyMistGeo.rotateX(-Math.PI / 2);
  const valleyMistMat = new THREE.MeshBasicMaterial({
    color: 0xd5dfdd,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  const valleyMist = new THREE.Mesh(valleyMistGeo, valleyMistMat);
  valleyMist.position.y = 1.65;
  scene.add(valleyMist);

  // Winding shallow river surface following riverCenterZ(x) across the 10x expanded frontier (non-uniform sampling)
  const riverXs: number[] = [];
  for (let x = -5800; x < -160; x += 120) riverXs.push(x);
  for (let x = -160; x <= 160; x += 4) riverXs.push(x);
  for (let x = 280; x <= 5900; x += 120) riverXs.push(x);
  if (riverXs[riverXs.length - 1] !== 5900) riverXs.push(5900);

  const rVerts: number[] = [];
  const rIndices: number[] = [];
  for (let i = 0; i < riverXs.length; i++) {
    const rx = riverXs[i];
    const rz = riverCenterZ(rx);
    const rw = riverHalfWidth(rx) + 1.4;
    rVerts.push(rx, WATER_LEVEL, rz - rw);
    rVerts.push(rx, WATER_LEVEL, rz + rw);
    if (i < riverXs.length - 1) {
      const b = i * 2;
      rIndices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const riverGeo = new THREE.BufferGeometry();
  riverGeo.setAttribute('position', new THREE.Float32BufferAttribute(rVerts, 3));
  riverGeo.setIndex(rIndices);
  riverGeo.computeVertexNormals();
  const riverMesh = new THREE.Mesh(riverGeo, mats.water);
  riverMesh.receiveShadow = true;
  scene.add(riverMesh);

  const world = getWorld();
  const beaconVisuals: Array<{
    hubId: string;
    flameGroup: THREE.Group;
    smokePuffs: THREE.Mesh[];
    light: THREE.PointLight;
    alertRing: THREE.Mesh;
  }> = [];
  const bannerMeshes: THREE.Mesh[] = [];
  const lanternMeshes: THREE.Mesh[] = [];
  const hubHitMeshes: THREE.Mesh[] = [];
  const roadMeshes = new Map<string, THREE.Mesh>();
  const livestockActors: Array<{
    group: THREE.Group;
    baseX: number;
    baseZ: number;
    phase: number;
    radius: number;
  }> = [];
  const outpostVisuals = new Map<string, { group: THREE.Group; flame: THREE.Mesh }>();

  // Dirt road ribbons following terrain height cleanly with polygonOffset
  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.roadMap,
    roughness: 0.95,
    metalness: 0.0,
    color: 0xffffff,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  const buildRoadMesh = (road: WorldState['roads'][number]): THREE.Mesh => {
    const samples = 22;
    const roadWidth = road.isDynamic ? 2.6 : 3.1;
    const vertices: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let i = 0; i <= samples; i++) {
      const t = i / samples;
      const s = samplePolyline(road.waypoints, t);
      const nx = Math.cos(s.heading);
      const nz = -Math.sin(s.heading);
      const lx = s.pos.x - nx * roadWidth * 0.5;
      const lz = s.pos.z - nz * roadWidth * 0.5;
      const rx = s.pos.x + nx * roadWidth * 0.5;
      const rz = s.pos.z + nz * roadWidth * 0.5;
      vertices.push(lx, terrainHeightAt(lx, lz) + 0.16, lz);
      vertices.push(rx, terrainHeightAt(rx, rz) + 0.16, rz);
      uvs.push(0, t * 5, 1, t * 5);
      if (i < samples) {
        const base = i * 2;
        // CCW winding so normal points strictly +Y (upward)
        indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      }
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    rGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    rGeo.setIndex(indices);
    rGeo.computeVertexNormals();
    const rMesh = new THREE.Mesh(rGeo, roadMat);
    rMesh.receiveShadow = true;
    return rMesh;
  };

  for (const road of world.roads) {
    const rMesh = buildRoadMesh(road);
    roadMeshes.set(road.id, rMesh);
    scene.add(rMesh);
  }

  const createBeaconAlertRing = (): THREE.Mesh => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.6, 3.3, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffa438,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.25;
    return ring;
  };

  // Helper to ground any group cleanly on terrain
  const placeOnTerrain = (obj: THREE.Object3D, x: number, z: number, rotY = 0, scale = 1): void => {
    obj.position.set(x, terrainHeightAt(x, z), z);
    obj.rotation.y = rotY;
    obj.scale.setScalar(scale);
    scene.add(obj);
  };

  // Static hub group registry so faction-typed sites (barrow/orc-camp/elf-settlement) replace defaults instead of overlapping
  const staticHubGroups = new Map<string, THREE.Group>();
  const getStaticHubGroup = (hubId: string): THREE.Group => {
    let g = staticHubGroups.get(hubId);
    if (!g) {
      g = new THREE.Group();
      scene.add(g);
      staticHubGroups.set(hubId, g);
    }
    return g;
  };
  const placeInHub = (hubId: string, obj: THREE.Object3D, x: number, z: number, rotY = 0, scale = 1): void => {
    obj.position.set(x, terrainHeightAt(x, z), z);
    obj.rotation.y = rotY;
    obj.scale.setScalar(scale);
    getStaticHubGroup(hubId).add(obj);
  };

  // --- Central Castle (Цитадель Ольха) — only rendered in legacy worlds that still contain 'castle-central' ---
  if (world.hubs.some((h) => h.id === 'castle-central')) {
  const cY = terrainHeightAt(0, 0);
  const castleGroup = new THREE.Group();
  castleGroup.position.set(0, cY, 0);

  // Courtyard cobblestone pad lowered slightly with polygonOffset to prevent z-fighting with walls/towers
  const padMat = mats.stoneDark.clone();
  padMat.polygonOffset = true;
  padMat.polygonOffsetFactor = 1;
  padMat.polygonOffsetUnits = 1;
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(14.4, 15.6, 0.36, 12), padMat);
  pad.position.y = -0.06;
  pad.receiveShadow = true;
  castleGroup.add(pad);

  // Perimeter crenellated walls sized cleanly between corner towers (no coplanar corner overlap)
  const wallN = buildCastleWall(18.2, 5.2, mats);
  wallN.position.set(0, 0.02, -10.5);
  const wallW = buildCastleWall(18.2, 5.2, mats);
  wallW.rotation.y = Math.PI / 2;
  wallW.position.set(-10.5, 0.02, 0);
  const wallE = buildCastleWall(18.2, 5.2, mats, true);
  wallE.rotation.y = -Math.PI / 2;
  wallE.position.set(10.5, 0.02, 0);
  const gateS = buildGatehouse(mats);
  gateS.position.set(0, 0.02, 10.5);
  castleGroup.add(wallN, wallW, wallE, gateS);

  // Main Keep Watchtower (tall silhouette landmark in initial vista)
  const keepTower = buildGuardTower(mats, 12.0, false, true);
  keepTower.position.set(-4.5, 0, -4.5);
  castleGroup.add(keepTower);
  const cornerNE = buildGuardTower(mats, 8.2, true, false);
  cornerNE.position.set(10.2, 0, -10.2);
  const cornerNW = buildGuardTower(mats, 7.6, true, false);
  cornerNW.position.set(-10.2, 0, -10.2);
  const cornerSE = buildGuardTower(mats, 7.2, false, false);
  cornerSE.position.set(10.2, 0, 10.2);
  const cornerSW = buildGuardTower(mats, 7.2, false, false);
  cornerSW.position.set(-10.2, 0, 10.2);
  castleGroup.add(cornerNE, cornerNW, cornerSE, cornerSW);

  const innerHall = buildTimberCottage(mats, 'shingle');
  innerHall.position.set(3.8, 0, -3.5);
  innerHall.rotation.y = -0.3;
  innerHall.scale.set(1.15, 1.15, 1.15);
  castleGroup.add(innerHall);

  const castleScaffold = buildScaffoldCrane(mats);
  castleScaffold.position.set(6.8, 0, 4.8);
  castleScaffold.rotation.y = -0.8;
  castleGroup.add(castleScaffold);

  const yardCrates = buildMaterialPile('crates', mats);
  yardCrates.position.set(-4.5, 0, 4.8);
  const yardStone = buildMaterialPile('stone', mats);
  yardStone.position.set(-1.5, 0, -6.5);
  const yardLogs = buildMaterialPile('timber', mats);
  yardLogs.position.set(6.5, 0, 0.8);
  const castleWell = buildVillageWell(mats);
  castleWell.position.set(-1.5, 0, 2.8);
  castleGroup.add(yardCrates, yardStone, yardLogs, castleWell);

  const castleBeacon = buildSignalBeacon(mats);
  castleBeacon.group.position.set(11.8, 0, 4.8);
  castleBeacon.group.scale.setScalar(0.85);
  const cLight = new THREE.PointLight(0xffa94a, 24, 34, 1.7);
  cLight.position.set(0, 8.6, 0);
  castleBeacon.group.add(cLight);
  const cAlertRing = createBeaconAlertRing();
  castleBeacon.group.add(cAlertRing);
  castleGroup.add(castleBeacon.group);
  beaconVisuals.push({ hubId: 'castle-central', ...castleBeacon, light: cLight, alertRing: cAlertRing });

  castleGroup.traverse((c) => {
    if ((c as THREE.Mesh).isMesh && c.name === 'banner-flag') {
      bannerMeshes.push(c as THREE.Mesh);
    }
  });
  scene.add(castleGroup);
  staticHubGroups.set('castle-central', castleGroup);
  }

  // Invisible click proxy for each settlement hub
  for (const hub of world.hubs) {
    const proxy = new THREE.Mesh(
      new THREE.CylinderGeometry(hub.radius * 0.65, hub.radius * 0.65, 6, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    proxy.position.set(hub.pos.x, terrainHeightAt(hub.pos.x, hub.pos.z) + 3, hub.pos.z);
    proxy.userData = { hubId: hub.id };
    hubHitMeshes.push(proxy);
    scene.add(proxy);
  }

  // --- North Fields & Mill Hamlet (Поляна Севера) ---
  placeInHub('hamlet-north', buildBarn(mats), -27, -45, 0.5);
  placeInHub('hamlet-north', buildTimberCottage(mats, 'thatch'), -20, -45.5, -0.4);
  placeInHub('hamlet-north', buildTimberCottage(mats, 'thatch'), -30, -37, 0.9);
  placeInHub('hamlet-north', buildMaterialPile('hay', mats), -32, -41, 0);
  placeInHub('hamlet-north', buildMaterialPile('crates', mats), -15, -43.5, 0.5);
  placeInHub('hamlet-north', buildVillageWell(mats), -23.5, -42.5, 0);
  const windmill = buildWindmill(mats);
  placeInHub('hamlet-north', windmill.group, -32, -47, 0.72);
  // North livestock pen + grazing sheep
  placeInHub('hamlet-north', buildFencePen(mats, 7.6, 6.2), -14, -47, 0.2);
  for (let i = 0; i < 4; i++) {
    const sheep = buildLivestock(mats, 'sheep');
    const sx = -15.5 + (i % 2) * 2.4;
    const sz = -48.2 + Math.floor(i / 2) * 2.1;
    placeInHub('hamlet-north', sheep, sx, sz, i * 1.4, 0.95 + (i % 2) * 0.12);
    livestockActors.push({ group: sheep, baseX: sx, baseZ: sz, phase: i * 1.7, radius: 0.9 });
  }
  // Golden grain field rows
  const fieldMat = new THREE.MeshStandardMaterial({ color: 0xc2a458, roughness: 0.96, flatShading: true });
  for (let i = 0; i < 4; i++) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.45, 1.8), fieldMat);
    placeInHub('hamlet-north', strip, -36 + i * 0.2, -32 - i * 3.1, 0.2);
  }

  // --- East Waystation & Beacon (Восточная Застава) ---
  placeInHub('waystation-east', buildTimberCottage(mats, 'shingle'), 44, -22, -0.8);
  placeInHub('waystation-east', buildGuardTower(mats, 7.4, false, true), 45, -13, 0.3);
  placeInHub('waystation-east', buildMaterialPile('crates', mats), 36, -21, 0.2);
  placeInHub('waystation-east', buildMaterialPile('timber', mats), 34, -14, -0.4);
  placeInHub('waystation-east', buildWaymarkerStone(mats), 31, -11, 0.4);
  const eastBeacon = buildSignalBeacon(mats);
  placeInHub('waystation-east', eastBeacon.group, 39, -15, 0.2);
  const eLight = new THREE.PointLight(0xff9f40, 28, 38, 1.7);
  eLight.position.set(0, 8.6, 0);
  eastBeacon.group.add(eLight);
  const eAlertRing = createBeaconAlertRing();
  eastBeacon.group.add(eAlertRing);
  beaconVisuals.push({ hubId: 'waystation-east', ...eastBeacon, light: eLight, alertRing: eAlertRing });

  // --- River Crossing & Wooden Bridges (Речная Переправа) ---
  const b1x = 12;
  const b1z = riverCenterZ(b1x);
  const bridge1 = buildWoodenBridge(mats, riverHalfWidth(b1x) * 2 + 5.2, 4.0);
  bridge1.position.set(b1x, WATER_LEVEL + 0.92, b1z);
  bridge1.rotation.y = Math.atan((riverCenterZ(b1x + 1) - riverCenterZ(b1x - 1)) / 2) * -0.5;
  scene.add(bridge1);

  const b2x = 27;
  const b2z = riverCenterZ(b2x);
  const bridge2 = buildWoodenBridge(mats, riverHalfWidth(b2x) * 2 + 4.8, 3.8);
  bridge2.position.set(b2x, WATER_LEVEL + 0.92, b2z);
  bridge2.rotation.y = -0.25;
  scene.add(bridge2);

  placeInHub('river-crossing', buildTimberCottage(mats, 'shingle'), 21, -33, -0.5);
  placeInHub('river-crossing', buildGuardTower(mats, 6.8, true, true), 14, -33, 0.2);
  placeInHub('river-crossing', buildMaterialPile('crates', mats), 18, -26, 0.4);
  placeInHub('river-crossing', buildMaterialPile('timber', mats), 23, -27, -0.6);
  placeInHub('river-crossing', buildFencePen(mats, 6.6, 5.2), 25, -35, -0.3);
  for (let i = 0; i < 3; i++) {
    const pig = buildLivestock(mats, 'pig');
    const px = 24.2 + i * 1.3;
    const pz = -35.6 + (i % 2) * 1.4;
    placeInHub('river-crossing', pig, px, pz, i * 2.1, 0.92);
    livestockActors.push({ group: pig, baseX: px, baseZ: pz, phase: 2 + i * 1.9, radius: 0.75 });
  }
  const crossBeacon = buildSignalBeacon(mats);
  placeInHub('river-crossing', crossBeacon.group, 15, -24, 0.1);
  crossBeacon.group.scale.setScalar(0.82);
  const crLight = new THREE.PointLight(0xff9e40, 22, 30, 1.7);
  crLight.position.set(0, 8.6, 0);
  crossBeacon.group.add(crLight);
  const crAlertRing = createBeaconAlertRing();
  crossBeacon.group.add(crAlertRing);
  beaconVisuals.push({ hubId: 'river-crossing', ...crossBeacon, light: crLight, alertRing: crAlertRing });

  // Wooden river pier near crossing for river barges
  const pierX = 18;
  const pierZ = riverCenterZ(pierX) + riverHalfWidth(pierX) - 0.5;
  const pier = buildRiverPier(mats);
  pier.position.set(pierX, WATER_LEVEL - 0.1, pierZ);
  pier.rotation.y = 0.28;
  scene.add(pier);

  // Standing lantern posts at bridges & castle gatehouse
  const lanternCoords: Array<[number, number, number]> = [
    [b1x - 2.6, b1z + 4.4, 0.2],
    [b1x + 2.6, b1z - 4.4, -2.9],
    [b2x - 2.2, b2z + 4.2, 0.3],
    [-2.8, 12.6, 0.0],
    [2.8, 12.6, Math.PI],
  ];
  for (const [lx, lz, lRot] of lanternCoords) {
    const lp = buildLanternPost(mats);
    placeOnTerrain(lp.group, lx, lz, lRot);
    lanternMeshes.push(lp.light);
  }

  // --- South Timber Village (Лесной Починок) ---
  placeInHub('timber-south', buildTimberCottage(mats, 'thatch'), -27, 39, 0.3);
  placeInHub('timber-south', buildTimberCottage(mats, 'shingle'), -19, 34, -0.6);
  placeInHub('timber-south', buildScaffoldCrane(mats), -21, 41, 0.5);
  placeInHub('timber-south', buildMaterialPile('timber', mats), -30, 32, 0.8);
  placeInHub('timber-south', buildMaterialPile('timber', mats), -16, 38, -0.2);
  placeInHub('timber-south', buildWaymarkerStone(mats), -12, 23, -0.3);

  // --- Deep Woods Timber Camp (Дальний Лес) ---
  placeInHub('deep-woods', buildTimberCottage(mats, 'thatch'), -49, 35, 0.6);
  placeInHub('deep-woods', buildBarn(mats), -44, 28, -0.4);
  placeInHub('deep-woods', buildScaffoldCrane(mats), -51, 29, 1.1);
  placeInHub('deep-woods', buildMaterialPile('timber', mats), -41, 34, 0.25);
  placeInHub('deep-woods', buildWaymarkerStone(mats), -38, 28, -0.5);

  // --- West Quarry Ridge (Западный Карьер) ---
  placeInHub('quarry-west', buildBarn(mats), -61, -13, 0.7);
  placeInHub('quarry-west', buildMaterialPile('stone', mats), -54, -7, 0.3);
  placeInHub('quarry-west', buildMaterialPile('stone', mats), -57, -15, -0.4);
  placeInHub('quarry-west', buildMaterialPile('crates', mats), -51, -12, 0.2);
  placeInHub('quarry-west', buildWaymarkerStone(mats), -38, -4, 0.1);

  // --- Distant Rival Keep (Северный Бастион) visible across misty ridge ---
  const rY = terrainHeightAt(64, -64);
  const rivalGroup = new THREE.Group();
  rivalGroup.position.set(64, rY, -64);
  const rTowerMain = buildGuardTower(mats, 13.0, false, true);
  rTowerMain.position.set(0, 0, -2);
  const rTowerSide = buildGuardTower(mats, 8.8, true, false);
  rTowerSide.position.set(-7.5, 0, 2);
  const rWall = buildCastleWall(16, 4.8, mats);
  rWall.position.set(0, 0, 5.5);
  rivalGroup.add(rTowerMain, rTowerSide, rWall);
  const rBeacon = buildSignalBeacon(mats);
  rBeacon.group.position.set(7.5, 0, 4.5);
  const rLight = new THREE.PointLight(0xff8e36, 26, 40, 1.7);
  rLight.position.set(0, 8.6, 0);
  rBeacon.group.add(rLight);
  const rAlertRing = createBeaconAlertRing();
  rBeacon.group.add(rAlertRing);
  rivalGroup.add(rBeacon.group);
  beaconVisuals.push({ hubId: 'rival-keep', ...rBeacon, light: rLight, alertRing: rAlertRing });
  rivalGroup.traverse((c) => {
    if ((c as THREE.Mesh).isMesh && c.name === 'banner-flag') {
      bannerMeshes.push(c as THREE.Mesh);
    }
  });
  scene.add(rivalGroup);
  staticHubGroups.set('rival-keep', rivalGroup);

  // --- Additional waymarkers along road crossroads ---
  placeOnTerrain(buildWaymarkerStone(mats), 16, -5, 0.5);
  placeOnTerrain(buildWaymarkerStone(mats), -10, -21, -0.4);
  placeOnTerrain(buildWaymarkerStone(mats), 22, -16, 0.9);

  // Keep river clear when placing trees
  const treeCoords: Array<[number, number, number]> = [];
  for (let i = 0; i < 72; i++) {
    const angle = i * 2.39996;
    const rad = 22 + (i % 7) * 11 + (Math.sin(i * 4.1) * 6);
    const tx = Math.cos(angle) * rad;
    const tz = Math.sin(angle) * rad;
    const nearHub = world.hubs.some((h) => Math.hypot(tx - h.pos.x, tz - h.pos.z) < h.radius + 3.5);
    const nearRiver = Math.abs(tz - riverCenterZ(tx)) < riverHalfWidth(tx) + 2.8;
    if (nearHub || nearRiver) continue;
    treeCoords.push([tx, tz, 0.8 + (i % 4) * 0.16]);
  }
  treeCoords.forEach(([tx, tz, sc], idx) => {
    placeOnTerrain(buildLowPolyTree(mats, idx), tx, tz, idx * 1.1, sc);
  });

  // Outer valley conifer/pine ring using fast InstancedMesh across the expanded frontier
  const pineCount = 260;
  const pineTrunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 2.6, 5);
  const pineConeGeo = new THREE.ConeGeometry(1.9, 4.9, 6);
  const pineTrunks = new THREE.InstancedMesh(pineTrunkGeo, mats.woodDark, pineCount);
  const pineCones = new THREE.InstancedMesh(pineConeGeo, mats.pine, pineCount);
  let pineIdx = 0;
  for (let i = 0; i < pineCount * 2 && pineIdx < pineCount; i++) {
    const a = i * 1.61803 * Math.PI;
    const r = 54 + (i % 18) * 9.8;
    const px = Math.cos(a) * r;
    const pz = Math.sin(a) * r;
    const nearHub = world.hubs.some((h) => Math.hypot(px - h.pos.x, pz - h.pos.z) < h.radius + 6);
    const nearRiver = Math.abs(pz - riverCenterZ(px)) < riverHalfWidth(px) + 3.5;
    if (nearHub || nearRiver) continue;
    const py = terrainHeightAt(px, pz);
    const sc = 0.85 + ((i * 19) % 7) * 0.18;
    _vec3.set(px, py + 0.8 * sc, pz);
    _euler.set(0, i * 0.9, 0);
    _quat.setFromEuler(_euler);
    _scale.setScalar(sc);
    _mat4.compose(_vec3, _quat, _scale);
    pineTrunks.setMatrixAt(pineIdx, _mat4);
    _vec3.set(px, py + 3.4 * sc, pz);
    _mat4.compose(_vec3, _quat, _scale);
    pineCones.setMatrixAt(pineIdx, _mat4);
    pineIdx++;
  }
  pineTrunks.count = pineIdx;
  pineCones.count = pineIdx;
  pineTrunks.instanceMatrix.needsUpdate = true;
  pineCones.instanceMatrix.needsUpdate = true;
  pineTrunks.computeBoundingSphere();
  pineCones.computeBoundingSphere();
  scene.add(pineTrunks, pineCones);

  // Procedural frontier standing waymarkers marking distant colonizable meadows
  for (let i = 0; i < 16; i++) {
    const a = (world.seed * 0.017) + i * 0.392699;
    const rad = 92 + (i % 5) * 21;
    const sx = Math.cos(a) * rad;
    const sz = Math.sin(a) * rad;
    if (Math.abs(sz - riverCenterZ(sx)) < riverHalfWidth(sx) + 6) continue;
    if (terrainHeightAt(sx, sz) < WATER_LEVEL + 1.0) continue;
    placeOnTerrain(buildWaymarkerStone(mats), sx, sz, a * 0.5, 1.15);
  }

  // Instanced mossy rocks/boulders around cliffs, frontier ridges & valley slopes
  const rockGeo = new THREE.DodecahedronGeometry(1.15, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x76756a, roughness: 0.94, flatShading: true });
  const rockCount = 140;
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockInst.receiveShadow = true;
  for (let i = 0; i < rockCount; i++) {
    const a = i * 1.71;
    const r = i < 30 ? 28 + (i % 7) * 9 : 72 + (i % 12) * 14.5;
    const rx = Math.cos(a) * r;
    let rz = Math.sin(a) * r;
    if (Math.abs(rz - riverCenterZ(rx)) < riverHalfWidth(rx) + 5.5) {
      rz += (rz >= riverCenterZ(rx) ? 1 : -1) * 9.5;
    }
    const sc = 0.7 + ((i * 37) % 10) * 0.19;
    _vec3.set(rx, terrainHeightAt(rx, rz) + sc * 0.4, rz);
    _euler.set(i * 0.3, i * 1.2, i * 0.2);
    _quat.setFromEuler(_euler);
    _scale.set(sc * 1.2, sc * 0.75, sc);
    _mat4.compose(_vec3, _quat, _scale);
    rockInst.setMatrixAt(i, _mat4);
    rockInst.setColorAt(i, new THREE.Color().setHSL(0.14 + (i % 3) * 0.04, 0.08, 0.46 + (i % 4) * 0.04));
  }
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  scene.add(rockInst);

  // --- Animated Supply Carts ---
  const cartRigs = new Map<string, ReturnType<typeof buildSupplyCart>>();
  for (const cart of world.carts) {
    const rig = buildSupplyCart(mats);
    scene.add(rig.group);
    cartRigs.set(cart.id, rig);
  }

  // --- Animated River Barges gliding along winding channel ---
  const bargeRigs = new Map<string, ReturnType<typeof buildRiverBarge>>();
  for (const barge of world.barges ?? []) {
    const rig = buildRiverBarge(mats);
    scene.add(rig.group);
    bargeRigs.set(barge.id, rig);
  }

  // --- Active expedition construction sites, seasonal market fair tents & procedural field beacons ---
  const expeditionSiteVisuals = new Map<string, THREE.Group>();
  const controlBondLines = new Map<string, THREE.Line>();
  const fairVisuals = new Map<string, THREE.Group>();
  const fieldBeaconVisuals = new Map<
    string,
    { group: THREE.Group; flameGroup: THREE.Group; smokePuffs: THREE.Mesh[]; light: THREE.PointLight; alertRing: THREE.Mesh }
  >();
  const skirmishVisuals = new Map<string, { group: THREE.Group; outer: THREE.Mesh; inner: THREE.Mesh }>();
  const skirmishOuterGeo = new THREE.RingGeometry(1.75, 2.2, 24);
  const skirmishInnerGeo = new THREE.RingGeometry(0.65, 1.05, 16);

  // --- Dynamic 3D weather particles (rain / snow) ---
  const weatherCount = 320;
  const weatherPos = new Float32Array(weatherCount * 3);
  for (let i = 0; i < weatherCount; i++) {
    weatherPos[i * 3] = (Math.sin(i * 12.9898) * 0.5) * 92;
    weatherPos[i * 3 + 1] = ((i * 37) % 100) * 0.34;
    weatherPos[i * 3 + 2] = (Math.cos(i * 78.233) * 0.5) * 92;
  }
  const weatherGeo = new THREE.BufferGeometry();
  weatherGeo.setAttribute('position', new THREE.BufferAttribute(weatherPos, 3));
  const weatherMat = new THREE.PointsMaterial({
    color: 0xdce8ef,
    size: 0.42,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });
  const weatherPoints = new THREE.Points(weatherGeo, weatherMat);
  weatherPoints.visible = false;
  scene.add(weatherPoints);

  // --- Subtle ambient fireflies/embers floating at dusk & night ---
  const fireflyCount = 64;
  const fireflyPos = new Float32Array(fireflyCount * 3);
  for (let i = 0; i < fireflyCount; i++) {
    const a = i * 2.3999;
    const rad = 12 + (i % 7) * 7;
    fireflyPos[i * 3] = Math.cos(a) * rad;
    fireflyPos[i * 3 + 1] = terrainHeightAt(Math.cos(a) * rad, Math.sin(a) * rad) + 1.2 + (i % 4) * 0.8;
    fireflyPos[i * 3 + 2] = Math.sin(a) * rad;
  }
  const fireflyGeo = new THREE.BufferGeometry();
  fireflyGeo.setAttribute('position', new THREE.BufferAttribute(fireflyPos, 3));
  const fireflyMat = new THREE.PointsMaterial({
    color: 0xffd27a,
    size: 0.45,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const fireflyPoints = new THREE.Points(fireflyGeo, fireflyMat);
  scene.add(fireflyPoints);

  // --- Animated Subjects (44 starting + dynamically arriving settlers) ---
  const subjectRigs = new Map<string, SubjectRig>();
  const subjectHitMeshes: THREE.Mesh[] = [];
  const removeSubjectHitMesh = (hitMesh: THREE.Mesh | undefined) => {
    if (!hitMesh) return;
    const idx = subjectHitMeshes.indexOf(hitMesh);
    if (idx >= 0) subjectHitMeshes.splice(idx, 1);
  };
  const spawnSubjectRig = (subj: WorldState['subjects'][number]): SubjectRig => {
    const wNow = getWorld();
    const fac = subj.factionId ? wNow.factions?.find((f) => f.id === subj.factionId) : undefined;
    const effSpecies = subj.species ?? fac?.primarySpecies ?? 'human';
    const rigKey = `${effSpecies}:${subj.undeadForm ?? ''}`;
    const rig = buildSubjectFigure(subj.silhouette, mats, effSpecies, subj.undeadForm);
    rig.group.userData = { subjectId: subj.id, rigKey };
    scene.add(rig.group);
    subjectRigs.set(subj.id, rig);

    const hit = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.75, 2.2, 6),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hit.position.y = 1.1;
    hit.userData = { subjectId: subj.id };
    rig.group.add(hit);
    rig.group.userData.hitMesh = hit;
    if (subj.alive) {
      subjectHitMeshes.push(hit);
    }
    return rig;
  };
  for (const subj of world.subjects) {
    spawnSubjectRig(subj);
  }

  // Track currently mounted WorldState reference so New World / Load Save resets all dynamic meshes cleanly (COH-02)
  let mountedWorldRef: WorldState = world;
  const resetSceneForWorldSwap = (nextWorld: WorldState) => {
    for (const rig of subjectRigs.values()) {
      scene.remove(rig.group);
    }
    subjectRigs.clear();
    subjectHitMeshes.length = 0;

    for (const rig of cartRigs.values()) scene.remove(rig.group);
    cartRigs.clear();
    for (const rig of bargeRigs.values()) scene.remove(rig.group);
    bargeRigs.clear();
    for (const rm of roadMeshes.values()) {
      scene.remove(rm);
      rm.geometry.dispose();
    }
    roadMeshes.clear();
    for (const camp of outpostVisuals.values()) scene.remove(camp.group);
    outpostVisuals.clear();
    for (const proxy of hubHitMeshes) {
      scene.remove(proxy);
      proxy.geometry.dispose();
      (proxy.material as THREE.Material).dispose();
    }
    hubHitMeshes.length = 0;
    for (const grp of expeditionSiteVisuals.values()) scene.remove(grp);
    expeditionSiteVisuals.clear();
    for (const line of controlBondLines.values()) {
      scene.remove(line);
      line.geometry.dispose();
      (line.material as THREE.Material).dispose();
    }
    controlBondLines.clear();
    for (const mesh of fairVisuals.values()) scene.remove(mesh);
    fairVisuals.clear();
    for (const vis of fieldBeaconVisuals.values()) scene.remove(vis.group);
    fieldBeaconVisuals.clear();
    for (const vis of skirmishVisuals.values()) {
      scene.remove(vis.group);
      (vis.outer.material as THREE.MeshBasicMaterial).dispose();
      (vis.inner.material as THREE.MeshBasicMaterial).dispose();
    }
    skirmishVisuals.clear();

    // Rebuild authoritative hub hit proxies, carts, barges, roads & subjects for nextWorld
    for (const hub of nextWorld.hubs) {
      const proxy = new THREE.Mesh(
        new THREE.CylinderGeometry(hub.radius * 0.65, hub.radius * 0.65, 6, 8),
        new THREE.MeshBasicMaterial({ visible: false }),
      );
      proxy.position.set(hub.pos.x, terrainHeightAt(hub.pos.x, hub.pos.z) + 3, hub.pos.z);
      proxy.userData = { hubId: hub.id };
      hubHitMeshes.push(proxy);
      scene.add(proxy);
    }
    for (const road of nextWorld.roads) {
      const rm = buildRoadMesh(road);
      roadMeshes.set(road.id, rm);
      scene.add(rm);
    }
    for (const cart of nextWorld.carts) {
      const rig = buildSupplyCart(mats);
      scene.add(rig.group);
      cartRigs.set(cart.id, rig);
    }
    for (const barge of nextWorld.barges ?? []) {
      const rig = buildRiverBarge(mats);
      scene.add(rig.group);
      bargeRigs.set(barge.id, rig);
    }
    for (const subj of nextWorld.subjects) {
      spawnSubjectRig(subj);
    }

    selectedSubjectId = null;
    transitionActive = false;
    camera.position.set(nextWorld.player.pos.x, nextWorld.player.y, nextWorld.player.pos.z);
    camera.rotation.set(nextWorld.player.pitch, nextWorld.player.yaw, 0);
    mountedWorldRef = nextWorld;
  };

  // --- Roadblock barricade visual (toggled by counterfactual eastRoadBlocked) ---
  const roadBlockGroup = new THREE.Group();
  const rb1 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.9, 0.45), mats.woodDark);
  rb1.position.y = 0.65;
  const rb2 = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 3.6, 6), mats.wood);
  rb2.rotation.z = Math.PI / 2;
  rb2.position.y = 1.25;
  roadBlockGroup.add(rb1, rb2);
  placeOnTerrain(roadBlockGroup, 25, -10.5, -0.45);
  roadBlockGroup.visible = false;

  // --- Input & Camera state ---
  let mode: 'title' | 'playing' | 'paused' = 'title';
  let selectedSubjectId: string | null = null;
  let dragging = false;
  let dragMoved = false;
  let lastPointerX = 0;
  let lastPointerY = 0;
  const keys = new Set<string>();
  const raycaster = new THREE.Raycaster();

  let targetCamPos = new THREE.Vector3(...CAMERA_PRESETS.tower.pos);
  let targetYaw = CAMERA_PRESETS.tower.yaw;
  let targetPitch = CAMERA_PRESETS.tower.pitch;
  let transitionActive = false;

  const setCameraPreset = (preset: PlayerState['cameraPreset']) => {
    const w = getWorld();
    w.player.cameraPreset = preset;
    if (preset !== 'free') {
      const p = CAMERA_PRESETS[preset];
      targetCamPos.set(...p.pos);
      targetYaw = p.yaw;
      targetPitch = p.pitch;
      transitionActive = true;
    }
  };

  const focusPosition = (x: number, z: number, heightOffset = 6.5, distance = 14) => {
    const w = getWorld();
    const clampedX = THREE.MathUtils.clamp(x, -PLAYABLE_WORLD_HALF, PLAYABLE_WORLD_HALF);
    const clampedZ = THREE.MathUtils.clamp(z, -PLAYABLE_WORLD_HALF, PLAYABLE_WORLD_HALF);
    const camX = THREE.MathUtils.clamp(clampedX + distance * 0.72, -PLAYABLE_WORLD_HALF, PLAYABLE_WORLD_HALF);
    const camZ = THREE.MathUtils.clamp(clampedZ + distance * 0.72, -PLAYABLE_WORLD_HALF, PLAYABLE_WORLD_HALF);
    const camY = Math.max(terrainHeightAt(camX, camZ) + 2.4, terrainHeightAt(clampedX, clampedZ) + heightOffset);
    w.player.cameraPreset = 'free';
    targetCamPos.set(camX, camY, camZ);
    targetYaw = Math.atan2(camX - clampedX, camZ - clampedZ);
    targetPitch = -Math.atan2(heightOffset - 1.2, Math.max(0.1, Math.hypot(camX - clampedX, camZ - clampedZ)));
    // For far cross-map jumps (>250m), leap near target immediately so transition arrives smoothly
    if (Math.hypot(w.player.pos.x - camX, w.player.pos.z - camZ) > 250) {
      w.player.pos.x = camX;
      w.player.pos.z = camZ;
      w.player.y = camY;
      w.player.yaw = targetYaw;
      w.player.pitch = targetPitch;
      transitionActive = false;
    } else {
      transitionActive = true;
    }
  };

  // Sync camera immediately to Tower preset on start
  camera.position.set(...CAMERA_PRESETS.tower.pos);
  camera.rotation.order = 'YXZ';
  camera.rotation.set(CAMERA_PRESETS.tower.pitch, CAMERA_PRESETS.tower.yaw, 0);

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
      return;
    }
    const k = e.key.toLowerCase();
    keys.add(k);
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'q', 'e'].includes(k)) {
      transitionActive = false;
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.key.toLowerCase());
  };
  const onBlur = () => {
    keys.clear();
    dragging = false;
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0 || mode !== 'playing') return;
    dragging = true;
    dragMoved = false;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!dragging || mode !== 'playing') return;
    const dx = e.clientX - lastPointerX;
    const dy = e.clientY - lastPointerY;
    if (Math.hypot(dx, dy) > 2) dragMoved = true;
    lastPointerX = e.clientX;
    lastPointerY = e.clientY;
    const w = getWorld();
    w.player.yaw -= dx * 0.0042;
    w.player.pitch = THREE.MathUtils.clamp(w.player.pitch - dy * 0.0036, -0.85, 0.72);
    w.player.cameraPreset = 'free';
    transitionActive = false;
  };
  const onPointerUp = (e: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    if (!dragMoved && mode === 'playing') {
      const rect = renderer.domElement.getBoundingClientRect();
      _ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_ndc, camera);
      const activeHits = raycaster
        .intersectObjects(subjectHitMeshes, false)
        .filter((h) => h.object.parent?.visible);
      if (activeHits.length > 0) {
        const sId = activeHits[0].object.userData.subjectId as string;
        selectedSubjectId = sId;
        callbacks.onSelectSubject(sId);
        return;
      }
      const hHits = raycaster.intersectObjects(hubHitMeshes, false);
      if (hHits.length > 0) {
        callbacks.onSelectHub(hHits[0].object.userData.hubId as string);
      }
    }
  };

  const onResize = () => {
    const w = container.clientWidth || window.innerWidth;
    const h = Math.max(1, container.clientHeight || window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  window.addEventListener('resize', onResize);
  renderer.domElement.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  let frameId = 0;
  let disposed = false;
  let lastNow = performance.now();
  let hudAccum = 0;
  let titleTourTime = 0;
  let lastNearestId: string | null = null;

  // Dynamic sky & fog colors mapped across 24-hour cycle
  const dawnSky = new THREE.Color('#c2cdc6');
  const noonSky = new THREE.Color('#a8bcc4');
  const duskSky = new THREE.Color('#b68b67');
  const nightSky = new THREE.Color('#1a222d');
  const curSky = new THREE.Color();

  function updateAtmosphere(w: WorldState): void {
    const h = w.hourOfDay;
    let sunIntensity = 2.0;
    if (h >= 5 && h < 9) {
      const t = (h - 5) / 4;
      curSky.copy(nightSky).lerp(dawnSky, t);
      sunIntensity = 0.4 + t * 1.65;
    } else if (h >= 9 && h < 17) {
      curSky.copy(dawnSky).lerp(noonSky, Math.sin(((h - 9) / 8) * Math.PI));
      sunIntensity = 2.05;
    } else if (h >= 17 && h < 20.5) {
      const t = (h - 17) / 3.5;
      curSky.copy(noonSky).lerp(duskSky, Math.sin(t * Math.PI * 0.8));
      if (t > 0.6) curSky.lerp(nightSky, (t - 0.6) / 0.4);
      sunIntensity = Math.max(0.25, 1.85 * (1 - t * 0.82));
    } else {
      curSky.copy(nightSky);
      sunIntensity = 0.25;
    }

    const rainTint = new THREE.Color('#7c8b90');
    const snowTint = new THREE.Color('#cfd8dc');
    if (w.weather === 'rain') curSky.lerp(rainTint, 0.55);
    else if (w.weather === 'snow') curSky.lerp(snowTint, 0.55);

    (scene.background as THREE.Color).copy(curSky);
    fog.color.copy(curSky);
    const weatherFogBoost = w.weather === 'rain' ? 0.0028 : w.weather === 'snow' ? 0.0036 : 0;
    const altAboveGround = Math.max(0, camera.position.y - terrainHeightAt(camera.position.x, camera.position.z));
    const altFogScale = Math.max(0.28, 1 - altAboveGround / 280);
    fog.density = (0.0036 + w.ablation.mistDensity * 0.0056 + weatherFogBoost) * altFogScale;
    valleyMistMat.opacity = Math.min(0.28, 0.06 + w.ablation.mistDensity * 0.12);
    valleyMistMat.color.copy(curSky).lerp(dawnSky, 0.4);

    // Subtle seasonal foliage tinting
    mats.foliageA.color.setHex(
      w.season === 'autumn' ? 0x8a743b : w.season === 'winter' ? 0x8e9a92 : w.season === 'summer' ? 0x527239 : 0x5f7443,
    );
    mats.foliageB.color.setHex(
      w.season === 'autumn' ? 0x73532d : w.season === 'winter' ? 0x78857d : w.season === 'summer' ? 0x3f5e2f : 0x485c37,
    );

    const sunAngle = ((h - 6) / 12) * Math.PI;
    const camCx = w.player.pos.x;
    const camCz = w.player.pos.z;
    sunLight.position.set(camCx + Math.cos(sunAngle) * 58, Math.max(10, Math.sin(sunAngle) * 56), camCz + 28);
    if (!sunLight.target.parent) scene.add(sunLight.target);
    sunLight.target.position.set(camCx, terrainHeightAt(camCx, camCz), camCz);
    sunLight.intensity = sunIntensity * (w.weather === 'rain' ? 0.65 : w.weather === 'snow' ? 0.85 : 1);
    hemiLight.intensity = 0.35 + sunIntensity * 0.34;
    sunLight.color.setHex(h > 16.5 && h < 20 ? 0xffbb7a : h < 8 ? 0xffdfb0 : 0xfff0d4);
  }

  function updateVisualActors(w: WorldState, animTime: number): void {
    // Dynamic road ribbon spawning when new emergent outposts connect back to valley
    for (const road of w.roads) {
      if (!roadMeshes.has(road.id)) {
        const rm = buildRoadMesh(road);
        roadMeshes.set(road.id, rm);
        scene.add(rm);
      }
    }

    // Carts (spawn dynamic rigs if new outpost carts were added at runtime)
    for (const cart of w.carts) {
      let rig = cartRigs.get(cart.id);
      if (!rig) {
        rig = buildSupplyCart(mats);
        scene.add(rig.group);
        cartRigs.set(cart.id, rig);
      }
      const y = terrainHeightAt(cart.pos.x, cart.pos.z);
      rig.group.position.set(cart.pos.x, y, cart.pos.z);
      rig.group.rotation.y = cart.heading;
      for (const wheel of rig.wheels) {
        wheel.rotation.x = cart.wheelPhase;
      }
      rig.cargoGrain.visible = cart.cargo.grain > 0;
      rig.cargoTimber.visible = cart.cargo.timber > 0;
      rig.cargoStone.visible = cart.cargo.stone > 0;
    }

    // River flood level surge (smooth vertical rise with zero geometry rebuild)
    const floodOffset = w.riverFloodLevel ?? 0;
    riverMesh.position.y = floodOffset;

    // River Barges gliding smoothly along the carved water channel
    for (const barge of w.barges ?? []) {
      let rig = bargeRigs.get(barge.id);
      if (!rig) {
        rig = buildRiverBarge(mats);
        scene.add(rig.group);
        bargeRigs.set(barge.id, rig);
      }
      const bz = riverCenterZ(barge.x);
      const slopeZ = (riverCenterZ(barge.x + 1.2) - riverCenterZ(barge.x - 1.2)) / 2.4;
      const heading = Math.atan2(-slopeZ * barge.direction, barge.direction);
      rig.group.position.set(
        barge.x,
        WATER_LEVEL + floodOffset + 0.08 + Math.sin(animTime * 2.1 + barge.x * 0.2) * 0.05,
        bz,
      );
      rig.group.rotation.y = heading;
      rig.group.rotation.z = Math.sin(animTime * 1.6 + barge.x) * 0.035;
      rig.cargoGrain.visible = barge.cargo.grain > 0;
      rig.cargoTimber.visible = barge.cargo.timber > 0;
    }

    // Dynamic 3D rain / snow particles centered around player camera
    const isRain = w.weather === 'rain';
    const isSnow = w.weather === 'snow';
    weatherPoints.visible = isRain || isSnow;
    if (weatherPoints.visible) {
      weatherMat.size = isSnow ? 0.56 : 0.28;
      weatherMat.color.setHex(isSnow ? 0xf2f6f8 : 0xa6c1cc);
      weatherMat.opacity = isSnow ? 0.85 : 0.58;
      const fallSpeed = isSnow ? 3.2 : 16.5;
      const attr = weatherGeo.attributes.position as THREE.BufferAttribute;
      const isSimRunning = mode !== 'paused' && (w.ablation?.timeSpeed ?? 1) > 0;
      if (isSimRunning) {
        for (let i = 0; i < weatherCount; i++) {
          let py = attr.getY(i) - fallSpeed * 0.016;
          if (py < 0) py = 32;
          attr.setY(i, py);
          if (isSnow) {
            attr.setX(i, attr.getX(i) + Math.sin(animTime * 1.3 + i) * 0.025);
          }
        }
        attr.needsUpdate = true;
      }
      weatherPoints.position.set(w.player.pos.x, Math.max(0, w.player.y - 12), w.player.pos.z);
    }

    // Roadblock visual
    roadBlockGroup.visible = w.ablation.eastRoadBlocked;

    // Subjects
    let nearestId: string | null = null;
    let nearestDist = 999;

    for (const subj of w.subjects) {
      const facNow = subj.factionId ? w.factions?.find((f) => f.id === subj.factionId) : undefined;
      const effSpecies = subj.species ?? facNow?.primarySpecies ?? 'human';
      const wantKey = `${effSpecies}:${subj.undeadForm ?? ''}`;
      let rig = subjectRigs.get(subj.id);
      if (rig && rig.group.userData?.rigKey !== wantKey) {
        removeSubjectHitMesh(rig.group.userData?.hitMesh as THREE.Mesh | undefined);
        scene.remove(rig.group);
        rig = undefined;
      }
      if (!rig) {
        rig = spawnSubjectRig(subj);
      }
      rig.group.visible = subj.alive;
      const hitMesh = rig.group.userData?.hitMesh as THREE.Mesh | undefined;
      if (!subj.alive) {
        removeSubjectHitMesh(hitMesh);
        continue;
      } else if (hitMesh && !subjectHitMeshes.includes(hitMesh)) {
        subjectHitMeshes.push(hitMesh);
      }

      const y = terrainHeightAt(subj.pos.x, subj.pos.z);
      rig.group.position.set(subj.pos.x, y, subj.pos.z);
      rig.group.rotation.y = subj.heading;

      // Authoritative equipment visual sync (real equipped slots, weapon/tool subtypes, footwear, cloak, headgear, belt pouch)
      if (w.tick % 12 === 0 || !rig.group.userData?.eqInit) {
        const eqVis = getNpcVisualEquipmentSummary(w, subj);
        let bpMesh = rig.group.userData?.equippedBackpackMesh as THREE.Mesh | undefined;
        if (!bpMesh) {
          bpMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.24), mats.woodDark);
          bpMesh.position.set(0, 1.02, -0.32);
          bpMesh.castShadow = true;
          rig.group.add(bpMesh);
          rig.group.userData.equippedBackpackMesh = bpMesh;
        }
        bpMesh.visible = eqVis.hasBackpack;

        let luxMesh = rig.group.userData?.luxuryBadgeMesh as THREE.Mesh | undefined;
        if (!luxMesh) {
          luxMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), mats.goldBrass);
          luxMesh.position.set(0, 1.48, 0.24);
          rig.group.add(luxMesh);
          rig.group.userData.luxuryBadgeMesh = luxMesh;
        }
        luxMesh.visible = eqVis.hasLuxuryGarment;

        const applyCondTint = (mat: THREE.MeshStandardMaterial, baseHex: number, cond: string) => {
          if (cond === 'broken') mat.color.setHex(0x4a2f2a);
          else if (cond === 'damaged') mat.color.setHex(baseHex).multiplyScalar(0.68);
          else if (cond === 'worn') mat.color.setHex(baseHex).multiplyScalar(0.84);
          else mat.color.setHex(baseHex);
        };

        let armorMesh = rig.group.userData?.equippedArmorMesh as THREE.Mesh | undefined;
        if (!armorMesh) {
          armorMesh = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 0.34), mats.iron.clone());
          armorMesh.position.set(0, 1.05, 0);
          rig.group.add(armorMesh);
          rig.group.userData.equippedArmorMesh = armorMesh;
        }
        armorMesh.visible = eqVis.hasArmor;
        if (eqVis.hasArmor) {
          applyCondTint(armorMesh.material as THREE.MeshStandardMaterial, 0x7c838a, eqVis.armorCondition);
        }

        // Sync truthful body clothing color onto cloned torso material
        if (rig.torso && rig.torso.material instanceof THREE.MeshStandardMaterial) {
          rig.torso.material.color.setHex(eqVis.bodyColorHex);
        }

        let headgearMesh = rig.group.userData?.equippedHeadgearMesh as THREE.Mesh | undefined;
        if (!headgearMesh) {
          headgearMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.18, 6), mats.woodDark.clone());
          headgearMesh.position.set(0, 1.88, 0);
          rig.group.add(headgearMesh);
          rig.group.userData.equippedHeadgearMesh = headgearMesh;
        }
        headgearMesh.visible = eqVis.hasHeadwear;
        if (eqVis.hasHeadwear) {
          (headgearMesh.material as THREE.MeshStandardMaterial).color.setHex(eqVis.headwearColorHex);
        }

        let cloakMesh = rig.group.userData?.equippedCloakMesh as THREE.Mesh | undefined;
        if (!cloakMesh) {
          cloakMesh = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.78, 0.08), mats.stoneDark.clone());
          cloakMesh.position.set(0, 0.96, -0.22);
          cloakMesh.rotation.x = 0.12;
          rig.group.add(cloakMesh);
          rig.group.userData.equippedCloakMesh = cloakMesh;
        }
        cloakMesh.visible = eqVis.hasCloak;
        if (eqVis.hasCloak) {
          (cloakMesh.material as THREE.MeshStandardMaterial).color.setHex(eqVis.cloakColorHex);
        }

        let beltPouchMesh = rig.group.userData?.equippedBeltPouchMesh as THREE.Mesh | undefined;
        if (!beltPouchMesh) {
          beltPouchMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.14), mats.wood);
          beltPouchMesh.position.set(0.29, 0.78, 0.08);
          rig.group.add(beltPouchMesh);
          rig.group.userData.equippedBeltPouchMesh = beltPouchMesh;
        }
        beltPouchMesh.visible = eqVis.hasBeltPouch;

        let bootLMesh = rig.group.userData?.equippedBootLMesh as THREE.Mesh | undefined;
        let bootRMesh = rig.group.userData?.equippedBootRMesh as THREE.Mesh | undefined;
        if (!bootLMesh || !bootRMesh) {
          const bootMat = mats.woodDark.clone();
          bootLMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.28), bootMat);
          bootLMesh.position.set(0, -0.34, 0.06);
          rig.legL.add(bootLMesh);
          bootRMesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.28), bootMat);
          bootRMesh.position.set(0, -0.34, 0.06);
          rig.legR.add(bootRMesh);
          rig.group.userData.equippedBootLMesh = bootLMesh;
          rig.group.userData.equippedBootRMesh = bootRMesh;
        }
        bootLMesh.visible = eqVis.hasFootwear;
        bootRMesh.visible = eqVis.hasFootwear;
        if (eqVis.hasFootwear) {
          (bootLMesh.material as THREE.MeshStandardMaterial).color.setHex(eqVis.footwearColorHex);
        }

        let gloveMesh = rig.group.userData?.equippedGloveMesh as THREE.Mesh | undefined;
        if (!gloveMesh) {
          gloveMesh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), mats.woodDark);
          gloveMesh.position.set(0, -0.26, 0.04);
          rig.armR.add(gloveMesh);
          rig.group.userData.equippedGloveMesh = gloveMesh;
        }
        gloveMesh.visible = eqVis.hasGloves;

        // Composite weapon/tool group with cloned per-rig materials & real draw/stow reparenting
        let wGrp = rig.group.userData?.equippedWeaponGroup as THREE.Group | undefined;
        if (!wGrp) {
          wGrp = new THREE.Group();
          const ironMat = mats.iron.clone();
          const woodMat = mats.wood.clone();
          const woodDarkMat = mats.woodDark.clone();
          wGrp.userData.ironMat = ironMat;
          wGrp.userData.woodMat = woodMat;
          wGrp.userData.woodDarkMat = woodDarkMat;

          const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 1.15, 5), woodMat);
          haft.name = 'haft';
          wGrp.add(haft);

          const axeHead = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.28), ironMat);
          axeHead.name = 'head_axe';
          axeHead.position.set(0, 0.44, 0.12);
          wGrp.add(axeHead);

          const pickHead = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.09, 0.56), ironMat);
          pickHead.name = 'head_pickaxe';
          pickHead.position.set(0, 0.48, 0.04);
          wGrp.add(pickHead);

          const hammerHead = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.3), woodDarkMat);
          hammerHead.name = 'head_hammer';
          hammerHead.position.set(0, 0.48, 0.02);
          wGrp.add(hammerHead);

          const sawBlade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.58), ironMat);
          sawBlade.name = 'head_saw';
          sawBlade.position.set(0, 0.24, 0.26);
          wGrp.add(sawBlade);

          const shovelHead = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.05), ironMat);
          shovelHead.name = 'head_shovel';
          shovelHead.position.set(0, 0.52, 0.03);
          wGrp.add(shovelHead);

          const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.92, 0.12), ironMat);
          blade.name = 'head_sword';
          blade.position.set(0, 0.35, 0.06);
          wGrp.add(blade);

          const guard = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.08), mats.goldBrass);
          guard.name = 'head_sword_guard';
          guard.position.set(0, -0.08, 0.06);
          wGrp.add(guard);

          const spearTip = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.34, 4), ironMat);
          spearTip.name = 'head_spear';
          spearTip.position.set(0, 0.72, 0);
          wGrp.add(spearTip);

          const knifeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.36, 0.08), ironMat);
          knifeBlade.name = 'head_knife';
          knifeBlade.position.set(0, 0.22, 0.04);
          wGrp.add(knifeBlade);

          rig.group.userData.equippedWeaponGroup = wGrp;
          rig.group.userData.weaponAttachMode = 'none';
        }

        const attachMode = eqVis.hasWeapon ? eqVis.attachmentPoint : 'none';
        wGrp.visible = attachMode !== 'none';
        if (attachMode !== 'none') {
          if (rig.group.userData.weaponAttachMode !== attachMode) {
            if (attachMode === 'hand_r') {
              rig.armR.add(wGrp);
              wGrp.position.set(0.04, -0.2, 0.22);
              wGrp.rotation.set(0.45, 0, 0);
            } else if (attachMode === 'belt') {
              rig.group.add(wGrp);
              wGrp.position.set(-0.28, 0.72, 0.06);
              wGrp.rotation.set(Math.PI / 2.2, 0.15, 0.22);
            } else {
              // Stowed diagonally on back
              rig.group.add(wGrp);
              wGrp.position.set(0.02, 1.06, -0.24);
              wGrp.rotation.set(0.14, 0, 0.58);
            }
            rig.group.userData.weaponAttachMode = attachMode;
          }

          const ironMat = wGrp.userData.ironMat as THREE.MeshStandardMaterial | undefined;
          const woodMat = wGrp.userData.woodMat as THREE.MeshStandardMaterial | undefined;
          const woodDarkMat = wGrp.userData.woodDarkMat as THREE.MeshStandardMaterial | undefined;
          if (ironMat) applyCondTint(ironMat, 0x8b929a, eqVis.weaponCondition);
          if (woodMat) applyCondTint(woodMat, 0x8c6239, eqVis.weaponCondition);
          if (woodDarkMat) applyCondTint(woodDarkMat, 0x5c3e24, eqVis.weaponCondition);

          const st = eqVis.weaponSubtype;
          const setVis = (name: string, v: boolean) => {
            const obj = wGrp!.getObjectByName(name);
            if (obj) obj.visible = v;
          };
          setVis('haft', st !== 'sword' && st !== 'knife');
          setVis('head_axe', st === 'axe');
          setVis('head_pickaxe', st === 'pickaxe');
          setVis('head_hammer', st === 'hammer');
          setVis('head_saw', st === 'saw');
          setVis('head_shovel', st === 'shovel');
          setVis('head_sword', st === 'sword');
          setVis('head_sword_guard', st === 'sword');
          setVis('head_spear', st === 'spear');
          setVis('head_knife', st === 'knife');
        }

        rig.group.userData.eqInit = true;
        rig.group.userData.visualEquipment = eqVis;
      }

      const eqCached = rig.group.userData?.visualEquipment as {
        twoHanded?: boolean;
      } | undefined;
      // Zero-lag every-frame live animation & carried cargo contract (COH-09 / COH-10)
      const liveAnim = resolveNpcLiveAnimState(w, subj);
      const taskAnim = liveAnim.activeTaskAnim;
      const twoHanded = Boolean(eqCached?.twoHanded);
      const isWounded = liveAnim.isWounded;
      const fearCrouch = liveAnim.fearLevel > 0.55 && taskAnim !== 'combat' ? (liveAnim.fearLevel - 0.55) * 0.35 : 0;
      const aggLean = liveAnim.aggressionLevel > 0.65 && taskAnim === 'combat' ? 0.08 : 0;
      const fatigueHunch = liveAnim.fatigueRatio > 0.72 ? 0.14 : 0;
      const speedMag = Math.hypot(subj.vel.x, subj.vel.z);
      const swing = speedMag > 0.2 ? Math.sin(subj.gaitPhase) * (taskAnim === 'flee' ? 0.62 : isWounded ? 0.28 : 0.42) : 0;

      // Sync physical carried cargo mesh in hands directly from authoritative WorldState
      const cargoGrp = rig.carriedCargoGroup;
      if (cargoGrp) {
        const matName = liveAnim.carriedMaterial;
        cargoGrp.visible = Boolean(matName && taskAnim === 'carry');
        if (cargoGrp.visible && matName) {
          for (const child of cargoGrp.children) {
            child.visible = child.name === `cargo_${matName}`;
          }
          const cScale = Math.max(0.75, Math.min(1.25, 0.75 + liveAnim.carriedAmount * 0.06));
          cargoGrp.scale.setScalar(cScale);
        }
      }

      rig.legL.rotation.x = swing;
      rig.legR.rotation.x = -swing;
      rig.armR.rotation.x = -swing * 0.45 + (subj.talkPulse > 0.15 ? -0.35 : 0);
      if (rig.armL) {
        rig.armL.rotation.x = swing * 0.45 + (subj.talkPulse > 0.15 ? -0.2 : 0);
      }
      rig.group.rotation.x = fatigueHunch + fearCrouch + aggLean;
      rig.group.rotation.z = isWounded ? 0.08 + Math.sin(subj.gaitPhase) * 0.03 : 0;
      if (rig.head) {
        rig.head.rotation.y =
          liveAnim.fearLevel > 0.62 ? Math.sin(animTime * 4.5 + subj.gaitPhase) * 0.28 : 0;
      }

      // Action-synced animation driven directly by live simulation state (COH-10)
      if (liveAnim.isDetained) {
        // Hands bound behind/front & downcast posture while detained
        rig.armR.rotation.x = 0.35;
        if (rig.armL) rig.armL.rotation.x = 0.35;
        rig.group.rotation.x = 0.18;
      } else if (taskAnim === 'sleep') {
        rig.group.rotation.x = -Math.PI / 2.25;
        rig.group.rotation.z = 0;
        rig.group.position.y = y + 0.18;
      } else if (taskAnim === 'rest') {
        // Seated/crouched rest posture
        rig.group.position.y = y - 0.18;
        rig.legL.rotation.x = -0.65;
        rig.legR.rotation.x = -0.65;
        rig.armR.rotation.x = -0.28;
        if (rig.armL) rig.armL.rotation.x = -0.28;
        rig.group.rotation.x = 0.12;
      } else if (taskAnim === 'eat' || taskAnim === 'drink') {
        // Hand raising food/vessel rhythmically toward mouth
        const sipPulse = Math.sin(animTime * (taskAnim === 'drink' ? 4.2 : 6.0) + subj.gaitPhase);
        rig.armR.rotation.x = -1.35 + sipPulse * 0.25;
        if (rig.armL) rig.armL.rotation.x = -0.45;
        rig.group.rotation.x = taskAnim === 'drink' ? -0.08 + sipPulse * 0.05 : 0.06;
      } else if (taskAnim === 'flee') {
        // Urgent forward sprint lean + pumping arms
        const sprintPulse = Math.sin(animTime * 13.0 + subj.gaitPhase);
        rig.group.rotation.x = 0.28;
        rig.armR.rotation.x = -0.95 + sprintPulse * 0.72;
        if (rig.armL) rig.armL.rotation.x = -0.95 - sprintPulse * 0.72;
      } else if (taskAnim === 'craft') {
        // Deliberate rhythmic hammer/stitching workbench motion
        const craftPulse = Math.sin(animTime * 8.4 + subj.gaitPhase);
        rig.group.rotation.x = 0.16 + fatigueHunch;
        rig.armR.rotation.x = -1.05 + craftPulse * 0.48;
        if (rig.armL) rig.armL.rotation.x = -0.82;
      } else if (taskAnim === 'patrol') {
        // Upright vigilant guard stride with slight weapon-ready raise
        rig.group.rotation.x = -0.03;
        rig.armR.rotation.x = -0.58 - swing * 0.2;
        if (rig.armL) rig.armL.rotation.x = swing * 0.35;
      } else if (taskAnim === 'chop' || taskAnim === 'mine' || taskAnim === 'build') {
        const workPulse = Math.sin(animTime * (taskAnim === 'mine' ? 7.5 : 9.2) + subj.gaitPhase);
        rig.armR.rotation.x = -1.25 + workPulse * 0.85;
        if (rig.armL) rig.armL.rotation.x = twoHanded ? -1.1 + workPulse * 0.75 : -0.35;
        rig.group.rotation.x = (taskAnim === 'mine' ? 0.2 : 0.12 + Math.max(0, workPulse) * 0.08) + fatigueHunch;
      } else if (taskAnim === 'farm') {
        const hoePulse = Math.sin(animTime * 5.8 + subj.gaitPhase);
        rig.group.rotation.x = 0.28 + hoePulse * 0.06 + fatigueHunch;
        rig.armR.rotation.x = -0.95 + hoePulse * 0.45;
        if (rig.armL) rig.armL.rotation.x = twoHanded ? -0.88 + hoePulse * 0.4 : -0.28;
      } else if (taskAnim === 'carry') {
        rig.armR.rotation.x = -0.86;
        if (rig.armL) rig.armL.rotation.x = -0.86;
        rig.group.rotation.x = 0.09 + fatigueHunch;
      } else if (taskAnim === 'combat') {
        const fightPulse = Math.sin(animTime * 11.5 + subj.gaitPhase);
        rig.armR.rotation.x = -1.3 + fightPulse * 0.65;
        if (rig.armL) rig.armL.rotation.x = twoHanded ? -1.15 + fightPulse * 0.55 : -0.55;
        rig.group.rotation.x = 0.22 + fatigueHunch + aggLean;
      } else if (taskAnim === 'social') {
        const talkPulse = Math.sin(animTime * 6.5 + subj.gaitPhase);
        rig.armR.rotation.x = -0.62 + talkPulse * 0.26;
        if (rig.armL) rig.armL.rotation.x = -0.38 - talkPulse * 0.18;
      }

      // Integrated physiology & directional combat 3D posture sync (prone / unconscious / rising / bandaging / strike)
      const phys = subj.physiology;
      if (phys) {
        if (phys.consciousness === 'unconscious' || phys.posture === 'incapacitated') {
          rig.group.rotation.x = -Math.PI / 2.05;
          rig.group.rotation.z = 0.22;
          rig.group.position.y = y + 0.16;
          rig.legL.rotation.x = 0.08;
          rig.legR.rotation.x = -0.06;
          rig.armR.rotation.x = -0.18;
          if (rig.armL) rig.armL.rotation.x = 0.16;
        } else if (phys.posture === 'prone') {
          rig.group.rotation.x = -Math.PI / 2.18;
          rig.group.rotation.z = 0.1;
          rig.group.position.y = y + 0.2;
          rig.armR.rotation.x = -0.55;
          if (rig.armL) rig.armL.rotation.x = -0.42;
        } else if (phys.posture === 'trying_to_rise') {
          const risePulse = Math.sin(animTime * 7.2 + subj.gaitPhase) * 0.12;
          rig.group.rotation.x = -0.78 + risePulse;
          rig.group.position.y = y - 0.12;
          rig.legL.rotation.x = -0.72;
          rig.legR.rotation.x = -0.45;
          rig.armR.rotation.x = -1.1;
          if (rig.armL) rig.armL.rotation.x = -1.0;
        } else if (phys.bandagingProgress > 0 && phys.bandagingProgress < 1) {
          const wrapPulse = Math.sin(animTime * 8.0 + subj.gaitPhase);
          rig.group.position.y = y - 0.14;
          rig.group.rotation.x = 0.32;
          rig.armR.rotation.x = -1.02 + wrapPulse * 0.22;
          if (rig.armL) rig.armL.rotation.x = -0.94 - wrapPulse * 0.22;
        } else if (phys.lastStrikeTick !== undefined && w.tick - phys.lastStrikeTick <= 2) {
          const swingPulse = Math.sin(animTime * 16.0 + subj.gaitPhase);
          rig.group.rotation.x = 0.28;
          rig.armR.rotation.x = -1.72 + swingPulse * 0.45;
          if (rig.armL) rig.armL.rotation.x = -0.62;
        } else if (phys.weaknessTier === 'critical' || phys.weaknessTier === 'weakened') {
          rig.group.rotation.x += phys.weaknessTier === 'critical' ? 0.24 : 0.12;
          rig.group.rotation.z = 0.11 + Math.sin(subj.gaitPhase * 0.7) * 0.04;
        }
      }

      // Active RZX card activation animation pose (LOD: full motion within 180m of camera)
      const camDist = Math.hypot(subj.pos.x - w.player.pos.x, subj.pos.z - w.player.pos.z);
      if (camDist <= 180) {
        const anim = w.activeNpcAnimations?.find((a) => a.actorId === subj.id && a.expiresTick > w.tick && a.outcome !== 'interrupted');
        if (anim) {
          const pulse = Math.sin(animTime * 9.0 + subj.gaitPhase);
          switch (anim.tag) {
            case 'alarm_wave':
            case 'rally_arms':
              rig.armR.rotation.x = -2.1 + pulse * 0.35;
              if (rig.armL) rig.armL.rotation.x = -1.75 - pulse * 0.25;
              rig.group.rotation.x = -0.05;
              break;
            case 'necro_channel':
              rig.armR.rotation.x = -1.55 + pulse * 0.2;
              if (rig.armL) rig.armL.rotation.x = -1.45 - pulse * 0.2;
              rig.group.rotation.x = 0.08 * pulse;
              break;
            case 'threat_lunge':
            case 'chase_lean':
              rig.group.rotation.x = 0.24;
              rig.armR.rotation.x = -1.2 + pulse * 0.4;
              break;
            case 'retreat_step':
              rig.group.rotation.x = -0.14;
              rig.armR.rotation.x = -0.7;
              break;
            case 'ward_stance':
            case 'guard_block':
            case 'observe_watch':
              rig.armR.rotation.x = -0.85;
              break;
            case 'proclaim_decree':
              rig.armR.rotation.x = -1.75;
              break;
            case 'refuse_shake':
              rig.group.rotation.y += Math.sin(animTime * 14) * 0.25;
              break;
            case 'steal_swipe':
              rig.group.rotation.x = 0.2;
              rig.armR.rotation.x = -0.6 + pulse * 0.5;
              break;
            case 'council_talk':
              rig.armR.rotation.x = -0.7 + pulse * 0.22;
              break;
            default:
              rig.armR.rotation.x = -0.75 + pulse * 0.2;
              break;
          }
        }
      }

      // Visual talk ring & selected ring
      const tMat = rig.talkRing.material as THREE.MeshBasicMaterial;
      tMat.opacity = subj.talkPulse * 0.72;
      const sScale = 1 + (1 - subj.talkPulse) * 0.45;
      rig.talkRing.scale.setScalar(subj.talkPulse > 0.05 ? sScale : 1);

      const selMat = rig.selectRing.material as THREE.MeshBasicMaterial;
      if (subj.id === selectedSubjectId) {
        selMat.color.setHex(0xede3c8);
        selMat.opacity = 0.9;
      } else {
        const fac = subj.factionId ? w.factions?.find((f) => f.id === subj.factionId) : undefined;
        const isLeader = w.hubs.some((h) => h.leaderId === subj.id);
        if (fac && fac.control === 'autonomous') {
          selMat.color.set(fac.color);
          selMat.opacity = isLeader ? 0.72 : 0.48;
        } else if (isLeader) {
          selMat.color.setHex(0xd9b56a);
          selMat.opacity = 0.46;
        } else {
          selMat.opacity = 0;
        }
      }

      // Amber diamond floating softly above couriers carrying messages
      rig.courierMarker.visible = subj.carriedMessageIds.length > 0;
      if (rig.courierMarker.visible) {
        rig.courierMarker.position.y = 2.32 + Math.sin(animTime * 4.2 + subj.gaitPhase) * 0.1;
        rig.courierMarker.rotation.y = animTime * 2.2;
      }

      const dPlayer = Math.hypot(subj.pos.x - w.player.pos.x, subj.pos.z - w.player.pos.z);
      if (dPlayer < nearestDist) {
        nearestDist = dPlayer;
        nearestId = subj.id;
      }
    }

    // Sync static hub groups strictly against authoritative w.hubs (COH-04: hide absent/non-human hubs & deform ruined hubs!)
    const activeHubById = new Map(w.hubs.map((h) => [h.id, h]));
    for (const [hubId, staticGroup] of staticHubGroups.entries()) {
      const h = activeHubById.get(hubId);
      if (!h) {
        staticGroup.visible = false;
        continue;
      }
      const facH = h.factionId ? w.factions?.find((f) => f.id === h.factionId) : undefined;
      const effSp = h.foundingSpecies ?? facH?.primarySpecies ?? 'human';
      const isNonHuman =
        h.siteType === 'barrow' || h.siteType === 'orc-camp' || h.siteType === 'elf-settlement' || effSp !== 'human';
      staticGroup.visible = !isNonHuman;
      if (staticGroup.visible) {
        const isRuinedHub = h.lifecycleStatus === 'ruins' || h.lifecycleStatus === 'destroyed';
        const deg = isRuinedHub ? 0.85 : Math.min(1, h.degradationLevel ?? 0);
        staticGroup.scale.y = deg > 0.25 ? Math.max(0.45, 1 - deg * 0.45) : 1;
        staticGroup.rotation.z = deg > 0.25 ? deg * 0.08 : 0;
      }
    }

    // Dynamic faction-typed outpost/barrow/orc-camp/elf-spire spawning: REPLACES static human hub mesh when species differs!
    for (const hub of w.hubs) {
      const fac = hub.factionId ? w.factions?.find((f) => f.id === hub.factionId) : undefined;
      const effSpecies = hub.foundingSpecies ?? fac?.primarySpecies ?? 'human';
      const isNonHumanSite =
        hub.siteType === 'barrow' ||
        hub.siteType === 'orc-camp' ||
        hub.siteType === 'elf-settlement' ||
        effSpecies !== 'human';
      if ((hub.isEmergent || hub.kind === 'outpost' || isNonHumanSite) && !outpostVisuals.has(hub.id)) {
        const visualType =
          hub.siteType === 'barrow' || effSpecies === 'undead'
            ? 'barrow'
            : hub.siteType === 'orc-camp' || effSpecies === 'orc'
              ? 'orc-camp'
              : hub.siteType === 'elf-settlement' || effSpecies === 'elf'
                ? 'elf-settlement'
                : 'outpost';
        const camp =
          visualType === 'barrow'
            ? buildBarrowMound(mats)
            : visualType === 'orc-camp'
              ? buildOrcCamp(mats)
              : visualType === 'elf-settlement'
                ? buildElvenSpire(mats)
                : buildOutpostCamp(mats);
        placeOnTerrain(camp.group, hub.pos.x, hub.pos.z, hub.pos.x * 0.1);
        camp.group.traverse((c) => {
          if ((c as THREE.Mesh).isMesh && c.name === 'banner-flag') {
            const mesh = c as THREE.Mesh;
            if (effSpecies && mesh.material instanceof THREE.MeshStandardMaterial) {
              const tinted = mesh.material.clone();
              tinted.color.set(SPECIES_BIOLOGY[effSpecies].tintHex);
              mesh.material = tinted;
            }
            bannerMeshes.push(mesh);
          }
        });
        outpostVisuals.set(hub.id, camp);

        const proxy = new THREE.Mesh(
          new THREE.CylinderGeometry(hub.radius * 0.65, hub.radius * 0.65, 6, 8),
          new THREE.MeshBasicMaterial({ visible: false }),
        );
        proxy.position.set(hub.pos.x, terrainHeightAt(hub.pos.x, hub.pos.z) + 3, hub.pos.z);
        proxy.userData = { hubId: hub.id };
        hubHitMeshes.push(proxy);
        scene.add(proxy);
      }
      const existingOutpost = outpostVisuals.get(hub.id);
      if (existingOutpost && (hub.degradationLevel ?? 0) > 0.25) {
        const deg = Math.min(1, hub.degradationLevel ?? 0);
        existingOutpost.group.scale.y = Math.max(0.55, 1 - deg * 0.38);
        existingOutpost.group.rotation.z = deg * 0.12;
      }
    }
    for (const camp of outpostVisuals.values()) {
      camp.flame.scale.set(1, 0.88 + Math.sin(animTime * 10.5) * 0.16, 1);
    }

    // Dynamic cemetery & battlefield 3D markers
    for (const cem of w.cemeteries ?? []) {
      const key = `cem:${cem.id}`;
      if (!expeditionSiteVisuals.has(key)) {
        const m = buildCemeteryMarker(mats);
        placeOnTerrain(m, cem.pos.x, cem.pos.z, 0.15);
        expeditionSiteVisuals.set(key, m);
      }
    }
    for (const bf of w.battlefields ?? []) {
      const key = `bf:${bf.id}`;
      if (!expeditionSiteVisuals.has(key)) {
        const m = buildBattlefieldMarker(mats);
        placeOnTerrain(m, bf.pos.x, bf.pos.z, 0.1);
        expeditionSiteVisuals.set(key, m);
      }
    }

    // Physical necromantic objects (barrows, bone altars, curse stones)
    for (const obj of w.necromanticObjects ?? []) {
      const key = `necro:${obj.id}`;
      let grp = expeditionSiteVisuals.get(key);
      if (obj.status === 'destroyed' || obj.status === 'cleansed') {
        if (grp) {
          scene.remove(grp);
          expeditionSiteVisuals.delete(key);
        }
        continue;
      }
      if (!grp) {
        grp = new THREE.Group();
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.45, 0.85, 3.8, 6),
          new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.72, emissive: 0x2f1948, emissiveIntensity: 0.55 }),
        );
        pillar.position.y = 1.9;
        const auraRing = new THREE.Mesh(
          new THREE.RingGeometry(1.8, 2.3, 24),
          new THREE.MeshBasicMaterial({ color: 0x7c4dff, transparent: true, opacity: 0.48, side: THREE.DoubleSide }),
        );
        auraRing.rotation.x = -Math.PI / 2;
        auraRing.position.y = 0.18;
        grp.add(pillar, auraRing);
        placeOnTerrain(grp, obj.pos.x, obj.pos.z, 0);
        expeditionSiteVisuals.set(key, grp);
        scene.add(grp);
      }
      const scale = 0.55 + obj.integrity * 0.45;
      grp.scale.set(1, scale, 1);
    }

    // Segregated zone rings inside mixed hubs
    for (const zone of w.segregatedZones ?? []) {
      const key = `seg:${zone.id}`;
      let grp = expeditionSiteVisuals.get(key);
      const hub = w.hubs.find((h) => h.id === zone.hubId);
      if (!hub || zone.status === 'lifted') {
        if (grp) {
          scene.remove(grp);
          expeditionSiteVisuals.delete(key);
        }
        continue;
      }
      if (!grp) {
        grp = new THREE.Group();
        const ringColor = zone.kind === 'burial' ? 0xb8b29b : zone.kind === 'border' ? 0x6ea66e : 0xc46b4b;
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(Math.max(4, zone.radius * 0.55 - 0.35), Math.max(4.4, zone.radius * 0.55), 32),
          new THREE.MeshBasicMaterial({ color: ringColor, transparent: true, opacity: 0.34, side: THREE.DoubleSide }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.24;
        grp.add(ring);
        placeOnTerrain(grp, hub.pos.x + zone.centerOffset.x, hub.pos.z + zone.centerOffset.z, 0);
        expeditionSiteVisuals.set(key, grp);
        scene.add(grp);
      }
    }

    // Physical Resource Economy Rebuild: live 3D FieldPlots (6 stages), TreeEntities (5 states),
    // RockEntities (4 states), Quarries, and moving ResourceTransferTasks across ALL regions (including far settlements!)
    if (w.physicalEconomy) {
      const camX = camera.position.x;
      const camZ = camera.position.z;
      const visPhysKeys = new Set<string>();
      const lodRadius = 320;
      const pe = w.physicalEconomy;

      // 1. Field plots (distinct soil & crop visuals per growth state)
      for (const field of pe.fields) {
        if (Math.hypot(field.pos.x - camX, field.pos.z - camZ) > lodRadius) continue;
        for (const plot of field.plots) {
          const key = `pplot:${plot.id}`;
          visPhysKeys.add(key);
          let grp = expeditionSiteVisuals.get(key);
          if (!grp) {
            grp = new THREE.Group();
            const soil = new THREE.Mesh(
              new THREE.BoxGeometry(3.2, 0.22, 2.6),
              new THREE.MeshStandardMaterial({ color: 0x5c4732, roughness: 0.96 }),
            );
            soil.name = 'soil';
            grp.add(soil);
            const crop = new THREE.Mesh(
              new THREE.BoxGeometry(2.7, 0.95, 2.1),
              new THREE.MeshStandardMaterial({ color: 0xc2a840, roughness: 0.85 }),
            );
            crop.name = 'crop';
            crop.position.y = 0.52;
            grp.add(crop);
            placeOnTerrain(grp, plot.pos.x, plot.pos.z, 0.08);
            expeditionSiteVisuals.set(key, grp);
            scene.add(grp);
          }
          const soilMesh = grp.getObjectByName('soil') as THREE.Mesh | undefined;
          const cropMesh = grp.getObjectByName('crop') as THREE.Mesh | undefined;
          if (soilMesh) {
            const mat = soilMesh.material as THREE.MeshStandardMaterial;
            if (plot.state === 'prepared') mat.color.setHex(0x4a331d);
            else if (plot.state === 'harvested') mat.color.setHex(0x7c6844);
            else if (plot.state === 'fallow') mat.color.setHex(0x6b604a);
            else mat.color.setHex(0x523b24);
          }
          if (cropMesh) {
            const mat = cropMesh.material as THREE.MeshStandardMaterial;
            if (plot.state === 'mature') {
              cropMesh.visible = true;
              cropMesh.scale.set(1, 1.15, 1);
              cropMesh.position.y = 0.62;
              mat.color.setHex(0xd6b843);
            } else if (plot.state === 'growing') {
              cropMesh.visible = true;
              const h = 0.35 + plot.growthProgress * 0.65;
              cropMesh.scale.set(0.92, h, 0.92);
              cropMesh.position.y = 0.14 + h * 0.44;
              mat.color.setHex(0x628c3a);
            } else if (plot.state === 'sown') {
              cropMesh.visible = true;
              cropMesh.scale.set(0.84, 0.16, 0.84);
              cropMesh.position.y = 0.16;
              mat.color.setHex(0x789948);
            } else if (plot.state === 'harvested') {
              cropMesh.visible = true;
              cropMesh.scale.set(0.9, 0.1, 0.9);
              cropMesh.position.y = 0.13;
              mat.color.setHex(0xa68e4d);
            } else {
              cropMesh.visible = false;
            }
          }
        }
      }

      // 2. Physical TreeEntities (healthy / damaged / partially_felled / felled stump / regrowing sapling)
      for (const tree of pe.trees) {
        if (Math.hypot(tree.pos.x - camX, tree.pos.z - camZ) > lodRadius) continue;
        const key = `ptree:${tree.id}`;
        visPhysKeys.add(key);
        let grp = expeditionSiteVisuals.get(key);
        if (!grp) {
          grp = new THREE.Group();
          const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.24, 0.34, 2.2, 6),
            new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.94 }),
          );
          trunk.name = 'trunk';
          trunk.position.y = 1.1;
          grp.add(trunk);
          const crown = new THREE.Mesh(
            new THREE.ConeGeometry(1.55, 4.1, 7),
            new THREE.MeshStandardMaterial({
              color: tree.species === 'birch' ? 0x678a47 : tree.species === 'oak' ? 0x3f6b32 : 0x2f5232,
              roughness: 0.9,
            }),
          );
          crown.name = 'crown';
          crown.position.y = 3.5;
          grp.add(crown);
          grp.rotation.y = tree.rotation;
          placeOnTerrain(grp, tree.pos.x, tree.pos.z, 0);
          expeditionSiteVisuals.set(key, grp);
          scene.add(grp);
        }
        const trunk = grp.getObjectByName('trunk') as THREE.Mesh | undefined;
        const crown = grp.getObjectByName('crown') as THREE.Mesh | undefined;
        if (tree.state === 'felled') {
          if (trunk) {
            trunk.scale.set(1.05, 0.28, 1.05);
            trunk.position.y = 0.28;
            trunk.rotation.z = 0;
          }
          if (crown) crown.visible = false;
        } else if (tree.state === 'regrowing') {
          const s = 0.22 + tree.regrowthProgress * 0.78;
          if (trunk) {
            trunk.scale.set(s * 0.7, s, s * 0.7);
            trunk.position.y = 1.1 * s;
            trunk.rotation.z = 0;
          }
          if (crown) {
            crown.visible = true;
            crown.scale.set(s, s, s);
            crown.position.y = 3.3 * s;
            (crown.material as THREE.MeshStandardMaterial).color.setHex(0x6da34e);
          }
        } else if (tree.state === 'partially_felled' || tree.state === 'damaged') {
          const lean = tree.state === 'partially_felled' ? 0.42 : 0.14;
          const sc = tree.scale * (tree.state === 'partially_felled' ? 0.85 : 0.94);
          if (trunk) {
            trunk.scale.set(sc, sc, sc);
            trunk.position.y = 1.05 * sc;
            trunk.rotation.z = lean;
          }
          if (crown) {
            crown.visible = true;
            crown.scale.set(sc * 0.88, sc * 0.9, sc * 0.88);
            crown.position.y = 3.25 * sc;
            crown.rotation.z = lean;
            (crown.material as THREE.MeshStandardMaterial).color.setHex(0x6b7038);
          }
        } else {
          const sc = tree.scale;
          if (trunk) {
            trunk.scale.set(sc, sc, sc);
            trunk.position.y = 1.1 * sc;
            trunk.rotation.z = 0;
          }
          if (crown) {
            crown.visible = true;
            crown.scale.set(sc, sc, sc);
            crown.position.y = 3.5 * sc;
            crown.rotation.z = 0;
            (crown.material as THREE.MeshStandardMaterial).color.setHex(
              tree.species === 'birch' ? 0x678a47 : tree.species === 'oak' ? 0x3f6b32 : 0x2f5232,
            );
          }
        }
      }

      // 3. Physical RockEntities (intact / chipped / quarried / depleted rubble)
      for (const rock of pe.rocks) {
        if (Math.hypot(rock.pos.x - camX, rock.pos.z - camZ) > lodRadius) continue;
        const key = `prock:${rock.id}`;
        visPhysKeys.add(key);
        let grp = expeditionSiteVisuals.get(key);
        if (!grp) {
          grp = new THREE.Group();
          const mesh = new THREE.Mesh(
            new THREE.DodecahedronGeometry(1.5, 0),
            new THREE.MeshStandardMaterial({ color: 0x82807a, roughness: 0.92 }),
          );
          mesh.name = 'rock';
          mesh.position.y = 0.85;
          grp.add(mesh);
          grp.rotation.y = rock.rotation;
          placeOnTerrain(grp, rock.pos.x, rock.pos.z, 0);
          expeditionSiteVisuals.set(key, grp);
          scene.add(grp);
        }
        const mesh = grp.getObjectByName('rock') as THREE.Mesh | undefined;
        if (mesh) {
          const rem = rock.maxStoneStock > 0 ? Math.max(0.18, rock.stoneStock / rock.maxStoneStock) : 0.18;
          const sc = rock.scale * rem;
          mesh.scale.set(sc * 1.15, Math.max(0.2, sc * 0.85), sc);
          mesh.position.y = Math.max(0.16, sc * 0.68);
          (mesh.material as THREE.MeshStandardMaterial).color.setHex(
            rock.state === 'depleted' ? 0x5d5b55 : rock.state === 'quarried' ? 0x706d67 : rock.state === 'chipped' ? 0x7b7871 : 0x8c8a82,
          );
        }
      }

      // 4. Moving physical ResourceTransferTasks (ONLY show ground crate if unmanned/no living carrier — living carriers hold cargo in hands! COH-10)
      for (const tr of pe.transfers) {
        if (tr.status !== 'in_transit') continue;
        const hasLivingCarrier = Boolean(
          tr.carrierNpcId && w.subjects.some((s) => s.id === tr.carrierNpcId && s.alive),
        );
        if (hasLivingCarrier) continue;
        if (Math.hypot(tr.currentPos.x - camX, tr.currentPos.z - camZ) > lodRadius) continue;
        const key = `pxfer:${tr.id}`;
        visPhysKeys.add(key);
        let grp = expeditionSiteVisuals.get(key);
        if (!grp) {
          grp = new THREE.Group();
          const color = tr.material === 'grain' ? 0xd9b84a : tr.material === 'timber' ? 0x8a5b32 : 0x999892;
          const crate = new THREE.Mesh(
            new THREE.BoxGeometry(1.1, 0.75, 0.85),
            new THREE.MeshStandardMaterial({ color, roughness: 0.82 }),
          );
          crate.position.y = 0.55;
          grp.add(crate);
          expeditionSiteVisuals.set(key, grp);
          scene.add(grp);
        }
        placeOnTerrain(grp, tr.currentPos.x, tr.currentPos.z, 0.1);
      }

      for (const [k, g] of expeditionSiteVisuals.entries()) {
        if (
          (k.startsWith('pplot:') ||
            k.startsWith('ptree:') ||
            k.startsWith('prock:') ||
            k.startsWith('pxfer:') ||
            k.startsWith('ecofield:') ||
            k.startsWith('ecodep:')) &&
          !visPhysKeys.has(k)
        ) {
          scene.remove(g);
          expeditionSiteVisuals.delete(k);
        }
      }
    }

    // Autonomous Settlement Economy: live 3D ConstructionProject buildings across ALL hubs (including far settlements!)
    if (w.settlementEconomy) {
      const se = w.settlementEconomy as unknown as SettlementEconomyState;
      const camX = camera.position.x;
      const camZ = camera.position.z;
      const visBuildKeys = new Set<string>();
      const csState = (w as unknown as { __constructionSkills?: ConstructionSkillsState }).__constructionSkills;
      for (const proj of se.projects ?? []) {
        if (proj.status === 'abandoned' || proj.status === 'rejected') continue;
        if (Math.hypot(proj.location.x - camX, proj.location.z - camZ) > 340) continue;
        const key = `sbuild:${proj.projectId}`;
        visBuildKeys.add(key);
        const def = BUILDING_CATALOG[proj.buildingType];
        const extDef = EXTENDED_BUILDING_BY_ID[proj.buildingType];
        const occ = csState?.occupancy?.[proj.projectId];
        const isRuined = proj.status === 'ruined' || occ?.status === 'ruined';
        const isDegraded = occ?.status === 'degraded';
        const isMaint = occ?.status === 'maintenance';
        const targetH = Math.max(0.8, def?.visualHeight ?? (extDef ? (extDef.group === 'residential' ? 3.8 : extDef.group === 'faction_ecology' ? 4.8 : 4.2) : 4.0));
        const baseColor = def?.visualColorHex
          ? parseInt(def.visualColorHex.replace('#', ''), 16)
          : extDef?.allowedSpecies.includes('undead') && extDef.allowedSpecies.length === 1
            ? 0x4b4e57
            : extDef?.allowedSpecies.includes('elf') && extDef.allowedSpecies.length === 1
              ? 0x5c7c57
              : extDef?.allowedSpecies.includes('orc') && extDef.allowedSpecies.length === 1
                ? 0x6b4736
                : 0x8a7558;
        let grp = expeditionSiteVisuals.get(key);
        if (!grp) {
          grp = new THREE.Group();
          const plinth = new THREE.Mesh(
            new THREE.BoxGeometry(4.55, 0.48, 3.95),
            mats.stoneDark,
          );
          plinth.name = 'plinth';
          plinth.position.y = 0.24;
          grp.add(plinth);
          const body = new THREE.Mesh(
            new THREE.BoxGeometry(4.2, targetH, 3.6),
            new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.9 }),
          );
          body.name = 'body';
          body.position.y = targetH / 2 + 0.32;
          grp.add(body);
          const door = new THREE.Mesh(
            new THREE.BoxGeometry(0.95, 1.65, 0.14),
            mats.woodDark,
          );
          door.name = 'door';
          door.position.set(0, 1.14, 1.82);
          grp.add(door);
          const win = new THREE.Mesh(
            new THREE.BoxGeometry(0.75, 0.72, 0.14),
            new THREE.MeshStandardMaterial({ color: 0xb8964e, emissive: 0x000000, roughness: 0.4 }),
          );
          win.name = 'window';
          win.position.set(1.22, Math.min(2.3, targetH * 0.62), 1.82);
          grp.add(win);
          const roof = new THREE.Mesh(
            new THREE.ConeGeometry(3.25, 1.55, 4),
            new THREE.MeshStandardMaterial({ color: 0x5c3c24, roughness: 0.92 }),
          );
          roof.name = 'roof';
          roof.rotation.y = Math.PI / 4;
          roof.position.y = targetH + 1.04;
          grp.add(roof);
          const scaf = new THREE.Mesh(
            new THREE.BoxGeometry(4.75, targetH * 0.95, 4.15),
            new THREE.MeshBasicMaterial({ color: 0xc29c5c, wireframe: true, transparent: true, opacity: 0.65 }),
          );
          scaf.name = 'scaffold';
          scaf.position.y = targetH * 0.475 + 0.32;
          grp.add(scaf);

          // Stage 0: Survey stakes for planned/gathering projects with zero built progress (COH-11)
          const stakesGrp = new THREE.Group();
          stakesGrp.name = 'surveyStakes';
          for (const [sx, sz] of [[-2.1, -1.8], [2.1, -1.8], [-2.1, 1.8], [2.1, 1.8]]) {
            const st = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.15, 5), mats.woodDark);
            st.position.set(sx, 0.58, sz);
            stakesGrp.add(st);
          }
          grp.add(stakesGrp);

          // Stage 1: Delivered material stack on site before foundation/walls rise (COH-11)
          const matPileGrp = new THREE.Group();
          matPileGrp.name = 'materialStack';
          const logStack = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.52, 0.85), mats.wood);
          logStack.position.set(-1.1, 0.26, 0.4);
          const stoneStack = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.46, 0.85), mats.stone);
          stoneStack.position.set(1.0, 0.23, -0.35);
          matPileGrp.add(logStack, stoneStack);
          grp.add(matPileGrp);

          // Functional exterior/threshold station props keyed by real building type
          const propsGrp = new THREE.Group();
          propsGrp.name = 'stationProps';
          if (proj.buildingType === 'smithy' || proj.buildingType === 'foundry' || proj.buildingType === 'forge') {
            const anvilBase = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.45), mats.woodDark);
            anvilBase.position.set(-1.35, 0.52, 2.35);
            const anvilTop = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.24, 0.36), mats.iron);
            anvilTop.position.set(-1.35, 0.85, 2.35);
            const hearth = new THREE.Mesh(
              new THREE.BoxGeometry(0.82, 0.62, 0.62),
              new THREE.MeshStandardMaterial({ color: 0x45413e, emissive: 0x6e2a0c, emissiveIntensity: 0.45, roughness: 0.9 }),
            );
            hearth.position.set(1.45, 0.62, 2.32);
            propsGrp.add(anvilBase, anvilTop, hearth);
          } else if (proj.buildingType === 'peasant_hut' || proj.buildingType === 'barracks' || proj.buildingType === 'house') {
            const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.28, 0.72), mats.wood);
            bedFrame.position.set(-1.3, 0.46, 2.25);
            const blanket = new THREE.Mesh(
              new THREE.BoxGeometry(0.78, 0.14, 0.64),
              new THREE.MeshStandardMaterial({ color: 0x8d6c4d, roughness: 0.95 }),
            );
            blanket.position.set(-1.14, 0.62, 2.25);
            propsGrp.add(bedFrame, blanket);
          } else if (proj.buildingType === 'mill') {
            const millstone = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.62, 0.26, 8), mats.stoneDark);
            millstone.position.set(-1.38, 0.45, 2.35);
            const flourSack = new THREE.Mesh(
              new THREE.BoxGeometry(0.46, 0.52, 0.38),
              new THREE.MeshStandardMaterial({ color: 0xe5dcc3, roughness: 0.9 }),
            );
            flourSack.position.set(1.38, 0.56, 2.3);
            propsGrp.add(millstone, flourSack);
          } else if (proj.buildingType === 'warehouse' || proj.buildingType === 'barn' || proj.buildingType === 'granary') {
            const crateA = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.62, 0.62), mats.wood);
            crateA.position.set(-1.35, 0.62, 2.32);
            const crateB = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.52, 0.58), mats.woodDark);
            crateB.position.set(-0.62, 0.56, 2.36);
            propsGrp.add(crateA, crateB);
          }
          grp.add(propsGrp);

          if (proj.buildingType === 'mill') {
            const sails = new THREE.Group();
            sails.name = 'millSails';
            sails.position.set(0, targetH * 0.78 + 0.32, 2.02);
            const bladeA = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.42, 0.08), mats.wood);
            const bladeB = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.6, 0.08), mats.wood);
            const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.24, 6), mats.iron);
            hubCap.rotation.x = Math.PI / 2;
            sails.add(bladeA, bladeB, hubCap);
            grp.add(sails);
          }
          placeOnTerrain(grp, proj.location.x, proj.location.z, 0);
          expeditionSiteVisuals.set(key, grp);
          scene.add(grp);
        }
        const plinth = grp.getObjectByName('plinth') as THREE.Mesh | undefined;
        const body = grp.getObjectByName('body') as THREE.Mesh | undefined;
        const door = grp.getObjectByName('door') as THREE.Mesh | undefined;
        const win = grp.getObjectByName('window') as THREE.Mesh | undefined;
        const roof = grp.getObjectByName('roof') as THREE.Mesh | undefined;
        const scaf = grp.getObjectByName('scaffold') as THREE.Mesh | undefined;
        const stakesGrp = grp.getObjectByName('surveyStakes') as THREE.Group | undefined;
        const matPileGrp = grp.getObjectByName('materialStack') as THREE.Group | undefined;
        const propsGrp = grp.getObjectByName('stationProps') as THREE.Group | undefined;
        const sails = grp.getObjectByName('millSails') as THREE.Group | undefined;
        const isDone = (proj.status === 'operational' || proj.status === 'completed') && !isRuined;
        const isOccupied = Boolean(occ && occ.occupants.length > 0);
        const deliveredMatSum = Object.values(proj.availableResources ?? {}).reduce((a, b) => a + (b ?? 0), 0);
        const isPreBuild = !isDone && !isRuined && proj.progress < 0.05;
        const isActiveBuild = !isDone && !isRuined && proj.progress >= 0.05;
        const pScale = isRuined ? 0.22 : isDone ? 1 : Math.max(0.08, proj.progress);
        grp.rotation.z = isDegraded ? 0.065 : isMaint ? 0.025 : 0;

        // Honest 6-stage construction rendering (COH-11): no walls/plinth/scaffold before real progress!
        if (stakesGrp) stakesGrp.visible = isPreBuild;
        if (matPileGrp) matPileGrp.visible = isPreBuild && deliveredMatSum > 0.2;
        if (plinth) plinth.visible = isActiveBuild || isDone || isRuined;
        if (body) {
          body.visible = isActiveBuild || isDone || isRuined;
          body.scale.set(1, pScale, 1);
          body.position.y = (targetH * pScale) / 2 + 0.32;
          const bMat = body.material as THREE.MeshStandardMaterial;
          bMat.opacity = isDone || isRuined ? 1 : 0.82;
          bMat.transparent = !isDone && !isRuined;
          bMat.color.setHex(isRuined ? 0x35322e : isDegraded ? 0x594e43 : isMaint ? 0x706354 : baseColor);
        }
        if (door) door.visible = isDone && targetH >= 2.2;
        if (win) {
          win.visible = isDone && targetH >= 2.6 && !isRuined;
          if (win.material instanceof THREE.MeshStandardMaterial) {
            win.material.emissive.setHex(isOccupied ? 0xd99b38 : 0x000000);
            win.material.emissiveIntensity = isOccupied ? 0.6 : 0;
          }
        }
        if (roof) roof.visible = isDone && targetH >= 3.0;
        if (scaf) scaf.visible = isActiveBuild;
        if (propsGrp) propsGrp.visible = isDone && !isRuined;
        if (sails) {
          sails.visible = isDone && !isRuined;
          if (isDone && !isRuined) {
            sails.rotation.z = animTime * (isDegraded ? 0.28 : 0.9);
          }
        }
      }
      for (const [k, g] of expeditionSiteVisuals.entries()) {
        if (k.startsWith('sbuild:') && !visBuildKeys.has(k)) {
          scene.remove(g);
          expeditionSiteVisuals.delete(k);
        }
      }

      // Dropped ground items from authoritative __materialCulture.droppedItems (non-vanishing physical bags/items!)
      const mcState = (w as unknown as { __materialCulture?: MaterialCultureState }).__materialCulture;
      const visDropKeys = new Set<string>();
      for (const drop of mcState?.droppedItems ?? []) {
        if (drop.status !== 'on_ground') continue;
        if (Math.hypot(drop.pos.x - camX, drop.pos.z - camZ) > 220) continue;
        const dKey = `drop:${drop.dropId}`;
        visDropKeys.add(dKey);
        if (!expeditionSiteVisuals.has(dKey)) {
          const dGrp = new THREE.Group();
          const bundle = new THREE.Mesh(
            new THREE.BoxGeometry(0.62, 0.42, 0.48),
            new THREE.MeshStandardMaterial({ color: 0xa47b47, roughness: 0.85 }),
          );
          bundle.position.y = 0.21;
          dGrp.add(bundle);
          placeOnTerrain(dGrp, drop.pos.x, drop.pos.z, 0);
          expeditionSiteVisuals.set(dKey, dGrp);
          scene.add(dGrp);
        }
      }
      for (const [k, g] of expeditionSiteVisuals.entries()) {
        if (k.startsWith('drop:') && !visDropKeys.has(k)) {
          scene.remove(g);
          expeditionSiteVisuals.delete(k);
        }
      }

      // Physical food batches (flour sacks & cooked meal crates produced by living workers)
      const fpState = getOrInitFoodProcessing(w);
      const visFoodKeys = new Set<string>();
      for (const batch of fpState.foodBatches ?? []) {
        if (Math.hypot(batch.pos.x - camX, batch.pos.z - camZ) > 240) continue;
        const fKey = `foodcrate:${batch.batchId}`;
        visFoodKeys.add(fKey);
        let fGrp = expeditionSiteVisuals.get(fKey);
        if (!fGrp) {
          fGrp = new THREE.Group();
          const box = new THREE.Mesh(
            new THREE.BoxGeometry(0.72, 0.52, 0.58),
            new THREE.MeshStandardMaterial({
              color: batch.kind === 'flour' ? 0xe5dcc3 : 0xd0893e,
              roughness: 0.88,
            }),
          );
          box.name = 'crate';
          box.position.y = 0.26;
          fGrp.add(box);
          placeOnTerrain(fGrp, batch.pos.x, batch.pos.z, 0);
          expeditionSiteVisuals.set(fKey, fGrp);
          scene.add(fGrp);
        }
        const sc = Math.max(0.55, Math.min(1.45, 0.55 + batch.amount * 0.12));
        fGrp.scale.set(sc, sc, sc);
      }
      for (const [k, g] of expeditionSiteVisuals.entries()) {
        if (k.startsWith('foodcrate:') && !visFoodKeys.has(k)) {
          scene.remove(g);
          expeditionSiteVisuals.delete(k);
        }
      }
    }

    // Physical DroppedCargo bundles from state.cargoOwnership.droppedCargos (COH-07)
    {
      const camX = camera.position.x;
      const camZ = camera.position.z;
      const visCargoKeys = new Set<string>();
      for (const dc of w.cargoOwnership?.droppedCargos ?? []) {
        if (dc.status !== 'on_ground') continue;
        if (Math.hypot(dc.pos.x - camX, dc.pos.z - camZ) > 240) continue;
        const cKey = `dcargo:${dc.id}`;
        visCargoKeys.add(cKey);
        let cGrp = expeditionSiteVisuals.get(cKey);
        if (!cGrp) {
          cGrp = new THREE.Group();
          const col =
            dc.material === 'grain'
              ? 0xd9b84a
              : dc.material === 'flour'
                ? 0xe5dcc3
                : dc.material === 'cooked_food'
                  ? 0xd0893e
                  : dc.material === 'timber'
                    ? 0x8a5b32
                    : dc.material === 'water'
                      ? 0x5c96b8
                      : 0x999892;
          const mesh =
            dc.material === 'timber'
              ? new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 1.05, 6), new THREE.MeshStandardMaterial({ color: col, roughness: 0.88 }))
              : dc.material === 'stone'
                ? new THREE.Mesh(new THREE.DodecahedronGeometry(0.38, 0), new THREE.MeshStandardMaterial({ color: col, roughness: 0.92 }))
                : new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.46, 0.54), new THREE.MeshStandardMaterial({ color: col, roughness: 0.86 }));
          if (dc.material === 'timber') mesh.rotation.z = Math.PI / 2;
          mesh.position.y = 0.26;
          cGrp.add(mesh);
          placeOnTerrain(cGrp, dc.pos.x, dc.pos.z, 0.2);
          expeditionSiteVisuals.set(cKey, cGrp);
          scene.add(cGrp);
        }
        const sc = Math.max(0.65, Math.min(1.45, 0.65 + dc.amount * 0.08));
        cGrp.scale.setScalar(sc);
      }
      for (const [k, g] of expeditionSiteVisuals.entries()) {
        if (k.startsWith('dcargo:') && !visCargoKeys.has(k)) {
          scene.remove(g);
          expeditionSiteVisuals.delete(k);
        }
      }

      // Fallen unburied corpses from state.corpses (COH-12)
      const visCorpseKeys = new Set<string>();
      for (const corpse of w.corpses ?? []) {
        if (
          corpse.bodyState !== 'FRESH_CORPSE' &&
          corpse.bodyState !== 'DECOMPOSING' &&
          corpse.bodyState !== 'SKELETAL_REMAINS'
        ) {
          continue;
        }
        if (Math.hypot(corpse.pos.x - camX, corpse.pos.z - camZ) > 220) continue;
        const cpKey = `corpse:${corpse.id}`;
        visCorpseKeys.add(cpKey);
        let cpGrp = expeditionSiteVisuals.get(cpKey);
        if (!cpGrp) {
          cpGrp = new THREE.Group();
          const bodyCol =
            corpse.bodyState === 'SKELETAL_REMAINS'
              ? 0xd6ceb9
              : corpse.bodyState === 'DECOMPOSING'
                ? 0x6c6e58
                : 0x7c5a4a;
          const fallenBody = new THREE.Mesh(
            new THREE.BoxGeometry(0.46, 0.22, 1.35),
            new THREE.MeshStandardMaterial({ color: bodyCol, roughness: 0.92 }),
          );
          fallenBody.name = 'body';
          fallenBody.position.y = 0.14;
          const fallenHead = new THREE.Mesh(
            new THREE.BoxGeometry(0.28, 0.24, 0.28),
            new THREE.MeshStandardMaterial({ color: corpse.bodyState === 'SKELETAL_REMAINS' ? 0xdad2be : 0x9c826e, roughness: 0.9 }),
          );
          fallenHead.position.set(0, 0.16, 0.78);
          cpGrp.add(fallenBody, fallenHead);
          placeOnTerrain(cpGrp, corpse.pos.x, corpse.pos.z, (corpse.pos.x * 1.7 + corpse.pos.z) % 6.28);
          expeditionSiteVisuals.set(cpKey, cpGrp);
          scene.add(cpGrp);
        }
      }
      for (const [k, g] of expeditionSiteVisuals.entries()) {
        if (k.startsWith('corpse:') && !visCorpseKeys.has(k)) {
          scene.remove(g);
          expeditionSiteVisuals.delete(k);
        }
      }

      // Active fractional armies war-banner standards at real soldier centroids (COH-12)
      const visArmyKeys = new Set<string>();
      const paVis = w.politicsAndArmies as
        | { armies?: Array<{ id: string; memberIds: string[]; pos: { x: number; z: number }; speciesPrimary: string }> }
        | undefined;
      for (const army of paVis?.armies ?? []) {
        if (!army.memberIds || army.memberIds.length === 0) continue;
        if (Math.hypot(army.pos.x - camX, army.pos.z - camZ) > 360) continue;
        const aKey = `army:${army.id}`;
        visArmyKeys.add(aKey);
        let aGrp = expeditionSiteVisuals.get(aKey);
        if (!aGrp) {
          aGrp = new THREE.Group();
          const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.6, 5), mats.woodDark);
          pole.position.y = 2.3;
          const flagCol =
            army.speciesPrimary === 'undead'
              ? 0x7c4dff
              : army.speciesPrimary === 'orc'
                ? 0xc8453c
                : army.speciesPrimary === 'elf'
                  ? 0x4ca68a
                  : 0xd99b38;
          const flag = new THREE.Mesh(
            new THREE.PlaneGeometry(1.45, 0.85),
            new THREE.MeshStandardMaterial({ color: flagCol, side: THREE.DoubleSide, roughness: 0.7 }),
          );
          flag.name = 'armyFlag';
          flag.position.set(0.75, 4.05, 0);
          aGrp.add(pole, flag);
          expeditionSiteVisuals.set(aKey, aGrp);
          scene.add(aGrp);
        }
        placeOnTerrain(aGrp, army.pos.x, army.pos.z, 0);
        const flag = aGrp.getObjectByName('armyFlag') as THREE.Mesh | undefined;
        if (flag) {
          flag.rotation.y = Math.sin(animTime * 4.5 + army.pos.x) * 0.25;
        }
      }
      for (const [k, g] of expeditionSiteVisuals.entries()) {
        if (k.startsWith('army:') && !visArmyKeys.has(k)) {
          scene.remove(g);
          expeditionSiteVisuals.delete(k);
        }
      }
    }

    // Active undead control tether beams
    const activeBondIds = new Set<string>();
    for (const bond of w.undeadControlBonds ?? []) {
      if (bond.status !== 'active' && bond.status !== 'unstable') continue;
      const ctrl = w.subjects.find((s) => s.id === bond.controllerId && s.alive);
      const und = w.subjects.find((s) => s.id === bond.undeadId && s.alive);
      if (!ctrl || !und) continue;
      activeBondIds.add(bond.id);
      let line = controlBondLines.get(bond.id);
      const pts = [
        new THREE.Vector3(ctrl.pos.x, terrainHeightAt(ctrl.pos.x, ctrl.pos.z) + 1.5, ctrl.pos.z),
        new THREE.Vector3(und.pos.x, terrainHeightAt(und.pos.x, und.pos.z) + 1.4, und.pos.z),
      ];
      if (!line) {
        const geo = new THREE.BufferGeometry().setFromPoints(pts);
        const mat = new THREE.LineBasicMaterial({ color: bond.status === 'active' ? 0xa36bff : 0xff7b4b, transparent: true, opacity: 0.72 });
        line = new THREE.Line(geo, mat);
        controlBondLines.set(bond.id, line);
        scene.add(line);
      } else {
        line.geometry.setFromPoints(pts);
      }
    }
    for (const [id, line] of controlBondLines.entries()) {
      if (!activeBondIds.has(id)) {
        scene.remove(line);
        line.geometry.dispose();
        (line.material as THREE.Material).dispose();
        controlBondLines.delete(id);
      }
    }

    // Dynamic construction site stakes/banners for expeditions currently building
    for (const exp of w.expeditions) {
      const existing = expeditionSiteVisuals.get(exp.id);
      if (exp.status === 'building' && !existing) {
        const site = buildExpeditionSite(mats);
        placeOnTerrain(site, exp.targetPos.x, exp.targetPos.z, 0.25);
        expeditionSiteVisuals.set(exp.id, site);
      } else if (exp.status !== 'building' && existing) {
        scene.remove(existing);
        expeditionSiteVisuals.delete(exp.id);
      }
    }

    // Dynamic seasonal market fair pavilions placed on procedural meadows (fair.pos)
    const activeFairIds = new Set((w.activeFairs ?? []).filter((f) => f.endsTick > w.tick).map((f) => f.id));
    for (const fair of w.activeFairs ?? []) {
      if (fair.endsTick > w.tick && !fairVisuals.has(fair.id)) {
        const hub = w.hubs.find((h) => h.id === fair.hubId);
        const tent = buildMarketTent(mats);
        if (fair.pos) {
          placeOnTerrain(tent, fair.pos.x, fair.pos.z, 0.25);
        } else if (hub) {
          const ox = hub.id === 'castle-central' ? 1.4 : 2.5;
          const oz = hub.id === 'castle-central' ? 5.6 : 2.5;
          placeOnTerrain(tent, hub.pos.x + ox, hub.pos.z + oz, hub.id === 'castle-central' ? 0.2 : 0.35);
        }
        fairVisuals.set(fair.id, tent);
      }
    }
    for (const [id, mesh] of fairVisuals.entries()) {
      if (!activeFairIds.has(id)) {
        scene.remove(mesh);
        fairVisuals.delete(id);
      }
    }

    // Dynamic standalone procedural field beacons built on frontier ridges
    for (const fb of w.fieldBeacons ?? []) {
      let vis = fieldBeaconVisuals.get(fb.id);
      if (!vis) {
        const built = buildSignalBeacon(mats);
        const light = new THREE.PointLight(0xffa94a, 24, 36, 1.7);
        light.position.set(0, 8.6, 0);
        built.group.add(light);
        const alertRing = createBeaconAlertRing();
        built.group.add(alertRing);
        placeOnTerrain(built.group, fb.pos.x, fb.pos.z, 0.2, 0.92);
        const entry = { ...built, light, alertRing };
        fieldBeaconVisuals.set(fb.id, entry);
        vis = entry;
      }
      vis.flameGroup.visible = fb.lit && fb.fuel > 0.05;
      const alert = fb.alert ?? 0;
      const pulse = 1 + Math.sin(animTime * (5 + alert * 6) + fb.pos.x) * (0.14 + alert * 0.22);
      vis.flameGroup.scale.setScalar((0.85 + fb.fuel * 0.4 + alert * 0.65) * pulse);
      vis.light.intensity = vis.flameGroup.visible ? (12 + alert * 18) * pulse : 0;
      const rMat = vis.alertRing.material as THREE.MeshBasicMaterial;
      rMat.opacity = alert > 0.12 ? alert * 0.65 : 0;
      vis.alertRing.scale.setScalar(1 + Math.sin(animTime * 4) * 0.15 + alert * 0.8);
      vis.smokePuffs.forEach((p, idx) => {
        const t = ((animTime * 0.45 + idx * 0.35) % 1);
        p.position.y = 7.2 + t * 5.2;
        p.position.x = Math.sin(animTime + idx) * 0.5 + t * 1.4;
        p.scale.setScalar(0.6 + t * 1.3);
        (p.material as THREE.MeshBasicMaterial).opacity = vis.flameGroup.visible ? (1 - t) * 0.34 : 0;
      });
    }

    // Dynamic pulsing battle/clash markers for active interfaction & intrafaction skirmishes
    const activeSkirmishIds = new Set((w.skirmishes ?? []).filter((k) => k.endsTick > w.tick).map((k) => k.id));
    for (const sk of w.skirmishes ?? []) {
      if (sk.endsTick <= w.tick) continue;
      let vis = skirmishVisuals.get(sk.id);
      if (!vis) {
        const colorHex = sk.kind === 'intrafaction' ? 0xe08f3c : 0xd94b43;
        const g = new THREE.Group();
        const outer = new THREE.Mesh(
          skirmishOuterGeo,
          new THREE.MeshBasicMaterial({ color: colorHex, side: THREE.DoubleSide, transparent: true, opacity: 0.72, depthWrite: false }),
        );
        outer.rotation.x = -Math.PI / 2;
        outer.position.y = 0.22;
        const inner = new THREE.Mesh(
          skirmishInnerGeo,
          new THREE.MeshBasicMaterial({ color: 0xffd27a, side: THREE.DoubleSide, transparent: true, opacity: 0.85, depthWrite: false }),
        );
        inner.rotation.x = -Math.PI / 2;
        inner.position.y = 0.26;
        g.add(outer, inner);
        placeOnTerrain(g, sk.location.x, sk.location.z, 0);
        vis = { group: g, outer, inner };
        skirmishVisuals.set(sk.id, vis);
      }
      const pulse = (animTime * 1.4 + sk.startedTick * 0.27) % 1;
      vis.outer.scale.setScalar(0.85 + pulse * 1.65);
      (vis.outer.material as THREE.MeshBasicMaterial).opacity = (1 - pulse) * 0.82;
      vis.inner.scale.setScalar(0.9 + Math.sin(animTime * 7.5 + sk.startedTick) * 0.18);
    }
    for (const [id, vis] of skirmishVisuals.entries()) {
      if (!activeSkirmishIds.has(id)) {
        scene.remove(vis.group);
        (vis.outer.material as THREE.MeshBasicMaterial).dispose();
        (vis.inner.material as THREE.MeshBasicMaterial).dispose();
        skirmishVisuals.delete(id);
      }
    }

    // Windmill sails rotation + grazing livestock gentle movement + water shimmer
    windmill.sails.rotation.z = -animTime * 0.42;
    mats.water.opacity = 0.76 + Math.sin(animTime * 1.4) * 0.04;
    for (const la of livestockActors) {
      const ang = animTime * 0.25 + la.phase;
      const lx = la.baseX + Math.sin(ang) * la.radius;
      const lz = la.baseZ + Math.cos(ang * 0.7) * la.radius * 0.75;
      la.group.position.set(lx, terrainHeightAt(lx, lz), lz);
      la.group.rotation.y = Math.atan2(Math.cos(ang), -Math.sin(ang * 0.7) * 0.75);
    }

    if (nearestId !== lastNearestId || hudAccum > 0.28) {
      lastNearestId = nearestId;
      callbacks.onNearestChange(nearestId, nearestDist);
    }

    // Ambient fireflies & lantern pulse during dusk/night
    const duskNightFactor = w.hourOfDay < 6.5 || w.hourOfDay > 17.5 ? 1 : 0;
    fireflyMat.opacity = duskNightFactor * (0.45 + Math.sin(animTime * 2.2) * 0.25);
    fireflyPoints.visible = duskNightFactor > 0;
    if (fireflyPoints.visible) {
      fireflyPoints.rotation.y = animTime * 0.03;
    }
    for (let i = 0; i < lanternMeshes.length; i++) {
      lanternMeshes[i].scale.setScalar(duskNightFactor ? 1.15 + Math.sin(animTime * 8 + i) * 0.14 : 0.72);
    }

    // Beacons: flame flicker, optical alert flare rings & drifting smoke puffs
    const nightBoost = w.hourOfDay < 6.5 || w.hourOfDay > 18.5 ? 1.85 : 0.75;
    for (const bv of beaconVisuals) {
      const hub = w.hubs.find((h) => h.id === bv.hubId);
      const lit = hub?.beaconLit ?? true;
      const alert = hub?.beaconAlert ?? 0;
      bv.flameGroup.visible = lit;
      bv.light.intensity = lit ? (22 + alert * 28 + Math.sin(animTime * 9.3) * 4) * nightBoost : 0;
      if (lit) {
        const s = 0.92 + alert * 0.95 + Math.sin(animTime * 11.4 + bv.hubId.length) * 0.14;
        bv.flameGroup.scale.set(1 + alert * 0.35, s, 1 + alert * 0.35);
      }
      const rMat = bv.alertRing.material as THREE.MeshBasicMaterial;
      if (alert > 0.05) {
        const pulse = (animTime * 0.9 + bv.hubId.length * 0.3) % 1;
        bv.alertRing.visible = true;
        bv.alertRing.scale.setScalar(1 + pulse * 3.8);
        rMat.opacity = alert * (1 - pulse) * 0.72;
      } else {
        bv.alertRing.visible = false;
        rMat.opacity = 0;
      }
      bv.smokePuffs.forEach((p, idx) => {
        p.visible = lit;
        const cycle = (animTime * 0.28 + idx / bv.smokePuffs.length) % 1;
        p.position.set(cycle * 3.4 + Math.sin(animTime + idx) * 0.25, 8.8 + cycle * 9.5, -cycle * 1.4);
        p.scale.setScalar((0.55 + alert * 0.45) + cycle * 1.25);
      });
    }

    // Banners fluttering gently in valley breeze
    bannerMeshes.forEach((b, i) => {
      b.rotation.y = Math.sin(animTime * 2.4 + i) * 0.22;
    });
  }

  function updatePlayerMovement(w: WorldState, dt: number): void {
    if (mode === 'title') {
      titleTourTime += dt;
      const angle = titleTourTime * 0.08 + 0.8;
      const rad = 36;
      camera.position.set(Math.cos(angle) * rad, terrainHeightAt(0, 0) + 17 + Math.sin(titleTourTime * 0.2) * 1.5, Math.sin(angle) * rad);
      _lookTarget.set(6, terrainHeightAt(0, 0) + 4.5, -6);
      camera.lookAt(_lookTarget);
      return;
    }

    if (mode === 'playing') {
      if (transitionActive) {
        const damp = 1 - Math.exp(-4.2 * dt);
        w.player.pos.x = THREE.MathUtils.lerp(w.player.pos.x, targetCamPos.x, damp);
        w.player.pos.z = THREE.MathUtils.lerp(w.player.pos.z, targetCamPos.z, damp);
        w.player.y = THREE.MathUtils.lerp(w.player.y, targetCamPos.y, damp);
        w.player.yaw = THREE.MathUtils.lerp(w.player.yaw, targetYaw, damp);
        w.player.pitch = THREE.MathUtils.lerp(w.player.pitch, targetPitch, damp);
        if (
          Math.hypot(w.player.pos.x - targetCamPos.x, w.player.pos.z - targetCamPos.z) < 0.15 &&
          Math.abs(w.player.y - targetCamPos.y) < 0.15
        ) {
          transitionActive = false;
        }
      } else {
        const groundYHere = terrainHeightAt(w.player.pos.x, w.player.pos.z);
        const heightBoost = Math.min(12, Math.max(1, (w.player.y - groundYHere) / 28));
        const baseSpeed = keys.has('shift') ? 28 : 14;
        const moveSpeed = baseSpeed * heightBoost;
        _forward.set(-Math.sin(w.player.yaw), 0, -Math.cos(w.player.yaw));
        _right.set(Math.cos(w.player.yaw), 0, -Math.sin(w.player.yaw));

        let moved = false;
        if (keys.has('w') || keys.has('arrowup')) {
          w.player.pos.x += _forward.x * moveSpeed * dt;
          w.player.pos.z += _forward.z * moveSpeed * dt;
          moved = true;
        }
        if (keys.has('s') || keys.has('arrowdown')) {
          w.player.pos.x -= _forward.x * moveSpeed * dt;
          w.player.pos.z -= _forward.z * moveSpeed * dt;
          moved = true;
        }
        if (keys.has('d') || keys.has('arrowright')) {
          w.player.pos.x += _right.x * moveSpeed * dt;
          w.player.pos.z += _right.z * moveSpeed * dt;
          moved = true;
        }
        if (keys.has('a') || keys.has('arrowleft')) {
          w.player.pos.x -= _right.x * moveSpeed * dt;
          w.player.pos.z -= _right.z * moveSpeed * dt;
          moved = true;
        }
        if (keys.has('e')) w.player.y += Math.max(10, moveSpeed * 0.65) * dt;
        if (keys.has('q')) w.player.y -= Math.max(10, moveSpeed * 0.65) * dt;

        w.player.pos.x = THREE.MathUtils.clamp(w.player.pos.x, -PLAYABLE_WORLD_HALF, PLAYABLE_WORLD_HALF);
        w.player.pos.z = THREE.MathUtils.clamp(w.player.pos.z, -PLAYABLE_WORLD_HALF, PLAYABLE_WORLD_HALF);
        const minY = terrainHeightAt(w.player.pos.x, w.player.pos.z) + 1.85;
        if (moved && w.player.cameraPreset !== 'tower') {
          w.player.y = THREE.MathUtils.lerp(w.player.y, Math.max(minY, w.player.y), 0.12);
        }
        const maxY = Math.max(420, minY + 180);
        w.player.y = Math.max(minY, Math.min(maxY, w.player.y));
      }
    }

    camera.position.set(w.player.pos.x, w.player.y, w.player.pos.z);
    camera.rotation.set(w.player.pitch, w.player.yaw, 0);
  }

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      frameId = window.setTimeout(cb, 85);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 6);
  }

  let simAnimTime = 0;

  function tick() {
    if (disposed) return;
    const now = performance.now();
    const rawDt = Math.min(0.08, (now - lastNow) / 1000);
    lastNow = now;
    const w = getWorld();

    // Detect WorldState swap (New World / Load Save / Reset) and rebuild dynamic 3D scene cleanly (COH-02)
    if (w !== mountedWorldRef) {
      resetSceneForWorldSwap(w);
    }

    const effTimeSpeed = w.ablation?.timeSpeed ?? 1;
    if (mode !== 'paused') {
      stepWorld(w, rawDt);
      if (effTimeSpeed > 0) {
        // Simulation-coupled animation clock freezes cleanly on pause or timeSpeed=0 (COH-08)
        simAnimTime += rawDt * Math.min(4, effTimeSpeed);
      }
    }

    updateAtmosphere(w);
    updateVisualActors(w, simAnimTime);
    updatePlayerMovement(w, rawDt);

    renderer.render(scene, camera);
    updateEngineFrameMetrics(w, performance.now() - now);

    hudAccum += rawDt;
    if (hudAccum >= 0.35) {
      hudAccum = 0;
      callbacks.onHudTick();
    }

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }
  }

  frameId = isSoftwareGl ? window.setTimeout(tick, 30) : requestAnimationFrame(tick);

  return {
    setMode: (m) => {
      const prev = mode;
      mode = m;
      if (prev === 'title' && m === 'playing') {
        const w = getWorld();
        const p = CAMERA_PRESETS.tower;
        w.player.pos.x = p.pos[0];
        w.player.y = p.pos[1];
        w.player.pos.z = p.pos[2];
        w.player.yaw = p.yaw;
        w.player.pitch = p.pitch;
        w.player.cameraPreset = 'tower';
        transitionActive = false;
      }
    },
    setCameraPreset,
    focusPosition,
    setSelectedSubject: (id) => {
      selectedSubjectId = id;
    },
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      envTex.dispose();
      innerTerrainMesh.geometry.dispose();
      (innerTerrainMesh.material as THREE.Material).dispose();
      outerTerrainMesh.geometry.dispose();
      (outerTerrainMesh.material as THREE.Material).dispose();
      riverGeo.dispose();
      pineTrunkGeo.dispose();
      pineConeGeo.dispose();
      roadMat.dispose();
      valleyMistGeo.dispose();
      valleyMistMat.dispose();
      rockGeo.dispose();
      rockMat.dispose();
      weatherGeo.dispose();
      weatherMat.dispose();
      fireflyGeo.dispose();
      fireflyMat.dispose();
      skirmishOuterGeo.dispose();
      skirmishInnerGeo.dispose();
      for (const vis of skirmishVisuals.values()) {
        (vis.outer.material as THREE.MeshBasicMaterial).dispose();
        (vis.inner.material as THREE.MeshBasicMaterial).dispose();
      }
      textures.dispose();
      mats.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
