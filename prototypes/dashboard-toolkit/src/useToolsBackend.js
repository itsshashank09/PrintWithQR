import { useEffect, useState } from 'react';
import { connectTools, executeTool, downloadToolResult, deleteToolResult } from './toolsClient.js';
export function useToolsBackend() {
  const [connection, setConnection] = useState({ tools: {}, error: 'Connecting to local processing…' });
  useEffect(() => {
    const controller = new AbortController();
    connectTools(controller.signal).then(result => setConnection({ tools: result.tools, error: '' })).catch(error => { if (!controller.signal.aborted) setConnection({ tools: {}, error: 'The local processing service is not running. Start it before processing files.' }); });
    return () => controller.abort();
  }, []);
  return { ...connection, execute: executeTool, download: downloadToolResult, remove: deleteToolResult };
}
