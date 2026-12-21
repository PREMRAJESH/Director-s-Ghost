import React, { useRef, useEffect, useMemo } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { Shot } from '../data/mockScene';

// ─── Texture cache: keyed by URL, shared across all ShotPlane instances ───────
// This is the root fix: we never let R3F re-create or re-diff the material when
// isActive changes. All texture work is imperative (useEffect + ref), bypassing
// the JSX reconciler entirely for material properties.

const textureCache = new Map<string, THREE.Texture>();
// Callbacks waiting on an in-flight load. When the load completes, all queued
// callbacks are flushed — fixes the bug where the second ShotPlane to request
// the same URL never got notified because the first caller held the only slot.
const pendingCallbacks = new Map<string, Array<(tex: THREE.Texture) => void>>();

function loadTexture(url: string, onLoad: (tex: THREE.Texture) => void): void {
  if (textureCache.has(url)) {
    onLoad(textureCache.get(url)!);
    return;
  }

  // Queue the callback — whether or not a load is already in-flight.
  const existing = pendingCallbacks.get(url);
  if (existing) {
    existing.push(onLoad);
    return; // already in-flight; this callback will be called when it completes
  }

  // First request for this URL — kick off the load.
  pendingCallbacks.set(url, [onLoad]);

  const loader = new THREE.TextureLoader();
  loader.crossOrigin = 'anonymous';
  loader.load(
    url,
    (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      textureCache.set(url, tex);
      const cbs = pendingCallbacks.get(url) ?? [];
      pendingCallbacks.delete(url);
      cbs.forEach(cb => cb(tex));
    },
    undefined,
    () => {
      // On error: flush callbacks without a texture so meshes stay dark
      // rather than hanging forever.
      pendingCallbacks.delete(url);
    }
  );
}

// ─── Textured plane ───────────────────────────────────────────────────────────

interface ShotPlaneProps {
  imageUrl: string;
  position: [number, number, number];
  isActive: boolean;
}

function ShotPlane({ imageUrl, position, isActive }: ShotPlaneProps) {
  // One permanent mesh + one permanent material — never recreated by R3F.
  const matRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const groupRef = useRef<THREE.Group | null>(null);

  // Create mesh + material once, imperatively, and attach to the group.
  // This sidesteps R3F's JSX reconciler touching the material on every render.
  useEffect(() => {
    const group = groupRef.current;
    if (!group) return;

    // Build material with a placeholder colour; texture is applied below.
    const mat = new THREE.MeshBasicMaterial({
      color: '#111116',
      transparent: true,
      opacity: isActive ? 1.0 : 0.55,
      toneMapped: false,
    });
    matRef.current = mat;

    const geo = new THREE.PlaneGeometry(3.2, 1.8);
    const mesh = new THREE.Mesh(geo, mat);
    group.add(mesh);

    // Skip placeholder SVG data URIs — Three.js TextureLoader can't parse SVG.
    // The plane stays dark (placeholder color) which is the correct fallback.
    const isSvgPlaceholder = imageUrl.startsWith('data:image/svg+xml');
    if (!isSvgPlaceholder) {
      loadTexture(imageUrl, (tex) => {
        if (!matRef.current) return; // component unmounted
        matRef.current.map = tex;
        matRef.current.color.set('#ffffff'); // white → texture shows at full colour
        matRef.current.needsUpdate = true;
      });
    }

    return () => {
      group.remove(mesh);
      geo.dispose();
      mat.dispose();
      matRef.current = null;
    };
    // imageUrl and position are stable per shot; isActive is handled by useFrame below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageUrl]);

  // Animate opacity imperatively — never through JSX props.
  useFrame(() => {
    const mat = matRef.current;
    if (!mat) return;
    const target = isActive ? 1.0 : 0.55;
    mat.opacity += (target - mat.opacity) * 0.08;
  });

  return (
    <group ref={groupRef} position={position}>
      {/* Amber border lines — only for active. These are lightweight and
          safe to mount/unmount because they carry no texture state. */}
      {isActive && (
        <>
          <mesh position={[0, 0.9, 0.005]}>
            <planeGeometry args={[3.24, 0.025]} />
            <meshBasicMaterial color="#E8A33D" transparent opacity={0.9} toneMapped={false} />
          </mesh>
          <mesh position={[0, -0.9, 0.005]}>
            <planeGeometry args={[3.24, 0.025]} />
            <meshBasicMaterial color="#E8A33D" transparent opacity={0.9} toneMapped={false} />
          </mesh>
          <mesh position={[-1.6, 0, 0.005]}>
            <planeGeometry args={[0.025, 1.84]} />
            <meshBasicMaterial color="#E8A33D" transparent opacity={0.9} toneMapped={false} />
          </mesh>
          <mesh position={[1.6, 0, 0.005]}>
            <planeGeometry args={[0.025, 1.84]} />
            <meshBasicMaterial color="#E8A33D" transparent opacity={0.9} toneMapped={false} />
          </mesh>
        </>
      )}
    </group>
  );
}

// ─── Camera dolly ─────────────────────────────────────────────────────────────

interface DollyCameraProps {
  targetPosition: THREE.Vector3;
  targetLookAt: THREE.Vector3;
}

function DollyCamera({ targetPosition, targetLookAt }: DollyCameraProps) {
  const { camera } = useThree();
  const currentLookAt = useRef(new THREE.Vector3(0, 0, 0));

  useFrame(() => {
    camera.position.lerp(targetPosition, 0.035);
    currentLookAt.current.lerp(targetLookAt, 0.035);
    camera.lookAt(currentLookAt.current);
  });

  return null;
}

// ─── Ambient dust ─────────────────────────────────────────────────────────────

function AmbientDust() {
  const meshRef = useRef<THREE.Points>(null!);
  const count = 60;

  const positions = useMemo(() => {
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3]     = (Math.random() - 0.5) * 18;
      pos[i * 3 + 1] = (Math.random() - 0.5) * 8;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 6;
    }
    return pos;
  }, []);

  useFrame((state) => {
    if (meshRef.current) {
      meshRef.current.rotation.y = state.clock.getElapsedTime() * 0.006;
    }
  });

  const geo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return g;
  }, [positions]);

  return (
    <points ref={meshRef} geometry={geo}>
      <pointsMaterial color="#E8A33D" size={0.025} sizeAttenuation transparent opacity={0.18} />
    </points>
  );
}

