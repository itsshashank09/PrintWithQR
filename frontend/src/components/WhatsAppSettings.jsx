import React, { useEffect, useRef, useState } from 'react';
import { MessageCircle } from 'lucide-react';
import { platform } from '../utils/platform';
import { SkeuomorphicToggle } from './SkeuomorphicToggle';

export default function WhatsAppSettings({shopId}) {
  const [state,setState]=useState({enabled:false,ready:false}), [loading,setLoading]=useState(true), [busy,setBusy]=useState(false), [error,setError]=useState('');
  const saving=useRef(false);
  useEffect(()=>{
    let active=true; setLoading(true);setError('');
    platform('whatsapp_settings',{shopId},true,'GET').then(value=>{if(active)setState(value);}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});
    return ()=>{active=false;};
  },[shopId]);
  async function change(enabled) {
    if(saving.current) return;
    saving.current=true;
    setBusy(true);setError('');
    try {setState(await platform('whatsapp_settings',{shopId,enabled}));}
    catch(e) {setError(e.message);}
    finally {saving.current=false;setBusy(false);}
  }
  return <section className="neo-card-inset" style={{padding:'20px',borderRadius:'15px',marginBottom:'25px'}} aria-busy={loading || busy}>
    <h3 style={{display:'flex',alignItems:'center',gap:'8px',marginBottom:'15px',color:'var(--accent-color)'}}><MessageCircle size={20}/>WhatsApp file uploads</h3>
    <SkeuomorphicToggle checked={state.enabled} onChange={change} disabled={loading || busy || !state.ready} label="Enable WhatsApp" description="Your existing QR will offer Website and WhatsApp uploads. Turning this off keeps Website upload as the direct route."/>
    <p style={{color:'var(--text-secondary)',fontSize:'.85rem',marginTop:'14px'}} role="status">{loading?'Checking availability…':busy?'Saving WhatsApp setting…':state.ready?state.enabled?'WhatsApp is enabled for this shop.':'Website upload opens directly.':'Setup pending: the central WhatsApp number and private PDF converter must be connected and tested first.'}</p>
    {error && <p role="alert" className="customer-error">{error}</p>}
  </section>;
}
