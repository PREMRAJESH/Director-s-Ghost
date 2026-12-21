import React, { useRef, useState } from 'react';
import { Upload, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { downscaleAndExtractImage } from '../../lib/image/processReferenceImage';
import { putAssetBlob } from '../../lib/blobStore';
import type { Asset } from '../../types/studio';

interface ReferenceUploadZoneProps {
  projectId: string;
  assetKind: Asset['kind'];
  labelPrefix: string;
  disabled?: boolean;
  onUploaded: (payload: {
    asset: Asset;
    extractedPalette: Array<{ hex: string; label: string }>;
  }) => void;
}

export const ReferenceUploadZone: React.FC<ReferenceUploadZoneProps> = ({
  projectId,
  assetKind,
  labelPrefix,
  disabled = false,
  onUploaded,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [lastUploadedInfo, setLastUploadedInfo] = useState<string | null>(null);

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || disabled) return;
    const file = fileList[0];
    if (!file) return;

    setErrorMsg(null);
    setLastUploadedInfo(null);
    setBusy(true);

    try {
      const processed = await downscaleAndExtractImage(file, 1280);
      const stamp = Date.now().toString(36);
      const assetId = `asset-upload-${projectId}-${stamp}`;
      const blobKey = `blob-${projectId}-${stamp}`;

      await putAssetBlob(blobKey, processed.blob);

      const newAsset: Asset = {
        id: assetId,
        projectId,
        kind: assetKind,
        label: `${labelPrefix} · ${file.name.replace(/\.[^.]+$/, '')}`,
        license: 'Local User Upload',
        credit: 'User Uploaded Reference',
        blobKey,
        width: processed.width,
        height: processed.height,
        isPlaceholder: false,
      };

      onUploaded({ asset: newAsset, extractedPalette: processed.palette });
      setLastUploadedInfo(
        `Stored ${processed.width}×${processed.height}px in IndexedDB Blob store (${Math.max(1, Math.round(processed.blob.size / 1024))} KB).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to process reference image.');
    } finally {
      setBusy(false);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  };

  return (
    <div className="space-y-1.5">
      <div
        role="button"
        tabIndex={disabled ? -1 : 0}
        onClick={() => {
          if (!disabled && !busy) inputRef.current?.click();
        }}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !disabled && !busy) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void handleFiles(e.dataTransfer.files);
        }}
        className={`px-3 py-2.5 rounded-[var(--radius-sm)] border border-dashed flex items-center justify-between gap-2 text-[11px] transition-colors ${
          disabled
            ? 'opacity-45 cursor-not-allowed bg-[var(--surface-well)] border-[var(--divider-dark)]'
            : dragging
              ? 'bg-[var(--accent-amber-dim)] border-[var(--accent-amber)] text-[var(--accent-amber-strong)] cursor-copy'
              : 'bg-[var(--surface-well)] border-[var(--divider-light)] hover:border-[var(--accent-amber)] text-[var(--text-label)] cursor-pointer'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Upload size={14} className="text-[var(--accent-amber)] shrink-0" />
          <div className="min-w-0">
            <div className="text-[var(--text-primary)] font-medium truncate">
              {busy ? 'Downscaling & extracting palette…' : 'Drop reference image or click to browse'}
            </div>
            <div className="font-mono-tech text-[9px] text-[var(--text-muted)]">
              PNG · JPEG · WEBP · MAX 10 MB · CLIENT-SIDE 1280PX DOWNSCALE
            </div>
          </div>
        </div>
        <span className="h-[22px] px-2 rounded-[2px] bg-[var(--surface-panel)] border border-[var(--divider-light)] text-[10px] font-medium text-[var(--text-primary)] inline-flex items-center shrink-0">
          Upload
        </span>
        <input
          ref={inputRef}
          type="file"
          aria-label={`Upload ${labelPrefix} reference image`}
          accept="image/png,image/jpeg,image/webp"
          disabled={disabled || busy}
          onChange={(e) => void handleFiles(e.target.files)}
          className="hidden"
        />
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="px-2.5 py-1.5 rounded-[var(--radius-sm)] bg-[var(--status-failed-dim)] border border-[rgba(217,100,94,0.45)] text-[11px] text-[var(--status-failed)] flex items-center gap-1.5"
        >
          <AlertTriangle size={12} className="shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {lastUploadedInfo && !errorMsg && (
        <div className="px-2.5 py-1.5 rounded-[var(--radius-sm)] bg-[var(--status-approved-dim)] border border-[rgba(89,179,110,0.4)] text-[11px] text-[var(--status-approved)] flex items-center gap-1.5">
          <CheckCircle2 size={12} className="shrink-0" />
          <span>{lastUploadedInfo}</span>
        </div>
      )}
    </div>
  );
};
