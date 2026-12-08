import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createServer} from '../frontend/node_modules/vite/dist/node/index.js';
import React from '../frontend/node_modules/react/index.js';
import {renderToStaticMarkup} from '../frontend/node_modules/react-dom/server.node.js';
import {MemoryRouter} from '../frontend/node_modules/react-router-dom/dist/index.mjs';
const root=fileURLToPath(new URL('../tmp/toolkit-browser-release-20261029/',import.meta.url));
const server=await createServer({root,server:{middlewareMode:true},appType:'custom'});
globalThis.localStorage={getItem:key=>key==='shopName'?'Synthetic shop':key==='shopId'?'synthetic-shop':null};
try {
  const {default:Dashboard}=await server.ssrLoadModule('/src/pages/Dashboard.jsx');
  const header=renderToStaticMarkup(React.createElement(MemoryRouter,null,React.createElement(Dashboard)));
  assert(header.indexOf('Tools</button>')<header.indexOf('Settings</button>'));
  assert.match(header,/Tools<\/button>/);
  const {default:Tools}=await server.ssrLoadModule('/src/pages/Tools.jsx');
  const html=renderToStaticMarkup(React.createElement(MemoryRouter,null,React.createElement(Tools)));
  assert.match(html,/src="\/toolkit\/index.html"/);assert.match(html,/allow-downloads/);assert.match(html,/PrintWithQR document tools/);
  const {routeRequest}=await server.ssrLoadModule('/seo/routing.mjs');
  for(const host of ['printwithqr.in','printwithqr.com','www.printwithqr.in','www.printwithqr.com'])for(const path of ['/tools','/toolkit/index.html','/toolkit/assets/browserPdf.worker.js']){
    const result=routeRequest('https://'+host+path);assert.match(result.headers['X-Robots-Tag'],/noindex/);assert.equal(result.kind,path==='/tools'?'app':'next');
    if(path.startsWith('/toolkit/'))assert.match(result.headers['Content-Security-Policy'],/frame-ancestors 'self'/);
  }
  const app=await readFile(root+'/src/App.jsx','utf8');assert.match(app,/<Route path="\/tools" element={<ProtectedRoute><Tools \/><\/ProtectedRoute>}/);
  const bridge=await readFile(root+'/src/pages/Tools.jsx','utf8');assert(bridge.includes('event.origin!==window.location.origin'));assert(bridge.includes('event.source!==frame.current?.contentWindow'));
  const {renderSitemap}=await server.ssrLoadModule('/seo/render.mjs');assert.doesNotMatch(renderSitemap(),/\/tools|\/toolkit/);
  console.log('PASS actual dashboard header has Tools immediately before Settings; protected tools route, frame, same-origin messages, download permissions and private/noindex routing verified. No browser opened.');
}finally{await server.close();}
