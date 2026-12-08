import Printer from './project-icons/printer.js';
import Settings from './project-icons/settings.js';
import LogOut from './project-icons/log-out.js';

// Same header structure, dimensions, icon artwork and action classes as production.
export function ProjectHeader({ brand = 'PrintWithQR', shopName, onSettings, onLogout }) {
  return <header className="neo-header project-header">
    <div className="logo-container" style={{ alignItems: 'flex-start' }}>
      <Printer size={46} className="neo-upload-icon" style={{ animation: 'none', marginTop: '6px' }} aria-hidden="true" />
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
        <span style={{ fontSize: '2.2rem', fontWeight: 900, color: 'var(--accent-color)', letterSpacing: '-0.5px', lineHeight: 1, marginBottom: '4px' }}>{brand}</span>
        <span className="logo-text" style={{ lineHeight: 1, color: 'var(--text-secondary)' }}>{shopName || 'Shop name'}</span>
      </div>
    </div>
    <div style={{ display: 'flex', gap: '15px' }} role="group" aria-label="Account actions">
      <button className="neo-btn" onClick={onSettings}><Settings size={18} aria-hidden="true" />Settings</button>
      <button className="neo-btn neo-btn-danger" onClick={onLogout}><LogOut size={18} aria-hidden="true" />Logout</button>
    </div>
  </header>;
}
