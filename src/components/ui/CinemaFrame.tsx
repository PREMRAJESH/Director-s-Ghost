import React, { useId, useState } from 'react';
import { AlertTriangle, Film } from 'lucide-react';
import type { Asset, ShotType } from '../../types/studio';
import { getManifestSlot } from '../../lib/assetManifest';
import { useBlobAssetUrl } from '../../lib/blobStore';

export interface CinemaFrameProps {
  asset?: Asset | null;
  assetId?: string;
  publicPath?: string;
  dataUrl?: string;
  filled?: boolean;
  shotCode?: string;
  shotType?: ShotType | string;
  lens?: string;
  timecode?: string;
  caption?: string;
  aspectRatio?: '16:9' | '4:5' | '1:1' | '2.39:1' | '1.85:1';
  failed?: boolean;
  failureReason?: string;
  compact?: boolean;
  tiny?: boolean;
  largeOverlays?: boolean;
  showSafeGuides?: boolean;
  letterboxRatio?: 'none' | '2.39:1' | '1.85:1';
  className?: string;
}

const ASPECT_CLASS: Record<NonNullable<CinemaFrameProps['aspectRatio']>, string> = {
  '16:9': 'aspect-video',
  '2.39:1': 'aspect-[21/9]',
  '1.85:1': 'aspect-[16/9]',
  '4:5': 'aspect-[4/5]',
  '1:1': 'aspect-square',
};

function normalizeShotType(shotType?: string): ShotType {
  const upper = (shotType ?? 'WIDE').toUpperCase();
  if (
    upper === 'WIDE' ||
    upper === 'MS' ||
    upper === 'CU' ||
    upper === 'ECU' ||
    upper === 'OTS' ||
    upper === 'POV' ||
    upper === 'INSERT' ||
    upper === 'TWO-SHOT'
  ) {
    return upper;
  }
  return 'WIDE';
}

