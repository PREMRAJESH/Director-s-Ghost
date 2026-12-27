import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crosshair,
  Eye,
  Move,
  Rotate3D,
  RotateCcw,
  Video,
  XCircle,
} from 'lucide-react';
import type { Asset, Shot, ShotType } from '../../types/studio';
import { useBlobAssetUrl } from '../../lib/blobStore';
import { buildCinemaCameraRig, type CinemaCameraRig } from './previz/cinemaCameraBuilder';
import { buildOpenWorldStage } from './previz/stageRigBuilder';

interface PreVizViewportProps {
  shot: Shot | null;
  asset?: Asset;
  onStepShot: (delta: -1 | 1) => void;
}

type ViewMode = 'stage' | 'lens';
type GizmoMode = 'translate' | 'rotate' | 'off';
type BackdropMode = 'chroma' | 'shot_plate';

interface SavedPose {
  pos: [number, number, number];
  quat: [number, number, number, number];
  focalMm: number;
}

interface HudTelemetry {
  x: number;
  y: number;
  z: number;
  yawDeg: number;
  pitchDeg: number;
  focalMm: number;
  fovDeg: number;
}

// Reusable module-scope math helpers (zero GC in render loop)
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

const ACTOR_FOCUS_POINT = new THREE.Vector3(0, 1.38, -1.2);
const DEFAULT_STAGE_CAM_POS = new THREE.Vector3(-4.35, 2.25, 3.65);
const DEFAULT_STAGE_TARGET = new THREE.Vector3(-0.05, 1.35, -0.35);

function parseFocalLengthMm(lens: string): number {
  const m = /(\d+)/.exec(lens);
  return m ? Math.max(14, Math.min(200, Number.parseInt(m[1]!, 10))) : 35;
}

function focalToVerticalFov(focalMm: number): number {
  // 35mm cinema full-frame vertical sensor height ~ 24mm
  const rad = 2 * Math.atan(24 / (2 * Math.max(14, Math.min(200, focalMm))));
  return Math.max(10, Math.min(82, (rad * 180) / Math.PI));
}

