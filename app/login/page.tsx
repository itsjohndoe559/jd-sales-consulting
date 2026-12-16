'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { JdMark } from '@/components/Sidebar';
import { Icon, inputCls } from '@/components/admin/ui';

export default function LoginPage() {
  const router = useRouter();
  const [passcode, setPasscode] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode }),
    });
    setLoading(false);
    if (res.ok) {
      router.push('/');
      router.refresh();
    } else {
      setError('Incorrect passcode. Try again.');
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-5 bg-[radial-gradient(ellipse_at_top,rgba(200,32,47,0.10),transparent_55%)]">
      <form onSubmit={submit} className="panel p-7 w-full max-w-sm flex flex-col gap-4">
        <div className="flex flex-col items-center text-center mb-1">
          <JdMark size={52} />
          <div className="text-xl font-semibold tracking-tight mt-4">JD Sales</div>
          <p className="text-sm text-white/45 mt-1">Enter the site passcode to continue.</p>
        </div>
        <label className="relative block">
          <Icon name="lock" size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/35 pointer-events-none" />
          <input
            type="password"
            value={passcode}
            onChange={(e) => setPasscode(e.target.value)}
            className={`${inputCls} pl-10 py-3 tracking-widest`}
            placeholder="Passcode"
            autoFocus
          />
        </label>
        {error && (
          <p className="flex items-center justify-center gap-1.5 text-[#ff6b6b] text-sm text-center">
            <Icon name="alert" size={14} />
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={loading || !passcode}
          className="h-11 bg-jdred text-white rounded-xl font-semibold disabled:opacity-40 hover:brightness-110 transition-all"
        >
          {loading ? 'Checking...' : 'Enter'}
        </button>
      </form>
    </div>
  );
}
