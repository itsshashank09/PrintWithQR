import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { INDEXABLE_PATHS, POLICY_PATHS, SITE } from '../frontend/seo/site.mjs';
const results=[];
async function inspect(url,kind){
  const started=performance.now();const response=await fetch(url,{redirect:'manual'});const text=await response.text();
  const robots=response.headers.get('x-robots-tag')||'';
  if(kind==='public'){
    assert.equal(response.status,200,url);assert.ok(!robots.includes('noindex'),url);
    const path=new URL(url).pathname;
    assert.ok(text.includes(`rel="canonical" href="${SITE}${path}"`),url);
    assert.equal((text.match(/<h1[ >]/g)||[]).length,1,url);
    assert.ok(text.includes('name="viewport"'),url);
    const schema=JSON.parse(text.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(schema['@context'],'https://schema.org');
    assert.ok(!/aggregateRating|reviewCount/.test(JSON.stringify(schema)));
    if(POLICY_PATHS.includes(path)) {
      assert.ok(!/draft|proposed|before publication|must be confirmed/i.test(text),url);
      assert.ok(text.includes('Effective date: 2 October 2026'),url);
    }
  }else if(kind==='private')assert.match(robots,/noindex/,url);
  else if(kind==='redirect'){assert.equal(response.status,308,url);assert.equal(response.headers.get('location'),'/',url);}
  results.push({url,status:response.status,robots,location:response.headers.get('location'),elapsedMs:Math.round(performance.now()-started)});
}
await Promise.all(INDEXABLE_PATHS.map(path=>inspect(SITE+path,'public')));
await Promise.all(['printwithqr.in','printwithqr.com','www.printwithqr.com'].flatMap(host=>[inspect('https://'+host+'/','public'),inspect('https://'+host+'/home','redirect')]));
await Promise.all(['/home'].map(path=>inspect(SITE+path,'redirect')));
await Promise.all(['/dashboard','/profile','/admin','/shop/security-test-placeholder','/order/security-test-placeholder','/payment/security-test-placeholder','/print.html','/uploads/security-test-placeholder.pdf','/checkout/security-test-placeholder','/api/platform?action=me'].map(path=>inspect(SITE+path,'private')));
const sitemap=await fetch(SITE+'/sitemap.xml');assert.equal(sitemap.status,200);const xml=await sitemap.text();
assert.deepEqual([...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]),INDEXABLE_PATHS.map(path=>SITE+path));
const robots=await fetch(SITE+'/robots.txt');assert.equal(robots.status,200);assert.ok((await robots.text()).includes(SITE+'/sitemap.xml'));
const llms=await fetch(SITE+'/llms.txt');assert.equal(llms.status,200);assert.match(await llms.text(),/staffed printing counters/);
const reportPath=process.argv.find(value=>value.startsWith('--report='))?.slice(9)||'docs/LIVE-VERIFICATION-2026-10-01.json';
writeFileSync(reportPath,JSON.stringify({verifiedAt:new Date().toISOString(),success:true,results,sitemap:true,robots:true,llms:true,note:'HTTP/HTML verification only; physical printing and browser/mobile layout were not exercised.'},null,2));
console.log(`PASS ${results.length} live route checks, sitemap, robots.txt and llms.txt.`);
