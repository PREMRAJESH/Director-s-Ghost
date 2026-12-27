import * as THREE from 'three';
import { buildBlockingMannequins } from './mannequinBuilder';

function createSoftContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.68)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createStageFloorTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#14161b';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle concrete trowel mottling patches
    for (let i = 0; i < 42; i++) {
      const cx = (i * 137 + 41) % 512;
      const cy = (i * 211 + 83) % 512;
      const r = 34 + (i % 5) * 18;
      const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, r);
      const bright = i % 2 === 0;
      g.addColorStop(0, bright ? 'rgba(255,255,255,0.022)' : 'rgba(0,0,0,0.08)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    }

    // Fine epoxy/concrete micro speckle
    for (let i = 0; i < 3200; i++) {
      const x = (i * 73) % 512;
      const y = (i * 197 + Math.floor(i / 7) * 31) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.09)';
      ctx.fillRect(x, y, 2, 2);
    }

    // Fine 1-meter minor grid
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.045)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 512; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }

    // Major grid border
    ctx.strokeStyle = 'rgba(232, 163, 61, 0.14)';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, 512, 512);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 14);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createChromaGreenTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Rich even broadcast chroma-key green with subtle studio falloff toward edges
    ctx.fillStyle = '#0ea84c';
    ctx.fillRect(0, 0, 1024, 1024);

    const softPool = ctx.createRadialGradient(512, 390, 90, 512, 460, 650);
    softPool.addColorStop(0, 'rgba(66, 224, 118, 0.34)');
    softPool.addColorStop(0.55, 'rgba(24, 178, 82, 0.08)');
    softPool.addColorStop(1, 'rgba(4, 72, 30, 0.42)');
    ctx.fillStyle = softPool;
    ctx.fillRect(0, 0, 1024, 1024);

    // Subtle matte paint/fabric weave micro-grain
    for (let i = 0; i < 6500; i++) {
      const x = (i * 97 + Math.floor(i / 11) * 17) % 1024;
      const y = (i * 193 + Math.floor(i / 13) * 29) % 1024;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.018)' : 'rgba(0,0,0,0.028)';
      ctx.fillRect(x, y, 2, 2);
    }

    // Subtle vertical panel seam lines
    ctx.strokeStyle = 'rgba(0, 48, 18, 0.14)';
    ctx.lineWidth = 2;
    for (const sx of [256, 512, 768]) {
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, 1024);
      ctx.stroke();
    }

    // Classic Hollywood VFX camera-tracking crosshair markers (+)
    const drawMarker = (mx: number, my: number) => {
      ctx.strokeStyle = 'rgba(210, 255, 222, 0.52)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(mx - 13, my);
      ctx.lineTo(mx + 13, my);
      ctx.moveTo(mx, my - 13);
      ctx.lineTo(mx, my + 13);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(6, 78, 34, 0.58)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(mx, my, 5.5, 0, Math.PI * 2);
      ctx.stroke();
    };

    const cols = [128, 320, 512, 704, 896];
    const rows = [140, 310, 480, 650, 825];
    for (const ry of rows) {
      for (const cx of cols) {
        drawMarker(cx, ry);
      }
    }

    // Faint border trim at bottom apron edge
    ctx.fillStyle = 'rgba(4, 62, 26, 0.35)';
    ctx.fillRect(0, 1010, 1024, 14);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createAcousticWallTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#12151a';
    ctx.fillRect(0, 0, 512, 512);

    // Ribbed soundproof acoustic foam / slat bays
    for (let y = 0; y < 512; y += 16) {
      ctx.fillStyle = y % 32 === 0 ? '#181c23' : '#101217';
      ctx.fillRect(0, y, 512, 10);
      ctx.fillStyle = 'rgba(255,255,255,0.015)';
      ctx.fillRect(0, y, 512, 1);
    }

    // Vertical acoustic panel seam grooves
    ctx.fillStyle = '#0a0c0f';
    for (let x = 0; x < 512; x += 128) {
      ctx.fillRect(x, 0, 6, 512);
    }

    // Subtle steel wainscot trim strip at bottom
    ctx.fillStyle = '#1f242e';
    ctx.fillRect(0, 468, 512, 44);
    ctx.fillStyle = 'rgba(232, 163, 61, 0.22)';
    ctx.fillRect(0, 468, 512, 3);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 1.5);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createAppleBoxWoodTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#9c7c57';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 42; i++) {
      const y = (i / 42) * 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(62,42,22,0.12)' : 'rgba(255,232,200,0.06)';
      ctx.fillRect(0, y, 256, 3);
    }
    // Framed plywood edge border
    ctx.strokeStyle = 'rgba(42,28,14,0.45)';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 246, 246);
    // Oval grip hand-hold stencil
    ctx.fillStyle = '#1f160e';
    ctx.beginPath();
    ctx.roundRect(88, 108, 80, 32, 14);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createCableRampTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#181a1f';
    ctx.fillRect(0, 0, 256, 64);
    ctx.fillStyle = '#b98d2f';
    for (let x = -32; x < 288; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 14, 0);
      ctx.lineTo(x + 30, 64);
      ctx.lineTo(x + 16, 64);
      ctx.closePath();
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createStageSignTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#171b22';
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = '#e8a33d';
    ctx.lineWidth = 6;
    ctx.strokeRect(10, 10, 492, 172);
    ctx.fillStyle = '#e8a33d';
    ctx.font = 'bold 58px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('STAGE 04', 256, 78);
    ctx.fillStyle = '#b4bccb';
    ctx.font = 'bold 26px monospace';
    ctx.fillText('CHROMA · VIRTUAL VOLUME', 256, 138);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Generates a curved seamless infinity-cove cyclorama sweep geometry:
 * vertical back wall -> quarter-circle floor cove -> flat floor apron.
 */