// ─── Scene inner ──────────────────────────────────────────────────────────────

interface PrevizSceneInnerProps {
  shots: Shot[];
  activeIndex: number;
  isPlaying: boolean;
}

function PrevizSceneInner({ shots, activeIndex, isPlaying: _isPlaying }: PrevizSceneInnerProps) {
  const planePositions: [number, number, number][] = useMemo(() =>
    shots.map((_, i) => {
      const x = (i - (shots.length - 1) / 2) * 4.5;
      const z = -Math.abs(i - (shots.length - 1) / 2) * 0.4;
      return [x, 0, z];
    }),
    [shots]
  );

  const camPos = useMemo((): THREE.Vector3 => {
    const [px, py, pz] = planePositions[activeIndex];
    return new THREE.Vector3(px * 0.9, py + 0.5, pz + 5.5);
  }, [activeIndex, planePositions]);

  const camLookAt = useMemo((): THREE.Vector3 => {
    const [px, py, pz] = planePositions[activeIndex];
    return new THREE.Vector3(px, py, pz);
  }, [activeIndex, planePositions]);

  return (
    <>
      <ambientLight intensity={0.6} />
      <AmbientDust />
      <DollyCamera targetPosition={camPos} targetLookAt={camLookAt} />
      {shots.map((shot, i) => (
        <ShotPlane
          key={shot.id}
          imageUrl={shot.imageUrl}
          position={planePositions[i]}
          isActive={i === activeIndex}
        />
      ))}
    </>
  );
}

// ─── Public component ─────────────────────────────────────────────────────────

interface PrevizCameraViewProps {
  shots: Shot[];
  activeIndex: number;
  isPlaying: boolean;
}

export const PrevizCameraView: React.FC<PrevizCameraViewProps> = ({
  shots,
  activeIndex,
  isPlaying,
}) => {
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        background: 'var(--bg-base)',
        borderRadius: 'var(--radius-lg)',
        overflow: 'hidden',
      }}
    >
      <Canvas
        camera={{ position: [0, 0.5, 7], fov: 52 }}
        gl={{ antialias: true, alpha: false }}
        style={{ background: '#0A0A0C' }}
      >
        <fog attach="fog" args={['#0A0A0C', 12, 30]} />
        <PrevizSceneInner
          shots={shots}
          activeIndex={activeIndex}
          isPlaying={isPlaying}
        />
      </Canvas>

      {/* Shot label overlay */}
      <div
        style={{
          position: 'absolute',
          bottom: 12,
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '5px 12px',
          background: 'rgba(10,10,12,0.75)',
          border: '1px solid var(--border-bold)',
          borderRadius: '16px',
          backdropFilter: 'blur(8px)',
          pointerEvents: 'none',
        }}
      >
        <div style={{ width: 6, height: 6, borderRadius: '50%', background: 'var(--accent-amber)', boxShadow: '0 0 6px var(--accent-amber)' }} />
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--accent-amber)', fontWeight: 600, letterSpacing: '0.06em' }}>
          PREVIZ CAM · SHOT {String(shots[activeIndex]?.number).padStart(2, '0')}
        </span>
        <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
          {shots[activeIndex]?.type} · {shots[activeIndex]?.lens}
        </span>
      </div>

      {/* Badge */}
      <div
        style={{
          position: 'absolute',
          top: 10,
          right: 14,
          padding: '3px 8px',
          background: 'rgba(139,127,232,0.15)',
          border: '1px solid rgba(139,127,232,0.4)',
          borderRadius: 'var(--radius-sm)',
          pointerEvents: 'none',
        }}
      >
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--accent-violet)', fontWeight: 600, letterSpacing: '0.06em' }}>
          3D PREVIZ
        </span>
      </div>
    </div>
  );
};
