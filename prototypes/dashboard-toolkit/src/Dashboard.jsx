import { useEffect, useRef, useState } from 'react';
import { Icon, IconTile } from './Icons.jsx';
import { Dialog } from './Dialog.jsx';
import { ToolDialog } from './ToolDialog.jsx';
import { SettingsDialog } from './SettingsDialog.jsx';
import { toolGroups, defaultQuickActionIds, shortLabels, deferredTools } from './catalog.js';
import { formatBytes, relativeTime } from './format.js';
import ThemeToggle from './ThemeToggle.jsx';
import { PrimaryButton } from './PrimaryButton.jsx';
import { dashboardMetrics } from './metrics.js';
import { ProjectHeader } from './ProjectHeader.jsx';

function ToolButton({ tool, onSelect, quick = false, unavailable = false }) {
  return <button className={quick ? 'quick-tool' : 'tool-button'} onClick={() => onSelect(tool)} title={tool.label.replace('\n', ' ')}>
    <IconTile name={tool.icon} tone={tool.tone} /><span className="tool-button-copy"><span>{quick ? shortLabels[tool.id] || tool.label : tool.label}</span>{unavailable && <small className="coming-soon-badge">Coming soon!!</small>}</span>
  </button>;
}

// A display model and callbacks are the only integration boundary. No API or auth is bundled.
export function Dashboard({ data = {}, groups = toolGroups, quickActionIds = defaultQuickActionIds, demo = false, capabilities = {}, connectionError, onExecute, onSettingsChange, onSettings, onLogout, onDashboard, onFileAction, previewLoader }) {
  const [settings, setSettings] = useState(data.settings || { displayName: data.user?.displayName || '', compact: false, notifications: true });
  const [addedFiles, setAddedFiles] = useState([]);
  const [removedIds, setRemovedIds] = useState([]);
  const [fileActionBusy, setFileActionBusy] = useState(false);
  const [dialog, setDialog] = useState(null);
  const [filter, setFilter] = useState('');
  const [notice, setNotice] = useState('');
  const noticeTimer = useRef(null);
  const tools = groups.flatMap(group => group.tools);
  const remoteFiles = (data.recentFiles || []).filter(file => !removedIds.includes(file.id));
  const localFiles = addedFiles.filter(file => !remoteFiles.some(remote => remote.id === file.id));
  const files = [...localFiles, ...remoteFiles];
  useEffect(() => { setSettings(data.settings || { displayName: data.user?.displayName || '', compact: false, notifications: true }); }, [data.settings, data.user?.displayName]);
  useEffect(() => () => clearTimeout(noticeTimer.current), []);
  const notify = message => { clearTimeout(noticeTimer.current); setNotice(message); noticeTimer.current = setTimeout(() => setNotice(''), 4500); };
  const openTool = tool => setDialog({ type: 'tool', tool });
  const handleFileAction = async (action, file) => {
    if (fileActionBusy) return;
    setFileActionBusy(true);
    try {
      await onFileAction?.(action, file);
      if (action === 'delete') {
        setRemovedIds(previous => [...previous, file.id]);
        setAddedFiles(previous => previous.filter(item => item.id !== file.id));
        setDialog(null); notify('Result deleted.');
      }
    } catch (error) { notify(error.message || 'The file action could not finish. Please try again.'); }
    finally { setFileActionBusy(false); }
  };
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(timer); }, []);
  const summary = dashboardMetrics({ files, tools, summary: data.summary, now, localFiles });
  const stats = [
    { value: summary.totalTools, label: 'Total Tools', detail: 'All-in-one document toolkit', icon: 'grid', tone: 'blue' },
    { value: summary.popularToday, label: 'Popular Today', detail: summary.popularTool, icon: 'fire', tone: 'red' },
    { value: summary.recentFileCount, label: 'Recent Files', detail: 'Processed in last 24 hours', icon: 'file', tone: 'blue' },
    { value: '100%', label: 'Secure Processing', detail: 'Private document workspace', icon: 'shield', tone: 'green' },
  ];
  const fileRows = (items, full = false) => <div className="table-scroll"><table className="files-table"><thead><tr><th>Name</th><th>Tool Used</th><th>Size</th><th>Processed</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{items.map(file => <tr key={file.id}><td><div className="file-name"><IconTile name={file.icon || 'file'} tone={file.tone || 'blue'} size={14} /><span title={file.name}>{file.name}</span></div></td><td>{file.toolLabel}</td><td>{formatBytes(file.bytes)}</td><td>{relativeTime(file.processedAt, now)}</td><td><span className={`status ${file.status === 'Demo complete' ? 'demo-status' : ''}`}>{file.status}</span></td><td><button className="file-menu icon-button" aria-label={`Options for ${file.name}`} onClick={() => setDialog({ type: 'file', file, fromFull: full })}><Icon name="more" size={20} /></button></td></tr>)}</tbody></table>{items.length === 0 && <p className="empty-state">No files yet. Choose a tool to get started.</p>}</div>;
  return <div className={`dashboard-shell ${settings.compact ? 'compact' : ''}`}>
    <ProjectHeader brand={data.brand || 'PrintWithQR'} shopName={settings.displayName} onSettings={() => onSettings ? onSettings() : setDialog({ type: 'settings' })} onLogout={() => setDialog({ type: 'logout' })} />
    <main>
      <section className="hero panel" aria-labelledby="hero-title"><IconTile name="printer" className="hero-logo" size={63} /><div className="hero-copy"><h1 id="hero-title">{data.brand || 'PrintWithQR'}</h1><p>Quick access to essential file conversion, editing, security, and optimization tools.</p></div><img className="hero-art" src={`${import.meta.env?.BASE_URL || '/'}assets/document-tools-hero.png`} alt="" width="450" height="150" /><PrimaryButton className="hero-button" onClick={() => onDashboard ? onDashboard() : notify('You’re already in the Printwithqr dashboard preview.')}>Printwithqr dashboard <Icon name="arrow" size={21} /></PrimaryButton></section>
      <section className="stats-grid" aria-label="Workspace overview">{stats.map(stat => <div className="stat-card panel" key={stat.label}><IconTile name={stat.icon} tone={stat.tone} className="stat-icon" size={35} /><strong className="stat-value">{typeof stat.value === 'number' ? stat.value.toLocaleString('en-IN') : stat.value ?? '—'}</strong><div className="stat-copy"><span>{stat.label}</span><small>{stat.detail}</small></div></div>)}</section>
      <section className="quick-panel panel" aria-labelledby="quick-title"><div className="section-heading"><IconTile name="bolt" size={31} /><div><h2 id="quick-title">Quick Actions</h2><p>Common tools for everyday use.</p></div><button className="text-button" onClick={() => { setFilter(''); setDialog({ type: 'tools' }); }}>View all tools <Icon name="arrow" size={17} /></button></div><div className="quick-grid">{quickActionIds.map(id => tools.find(tool => tool.id === id)).filter(Boolean).map(tool => <ToolButton quick key={tool.id} tool={tool} unavailable={deferredTools.has(tool.id) || (!demo && capabilities[tool.id]?.available === false)} onSelect={openTool} />)}</div></section>
      <div className="tools-grid" id="tools">{groups.map(group => <section className={`tool-group panel group-${group.id}`} key={group.id} aria-labelledby={`group-${group.id}`}><div className="group-heading"><IconTile name={group.icon} className="group-icon" /><div><h2 id={`group-${group.id}`}>{group.title}</h2><p>{group.description}</p></div></div><div className="tool-list">{group.tools.map(tool => <ToolButton key={tool.id} tool={tool} unavailable={deferredTools.has(tool.id) || (!demo && capabilities[tool.id]?.available === false)} onSelect={openTool} />)}</div></section>)}</div>
      <div className="bottom-grid"><section className="recent-panel panel" aria-labelledby="recent-title"><div className="section-heading"><IconTile name="clock" size={25} /><h2 id="recent-title">Recent Files</h2><button className="text-button" onClick={() => { setFilter(''); setDialog({ type: 'files' }); }}>View all <Icon name="arrow" size={17} /></button></div>{fileRows(files.slice(0, 3))}</section></div>
    </main>
    <ThemeToggle />
    {notice && <div className="toast" role="status"><Icon name="check" size={21} /><span>{notice}</span><button className="icon-button" aria-label="Dismiss notification" onClick={() => setNotice('')}><Icon name="close" size={17} /></button></div>}
    {dialog?.type === 'tool' && <ToolDialog key={dialog.tool.id} tool={dialog.tool} demo={demo} engine={deferredTools.has(dialog.tool.id) ? { available: false } : capabilities[dialog.tool.id]} previewLoader={previewLoader} connectionError={connectionError} onExecute={onExecute} onDownload={(file, index) => onFileAction?.('download', file, index)} onClose={() => setDialog(null)} onComplete={file => { setNow(Date.now()); setAddedFiles(previous => [file, ...previous]); if (settings.notifications) notify(demo ? 'Demo result added to Recent Files.' : 'Your file is ready.'); }} />}
    {dialog?.type === 'settings' && <SettingsDialog settings={settings} demo={demo} onClose={() => setDialog(null)} onSave={async value => { await onSettingsChange?.(value); setSettings(value); notify('Preferences updated.'); }} />}
    {dialog?.type === 'logout' && <Dialog title="Leave this workspace?" onClose={() => setDialog(null)}><p className="dialog-note">{demo ? 'This is a preview, so no real account will be signed out.' : 'Are you sure you want to log out?'}</p><div className="dialog-actions"><button className="secondary-button" onClick={() => setDialog(null)}>Stay here</button><button className="logout-button" onClick={async () => { try { await onLogout?.(); setDialog(null); notify(demo ? 'Demo logout complete. You can keep exploring.' : 'Signed out.'); } catch { notify('Could not sign out. Please try again.'); } }}><Icon name="logout" size={20} />{demo ? 'Preview logout' : 'Logout'}</button></div></Dialog>}
    {dialog?.type === 'files' && <Dialog title="Recent Files" wide onClose={() => setDialog(null)}><label className="search-field"><Icon name="search" size={21} /><input autoFocus aria-label="Search recent files" placeholder="Search files or tools…" value={filter} onChange={e => setFilter(e.target.value)} /></label>{fileRows(files.filter(file => `${file.name} ${file.toolLabel}`.toLowerCase().includes(filter.toLowerCase())), true)}</Dialog>}
    {dialog?.type === 'tools' && <Dialog title="All tools" wide onClose={() => setDialog(null)}><label className="search-field"><Icon name="search" size={21} /><input autoFocus aria-label="Search tools" placeholder="Find a tool…" value={filter} onChange={e => setFilter(e.target.value)} /></label><div className="all-tools-grid">{tools.filter(tool => tool.label.toLowerCase().includes(filter.toLowerCase())).map(tool => <ToolButton key={tool.id} tool={tool} unavailable={deferredTools.has(tool.id) || (!demo && capabilities[tool.id]?.available === false)} onSelect={openTool} />)}</div>{!tools.some(tool => tool.label.toLowerCase().includes(filter.toLowerCase())) && <p className="empty-state">No matching tools.</p>}</Dialog>}
    {dialog?.type === 'file' && <Dialog title="File details" onClose={() => setDialog(dialog.fromFull ? { type: 'files' } : null)}><div className="file-detail-title"><IconTile name={dialog.file.icon} tone={dialog.file.tone} /><h3>{dialog.file.name}</h3></div><dl className="file-details"><dt>Tool used</dt><dd>{dialog.file.toolLabel}</dd><dt>Size</dt><dd>{formatBytes(dialog.file.bytes)}</dd><dt>Processed</dt><dd>{relativeTime(dialog.file.processedAt, now)}</dd><dt>Status</dt><dd><span className="status">{dialog.file.status}</span></dd></dl>{demo && <p className="dialog-note">Sample record. No processed document is stored in this preview.</p>}{!demo && dialog.file.expiresAt && <p className="dialog-note">Results are deleted one hour after submission. You can delete this result sooner.</p>}<div className="dialog-actions"><button className="secondary-button" disabled={fileActionBusy} onClick={() => { const tool = tools.find(item => item.id === dialog.file.toolId); if (tool) openTool(tool); }}>Use this tool again</button>{!demo && onFileAction && <><button className="logout-button" disabled={fileActionBusy} onClick={() => handleFileAction('delete', dialog.file)}>Delete result</button><PrimaryButton disabled={fileActionBusy} onClick={() => handleFileAction('download', dialog.file)}><Icon name="download" size={20} />Download</PrimaryButton></>}</div></Dialog>}
  </div>;
}