function buildCycloramaGeometry(
  width: number,
  wallHeight: number,
  coveRadius: number,
  apronDepth: number,
  backZ: number,
  floorY: number,
  offsetZ = 0
): THREE.BufferGeometry {
  const profile: Array<{ z: number; y: number }> = [];
  const curveSteps = 22;

  // Top vertical edge descending to start of cove curve
  const wallTopY = floorY + wallHeight;
  const curveStartY = floorY + coveRadius;
  const wallSteps = 8;
  for (let i = 0; i <= wallSteps; i++) {
    const t = i / wallSteps;
    profile.push({
      z: backZ + offsetZ,
      y: wallTopY + (curveStartY - wallTopY) * t,
    });
  }

  // Smooth quarter-circle cove sweep onto floor
  const centerZ = backZ + coveRadius;
  const centerY = floorY + coveRadius;
  for (let i = 1; i <= curveSteps; i++) {
    const theta = Math.PI + (Math.PI / 2) * (i / curveSteps);
    profile.push({
      z: centerZ + Math.cos(theta) * coveRadius + offsetZ,
      y: centerY + Math.sin(theta) * coveRadius,
    });
  }

  // Flat seamless floor apron extending beneath the blocking mannequins
  const apronStartZ = centerZ;
  const apronEndZ = apronStartZ + apronDepth;
  const apronSteps = 6;
  for (let i = 1; i <= apronSteps; i++) {
    const t = i / apronSteps;
    profile.push({
      z: apronStartZ + (apronEndZ - apronStartZ) * t + offsetZ,
      y: floorY,
    });
  }

  // Compute cumulative arc length for distortion-free V texture coordinates
  const arcLengths: number[] = [0];
  let totalLen = 0;
  for (let i = 1; i < profile.length; i++) {
    const dz = profile[i]!.z - profile[i - 1]!.z;
    const dy = profile[i]!.y - profile[i - 1]!.y;
    totalLen += Math.hypot(dz, dy);
    arcLengths.push(totalLen);
  }

  const segX = 16;
  const rowCount = profile.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let r = 0; r < rowCount; r++) {
    const p = profile[r]!;
    const v = 1 - arcLengths[r]! / Math.max(0.001, totalLen);
    for (let c = 0; c <= segX; c++) {
      const u = c / segX;
      const x = (u - 0.5) * width;
      positions.push(x, p.y, p.z);
      uvs.push(u, v);
    }
  }

  const stride = segX + 1;
  for (let r = 0; r < rowCount - 1; r++) {
    for (let c = 0; c < segX; c++) {
      const a = r * stride + c;
      const b = a + 1;
      const d = (r + 1) * stride + c;
      const e = d + 1;
      // Front-facing winding (+Z / +Y)
      indices.push(a, d, b);
      indices.push(b, d, e);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an authentic 4-chord aluminum lattice box-truss span using InstancedMesh
 * for diagonal cross-bracing struts.
 */
function buildBoxTrussSpan(
  length: number,
  size: number,
  mat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const half = size / 2;
  const chordGeo = new THREE.CylinderGeometry(0.022, 0.022, length, 8);
  chordGeo.rotateZ(Math.PI / 2);

  for (const dy of [-half, half]) {
    for (const dz of [-half, half]) {
      const chord = new THREE.Mesh(chordGeo, mat);
      chord.position.set(0, dy, dz);
      g.add(chord);
    }
  }

  const bays = Math.max(6, Math.round(length / 0.65));
  const bayLen = length / bays;
  const diagLen = Math.hypot(bayLen, size);
  const braceGeo = new THREE.CylinderGeometry(0.011, 0.011, diagLen, 6);

  // 2 side planes (front/back) + 1 top + 1 bottom = 4 diagonals per bay
  const inst = new THREE.InstancedMesh(braceGeo, mat, bays * 4);
  const dummy = new THREE.Object3D();
  const angle = Math.atan2(size, bayLen);
  let idx = 0;

  for (let i = 0; i < bays; i++) {
    const x = -length / 2 + (i + 0.5) * bayLen;
    const flip = i % 2 === 0 ? 1 : -1;

    // Front face
    dummy.position.set(x, 0, half);
    dummy.rotation.set(0, 0, flip * (Math.PI / 2 - angle));
    dummy.updateMatrix();
    inst.setMatrixAt(idx++, dummy.matrix);

    // Back face
    dummy.position.set(x, 0, -half);
    dummy.rotation.set(0, 0, -flip * (Math.PI / 2 - angle));
    dummy.updateMatrix();
    inst.setMatrixAt(idx++, dummy.matrix);

    // Top face
    dummy.position.set(x, half, 0);
    dummy.rotation.set(Math.PI / 2, 0, flip * (Math.PI / 2 - angle));
    dummy.updateMatrix();
    inst.setMatrixAt(idx++, dummy.matrix);

    // Bottom face
    dummy.position.set(x, -half, 0);
    dummy.rotation.set(Math.PI / 2, 0, -flip * (Math.PI / 2 - angle));
    dummy.updateMatrix();
    inst.setMatrixAt(idx++, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingSphere();
  g.add(inst);
  return g;
}

function buildSkyPanelFixture(
  width: number,
  height: number,
  glowColor: string,
  metalMat: THREE.Material,
  darkMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();

  // Rear housing body
  const housing = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.14), darkMat);
  g.add(housing);

  // Outer mounting yoke brackets
  const yokeLeft = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.24), metalMat);
  yokeLeft.position.set(-width / 2 - 0.03, 0, -0.02);
  g.add(yokeLeft);
  const yokeRight = yokeLeft.clone();
  yokeRight.position.x = width / 2 + 0.03;
  g.add(yokeRight);
  const yokeTop = new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, 0.04, 0.05), metalMat);
  yokeTop.position.set(0, height / 2 + 0.12, -0.02);
  g.add(yokeTop);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.22, 10), metalMat);
  stem.position.set(0, height / 2 + 0.22, -0.02);
  g.add(stem);

  // Glowing soft diffuser panel
  const diffuserMat = new THREE.MeshBasicMaterial({ color: glowColor });
  const diffuser = new THREE.Mesh(
    new THREE.PlaneGeometry(width - 0.12, height - 0.1),
    diffuserMat
  );
  diffuser.position.z = 0.073;
  g.add(diffuser);

  // Angled barn-door flaps around fixture mouth
  const flapTop = new THREE.Mesh(new THREE.BoxGeometry(width, 0.014, 0.16), darkMat);
  flapTop.position.set(0, height / 2 + 0.04, 0.13);
  flapTop.rotation.x = -0.35;
  g.add(flapTop);

  const flapBottom = new THREE.Mesh(new THREE.BoxGeometry(width, 0.014, 0.16), darkMat);
  flapBottom.position.set(0, -height / 2 - 0.04, 0.13);
  flapBottom.rotation.x = 0.35;
  g.add(flapBottom);

  return g;
}

