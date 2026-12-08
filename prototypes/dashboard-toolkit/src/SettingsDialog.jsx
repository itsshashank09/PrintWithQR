import { useState } from 'react';
import { Dialog } from './Dialog.jsx';
import { Icon } from './Icons.jsx';
import { PrimaryButton } from './PrimaryButton.jsx';
export function SettingsDialog({ settings, onSave, onClose, demo }) {
  const [draft, setDraft] = useState(settings);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  return <Dialog title="Settings" onClose={onClose}><form onSubmit={async event => { event.preventDefault(); if (!draft.displayName.trim()) return; setSaving(true); try { await onSave({ ...draft, displayName: draft.displayName.trim() }); setSaving(false); } catch { setError('Settings could not be saved. Please try again.'); setSaving(false); } }}>
    {demo && <p className="dialog-note">Preview preferences apply to this page only.</p>}
    <label className="field">Display name<input autoComplete="off" value={draft.displayName} maxLength={60} required onChange={e => setDraft({ ...draft, displayName: e.target.value })} /></label>
    {[['compact', 'Compact tool cards', 'Fit more tools into your workspace.'], ['notifications', 'Completion notifications', 'Show a confirmation when a task finishes.']].map(([key, label, detail]) => <label className="toggle-row" key={key}><span><strong>{label}</strong><small>{detail}</small></span><input type="checkbox" role="switch" checked={draft[key]} onChange={e => setDraft({ ...draft, [key]: e.target.checked })} /><span className="toggle-track" aria-hidden="true" /></label>)}
    {error && <p role="alert" className="error-message">{error}</p>}
    <div className="dialog-actions"><PrimaryButton type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}<Icon name="check" size={20} /></PrimaryButton></div>
  </form></Dialog>;
}
