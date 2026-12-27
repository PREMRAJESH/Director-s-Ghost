import * as THREE from 'three';

interface MannequinPalette {
  name: string;
  base: string;
  grain: string;
  trim: string;
  tape: string;
}

const MANNEQUIN_PALETTES: MannequinPalette[] = [
  {
    name: 'birch',
    base: '#c9ad8a',
    grain: '#9e805e',
    trim: '#262930',
    tape: '#e8a33d',
  },
  {
    name: 'slate',
    base: '#9ba6b5',
    grain: '#6d7887',
    trim: '#22262e',
    tape: '#58a6ff',
  },
  {
    name: 'walnut',
    base: '#b08b6f',
    grain: '#7c5d47',
    trim: '#262326',
    tape: '#f06e6e',
  },
];

function createWoodSculptTexture(
  baseHex: string,
  grainHex: string,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle organic turned-wood / sculptural resin grain lines
    ctx.strokeStyle = grainHex;
    for (let i = 0; i < 64; i++) {
      const x = (i / 64) * 256 + Math.sin(i * 1.7) * 3;
      ctx.globalAlpha = 0.08 + ((i * 19) % 10) * 0.008;
      ctx.lineWidth = 1 + (i % 3) * 0.6;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      for (let y = 0; y <= 256; y += 32) {
        ctx.lineTo(x + Math.sin(y * 0.035 + i * 0.8) * 3.5, y);
      }
      ctx.stroke();
    }

    // Subtle matte micro-grain
    ctx.globalAlpha = 1;
    for (let i = 0; i < 900; i++) {
      const x = (i * 53) % 256;
      const y = (i * 131 + Math.floor(i / 5) * 19) % 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.045)';
      ctx.fillRect(x, y, 2, 2);
    }

    // Delicate artisan horizontal lathe band hints
    ctx.strokeStyle = 'rgba(0,0,0,0.055)';
    ctx.lineWidth = 1;
    for (let y = 32; y < 256; y += 64) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function makeLathe(
  points: Array<[number, number]>,
  segments = 20,
  scaleX = 1,
  scaleZ = 1
): THREE.LatheGeometry {
  const vecs = points.map(([r, y]) => new THREE.Vector2(Math.max(0.002, r), y));
  const geo = new THREE.LatheGeometry(vecs, segments);
  if (scaleX !== 1 || scaleZ !== 1) {
    geo.scale(scaleX, 1, scaleZ);
  }
  geo.computeVertexNormals();
  return geo;
}

export interface MannequinResult {
  group: THREE.Group;
  disposeTextures: () => void;
}

/**
 * Builds anatomically proportioned, high-detail articulated studio blocking mannequins
 * (~1.76m tall, grounded flush at y = 0) with turned wood/resin bodies, machined dark
 * anodized ball joints, sculpted facial planes, natural asymmetric poses, and floor T-marks.
 */