export const CinemaFrame: React.FC<CinemaFrameProps> = ({
  asset,
  assetId,
  publicPath,
  dataUrl,
  filled,
  shotCode,
  shotType,
  lens,
  timecode,
  caption,
  aspectRatio = '16:9',
  failed = false,
  failureReason,
  compact = false,
  tiny = false,
  largeOverlays = false,
  showSafeGuides = false,
  letterboxRatio = 'none',
  className = '',
}) => {
  const uid = useId().replace(/:/g, '_');
  const blobUrl = useBlobAssetUrl(asset?.blobKey);
  const slot = assetId
    ? getManifestSlot(assetId)
    : asset?.id
      ? getManifestSlot(asset.id)
      : undefined;

  const resolvedDataUrl = dataUrl ?? asset?.dataUrl ?? blobUrl;
  const resolvedPublicPath = publicPath ?? asset?.publicPath ?? slot?.publicPath;
  const isSlotFilled =
    filled ?? (asset ? !asset.isPlaceholder : undefined) ?? slot?.filled ?? false;
  const shouldAttemptImage = Boolean(resolvedDataUrl || (isSlotFilled && resolvedPublicPath));
  const imageSrc = resolvedDataUrl ?? (isSlotFilled ? resolvedPublicPath : undefined);

  const [imgState, setImgState] = useState<'loading' | 'loaded' | 'errored'>('loading');

  const resolvedCaption = caption ?? asset?.label ?? slot?.description ?? '';
  const kind = normalizeShotType(shotType ?? slot?.shotType);
  const hasExplicitHeight = className.includes('h-full');
  const aspectCls = hasExplicitHeight ? '' : ASPECT_CLASS[aspectRatio] ?? 'aspect-video';

  if (failed) {
    return (
      <div
        className={`relative w-full ${aspectCls} rounded-[var(--radius-sm)] border border-[rgba(224,108,102,0.55)] bg-[#1c1314] overflow-hidden flex flex-col items-center justify-center ${
          tiny ? 'p-1' : 'p-3'
        } text-center ${className}`}
      >
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-25 pointer-events-none"
          style={{
            backgroundImage:
              'repeating-linear-gradient(45deg, rgba(224,108,102,0.14) 0, rgba(224,108,102,0.14) 6px, transparent 6px, transparent 14px)',
          }}
        />
        <div className="relative z-10 flex flex-col items-center gap-1">
          <AlertTriangle size={tiny ? 11 : 16} className="text-[var(--status-failed)]" />
          {!tiny && (
            <div className="font-mono-tech text-[11px] uppercase tracking-wider text-[var(--status-failed)] font-semibold">
              {shotCode ? `${shotCode} · ` : ''}Frame Failed
            </div>
          )}
          {failureReason && !compact && !tiny && (
            <p className="text-[11px] text-[var(--text-secondary)] leading-snug line-clamp-2 max-w-[260px]">
              {failureReason}
            </p>
          )}
        </div>
      </div>
    );
  }

  const showImage = shouldAttemptImage && Boolean(imageSrc) && imgState !== 'errored';
  const letterboxPct =
    letterboxRatio === '2.39:1' ? '12.5%' : letterboxRatio === '1.85:1' ? '4.2%' : '0%';

  const skyId = `cf-sky-${uid}`;
  const amberId = `cf-amber-${uid}`;
  const coolId = `cf-cool-${uid}`;
  const shaftId = `cf-shaft-${uid}`;
  const fogId = `cf-fog-${uid}`;
  const bokehId = `cf-bokeh-${uid}`;

  return (
    <div
      className={`relative w-full ${aspectCls} rounded-[var(--radius-sm)] border border-[var(--divider-dark)] bg-[#18181b] overflow-hidden select-none ${className}`}
    >
      {showImage && imgState === 'loading' && (
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[var(--surface-header)] animate-pulse z-10"
        />
      )}

      {showImage && imageSrc ? (
        <img
          src={imageSrc}
          alt={resolvedCaption || shotCode || 'Storyboard frame'}
          onLoad={() => setImgState('loaded')}
          onError={() => setImgState('errored')}
          className="w-full h-full object-cover cinema-grade-frame block"
        />
      ) : (
        /* Graded cinematic SVG compositions per shot type (zero network calls) */
        <svg
          viewBox="0 0 800 450"
          preserveAspectRatio="xMidYMid slice"
          className="w-full h-full block"
          role="img"
          aria-label={resolvedCaption || `${kind} frame`}
        >
          <defs>
            <linearGradient id={skyId} x1="0" y1="0" x2="0.2" y2="1">
              <stop offset="0%" stopColor="#171b22" />
              <stop offset="52%" stopColor="#1e1c1a" />
              <stop offset="100%" stopColor="#0c0c0f" />
            </linearGradient>

            <radialGradient id={amberId} cx="58%" cy="42%" r="54%">
              <stop offset="0%" stopColor="#e8a33d" stopOpacity="0.46" />
              <stop offset="42%" stopColor="#9c6222" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#0c0c0f" stopOpacity="0" />
            </radialGradient>

            <radialGradient id={coolId} cx="22%" cy="28%" r="58%">
              <stop offset="0%" stopColor="#6f8cad" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#0c0c0f" stopOpacity="0" />
            </radialGradient>

            <linearGradient id={shaftId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f2b454" stopOpacity="0.28" />
              <stop offset="65%" stopColor="#e8a33d" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#0c0c0f" stopOpacity="0" />
            </linearGradient>

            <linearGradient id={fogId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#8d99a8" stopOpacity="0" />
              <stop offset="55%" stopColor="#6b7480" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#1c1e24" stopOpacity="0.38" />
            </linearGradient>

            <radialGradient id={bokehId} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#f2b454" stopOpacity="0.45" />
              <stop offset="60%" stopColor="#e8a33d" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#e8a33d" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Base Graded Backdrop */}
          <rect width="800" height="450" fill={`url(#${skyId})`} />
          <rect width="800" height="450" fill={`url(#${coolId})`} />
          <rect width="800" height="450" fill={`url(#${amberId})`} />

          {/* Shot-Type Specific Composition */}
          {kind === 'WIDE' && (
            <g>
              {/* Coastal horizon & dusk amber break */}
              <rect x="0" y="255" width="800" height="14" fill="#e8a33d" fillOpacity="0.16" />
              <path d="M0 280 Q210 264 420 278 T800 268 L800 450 L0 450 Z" fill="#13151a" />
              {/* Distant lighthouse tower or doorway threshold */}
              <path d="M510 112 L554 112 L566 286 L498 286 Z" fill="#19191d" />
              <rect x="518" y="88" width="28" height="24" fill="#232226" />
              <polygon points="546,100 800,52 800,152" fill={`url(#${shaftId})`} />
              {/* Foreground doorway + detective silhouette */}
              <rect x="0" y="0" width="250" height="450" fill="#0d0d10" fillOpacity="0.72" />
              <rect x="250" y="75" width="175" height="375" fill="none" stroke="#e8a33d" strokeOpacity="0.22" strokeWidth="2" />
              {/* Figure silhouette in threshold */}
              <ellipse cx="338" cy="194" rx="18" ry="22" fill="#0b0b0d" />
              <path d="M308 228 Q338 214 368 228 L380 398 L296 398 Z" fill="#0b0b0d" />
              <path d="M354 196 Q358 218 368 232" stroke="#e8a33d" strokeOpacity="0.55" strokeWidth="2.5" fill="none" />
              {/* Fog drift */}
              <rect x="0" y="240" width="800" height="210" fill={`url(#${fogId})`} />
            </g>
          )}

          {kind === 'MS' && (
            <g>
              {/* Interior timber wall & diagonal skylight shaft */}
              <polygon points="120,0 320,0 610,450 310,450" fill={`url(#${shaftId})`} />
              <line x1="160" y1="0" x2="160" y2="450" stroke="#111113" strokeWidth="4" strokeOpacity="0.6" />
              <line x1="640" y1="0" x2="640" y2="450" stroke="#111113" strokeWidth="4" strokeOpacity="0.6" />
              {/* Spiral iron stair hint */}
              <path d="M560 40 L560 450 M560 120 L740 120 M560 200 L740 200 M560 280 L740 280" stroke="#2c2c32" strokeWidth="5" />
              {/* Mid-shot character silhouette in oilskin coat */}
              <ellipse cx="340" cy="156" rx="44" ry="52" fill="#101013" />
              <path d="M236 450 L254 248 Q286 206 340 206 Q394 206 426 248 L444 450 Z" fill="#101013" />
              {/* Warm amber key rim on shoulder & cheek */}
              <path d="M376 124 Q388 156 374 194" stroke="#e8a33d" strokeOpacity="0.55" strokeWidth="4" fill="none" />
              <path d="M388 218 Q418 242 426 300" stroke="#e8a33d" strokeOpacity="0.45" strokeWidth="4" fill="none" />
              {/* Dust motes */}
              <circle cx="315" cy="145" r="2" fill="#f2b454" fillOpacity="0.45" />
              <circle cx="420" cy="195" r="1.5" fill="#f2b454" fillOpacity="0.35" />
              <circle cx="470" cy="260" r="2" fill="#f2b454" fillOpacity="0.3" />
            </g>
          )}

          {kind === 'CU' && (
            <g>
              {/* Soft practical lantern bokeh in background */}
              <circle cx="170" cy="155" r="56" fill={`url(#${bokehId})`} />
              <circle cx="635" cy="210" r="42" fill={`url(#${bokehId})`} />
              {/* Close-up head & coat collar */}
              <path d="M210 450 Q235 305 400 296 Q565 305 590 450 Z" fill="#111114" />
              <ellipse cx="400" cy="192" rx="84" ry="102" fill="#141418" />
              {/* Turned coat collar */}
              <path d="M286 332 L348 278 L452 278 L514 332 L462 450 L338 450 Z" fill="#0d0d10" />
              {/* Warm amber key light sculpting right side of face */}
              <path d="M402 92 Q478 106 480 198 Q476 266 410 290 L396 290 Q426 218 402 92 Z" fill="#e8a33d" fillOpacity="0.22" />
              <path d="M472 138 Q488 188 470 246" stroke="#f2b454" strokeOpacity="0.55" strokeWidth="3" fill="none" />
            </g>
          )}

          {kind === 'ECU' && (
            <g>
              {/* Tight macro iris & brow band */}
              <rect x="0" y="0" width="800" height="450" fill="#101014" />
              <path d="M60 185 Q240 120 400 170 Q560 120 740 185 Q560 285 400 250 Q240 285 60 185 Z" fill="#1c1a1c" />
              {/* Eyes + Amber Catchlights */}
              <ellipse cx="265" cy="205" rx="68" ry="28" fill="#141418" stroke="#3c3c44" strokeWidth="2" />
              <circle cx="270" cy="205" r="24" fill="#23252a" />
              <circle cx="270" cy="205" r="10" fill="#0a0a0c" />
              <circle cx="279" cy="197" r="4" fill="#f2b454" fillOpacity="0.88" />
              <ellipse cx="535" cy="205" rx="68" ry="28" fill="#141418" stroke="#3c3c44" strokeWidth="2" />
              <circle cx="532" cy="205" r="24" fill="#23252a" />
              <circle cx="532" cy="205" r="10" fill="#0a0a0c" />
              <circle cx="541" cy="197" r="4" fill="#f2b454" fillOpacity="0.88" />
              {/* Subtle left brow scar accent */}
              <line x1="226" y1="138" x2="252" y2="168" stroke="#c89a70" strokeOpacity="0.55" strokeWidth="3" />
              <rect x="420" y="0" width="380" height="450" fill="#09090b" fillOpacity="0.48" />
            </g>
          )}

          {kind === 'INSERT' && (
            <g>
              {/* Angled timber table/shelf surface */}
              <polygon points="0,245 800,195 800,450 0,450" fill="#171412" />
              <line x1="0" y1="245" x2="800" y2="195" stroke="#e8a33d" strokeOpacity="0.28" strokeWidth="2" />
              {/* Hero Matchbook / Cassette Prop Silhouette */}
              <g transform="translate(290, 145) rotate(-6)">
                <rect x="0" y="42" width="210" height="132" rx="6" fill="#231f1b" stroke="#e8a33d" strokeOpacity="0.55" strokeWidth="2" />
                <polygon points="10,42 195,8 210,42" fill="#2f2923" stroke="#e8a33d" strokeOpacity="0.4" strokeWidth="1.5" />
                <line x1="28" y1="86" x2="178" y2="86" stroke="#e8a33d" strokeOpacity="0.45" strokeWidth="3" />
                <line x1="28" y1="112" x2="146" y2="112" stroke="#8a8278" strokeOpacity="0.4" strokeWidth="2" />
                {/* Sulfur flame tip */}
                <ellipse cx="184" cy="26" rx="18" ry="26" fill={`url(#${bokehId})`} />
                <ellipse cx="184" cy="28" rx="6" ry="12" fill="#f2b454" fillOpacity="0.9" />
              </g>
            </g>
          )}

          {kind === 'OTS' && (
            <g>
              {/* Spiral stair shadows & lantern bounce */}
              <polygon points="480,0 740,0 740,450 420,450" fill={`url(#${shaftId})`} />
              {/* Crisp mid-ground subject on right third */}
              <ellipse cx="545" cy="180" rx="44" ry="52" fill="#141418" />
              <path d="M446 450 L466 266 Q502 228 545 228 Q588 228 624 266 L644 450 Z" fill="#121216" />
              <path d="M510 142 Q498 180 512 222" stroke="#e8a33d" strokeOpacity="0.55" strokeWidth="3" fill="none" />
              {/* Heavy dark foreground shoulder/head silhouette on left */}
              <ellipse cx="155" cy="176" rx="86" ry="102" fill="#09090b" />
              <path d="M-20 450 L10 296 Q80 250 175 262 Q278 276 330 450 Z" fill="#09090b" />
            </g>
          )}

          {kind === 'TWO-SHOT' && (
            <g>
              {/* Tall salt-frosted lighthouse window */}
              <rect x="210" y="24" width="380" height="310" fill="#1b222c" stroke="#34343c" strokeWidth="6" />
              <line x1="400" y1="24" x2="400" y2="334" stroke="#111114" strokeWidth="10" />
              <line x1="210" y1="176" x2="590" y2="176" stroke="#111114" strokeWidth="8" />
              <rect x="214" y="196" width="372" height="28" fill="#e8a33d" fillOpacity="0.22" />
              {/* Left character silhouette */}
              <ellipse cx="275" cy="182" rx="34" ry="42" fill="#0b0b0e" />
              <path d="M188 450 L204 252 Q238 220 275 220 Q314 220 348 252 L362 450 Z" fill="#0b0b0e" />
              {/* Right character silhouette */}
              <ellipse cx="525" cy="172" rx="36" ry="44" fill="#0b0b0e" />
              <path d="M438 450 L454 244 Q488 212 525 212 Q564 212 598 244 L614 450 Z" fill="#0b0b0e" />
              <rect x="0" y="280" width="800" height="170" fill={`url(#${fogId})`} />
            </g>
          )}

          {kind === 'POV' && (
            <g>
              {/* Wet basalt stairwell perspective */}
              <polygon points="0,450 320,160 480,160 800,450" fill="#121318" />
              <line x1="250" y1="230" x2="550" y2="230" stroke="#2c2e36" strokeWidth="4" />
              <line x1="180" y1="295" x2="620" y2="295" stroke="#2c2e36" strokeWidth="5" />
              <line x1="100" y1="368" x2="700" y2="368" stroke="#2c2e36" strokeWidth="6" />
              {/* Flashlight tungsten beam cone */}
              <polygon points="110,450 280,185 520,185 370,450" fill={`url(#${shaftId})`} />
              {/* Boathouse hatch & padlock catchlight */}
              <rect x="336" y="168" width="128" height="72" fill="#18181c" stroke="#e8a33d" strokeOpacity="0.38" strokeWidth="2" />
              <circle cx="400" cy="206" r="14" fill="#e8a33d" fillOpacity="0.45" />
            </g>
          )}

          {/* Atmospheric Fog Layer */}
          <rect x="0" y="295" width="800" height="155" fill={`url(#${fogId})`} opacity="0.45" />
        </svg>
      )}

      {/* Consistent Film Grain & Chromatic Edge + Dark Vignette */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at center, transparent 48%, rgba(8, 8, 10, 0.66) 100%)',
          boxShadow:
            'inset 1px 0 0 rgba(224, 108, 102, 0.08), inset -1px 0 0 rgba(123, 163, 204, 0.08)',
        }}
      />
      {!tiny && (
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none opacity-[0.045]"
          style={{
            backgroundImage:
              'repeating-radial-gradient(circle at 20% 30%, #ffffff 0, #000000 1px, transparent 2px)',
            backgroundSize: '4px 4px',
          }}
        />
      )}

      {/* Letterbox mattes (aspect overlay) */}
      {letterboxRatio !== 'none' && (
        <>
          <div
            aria-hidden="true"
            className="absolute top-0 left-0 right-0 bg-black pointer-events-none"
            style={{ height: letterboxPct }}
          />
          <div
            aria-hidden="true"
            className="absolute bottom-0 left-0 right-0 bg-black pointer-events-none"
            style={{ height: letterboxPct }}
          />
        </>
      )}

      {/* Single Thin Safe Area Guide */}
      {showSafeGuides && (
        <div
          aria-hidden="true"
          className="absolute inset-[6%] border border-white/30 pointer-events-none"
        />
      )}

      {/* Corner Overlays: 12px+ readable in Viewer mode, compact in Grid, hidden in Tiny */}
      {!tiny && (shotCode || shotType || lens || timecode) && (
        <div
          className={`absolute ${
            largeOverlays ? 'top-2.5 left-2.5 right-2.5' : 'top-1.5 left-1.5 right-1.5'
          } flex items-center justify-between gap-2 pointer-events-none`}
        >
          <div className="flex items-center gap-1.5">
            {(shotCode || shotType) && (
              <span
                className={`rounded-[var(--radius-sm)] bg-[#111113]/88 border border-[var(--divider-light)] font-mono-tech font-semibold text-[var(--accent-amber)] ${
                  largeOverlays ? 'px-2 py-1 text-[12px]' : 'px-1.5 py-0.5 text-[10px]'
                }`}
              >
                {[shotCode, shotType].filter(Boolean).join(' · ')}
              </span>
            )}
            {lens && !compact && (
              <span
                className={`rounded-[var(--radius-sm)] bg-[#111113]/85 border border-[var(--divider-light)] font-mono-tech text-[var(--text-primary)] ${
                  largeOverlays ? 'px-2 py-1 text-[12px]' : 'px-1.5 py-0.5 text-[10px]'
                }`}
              >
                {lens}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {timecode && (
              <span
                className={`rounded-[var(--radius-sm)] bg-[#111113]/88 border border-[var(--divider-light)] font-mono-tech text-[var(--text-primary)] ${
                  largeOverlays ? 'px-2 py-1 text-[12px]' : 'px-1.5 py-0.5 text-[10px]'
                }`}
              >
                {timecode}
              </span>
            )}
            {!showImage && !compact && !largeOverlays && (
              <span className="px-1.5 py-0.5 rounded-[2px] bg-[#111113]/85 border border-[var(--divider-light)] font-mono-tech text-[10px] uppercase tracking-wider text-[var(--text-label)] inline-flex items-center gap-1">
                <Film size={10} />
                Slate
              </span>
            )}
          </div>
        </div>
      )}

      {caption && !compact && !tiny && !largeOverlays && (
        <div className="absolute bottom-1.5 left-1.5 right-1.5 px-2 py-1 rounded-[var(--radius-sm)] bg-[#111113]/88 border border-[var(--divider-dark)] text-[11px] text-[var(--text-primary)] truncate pointer-events-none">
          {caption}
        </div>
      )}
    </div>
  );
};
