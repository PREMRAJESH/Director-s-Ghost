import * as THREE from 'three';

export interface CinemaCameraRig {
  /** Root group placed at camera optical center (pivot for free 3D position + rotation). */
  root: THREE.Group;
  /** The detailed physical cinema camera assembly (aligned facing -Z). */
  bodyGroup: THREE.Group;
  /** Dynamic FOV frustum wireframe aligned facing -Z from front lens element. */
  frustumLines: THREE.LineSegments;
  /** Vertical telescopic plumb line down to y=0 stage floor when lifted above dolly range. */
  plumbLine: THREE.Line;
  /** Floor X/Z crosshair marker directly beneath the camera rig. */
  floorMarker: THREE.Group;
  /** Heavy-duty O'Connor fluid head + hydraulic dolly + 8-wheel bogies + steel rails. */
  pedestalGroup: THREE.Group;
  /** Updates frustum geometry, lens barrel telescoping & OLED display for focal length. */
  updateLens: (focalMm: number, verticalFovDeg: number, aspect: number, frustumLen: number) => void;
  /** Updates the ground marker, plumb line, and height-adaptive dolly/fluid head. */
  updateGroundReference: () => void;
  /** Updates the onboard OLED/side panel text. */
  setReadout: (shotCode: string, focalMm: number, aperture: string) => void;
  /** Disposes procedural textures created specifically by this rig. */
  disposeTextures: () => void;
}

