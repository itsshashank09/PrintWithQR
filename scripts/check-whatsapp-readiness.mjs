// Run with Node --env-file pointing to an ignored, server-only development env.
// Never pass secrets as command-line arguments or print provider responses.
import { graph, convertOffice } from '../api/_lib/whatsapp-media.js';
import { validatePrintDocument } from '../api/_lib/print-document.js';
import { db } from '../api/_lib/security.js';

const required=['WHATSAPP_APP_ID','WHATSAPP_NUMBER','WHATSAPP_PHONE_NUMBER_ID','WHATSAPP_WABA_ID','WHATSAPP_GRAPH_VERSION','WHATSAPP_APP_SECRET','WHATSAPP_VERIFY_TOKEN','WHATSAPP_ACCESS_TOKEN','WHATSAPP_DATA_KEY','WHATSAPP_WORKER_SECRET','OFFICE_CONVERTER_URL','OFFICE_CONVERTER_USERNAME','OFFICE_CONVERTER_PASSWORD'];
const missing=required.filter(key=>!process.env[key]);
if(missing.length) {console.error('Missing server-only configuration: '+missing.join(', '));process.exit(1);}
try {
  const response=await graph(`${process.env.WHATSAPP_WABA_ID}/phone_numbers?fields=id,display_phone_number,verified_name`);
  if(!response.ok) throw Error('Meta authentication or account permission check failed.');
  const value=await response.json();
  const phone=value.data?.find(item=>String(item.id)===process.env.WHATSAPP_PHONE_NUMBER_ID);
  if(!phone || String(phone.display_phone_number).replace(/\D/g,'')!==process.env.WHATSAPP_NUMBER) throw Error('Configured WhatsApp number is not part of this WABA.');
  console.log('PASS Meta authentication, WABA membership and exact number match.');
  const subscribed=await graph(`${process.env.WHATSAPP_WABA_ID}/subscribed_apps`);
  if(!subscribed.ok || !(await subscribed.json()).data?.some(item=>String(item.whatsapp_business_api_data?.id)===process.env.WHATSAPP_APP_ID)) throw Error('No app is subscribed to this WABA. Configure and verify the webhook in Meta.');
  console.log('PASS WABA has an app subscription. Verify the exact app/callback in Meta before activation.');
  const pdf=await convertOffice(Buffer.from('Synthetic PrintWithQR conversion test. No customer data.'),'txt');
  const validated=await validatePrintDocument(pdf,'application/pdf',{print_type:'bw',paper_size:'A4'});
  if(validated.pages!==1) throw Error('Synthetic converter output was unexpected.');
  console.log('PASS live private converter returned a valid one-page PDF from synthetic text.');
  const {error}=await db().from('shop_whatsapp_settings').select('shop_id').limit(0);
  if(error) throw Error('WhatsApp migration is not available to the server in this environment.');
  console.log('PASS WhatsApp database migration is accessible to server-side code.');
  console.log('Still required: signed real webhook; PDF/image/Word/Excel tests; two-shop switching; dashboard printing; actual storage cleanup. No production changes or messages were made by this check.');
} catch(error) {console.error(error.message.startsWith('Meta') || error.message.startsWith('Configured') || error.message.startsWith('No app') || error.message.startsWith('Synthetic') || error.message.startsWith('WhatsApp') ? error.message : 'Readiness check failed. Review server configuration without sharing secrets.');process.exitCode=1;}