function getRigDistanceForShotType(type: ShotType): number {
  switch (type) {
    case 'WIDE':
      return 6.2;
    case 'TWO-SHOT':
      return 4.3;
    case 'OTS':
      return 3.3;
    case 'MS':
      return 3.5;
    case 'CU':
      return 2.15;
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

  const glow = ctx.createRadialGradient(320, 165, 10, 320, 165, 240);
  glow.addColorStop(0, 'rgba(232, 163, 61, 0.26)');
  glow.addColorStop(1, 'rgba(232, 163, 61, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 640, 360);

  ctx.strokeStyle = 'rgba(232, 163, 61, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 20, 592, 320);

  ctx.fillStyle = '#e8a33d';
  ctx.font = 'bold 20px monospace';
  ctx.fillText(
    shot ? `SHOT ${shot.shotCode} · ${shot.type} · ${shot.lens}` : 'OPEN-WORLD PRE-VIZ STAGE',
    40,
    56
  );

  ctx.fillStyle = '#c8c8cf';
  ctx.font = '14px sans-serif';
  const passage = (
    shot?.scriptPassage ?? 'Drag gizmo or press C to fly the cinema camera freely in 3D space.'
  ).slice(0, 74);
  ctx.fillText(passage, 40, 320);

  return canvas;
}

function getDefaultPoseForShot(shot: Shot | null): SavedPose {
  const dist = shot ? getRigDistanceForShotType(shot.type) : 3.5;
  const focalMm = shot ? parseFocalLengthMm(shot.lens) : 35;
  const startPos = new THREE.Vector3(0, 1.48, -1.2 + dist);
  const m = new THREE.Matrix4().lookAt(startPos, ACTOR_FOCUS_POINT, _up);
  const q = new THREE.Quaternion().setFromRotationMatrix(m);
  return {
    pos: [startPos.x, startPos.y, startPos.z],
    quat: [q.x, q.y, q.z, q.w],
    focalMm,
  };
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') ?? probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

interface StageApi {
  syncShot: (shot: Shot | null, imgUrl?: string) => void;
  setViewMode: (mode: ViewMode) => void;
  setGizmoMode: (mode: GizmoMode) => void;
  setBackdropMode: (mode: BackdropMode) => void;
  setFocalLength: (mm: number) => void;
  aimAtActors: () => void;
  resetCameraRig: () => void;
  resetStageOrbit: () => void;
}

export const PreVizViewport: React.FC<PreVizViewportProps> = ({
  shot,
  asset,
  onStepShot,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const apiRef = useRef<StageApi | null>(null);
  const savedPosesRef = useRef<Map<string, SavedPose>>(new Map());
  const shotRef = useRef<Shot | null>(shot);
  const viewModeRef = useRef<ViewMode>('stage');
  const gizmoModeRef = useRef<GizmoMode>('translate');
  const backdropModeRef = useRef<BackdropMode>('chroma');
  const focalRef = useRef<number>(shot ? parseFocalLengthMm(shot.lens) : 35);

  const blobUrl = useBlobAssetUrl(asset?.blobKey);
  const resolvedLocalUrl =
    blobUrl ?? asset?.dataUrl ?? (asset?.publicPath ? asset.publicPath : undefined);

  const [viewMode, setViewMode] = useState<ViewMode>('stage');
  const [gizmoMode, setGizmoMode] = useState<GizmoMode>('translate');
  const [backdropMode, setBackdropMode] = useState<BackdropMode>('chroma');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [focalMm, setFocalMm] = useState(() => (shot ? parseFocalLengthMm(shot.lens) : 35));
  const [telemetry, setTelemetry] = useState<HudTelemetry>(() => {
    const pose = getDefaultPoseForShot(shot);
    return {
      x: pose.pos[0],
      y: pose.pos[1],
      z: pose.pos[2],
      yawDeg: 0,
      pitchDeg: 0,
      focalMm: pose.focalMm,
      fovDeg: focalToVerticalFov(pose.focalMm),
    };
  });

  const handleSetViewMode = useCallback((next: ViewMode) => {
    viewModeRef.current = next;
    setViewMode(next);
    apiRef.current?.setViewMode(next);
  }, []);

  const handleSetGizmoMode = useCallback((next: GizmoMode) => {
    gizmoModeRef.current = next;
    setGizmoMode(next);
    apiRef.current?.setGizmoMode(next);
  }, []);

  const handleSetBackdropMode = useCallback((next: BackdropMode) => {
    backdropModeRef.current = next;
    setBackdropMode(next);
    apiRef.current?.setBackdropMode(next);
  }, []);

  const handleFocalChange = useCallback((mm: number) => {
    const clamped = Math.max(14, Math.min(200, Math.round(mm)));
    focalRef.current = clamped;
    setFocalMm(clamped);
    apiRef.current?.setFocalLength(clamped);
  }, []);

  const handleAimAtActors = useCallback(() => {
    apiRef.current?.aimAtActors();
  }, []);

  const handleResetRig = useCallback(() => {
    if (shotRef.current) {
      savedPosesRef.current.delete(shotRef.current.id);
    }
    apiRef.current?.resetCameraRig();
  }, []);

  const handleResetOrbit = useCallback(() => {
    apiRef.current?.resetStageOrbit();
  }, []);

  // Initialize Three.js WebGL stage once (stable lifecycle; never tears down on HUD state changes)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      container.replaceChildren();
      const notice = document.createElement('div');
      notice.className =
        'h-full w-full flex items-center justify-center p-6 text-center text-[12px] text-[var(--text-muted)]';
      notice.textContent =
        'WebGL context unavailable in this browser environment. Switch back to Viewer, Grid, or Compare mode.';
      container.appendChild(notice);
      return;
    }

    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const width = Math.max(320, container.clientWidth);
    const height = Math.max(200, container.clientHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    if (!isSoftwareGl) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }

    container.replaceChildren();
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.outline = 'none';
    renderer.domElement.tabIndex = 0;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#0c0e12');
    scene.fog = new THREE.FogExp2('#0c0e12', 0.02);

    // Mandatory RoomEnvironment PBR reflection map
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = isSoftwareGl ? 0.55 : 0.85;
    pmrem.dispose();

    // Two cameras: Stage overview camera + the real cinema camera lens
    const stageCam = new THREE.PerspectiveCamera(45, width / height, 0.1, 160);
    stageCam.position.copy(DEFAULT_STAGE_CAM_POS);

    const initialFocal = focalRef.current;
    const lensCam = new THREE.PerspectiveCamera(
      focalToVerticalFov(initialFocal),
      width / height,
      0.08,
      160
    );

    // Warm/cool balanced studio lighting rig (<= 3 lights, 1 shadow caster)
    const hemi = new THREE.HemisphereLight('#bfd3ec', '#1e2026', 0.72);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#ffd89c', 2.45);
    keyLight.position.set(5.2, 7.8, 5.6);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.left = -9;
      keyLight.shadow.camera.right = 9;
      keyLight.shadow.camera.top = 9;
      keyLight.shadow.camera.bottom = -9;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 28;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#86bce8', 1.45);
    rimLight.position.set(-5.8, 4.6, -4.8);
    scene.add(rimLight);

    // Subtle realistic chroma-key green bounce fill hitting the mannequin's back & floor
    const chromaBounceLight = new THREE.PointLight('#2ee86c', 1.05, 7.8, 2);
    chromaBounceLight.position.set(0, 0.9, -2.35);
    chromaBounceLight.visible = backdropModeRef.current === 'chroma';
    scene.add(chromaBounceLight);

    // Expansive soundstage environment, curved chroma-key green screen, and sculpted mannequins
    let currentActorCount = Math.max(1, Math.min(3, shotRef.current?.characterIds.length || 1));
    let stageContent = buildOpenWorldStage({
      actorCount: currentActorCount,
      isSoftwareGl,
      maxAnisotropy,
    });
    stageContent.greenScreenGroup.visible = backdropModeRef.current === 'chroma';
    scene.add(stageContent.floorGroup);
    scene.add(stageContent.actorGroup);
    scene.add(stageContent.greenScreenGroup);

    // Optional LED Volume shot-plate backdrop wall (toggled when user selects Shot Plate mode)
    const screenGroup = new THREE.Group();
    screenGroup.position.set(0, 1.85, -4.1);
    screenGroup.visible = backdropModeRef.current === 'shot_plate';
    const frameBezel = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 3.2, 0.14),
      new THREE.MeshStandardMaterial({ color: '#1b1d24', roughness: 0.42, metalness: 0.65 })
    );
    screenGroup.add(frameBezel);

    // Rear truss support uprights grounded on floor
    const trussMat = new THREE.MeshStandardMaterial({
      color: '#2d313c',
      roughness: 0.35,
      metalness: 0.85,
    });
    for (const tx of [-2.45, 2.45]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 3.4, 0.14), trussMat);
      leg.position.set(tx, -0.15, -0.1);
      screenGroup.add(leg);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.72), trussMat);
      foot.position.set(tx, -1.825, -0.1);
      screenGroup.add(foot);
    }

    let screenTexture: THREE.Texture = new THREE.CanvasTexture(
      createLocalBackdropCanvas(shotRef.current)
    );
    screenTexture.colorSpace = THREE.SRGBColorSpace;
    screenTexture.anisotropy = maxAnisotropy;

    const screenMat = new THREE.MeshStandardMaterial({
      map: screenTexture,
      roughness: 0.35,
      metalness: 0.05,
      emissive: new THREE.Color('#202229'),
      emissiveMap: screenTexture,
      emissiveIntensity: 0.48,
    });
    const screenPlane = new THREE.Mesh(new THREE.PlaneGeometry(5.28, 2.97), screenMat);
    screenPlane.position.z = 0.08;
    screenGroup.add(screenPlane);
    scene.add(screenGroup);
    stageContent.setVillageTexture(screenTexture);

    // Realistic Multi-Part Cinema Camera Rig
    const startPose = getDefaultPoseForShot(shotRef.current);
    const rig: CinemaCameraRig = buildCinemaCameraRig({
      isSoftwareGl,
      maxAnisotropy,
      shotCode: shotRef.current?.shotCode ?? 'CAM A',
      focalMm: startPose.focalMm,
      aperture: shotRef.current?.aperture ?? 'T2.0',
      verticalFovDeg: focalToVerticalFov(startPose.focalMm),
      aspect: 16 / 9,
      frustumLength: 3.4,
    });
    rig.root.position.set(...startPose.pos);
    rig.root.quaternion.set(...startPose.quat);
    rig.updateGroundReference();
    scene.add(rig.root);
    scene.add(rig.pedestalGroup);
    scene.add(rig.plumbLine);
    scene.add(rig.floorMarker);

    // Stage OrbitControls
    const orbit = new OrbitControls(stageCam, renderer.domElement);
    orbit.enableDamping = !isSoftwareGl;
    orbit.dampingFactor = 0.08;
    orbit.target.copy(DEFAULT_STAGE_TARGET);
    orbit.minDistance = 0.9;
    orbit.maxDistance = 42;
    orbit.maxPolarAngle = Math.PI * 0.495;

    // Real 3D TransformControls Gizmo for grabbing/moving/rotating the cinema camera anywhere in space
    const transform = new TransformControls(stageCam, renderer.domElement);
    transform.setSize(0.85);
    transform.setMode('translate');
    transform.setSpace('world');
    transform.attach(rig.root);
    const transformHelper = transform.getHelper();
    scene.add(transformHelper);

    const persistPose = () => {
      const s = shotRef.current;
      if (!s) return;
      savedPosesRef.current.set(s.id, {
        pos: [rig.root.position.x, rig.root.position.y, rig.root.position.z],
        quat: [
          rig.root.quaternion.x,
          rig.root.quaternion.y,
          rig.root.quaternion.z,
          rig.root.quaternion.w,
        ],
        focalMm: focalRef.current,
      });
    };

    const syncLensFromRig = () => {
      lensCam.position.copy(rig.root.position);
      lensCam.quaternion.copy(rig.root.quaternion);
      lensCam.fov = focalToVerticalFov(focalRef.current);
      lensCam.updateProjectionMatrix();
      rig.updateGroundReference();
    };
    syncLensFromRig();

    // Throttled telemetry push to React HUD
    let lastHudPush = 0;
    const pushTelemetry = (force = false) => {
      const now = performance.now();
      if (!force && now - lastHudPush < 55) return;
      lastHudPush = now;
      _euler.setFromQuaternion(rig.root.quaternion, 'YXZ');
      setTelemetry({
        x: rig.root.position.x,
        y: rig.root.position.y,
        z: rig.root.position.z,
        yawDeg: Math.round((_euler.y * 180) / Math.PI),
        pitchDeg: Math.round((_euler.x * 180) / Math.PI),
        focalMm: focalRef.current,
        fovDeg: Math.round(focalToVerticalFov(focalRef.current)),
      });
    };
    pushTelemetry(true);

    // Coalesced RAF + software WebGL fence pacing
    let disposed = false;
    let rafId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastFrameTime = performance.now();
    let aimAnimActive = false;
    const aimTargetQuat = new THREE.Quaternion();
    const keysDown = new Set<string>();
    let isFlyDragging = false;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let loadedUrl = '';
    let loadedImgTex: THREE.Texture | null = null;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        rafId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          rafId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          rafId = window.setTimeout(cb, 80);
        }
      };
      rafId = window.setTimeout(poll, 5);
    }

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      rafId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        const now = performance.now();
        const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
        lastFrameTime = now;

        // Open-world WASD / Arrow / Q / E / Space free camera movement (works in BOTH modes!)
        const sprint = keysDown.has('ShiftLeft') || keysDown.has('ShiftRight') ? 2.6 : 1.0;
        const speed = 4.2 * sprint * dt;
        _move.set(0, 0, 0);
        _fwd.set(0, 0, -1).applyQuaternion(rig.root.quaternion).normalize();
        _right.set(1, 0, 0).applyQuaternion(rig.root.quaternion).normalize();

        if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) _move.add(_fwd);
        if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) _move.sub(_fwd);
        if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) _move.add(_right);
        if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) _move.sub(_right);
        if (keysDown.has('KeyE') || keysDown.has('Space')) _move.y += 1;
        if (keysDown.has('KeyQ') || keysDown.has('KeyZ')) _move.y -= 1;

        let rigMoved = false;
        if (_move.lengthSq() > 0) {
          _move.normalize().multiplyScalar(speed);
          rig.root.position.add(_move);
          rig.root.position.y = Math.max(0.28, Math.min(18, rig.root.position.y));
          rig.root.position.x = Math.max(-36, Math.min(36, rig.root.position.x));
          rig.root.position.z = Math.max(-36, Math.min(36, rig.root.position.z));
          aimAnimActive = false;
          rigMoved = true;
        }

        // Smooth damped Look-at-Actor aim transition
        if (aimAnimActive) {
          rig.root.quaternion.slerp(aimTargetQuat, 1 - Math.exp(-8 * dt));
          if (rig.root.quaternion.angleTo(aimTargetQuat) < 0.002) {
            rig.root.quaternion.copy(aimTargetQuat);
            aimAnimActive = false;
          }
          rigMoved = true;
        }

        if (rigMoved) {
          syncLensFromRig();
          persistPose();
          pushTelemetry();
        }

        const orbitMoved = viewModeRef.current === 'stage' ? orbit.update() : false;
        const activeCam = viewModeRef.current === 'lens' ? lensCam : stageCam;
        renderer.render(scene, activeCam);

        const done = () => {
          renderBusy = false;
          if (renderDirty || orbitMoved || keysDown.size > 0 || aimAnimActive) {
            requestRender();
          }
        };
        if (isSoftwareGl) afterDraw(done);
        else done();
      });
    };

    // Disable OrbitControls while dragging the 3D TransformControls gizmo
    const onDraggingChanged = (ev: { value: unknown }) => {
      orbit.enabled = !ev.value && viewModeRef.current === 'stage';
      if (!ev.value) persistPose();
    };
    transform.addEventListener('dragging-changed', onDraggingChanged);

    const onTransformChange = () => {
      if (rig.root.position.y < 0.28) rig.root.position.y = 0.28;
      aimAnimActive = false;
      syncLensFromRig();
      pushTelemetry();
      requestRender();
    };
    transform.addEventListener('objectChange', onTransformChange);

    orbit.addEventListener('change', requestRender);

    // Fly-Mode Free Mouse-Look (drag anywhere on canvas) + Scroll Zoom Focal Length
    const onPointerDown = (e: PointerEvent) => {
      renderer.domElement.focus();
      if (viewModeRef.current !== 'lens') return;
      isFlyDragging = true;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      renderer.domElement.setPointerCapture?.(e.pointerId);
      renderer.domElement.style.cursor = 'grabbing';
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!isFlyDragging || viewModeRef.current !== 'lens') return;
      const dx = e.clientX - lastPointerX;
      const dy = e.clientY - lastPointerY;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;

      _euler.setFromQuaternion(rig.root.quaternion, 'YXZ');
      _euler.y -= dx * 0.0042;
      _euler.x = THREE.MathUtils.clamp(_euler.x - dy * 0.0042, -Math.PI * 0.48, Math.PI * 0.48);
      _euler.z = 0;
      rig.root.quaternion.setFromEuler(_euler);
      aimAnimActive = false;
      syncLensFromRig();
      persistPose();
      pushTelemetry();
      requestRender();
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isFlyDragging) return;
      isFlyDragging = false;
      renderer.domElement.releasePointerCapture?.(e.pointerId);
      renderer.domElement.style.cursor = viewModeRef.current === 'lens' ? 'grab' : 'default';
    };

    const onWheel = (e: WheelEvent) => {
      if (viewModeRef.current !== 'lens') return;
      e.preventDefault();
      const nextMm = Math.max(14, Math.min(200, focalRef.current + (e.deltaY > 0 ? -3 : 3)));
      focalRef.current = nextMm;
      setFocalMm(nextMm);
      rig.updateLens(
        nextMm,
        focalToVerticalFov(nextMm),
        16 / 9,
        Math.max(1.8, Math.min(7.5, rig.root.position.distanceTo(ACTOR_FOCUS_POINT) + 0.5))
      );
      syncLensFromRig();
      persistPose();
      pushTelemetry(true);
      requestRender();
    };

    const isInputTarget = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isInputTarget(e.target)) return;
      const code = e.code;

      // Single-press mode & gizmo shortcuts scoped while viewport or body active
      if (code === 'KeyC' && !e.metaKey && !e.ctrlKey) {
        const nextMode: ViewMode = viewModeRef.current === 'stage' ? 'lens' : 'stage';
        viewModeRef.current = nextMode;
        setViewMode(nextMode);
        apiRef.current?.setViewMode(nextMode);
        return;
      }
      if (code === 'KeyG' && !e.metaKey && !e.ctrlKey && viewModeRef.current === 'stage') {
        gizmoModeRef.current = 'translate';
        setGizmoMode('translate');
        apiRef.current?.setGizmoMode('translate');
        return;
      }
      if (code === 'KeyR' && !e.metaKey && !e.ctrlKey && viewModeRef.current === 'stage') {
        gizmoModeRef.current = 'rotate';
        setGizmoMode('rotate');
        apiRef.current?.setGizmoMode('rotate');
        return;
      }

      if (
        code === 'KeyW' ||
        code === 'KeyA' ||
        code === 'KeyS' ||
        code === 'KeyD' ||
        code === 'KeyQ' ||
        code === 'KeyE' ||
        code === 'KeyZ' ||
        code === 'ArrowUp' ||
        code === 'ArrowDown' ||
        code === 'ArrowLeft' ||
        code === 'ArrowRight' ||
        code === 'ShiftLeft' ||
        code === 'ShiftRight' ||
        (code === 'Space' && viewModeRef.current === 'lens')
      ) {
        if (code === 'Space' || code.startsWith('Arrow')) {
          e.preventDefault();
        }
        keysDown.add(code);
        requestRender();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.delete(e.code);
    };

    const onWindowBlur = () => {
      keysDown.clear();
      isFlyDragging = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: false });
    renderer.domElement.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);

    // Helper to safely dispose geometry & materials inside a detached Three.js group
    const disposeGroupResources = (root: THREE.Object3D) => {
      root.traverse((obj) => {
        if (
          obj instanceof THREE.Mesh ||
          obj instanceof THREE.Line ||
          obj instanceof THREE.LineSegments ||
          obj instanceof THREE.InstancedMesh
        ) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material)
            ? obj.material
            : obj.material
              ? [obj.material]
              : [];
          for (const m of mats) {
            if (m && typeof m.dispose === 'function') m.dispose();
          }
        }
      });
    };

    // Helper to apply backdrop texture to both Shot Plate wall and side Video-Village monitor
    const applyScreenImage = (nextShot: Shot | null, imgUrl?: string) => {
      if (imgUrl && imgUrl === loadedUrl) return;
      loadedUrl = imgUrl ?? '';
      if (!imgUrl) {
        const proc = new THREE.CanvasTexture(createLocalBackdropCanvas(nextShot));
        proc.colorSpace = THREE.SRGBColorSpace;
        proc.anisotropy = maxAnisotropy;
        screenTexture.dispose();
        screenTexture = proc;
        screenMat.map = proc;
        screenMat.emissiveMap = proc;
        screenMat.needsUpdate = true;
        stageContent.setVillageTexture(proc);
        requestRender();
        return;
      }
      const loader = new THREE.TextureLoader();
      loader.load(
        imgUrl,
        (tex) => {
          if (disposed) {
            tex.dispose();
            return;
          }
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = maxAnisotropy;
          loadedImgTex?.dispose();
          loadedImgTex = tex;
          screenTexture = tex;
          screenMat.map = tex;
          screenMat.emissiveMap = tex;
          screenMat.needsUpdate = true;
          stageContent.setVillageTexture(tex);
          requestRender();
        },
        undefined,
        () => {
          const proc = new THREE.CanvasTexture(createLocalBackdropCanvas(nextShot));
          proc.colorSpace = THREE.SRGBColorSpace;
          screenMat.map = proc;
          screenMat.emissiveMap = proc;
          screenMat.needsUpdate = true;
          stageContent.setVillageTexture(proc);
          requestRender();
        }
      );
    };

    // Imperative API exposed to React controls
    const api: StageApi = {
      syncShot: (nextShot, imgUrl) => {
        shotRef.current = nextShot;
        const neededActors = Math.max(1, Math.min(3, nextShot?.characterIds.length || 1));
        if (neededActors !== currentActorCount) {
          scene.remove(stageContent.floorGroup);
          scene.remove(stageContent.actorGroup);
          scene.remove(stageContent.greenScreenGroup);
          disposeGroupResources(stageContent.floorGroup);
          disposeGroupResources(stageContent.actorGroup);
          disposeGroupResources(stageContent.greenScreenGroup);
          stageContent.disposeTextures();
          currentActorCount = neededActors;
          stageContent = buildOpenWorldStage({
            actorCount: currentActorCount,
            isSoftwareGl,
            maxAnisotropy,
          });
          stageContent.greenScreenGroup.visible = backdropModeRef.current === 'chroma';
          stageContent.setVillageTexture(screenTexture);
          scene.add(stageContent.floorGroup);
          scene.add(stageContent.actorGroup);
          scene.add(stageContent.greenScreenGroup);
        }

        const saved = nextShot ? savedPosesRef.current.get(nextShot.id) : undefined;
        const pose = saved ?? getDefaultPoseForShot(nextShot);
        rig.root.position.set(...pose.pos);
        rig.root.quaternion.set(...pose.quat);
        focalRef.current = pose.focalMm;
        setFocalMm(pose.focalMm);
        rig.setReadout(nextShot?.shotCode ?? 'CAM A', pose.focalMm, nextShot?.aperture ?? 'T2.0');
        rig.updateLens(
          pose.focalMm,
          focalToVerticalFov(pose.focalMm),
          16 / 9,
          Math.max(1.8, Math.min(7.5, rig.root.position.distanceTo(ACTOR_FOCUS_POINT) + 0.5))
        );
        applyScreenImage(nextShot, imgUrl);
        syncLensFromRig();
        pushTelemetry(true);
        requestRender();
      },
      setViewMode: (mode) => {
        viewModeRef.current = mode;
        const inLens = mode === 'lens';
        orbit.enabled = !inLens;
        transform.enabled = !inLens && gizmoModeRef.current !== 'off';
        transformHelper.visible = !inLens && gizmoModeRef.current !== 'off';
        rig.bodyGroup.visible = !inLens;
        rig.pedestalGroup.visible = !inLens && rig.root.position.y >= 0.92 && rig.root.position.y <= 2.95;
        rig.plumbLine.visible = !inLens && (rig.root.position.y < 0.92 || rig.root.position.y > 2.95);
        rig.floorMarker.visible = !inLens && (rig.root.position.y < 0.92 || rig.root.position.y > 2.95);
        renderer.domElement.style.cursor = inLens ? 'grab' : 'default';
        syncLensFromRig();
        requestRender();
      },
      setGizmoMode: (mode) => {
        gizmoModeRef.current = mode;
        if (mode === 'off') {
          transform.enabled = false;
          transformHelper.visible = false;
        } else {
          transform.setMode(mode);
          transform.enabled = viewModeRef.current === 'stage';
          transformHelper.visible = viewModeRef.current === 'stage';
        }
        requestRender();
      },
      setBackdropMode: (mode) => {
        backdropModeRef.current = mode;
        const isChroma = mode === 'chroma';
        stageContent.greenScreenGroup.visible = isChroma;
        screenGroup.visible = !isChroma;
        chromaBounceLight.visible = isChroma;
        requestRender();
      },
      setFocalLength: (mm) => {
        focalRef.current = mm;
        rig.updateLens(
          mm,
          focalToVerticalFov(mm),
          16 / 9,
          Math.max(1.8, Math.min(7.5, rig.root.position.distanceTo(ACTOR_FOCUS_POINT) + 0.5))
        );
        syncLensFromRig();
        persistPose();
        pushTelemetry(true);
        requestRender();
      },
      aimAtActors: () => {
        _lookTarget.copy(ACTOR_FOCUS_POINT);
        const m = new THREE.Matrix4().lookAt(rig.root.position, _lookTarget, _up);
        aimTargetQuat.setFromRotationMatrix(m);
        aimAnimActive = true;
        requestRender();
      },
      resetCameraRig: () => {
        const pose = getDefaultPoseForShot(shotRef.current);
        rig.root.position.set(...pose.pos);
        rig.root.quaternion.set(...pose.quat);
        focalRef.current = pose.focalMm;
        setFocalMm(pose.focalMm);
        aimAnimActive = false;
        rig.updateLens(
          pose.focalMm,
          focalToVerticalFov(pose.focalMm),
          16 / 9,
          Math.max(1.8, Math.min(7.5, rig.root.position.distanceTo(ACTOR_FOCUS_POINT) + 0.5))
        );
        syncLensFromRig();
        pushTelemetry(true);
        requestRender();
      },
      resetStageOrbit: () => {
        stageCam.position.copy(DEFAULT_STAGE_CAM_POS);
        orbit.target.copy(DEFAULT_STAGE_TARGET);
        orbit.update();
        requestRender();
      },
    };
    apiRef.current = api;

    // Pre-compile shaders on hardware GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, stageCam);
    }

    // Resize observer
    const onResize = () => {
      if (disposed) return;
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(200, container.clientHeight);
      stageCam.aspect = w / h;
      stageCam.updateProjectionMatrix();
      lensCam.aspect = w / h;
      lensCam.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    ro?.observe(container);
    requestRender();

    return () => {
      disposed = true;
      apiRef.current = null;
      if (rafId) {
        cancelAnimationFrame(rafId);
        window.clearTimeout(rafId);
      }
      ro?.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      renderer.domElement.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      transform.removeEventListener('dragging-changed', onDraggingChanged);
      transform.removeEventListener('objectChange', onTransformChange);
      transform.detach();
      transform.dispose();
      orbit.removeEventListener('change', requestRender);
      orbit.dispose();
      rig.disposeTextures();
      stageContent.disposeTextures();
      screenTexture.dispose();
      loadedImgTex?.dispose();
      envTarget.dispose();
      scene.traverse((obj) => {
        if (
          obj instanceof THREE.Mesh ||
          obj instanceof THREE.Line ||
          obj instanceof THREE.LineSegments ||
          obj instanceof THREE.InstancedMesh
        ) {
          obj.geometry?.dispose();
          const mats = Array.isArray(obj.material)
            ? obj.material
            : obj.material
              ? [obj.material]
              : [];
          for (const m of mats) {
            if (m && typeof m.dispose === 'function') m.dispose();
          }
        }
      });
      renderer.renderLists.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Push shot/asset changes imperatively without remounting WebGL
  useEffect(() => {
    apiRef.current?.syncShot(shot, resolvedLocalUrl);
  }, [shot, resolvedLocalUrl]);

  const fovDeg = Math.round(focalToVerticalFov(focalMm));

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#0e1014] overflow-hidden relative">
      {/* Slim Top Stage Header */}
      <div className="h-[32px] shrink-0 px-3 bg-[var(--surface-panel)] border-b border-[var(--divider-dark)] flex items-center justify-between gap-2 text-[11px] z-10">
        <div className="flex items-center gap-2 font-mono-tech min-w-0">
          <Camera size={13} className="text-[var(--accent-amber)] shrink-0" />
          <span className="text-[var(--text-primary)] font-semibold truncate">
            {shot ? `PRE-VIZ · ${shot.shotCode} ${shot.type}` : 'PRE-VIZ STAGE'}
          </span>
          <span className="text-[var(--text-label)] hidden sm:inline truncate">
            {`${focalMm}mm (${fovDeg}° FOV) · ${viewMode === 'lens' ? 'THROUGH LENS' : 'STAGE VIEW'}`}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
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
            onClick={handleResetOrbit}
            title="Reset stage overview angle"
            className="h-[22px] px-2 rounded-[2px] bg-[var(--surface-well)] border border-[var(--divider-light)] text-[10px] font-mono-tech text-[var(--text-primary)] inline-flex items-center gap-1 hover:border-[var(--accent-amber)] cursor-pointer"
          >
            <RotateCcw size={11} />
            <span className="hidden sm:inline">Reset Orbit</span>
          </button>
        </div>
      </div>

      {/* Unobstructed 3D Canvas Viewport */}
      <div className="flex-1 min-h-0 relative overflow-hidden">
        <div ref={containerRef} className="absolute inset-0" />

        {/* Subtle Cinema Viewfinder Overlay when flying inside the lens (no backdrop-blur!) */}
        {viewMode === 'lens' && (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-4">
            <div className="flex items-center justify-between font-mono-tech text-[10px] text-[#e8a33d]">
              <span className="px-2 py-0.5 rounded-[2px] bg-[#0e1014]/85 border border-[#e8a33d]/50">
                {`CAM A · ${focalMm}MM · ${shot?.aperture ?? 'T2.0'} · 24 FPS`}
              </span>
              <span className="px-2 py-0.5 rounded-[2px] bg-[#0e1014]/85 border border-[#2d313c] text-[#ececf0]">
                {`X ${telemetry.x.toFixed(1)}m · Y ${telemetry.y.toFixed(1)}m · Z ${telemetry.z.toFixed(1)}m`}
              </span>
            </div>

            {/* Clean corner frame brackets & center crosshair */}
            <div className="absolute inset-[10%] border border-[#e8a33d]/35">
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-5">
                <span className="absolute left-0 right-0 top-1/2 h-px bg-[#e8a33d]/65" />
                <span className="absolute top-0 bottom-0 left-1/2 w-px bg-[#e8a33d]/65" />
              </div>
              <span className="absolute -top-px -left-px w-4 h-4 border-t-2 border-l-2 border-[#e8a33d]" />
              <span className="absolute -top-px -right-px w-4 h-4 border-t-2 border-r-2 border-[#e8a33d]" />
              <span className="absolute -bottom-px -left-px w-4 h-4 border-b-2 border-l-2 border-[#e8a33d]" />
              <span className="absolute -bottom-px -right-px w-4 h-4 border-b-2 border-r-2 border-[#e8a33d]" />
            </div>

            <div className="flex items-center justify-between font-mono-tech text-[10px] text-[#c4c8d0]">
              <span className="px-2 py-0.5 rounded-[2px] bg-[#0e1014]/85 border border-[#2d313c]">
                {`PAN ${telemetry.yawDeg}° · TILT ${telemetry.pitchDeg}°`}
              </span>
              <span className="px-2 py-0.5 rounded-[2px] bg-[#0e1014]/85 border border-[#2d313c]">
                DRAG TO LOOK · WASD FLY · Q/E CRANE · SCROLL ZOOM
              </span>
            </div>
          </div>
        )}

        {/* Unified Collapsible Bottom Control Dock (Zero side-panel occlusion, no backdrop-filter) */}
        <div
          className={`absolute left-1/2 -translate-x-1/2 z-20 flex flex-col items-center transition-transform duration-200 ${
            dockCollapsed ? 'bottom-0 translate-y-[calc(100%-22px)]' : 'bottom-2.5'
          }`}
          style={{ maxWidth: 'min(920px, 96%)' }}
        >
          <button
            type="button"
            onClick={() => setDockCollapsed((c) => !c)}
            aria-label={dockCollapsed ? 'Show camera controls' : 'Hide camera controls'}
            className="h-[20px] px-3 rounded-t-[3px] bg-[#14161c]/95 border border-b-0 border-[#2e323d] text-[10px] font-mono-tech text-[#b4b8c2] hover:text-[#e8a33d] inline-flex items-center gap-1 cursor-pointer"
          >
            {dockCollapsed ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
            <span>{dockCollapsed ? 'Camera Controls' : 'Hide Controls'}</span>
          </button>

          <div className="w-full px-2.5 py-1.5 rounded-[3px] bg-[#14161c]/96 border border-[#2e323d] shadow-xl flex flex-wrap items-center justify-center gap-2 text-[10px] font-mono-tech">
            {/* View Mode Switch */}
            <div className="flex items-center rounded-[2px] bg-[#0d0f14] border border-[#252833] p-0.5">
              <button
                type="button"
                onClick={() => handleSetViewMode('stage')}
                className={`h-[22px] px-2 rounded-[2px] inline-flex items-center gap-1 cursor-pointer ${
                  viewMode === 'stage'
                    ? 'bg-[#e8a33d] text-[#0e1014] font-semibold'
                    : 'text-[#a1a6b3] hover:text-[#f2f3f5]'
                }`}
              >
                <Video size={11} />
                <span>Stage</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetViewMode('lens')}
                title="Jump inside the lens and fly freely in 3D space (C)"
                className={`h-[22px] px-2 rounded-[2px] inline-flex items-center gap-1 cursor-pointer ${
                  viewMode === 'lens'
                    ? 'bg-[#e8a33d] text-[#0e1014] font-semibold'
                    : 'text-[#a1a6b3] hover:text-[#f2f3f5]'
                }`}
              >
                <Eye size={11} />
                <span>Fly Lens</span>
              </button>
            </div>

            {/* 3D Free-Space Gizmo Controls (Stage Mode) */}
            {viewMode === 'stage' && (
              <div className="flex items-center rounded-[2px] bg-[#0d0f14] border border-[#252833] p-0.5">
                <button
                  type="button"
                  onClick={() => handleSetGizmoMode('translate')}
                  title="Free 3D Move Gizmo (G)"
                  className={`h-[22px] px-2 rounded-[2px] inline-flex items-center gap-1 cursor-pointer ${
                    gizmoMode === 'translate'
                      ? 'bg-[#2a2f3c] text-[#e8a33d]'
                      : 'text-[#8e94a3] hover:text-[#f2f3f5]'
                  }`}
                >
                  <Move size={11} />
                  <span>Move</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSetGizmoMode('rotate')}
                  title="Free 3D Rotate Gizmo (R)"
                  className={`h-[22px] px-2 rounded-[2px] inline-flex items-center gap-1 cursor-pointer ${
                    gizmoMode === 'rotate'
                      ? 'bg-[#2a2f3c] text-[#e8a33d]'
                      : 'text-[#8e94a3] hover:text-[#f2f3f5]'
                  }`}
                >
                  <Rotate3D size={11} />
                  <span>Rotate</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSetGizmoMode('off')}
                  title="Hide gizmo"
                  className={`h-[22px] px-1.5 rounded-[2px] inline-flex items-center cursor-pointer ${
                    gizmoMode === 'off'
                      ? 'bg-[#2a2f3c] text-[#e8a33d]'
                      : 'text-[#8e94a3] hover:text-[#f2f3f5]'
                  }`}
                >
                  <XCircle size={11} />
                </button>
              </div>
            )}

            {/* Backdrop Mode Switch (Chroma Green Screen default / Shot Plate LED) */}
            <div className="flex items-center rounded-[2px] bg-[#0d0f14] border border-[#252833] p-0.5">
              <button
                type="button"
                onClick={() => handleSetBackdropMode('chroma')}
                title="Curved VFX chroma-key green screen cyclorama behind mannequin"
                className={`h-[22px] px-2 rounded-[2px] inline-flex items-center gap-1 cursor-pointer ${
                  backdropMode === 'chroma'
                    ? 'bg-[#198f4a] text-[#f2fff7] font-semibold'
                    : 'text-[#8e94a3] hover:text-[#f2f3f5]'
                }`}
              >
                <span className="w-2 h-2 rounded-[1px] bg-[#30e677]" />
                <span>Chroma</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetBackdropMode('shot_plate')}
                title="Show active shot plate on rear LED backdrop wall"
                className={`h-[22px] px-2 rounded-[2px] inline-flex items-center gap-1 cursor-pointer ${
                  backdropMode === 'shot_plate'
                    ? 'bg-[#2a2f3c] text-[#e8a33d]'
                    : 'text-[#8e94a3] hover:text-[#f2f3f5]'
                }`}
              >
                <span>Plate</span>
              </button>
            </div>

            {/* Focal Length Slider */}
            <label className="flex items-center gap-1.5 px-2 h-[26px] rounded-[2px] bg-[#0d0f14] border border-[#252833] text-[#c4c8d0]">
              <span className="text-[#8e94a3]">LENS</span>
              <input
                type="range"
                min={14}
                max={200}
                step={1}
                value={focalMm}
                onChange={(e) => handleFocalChange(Number(e.target.value))}
                aria-label="Cinema lens focal length in millimeters"
                className="w-20 accent-[#e8a33d] cursor-pointer"
              />
              <span className="w-9 text-right text-[#e8a33d] font-semibold tabular-nums">
                {`${focalMm}mm`}
              </span>
            </label>

            {/* Quick Aim & Reset Rig */}
            <button
              type="button"
              onClick={handleAimAtActors}
              title="Smoothly aim cinema camera at blocking actor"
              className="h-[26px] px-2 rounded-[2px] bg-[#0d0f14] border border-[#252833] hover:border-[#e8a33d] text-[#d4d8e0] inline-flex items-center gap-1 cursor-pointer"
            >
              <Crosshair size={11} className="text-[#e8a33d]" />
              <span>Aim Actor</span>
            </button>

            <button
              type="button"
              onClick={handleResetRig}
              title="Reset cinema camera position & lens to shot default"
              className="h-[26px] px-2 rounded-[2px] bg-[#0d0f14] border border-[#252833] hover:border-[#e8a33d] text-[#b4b8c2] hover:text-[#f2f3f5] inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw size={11} />
              <span>Reset Cam</span>
            </button>

            <span className="hidden md:inline-flex items-center h-[26px] px-2 rounded-[2px] bg-[#0d0f14] border border-[#252833] text-[#8e94a3] tabular-nums">
              {`${telemetry.x.toFixed(1)}, ${telemetry.y.toFixed(1)}, ${telemetry.z.toFixed(1)}m`}
            </span>
          </div>
        </div>
      </div>

      {/* Bottom Hint Bar */}
      <div className="h-[22px] shrink-0 px-3 bg-[var(--surface-chrome)] border-t border-[var(--divider-dark)] flex items-center justify-between font-mono-tech text-[10px] text-[var(--text-muted)]">
        <span className="truncate">
          {viewMode === 'lens'
            ? 'DRAG: LOOK · WASD/ARROWS: FLY · Q/E/SPACE: CRANE · SHIFT: BOOST · SCROLL: LENS MM · C: STAGE'
            : 'DRAG GIZMO: MOVE/ROTATE CAM · WASD+Q/E: FREE MOVE · C: FLY THROUGH LENS · ORBIT: DRAG STAGE'}
        </span>
        <span className="hidden sm:inline shrink-0 ml-2">OPEN-WORLD 3D CAMERA RIG</span>
      </div>
    </div>
  );
};

export default PreVizViewport;