function buildSandbag(bagMat: THREE.Material): THREE.Group {
  const bag = new THREE.Group();
  const pouchGeo = new THREE.BoxGeometry(0.24, 0.075, 0.17);
  const left = new THREE.Mesh(pouchGeo, bagMat);
  left.position.set(-0.1, 0.038, 0);
  left.rotation.z = 0.16;
  bag.add(left);
  const right = new THREE.Mesh(pouchGeo, bagMat);
  right.position.set(0.1, 0.038, 0);
  right.rotation.z = -0.16;
  bag.add(right);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.01, 6, 12, Math.PI), bagMat);
  handle.position.set(0, 0.08, 0);
  bag.add(handle);
  return bag;
}

function buildCStand(
  chromeMat: THREE.Material,
  darkMat: THREE.Material,
  bagMat: THREE.Material,
  shadowMat: THREE.Material,
  withFlag: boolean,
  isSoftwareGl: boolean
): THREE.Group {
  const g = new THREE.Group();

  // Contact shadow
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.009;
  g.add(shadow);

  // Staggered turtle base C-stand legs
  const legHeights = [0.06, 0.11, 0.16];
  for (let i = 0; i < 3; i++) {
    const angle = (i * Math.PI * 2) / 3 + 0.35;
    const legGroup = new THREE.Group();
    legGroup.rotation.y = angle;
    const horiz = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.56, 8), chromeMat);
    horiz.rotation.z = Math.PI / 2;
    horiz.position.set(0.28, legHeights[i]!, 0);
    legGroup.add(horiz);
    const drop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.017, 0.017, legHeights[i]! + 0.015, 8),
      chromeMat
    );
    drop.position.set(0.55, legHeights[i]! / 2, 0);
    legGroup.add(drop);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.035, 8), darkMat);
    cap.position.set(0.55, 0.018, 0);
    legGroup.add(cap);
    g.add(legGroup);
  }

  // Draped cordura sandbag on highest leg
  const sandbag = buildSandbag(bagMat);
  sandbag.position.set(0.32, 0.085, 0.18);
  sandbag.rotation.y = 0.45;
  g.add(sandbag);

  // Rising chrome column + locking collars
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 2.85, 10), chromeMat);
  pole.position.y = 1.48;
  pole.castShadow = !isSoftwareGl;
  g.add(pole);

  for (const cy of [1.25, 2.1, 2.88]) {
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.06, 10), darkMat);
    collar.position.y = cy;
    g.add(collar);
  }

  // Knuckle grip head + angled gobo arm
  const gripHead = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.08, 12), chromeMat);
  gripHead.rotation.x = Math.PI / 2;
  gripHead.position.set(0, 2.88, 0.03);
  g.add(gripHead);

  if (withFlag) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.05, 8), chromeMat);
    arm.rotation.z = Math.PI / 2 + 0.12;
    arm.position.set(0.45, 2.86, 0.06);
    g.add(arm);

    // 4x4 Matte Black Studio Floppy Flag
    const flagFrame = new THREE.Mesh(new THREE.BoxGeometry(0.035, 1.15, 0.92), darkMat);
    flagFrame.position.set(0.95, 2.42, 0.06);
    flagFrame.rotation.z = -0.06;
    flagFrame.castShadow = !isSoftwareGl;
    g.add(flagFrame);
  } else {
    // Classic cinema Fresnel lamp with glowing warm lens & barn doors
    const lampBody = new THREE.Group();
    lampBody.position.set(0, 2.94, 0);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.21, 0.34, 14), darkMat);
    barrel.rotation.x = Math.PI / 2;
    lampBody.add(barrel);
    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.15, 16),
      new THREE.MeshBasicMaterial({ color: '#ffd99e' })
    );
    lens.position.z = 0.174;
    lampBody.add(lens);
    for (let i = 0; i < 4; i++) {
      const flap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.015, 0.22), darkMat);
      const a = (i * Math.PI) / 2;
      flap.position.set(Math.sin(a) * 0.2, Math.cos(a) * 0.2, 0.26);
      flap.rotation.z = -a;
      flap.rotation.x = Math.cos(a) * -0.28;
      lampBody.add(flap);
    }
    g.add(lampBody);
  }

  return g;
}

