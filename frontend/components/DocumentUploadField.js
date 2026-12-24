'use client';

import { useRef } from 'react';
import { useToast } from '@/components/Toast';
import { IcTrash, IcUpload } from '@/components/Icons';

const MAX_FILES = 10;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const ACCEPTED_TYPES = '.pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png';

export default function DocumentUploadField({ documents, onChange, disabled = false, label = 'Supporting documents' }) {
  const inputRef = useRef(null);
  const toast = useToast();

  const addFiles = (event) => {
    const files = Array.from(event.currentTarget.files || []);
    event.currentTarget.value = '';
    if (!files.length) return;
    if (documents.length + files.length > MAX_FILES) {
      toast(`You can attach up to ${MAX_FILES} documents.`, 'err');
      return;
    }
    const oversized = files.find((file) => file.size > MAX_FILE_SIZE);
    if (oversized) {
      toast(`${oversized.name} exceeds the 10 MB per-file limit.`, 'err');
      return;
    }
    onChange([...documents, ...files.map((file) => ({ file, name: file.name }))]);
  };

  const updateName = (index, name) => {
    onChange(documents.map((document, i) => (i === index ? { ...document, name } : document)));
  };

  const remove = (index) => onChange(documents.filter((_, i) => i !== index));

  return (
    <div className="document-upload">
      <div className="flex-between" style={{ gap: 12, flexWrap: 'wrap' }}>
        <div>
          <b>{label}</b>
          <div className="hint">Optional · up to 10 files, 10 MB each. Add a name for every document.</div>
        </div>
        <input ref={inputRef} type="file" multiple accept={ACCEPTED_TYPES} disabled={disabled}
          aria-label={`Choose ${label.toLowerCase()}`} onChange={addFiles} style={{ display: 'none' }} />
        <button type="button" className="btn sm icon-action" disabled={disabled} aria-label="Attach documents"
          title="Attach documents" onClick={() => inputRef.current?.click()}><IcUpload /></button>
      </div>
      {documents.length > 0 && (
        <div className="document-upload-list">
          {documents.map((document, index) => (
            <div className="document-upload-row" key={`${document.file.name}-${document.file.lastModified}-${index}`}>
              <span className="document-upload-filename" title={document.file.name}>{document.file.name}</span>
              <input className="input sm" required maxLength={150} value={document.name}
                aria-label={`Document name for ${document.file.name}`} placeholder="Document name"
                onChange={(event) => updateName(index, event.target.value)} disabled={disabled} />
              <button type="button" className="btn xs danger icon-action" disabled={disabled}
                aria-label={`Remove ${document.file.name}`} title="Remove document" onClick={() => remove(index)}><IcTrash /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
