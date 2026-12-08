import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../supabaseClient';

export default function Tools() {
  const frame=useRef(null);
  const navigate=useNavigate();
  useEffect(()=>{
    const receive=async event=>{
      if(event.origin!==window.location.origin || event.source!==frame.current?.contentWindow || event.data?.channel!=='pwqr-tools')return;
      if(event.data.action==='dashboard')navigate('/dashboard');
      if(event.data.action==='settings')navigate('/profile');
      if(event.data.action==='logout') {
        const {error}=await supabase.auth.signOut();
        event.source.postMessage({channel:'pwqr-tools-host',id:event.data.id,error:error?'Could not sign out. Please try again.':undefined},window.location.origin);
        if(!error){for(const key of ['shopId','shopName','isAdmin'])localStorage.removeItem(key);navigate('/login',{replace:true});}
      }
    };
    window.addEventListener('message',receive);
    return ()=>window.removeEventListener('message',receive);
  },[navigate]);
  return <iframe ref={frame} src="/toolkit/index.html" title="PrintWithQR document tools" style={{display:'block',width:'100%',height:'100dvh',border:0}} referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-downloads allow-modals" />;
}
