import { useState } from 'react';
import { Dashboard } from './Dashboard.jsx';
import { createDashboardData } from './dashboardData.js';
import { useToolsBackend } from './useToolsBackend.js';
import { browserCapabilities, executeBrowserTool, downloadBrowserResult, deleteBrowserResult } from './browserToolsClient.js';
function requestHost(action) {
  if(window.parent===window)return Promise.reject(new Error('Open tools from your dashboard.'));
  if(action!=='logout'){window.parent.postMessage({channel:'pwqr-tools',action},window.location.origin);return Promise.resolve();}
  return new Promise((resolve,reject)=>{
    const id=crypto.randomUUID();
    const finish=(error)=>{clearTimeout(timer);window.removeEventListener('message',receive);error?reject(new Error(error)):resolve();};
    const receive=event=>{if(event.origin===window.location.origin&&event.source===window.parent&&event.data?.channel==='pwqr-tools-host'&&event.data.id===id)finish(event.data.error);};
    const timer=setTimeout(()=>finish('Sign-out did not finish. Try again.'),10000);
    window.addEventListener('message',receive);
    window.parent.postMessage({channel:'pwqr-tools',action,id},window.location.origin);
  });
}
function BrowserWorkspace() {
  const embedded=window.parent!==window;
  const [data]=useState(()=>{const data=createDashboardData();let name='';try{name=localStorage.getItem('shopName')||'';}catch{}return {...data,user:{displayName:name}};});
  if(!embedded)return <main className="neo-container"><h1>PrintWithQR Tools</h1><p>Open this workspace from your dashboard.</p><a className="neo-btn" href="/dashboard">Open dashboard</a></main>;
  return <Dashboard data={data} demo={false} capabilities={browserCapabilities} onExecute={executeBrowserTool} onSettings={()=>requestHost('settings')} onDashboard={()=>requestHost('dashboard')} onLogout={()=>requestHost('logout')} onFileAction={(action,file,index)=>action==='delete'?deleteBrowserResult(file):downloadBrowserResult(file,index)} />;
}
function LocalWorkspace() {
  const [data] = useState(createDashboardData);
  const backend = useToolsBackend();
  return <Dashboard data={data} demo={false} capabilities={backend.tools} connectionError={backend.error} onExecute={backend.execute} onFileAction={(action, file, index) => action === 'delete' ? backend.remove(file) : backend.download(file, index)} />;
}
export function App() { return import.meta.env?.MODE === 'browser' ? <BrowserWorkspace /> : <LocalWorkspace />; }
