'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { FileCategory } from '@/lib/types';
import { Button, Chip, Field, Icon, Input, Modal, Notice } from './admin/ui';

const CATEGORIES: FileCategory[] = ['Paperwork', 'Invoice', 'Receipt', 'Bank Info', 'Other'];

export default function UploadFileModal() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<FileCategory>('Paperwork');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);

  function reset() {
    setFile(null);
    setName('');
    setCategory('Paperwork');
    setError('');
  }

  function pickFile(f: File | null) {
    setFile(f);
    if (f && !name) {
      // Default the name to the filename without its extension.
      setName(f.name.replace(/\.[^.]+$/, ''));
    }
  }

  async function submit() {
    setError('');
    if (!file) {
      setError('Choose a file first.');
      return;
    }
    if (!name.trim()) {
      setError('Give it a name.');
      return;
    }
    setUploading(true);
    const form = new FormData();
    form.append('file', file);
    form.append('name', name.trim());
    form.append('category', category);

    const res = await fetch('/api/files', { method: 'POST', body: form });
    setUploading(false);

    if (res.ok) {
      reset();
      setOpen(false);
      router.refresh();
    } else {
      const data = await res.json().catch(() => ({}));
      setError(data.error ?? 'Could not upload that file.');
    }
  }

  function close() {
    reset();
    setOpen(false);
  }

  return (
    <>
      <Button variant="primary" icon="upload" onClick={() => setOpen(true)}>
        Upload File
      </Button>

      {open && (
        <Modal
          onClose={close}
          title="Upload File"
          sub="PDF or image, stored privately"
          icon="upload"
          size="md"
          footer={
            <>
              <Button variant="secondary" onClick={close} className="flex-1">
                Cancel
              </Button>
              <Button variant="primary" onClick={submit} disabled={uploading} className="flex-1">
                {uploading ? 'Uploading...' : 'Upload'}
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-white/50">File (PDF or image)</span>
              <label
                className={`relative flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed px-4 py-6 text-center cursor-pointer transition-colors ${
                  file
                    ? 'border-jdgreen/40 bg-jdgreen/[0.06]'
                    : 'border-white/15 bg-black/20 hover:border-white/30 hover:bg-white/[0.03]'
                }`}
              >
                <span
                  className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                    file ? 'bg-jdgreen/15 text-[#3ddc97]' : 'bg-white/[0.06] text-white/60'
                  }`}
                >
                  <Icon name={file ? 'checkCircle' : 'upload'} size={18} />
                </span>
                {file ? (
                  <>
                    <span className="text-sm font-medium break-all max-w-full">{file.name}</span>
                    <span className="text-xs text-white/45">Tap to choose a different file</span>
                  </>
                ) : (
                  <>
                    <span className="text-sm font-medium">Choose a file</span>
                    <span className="text-xs text-white/45">PDF or image</span>
                  </>
                )}
                <input
                  type="file"
                  accept="application/pdf,image/*"
                  onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
              </label>
            </div>

            <Field label="Name">
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Operating Agreement" />
            </Field>

            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-white/50">Type</span>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((c) => (
                  <Chip key={c} active={category === c} onClick={() => setCategory(c)}>
                    {c}
                  </Chip>
                ))}
              </div>
            </div>

            {error && (
              <Notice tone="red" icon="alert">
                {error}
              </Notice>
            )}
          </div>
        </Modal>
      )}
    </>
  );
}
