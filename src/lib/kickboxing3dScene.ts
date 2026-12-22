import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export interface Kickboxing3DHandle {
  dispose: () => void;
}

interface SparkParticle {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  scale: number;
  isGold: boolean;
}

interface BagSpringState {
  angleZ: number;
  velZ: number;
  angleX: number;
  velX: number;
  twistY: number;
  velTwistY: number;
}

const SOFT_GL_PATTERN = /SwiftShader|llvmpipe|Mesa|Software|Apple Software|Microsoft Basic Render/i;

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererName = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
    const loseCtx = gl.getExtension('WEBGL_lose_context');
    if (loseCtx) loseCtx.loseContext();
    return SOFT_GL_PATTERN.test(rendererName);
  } catch {
    return true;
  }
}

function createRingMatTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Matte woven dark slate canvas base
  const grad = ctx.createRadialGradient(256, 256, 30, 256, 256, 340);
  grad.addColorStop(0, '#202531');
  grad.addColorStop(0.65, '#151822');
  grad.addColorStop(1, '#0e1017');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  // Subtle woven canvas texture
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.025)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 512; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Outer gold & crimson combat ring perimeter lines
  ctx.strokeStyle = 'rgba(212, 168, 67, 0.55)';
  ctx.lineWidth = 6;
  ctx.strokeRect(28, 28, 456, 456);

  ctx.strokeStyle = 'rgba(185, 28, 28, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(42, 42, 428, 428);

  // Center ring circle crest
  ctx.beginPath();
  ctx.arc(256, 256, 118, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(212, 168, 67, 0.35)';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(256, 256, 98, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(185, 28, 28, 0.4)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Center academy watermark
  ctx.fillStyle = 'rgba(212, 168, 67, 0.28)';
  ctx.font = '800 32px Cairo, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('AL-BOOB', 256, 244);

  ctx.fillStyle = 'rgba(228, 228, 231, 0.22)';
  ctx.font = '700 15px Cairo, sans-serif';
  ctx.fillText('KICKBOXING · MMA', 256, 276);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

function createHeavyBagTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Rich obsidian leather base
  ctx.fillStyle = '#151821';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle vertical leather sheen & grain
  const sheen = ctx.createLinearGradient(0, 0, 512, 0);
  sheen.addColorStop(0, 'rgba(0,0,0,0.22)');
  sheen.addColorStop(0.28, 'rgba(255,255,255,0.06)');
  sheen.addColorStop(0.55, 'rgba(0,0,0,0.12)');
  sheen.addColorStop(0.82, 'rgba(255,255,255,0.05)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, 512, 512);

  // Top crimson leather collar band
  ctx.fillStyle = '#991b1b';
  ctx.fillRect(0, 48, 512, 54);
  ctx.fillStyle = '#d4a843';
  ctx.fillRect(0, 100, 512, 6);

  // Bottom gold collar band
  ctx.fillStyle = '#b98b29';
  ctx.fillRect(0, 412, 512, 42);
  ctx.fillStyle = '#991b1b';
  ctx.fillRect(0, 405, 512, 7);

  // Vertical seam lines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  [128, 384].forEach((x) => {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  });
  ctx.setLineDash([]);

  // Front & back label prints (wrap around cylinder)
  [256, 0].forEach((centerX) => {
    ctx.save();
    ctx.fillStyle = '#f3d078';
    ctx.font = '900 38px Cairo, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('AL-BOOB', centerX, 232);

    ctx.fillStyle = '#e4e4e7';
    ctx.font = '700 18px Cairo, sans-serif';
    ctx.fillText('KICKBOXING', centerX, 272);

    // Target strike emblem
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(centerX, 326, 20, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#d4a843';
    ctx.beginPath();
    ctx.arc(centerX, 326, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = Math.min(8, maxAnisotropy);
  texture.needsUpdate = true;
  return texture;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function easeOutCubic(x: number): number {
  const inv = 1 - x;
  return 1 - inv * inv * inv;
}

function easeInOutQuad(x: number): number {
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

function smoothSegment(t: number, start: number, peak: number, end: number): number {
  if (t <= start || t >= end) return 0;
  if (t <= peak) {
    return easeOutCubic((t - start) / Math.max(0.0001, peak - start));
  }
  return 1 - easeInOutQuad((t - peak) / Math.max(0.0001, end - peak));
}

export function mountKickboxing3DScene(container: HTMLElement): Kickboxing3DHandle {
  const isSoftwareGl = detectSoftwareWebGL();
  const initialWidth = Math.max(container.clientWidth || 420, 200);
  const initialHeight = Math.max(container.clientHeight || 300, 180);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(initialWidth, initialHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.16;
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0a0b0e);
  scene.fog = new THREE.FogExp2(0x0a0b0e, 0.042);

  const camera = new THREE.PerspectiveCamera(40, initialWidth / initialHeight, 0.1, 45);
  camera.position.set(0.28, 2.05, 4.95);
  camera.lookAt(0.08, 1.25, 0);

  // Studio IBL Environment on all devices
  const pmrem = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTarget = pmrem.fromScene(roomEnv, 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.85;

  // 3-Point Studio Lighting Rig
  const keyLight = new THREE.DirectionalLight(0xffe6ba, 2.35);
  keyLight.position.set(4.4, 7.2, 5.2);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 1.5;
  keyLight.shadow.camera.far = 18;
  keyLight.shadow.camera.left = -4.2;
  keyLight.shadow.camera.right = 4.2;
  keyLight.shadow.camera.top = 4.2;
  keyLight.shadow.camera.bottom = -2.8;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const fillLight = new THREE.HemisphereLight(0x9ec5ff, 0x1e140c, 0.92);
  scene.add(fillLight);

  const rimRedLight = new THREE.DirectionalLight(0xef4444, 1.85);
  rimRedLight.position.set(-4.2, 4.4, -3.8);
  scene.add(rimRedLight);

  const rimGoldLight = new THREE.PointLight(0xd4a843, 3.6, 12, 1.6);
  rimGoldLight.position.set(0.7, 3.1, -1.6);
  scene.add(rimGoldLight);

  // Track resources for clean disposal
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const maxAniso = renderer.capabilities.getMaxAnisotropy();
  const ringMatTex = trackTex(createRingMatTexture(maxAniso));
  const heavyBagTex = trackTex(createHeavyBagTexture(maxAniso));
  const shadowTex = trackTex(createContactShadowTexture());

  // Shared PBR Materials with crisp roughness/metalness contrast
  const brushedSteelMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x8e95a3, metalness: 0.9, roughness: 0.22 })
  );
  const goldMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd4a843, metalness: 0.85, roughness: 0.24 })
  );
  const crimsonLeatherMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xb91c1c, metalness: 0.14, roughness: 0.42 })
  );
  const darkRopeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x262b38, metalness: 0.1, roughness: 0.72 })
  );
  const ringMatSurface = trackMat(
    new THREE.MeshStandardMaterial({ map: ringMatTex, metalness: 0.04, roughness: 0.86 })
  );
  const podiumSkirtMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f1219, metalness: 0.08, roughness: 0.88 })
  );
  const fighterGiMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe6e9ef, metalness: 0.02, roughness: 0.78 })
  );
  const fighterSkinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd8a37e, metalness: 0.02, roughness: 0.58 })
  );
  const shortsSatinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x171a23, metalness: 0.12, roughness: 0.42 })
  );
  const heavyBagMat = trackMat(
    new THREE.MeshStandardMaterial({ map: heavyBagTex, metalness: 0.08, roughness: 0.46 })
  );
  const contactShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.75,
    })
  );

  // ==========================
  // 1. 3D COMBAT RING & GANTRY
  // ==========================
  const ringGroup = new THREE.Group();
  scene.add(ringGroup);

  const ringBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.8, 0.42, 4.8)), podiumSkirtMat);
  ringBase.position.y = -0.23;
  ringBase.receiveShadow = true;
  ringGroup.add(ringBase);

  const ringMatMesh = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(5.6, 0.04, 4.6)), ringMatSurface);
  ringMatMesh.position.y = -0.02;
  ringMatMesh.receiveShadow = true;
  ringGroup.add(ringMatMesh);

  // Gold metallic perimeter apron bevel rails
  const railFrontBackGeo = trackGeo(new THREE.BoxGeometry(5.68, 0.06, 0.08));
  const railSideGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.06, 4.68));
  [
    [0, -0.01, 2.32, railFrontBackGeo],
    [0, -0.01, -2.32, railFrontBackGeo],
    [-2.82, -0.01, 0, railSideGeo],
    [2.82, -0.01, 0, railSideGeo],
  ].forEach(([x, y, z, geo]) => {
    const rail = new THREE.Mesh(geo as THREE.BufferGeometry, goldMetalMat);
    rail.position.set(x as number, y as number, z as number);
    ringGroup.add(rail);
  });

  // 4 Corner Posts + Turnbuckle Pads + Gold Finials
  const postGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.075, 2.15, 16));
  const padGeo = trackGeo(new THREE.CylinderGeometry(0.105, 0.105, 1.55, 16));
  const finialGeo = trackGeo(new THREE.SphereGeometry(0.09, 16, 12));

  const postCoords: [number, number, boolean][] = [
    [-2.62, -2.1, true],
    [2.62, -2.1, false],
    [-2.62, 2.1, false],
    [2.62, 2.1, true],
  ];

  postCoords.forEach(([px, pz, isRedCorner]) => {
    const postGroup = new THREE.Group();
    postGroup.position.set(px, 0, pz);

    const post = new THREE.Mesh(postGeo, brushedSteelMat);
    post.position.y = 1.075;
    post.castShadow = true;
    postGroup.add(post);

    const pad = new THREE.Mesh(padGeo, isRedCorner ? crimsonLeatherMat : goldMetalMat);
    pad.position.y = 1.02;
    pad.castShadow = true;
    postGroup.add(pad);

    const finial = new THREE.Mesh(finialGeo, goldMetalMat);
    finial.position.y = 2.18;
    postGroup.add(finial);

    ringGroup.add(postGroup);
  });

  // Ring Ropes (Back + Left + Right; kept open in front so camera view is unobstructed)
  const ropeBackGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 5.24, 12));
  const ropeSideGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 4.2, 12));
  const ropeLevels = [
    { y: 0.62, mat: goldMetalMat },
    { y: 1.06, mat: crimsonLeatherMat },
    { y: 1.5, mat: darkRopeMat },
  ];

  ropeLevels.forEach(({ y, mat }) => {
    const backRope = new THREE.Mesh(ropeBackGeo, mat);
    backRope.rotation.z = Math.PI / 2;
    backRope.position.set(0, y, -2.1);
    ringGroup.add(backRope);

    const leftRope = new THREE.Mesh(ropeSideGeo, mat);
    leftRope.rotation.x = Math.PI / 2;
    leftRope.position.set(-2.62, y, 0);
    ringGroup.add(leftRope);

    const rightRope = new THREE.Mesh(ropeSideGeo, mat);
    rightRope.rotation.x = Math.PI / 2;
    rightRope.position.set(2.62, y, 0);
    ringGroup.add(rightRope);
  });

  // Heavy Bag Overhead Steel Gantry Arch (Anchored cleanly behind & above ring)
  const gantryGroup = new THREE.Group();
  ringGroup.add(gantryGroup);

  const gantryUprightGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.065, 3.28, 14));
  const gantryUpright = new THREE.Mesh(gantryUprightGeo, brushedSteelMat);
  gantryUpright.position.set(2.2, 1.64, -1.65);
  gantryUpright.castShadow = true;
  gantryGroup.add(gantryUpright);

  const gantryCantileverGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.11, 1.85));
  const gantryCantilever = new THREE.Mesh(gantryCantileverGeo, brushedSteelMat);
  gantryCantilever.position.set(1.52, 3.24, -0.82);
  gantryCantilever.rotation.y = Math.atan2(-1.38, -1.65);
  gantryCantilever.castShadow = true;
  gantryGroup.add(gantryCantilever);

  const gantryMountCollar = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.14, 16)),
    goldMetalMat
  );
  gantryMountCollar.position.set(0.84, 3.22, 0);
  gantryGroup.add(gantryMountCollar);

  // ==========================
  // 2. 3D SWINGING HEAVY BAG
  // ==========================
  const bagPivot = new THREE.Group();
  bagPivot.position.set(0.84, 3.16, 0);
  scene.add(bagPivot);

  const swivelRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.06, 0.016, 10, 20)),
    goldMetalMat
  );
  swivelRing.position.y = -0.05;
  bagPivot.add(swivelRing);

  // 4 Angled Steel Suspension Chains
  const chainGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.62, 8));
  const bagStrapOffsets: [number, number][] = [
    [0.21, 0.21],
    [-0.21, 0.21],
    [-0.21, -0.21],
    [0.21, -0.21],
  ];
  bagStrapOffsets.forEach(([ox, oz]) => {
    const chain = new THREE.Mesh(chainGeo, brushedSteelMat);
    chain.position.set(ox * 0.5, -0.34, oz * 0.5);
    chain.lookAt(bagPivot.position.x + ox, bagPivot.position.y - 0.62, bagPivot.position.z + oz);
    // Align cylinder along vector from (0,-0.08,0) to (ox,-0.62,oz)
    const dir = new THREE.Vector3(ox, -0.54, oz);
    chain.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    bagPivot.add(chain);

    const dRing = new THREE.Mesh(
      trackGeo(new THREE.TorusGeometry(0.028, 0.009, 8, 14)),
      goldMetalMat
    );
    dRing.position.set(ox, -0.62, oz);
    bagPivot.add(dRing);
  });

  // Heavy Bag Lathe Profile (smooth rounded leather silhouette)
  const bagProfile: THREE.Vector2[] = [
    new THREE.Vector2(0.0, -2.32),
    new THREE.Vector2(0.18, -2.31),
    new THREE.Vector2(0.30, -2.22),
    new THREE.Vector2(0.33, -2.06),
    new THREE.Vector2(0.335, -1.46),
    new THREE.Vector2(0.33, -0.78),
    new THREE.Vector2(0.28, -0.64),
    new THREE.Vector2(0.14, -0.60),
    new THREE.Vector2(0.0, -0.60),
  ];
  const bagGeo = trackGeo(new THREE.LatheGeometry(bagProfile, 32));
  const bagMesh = new THREE.Mesh(bagGeo, heavyBagMat);
  bagMesh.castShadow = true;
  bagMesh.receiveShadow = true;
  bagMesh.rotation.y = -Math.PI * 0.5; // Face AL-BOOB print cleanly toward camera
  bagPivot.add(bagMesh);

  // Heavy bag floor contact shadow
  const bagFloorShadow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.15, 1.15)),
    contactShadowMat
  );
  bagFloorShadow.rotation.x = -Math.PI / 2;
  bagFloorShadow.position.set(0.84, 0.005, 0);
  scene.add(bagFloorShadow);

  // ==========================
  // 3. 3D ARTICULATED KICKBOXER
  // ==========================
  const fighterRoot = new THREE.Group();
  fighterRoot.position.set(-0.74, 0, 0.06);
  scene.add(fighterRoot);

  const fighterShadow = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(1.45, 1.15)),
    contactShadowMat
  );
  fighterShadow.rotation.x = -Math.PI / 2;
  fighterShadow.position.set(0.05, 0.005, 0);
  fighterRoot.add(fighterShadow);

  const fighterBody = new THREE.Group();
  fighterRoot.add(fighterBody);

  // Support Stance Leg (left/back leg grounded at y = 0)
  const stanceLeg = new THREE.Group();
  stanceLeg.position.set(-0.18, 0.94, 0.14);
  fighterBody.add(stanceLeg);

  const stanceThigh = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.115, 0.34, 8, 14)),
    fighterGiMat
  );
  stanceThigh.position.set(-0.04, -0.24, 0.02);
  stanceThigh.rotation.z = -0.14;
  stanceThigh.castShadow = true;
  stanceLeg.add(stanceThigh);

  const stanceShin = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.092, 0.34, 8, 14)),
    fighterGiMat
  );
  stanceShin.position.set(-0.1, -0.66, 0.03);
  stanceShin.rotation.z = -0.06;
  stanceShin.castShadow = true;
  stanceLeg.add(stanceShin);

  const stanceFoot = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, 0.09, 0.14)),
    goldMetalMat
  );
  stanceFoot.position.set(-0.07, -0.895, 0.04);
  stanceFoot.castShadow = true;
  stanceLeg.add(stanceFoot);

  // Pelvis & Kickboxing Shorts
  const pelvisGroup = new THREE.Group();
  pelvisGroup.position.set(0, 0.96, 0);
  fighterBody.add(pelvisGroup);

  const shortsMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.21, 0.25, 0.32, 18)),
    shortsSatinMat
  );
  shortsMesh.position.y = -0.02;
  shortsMesh.castShadow = true;
  pelvisGroup.add(shortsMesh);

  const beltMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.215, 0.215, 0.085, 18)),
    goldMetalMat
  );
  beltMesh.position.y = 0.12;
  pelvisGroup.add(beltMesh);

  // Kicking Leg Hierarchy (Right leg executing roundhouse kick!)
  const kickHipPivot = new THREE.Group();
  kickHipPivot.position.set(0.16, -0.03, -0.12);
  pelvisGroup.add(kickHipPivot);

  const kickThigh = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.115, 0.34, 8, 14)),
    fighterGiMat
  );
  kickThigh.position.set(0.04, -0.22, -0.01);
  kickThigh.rotation.z = 0.14;
  kickThigh.castShadow = true;
  kickHipPivot.add(kickThigh);

  const kickKneePivot = new THREE.Group();
  kickKneePivot.position.set(0.08, -0.44, -0.02);
  kickHipPivot.add(kickKneePivot);

  const kickShin = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.092, 0.34, 8, 14)),
    fighterGiMat
  );
  kickShin.position.set(0.02, -0.22, 0);
  kickShin.castShadow = true;
  kickKneePivot.add(kickShin);

  // Crimson Protective Shin Guard
  const shinGuard = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.104, 0.30, 8, 14)),
    crimsonLeatherMat
  );
  shinGuard.position.set(0.04, -0.23, 0);
  shinGuard.castShadow = true;
  kickKneePivot.add(shinGuard);

  const kickFoot = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, 0.09, 0.14)),
    goldMetalMat
  );
  kickFoot.position.set(0.07, -0.45, 0);
  kickFoot.castShadow = true;
  kickKneePivot.add(kickFoot);

  // Torso Hierarchy
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.16, 0);
  pelvisGroup.add(torsoPivot);

  const torsoMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.25, 0.195, 0.54, 18)),
    fighterGiMat
  );
  torsoMesh.position.y = 0.27;
  torsoMesh.castShadow = true;
  torsoPivot.add(torsoMesh);

  // Diagonal Championship Sash
  const sashMesh = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.235, 0.028, 10, 24)),
    crimsonLeatherMat
  );
  sashMesh.position.y = 0.29;
  sashMesh.rotation.set(0.45, 0.2, 0.68);
  torsoPivot.add(sashMesh);

  // Chest Gold Crest Patch
  const chestPatch = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.09, 0.09, 0.03)),
    goldMetalMat
  );
  chestPatch.position.set(0.12, 0.37, 0.2);
  torsoPivot.add(chestPatch);

  // Head + Headgear Band + Fluttering Ribbons
  const headGroup = new THREE.Group();
  headGroup.position.set(0.03, 0.64, 0);
  torsoPivot.add(headGroup);

  const headMesh = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.165, 20, 16)),
    fighterSkinMat
  );
  headMesh.position.y = 0.11;
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  const headbandMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.172, 0.172, 0.068, 20)),
    crimsonLeatherMat
  );
  headbandMesh.position.y = 0.145;
  headGroup.add(headbandMesh);

  const ribbonTail = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.18, 0.04, 0.025)),
    crimsonLeatherMat
  );
  ribbonTail.position.set(-0.22, 0.13, -0.04);
  ribbonTail.rotation.z = 0.22;
  headGroup.add(ribbonTail);

  // Back Guard Arm + Glove
  const guardArmPivot = new THREE.Group();
  guardArmPivot.position.set(-0.24, 0.48, 0.12);
  torsoPivot.add(guardArmPivot);

  const guardUpperArm = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.072, 0.22, 8, 12)),
    fighterSkinMat
  );
  guardUpperArm.position.set(0.02, -0.14, 0.04);
  guardUpperArm.rotation.set(0.4, 0, 0.35);
  guardArmPivot.add(guardUpperArm);

  const guardForearm = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.065, 0.20, 8, 12)),
    fighterSkinMat
  );
  guardForearm.position.set(0.14, -0.06, 0.16);
  guardForearm.rotation.set(-0.6, 0, -0.5);
  guardArmPivot.add(guardForearm);

  const guardGlove = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.125, 16, 14)),
    crimsonLeatherMat
  );
  guardGlove.scale.set(1.15, 0.96, 0.95);
  guardGlove.position.set(0.24, 0.10, 0.22);
  guardGlove.castShadow = true;
  guardArmPivot.add(guardGlove);

  // Lead Punching Jab Arm + Glove
  const jabArmPivot = new THREE.Group();
  jabArmPivot.position.set(0.25, 0.48, -0.08);
  torsoPivot.add(jabArmPivot);

  const jabUpperArm = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.072, 0.24, 8, 12)),
    fighterSkinMat
  );
  jabUpperArm.position.set(0.14, -0.06, 0.02);
  jabUpperArm.rotation.z = 1.05;
  jabUpperArm.castShadow = true;
  jabArmPivot.add(jabUpperArm);

  const jabForearm = new THREE.Mesh(
    trackGeo(new THREE.CapsuleGeometry(0.066, 0.22, 8, 12)),
    fighterSkinMat
  );
  jabForearm.position.set(0.36, 0.0, 0.04);
  jabForearm.rotation.z = 1.38;
  jabForearm.castShadow = true;
  jabArmPivot.add(jabForearm);

  const jabCuff = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.078, 0.078, 0.09, 14)),
    goldMetalMat
  );
  jabCuff.rotation.z = Math.PI / 2;
  jabCuff.position.set(0.49, 0.03, 0.04);
  jabArmPivot.add(jabCuff);

  const jabGlove = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.135, 16, 14)),
    crimsonLeatherMat
  );
  jabGlove.scale.set(1.25, 0.96, 0.96);
  jabGlove.position.set(0.61, 0.04, 0.04);
  jabGlove.castShadow = true;
  jabArmPivot.add(jabGlove);

  // ==========================
  // 4. 3D KINETIC IMPACT BURST
  // ==========================
  const impactOrigin = new THREE.Vector3(0.49, 1.48, 0.02);

  const shockRingGoldMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xf3d078,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    })
  );
  const shockRingRedMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    })
  );

  const shockRingGold = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.24, 0.022, 8, 28)),
    shockRingGoldMat
  );
  shockRingGold.position.copy(impactOrigin);
  shockRingGold.rotation.y = Math.PI / 2;
  scene.add(shockRingGold);

  const shockRingRed = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.32, 0.016, 8, 28)),
    shockRingRedMat
  );
  shockRingRed.position.copy(impactOrigin);
  shockRingRed.rotation.y = Math.PI / 2;
  scene.add(shockRingRed);

  // Instanced Sparks (zero-GC preallocated state)
  const sparkCount = 24;
  const sparkGeo = trackGeo(new THREE.OctahedronGeometry(0.038, 0));
  const sparkMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
      roughness: 0.25,
      metalness: 0.6,
    })
  );
  const sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, sparkCount);
  sparkMesh.frustumCulled = false;

  const sparks: SparkParticle[] = [];
  const goldCol = new THREE.Color(0xf3d078);
  const redCol = new THREE.Color(0xef4444);

  for (let i = 0; i < sparkCount; i++) {
    sparks.push({
      pos: new THREE.Vector3(0, -10, 0),
      vel: new THREE.Vector3(),
      life: 0,
      maxLife: 0.45,
      scale: 0,
      isGold: i % 3 !== 0,
    });
    sparkMesh.setColorAt(i, i % 3 !== 0 ? goldCol : redCol);
  }
  if (sparkMesh.instanceColor) sparkMesh.instanceColor.needsUpdate = true;
  sparkGeo.computeBoundingSphere();
  scene.add(sparkMesh);

  // ==========================
  // INTERACTION & ANIMATION
  // ==========================
  const bagSpring: BagSpringState = {
    angleZ: 0,
    velZ: 0,
    angleX: 0,
    velX: 0,
    twistY: 0,
    velTwistY: 0,
  };

  let pointerOffsetX = 0;
  let pointerOffsetY = 0;
  let smoothPointerX = 0;
  let smoothPointerY = 0;

  const onPointerMove = (ev: PointerEvent) => {
    const rect = container.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((ev.clientY - rect.top) / rect.height) * 2 - 1;
    pointerOffsetX = Math.max(-1, Math.min(1, nx));
    pointerOffsetY = Math.max(-1, Math.min(1, ny));
  };

  const onPointerLeave = () => {
    pointerOffsetX = 0;
    pointerOffsetY = 0;
  };

  container.addEventListener('pointermove', onPointerMove, { passive: true });
  container.addEventListener('pointerleave', onPointerLeave, { passive: true });

  const onResize = () => {
    const w = Math.max(container.clientWidth || 300, 120);
    const h = Math.max(container.clientHeight || 200, 120);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  window.addEventListener('resize', onResize);

  // Pre-allocated loop scratch objects (zero per-frame GC)
  const dummyObj = new THREE.Object3D();
  const camTarget = new THREE.Vector3(0.08, 1.24, 0);
  const clock = new THREE.Clock();

  let elapsed = 0;
  let prevCyclePhase = 0;
  let shockAge = 99;
  let jabBurstFired = false;
  let kickBurstFired = false;

  const triggerImpactBurst = (hitX: number, hitY: number, hitZ: number, impulseZ: number, impulseTwist: number) => {
    impactOrigin.set(hitX, hitY, hitZ);
    shockRingGold.position.copy(impactOrigin);
    shockRingRed.position.copy(impactOrigin);
    shockAge = 0;

    bagSpring.velZ += impulseZ;
    bagSpring.velX += (Math.random() - 0.5) * 0.4;
    bagSpring.velTwistY += impulseTwist;

    for (let i = 0; i < sparkCount; i++) {
      const s = sparks[i];
      const theta = (i / sparkCount) * Math.PI * 2 + Math.random() * 0.3;
      const speed = 1.6 + Math.random() * 2.4;
      s.pos.set(hitX - 0.04, hitY, hitZ);
      s.vel.set(
        -0.55 - Math.random() * 1.1,
        Math.sin(theta) * speed * 0.85 + 0.8,
        Math.cos(theta) * speed
      );
      s.maxLife = 0.34 + Math.random() * 0.22;
      s.life = s.maxLife;
      s.scale = 0.85 + Math.random() * 0.7;
    }
  };

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  let disposed = false;
  let rafId = 0;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  const afterDraw = (next: () => void) => {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (sync) {
        gl.flush();
        const check = () => {
          if (disposed) return;
          const status = gl.clientWaitSync(sync, 0, 0);
          if (status === gl.WAIT_FAILED || status !== gl.TIMEOUT_EXPIRED) {
            gl.deleteSync(sync);
            timeoutId = setTimeout(next, 80);
          } else {
            timeoutId = setTimeout(check, 25);
          }
        };
        timeoutId = setTimeout(check, 25);
        return;
      }
    }
    timeoutId = setTimeout(next, 80);
  };

  // Trigger an opening showcase strike quickly after load (~0.25s)
  const CYCLE_SECONDS = 2.15;

  const tick = () => {
    if (disposed) return;

    const dt = Math.min(clock.getDelta(), 0.08);
    elapsed += dt;

    // 1. Combo Loop Phase [0..1):
    // 0.04 -> 0.28 : Snappy Lead Jab
    // 0.34 -> 0.82 : High Roundhouse Kick into Heavy Bag!
    const cyclePhase = (elapsed % CYCLE_SECONDS) / CYCLE_SECONDS;
    if (cyclePhase < prevCyclePhase) {
      jabBurstFired = false;
      kickBurstFired = false;
    }
    prevCyclePhase = cyclePhase;

    const jabAmount = smoothSegment(cyclePhase, 0.04, 0.16, 0.30);
    const kickAmount = smoothSegment(cyclePhase, 0.34, 0.56, 0.84);
    const stanceBob = Math.sin(elapsed * 5.2) * 0.025;

    // Fire exact physical impact bursts on contact peaks
    if (!jabBurstFired && cyclePhase >= 0.15) {
      jabBurstFired = true;
      triggerImpactBurst(0.49, 1.54, 0.03, 1.85, 2.2);
    }
    if (!kickBurstFired && cyclePhase >= 0.54) {
      kickBurstFired = true;
      triggerImpactBurst(0.48, 1.38, -0.02, 3.65, -3.4);
    }

    // 2. Fighter Skeletal Pose Animation
    fighterBody.position.y = stanceBob + kickAmount * 0.05;
    fighterBody.rotation.y = jabAmount * 0.22 - kickAmount * 0.38;
    fighterBody.rotation.z = kickAmount * 0.18; // Lean back counterbalancing high kick!

    // Stance leg subtle knee bend
    stanceLeg.rotation.z = -kickAmount * 0.08;

    // Torso twist & head gaze locked on bag
    torsoPivot.rotation.y = jabAmount * 0.38 - kickAmount * 0.32;
    torsoPivot.rotation.z = kickAmount * 0.14 - jabAmount * 0.12;
    headGroup.rotation.y = -torsoPivot.rotation.y * 0.72;
    ribbonTail.rotation.z = 0.22 + Math.sin(elapsed * 9.5) * 0.18 + kickAmount * 0.24;

    // Lead Jab Arm
    jabArmPivot.position.x = 0.25 + jabAmount * 0.28;
    jabArmPivot.rotation.z = jabAmount * 0.16 - kickAmount * 0.28;
    jabArmPivot.rotation.y = -jabAmount * 0.12;

    // Guard Arm stays tight by chin
    guardArmPivot.rotation.z = Math.sin(elapsed * 4.5) * 0.06;

    // Kicking Leg High Roundhouse Arc
    kickHipPivot.rotation.z = kickAmount * 1.48;
    kickHipPivot.rotation.x = -kickAmount * 0.45;
    kickHipPivot.rotation.y = kickAmount * 0.35;
    // Slight knee chamber early, full snap extension at impact
    const chamberPhase = smoothSegment(cyclePhase, 0.32, 0.44, 0.62);
    kickKneePivot.rotation.z = -chamberPhase * 0.55 + kickAmount * 0.32;

    // 3. Heavy Bag Damped Spring Physics
    const stiffness = 19.0;
    const damping = 3.6;
    const accelZ = -stiffness * bagSpring.angleZ - damping * bagSpring.velZ;
    bagSpring.velZ += accelZ * dt;
    bagSpring.angleZ += bagSpring.velZ * dt;

    const accelX = -stiffness * bagSpring.angleX - damping * bagSpring.velX;
    bagSpring.velX += accelX * dt;
    bagSpring.angleX += bagSpring.velX * dt;

    const accelTwist = -12.0 * bagSpring.twistY - 2.8 * bagSpring.velTwistY;
    bagSpring.velTwistY += accelTwist * dt;
    bagSpring.twistY += bagSpring.velTwistY * dt;

    bagPivot.rotation.z = bagSpring.angleZ;
    bagPivot.rotation.x = bagSpring.angleX;
    bagPivot.rotation.y = bagSpring.twistY;

    // Track bag floor shadow subtly with swing
    bagFloorShadow.position.x = 0.84 - Math.sin(bagSpring.angleZ) * 2.1;
    bagFloorShadow.position.z = Math.sin(bagSpring.angleX) * 2.1;

    // 4. Shockwave Rings & Instanced Sparks Update
    shockAge += dt;
    if (shockAge < 0.42) {
      const p = shockAge / 0.42;
      const eased = easeOutCubic(p);
      shockRingGold.scale.setScalar(0.45 + eased * 1.65);
      shockRingGoldMat.opacity = (1 - p) * 0.92;
      shockRingRed.scale.setScalar(0.35 + eased * 2.1);
      shockRingRedMat.opacity = (1 - p) * 0.78;
    } else {
      shockRingGoldMat.opacity = 0;
      shockRingRedMat.opacity = 0;
    }

    for (let i = 0; i < sparkCount; i++) {
      const s = sparks[i];
      if (s.life > 0) {
        s.life -= dt;
        s.vel.y -= 5.8 * dt;
        s.pos.addScaledVector(s.vel, dt);
        const normLife = Math.max(0, s.life / s.maxLife);
        dummyObj.position.copy(s.pos);
        dummyObj.rotation.set(elapsed * 8 + i, elapsed * 6 + i, 0);
        dummyObj.scale.setScalar(s.scale * normLife);
      } else {
        dummyObj.position.set(0, -10, 0);
        dummyObj.scale.setScalar(0.0001);
      }
      dummyObj.updateMatrix();
      sparkMesh.setMatrixAt(i, dummyObj.matrix);
    }
    sparkMesh.instanceMatrix.needsUpdate = true;

    // 5. Smooth Cinematic Camera Push & Pointer Parallax
    const pointerLerp = 1 - Math.exp(-6.0 * dt);
    smoothPointerX += (pointerOffsetX - smoothPointerX) * pointerLerp;
    smoothPointerY += (pointerOffsetY - smoothPointerY) * pointerLerp;

    const introZoom = easeOutCubic(Math.min(1, elapsed / 1.8));
    const orbitAngle = Math.sin(elapsed * 0.55) * 0.14 + smoothPointerX * 0.34;
    const camRadius = 5.15 - introZoom * 0.65;
    const camHeight = 2.08 - introZoom * 0.22 - smoothPointerY * 0.26;

    camera.position.set(
      0.1 + Math.sin(orbitAngle) * camRadius,
      Math.max(1.2, camHeight),
      Math.cos(orbitAngle) * camRadius
    );
    camera.lookAt(camTarget);

    renderer.render(scene, camera);

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      rafId = requestAnimationFrame(tick);
    }
  };

  if (isSoftwareGl) {
    tick();
  } else {
    rafId = requestAnimationFrame(tick);
  }

  return {
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (timeoutId !== null) clearTimeout(timeoutId);
      window.removeEventListener('resize', onResize);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerleave', onPointerLeave);

      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
      envTarget.dispose();
      roomEnv.dispose();
      pmrem.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    },
  };
}
