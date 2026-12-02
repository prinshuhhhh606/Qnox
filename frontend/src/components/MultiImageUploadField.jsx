import React, { useState, useRef } from 'react';
import { Upload, Link as LinkIcon, X, Loader2 } from 'lucide-react';
import { uploadImageFile } from '../services/api';
import { resolveMediaUrl } from '../utils/mediaUrl';
import './ImageUploadField.css';

export const parseImageUrlList = (raw) => {
  if (Array.isArray(raw)) return raw.map((s) => String(s).trim()).filter(Boolean);
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(/,(?=\s*(?:https?:\/\/|\/|data:))/i)
    .map((s) => s.trim())
    .filter(Boolean);
};

const readAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

export default function MultiImageUploadField({
  label = 'GALLERY IMAGES',
  value = '',
  onChange,
  placeholder = 'https://example.com/photo1.jpg, https://example.com/photo2.jpg',
}) {
  const [mode, setMode] = useState('upload');
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef(null);

  const items = parseImageUrlList(value);

  const uploadSingleOrFallback = async (file) => {
    try {
      const res = await uploadImageFile(file);
      if (res && res.url) return res.url;
    } catch (err) {
      console.warn('[QNOX MultiUpload] Fallback to local data URL:', err.message);
    }
    return readAsDataUrl(file);
  };

  const handleFiles = async (fileList) => {
    const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) {
      alert('Please select image files (JPEG, PNG, WebP).');
      return;
    }
    setUploading(true);
    try {
      const uploaded = await Promise.all(files.map(uploadSingleOrFallback));
      const merged = [...items, ...uploaded.filter(Boolean)];
      onChange(merged.join(', '));
    } finally {
      setUploading(false);
    }
  };

  const removeAt = (idx) => {
    const next = items.filter((_, i) => i !== idx);
    onChange(next.join(', '));
  };

  return (
    <div className="qnox-image-upload-wrapper">
      <div className="qnox-image-upload-label">
        <span>{label}</span>
        <div className="qnox-upload-mode-toggle">
          <button
            type="button"
            className={`qnox-upload-mode-btn ${mode === 'upload' ? 'active' : ''}`}
            onClick={() => setMode('upload')}
          >
            Upload Images
          </button>
          <span className="text-neutral-600">&bull;</span>
          <button
            type="button"
            className={`qnox-upload-mode-btn ${mode === 'url' ? 'active' : ''}`}
            onClick={() => setMode('url')}
          >
            Edit URLs
          </button>
        </div>
      </div>

      {mode === 'upload' ? (
        <div>
          <input
            type="file"
            multiple
            ref={fileInputRef}
            onChange={(e) => {
              handleFiles(e.target.files);
              e.target.value = '';
            }}
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
          />
          <div
            onClick={() => fileInputRef.current && fileInputRef.current.click()}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handleFiles(e.dataTransfer.files);
            }}
            className={`qnox-upload-dropzone ${dragOver ? 'dragging' : ''}`}
          >
            {uploading ? (
              <div className="flex items-center space-x-2 text-xs text-[#c5a880]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span className="tracking-widest uppercase font-semibold">UPLOADING IMAGES...</span>
              </div>
            ) : (
              <>
                <Upload className="w-5 h-5 text-[#c5a880]" />
                <div className="text-xs text-neutral-300 font-medium">
                  Click or Drag &amp; Drop One or More Images
                </div>
                <div className="text-[10px] text-neutral-500 uppercase tracking-wider">
                  JPEG, PNG, WebP (Max 5MB each)
                </div>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="relative">
          <textarea
            rows={2}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="qnox-modal-form-input pl-9"
          />
          <LinkIcon className="w-3.5 h-3.5 text-neutral-500 absolute left-3 top-3 pointer-events-none" />
        </div>
      )}

      {items.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 mt-2">
          {items.map((src, idx) => (
            <div key={`${idx}-${src.slice(0, 24)}`} className="relative group bg-[#121212] border border-neutral-800 h-16 overflow-hidden">
              <img
                src={resolveMediaUrl(src)}
                alt={`Gallery ${idx + 1}`}
                className="w-full h-full object-cover"
                onError={(e) => { e.currentTarget.style.display = 'none'; }}
              />
              <button
                type="button"
                onClick={() => removeAt(idx)}
                className="absolute top-1 right-1 bg-black/80 text-neutral-300 hover:text-rose-400 p-0.5 rounded transition-colors"
                title="Remove image"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
