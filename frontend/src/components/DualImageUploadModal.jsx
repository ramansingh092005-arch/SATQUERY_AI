import React, { useState } from 'react';
import { 
  UploadCloud, 
  X, 
  Check, 
  Loader2, 
  AlertCircle, 
  FileText, 
  Layers, 
  GitCompare, 
  Sparkles,
  CheckCircle2,
  Maximize2
} from 'lucide-react';

const API_BASE = `http://${window.location.hostname}:8000`;

export default function DualImageUploadModal({
  isOpen,
  onClose,
  onPairUploaded
}) {
  const [fileA, setFileA] = useState(null);
  const [fileB, setFileB] = useState(null);
  const [uploadingA, setUploadingA] = useState(false);
  const [uploadingB, setUploadingB] = useState(false);
  const [uploadedA, setUploadedA] = useState(null);
  const [uploadedB, setUploadedB] = useState(null);
  const [errorA, setErrorA] = useState(null);
  const [errorB, setErrorB] = useState(null);

  if (!isOpen) return null;

  const uploadFile = async (file, setUploading, setUploaded, setError) => {
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch(`${API_BASE}/images/upload`, {
        method: 'POST',
        body: formData
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: 'Failed to upload image' }));
        throw new Error(err.detail || 'Upload failed');
      }
      const data = await res.json();
      setUploaded(data);
      return data;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setUploading(false);
    }
  };

  const handleSelectFileA = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileA(file);
    await uploadFile(file, setUploadingA, setUploadedA, setErrorA);
  };

  const handleSelectFileB = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileB(file);
    await uploadFile(file, setUploadingB, setUploadedB, setErrorB);
  };

  const handleApplyPair = () => {
    if (!uploadedA || !uploadedB) return;
    onPairUploaded({
      imageA: uploadedA,
      imageB: uploadedB
    });
    onClose();
  };

  const formatFileSize = (bytes) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${(bytes / Math.pow(k, i)).toFixed(1)} ${sizes[i]}`;
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(6, 11, 25, 0.85)',
        backdropFilter: 'blur(12px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px'
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '780px',
          background: 'linear-gradient(180deg, rgba(16, 24, 48, 0.95) 0%, rgba(10, 16, 32, 0.98) 100%)',
          border: '1px solid rgba(0, 240, 255, 0.3)',
          borderRadius: '16px',
          boxShadow: '0 20px 60px rgba(0, 0, 0, 0.8), 0 0 40px rgba(0, 240, 255, 0.15)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'rgba(0, 0, 0, 0.3)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'rgba(0, 240, 255, 0.15)',
                border: '1px solid var(--cyan-core)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <UploadCloud size={18} color="var(--cyan-core)" />
            </div>
            <div>
              <div style={{ fontSize: '14px', fontWeight: '700', color: '#fff', letterSpacing: '0.5px' }}>
                Upload Custom Satellite GeoTIFF Pair
              </div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                Ingest real bi-temporal Sentinel-2 / Landsat rasters for deep Siamese U-Net change detection
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted)',
              cursor: 'pointer',
              padding: '4px',
              borderRadius: '6px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Body */}
        <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
            
            {/* Image A: Baseline Pre-Acquisition */}
            <div
              style={{
                background: 'rgba(255, 255, 255, 0.03)',
                border: uploadedA ? '1px solid rgba(16, 185, 129, 0.4)' : '1px dashed rgba(0, 240, 255, 0.4)',
                borderRadius: '12px',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                position: 'relative'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '12px', fontWeight: '700', color: 'var(--cyan-core)' }}>
                  Image A: Baseline (T1 Pre-Change)
                </span>
                {uploadedA && (
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10px', color: '#10b981', fontWeight: '600' }}>
                    <CheckCircle2 size={12} /> Ready
                  </span>
                )}
              </div>

              {!uploadedA ? (
                <label
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '24px 12px',
                    borderRadius: '8px',
                    background: 'rgba(0, 0, 0, 0.2)',
                    cursor: uploadingA ? 'wait' : 'pointer',
                    border: '1px dashed rgba(255, 255, 255, 0.1)',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <input
                    type="file"
                    accept=".tif,.tiff,.geotiff,.png,.jpg"
                    onChange={handleSelectFileA}
                    disabled={uploadingA}
                    style={{ display: 'none' }}
                  />
                  {uploadingA ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                      <Loader2 size={24} color="var(--cyan-core)" className="animate-spin" />
                      <span style={{ fontSize: '11px', color: 'var(--cyan-core)' }}>Parsing GeoTIFF tags...</span>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
                      <UploadCloud size={24} color="var(--cyan-core)" />
                      <span style={{ fontSize: '12px', color: '#fff', fontWeight: '600' }}>Choose Baseline GeoTIFF</span>
                      <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>.tif, .tiff (Sentinel-2, Landsat)</span>
                    </div>
                  )}
                </label>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', background: 'rgba(0, 0, 0, 0.25)', padding: '12px', borderRadius: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <FileText size={16} color="var(--cyan-core)" />
                    <span style={{ fontSize: '11px', fontWeight: '600', color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {uploadedA.filename}
                    </span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', fontSize: '10px', color: 'var(--text-secondary)' }}>
                    <div>CRS: <span style={{ color: '#fff' }}>{uploadedA.crs}</span></div>
                    <div>Size: <span style={{ color: '#fff' }}>{uploadedA.width} × {uploadedA.height}</span></div>
                    <div>Bands: <span style={{ color: '#fff' }}>{uploadedA.band_count} ch</span></div>
                    <div>Bytes: <span style={{ color: '#fff' }}>{formatFileSize(uploadedA.filesize)}</span></div>
                  </div>
                  <label style={{ fontSize: '10px', color: 'var(--cyan-core)', cursor: 'pointer', textDecoration: 'underline', marginTop: '4px' }}>
                    Replace Image A
                    <input type="file" accept=".tif,.tiff,.geotiff,.png,.jpg" onChange={handleSelectFileA} style={{ display: 'none' }} />
                  </label>
                </div>
              )}

              {errorA && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '10px', color: '#ef4444' }}>
                  <AlertCircle size={12} /> {errorA}
                </div>
              )}
            </div>

            {/* Image B: Comparison Post-Acquisition */}
            <div
              style={{
                background: 'rgba(255, 255, 255, 0.03)',
                border: uploadedB ? '1px solid rgba(16, 185, 129, 0.4)' : '1px dashed rgba(245, 158, 11, 0.4)',
                borderRadius: '12px',
                padding: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '12px',
                position: 'relative'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '12px', fontWeight: '700', color: '#f59e0b' }}>
                  Image B: Comparison (T2 Post-Change)
                </span>
                {uploadedB && (
                  <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10px', color: '#10b981', fontWeight: '600' }}>
                    <CheckCircle2 size={12} /> Ready
                  </span>
                )}
              </div>

              {!uploadedB ? (
                <label
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '24px 12px',
                    borderRadius: '8px',
                    background: 'rgba(0, 0, 0, 0.2)',
                    cursor: uploadingB ? 'wait' : 'pointer',
                    border: '1px dashed rgba(255, 255, 255, 0.1)',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <input
                    type="file"
                    accept=".tif,.tiff,.geotiff,.png,.jpg"
                    onChange={handleSelectFileB}
                    disabled={uploadingB}
                    style={{ display: 'none' }}
                  />
                  {uploadingB ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                      <Loader2 size={24} color="#f59e0b" className="animate-spin" />
                      <span style={{ fontSize: '11px', color: '#f59e0b' }}>Parsing GeoTIFF tags...</span>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
                      <UploadCloud size={24} color="#f59e0b" />
                      <span style={{ fontSize: '12px', color: '#fff', fontWeight: '600' }}>Choose Comparison GeoTIFF</span>
                      <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>.tif, .tiff (Post-expansion)</span>
                    </div>
                  )}
                </label>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', background: 'rgba(0, 0, 0, 0.25)', padding: '12px', borderRadius: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <FileText size={16} color="#f59e0b" />
                    <span style={{ fontSize: '11px', fontWeight: '600', color: '#fff', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {uploadedB.filename}
                    </span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', fontSize: '10px', color: 'var(--text-secondary)' }}>
                    <div>CRS: <span style={{ color: '#fff' }}>{uploadedB.crs}</span></div>
                    <div>Size: <span style={{ color: '#fff' }}>{uploadedB.width} × {uploadedB.height}</span></div>
                    <div>Bands: <span style={{ color: '#fff' }}>{uploadedB.band_count} ch</span></div>
                    <div>Bytes: <span style={{ color: '#fff' }}>{formatFileSize(uploadedB.filesize)}</span></div>
                  </div>
                  <label style={{ fontSize: '10px', color: '#f59e0b', cursor: 'pointer', textDecoration: 'underline', marginTop: '4px' }}>
                    Replace Image B
                    <input type="file" accept=".tif,.tiff,.geotiff,.png,.jpg" onChange={handleSelectFileB} style={{ display: 'none' }} />
                  </label>
                </div>
              )}

              {errorB && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '10px', color: '#ef4444' }}>
                  <AlertCircle size={12} /> {errorB}
                </div>
              )}
            </div>

          </div>

          {/* Instructions note */}
          <div
            style={{
              padding: '10px 14px',
              borderRadius: '8px',
              background: 'rgba(0, 240, 255, 0.05)',
              border: '1px solid rgba(0, 240, 255, 0.15)',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              fontSize: '11px',
              color: 'var(--text-secondary)'
            }}
          >
            <Sparkles size={16} color="var(--cyan-core)" style={{ flexShrink: 0 }} />
            <span>
              Once uploaded, SatQuery AI will automatically co-register both rasters on the fly, align resolution & CRS, and feed both into the deep Siamese U-Net + VLM reasoning engine.
            </span>
          </div>
        </div>

        {/* Footer Actions */}
        <div
          style={{
            padding: '14px 20px',
            borderTop: '1px solid rgba(255, 255, 255, 0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: 'rgba(0, 0, 0, 0.2)'
          }}
        >
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              borderRadius: '8px',
              padding: '8px 16px',
              color: 'var(--text-muted)',
              fontSize: '12px',
              cursor: 'pointer'
            }}
          >
            Cancel
          </button>

          <button
            onClick={handleApplyPair}
            disabled={!uploadedA || !uploadedB}
            style={{
              background: (!uploadedA || !uploadedB)
                ? 'rgba(255, 255, 255, 0.1)'
                : 'linear-gradient(135deg, #00f0ff 0%, #3b82f6 100%)',
              border: 'none',
              borderRadius: '8px',
              padding: '8px 20px',
              color: (!uploadedA || !uploadedB) ? 'rgba(255, 255, 255, 0.4)' : '#000',
              fontWeight: '700',
              fontSize: '12px',
              cursor: (!uploadedA || !uploadedB) ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              boxShadow: (!uploadedA || !uploadedB) ? 'none' : '0 0 20px rgba(0, 240, 255, 0.4)'
            }}
          >
            <GitCompare size={14} />
            <span>Set as Active Bi-Temporal Pair & Analyze</span>
          </button>
        </div>
      </div>
    </div>
  );
}