export function buildBlockingMannequins(options: {
  actorCount: number;
  isSoftwareGl: boolean;
  maxAnisotropy: number;
  shadowTex: THREE.CanvasTexture;
}): MannequinResult {
  const { actorCount, isSoftwareGl, maxAnisotropy, shadowTex } = options;

  const group = new THREE.Group();
  group.name = 'actorBlockingGroup';

  const textures: THREE.Texture[] = [];

  // Shared high-contrast anodized joint, trim, and footwear materials
  const jointMat = new THREE.MeshStandardMaterial({
    color: '#23262e',
    roughness: 0.28,
    metalness: 0.84,
  });
  const brassAccentMat = new THREE.MeshStandardMaterial({
    color: '#b89456',
    roughness: 0.3,
    metalness: 0.88,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: '#1b1d22',
    roughness: 0.72,
    metalness: 0.12,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: '#101216',
    roughness: 0.9,
    metalness: 0.05,
  });
  const harnessMat = new THREE.MeshStandardMaterial({
    color: '#2d313b',
    roughness: 0.85,
    metalness: 0.08,
  });
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });

  // Shared sculpted anatomical geometries (reused across all actor instances)
  const torsoGeo = makeLathe(
    [
      [0.085, 0.0],
      [0.128, 0.045],
      [0.132, 0.12],
      [0.152, 0.22],
      [0.184, 0.34],
      [0.194, 0.43],
      [0.178, 0.495],
      [0.115, 0.528],
      [0.056, 0.54],
    ],
    26,
    1.12,
    0.72
  );
  const pelvisGeo = makeLathe(
    [
      [0.072, 0.0],
      [0.136, 0.032],
      [0.154, 0.092],
      [0.146, 0.158],
      [0.124, 0.198],
      [0.086, 0.214],
    ],
    22,
    1.08,
    0.74
  );
  const thighGeo = makeLathe(
    [
      [0.046, -0.4],
      [0.056, -0.31],
      [0.069, -0.18],
      [0.079, -0.05],
      [0.072, 0.0],
    ],
    18,
    0.96,
    1.04
  );
  const calfGeo = makeLathe(
    [
      [0.032, -0.39],
      [0.037, -0.31],
      [0.053, -0.17],
      [0.059, -0.085],
      [0.046, 0.0],
    ],
    18,
    0.94,
    1.04
  );
  const upperArmGeo = makeLathe(
    [
      [0.036, -0.27],
      [0.041, -0.19],
      [0.047, -0.08],
      [0.049, -0.02],
      [0.039, 0.0],
    ],
    16,
    0.95,
    1.02
  );
  const forearmGeo = makeLathe(
    [
      [0.024, -0.25],
      [0.029, -0.17],
      [0.04, -0.065],
      [0.038, 0.0],
    ],
    16,
    0.92,
    1.04
  );
  const neckGeo = makeLathe(
    [
      [0.059, 0.0],
      [0.051, 0.04],
      [0.048, 0.082],
      [0.054, 0.11],
    ],
    18,
    0.96,
    1.02
  );
  // Sculpted egg/cranium profile with tapered jawline & chin
  const headGeo = makeLathe(
    [
      [0.004, -0.128],
      [0.036, -0.118],
      [0.062, -0.088],
      [0.082, -0.038],
      [0.094, 0.018],
      [0.098, 0.066],
      [0.089, 0.106],
      [0.062, 0.132],
      [0.025, 0.144],
      [0.004, 0.146],
    ],
    26,
    0.89,
    1.06
  );

  // Sculpted boot upper via beveled ExtrudeGeometry
  const bootShape = new THREE.Shape();
  bootShape.moveTo(-0.042, -0.065);
  bootShape.quadraticCurveTo(-0.048, 0.02, -0.043, 0.105);
  bootShape.quadraticCurveTo(-0.038, 0.162, 0.0, 0.168);
  bootShape.quadraticCurveTo(0.038, 0.162, 0.043, 0.105);
  bootShape.quadraticCurveTo(0.048, 0.02, 0.042, -0.065);
  bootShape.quadraticCurveTo(0.0, -0.082, -0.042, -0.065);

  const bootSoleGeo = new THREE.ExtrudeGeometry(bootShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  bootSoleGeo.rotateX(Math.PI / 2);
  bootSoleGeo.computeVertexNormals();

  const bootUpperGeo = new THREE.BoxGeometry(0.078, 0.056, 0.13);
  const bootToeGeo = new THREE.SphereGeometry(0.041, 14, 10);
  bootToeGeo.scale(1.0, 0.65, 1.35);

  // Sculpted hand paddle
  const palmShape = new THREE.Shape();
  palmShape.moveTo(-0.022, 0);
  palmShape.lineTo(-0.026, -0.075);
  palmShape.quadraticCurveTo(-0.02, -0.118, 0, -0.122);
  palmShape.quadraticCurveTo(0.02, -0.118, 0.026, -0.075);
  palmShape.lineTo(0.022, 0);
  palmShape.closePath();
  const palmGeo = new THREE.ExtrudeGeometry(palmShape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  palmGeo.translate(0, 0, -0.008);
  palmGeo.computeVertexNormals();

  // Natural stance presets so multi-actor setups feel cinematic, not mirrored clones
  const poses = [
    {
      scale: 1.01,
      yaw: 0.06,
      torsoTwist: -0.05,
      headYaw: 0.04,
      headPitch: -0.02,
      lShoulderX: 0.08,
      lShoulderZ: 0.14,
      lElbowX: -0.26,
      rShoulderX: -0.12,
      rShoulderZ: -0.16,
      rElbowX: -0.44,
      lThighX: -0.04,
      rThighX: 0.04,
      rFootYaw: -0.14,
      lFootYaw: 0.1,
    },
    {
      scale: 0.96,
      yaw: -0.24,
      torsoTwist: 0.08,
      headYaw: 0.12,
      headPitch: 0.02,
      lShoulderX: -0.16,
      lShoulderZ: 0.12,
      lElbowX: -0.52,
      rShoulderX: 0.08,
      rShoulderZ: -0.12,
      rElbowX: -0.22,
      lThighX: 0.03,
      rThighX: -0.03,
      rFootYaw: -0.12,
      lFootYaw: 0.16,
    },
    {
      scale: 0.985,
      yaw: 0.22,
      torsoTwist: -0.06,
      headYaw: -0.1,
      headPitch: -0.01,
      lShoulderX: 0.06,
      lShoulderZ: 0.18,
      lElbowX: -0.34,
      rShoulderX: -0.08,
      rShoulderZ: -0.14,
      rElbowX: -0.3,
      lThighX: -0.02,
      rThighX: 0.02,
      rFootYaw: -0.18,
      lFootYaw: 0.08,
    },
  ];

  for (let i = 0; i < actorCount; i++) {
    const pal = MANNEQUIN_PALETTES[i % MANNEQUIN_PALETTES.length]!;
    const pose = poses[i % poses.length]!;

    const woodTex = createWoodSculptTexture(pal.base, pal.grain, maxAnisotropy);
    textures.push(woodTex);

    const bodyMat = new THREE.MeshStandardMaterial({
      map: woodTex,
      roughness: 0.68,
      metalness: 0.04,
    });
    const visorMat = new THREE.MeshStandardMaterial({
      color: pal.tape,
      roughness: 0.34,
      metalness: 0.45,
    });

    const root = new THREE.Group();
    root.name = `blockingActor_${i}`;
    const offsetX = (i - (actorCount - 1) / 2) * 1.15;
    root.position.set(offsetX, 0, -1.2);
    root.scale.setScalar(pose.scale);

    // Ground contact shadow + actor gaffer T-mark tape
    const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 1.12), shadowMat);
    contactShadow.rotation.x = -Math.PI / 2;
    contactShadow.position.y = 0.016;
    root.add(contactShadow);

    const tapeMat = new THREE.MeshBasicMaterial({
      color: pal.tape,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const tapeBar = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.036), tapeMat);
    tapeBar.rotation.x = -Math.PI / 2;
    tapeBar.position.set(0, 0.018, 0.19);
    root.add(tapeBar);
    const tapeStem = new THREE.Mesh(new THREE.PlaneGeometry(0.036, 0.2), tapeMat);
    tapeStem.rotation.x = -Math.PI / 2;
    tapeStem.position.set(0, 0.018, 0.095);
    root.add(tapeStem);

    // Inner rotated body root so ground tape stays aligned with camera plane
    const figure = new THREE.Group();
    figure.rotation.y = pose.yaw;
    root.add(figure);

    // Subtle ankle/foot grounding at y = 0.016 (just flush atop green floor apron)
    const groundY = 0.015;
    const legSpecs = [
      { side: -1, hipX: -0.102, thighX: pose.lThighX, footYaw: pose.lFootYaw },
      { side: 1, hipX: 0.102, thighX: pose.rThighX, footYaw: pose.rFootYaw },
    ];

    for (const ls of legSpecs) {
      // Sculpted boot grounded on stage floor
      const footGroup = new THREE.Group();
      footGroup.position.set(ls.hipX * 1.08, groundY, 0.01);
      footGroup.rotation.y = ls.footYaw;

      const sole = new THREE.Mesh(bootSoleGeo, soleMat);
      sole.position.set(0, 0.026, -0.02);
      sole.castShadow = !isSoftwareGl;
      footGroup.add(sole);

      const upper = new THREE.Mesh(bootUpperGeo, bootMat);
      upper.position.set(0, 0.056, -0.01);
      upper.castShadow = !isSoftwareGl;
      footGroup.add(upper);

      const toe = new THREE.Mesh(bootToeGeo, bootMat);
      toe.position.set(0, 0.044, 0.068);
      toe.castShadow = !isSoftwareGl;
      footGroup.add(toe);

      const ankleCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.039, 0.044, 0.048, 14), bootMat);
      ankleCuff.position.set(0, 0.095, -0.02);
      footGroup.add(ankleCuff);

      const ankleBall = new THREE.Mesh(new THREE.SphereGeometry(0.031, 14, 12), jointMat);
      ankleBall.position.set(0, 0.118, -0.018);
      footGroup.add(ankleBall);

      figure.add(footGroup);

      // Hip -> Thigh -> Knee -> Calf hierarchy
      const hipPivot = new THREE.Group();
      hipPivot.position.set(ls.hipX, groundY + 0.89, 0);
      hipPivot.rotation.x = ls.thighX;
      hipPivot.rotation.z = ls.side * 0.025;

      const hipBall = new THREE.Mesh(new THREE.SphereGeometry(0.054, 16, 12), jointMat);
      hipPivot.add(hipBall);

      const thigh = new THREE.Mesh(thighGeo, bodyMat);
      thigh.castShadow = !isSoftwareGl;
      hipPivot.add(thigh);

      const kneePivot = new THREE.Group();
      kneePivot.position.set(0, -0.4, 0);
      kneePivot.rotation.x = -ls.thighX * 0.7;

      const kneeBall = new THREE.Mesh(new THREE.SphereGeometry(0.044, 16, 12), jointMat);
      kneePivot.add(kneeBall);

      const kneePin = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.014, 0.102, 12),
        brassAccentMat
      );
      kneePin.rotation.z = Math.PI / 2;
      kneePivot.add(kneePin);

      const calf = new THREE.Mesh(calfGeo, bodyMat);
      calf.castShadow = !isSoftwareGl;
      kneePivot.add(calf);

      hipPivot.add(kneePivot);
      figure.add(hipPivot);
    }

    // Pelvis + Waist Ring + Sculpted Torso
    const pelvis = new THREE.Mesh(pelvisGeo, bodyMat);
    pelvis.position.set(0, groundY + 0.81, 0);
    pelvis.castShadow = !isSoftwareGl;
    figure.add(pelvis);

    const beltBand = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.012, 10, 28), harnessMat);
    beltBand.rotation.x = Math.PI / 2;
    beltBand.scale.set(1.06, 0.76, 1);
    beltBand.position.set(0, groundY + 0.96, 0);
    figure.add(beltBand);

    const waistJoint = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.1, 0.068, 18), jointMat);
    waistJoint.scale.set(1.08, 1, 0.76);
    waistJoint.position.set(0, groundY + 1.02, 0);
    figure.add(waistJoint);

    const upperBody = new THREE.Group();
    upperBody.position.set(0, groundY + 1.045, 0);
    upperBody.rotation.y = pose.torsoTwist;
    figure.add(upperBody);

    const torso = new THREE.Mesh(torsoGeo, bodyMat);
    torso.castShadow = !isSoftwareGl;
    upperBody.add(torso);

    // Subtle sculpted sternum calibration line & chest button for realistic mannequin feel
    const sternumLine = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.34, 0.01), harnessMat);
    sternumLine.position.set(0, 0.29, 0.132);
    upperBody.add(sternumLine);

    const chestMedallion = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.014, 16),
      jointMat
    );
    chestMedallion.rotation.x = Math.PI / 2;
    chestMedallion.position.set(0, 0.36, 0.138);
    upperBody.add(chestMedallion);

    const chestPin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.009, 0.009, 0.018, 12),
      brassAccentMat
    );
    chestPin.rotation.x = Math.PI / 2;
    chestPin.position.set(0, 0.36, 0.139);
    upperBody.add(chestPin);

    // Collarbone dark yoke seam
    const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.01, 10, 22), jointMat);
    collarRing.rotation.x = Math.PI / 2;
    collarRing.position.set(0, 0.525, 0.004);
    upperBody.add(collarRing);

    // Articulated Arms (Shoulder -> Upper Arm -> Elbow -> Forearm -> Wrist -> Hand)
    const armSpecs = [
      {
        side: -1,
        shX: pose.lShoulderX,
        shZ: pose.lShoulderZ,
        elX: pose.lElbowX,
      },
      {
        side: 1,
        shX: pose.rShoulderX,
        shZ: pose.rShoulderZ,
        elX: pose.rElbowX,
      },
    ];

    for (const as of armSpecs) {
      const shPivot = new THREE.Group();
      shPivot.position.set(as.side * 0.228, 0.452, 0);
      shPivot.rotation.x = as.shX;
      shPivot.rotation.z = as.shZ;

      const shoulderBall = new THREE.Mesh(new THREE.SphereGeometry(0.052, 16, 12), jointMat);
      shPivot.add(shoulderBall);

      const deltoidCap = new THREE.Mesh(
        new THREE.SphereGeometry(0.058, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
        bodyMat
      );
      deltoidCap.rotation.z = -as.side * 0.55;
      deltoidCap.position.set(as.side * 0.008, 0.012, 0);
      deltoidCap.castShadow = !isSoftwareGl;
      shPivot.add(deltoidCap);

      const upperArm = new THREE.Mesh(upperArmGeo, bodyMat);
      upperArm.castShadow = !isSoftwareGl;
      shPivot.add(upperArm);

      const elPivot = new THREE.Group();
      elPivot.position.set(0, -0.275, 0);
      elPivot.rotation.x = as.elX;
      elPivot.rotation.z = -as.side * 0.05;

      const elbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.036, 14, 12), jointMat);
      elPivot.add(elbowBall);

      const forearm = new THREE.Mesh(forearmGeo, bodyMat);
      forearm.castShadow = !isSoftwareGl;
      elPivot.add(forearm);

      const wristBall = new THREE.Mesh(new THREE.SphereGeometry(0.024, 12, 10), jointMat);
      wristBall.position.set(0, -0.258, 0);
      elPivot.add(wristBall);

      const handGroup = new THREE.Group();
      handGroup.position.set(0, -0.27, 0.005);
      handGroup.rotation.y = as.side * 0.35;
      handGroup.rotation.z = -as.side * 0.06;

      const palm = new THREE.Mesh(palmGeo, bodyMat);
      palm.castShadow = !isSoftwareGl;
      handGroup.add(palm);

      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.0085, 0.036, 4, 8), bodyMat);
      thumb.position.set(-as.side * 0.024, -0.042, 0.012);
      thumb.rotation.z = -as.side * 0.52;
      thumb.rotation.x = 0.25;
      handGroup.add(thumb);

      elPivot.add(handGroup);
      shPivot.add(elPivot);
      upperBody.add(shPivot);
    }

    // Neck + Sculpted Head with brow, nose ridge, ear discs, centerline & eyeline visor
    const neckPivot = new THREE.Group();
    neckPivot.position.set(0, 0.528, 0.006);
    neckPivot.rotation.y = pose.headYaw;
    neckPivot.rotation.x = pose.headPitch;

    const neck = new THREE.Mesh(neckGeo, bodyMat);
    neck.castShadow = !isSoftwareGl;
    neckPivot.add(neck);

    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.215, 0.012);
    neckPivot.add(headPivot);

    const head = new THREE.Mesh(headGeo, bodyMat);
    head.castShadow = !isSoftwareGl;
    headPivot.add(head);

    // Subtle sculpted facial nose ridge & brow plane so head silhouette reads unmistakably
    const noseBridge = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.056, 0.032), bodyMat);
    noseBridge.position.set(0, 0.0, 0.1);
    noseBridge.rotation.x = -0.18;
    headPivot.add(noseBridge);

    const browBand = new THREE.Mesh(new THREE.BoxGeometry(0.118, 0.018, 0.024), bodyMat);
    browBand.position.set(0, 0.034, 0.088);
    headPivot.add(browBand);

    // Crisp recessed eyeline indicator facing +Z toward the camera rig
    const eyelineBar = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.014, 0.018), visorMat);
    eyelineBar.position.set(0, 0.016, 0.095);
    headPivot.add(eyelineBar);

    // Artisan cranial meridian cross-seam
    const headSeam = new THREE.Mesh(
      new THREE.TorusGeometry(0.095, 0.0035, 8, 28, Math.PI * 1.15),
      harnessMat
    );
    headSeam.rotation.y = Math.PI / 2;
    headSeam.rotation.z = -0.25;
    headSeam.scale.set(1.06, 1.32, 1);
    headSeam.position.set(0, 0.01, -0.002);
    headPivot.add(headSeam);

    // Machined ear articulation discs
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.016, 14), jointMat);
      ear.rotation.z = Math.PI / 2;
      ear.position.set(side * 0.085, 0.008, -0.004);
      headPivot.add(ear);
    }

    upperBody.add(neckPivot);
    group.add(root);
  }

  return {
    group,
    disposeTextures: () => {
      for (const tex of textures) tex.dispose();
    },
  };
}