function createBodySidePanelTexture(
  shotCode: string,
  focalMm: number,
  aperture: string,
  maxAnisotropy: number
): { texture: THREE.CanvasTexture; redraw: (sc: string, f: number, ap: string) => void } {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;

  const redraw = (sc: string, f: number, ap: string) => {
    if (!ctx) return;
    // Matte dark anodized aluminum base
    ctx.fillStyle = '#17191e';
    ctx.fillRect(0, 0, 512, 256);

    // Recessed door bevel border
    ctx.strokeStyle = '#2d313b';
    ctx.lineWidth = 6;
    ctx.strokeRect(18, 22, 476, 212);
    ctx.strokeStyle = '#0c0e11';
    ctx.lineWidth = 3;
    ctx.strokeRect(24, 28, 464, 200);

    // Left vertical operator strip
    ctx.fillStyle = '#111318';
    ctx.fillRect(28, 32, 92, 192);
    ctx.strokeStyle = '#292d36';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(120, 32);
    ctx.lineTo(120, 224);
    ctx.stroke();

    // Small OLED spec readout at top-left
    ctx.fillStyle = '#07090d';
    ctx.fillRect(36, 44, 76, 54);
    ctx.fillStyle = '#e8a33d';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('24 FPS', 42, 62);
    ctx.fillStyle = '#e6e8ec';
    ctx.font = 'bold 16px monospace';
    ctx.fillText(`${Math.round(f)}mm`, 42, 86);

    // Tiny backlit button matrix + red REC button
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        ctx.fillStyle = r === 1 && c === 0 ? '#cc3b3b' : '#2e323c';
        ctx.beginPath();
        ctx.arc(48 + c * 26, 130 + r * 34, r === 1 && c === 0 ? 11 : 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Iconic clean stencil wordmark on main door
    ctx.fillStyle = '#b9c0cc';
    ctx.font = 'bold italic 68px sans-serif';
    ctx.fillText('CINE', 176, 146);

    // Subtle tiny sub-marking line
    ctx.fillStyle = '#6c7380';
    ctx.font = 'bold 14px monospace';
    ctx.fillText(`LF · ${ap || 'T2.0'} · ${sc || 'CAM A'}`, 178, 182);

    // Corner machined screws
    const screws = [
      [140, 44],
      [472, 44],
      [140, 212],
      [472, 212],
    ];
    for (const [sx, sy] of screws) {
      ctx.fillStyle = '#4e5563';
      ctx.beginPath();
      ctx.arc(sx!, sy!, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#14161b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx! - 4, sy!);
      ctx.lineTo(sx! + 4, sy!);
      ctx.stroke();
    }

    texture.needsUpdate = true;
  };

  redraw(shotCode, focalMm, aperture);
  return { texture, redraw };
}

function createCinemaLensTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#141519';
    ctx.fillRect(0, 0, 1024, 256);

    // Fine knurled gear teeth band 1 (focus)
    ctx.fillStyle = '#0a0b0e';
    ctx.fillRect(0, 74, 1024, 30);
    for (let x = 0; x < 1024; x += 8) {
      ctx.fillStyle = '#2a2e38';
      ctx.fillRect(x, 76, 4, 26);
    }

    // Fine knurled gear teeth band 2 (iris)
    ctx.fillStyle = '#0a0b0e';
    ctx.fillRect(0, 178, 1024, 24);
    for (let x = 0; x < 1024; x += 8) {
      ctx.fillStyle = '#282c36';
      ctx.fillRect(x, 180, 4, 20);
    }

    // White & amber engraved focus distance markings (authentic Supreme Prime aesthetic)
    ctx.fillStyle = '#e5e7eb';
    ctx.strokeStyle = '#cbd5e1';
    ctx.font = 'bold 26px monospace';
    const ftMarks = ['∞', "50'", "20'", "12'", "8'", "6'", "4'6", "3'6", "2'6", "2'"];
    ftMarks.forEach((lbl, i) => {
      const x = 44 + i * 96;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x, 26);
      ctx.lineTo(x, 48);
      ctx.stroke();
      ctx.fillText(lbl, x - 12, 68);
    });

    // Amber metric scale below focus gear
    ctx.fillStyle = '#e8a33d';
    ctx.font = 'bold 22px monospace';
    const tMarks = ['T1.5', '2', '2.8', '4', '5.6', '8', '11', '16', '22'];
    tMarks.forEach((lbl, i) => {
      const x = 50 + i * 106;
      ctx.fillText(lbl, x, 160);
    });

    // Small red Leica/Zeiss-style cinema index dot
    ctx.fillStyle = '#d93838';
    ctx.beginPath();
    ctx.arc(140, 224, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d1d5db';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('MASTER PRIME · 35MM', 168, 231);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createFollowFocusRingTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Crisp white beveled dry-erase marking ring around dark center knob
    ctx.fillStyle = '#d8dbe0';
    ctx.beginPath();
    ctx.arc(256, 256, 250, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#9ca3af';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(256, 256, 244, 0, Math.PI * 2);
    ctx.stroke();

    // Fine focus ticks
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * Math.PI * 2;
      const major = i % 4 === 0;
      const inner = major ? 186 : 206;
      ctx.strokeStyle = major ? '#181a20' : '#4b5563';
      ctx.lineWidth = major ? 6 : 3;
      ctx.beginPath();
      ctx.moveTo(256 + Math.cos(a) * inner, 256 + Math.sin(a) * inner);
      ctx.lineTo(256 + Math.cos(a) * 238, 256 + Math.sin(a) * 238);
      ctx.stroke();
    }

    // Center dark anodized wheel cutout
    ctx.fillStyle = '#121418';
    ctx.beginPath();
    ctx.arc(256, 256, 174, 0, Math.PI * 2);
    ctx.fill();

    // Dry-erase amber witness mark
    ctx.fillStyle = '#e8a33d';
    ctx.fillRect(249, 26, 14, 42);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createFluidHeadDialTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#121317';
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = '#3a3f4a';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(128, 128, 118, 0, Math.PI * 2);
    ctx.stroke();

    // Radial machined grooves
    ctx.strokeStyle = '#252932';
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.lineWidth = i % 3 === 0 ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(a) * 68, 128 + Math.sin(a) * 68);
      ctx.lineTo(128 + Math.cos(a) * 112, 128 + Math.sin(a) * 112);
      ctx.stroke();
    }

    ctx.fillStyle = '#8d96a6';
    ctx.font = 'bold 18px monospace';
    ctx.fillText('2575D', 98, 92);
    ctx.fillStyle = '#e5e7eb';
    ctx.font = 'bold 14px monospace';
    ctx.fillText('FLUID HEAD', 86, 174);

    // Center cap bolt
    ctx.fillStyle = '#2e323c';
    ctx.beginPath();
    ctx.arc(128, 128, 22, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createFloorMarkerGroup(): THREE.Group {
  const g = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({
    color: '#e8a33d',
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.355, 36), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.014;
  g.add(ring);

  const tickPts = [
    new THREE.Vector3(-0.56, 0.016, 0),
    new THREE.Vector3(-0.36, 0.016, 0),
    new THREE.Vector3(0.36, 0.016, 0),
    new THREE.Vector3(0.56, 0.016, 0),
    new THREE.Vector3(0, 0.016, -0.56),
    new THREE.Vector3(0, 0.016, -0.36),
    new THREE.Vector3(0, 0.016, 0.36),
    new THREE.Vector3(0, 0.016, 0.56),
  ];
  const ticks = new THREE.LineSegments(
    new THREE.BufferGeometry().setFromPoints(tickPts),
    new THREE.LineBasicMaterial({ color: '#e8a33d', transparent: true, opacity: 0.65 })
  );
  g.add(ticks);
  return g;
}

function buildFrustumGeometry(
  verticalFovDeg: number,
  aspect: number,
  length: number,
  originZ: number
): THREE.BufferGeometry {
  const halfH = Math.tan(((verticalFovDeg * Math.PI) / 180) * 0.5) * length;
  const halfW = halfH * aspect;
  const farZ = originZ - length;

  const o = new THREE.Vector3(0, 0, originZ);
  const tl = new THREE.Vector3(-halfW, halfH, farZ);
  const tr = new THREE.Vector3(halfW, halfH, farZ);
  const br = new THREE.Vector3(halfW, -halfH, farZ);
  const bl = new THREE.Vector3(-halfW, -halfH, farZ);

  const pts = [
    o, tl, o, tr, o, br, o, bl,
    tl, tr, tr, br, br, bl, bl, tl,
    o, new THREE.Vector3(0, 0, farZ),
  ];
  return new THREE.BufferGeometry().setFromPoints(pts);
}

/** Creates a curved flexible braided coax/SDI cable using TubeGeometry. */
function makeCable(points: THREE.Vector3[], radius: number, mat: THREE.Material): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, 20, radius, 8, false);
  return new THREE.Mesh(geo, mat);
}

