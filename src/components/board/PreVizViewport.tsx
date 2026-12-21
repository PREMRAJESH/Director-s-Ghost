import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RotateCcw, ChevronLeft, ChevronRight, Camera } from 'lucide-react';
import type { Asset, Shot, ShotType } from '../../types/studio';
import { useBlobAssetUrl } from '../../lib/blobStore';

interface PreVizViewportProps {
  shot: Shot | null;
  asset?: Asset;
  onStepShot: (delta: -1 | 1) => void;
}

function parseFocalLengthMm(lens: string): number {
  const m = /(\d+)/.exec(lens);
  return m ? Math.max(14, Math.min(200, Number.parseInt(m[1]!, 10))) : 35;
}

function focalToVerticalFov(focalMm: number): number {
  // 35mm cinema full-frame vertical sensor height ~ 24mm
  const rad = 2 * Math.atan(24 / (2 * focalMm));
  return Math.max(12, Math.min(78, (rad * 180) / Math.PI));
}

function getRigDistanceForShotType(type: ShotType): number {
  switch (type) {
    case 'WIDE':
      return 6.4;
    case 'TWO-SHOT':
      return 4.3;
    case 'OTS':
      return 3.4;
    case 'MS':
      return 3.6;
    case 'CU':
      return 2.1;
    case 'ECU':
      return 1.35;
    case 'INSERT':
      return 1.5;
    case 'POV':
      return 2.4;
  }
}

function createLocalBackdropCanvas(shot: Shot | null): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const grad = ctx.createLinearGradient(0, 0, 0, 360);
  grad.addColorStop(0, '#0f1620');
  grad.addColorStop(0.55, '#1d2733');
  grad.addColorStop(1, '#101216');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 640, 360);

  // Subtle horizon glow
  const glow = ctx.createRadialGradient(320, 165, 10, 320, 165, 240);
  glow.addColorStop(0, 'rgba(232, 163, 61, 0.28)');
  glow.addColorStop(1, 'rgba(232, 163, 61, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 640, 360);

  ctx.strokeStyle = 'rgba(232, 163, 61, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 20, 592, 320);

  ctx.fillStyle = '#e8a33d';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(
    shot ? `SHOT ${shot.shotCode} · ${shot.type} · ${shot.lens}` : 'PRE-VIZ STAGE',
    40,
    56
  );

  ctx.fillStyle = '#c8c8cf';
  ctx.font = '14px sans-serif';
  const passage = (shot?.scriptPassage ?? 'Select a shot to preview camera blocking.').slice(
    0,
    72
  );
  ctx.fillText(passage, 40, 320);

  return canvas;
}