export interface OpenWorldStageResult {
  floorGroup: THREE.Group;
  actorGroup: THREE.Group;
  greenScreenGroup: THREE.Group;
  setVillageTexture: (tex: THREE.Texture) => void;
  disposeTextures: () => void;
}

/**
 * Builds an expansive Hollywood soundstage with poured epoxy floor, curved seamless
 * chroma-key green screen cyclorama behind the mannequins, high-detail sculpted mannequins,
 * lattice box-trusses, SkyPanel LED softboxes, C-stands with sandbags & flags, acoustic
 * baffle walls, grip apple boxes, cable ramps, and a rolling Video-Village DIT monitor cart.
 */
export function buildOpenWorldStage(options: {
  actorCount: number;
  isSoftwareGl: boolean;
  maxAnisotropy: number;
}): OpenWorldStageResult {
  const { actorCount, isSoftwareGl, maxAnisotropy } = options;

  const floorTex = createStageFloorTexture(maxAnisotropy);
  const shadowTex = createSoftContactShadowTexture();
  const chromaTex = createChromaGreenTexture(maxAnisotropy);
  const acousticTex = createAcousticWallTexture(maxAnisotropy);
  const appleWoodTex = createAppleBoxWoodTexture(maxAnisotropy);
  const cableRampTex = createCableRampTexture(maxAnisotropy);
  const stageSignTex = createStageSignTexture(maxAnisotropy);

  const floorGroup = new THREE.Group();
  floorGroup.name = 'openWorldStageFloor';

  // Shared industrial PBR materials
  const trussMat = new THREE.MeshStandardMaterial({
    color: '#343944',
    roughness: 0.34,
    metalness: 0.86,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#aeb6c2',
    roughness: 0.22,
    metalness: 0.92,
  });
  const darkRigMat = new THREE.MeshStandardMaterial({
    color: '#181a20',
    roughness: 0.56,
    metalness: 0.58,
  });
  const bagMat = new THREE.MeshStandardMaterial({
    color: '#1d1f24',
    roughness: 0.92,
    metalness: 0.04,
  });
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  // 1) Poured Epoxy Soundstage Floor
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.72,
    metalness: 0.16,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = !isSoftwareGl;
  floorGroup.add(floor);

  // Subtle concentric camera-distance rings centered on actor blocking zone (z = -1.2)
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#e8a33d',
    transparent: true,
    opacity: 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  for (const r of [2.5, 4.5, 7.5, 11.5, 16.5]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.015, r + 0.015, 72), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.008, -1.2);
    floorGroup.add(ring);
  }

  // Axis reference lines on stage floor for easy open-world spatial orientation
  const axisGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(-24, 0.009, -1.2),
    new THREE.Vector3(24, 0.009, -1.2),
  ]);
  floorGroup.add(
    new THREE.Line(
      axisGeo,
      new THREE.LineBasicMaterial({ color: '#c45e5e', transparent: true, opacity: 0.22 })
    )
  );
  const axisZGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0.009, -24),
    new THREE.Vector3(0, 0.009, 24),
  ]);
  floorGroup.add(
    new THREE.Line(
      axisZGeo,
      new THREE.LineBasicMaterial({ color: '#4d88c4', transparent: true, opacity: 0.22 })
    )
  );

  // 2) Curved Seamless VFX Chroma-Key Green Screen Cyclorama (behind blocking mannequins)
  const greenScreenGroup = new THREE.Group();
  greenScreenGroup.name = 'chromaGreenCyclorama';

  const cycWidth = 8.4;
  const cycWallHeight = 4.65;
  const cycRadius = 1.05;
  const cycApronDepth = 2.45;
  const cycBackZ = -3.85;
  const cycFloorY = 0.014;

  const cycGeo = buildCycloramaGeometry(
    cycWidth,
    cycWallHeight,
    cycRadius,
    cycApronDepth,
    cycBackZ,
    cycFloorY,
    0
  );
  const cycMat = new THREE.MeshStandardMaterial({
    map: chromaTex,
    roughness: 0.9,
    metalness: 0.0,
    emissive: new THREE.Color('#0c7a36'),
    emissiveMap: chromaTex,
    emissiveIntensity: 0.26,
  });
  const cycMesh = new THREE.Mesh(cycGeo, cycMat);
  cycMesh.receiveShadow = !isSoftwareGl;
  greenScreenGroup.add(cycMesh);

  // Matte dark canvas backing shell behind the green screen so orbiting behind looks authentic
  const cycBackGeo = buildCycloramaGeometry(
    cycWidth,
    cycWallHeight,
    cycRadius,
    cycApronDepth,
    cycBackZ,
    cycFloorY,
    -0.055
  );
  const cycBackMat = new THREE.MeshStandardMaterial({
    color: '#1b1f26',
    roughness: 0.92,
    metalness: 0.05,
    side: THREE.BackSide,
  });
  const cycBack = new THREE.Mesh(cycBackGeo, cycBackMat);
  greenScreenGroup.add(cycBack);

  // Steel perimeter rigging frame edging the green screen + rear A-frame braces + sandbags
  const topPipe = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.042, cycWidth + 0.36, 12),
    trussMat
  );
  topPipe.rotation.z = Math.PI / 2;
  topPipe.position.set(0, cycFloorY + cycWallHeight + 0.03, cycBackZ);
  greenScreenGroup.add(topPipe);

  for (const sx of [-cycWidth / 2 - 0.05, cycWidth / 2 + 0.05]) {
    const sidePipe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.042, 0.042, cycWallHeight + 0.2, 12),
      trussMat
    );
    sidePipe.position.set(sx, cycWallHeight / 2, cycBackZ);
    greenScreenGroup.add(sidePipe);

    // Side edge clamp bracket
    const topCorner = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.14), chromeMat);
    topCorner.position.set(sx, cycFloorY + cycWallHeight + 0.03, cycBackZ);
    greenScreenGroup.add(topCorner);

    // Slight angled side return lip on lower cove to frame cyclorama silhouette
    const sideRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.06, cycApronDepth + cycRadius + 0.08),
      darkRigMat
    );
    sideRail.position.set(sx, 0.03, cycBackZ + (cycApronDepth + cycRadius) / 2);
    greenScreenGroup.add(sideRail);
  }

  // Rear vertical truss uprights + angled diagonal A-frame braces + sandbags
  for (const bx of [-3.2, 0, 3.2]) {
    const upright = new THREE.Mesh(new THREE.BoxGeometry(0.12, cycWallHeight, 0.12), trussMat);
    upright.position.set(bx, cycWallHeight / 2, cycBackZ - 0.14);
    greenScreenGroup.add(upright);

    const rearFoot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 1.35), trussMat);
    rearFoot.position.set(bx, 0.03, cycBackZ - 0.78);
    greenScreenGroup.add(rearFoot);

    const diagBrace = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.3, 8), trussMat);
    diagBrace.position.set(bx, 1.0, cycBackZ - 0.72);
    diagBrace.rotation.x = 0.52;
    greenScreenGroup.add(diagBrace);

    const rearBag = buildSandbag(bagMat);
    rearBag.position.set(bx, 0.06, cycBackZ - 1.1);
    greenScreenGroup.add(rearBag);
  }

  // Floor gaffer tape seam where green floor apron transitions to dark soundstage epoxy
  const apronEndZ = cycBackZ + cycRadius + cycApronDepth;
  const seamTape = new THREE.Mesh(
    new THREE.PlaneGeometry(cycWidth + 0.1, 0.08),
    new THREE.MeshBasicMaterial({
      color: '#20242c',
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  seamTape.rotation.x = -Math.PI / 2;
  seamTape.position.set(0, cycFloorY + 0.002, apronEndZ);
  greenScreenGroup.add(seamTape);

  // Subtle overhead cyc LED strip wash bar illuminating the green screen evenly
  const cycWashRig = new THREE.Group();
  cycWashRig.position.set(0, 4.92, cycBackZ + 1.15);
  cycWashRig.rotation.x = 0.45;
  const cycBar = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.11, 0.18), darkRigMat);
  cycWashRig.add(cycBar);
  const cycStrip = new THREE.Mesh(
    new THREE.PlaneGeometry(5.35, 0.12),
    new THREE.MeshBasicMaterial({ color: '#c4ffd8' })
  );
  cycStrip.rotation.x = Math.PI / 2;
  cycStrip.position.y = -0.058;
  cycWashRig.add(cycStrip);
  greenScreenGroup.add(cycWashRig);

  // 3) Overhead Hollywood Lattice Box-Truss Grid & Suspended Studio Lights
  const rearTruss = buildBoxTrussSpan(17.2, 0.36, trussMat);
  rearTruss.position.set(0, 5.45, -4.45);
  floorGroup.add(rearTruss);

  const midTruss = buildBoxTrussSpan(17.2, 0.36, trussMat);
  midTruss.position.set(0, 5.45, 0.8);
  floorGroup.add(midTruss);

  const frontTruss = buildBoxTrussSpan(17.2, 0.34, trussMat);
  frontTruss.position.set(0, 5.6, 5.2);
  floorGroup.add(frontTruss);

  // Vertical support towers anchoring the box-truss grid to the soundstage floor
  for (const gx of [-8.2, 8.2]) {
    for (const gz of [-4.45, 5.2]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.32, 5.6, 0.32), trussMat);
      col.position.set(gx, 2.8, gz);
      floorGroup.add(col);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.08, 0.75), darkRigMat);
      base.position.set(gx, 0.04, gz);
      floorGroup.add(base);
    }
    const sideRail = buildBoxTrussSpan(9.7, 0.28, trussMat);
    sideRail.rotation.y = Math.PI / 2;
    sideRail.position.set(gx, 5.45, 0.38);
    floorGroup.add(sideRail);
  }

  // Suspended SkyPanel LED Softboxes aimed cleanly toward the talent & cyc
  const keySoftbox = buildSkyPanelFixture(1.35, 0.68, '#ffefd1', chromeMat, darkRigMat);
  keySoftbox.position.set(3.4, 4.95, 0.85);
  keySoftbox.lookAt(0, 1.35, -1.2);
  floorGroup.add(keySoftbox);

  const fillSoftbox = buildSkyPanelFixture(1.25, 0.62, '#cfe5ff', chromeMat, darkRigMat);
  fillSoftbox.position.set(-3.45, 4.95, 0.85);
  fillSoftbox.lookAt(0, 1.35, -1.2);
  floorGroup.add(fillSoftbox);

  const backSoftboxL = buildSkyPanelFixture(1.1, 0.48, '#d4ffe3', chromeMat, darkRigMat);
  backSoftboxL.position.set(-2.6, 5.02, -4.2);
  backSoftboxL.lookAt(-1.2, 1.9, -3.7);
  floorGroup.add(backSoftboxL);

  const backSoftboxR = buildSkyPanelFixture(1.1, 0.48, '#d4ffe3', chromeMat, darkRigMat);
  backSoftboxR.position.set(2.6, 5.02, -4.2);
  backSoftboxR.lookAt(1.2, 1.9, -3.7);
  floorGroup.add(backSoftboxR);

  // 4) Flanking Chrome C-Stands with Flags, Fresnel Lamps & Sandbags
  const cStandLeftBack = buildCStand(chromeMat, darkRigMat, bagMat, shadowMat, true, isSoftwareGl);
  cStandLeftBack.position.set(-5.15, 0, -1.55);
  cStandLeftBack.rotation.y = 0.28;
  floorGroup.add(cStandLeftBack);

  const cStandRightBack = buildCStand(chromeMat, darkRigMat, bagMat, shadowMat, false, isSoftwareGl);
  cStandRightBack.position.set(5.25, 0, -1.7);
  cStandRightBack.rotation.y = -2.42;
  floorGroup.add(cStandRightBack);

  const cStandLeftFront = buildCStand(chromeMat, darkRigMat, bagMat, shadowMat, false, isSoftwareGl);
  cStandLeftFront.position.set(-5.65, 0, 2.35);
  cStandLeftFront.rotation.y = -0.92;
  floorGroup.add(cStandLeftFront);

  // 5) Distant Cavernous Acoustic Sound-Baffle Walls & Stage Signage
  const acousticMat = new THREE.MeshStandardMaterial({
    map: acousticTex,
    roughness: 0.92,
    metalness: 0.08,
  });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(34, 11.5), acousticMat);
  backWall.position.set(0, 5.75, -10.8);
  floorGroup.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(34, 11.5), acousticMat);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-11.8, 5.75, 0);
  floorGroup.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.PlaneGeometry(34, 11.5), acousticMat);
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(11.8, 5.75, 0);
  floorGroup.add(rightWall);

  // Structural steel wall pilasters giving true cavernous soundstage depth
  for (const px of [-9.0, -4.5, 0, 4.5, 9.0]) {
    const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.42, 11.5, 0.38), trussMat);
    pilaster.position.set(px, 5.75, -10.65);
    floorGroup.add(pilaster);
  }
  for (const pz of [-6.0, 0, 6.0]) {
    for (const sx of [-11.65, 11.65]) {
      const pilaster = new THREE.Mesh(new THREE.BoxGeometry(0.38, 11.5, 0.42), trussMat);
      pilaster.position.set(sx, 5.75, pz);
      floorGroup.add(pilaster);
    }
  }

  // Subtle backlit "STAGE 04" plaque mounted on distant rear acoustic wall
  const stageSign = new THREE.Mesh(
    new THREE.PlaneGeometry(2.7, 1.0),
    new THREE.MeshBasicMaterial({ map: stageSignTex })
  );
  stageSign.position.set(0, 6.35, -10.52);
  floorGroup.add(stageSign);

  // 6) Practical Studio Props: Stacked Grip Apple Boxes & Cable Ramp + Power Cables
  const appleMat = new THREE.MeshStandardMaterial({
    map: appleWoodTex,
    roughness: 0.78,
    metalness: 0.04,
  });
  const appleGroup = new THREE.Group();
  appleGroup.position.set(-4.35, 0, 0.45);
  appleGroup.rotation.y = 0.24;

  const appleShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.9), shadowMat);
  appleShadow.rotation.x = -Math.PI / 2;
  appleShadow.position.y = 0.009;
  appleGroup.add(appleShadow);

  const fullBox = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.2, 0.31), appleMat);
  fullBox.position.set(0, 0.1, 0);
  fullBox.castShadow = !isSoftwareGl;
  appleGroup.add(fullBox);

  const halfBox = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.1, 0.31), appleMat);
  halfBox.position.set(0.06, 0.25, -0.02);
  halfBox.rotation.y = -0.18;
  halfBox.castShadow = !isSoftwareGl;
  appleGroup.add(halfBox);

  const pancakeBox = new THREE.Mesh(new THREE.BoxGeometry(0.51, 0.05, 0.31), appleMat);
  pancakeBox.position.set(-0.36, 0.025, 0.22);
  pancakeBox.rotation.y = 0.55;
  pancakeBox.castShadow = !isSoftwareGl;
  appleGroup.add(pancakeBox);
  floorGroup.add(appleGroup);

  // Heavy rubber cable-ramp strip off to the right side of the floor
  const rampMat = new THREE.MeshStandardMaterial({
    map: cableRampTex,
    roughness: 0.85,
    metalness: 0.08,
  });
  const cableRamp = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.05, 0.36), rampMat);
  cableRamp.position.set(4.5, 0.025, 2.2);
  cableRamp.rotation.y = -0.35;
  floorGroup.add(cableRamp);

  // Snaking floor power cable connecting C-stand toward cable ramp
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(5.25, 0.022, -1.7),
    new THREE.Vector3(4.85, 0.022, -0.6),
    new THREE.Vector3(4.6, 0.022, 0.75),
    new THREE.Vector3(4.2, 0.022, 1.95),
    new THREE.Vector3(3.4, 0.022, 2.45),
  ]);
  const cableMesh = new THREE.Mesh(
    new THREE.TubeGeometry(cableCurve, 26, 0.017, 6, false),
    darkRigMat
  );
  floorGroup.add(cableMesh);

  // 7) Rolling Video-Village / DIT Monitor Cart displaying the active shot plate
  const villageGroup = new THREE.Group();
  villageGroup.name = 'videoVillageCart';
  villageGroup.position.set(3.85, 0, -0.35);
  villageGroup.rotation.y = -0.92;

  const cartShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.05), shadowMat);
  cartShadow.rotation.x = -Math.PI / 2;
  cartShadow.position.y = 0.009;
  villageGroup.add(cartShadow);

  // Swivel caster wheels
  const wheelGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.04, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  for (const wx of [-0.42, 0.42]) {
    for (const wz of [-0.26, 0.26]) {
      const wheel = new THREE.Mesh(wheelGeo, darkRigMat);
      wheel.position.set(wx, 0.065, wz);
      villageGroup.add(wheel);
    }
  }

  // Lower deck, upper deck, vertical corner tubes & push handle
  const lowerDeck = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.045, 0.6), trussMat);
  lowerDeck.position.set(0, 0.16, 0);
  villageGroup.add(lowerDeck);

  const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.045, 0.6), trussMat);
  upperDeck.position.set(0, 0.94, 0);
  villageGroup.add(upperDeck);

  for (const wx of [-0.42, 0.42]) {
    for (const wz of [-0.25, 0.25]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.8, 8), chromeMat);
      post.position.set(wx, 0.55, wz);
      villageGroup.add(post);
    }
  }

  // Lower shelf battery case
  const batteryCase = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.34), darkRigMat);
  batteryCase.position.set(-0.16, 0.32, 0);
  villageGroup.add(batteryCase);

  // Dual upright monitor yoke + 16:9 DIT reference screen
  const monPost = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.56, 10), chromeMat);
  monPost.position.set(0, 1.24, -0.06);
  villageGroup.add(monPost);

  const monBezel = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.64, 0.055), darkRigMat);
  monBezel.position.set(0, 1.48, -0.04);
  villageGroup.add(monBezel);

  // Small top sun-hood visor
  const monHood = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.02, 0.16), darkRigMat);
  monHood.position.set(0, 1.81, 0.04);
  villageGroup.add(monHood);

  const villageScreenMat = new THREE.MeshStandardMaterial({
    color: '#1b2028',
    roughness: 0.28,
    metalness: 0.08,
    emissive: new THREE.Color('#2a2e38'),
    emissiveIntensity: 0.62,
  });
  const villageScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.55), villageScreenMat);
  villageScreen.position.set(0, 1.48, -0.008);
  villageGroup.add(villageScreen);

  floorGroup.add(villageGroup);

  // 8) High-Detail Sculpted Blocking Mannequins
  const mannequins = buildBlockingMannequins({
    actorCount,
    isSoftwareGl,
    maxAnisotropy,
    shadowTex,
  });

  return {
    floorGroup,
    actorGroup: mannequins.group,
    greenScreenGroup,
    setVillageTexture: (tex: THREE.Texture) => {
      villageScreenMat.map = tex;
      villageScreenMat.emissiveMap = tex;
      villageScreenMat.color.set('#ffffff');
      villageScreenMat.needsUpdate = true;
    },
    disposeTextures: () => {
      floorTex.dispose();
      shadowTex.dispose();
      chromaTex.dispose();
      acousticTex.dispose();
      appleWoodTex.dispose();
      cableRampTex.dispose();
      stageSignTex.dispose();
      mannequins.disposeTextures();
    },
  };
}
