import React, { useState } from 'react';
import { Upload, MessageCircle, Printer, ShieldCheck, ExternalLink } from 'lucide-react';
import { platform } from '../utils/platform';
import { FloatingDotsButton } from './RectangleButtons';

export default function WhatsAppChoice({shop,onWebsite}) {
  const [busy,setBusy]=useState(false), [error,setError]=useState(''), [link,setLink]=useState(null);
  async function connect() {
    setBusy(true);setError('');
    try {setLink(await platform('whatsapp_link',{shopId:shop.id},false));}
    catch(e) {setError(e.message);}
    finally {setBusy(false);}
  }
  return <main className="customer-shell">
    <header className="customer-header"><span className="customer-brand"><Printer size={23}/>PrintWithQR</span><h1>{shop.name}</h1>{shop.address && shop.address!=='Not Provided' && <p>{shop.address}</p>}</header>
    <section className="neo-card customer-card whatsapp-choice">
      <h2>How would you like to send your files?</h2><p>Both options deliver to this counter. Pay the shop directly.</p>
      <div className="neo-card-inset channel-card"><Upload size={30}/><h3>Upload via Website</h3><p>Preview files, choose pages and set print options. PDFs, images and ZIPs.</p><FloatingDotsButton onClick={onWebsite} icon={<Upload size={20}/>}>Upload via Website</FloatingDotsButton></div>
      <div className="neo-card-inset channel-card"><MessageCircle size={30}/><h3>Send via WhatsApp</h3><p>Send PDFs, images or Office documents. Office files convert to PDF. Confirm this shop in the chat before sending the order.</p>
        {link && Date.parse(link.expiresAt)>Date.now() ? <><a className="neo-btn neo-btn-primary whatsapp-open" href={link.url} rel="noreferrer"><ExternalLink size={20}/>Open WhatsApp</a><small>Tap Send on the prefilled connection message first. The connection expires in 15 minutes.</small><button type="button" className="neo-btn" onClick={connect} disabled={busy}>Get a new connection</button></> : <FloatingDotsButton onClick={connect} disabled={busy} icon={<MessageCircle size={20}/>}>{busy?'Preparing secure connection…':'Send via WhatsApp'}</FloatingDotsButton>}
      </div>
      {error && <p role="alert" className="customer-error">{error} You can still use Website upload.</p>}
      <p className="customer-trust"><ShieldCheck size={20}/>Files stay private to this counter.</p><p className="customer-footnote">Waiting orders expire after 10 minutes. WhatsApp and Meta may retain their own message and file copies. Use Website upload if you prefer not to share documents through WhatsApp.</p>
    </section>
  </main>;
}