/** Builds a twin-wheel articulated studio dolly bogie truck. */
function buildDollyBogie(
  rubberMat: THREE.Material,
  darkMetalMat: THREE.Material,
  steelMat: THREE.Material
): THREE.Group {
  const bogie = new THREE.Group();
  // U-shaped caster bracket
  const topPlate = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.045, 16), darkMetalMat);
  topPlate.position.y = 0.21;
  bogie.add(topPlate);

  const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.34), darkMetalMat);
  yoke.position.y = 0.135;
  bogie.add(yoke);

  // Twin skate wheels along Z riding directly on the steel rail
  for (const wz of [-0.11, 0.11]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.056, 20), rubberMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(0, 0.095, wz);
    bogie.add(wheel);

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.062, 14), darkMetalMat);
    hub.rotation.z = Math.PI / 2;
    hub.position.set(0, 0.095, wz);
    bogie.add(hub);

    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.16, 10), steelMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0.095, wz);
    bogie.add(axle);
  }
  return bogie;
}

/**
 * Builds an authentic Hollywood-grade cinema camera rig modeled closely after
 * an ARRI Alexa LF + Master Prime + Swing-Away Matte Box + White-Ring Follow Focus
 * + Dual Wireless Modules/Antennas with looped braided SDI cables + O'Connor 2575D
 * Fluid Head + 8-wheel Studio Dolly on parallel brushed-steel rails.
 * Faces down -Z so root.quaternion / lookAt align directly with optical axis.
 */