export const PreVizViewport: React.FC<PreVizViewportProps> = ({
  shot,
  asset,
  onStepShot,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const blobUrl = useBlobAssetUrl(asset?.blobKey);
  const resolvedLocalUrl =
    blobUrl ?? asset?.dataUrl ?? (asset?.publicPath ? asset.publicPath : undefined);

  const [resetNonce, setResetNonce] = useState(0);

  const focalMm = shot ? parseFocalLengthMm(shot.lens) : 35;
  const fovDeg = focalToVerticalFov(focalMm);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch {
      container.innerHTML = '';
      const notice = document.createElement('div');
      notice.className =
        'h-full w-full flex items-center justify-center p-6 text-center text-[12px] text-[var(--text-muted)]';
      notice.textContent =
        'WebGL context unavailable in this browser environment. Switch back to Viewer, Grid, or Compare mode.';
      container.appendChild(notice);
      return;
    }

    const gl = renderer.getContext();
    const rendererInfo = gl ? String(gl.getParameter(gl.RENDERER) ?? '') : '';
    const isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(rendererInfo);

    const width = Math.max(320, container.clientWidth);
    const height = Math.max(200, container.clientHeight);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !isSoftwareGl;
    if (!isSoftwareGl) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    container.innerHTML = '';
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#101114');
    scene.fog = new THREE.Fog('#101114', 12, 28);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = isSoftwareGl ? 0.55 : 0.85;

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 60);
    camera.position.set(5.6, 3.8, 6.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 1.1, -0.5);
    controls.minDistance = 1.5;
    controls.maxDistance = 16;
    controls.maxPolarAngle = Math.PI * 0.49;

    // Studio stage lighting
    const hemi = new THREE.HemisphereLight('#b5c9e0', '#18181b', 0.45);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#ffd394', 1.8);
    keyLight.position.set(4.5, 6.5, 4.0);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#6da3d8', 0.9);
    rimLight.position.set(-5, 3.8, -4.5);
    scene.add(rimLight);

    // Stage floor + grid
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#191a1f',
      roughness: 0.72,
      metalness: 0.12,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(24, 24), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    const grid = new THREE.GridHelper(18, 18, '#3d3e47', '#24252b');
    grid.position.y = 0.005;
    scene.add(grid);

    // Cyclorama frame backdrop showing local shot plate
    const screenGroup = new THREE.Group();
    screenGroup.position.set(0, 1.75, -3.4);

    const frameBezel = new THREE.Mesh(
      new THREE.BoxGeometry(5.1, 2.95, 0.12),
      new THREE.MeshStandardMaterial({ color: '#1b1c22', roughness: 0.4, metalness: 0.65 })
    );
    screenGroup.add(frameBezel);

    const fallbackCanvas = createLocalBackdropCanvas(shot);
    const screenTexture = new THREE.CanvasTexture(fallbackCanvas);
    screenTexture.colorSpace = THREE.SRGBColorSpace;

    const screenMat = new THREE.MeshStandardMaterial({
      map: screenTexture,
      roughness: 0.32,
      metalness: 0.05,
      emissive: new THREE.Color('#22242a'),
      emissiveMap: screenTexture,
      emissiveIntensity: 0.45,
    });
    const screenPlane = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.7), screenMat);
    screenPlane.position.z = 0.07;
    screenGroup.add(screenPlane);
    scene.add(screenGroup);

    // Character blocking stand-ins
    const actorCount = Math.max(1, Math.min(3, shot?.characterIds.length || 1));
    const actorGroup = new THREE.Group();
    const actorMat = new THREE.MeshStandardMaterial({
      color: '#8f98a6',
      roughness: 0.48,
      metalness: 0.18,
    });
    const actorHeadMat = new THREE.MeshStandardMaterial({
      color: '#c7b8a3',
      roughness: 0.55,
      metalness: 0.08,
    });

    for (let i = 0; i < actorCount; i++) {
      const standIn = new THREE.Group();
      const offsetX = (i - (actorCount - 1) / 2) * 0.95;
      standIn.position.set(offsetX, 0, -1.2);

      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 1.35, 16), actorMat);
      torso.position.y = 0.68;
      torso.castShadow = !isSoftwareGl;
      standIn.add(torso);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 16, 12), actorHeadMat);
      head.position.y = 1.54;
      head.castShadow = !isSoftwareGl;
      standIn.add(head);

      actorGroup.add(standIn);
    }
    scene.add(actorGroup);

    // Multi-part Camera + Dolly Track Rig
    const rigDist = shot ? getRigDistanceForShotType(shot.type) : 3.6;
    const camRig = new THREE.Group();
    camRig.position.set(0, 0, -1.2 + rigDist);

    const trackRailMat = new THREE.MeshStandardMaterial({
      color: '#5a606c',
      roughness: 0.32,
      metalness: 0.85,
    });
    for (const side of [-0.36, 0.36]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 2.2, 10), trackRailMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(side, 0.04, 0);
      camRig.add(rail);
    }

    const dollyDeck = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.07, 0.72),
      new THREE.MeshStandardMaterial({ color: '#272930', roughness: 0.5, metalness: 0.5 })
    );
    dollyDeck.position.y = 0.1;
    camRig.add(dollyDeck);

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.09, 1.18, 12),
      trackRailMat
    );
    pedestal.position.y = 0.72;
    camRig.add(pedestal);

    const bodyMat = new THREE.MeshStandardMaterial({
      color: '#202228',
      roughness: 0.35,
      metalness: 0.72,
    });
    const cameraBody = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.38), bodyMat);
    cameraBody.position.set(0, 1.42, 0);
    cameraBody.castShadow = !isSoftwareGl;
    camRig.add(cameraBody);

    const lensBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.068, 0.072, 0.22, 16),
      trackRailMat
    );
    lensBarrel.rotation.x = Math.PI / 2;
    lensBarrel.position.set(0, 1.42, -0.28);
    camRig.add(lensBarrel);

    const matteBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.16, 0.09),
      new THREE.MeshStandardMaterial({ color: '#e8a33d', roughness: 0.4, metalness: 0.45 })
    );
    matteBox.position.set(0, 1.42, -0.41);
    camRig.add(matteBox);

    // FOV Frustum Cone matching focal length
    const coneLen = Math.max(1.2, rigDist - 0.5);
    const halfConeRadius = Math.tan(((fovDeg * Math.PI) / 180) * 0.5) * coneLen;
    const frustumGeo = new THREE.ConeGeometry(halfConeRadius, coneLen, 4, 1, true);
    frustumGeo.rotateX(Math.PI / 2);
    frustumGeo.rotateZ(Math.PI / 4);
    const frustumMat = new THREE.MeshBasicMaterial({
      color: '#e8a33d',
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      wireframe: true,
    });
    const frustumCone = new THREE.Mesh(frustumGeo, frustumMat);
    frustumCone.position.set(0, 1.42, -0.45 - coneLen / 2);
    camRig.add(frustumCone);

    scene.add(camRig);

    // Load local image asset if available (dataUrl / blobUrl / local manifest filePath only)
    let loadedImgTexture: THREE.Texture | null = null;
    let disposed = false;

    if (resolvedLocalUrl) {
      const loader = new THREE.TextureLoader();
      loader.load(
        resolvedLocalUrl,
        (tex) => {
          if (disposed) {
            tex.dispose();
            return;
          }
          tex.colorSpace = THREE.SRGBColorSpace;
          loadedImgTexture = tex;
          screenMat.map = tex;
          screenMat.emissiveMap = tex;
          screenMat.needsUpdate = true;
          requestRender();
        },
        undefined,
        () => {
          // Keep local procedural backdrop canvas texture on decode error
        }
      );
    }

    // Coalesced RAF rendering
    let rafHandle = 0;
    let needsRender = true;
    const requestRender = () => {
      needsRender = true;
      if (!rafHandle) {
        rafHandle = requestAnimationFrame(tick);
      }
    };

    const tick = () => {
      rafHandle = 0;
      const moved = controls.update();
      if (needsRender || moved) {
        needsRender = false;
        renderer.render(scene, camera);
      }
      if (moved) {
        rafHandle = requestAnimationFrame(tick);
      }
    };

    controls.addEventListener('change', requestRender);

    const onResize = () => {
      if (disposed) return;
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(200, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    ro?.observe(container);
    requestRender();

    return () => {
      disposed = true;
      if (rafHandle) cancelAnimationFrame(rafHandle);
      ro?.disconnect();
      controls.removeEventListener('change', requestRender);
      controls.dispose();
      screenTexture.dispose();
      loadedImgTexture?.dispose();
      envTarget.dispose();
      pmrem.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) m.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [shot, resolvedLocalUrl, fovDeg, resetNonce]);

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#101114] overflow-hidden">
      <div className="h-[30px] shrink-0 px-3 bg-[var(--surface-panel)] border-b border-[var(--divider-dark)] flex items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 font-mono-tech">
          <Camera size={13} className="text-[var(--accent-amber)]" />
          <span className="text-[var(--text-primary)] font-semibold">
            {shot ? `PRE-VIZ · ${shot.shotCode} ${shot.type}` : 'PRE-VIZ STAGE'}
          </span>
          {shot && (
            <span className="text-[var(--text-label)]">
              {shot.lens} ({Math.round(fovDeg)}° FOV) · {shot.movement}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => onStepShot(-1)}
            aria-label="Pre-Viz Previous Shot"
            className="h-[22px] w-[24px] flex items-center justify-center rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[var(--text-label)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ChevronLeft size={13} />
          </button>
          <button
            type="button"
            onClick={() => onStepShot(1)}
            aria-label="Pre-Viz Next Shot"
            className="h-[22px] w-[24px] flex items-center justify-center rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[var(--text-label)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <ChevronRight size={13} />
          </button>
          <button
            type="button"
            onClick={() => setResetNonce((n) => n + 1)}
            className="h-[22px] px-2 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[10px] font-mono-tech text-[var(--text-primary)] inline-flex items-center gap-1 hover:border-[var(--accent-amber)] cursor-pointer"
          >
            <RotateCcw size={11} />
            <span>Reset Orbit</span>
          </button>
        </div>
      </div>

      <div ref={containerRef} className="flex-1 min-h-0 relative" />

      <div className="h-[24px] shrink-0 px-3 bg-[var(--surface-chrome)] border-t border-[var(--divider-dark)] flex items-center justify-between font-mono-tech text-[10px] text-[var(--text-muted)]">
        <span>DRAG TO ORBIT · SCROLL TO ZOOM · RIGHT-DRAG TO PAN</span>
        <span>LOCAL TEXTURES ONLY · LAZY THREE.JS STAGE</span>
      </div>
    </div>
  );
};

export default PreVizViewport;