export function buildCinemaCameraRig(options: {
  isSoftwareGl: boolean;
  maxAnisotropy: number;
  shotCode: string;
  focalMm: number;
  aperture: string;
  verticalFovDeg: number;
  aspect: number;
  frustumLength: number;
}): CinemaCameraRig {
  const { isSoftwareGl, maxAnisotropy } = options;
  const root = new THREE.Group();
  root.name = 'cinemaCameraRig';

  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'cinemaCameraBody';
  root.add(bodyGroup);

  // Procedural high-contrast studio textures
  const sidePanel = createBodySidePanelTexture(
    options.shotCode,
    options.focalMm,
    options.aperture,
    maxAnisotropy
  );
  const lensTex = createCinemaLensTexture(maxAnisotropy);
  const ffRingTex = createFollowFocusRingTexture(maxAnisotropy);
  const headDialTex = createFluidHeadDialTexture(maxAnisotropy);

  // Coordinated matte-black / gunmetal / brushed steel / rubber PBR palette
  const crinkleMat = new THREE.MeshStandardMaterial({
    color: '#1b1d22',
    roughness: 0.62,
    metalness: 0.42,
  });
  const satinMetalMat = new THREE.MeshStandardMaterial({
    color: '#2c3038',
    roughness: 0.36,
    metalness: 0.78,
  });
  const machinedSteelMat = new THREE.MeshStandardMaterial({
    color: '#88909e',
    roughness: 0.22,
    metalness: 0.94,
  });
  const matteRubberMat = new THREE.MeshStandardMaterial({
    color: '#121316',
    roughness: 0.92,
    metalness: 0.05,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: '#17191e',
    roughness: 0.48,
    metalness: 0.3,
  });
  const cableMat = new THREE.MeshStandardMaterial({
    color: '#101216',
    roughness: 0.78,
    metalness: 0.14,
  });
  const woodTieMat = new THREE.MeshStandardMaterial({
    color: '#231f1b',
    roughness: 0.88,
    metalness: 0.04,
  });
  const redAccentMat = new THREE.MeshStandardMaterial({
    color: '#d93838',
    emissive: new THREE.Color('#7a1616'),
    emissiveIntensity: 0.55,
    roughness: 0.35,
    metalness: 0.2,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    map: lensTex,
    roughness: 0.38,
    metalness: 0.68,
  });
  const glassElementMat = new THREE.MeshPhysicalMaterial({
    color: '#193152',
    roughness: 0.03,
    metalness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
    reflectivity: 1.0,
    iridescence: isSoftwareGl ? 0 : 0.85,
    iridescenceIOR: 1.38,
  });
  const sidePanelMat = new THREE.MeshStandardMaterial({
    map: sidePanel.texture,
    roughness: 0.52,
    metalness: 0.45,
  });

  // ── 1. Chunky ARRI-Style Machined Camera Body Shell ─────────────────────────
  const bodyShape = new THREE.Shape();
  const bw = 0.11;
  const bh = 0.115;
  const cr = 0.018;
  bodyShape.moveTo(-bw + cr, -bh);
  bodyShape.lineTo(bw - cr, -bh);
  bodyShape.quadraticCurveTo(bw, -bh, bw, -bh + cr);
  bodyShape.lineTo(bw, bh - cr);
  bodyShape.quadraticCurveTo(bw, bh, bw - cr, bh);
  bodyShape.lineTo(-bw + cr, bh);
  bodyShape.quadraticCurveTo(-bw, bh, -bw, bh - cr);
  bodyShape.lineTo(-bw, -bh + cr);
  bodyShape.quadraticCurveTo(-bw, -bh, -bw + cr, -bh);

  const chassisGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.35,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  chassisGeo.translate(0, 0, -0.07);
  const chassis = new THREE.Mesh(chassisGeo, crinkleMat);
  chassis.castShadow = !isSoftwareGl;
  chassis.receiveShadow = !isSoftwareGl;
  bodyGroup.add(chassis);

  // Side recessed operator door panels (both sides readable in 3/4 view)
  const leftDoor = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.195, 0.34), sidePanelMat);
  leftDoor.position.set(-0.123, 0, 0.11);
  bodyGroup.add(leftDoor);
  const rightDoor = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.195, 0.34), sidePanelMat);
  rightDoor.position.set(0.123, 0, 0.11);
  bodyGroup.add(rightDoor);

  // Raised machined side handle/cage bars
  for (const sx of [-0.125, 0.125]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.022, 0.36), satinMetalMat);
    rail.position.set(sx, 0.115, 0.11);
    bodyGroup.add(rail);
  }

  // Front PL turret housing block + brushed stainless locking collar
  const turretBlock = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.21, 0.055), satinMetalMat);
  turretBlock.position.set(0, 0, -0.102);
  bodyGroup.add(turretBlock);

  const plCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.094, 0.04, 28), machinedSteelMat);
  plCollar.rotation.x = Math.PI / 2;
  plCollar.position.set(0, 0, -0.145);
  bodyGroup.add(plCollar);

  // ── 2. Top Cheese Plate, Multi-Point Carry Handle & Rear Bridge ─────────────
  const topPlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.022, 0.34), satinMetalMat);
  topPlate.position.set(0, 0.132, 0.11);
  bodyGroup.add(topPlate);

  const handleFrontPost = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.095, 0.042), satinMetalMat);
  handleFrontPost.position.set(0, 0.185, -0.02);
  bodyGroup.add(handleFrontPost);

  const handleRearPost = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.095, 0.042), satinMetalMat);
  handleRearPost.position.set(0, 0.185, 0.24);
  bodyGroup.add(handleRearPost);

  const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 14), matteRubberMat);
  handleBar.rotation.x = Math.PI / 2;
  handleBar.position.set(0, 0.232, 0.11);
  bodyGroup.add(handleBar);

  // Extended rear crossbar mount
  const rearTopRail = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.024, 0.15), satinMetalMat);
  rearTopRail.position.set(0, 0.235, 0.31);
  bodyGroup.add(rearTopRail);

  // ── 3. Heavy Sliding Bridgeplate, Dovetail & Dual 19mm Carbon Support Rods ──
  const bridgePlate = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.042, 0.44), satinMetalMat);
  bridgePlate.position.set(0, -0.145, 0.04);
  bodyGroup.add(bridgePlate);

  const dovetailPlate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.024, 0.56), crinkleMat);
  dovetailPlate.position.set(0, -0.178, 0.05);
  bodyGroup.add(dovetailPlate);

  // Twin thick 19mm front support rods with machined steel end plugs
  for (const rx of [-0.072, 0.072]) {
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.72, 12), carbonMat);
    rod.rotation.x = Math.PI / 2;
    rod.position.set(rx, -0.132, -0.2);
    bodyGroup.add(rod);

    const endCap = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.016, 12), machinedSteelMat);
    endCap.rotation.x = Math.PI / 2;
    endCap.position.set(rx, -0.132, -0.56);
    bodyGroup.add(endCap);
  }

  // ── 4. Big Fat Cinema Master Prime Lens (Heavy Realistic Proportions!) ───────
  const lensBarrelRear = new THREE.Mesh(
    new THREE.CylinderGeometry(0.088, 0.086, 0.12, 32),
    satinMetalMat
  );
  lensBarrelRear.rotation.x = Math.PI / 2;
  lensBarrelRear.position.set(0, 0, -0.22);
  lensBarrelRear.castShadow = !isSoftwareGl;
  bodyGroup.add(lensBarrelRear);

  const lensBarrelMain = new THREE.Mesh(
    new THREE.CylinderGeometry(0.1, 0.095, 0.25, 32, 1, false),
    lensMat
  );
  lensBarrelMain.rotation.x = Math.PI / 2;
  lensBarrelMain.rotation.y = Math.PI / 2;
  lensBarrelMain.position.set(0, 0, -0.355);
  lensBarrelMain.castShadow = !isSoftwareGl;
  bodyGroup.add(lensBarrelMain);

  // Three prominent cinema gear rings (iris / focus / zoom)
  for (const [rz, rr] of [
    [-0.255, 0.104],
    [-0.365, 0.108],
    [-0.455, 0.104],
  ] as const) {
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, 0.028, 32), matteRubberMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 0, rz);
    bodyGroup.add(ring);
  }

  // Thin machined silver front beauty ring & coated recessed optical dome
  const beautyRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.102, 0.1, 0.018, 32),
    machinedSteelMat
  );
  beautyRing.rotation.x = Math.PI / 2;
  beautyRing.position.set(0, 0, -0.49);
  bodyGroup.add(beautyRing);

  const opticalElement = new THREE.Mesh(
    new THREE.SphereGeometry(0.086, 28, 18, 0, Math.PI * 2, 0, Math.PI * 0.44),
    glassElementMat
  );
  opticalElement.rotation.x = -Math.PI / 2;
  opticalElement.position.set(0, 0, -0.465);
  bodyGroup.add(opticalElement);

  // Lens support bridge bracket underneath barrel connecting to 19mm rods
  const lensSupport = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.048, 0.044), satinMetalMat);
  lensSupport.position.set(0, -0.11, -0.27);
  bodyGroup.add(lensSupport);

  // ── 5. Oversized Squared Carbon Swing-Away Matte Box & Wide French Flag ─────
  const mbBack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.23, 0.032), carbonMat);
  mbBack.position.set(0, 0, -0.51);
  bodyGroup.add(mbBack);

  // Dual filter stage tray tabs sticking up cleanly above matte box
  for (const fz of [-0.515, -0.492]) {
    const trayTab = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.028, 0.012), satinMetalMat);
    trayTab.position.set(0, 0.128, fz);
    bodyGroup.add(trayTab);
  }

  // Deep matte-black rectangular carbon hood (authentic ARRI LMB / Bright Tangerine shape)
  const hoodDepth = 0.155;
  const hoodZ = -0.595;
  const mbTop = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.014, hoodDepth), matteRubberMat);
  mbTop.position.set(0, 0.122, hoodZ);
  bodyGroup.add(mbTop);
  const mbBot = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.014, hoodDepth), matteRubberMat);
  mbBot.position.set(0, -0.122, hoodZ);
  bodyGroup.add(mbBot);
  const mbL = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.25, hoodDepth), matteRubberMat);
  mbL.position.set(-0.184, 0, hoodZ);
  bodyGroup.add(mbL);
  const mbR = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.25, hoodDepth), matteRubberMat);
  mbR.position.set(0.184, 0, hoodZ);
  bodyGroup.add(mbR);

  // Wide sharp forward-angled top eyebrow French flag
  const topFlag = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.009, 0.24), matteRubberMat);
  topFlag.position.set(0, 0.155, -0.755);
  topFlag.rotation.x = 0.22;
  bodyGroup.add(topFlag);

  // Thin silver swing-away hinge bar & locking thumbscrews
  const mbHinge = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.36, 8), machinedSteelMat);
  mbHinge.rotation.z = Math.PI / 2;
  mbHinge.position.set(0, 0.126, -0.665);
  bodyGroup.add(mbHinge);

  // ── 6. Iconic White-Ring Studio Follow Focus (Left Operator Side) ───────────
  const ffBridge = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.044, 0.055), satinMetalMat);
  ffBridge.position.set(-0.1, -0.112, -0.355);
  bodyGroup.add(ffBridge);

  const ffGearbox = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.088, 0.068), crinkleMat);
  ffGearbox.position.set(-0.13, -0.055, -0.355);
  bodyGroup.add(ffGearbox);

  // Prominent angled white beveled marking drum facing left operator side
  const ffWheelHousing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.088, 0.072, 0.05, 28),
    matteRubberMat
  );
  ffWheelHousing.rotation.z = Math.PI / 2;
  ffWheelHousing.position.set(-0.185, -0.042, -0.355);
  bodyGroup.add(ffWheelHousing);

  const ffWhiteFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.086, 32),
    new THREE.MeshBasicMaterial({ map: ffRingTex })
  );
  ffWhiteFace.rotation.y = -Math.PI / 2;
  ffWhiteFace.position.set(-0.212, -0.042, -0.355);
  bodyGroup.add(ffWhiteFace);

  // Center brushed-steel focus crank hub
  const ffCenterKnob = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.044, 0.042, 20),
    satinMetalMat
  );
  ffCenterKnob.rotation.z = Math.PI / 2;
  ffCenterKnob.position.set(-0.222, -0.042, -0.355);
  bodyGroup.add(ffCenterKnob);

  // Right-side lens motor driving the focus ring
  const lensMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.11, 14), satinMetalMat);
  lensMotor.position.set(0.115, -0.03, -0.255);
  bodyGroup.add(lensMotor);

  // ── 7. Articulated Angled EVF with Tapered Rubber Eyecup ────────────────────
  const evfBracket = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.18, 10), machinedSteelMat);
  evfBracket.rotation.z = Math.PI / 2;
  evfBracket.position.set(-0.085, 0.19, -0.085);
  bodyGroup.add(evfBracket);

  const evfBody = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.16, 18), crinkleMat);
  evfBody.rotation.x = Math.PI / 2;
  evfBody.position.set(-0.145, 0.195, -0.01);
  evfBody.rotation.y = -0.22;
  bodyGroup.add(evfBody);

  const evfCap = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.038, 0.072, 18, 1, true), matteRubberMat);
  evfCap.rotation.x = Math.PI / 2;
  evfCap.position.set(-0.162, 0.215, 0.095);
  evfCap.rotation.y = -0.22;
  bodyGroup.add(evfCap);

  // ── 8. Dual Top-Mounted Wireless Modules, Antennas & Looped Braided Cables ──
  // Front-top MDR / Wireless Focus Receiver on magic arm
  const armBase = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 10), machinedSteelMat);
  armBase.position.set(-0.06, 0.255, -0.15);
  bodyGroup.add(armBase);
  const armPost = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.14, 10), satinMetalMat);
  armPost.position.set(-0.06, 0.315, -0.15);
  bodyGroup.add(armPost);

  const frontRxBox = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.16, 0.052), crinkleMat);
  frontRxBox.position.set(-0.06, 0.42, -0.15);
  frontRxBox.castShadow = !isSoftwareGl;
  bodyGroup.add(frontRxBox);

  // Subtle metallic front label bar on receiver
  const rxAccent = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.02, 0.008), machinedSteelMat);
  rxAccent.position.set(-0.06, 0.375, -0.177);
  bodyGroup.add(rxAccent);

  // Tall vertical rubber-duck antenna on front receiver
  const frontAntBase = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.024, 10), machinedSteelMat);
  frontAntBase.position.set(-0.025, 0.51, -0.15);
  bodyGroup.add(frontAntBase);
  const frontAnt = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.01, 0.2, 10), matteRubberMat);
  frontAnt.position.set(-0.025, 0.62, -0.15);
  bodyGroup.add(frontAnt);

  // Rear-top Wireless Video Transmitter (Teradek style) with TWIN antennas
  const rearTxBox = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.14, 0.056), crinkleMat);
  rearTxBox.position.set(0.02, 0.31, 0.29);
  rearTxBox.castShadow = !isSoftwareGl;
  bodyGroup.add(rearTxBox);

  for (const ax of [-0.016, 0.046]) {
    const antStem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.009, 0.19, 10), matteRubberMat);
    antStem.position.set(ax, 0.47, 0.29);
    bodyGroup.add(antStem);
  }

  // Authentic curved braided SDI/coax cables looping from top receiver down to body & lens
  const cable1 = makeCable(
    [
      new THREE.Vector3(-0.09, 0.38, -0.17),
      new THREE.Vector3(-0.19, 0.28, -0.25),
      new THREE.Vector3(-0.17, 0.14, -0.2),
      new THREE.Vector3(-0.11, 0.06, -0.09),
    ],
    0.0065,
    cableMat
  );
  bodyGroup.add(cable1);

  const cable2 = makeCable(
    [
      new THREE.Vector3(-0.09, 0.36, -0.14),
      new THREE.Vector3(-0.22, 0.22, -0.32),
      new THREE.Vector3(-0.14, 0.08, -0.29),
      new THREE.Vector3(-0.06, -0.02, -0.23),
    ],
    0.0055,
    cableMat
  );
  bodyGroup.add(cable2);

  // Subtle red status LED on side & rear
  const tally = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.014, 0.014), redAccentMat);
  tally.position.set(-0.128, 0.048, -0.025);
  bodyGroup.add(tally);

  // ── 9. Heavy Rear Gold-Mount / V-Mount Cinema Battery Brick ─────────────────
  const battPlate = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.21, 0.028), satinMetalMat);
  battPlate.position.set(0, 0.005, 0.31);
  bodyGroup.add(battPlate);

  const batteryBrick = new THREE.Mesh(new THREE.BoxGeometry(0.175, 0.215, 0.115), crinkleMat);
  batteryBrick.position.set(0, 0.005, 0.382);
  batteryBrick.castShadow = !isSoftwareGl;
  bodyGroup.add(batteryBrick);

  // Side steel battery latch
  const latch = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.055, 0.03), machinedSteelMat);
  latch.position.set(-0.094, 0.05, 0.355);
  bodyGroup.add(latch);

  // ── 10. Precision 16:9 FOV Frustum Pyramid ──────────────────────────────────
  const frustumGeo = buildFrustumGeometry(
    options.verticalFovDeg,
    options.aspect,
    options.frustumLength,
    -0.54
  );
  const frustumLines = new THREE.LineSegments(
    frustumGeo,
    new THREE.LineBasicMaterial({
      color: '#e8a33d',
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    })
  );
  bodyGroup.add(frustumLines);

  // ── 11. Heavy-Duty O'Connor Fluid Head + Hydraulic Studio Dolly + Track ─────
  const pedestalGroup = new THREE.Group();
  pedestalGroup.name = 'hollywoodDollySystem';

  // Fluid head upper cradle & sliding balance plate
  const headMount = new THREE.Group();
  headMount.name = 'fluidHeadAssembly';
  pedestalGroup.add(headMount);

  const headCradle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.09, 0.34), satinMetalMat);
  headCradle.position.set(0, -0.225, 0.04);
  headMount.add(headCradle);

  // Massive drum counterbalance barrel (iconic O'Connor 2575D side profile)
  const headDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.25, 28), crinkleMat);
  headDrum.rotation.z = Math.PI / 2;
  headDrum.position.set(0, -0.35, 0.05);
  headDrum.castShadow = !isSoftwareGl;
  headMount.add(headDrum);

  const headDialMat = new THREE.MeshBasicMaterial({ map: headDialTex });
  for (const dx of [-0.128, 0.128]) {
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.138, 28), headDialMat);
    face.rotation.y = dx < 0 ? -Math.PI / 2 : Math.PI / 2;
    face.position.set(dx, -0.35, 0.05);
    headMount.add(face);
  }

  // Heavy lower fluid-head block + 150mm ball base
  const headBase = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.18, 0.25), crinkleMat);
  headBase.position.set(0, -0.5, 0.05);
  headMount.add(headBase);

  const mitchellRing = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.165, 0.07, 24), satinMetalMat);
  mitchellRing.position.set(0, -0.615, 0.05);
  headMount.add(mitchellRing);

  // Long angled telescoping operator pan bar extending rear-left
  const panBar = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.56, 10), satinMetalMat);
  panBar.position.set(-0.14, -0.45, 0.34);
  panBar.rotation.x = 1.24;
  panBar.rotation.z = -0.18;
  headMount.add(panBar);

  const panGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 12), matteRubberMat);
  panGrip.position.set(-0.185, -0.53, 0.56);
  panGrip.rotation.x = 1.24;
  panGrip.rotation.z = -0.18;
  headMount.add(panGrip);

  // Telescopic Hydraulic Bazooka Column (expands smoothly with camera height!)
  const bazookaOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.125, 1.0, 20), crinkleMat);
  bazookaOuter.name = 'bazookaColumn';
  bazookaOuter.castShadow = !isSoftwareGl;
  pedestalGroup.add(bazookaOuter);

  // Heavy Fisher/Chapman Studio Dolly Platform Chassis
  const dollyDeck = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.1, 1.24), crinkleMat);
  dollyDeck.position.set(0, 0.3, 0.08);
  dollyDeck.castShadow = !isSoftwareGl;
  dollyDeck.receiveShadow = !isSoftwareGl;
  pedestalGroup.add(dollyDeck);

  // Side machined bumper rails + hydraulic accumulator drum on rear deck
  for (const bx of [-0.46, 0.46]) {
    const lip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.06, 1.22), satinMetalMat);
    lip.position.set(bx, 0.31, 0.08);
    pedestalGroup.add(lip);
  }
  const hydroDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.15, 28), satinMetalMat);
  hydroDrum.position.set(0, 0.42, 0.42);
  pedestalGroup.add(hydroDrum);

  // 4 Twin-Wheel Articulated Dolly Bogies resting flush on the rails
  const bogieOffsets: Array<[number, number]> = [
    [-0.38, -0.34],
    [0.38, -0.34],
    [-0.38, 0.5],
    [0.38, 0.5],
  ];
  for (const [bx, bz] of bogieOffsets) {
    const bogie = buildDollyBogie(matteRubberMat, satinMetalMat, machinedSteelMat);
    bogie.position.set(bx, 0.06, bz);
    pedestalGroup.add(bogie);
  }

  // Parallel Brushed-Steel Cinema Dolly Rails + Composite Cross-Ties
  const railLen = 4.4;
  for (const rx of [-0.38, 0.38]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, railLen, 16), machinedSteelMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(rx, 0.06, 0.05);
    pedestalGroup.add(rail);
  }
  for (let i = -3; i <= 3; i++) {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.034, 0.085), woodTieMat);
    tie.position.set(0, 0.017, i * 0.68 + 0.05);
    tie.receiveShadow = !isSoftwareGl;
    pedestalGroup.add(tie);
  }

  // Draped floor dolly cable coil next to the rail for realistic soundstage texture
  const floorCable = makeCable(
    [
      new THREE.Vector3(-0.66, 0.02, 0.9),
      new THREE.Vector3(-0.56, 0.02, 0.4),
      new THREE.Vector3(-0.72, 0.02, -0.15),
      new THREE.Vector3(-0.58, 0.02, -0.85),
    ],
    0.014,
    cableMat
  );
  pedestalGroup.add(floorCable);

  // Vertical dashed plumb-line + floor X/Z mark when camera leaves dolly range (crane/free-fly)
  const plumbGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, -1, 0),
  ]);
  const plumbLine = new THREE.Line(
    plumbGeo,
    new THREE.LineDashedMaterial({
      color: '#e8a33d',
      dashSize: 0.14,
      gapSize: 0.09,
      transparent: true,
      opacity: 0.58,
    })
  );
  plumbLine.computeLineDistances();

  const floorMarker = createFloorMarkerGroup();

  const updateGroundReference = () => {
    const camY = root.position.y;
    floorMarker.position.set(root.position.x, 0, root.position.z);

    const topY = Math.max(0.02, camY - 0.18);
    const posAttr = plumbLine.geometry.getAttribute('position') as THREE.BufferAttribute;
    posAttr.setXYZ(0, root.position.x, topY, root.position.z);
    posAttr.setXYZ(1, root.position.x, 0.015, root.position.z);
    posAttr.needsUpdate = true;
    plumbLine.computeLineDistances();

    // Show full Hollywood Dolly + O'Connor Fluid Head when in studio dolly/riser height
    const showDolly = camY >= 0.92 && camY <= 2.95;
    pedestalGroup.visible = showDolly;
    plumbLine.visible = !showDolly;
    floorMarker.visible = !showDolly;
    if (showDolly) {
      pedestalGroup.position.set(root.position.x, 0, root.position.z);
      // Orient dolly/fluid head pan with camera yaw while keeping tracks level on floor
      const euler = new THREE.Euler().setFromQuaternion(root.quaternion, 'YXZ');
      pedestalGroup.rotation.y = euler.y;
      headMount.position.y = camY;
      const colHeight = Math.max(0.18, camY - 0.92);
      bazookaOuter.scale.set(1, colHeight, 1);
      bazookaOuter.position.set(0, 0.35 + colHeight * 0.5, 0.05);
    }
  };

  const updateLens = (
    focalMm: number,
    verticalFovDeg: number,
    aspect: number,
    frustumLen: number
  ) => {
    const newGeo = buildFrustumGeometry(verticalFovDeg, aspect, frustumLen, -0.54);
    frustumLines.geometry.dispose();
    frustumLines.geometry = newGeo;
    const lensScale = THREE.MathUtils.clamp(0.84 + (focalMm - 14) / 230, 0.84, 1.38);
    lensBarrelMain.scale.set(1, lensScale, 1);
    sidePanel.redraw(options.shotCode, focalMm, options.aperture);
  };

  let curShot = options.shotCode;
  let curAperture = options.aperture;
  const setReadout = (shotCode: string, focalMm: number, aperture: string) => {
    curShot = shotCode;
    curAperture = aperture;
    sidePanel.redraw(curShot, focalMm, curAperture);
  };

  const disposeTextures = () => {
    sidePanel.texture.dispose();
    lensTex.dispose();
    ffRingTex.dispose();
    headDialTex.dispose();
  };

  updateGroundReference();

  return {
    root,
    bodyGroup,
    frustumLines,
    plumbLine,
    floorMarker,
    pedestalGroup,
    updateLens,
    updateGroundReference,
    setReadout,
    disposeTextures,
  };
}
