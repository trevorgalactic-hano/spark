#!/usr/bin/env node
// Browser regression tests for Sound Kit Library QA fixes C1-C5.
// Usage: node tests/sound-kits/run.js [desktop|iphone|all]
'use strict';
const fs = require('fs'), path = require('path'), http = require('http'), crypto = require('crypto');
const ROOT = path.resolve(process.env.SPARK_ROOT || path.join(__dirname, '../..'));
let pw;
for (const p of [process.env.PLAYWRIGHT_PATH, 'playwright',
  '/workspace/spark-subdomain/qa/pw/node_modules/playwright',
  '/workspace/spark-album/pw/node_modules/playwright'].filter(Boolean)) {
  try { pw = require(p); break; } catch (_) {}
}
if (!pw) { console.error('Playwright not found; set PLAYWRIGHT_PATH.'); process.exit(1); }

const MIME = { '.html':'text/html', '.js':'application/javascript', '.css':'text/css', '.json':'application/json',
  '.png':'image/png', '.svg':'image/svg+xml', '.webp':'image/webp', '.jpg':'image/jpeg', '.woff2':'font/woff2',
  '.woff':'font/woff', '.webmanifest':'application/manifest+json' };

function wav() {
  const n = 2205, b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(22050, 24); b.writeUInt32LE(44100, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(8000 * Math.sin(i * 2 * Math.PI * 440 / 22050)), 44 + i * 2);
  return b;
}

async function run(device, base) {
  const results = [];
  async function check(name, fn) {
    try { const detail = await fn(); results.push({ name, ok:true }); console.log('PASS', device, name, detail === undefined ? '' : JSON.stringify(detail)); }
    catch (e) { results.push({ name, ok:false }); console.log('FAIL', device, name, String(e.stack || e)); }
  }
  const assert = require('assert');
  const browser = await pw.chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath:process.env.CHROME_PATH } : {}), args:['--autoplay-policy=no-user-gesture-required'] });
  const options = device === 'iphone' ? { ...pw.devices['iPhone 13'], viewport:{ width:390, height:844 } } : { viewport:{ width:1440, height:900 } };
  const external = [];
  async function open() {
    const ctx = await browser.newContext(options);
    await ctx.route('**/*', r => {
      const u = r.request().url();
      if (u.startsWith(base) || u.startsWith('data:') || u.startsWith('blob:')) return r.continue();
      external.push(u); return r.abort();
    });
    await ctx.addInitScript(() => {
      try {
        localStorage.setItem('spark-firebase-auth-session-v1', JSON.stringify({ idToken:'local-test', refreshToken:'local-test', email:'test@example.invalid', expiresAt:Date.now()+864e5 }));
        localStorage.setItem('galaAgeBandV1', JSON.stringify('adult'));
        localStorage.setItem('galaAgeGateOkV1', '1');
        localStorage.setItem('sparkProjectsStartupShownV1', '1');
      } catch (_) {}
      window.__routes = [];
      const orig = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (dest, ...rest) {
        try {
          if (window.__captureRoutes) window.__routes.push({ src:this, dest });
        } catch (_) {}
        return orig.call(this, dest, ...rest);
      };
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(15000);
    await page.goto(base + '?layout=' + (device === 'iphone' ? 'mobile' : 'desktop'), { waitUntil:'load', timeout:60000 });
    await page.waitForFunction(() => window.galaSparkLab && window.sparkKitLibraryV1 && window.sparkLibraryBrowserV1);
    await page.waitForTimeout(1500);
    await page.evaluate(() => { for (const b of document.querySelectorAll('#sprojModal button')) if (/Continue Last Song/.test(b.textContent)) { b.click(); break; } });
    await page.waitForTimeout(800);
    await page.evaluate(() => {
      document.documentElement.classList.remove('spark-fresh-wall-locked');
      const w = document.getElementById('sparkFreshWall'); if (w) w.style.display = 'none';
      for (const b of document.querySelectorAll('button')) if (b.offsetParent && /^\s*Skip tour\s*$/i.test(b.textContent)) b.click();
    });
    return { ctx, page };
  }

  let { ctx, page } = await open();
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'kits/manifest.json'), 'utf8'));

  await check('manifest integrity and searchable inventory', async () => {
    for (const k of manifest.kits) {
      let total = 0;
      for (const f of k.files) {
        const b = fs.readFileSync(path.join(ROOT, 'kits', f.path));
        assert.equal(b.length, f.bytes, f.path);
        assert.equal(crypto.createHash('sha256').update(b).digest('hex'), f.sha256, f.path);
        total += b.length;
      }
      assert.equal(total, k.totalBytes);
      const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'kits', k.path)));
      assert.equal(d.version, k.version);
      assert.deepEqual(k.inventory.instruments, d.instruments.map(({name,category,type}) => ({name,category,type})));
      assert.deepEqual(k.inventory.drumKits, d.drumKits.map(({name}) => ({name})));
    }
    const before = requests.length;
    const found = await page.evaluate(() => {
      window.sparkLibraryBrowserV1.openPicker();
      const s = document.getElementById('slbPickerSearch');
      s.value = 'Trap Sub 808'; s.dispatchEvent(new Event('input', { bubbles:true }));
      const names = [...document.querySelectorAll('#slbPicker .slb-notdl [data-slb-name]')].map(e => e.dataset.slbName);
      window.sparkLibraryBrowserV1.closePicker();
      return names;
    });
    assert(found.includes('Trap Sub 808'), JSON.stringify(found));
    assert.equal(requests.slice(before).filter(p => /^\/kits\/[^/]+\//.test(p)).length, 0);
    return found;
  });

  await check('C4 pre-download kit and MIDI previews use the master bus', async () => {
    const r = await page.evaluate(async () => {
      const ctx = window.galaSparkLab.ac(); if (ctx.state !== 'running') await ctx.resume();
      const master = window.galaSparkAlbumBridgeV11.masterIn();
      const gain = window.galaSparkDeepSpace.masterTap().masterGain;
      const an = ctx.createAnalyser(); an.fftSize = 2048; gain.connect(an);
      window.__routes = []; window.__captureRoutes = true;
      await window.sparkKitLibraryV1.previewKit('trap');
      let peak = 0;
      const sample = async ms => {
        const end = performance.now() + ms, data = new Float32Array(an.fftSize);
        while (performance.now() < end) {
          an.getFloatTimeDomainData(data);
          for (const v of data) peak = Math.max(peak, Math.abs(v));
          await new Promise(r => setTimeout(r, 20));
        }
      };
      await sample(1000);
      window.sparkKitLibraryV1.stopPreview();
      const kitDirect = window.__routes.filter(x => x.dest === ctx.destination || (x.dest instanceof AudioDestinationNode)).length;
      const kitMaster = window.__routes.filter(x => x.dest === master).length;
      const kitPeak = peak;

      window.sparkLibraryBrowserV1.openLibrary({ detail:'lofi' });
      await new Promise(r => setTimeout(r, 800));
      window.__routes = [];
      const btn = document.querySelector('#slbLibrary [data-slb-preview^="clip:"]');
      if (!btn) throw new Error('No clip preview button');
      btn.click();
      peak = 0; await sample(700);
      window.sparkLibraryBrowserV1.stopPreview();
      const clipDirect = window.__routes.filter(x => x.dest instanceof AudioDestinationNode).length;
      const clipMaster = window.__routes.filter(x => x.dest === master).length;
      window.__captureRoutes = false;
      try { gain.disconnect(an); } catch (_) {}
      document.getElementById('slbLibrary').hidden = true;
      return { kitDirect, kitMaster, kitPeak, clipDirect, clipMaster, clipPeak:peak,
        installed:(await window.sparkKitLoader.listInstalled()).map(k => k.id) };
    });
    assert.equal(r.kitDirect, 0, JSON.stringify(r));
    assert.equal(r.clipDirect, 0, JSON.stringify(r));
    assert(r.kitMaster > 0 && r.clipMaster > 0, JSON.stringify(r));
    assert(r.kitPeak > 0.001 && r.clipPeak > 0.001, JSON.stringify(r));
    assert.deepEqual(r.installed, []);
    return r;
  });

  await check('C2 Import Your Own Kit remains available and keeps its typed name', async () => {
    await page.evaluate(() => window.sparkLibraryBrowserV1.openLibrary());
    await page.locator('#slbLibrary [data-slb-tab="import"]').click();
    const input = page.locator('#slbLibrary #sklImportName');
    await input.fill('QA Preserved Kit');
    await page.locator('#slbLibrary [data-skl-import-pad="kick"]').setInputFiles({ name:'kick.wav', mimeType:'audio/wav', buffer:wav() });
    await page.waitForFunction(() => /kick\.wav/.test(document.getElementById('slbLibrary').textContent));
    assert.equal(await input.inputValue(), 'QA Preserved Kit');
    await page.locator('#slbLibrary [data-skl-import-pad="snare"]').setInputFiles({ name:'snare.wav', mimeType:'audio/wav', buffer:wav() });
    await page.waitForFunction(() => /snare\.wav/.test(document.getElementById('slbLibrary').textContent));
    assert.equal(await input.inputValue(), 'QA Preserved Kit');
    const small = await page.evaluate(() => [...document.querySelectorAll('#slbLibrary .slb-tabs button, #slbLibrary #sklImportName, #slbLibrary #sklImportSaveBtn')]
      .filter(e => { const r=e.getBoundingClientRect(); return r.width < 43.5 || r.height < 43.5; }).map(e => e.textContent || e.id));
    assert.deepEqual(small, []);
    await page.locator('#slbLibrary #sklImportSaveBtn').click();
    await page.waitForFunction(() => !!window.galaSparkLab.drumKits['QA Preserved Kit']);
    assert.equal(await input.inputValue(), '');
    await page.evaluate(async () => {
      const list = await window.sparkKitLoader.listUserKits();
      for (const k of list) await window.sparkKitLibraryV1.removeUserKit(k.id, k.name);
      document.getElementById('slbLibrary').hidden = true;
    });
  });

  await check('C3 missing-kit prompt is above the tour, titled, and clickable', async () => {
    const setup = async () => page.evaluate(() => {
      for (const o of document.querySelectorAll('.slb-overlay')) o.hidden = true;
      for (const id of ['ftShade','ftRing','ftCard']) {
        let e = document.getElementById(id);
        if (!e) { e = document.createElement('div'); e.id = id; document.body.appendChild(e); }
        if (id === 'ftCard') { e.style.position='fixed'; e.style.inset='0'; e.style.transform='none'; e.style.width='100%'; }
      }
      const snap = { tracks:[
        { name:'A', role:'keys', inst:'x', kitRef:{ kitId:'lofi', kitVersion:'1.0.1', soundId:'x' } },
        { name:'B', role:'keys', inst:'y', kitRef:{ kitId:'trap', kitVersion:'1.0.1', soundId:'y' } }
      ] };
      window.dispatchEvent(new CustomEvent('spark:project-loaded', { detail:{ snap } }));
    });
    await setup();
    await page.waitForSelector('#slbMissing');
    await page.waitForTimeout(500);
    const inspect = sel => page.evaluate(sel => {
      const box = document.querySelector(sel);
      const btn = box && box.querySelector('[data-slb="missing-download"], [data-skl-missing-dl]');
      if (!btn) return null;
      const r = btn.getBoundingClientRect();
      const hit = document.elementFromPoint(r.left + r.width/2, r.top + r.height/2);
      return { text:box.textContent, hit:!!hit && (hit === btn || btn.contains(hit)), z:getComputedStyle(box).zIndex };
    }, sel);
    const design = await inspect('#slbMissing');
    assert(design && design.hit, JSON.stringify(design));
    assert(design.text.includes('Lo-fi, Trap'), design.text);
    // The original banner remains a fallback when the design assets are absent.
    await page.evaluate(() => { document.getElementById('sklMissingBanner').style.setProperty('display','flex','important'); });
    const legacy2 = await page.evaluate(() => {
      const d = document.getElementById('slbMissing'); d.style.visibility='hidden';
      const box=document.getElementById('sklMissingBanner'), btn=box.querySelector('[data-skl-missing-dl]');
      const r=btn.getBoundingClientRect(), hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      const out={text:box.textContent,hit:!!hit&&(hit===btn||btn.contains(hit))};
      d.style.visibility=''; box.style.removeProperty('display'); return out;
    });
    assert(legacy2.hit && legacy2.text.includes('Lo-fi, Trap'), JSON.stringify(legacy2));
    await page.evaluate(() => {
      const snap={tracks:[{name:'A',role:'keys',inst:'x',kitRef:{kitId:'lofi',kitVersion:'1.0.1',soundId:'x'}}]};
      window.dispatchEvent(new CustomEvent('spark:project-loaded',{detail:{snap}}));
    });
    await page.waitForTimeout(300);
    await page.locator('#slbMissing [data-slb="missing-download"]').click({ timeout:5000 });
    await page.waitForFunction(() => !document.getElementById('slbMissing'));
    await page.evaluate(() => { for (const id of ['ftShade','ftRing','ftCard']) { const e=document.getElementById(id); if(e)e.remove(); } });
    return { design:design.text, legacy:legacy2.text };
  });

  await check('C1 render every piece of all 25 drum kits without warnings or default layers', async () => {
    await page.evaluate(async ids => {
      window.sparkLibraryBrowserV1.stopPreview();
      for (const id of ids) await window.sparkKitLibraryV1.downloadKit(id);
    }, manifest.kits.map(k => k.id));
    const messages = [];
    const onConsole = m => { if (m.type()==='warning' || m.type()==='error') messages.push(m.type()+': '+m.text()); };
    const onError = e => messages.push('pageerror: '+e.message);
    page.on('console', onConsole); page.on('pageerror', onError);
    const r = await page.evaluate(async () => {
      const m=await (await fetch('/kits/manifest.json')).json();
      const failures=[], pieces=[];
      let kits=0, metal=0, noise=0, maxPeak=0;
      const near=(a,b,t)=>Math.abs(a-b)<=Math.max(t,Math.abs(b)*0.0001);
      for(const entry of m.kits){
        const kit=await window.sparkKitLoader.load(entry.id);
        for(const dk of kit.drumKits){
          kits++;
          const table=window.galaSparkLab.drumKits[dk.name];
          for(const pad of Object.keys(dk.pieces)){
            const off=new OfflineAudioContext(1,Math.ceil(48000*Math.max(0.25,...dk.pieces[pad].map(l=>(l.dl||0)+l.d+0.1))),48000);
            const filters=[], osc=[], starts=[];
            const cb=off.createBiquadFilter.bind(off), co=off.createOscillator.bind(off), bs=off.createBufferSource.bind(off);
            off.createBiquadFilter=()=>{const n=cb();filters.push(n);return n;};
            off.createOscillator=()=>{const n=co();osc.push(n);return n;};
            const fail=msg=>failures.push(dk.name+' / '+pad+': '+msg);
            let ok=false;
            try { ok=window.sparkDrumKitsV1.play(dk.name,pad,0.01,0.7,off,off.destination,null); }
            catch(e){fail(String(e));}
            const layers=dk.pieces[pad];
            const sound=kit.sounds.find(s=>s.kind==='drum'&&s.drumKitId===dk.id&&s.pad===pad);
            if(!sound||JSON.stringify(sound.recipe)!==JSON.stringify(layers))fail('sound recipe differs from drum kit');
            for(const l of layers){
              if('f' in l||'delay' in l||'att' in l)fail('legacy field '+JSON.stringify(l));
              if(l.k==='m'){
                metal++;
                if(!Array.isArray(l.fr)||l.fr.length<2||!l.hp){fail('invalid metallic layer');continue;}
                for(const fr of l.fr) if(!osc.some(o=>o.type==='square'&&near(o.frequency.value,fr,0.01)))fail('missing metallic oscillator '+fr);
                if(!filters.some(f=>f.type==='highpass'&&near(f.frequency.value,l.hp,0.1)))fail('missing metallic filter');
              }
              if(l.k==='n'){
                noise++;
                if(!l.ft)fail('missing noise filter type');
                if(!filters.some(f=>f.type===l.ft&&near(f.frequency.value,l.ff,0.1)))fail('noise filter not rendered');
              }
              if(l.k==='o'&&(l.lp||l.bp)){
                const type=l.bp?'bandpass':'lowpass', freq=l.bp||l.lp;
                if(!filters.some(f=>f.type===type&&near(f.frequency.value,freq,0.1)))fail('oscillator filter not rendered');
              }
            }
            if(table.__bus.eq)fail('bus EQ not converted');
            for(const [band,type] of [['low','lowshelf'],['mid','peaking'],['high','highshelf']])
              if(table.__bus[band]&&!filters.some(f=>f.type===type&&near(f.gain.value,table.__bus[band],0.01)))fail('bus '+band+' not rendered');
            const buf=await off.startRendering();
            let peak=0;for(const v of buf.getChannelData(0))peak=Math.max(peak,Math.abs(v));
            if(!ok||!(peak>0.001)||!Number.isFinite(peak))fail('silent or failed render, peak '+peak);
            maxPeak=Math.max(maxPeak,peak);pieces.push(dk.name+'/'+pad);

            // Verify isolated metallic and noise layers actually produce audio with their intended envelope and timing.
            if(['clap','shaker','hat','ohat','crash','ride'].includes(pad)){
              for(const kind of ['m','n']){
                const selected=layers.filter(l=>l.k===kind);
                if(!selected.length)continue;
                const iso=new OfflineAudioContext(1,Math.ceil(48000*Math.max(0.25,...dk.pieces[pad].map(l=>(l.dl||0)+l.d+0.1))),48000);
                const envelopes=[];
                const cg=iso.createGain.bind(iso);
                iso.createGain=()=>{
                  const g=cg(), ev=[];
                  const sv=g.gain.setValueAtTime.bind(g.gain), er=g.gain.exponentialRampToValueAtTime.bind(g.gain);
                  g.gain.setValueAtTime=(v,t)=>{ev.push({v,t});return sv(v,t);};
                  g.gain.exponentialRampToValueAtTime=(v,t)=>{ev.push({v,t});return er(v,t);};
                  envelopes.push(ev);return g;
                };
                const tempName='__spark_isolated_layer_test__';
                const isolatedTable={ [pad]:table[pad].filter(l=>l.k===kind), __sdk2:true, __bus:{}, __vinyl:false };
                window.galaSparkLab.drumKits[tempName]=isolatedTable;
                try{window.sparkDrumKitsV1.play(tempName,pad,0.01,0.7,iso,iso.destination,null);}
                finally{delete window.galaSparkLab.drumKits[tempName];}
                const actual=envelopes.filter(e=>e.length>=3);
                if(actual.length!==selected.length)fail(kind+' isolated layers '+actual.length+'/'+selected.length);
                selected.forEach((l,i)=>{
                  const e=actual[i];if(!e)return;
                  const t=0.01+(l.dl||0), attack=kind==='m'?0.001:(l.atk||0.001);
                  if(!near(e[0].t,t,0.00001)||!near(e[1].t,t+attack,0.00001))fail(kind+' wrong delay or attack');
                });
                const isolated=await iso.startRendering();
                let p=0;for(const v of isolated.getChannelData(0))p=Math.max(p,Math.abs(v));
                if(!(p>0.0001))fail(kind+' isolated layer silent, peak '+p);
              }
            }
          }
        }
      }
      return {kits,pieces:pieces.length,metal,noise,maxPeak:+maxPeak.toFixed(4),failures};
    });
    await page.waitForTimeout(100);
    page.off('console',onConsole);page.off('pageerror',onError);
    assert.equal(r.kits,25);assert.equal(r.pieces,375);
    assert(r.metal>0&&r.noise>0);
    assert.deepEqual(r.failures,[]);
    assert.deepEqual(messages,[]);
    return r;
  });

  await check('C5 both clip-drop paths preserve existing layers and fill only empty layers', async () => {
    const r=await page.evaluate(async () => {
      const SD=window.galaSparkDeepSpace, AG=window.sparkArrangerGridV1;
      window.sparkInstCategoriesV1.addTrack('voice','Honky-Tonk Piano');
      window.sparkInstCategoriesV1.addTrack('kit','Boom 808');
      await new Promise(r=>setTimeout(r,800));
      const rows=SD.rows();
      const piano=rows.filter(r=>r.tr&&r.tr.inst==='Honky-Tonk Piano').pop();
      const drums=rows.filter(r=>r.tr&&r.tr.role==='drums'&&(r.tr.drumKit==='Boom 808'||r.tr.inst==='Boom 808')).pop();
      if(!piano||!drums)throw new Error('Test layers missing: '+JSON.stringify(rows.map(r=>({name:r.name,inst:r.tr&&r.tr.inst,drumKit:r.tr&&r.tr.drumKit}))));
      const kit=await window.sparkKitLoader.load('lofi');
      const cin=await window.sparkKitLoader.load('cinematic');
      const melody=kit.clips.find(c=>c.category==='melody'), drum=kit.clips.find(c=>c.category==='drum-loop');
      const out=[];
      const key=r=>SD.rowKey?SD.rowKey(r):r.kind+':'+r.idx;
      const saved=[piano,drums].map(r=>({r,data:JSON.parse(JSON.stringify({inst:r.tr.inst,drumKit:r.tr.drumKit,kitRef:r.tr.kitRef}))}));
      for(const mode of ['legacy','design']){
        for(const kind of ['piano','drums']){
          const row=kind==='piano'?piano:drums, clip=kind==='piano'?melody:drum;
          for(const state of ['existing','existing-ref','empty']){
            const tr=row.tr;
            delete tr.kitRef;
            if(state==='empty'){delete tr.inst;delete tr.drumKit;}
            else{
              if(kind==='piano')tr.inst='Honky-Tonk Piano';else{tr.inst='Boom 808';tr.drumKit='Boom 808';}
              if(state==='existing-ref')tr.kitRef={kitId:'cinematic',kitVersion:cin.version,soundId:cin.instruments[0].id};
            }
            const before={inst:tr.inst||null,drumKit:tr.drumKit||null,kitRef:tr.kitRef||null};
            let result;
            if(mode==='legacy'){AG.selectLayer(key(row),{clearClip:true});result=window.sparkKitLibraryV1.dropMidiClip('lofi',clip.id);}
            else{
              // Opening the detail view loads the design browser's transient copy from local storage.
              window.sparkLibraryBrowserV1.openLibrary({detail:'lofi'});
              await new Promise(r=>setTimeout(r,500));
              result=window.sparkLibraryBrowserV1.addClipToLayer('lofi',clip.id,key(row));
              document.getElementById('slbLibrary').hidden=true;
            }
            const after={inst:tr.inst||null,drumKit:tr.drumKit||null,kitRef:tr.kitRef||null};
            out.push({mode,kind,state,ok:!!(result&&result.ok),before,after,target:clip.targetSound});
          }
        }
      }
      for(const s of saved)for(const f of ['inst','drumKit','kitRef']){if(s.data[f]===undefined)delete s.r.tr[f];else s.r.tr[f]=s.data[f];}
      return out;
    });
    for(const x of r){
      assert(x.ok,JSON.stringify(x));
      if(x.state==='empty'){
        assert.equal(x.kind==='piano'?x.after.inst:x.after.drumKit,x.target,JSON.stringify(x));
        assert.equal(x.after.kitRef&&x.after.kitRef.kitId,'lofi',JSON.stringify(x));
      }else assert.deepEqual(x.after,x.before,JSON.stringify(x));
    }
    return r.length+' cases';
  });


  await check('library clip add, pointer drop, HTML drop and legacy drop transpose to the project key and tempo', async () => {
    const r = await page.evaluate(async () => {
      const L=window.galaSparkLab, SD=window.galaSparkDeepSpace, AG=window.sparkArrangerGridV1;
      const wait=ms=>new Promise(r=>setTimeout(r,ms));
      for(const o of document.querySelectorAll('.slb-overlay'))o.hidden=true;
      const rows=SD.rows();
      const piano=rows.filter(r=>r.tr&&r.tr.inst==='Honky-Tonk Piano').pop();
      const drums=rows.filter(r=>r.tr&&r.tr.role==='drums'&&(r.tr.drumKit==='Boom 808'||r.tr.inst==='Boom 808')).pop();
      if(!piano||!drums)throw new Error('Test layers missing');
      const key=r=>SD.rowKey?SD.rowKey(r):r.kind+':'+r.idx;
      const kit=await window.sparkKitLoader.load('lofi');
      const melody=kit.clips.find(c=>c.id==='lofi-mel-01');
      const drum=kit.clips.find(c=>c.category==='drum-loop');
      const original=JSON.stringify(melody.notes);
      const P=L.getP(), before={key:P.key,tempo:P.tempo};
      const commit=AG.commitRecordedClip;
      let captured=[];
      AG.commitRecordedClip=function(row,start,dur,notes,hits){
        const made=commit.apply(this,arguments);
        captured.push({start,dur,notes:made?made.notes.map(n=>({...n})):null});
        return made;
      };
      const out=[];
      const target=document.createElement('div');
      target.style.cssText='position:fixed;left:2px;top:2px;width:60px;height:60px;z-index:2147483647';
      document.body.appendChild(target);
      async function trigger(mode,clip,row){
        window.sparkKitLibraryV1.stopPreview();
        window.sparkLibraryBrowserV1.stopPreview();
        AG.selectLayer(key(row),{clearClip:true});
        if(mode==='legacy')return window.sparkKitLibraryV1.dropMidiClip('lofi',clip.id);
        window.sparkLibraryBrowserV1.openLibrary({detail:'lofi'});
        let el=null;
        for(let i=0;i<30&&!el;i++){await wait(50);el=document.querySelector('#slbLibrary [data-slb-clip="'+clip.id+'"]');}
        if(!el)throw new Error('Clip row not found: '+clip.id);
        target.setAttribute('data-row',key(row));
        if(mode==='add'){
          el.querySelector('[data-slb-add-clip]').click();
        }else if(mode==='pointer'){
          const grip=el.querySelector('.slb-bars');
          const opts={bubbles:true,cancelable:true,pointerId:1,pointerType:'mouse',button:0};
          grip.dispatchEvent(new PointerEvent('pointerdown',{...opts,clientX:100,clientY:100}));
          window.dispatchEvent(new PointerEvent('pointermove',{...opts,clientX:130,clientY:130}));
          await wait(20);
          document.getElementById('slbLibrary').style.pointerEvents='none';
          window.dispatchEvent(new PointerEvent('pointerup',{...opts,clientX:20,clientY:20}));
        }else if(mode==='drop'){
          const dt=new DataTransfer();dt.setData('text/plain','slb-clip:lofi:'+clip.id);
          target.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt,clientX:20,clientY:20}));
        }
        document.getElementById('slbLibrary').hidden=true;
        document.getElementById('slbLibrary').style.pointerEvents='';
      }
      try{
        for(const [name,idx,tempo] of [['C',0,96],['G',7,120],['D',2,144]]){
          const ks=document.getElementById('keySel');ks.value=String(idx);ks.dispatchEvent(new Event('change',{bubbles:true}));
          const te=document.getElementById('tempo');te.value=String(tempo);te.dispatchEvent(new Event('input',{bubbles:true}));te.dispatchEvent(new Event('change',{bubbles:true}));
          P.key=idx;P.tempo=tempo;
          // The key readout that preview reads is updated by the studio's display tick.
          if(SD.tickReadouts)SD.tickReadouts();
          await wait(400);
          const pitches=[];
          const perf=L.perfKey;
          L.perfKey=function(midi){pitches.push(midi);return undefined;};
          let preview;
          try{
            preview=window.sparkKitLibraryV1.previewMidiClip('lofi',melody.id);
            await wait(150);
            window.sparkKitLibraryV1.stopPreview();
          }finally{L.perfKey=perf;}
          for(const mode of ['add','pointer','drop','legacy']){
            captured=[];
            await trigger(mode,melody,piano);
            const prepared=window.sparkKitLibraryV1.prepareMidiClip('lofi',melody);
            out.push({name,tempo,mode,kind:'melody',captured,preview,firstPreview:pitches[0]??null,stepDur:window.galaSparkAlbumBridgeV11.stepDur(),preparedBpm:prepared.bpm});
          }
          for(const mode of ['add','pointer','drop','legacy']){
            captured=[];
            await trigger(mode,drum,drums);
            const dp=window.sparkKitLibraryV1.previewMidiClip('lofi',drum.id);
            window.sparkKitLibraryV1.stopPreview();
            out.push({name,tempo,mode,kind:'drum',captured,preview:dp});
          }
          captured=[];
          await trigger('add',drum,piano);
          out.push({name,tempo,mode:'add-to-melodic-layer',kind:'drum-on-piano',captured});
        }
      }finally{
        AG.commitRecordedClip=commit;target.remove();
        P.key=before.key;P.tempo=before.tempo;
        for(const o of document.querySelectorAll('.slb-overlay'))o.hidden=true;
      }
      return {out,melody:{notes:melody.notes.map(n=>({beat:n.beat,dur:n.durBeats,note:n.note})),length:melody.lengthBeats},
        drum:drum.notes.map(n=>({beat:n.beat||0,note:n.note,row:n.row||null})),unchanged:original===JSON.stringify(melody.notes)};
    });
    const expected={C:[64,67,69,67,64,62,60],G:[71,74,76,74,71,69,67],D:[66,69,71,69,66,64,62]};
    assert(r.unchanged,'Source clip was mutated');
    const drumRows={};
    for(const x of r.out){
      assert.equal(x.captured.length,1,x.name+' '+x.mode+' '+x.kind+' '+JSON.stringify(x.captured));
      const c=x.captured[0];assert(c.notes,JSON.stringify(x));
      if(x.kind==='melody'){
        assert.deepEqual(c.notes.map(n=>n.midi),expected[x.name],x.name+' '+x.mode);
        assert.equal(x.preview.bpm,x.tempo);
        assert.equal(x.preparedBpm,x.tempo);
        assert.equal(69+x.preview.transposeSemitones,expected[x.name][0],x.name+' preview');
        assert.notEqual(x.firstPreview,null,x.name+' preview played no notes');
        assert.deepEqual(c.notes.map(n=>n.beat),r.melody.notes.map(n=>n.beat));
        assert.deepEqual(c.notes.map(n=>n.len),r.melody.notes.map(n=>Math.max(0.25,n.dur)));
        // Recorded MIDI stays in beats; the project clock sets the actual playback speed.
        const sixteenth=60/x.tempo/4;
        assert(Math.abs(x.stepDur-sixteenth)<1e-6||Math.abs(x.stepDur*4-60/x.tempo)<1e-6, String(x.stepDur));
      }else if(x.kind==='drum'){
        assert.equal(x.preview.transposeSemitones,0);
        const got=c.notes.map(n=>({beat:n.beat,row:n.row}));
        assert.equal(got.length,r.drum.length);
        assert.deepEqual(got.map(n=>n.beat),r.drum.map(n=>n.beat));
        if(!drumRows[x.mode])drumRows[x.mode]=got;
        else assert.deepEqual(got,drumRows[x.mode]);
        r.drum.forEach((n,i)=>{if(n.row)assert.equal(got[i].row,n.row);});
      }else{
        assert.deepEqual(c.notes.map(n=>n.midi),r.drum.map(n=>n.note));
      }
    }
    return {cases:r.out.length,keys:Object.keys(expected)};
  });

  await check('300 clap and hi-hat hits through the studio drum path have no silent hits', async () => {
    const r=await page.evaluate(async()=>{
      const L=window.galaSparkLab, B=window.galaSparkAlbumBridgeV11;
      const kits=['TR-808 Classic','Phonk Cowbell','Jazz Cafe Brushes','Trap: ATL Midnight','Lo-Fi: Dusty Cassette'];
      const previous=L.getDrumKit(), out=[], failures=[];
      const proto=AudioBufferSourceNode.prototype, start=proto.start;
      try{
        for(const kit of kits){
          if(!L.drumKits[kit]){failures.push('Missing kit '+kit);continue;}
          L.setDrumKit(kit);
          for(const pad of ['clap','hat']){
            // Each hit gets its own output channel, so reverb from an earlier hit cannot mask a silent one.
            const sr=24000, off=new OfflineAudioContext(30,Math.ceil(sr*1.5),sr);
            const merger=off.createChannelMerger(30);
            merger.channelInterpretation='discrete';
            merger.connect(off.destination);
            const starts=[];
            proto.start=function(when,offset,...rest){
              if(this.context===off)starts.push({when,offset:offset||0,duration:this.buffer&&this.buffer.duration});
              return start.call(this,when,offset,...rest);
            };
            const times=[];
            for(let i=0;i<30;i++){
              const t=0.01+((i*0.0137)%0.3);
              times.push(t);
              const g=off.createGain();g.connect(merger,0,i);
              B.withVoice(off,g,()=>B.playDrum(pad,t,0.8));
            }
            const buf=await off.startRendering();
            proto.start=start;
            let silent=0,minPeak=Infinity;
            times.forEach((t,i)=>{
              const data=buf.getChannelData(i);
              let peak=0;
              for(let j=Math.floor(t*sr);j<data.length;j++)peak=Math.max(peak,Math.abs(data[j]));
              minPeak=Math.min(minPeak,peak);
              if(!(peak>0.0005)){silent++;failures.push(kit+' '+pad+' hit '+i+' peak '+peak);}
            });
            const bad=starts.filter(s=>!s.duration||s.duration<2||s.offset<0||s.offset>=s.duration);
            const layers=L.drumKits[kit][pad]||[];
            if(layers.some(l=>l.k==='n')&&!starts.length)failures.push(kit+' '+pad+' no noise sources');
            if(bad.length)failures.push(kit+' '+pad+' invalid noise offsets '+JSON.stringify(bad.slice(0,3)));
            out.push({kit,pad,hits:30,silent,minPeak:+minPeak.toFixed(4),buffer:starts[0]&&starts[0].duration,
              oldOutOfRange:starts.filter(s=>s.offset>=0.5).length});
          }
        }
        // Compatibility: callers may still supply a shorter noise buffer.
        for(const short of [0.25,0.5]){
          const sr=24000,off=new OfflineAudioContext(1,sr*2,sr);
          const nb=off.createBuffer(1,sr*short,sr),d=nb.getChannelData(0);
          for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
          const starts=[];
          proto.start=function(when,offset,...rest){if(this.context===off)starts.push(offset||0);return start.call(this,when,offset,...rest);};
          for(let i=0;i<10;i++)window.sparkDrumKitsV1.play('TR-808 Classic','clap',0.01+i*0.18,0.8,off,off.destination,nb);
          proto.start=start;
          if(!starts.length||starts.some(o=>o<0||o>=short))failures.push('Short buffer '+short+' offsets '+JSON.stringify(starts));
          const rendered=(await off.startRendering()).getChannelData(0);
          for(let i=0;i<10;i++){
            let peak=0;const a=Math.floor((0.01+i*0.18)*sr);
            for(let j=a;j<a+0.1*sr;j++)peak=Math.max(peak,Math.abs(rendered[j]));
            if(!(peak>0.0005))failures.push('Short buffer '+short+' silent hit '+i);
          }
        }
      }finally{proto.start=start;L.setDrumKit(previous);}
      return {out,failures};
    });
    assert.deepEqual(r.failures,[]);
    assert.equal(r.out.length,10);
    return {hits:r.out.reduce((n,x)=>n+x.hits,0),silent:r.out.reduce((n,x)=>n+x.silent,0),
      buffers:[...new Set(r.out.map(x=>x.buffer).filter(x=>x!=null))],offsetsPastOldBuffer:r.out.reduce((n,x)=>n+x.oldOutOfRange,0)};
  });
  await check('existing saved projects open without a missing-kit prompt', async () => {
    const dir='/workspace/spark-instruments-qa/fixtures';
    await ctx.close();
    ({ctx,page}=await open());
    const opened=[];
    if(fs.existsSync(dir)){
      const fixtureManifest=JSON.parse(fs.readFileSync(path.join(dir,'fixtures-manifest.json'),'utf8'));
      for(const f of fixtureManifest.fixtures){
        const b64=fs.readFileSync(path.join(dir,f.file)).toString('base64');
        await page.evaluate(async b64=>{
          const bin=atob(b64),u=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);
          await window.sparkEngineDec10.project.openFile(u,{reload:false});
        },b64);
        // openFile with reload:false stores the project; reload to open it as the studio normally does.
        await page.reload({waitUntil:'load',timeout:60000});
        await page.waitForFunction(()=>window.galaSparkLab&&window.sparkKitLibraryV1&&window.sparkLibraryBrowserV1);
        await page.waitForTimeout(2000);
        const r=await page.evaluate(()=>({
          tracks:window.galaSparkDeepSpace.rows().filter(r=>r.tr).map(r=>r.tr.inst||r.tr.drumKit),
          design:!!document.getElementById('slbMissing'),legacy:!!document.getElementById('sklMissingBanner')
        }));
        assert(!r.design&&!r.legacy,f.file+' '+JSON.stringify(r));
        for(const layer of f.layers) if(layer.inst) assert(r.tracks.includes(layer.inst),f.file+' did not load '+layer.inst+' '+JSON.stringify(r));
        opened.push({file:f.file,tracks:r.tracks});
      }
    }else{
      const r=await page.evaluate(async()=>{
        window.dispatchEvent(new CustomEvent('spark:project-loaded',{detail:{snap:{tracks:[{name:'Keys',role:'keys',inst:'Concert Grand'}]}}}));
        await new Promise(r=>setTimeout(r,800));
        return !!document.getElementById('slbMissing')||!!document.getElementById('sklMissingBanner');
      });
      assert(!r);
    }
    return opened;
  });

  let fresh = null;
  try {
    fresh = await open();
    const fp = fresh.page;
    await check('unavailable preview output shows an error and resets preview buttons', async () => {
      const out = [];
      for (const mode of ['throw', 'null', 'missing', 'kit']) {
        const r = await fp.evaluate(async mode => {
          const wait = ms => new Promise(r => setTimeout(r, ms));
          const lib = window.sparkKitLibraryV1;
          const original = lib.previewOutput;
          const ctx = window.galaSparkLab.ac(); if (ctx.state !== 'running') await ctx.resume();
          window.sparkLibraryBrowserV1.stopPreview();
          window.sparkLibraryBrowserV1.openLibrary(mode === 'kit' ? { tab:'catalog' } : { detail:'lofi' });
          await wait(700);
          const sel = mode === 'kit' ? '#slbLibrary [data-slb-preview="kit:lofi"]' : '#slbLibrary [data-slb-preview^="clip:"]';
          const btn = document.querySelector(sel);
          if (!btn) throw new Error('Missing preview button: ' + sel);
          const old = document.getElementById('slbToast'); if (old) old.remove();
          window.__routes = []; window.__captureRoutes = true;
          const br = window.galaSparkAlbumBridgeV11, sd = window.galaSparkDeepSpace;
          const originalMaster = br && br.masterIn, originalTap = sd && sd.masterTap;
          if (mode === 'kit') { if (br) br.masterIn = () => null; if (sd) sd.masterTap = () => null; }
          else if (mode === 'missing') lib.previewOutput = undefined;
          else if (mode === 'null') lib.previewOutput = () => null;
          else lib.previewOutput = () => { throw new Error('Master audio output is not available.'); };
          try {
            btn.click();
            const end = performance.now() + 3000;
            while (!document.getElementById('slbToast') && performance.now() < end) await wait(25);
            const toast = document.getElementById('slbToast');
            const rect = toast && toast.getBoundingClientRect();
            const current = document.querySelector(sel);
            return { mode, message:toast ? toast.textContent : '', visible:!!(rect && rect.width && rect.height),
              pressed:current && current.getAttribute('aria-pressed'), text:current && current.textContent,
              previewId:window.sparkLibraryBrowserV1.state().previewId,
              playing:document.querySelectorAll('#slbLibrary .slb-playing').length,
              direct:window.__routes.filter(x => x.dest instanceof AudioDestinationNode).length };
          } finally {
            lib.previewOutput = original;
            if (mode === 'kit') { if (br) br.masterIn = originalMaster; if (sd) sd.masterTap = originalTap; }
            window.__captureRoutes = false;
          }
        }, mode);
        assert.match(r.message, /Preview is unavailable/i, JSON.stringify(r));
        assert(r.visible, JSON.stringify(r));
        assert.equal(r.pressed, 'false', JSON.stringify(r));
        assert.equal(r.text, mode === 'kit' ? '▶ Preview' : '▶ Play', JSON.stringify(r));
        assert.equal(r.previewId, null, JSON.stringify(r));
        assert.equal(r.playing, 0, JSON.stringify(r));
        assert.equal(r.direct, 0, JSON.stringify(r));
        out.push(r);
      }
      const recovered = await fp.evaluate(async () => {
        window.sparkLibraryBrowserV1.openLibrary({ detail:'lofi' });
        await new Promise(r => setTimeout(r, 400));
        const btn = document.querySelector('#slbLibrary [data-slb-preview^="clip:"]');
        btn.click();
        const on = btn.getAttribute('aria-pressed');
        window.sparkLibraryBrowserV1.stopPreview();
        return { on, off:btn.getAttribute('aria-pressed') };
      });
      assert.deepEqual(recovered, { on:'true', off:'false' });
      return out.map(x => x.mode);
    });

    const installedDrum = new Set();
    let initialDrums = [];
    const expectedDrums = manifest.kits.flatMap(k => k.inventory.drumKits.map(d => d.name));
    async function countSnapshot(stage) {
      const r = await fp.evaluate(async () => {
        for (const o of document.querySelectorAll('.slb-overlay')) o.hidden = true;
        window.sparkLibraryBrowserV1.openKitChooser();
        await new Promise(r => setTimeout(r, 500));
        const o = document.getElementById('slbKitChooser');
        const parse = s => Number((String(s || '').match(/\d+/) || [NaN])[0]);
        const rows = [...o.querySelectorAll('[data-slb-kit]')];
        return {
          title:parse(o.querySelector('.slb-head h2 .slb-sub')?.textContent),
          chip:parse(o.querySelector('[data-slb-cat="all"] .slb-n')?.textContent),
          rows:rows.map(b => b.dataset.slbKit),
          playable:[...o.querySelectorAll('.slb-item:not(.slb-notdl) [data-slb-kit]')].map(b => b.dataset.slbKit),
          available:window.sparkDrumKitsV1.kits(),
          installed:(await window.sparkKitLoader.listInstalled()).map(k => k.id)
        };
      });
      if (stage === 'before') initialDrums = r.available.slice();
      const expected = new Set([...initialDrums, ...expectedDrums]);
      assert.equal(r.title, r.chip, stage + ': title and All Kits differ');
      assert.equal(r.title, expected.size, stage + ': count differs from catalog');
      assert.equal(r.rows.length, expected.size, stage + ': rendered rows differ');
      assert.deepEqual([...r.rows].sort(), [...expected].sort());
      assert.deepEqual([...r.playable].sort(), [...new Set([...initialDrums, ...installedDrum])].sort(), stage + ': playable kits differ');
      return { stage, title:r.title, chip:r.chip, playable:r.playable.length, installed:r.installed };
    }

    await check('drum kit chooser title and All Kits count match before downloading', () => countSnapshot('before'));

    await check('engine progress displays and cancelled download resumes with saved bytes', async () => {
      const kit = manifest.kits.find(k => k.id === 'trap');
      const firstBytes = Math.floor(kit.totalBytes * 0.6);
      const resumedBytes = Math.floor(kit.totalBytes * 0.8);
      controlled = { id:'trap', log:[], responses:[], firstBytes, resumedBytes, attempt:0 };
      try {
        await fp.evaluate(() => {
          for (const o of document.querySelectorAll('.slb-overlay')) o.hidden = true;
          window.sparkLibraryBrowserV1.openLibrary({ tab:'catalog' });
          window.__fetchBeforeDownload = window.fetch;
          window.__downloadCallbacks = [];
          const ld = window.sparkKitLoader;
          window.__originalDownload = ld.download;
          ld.download = function (id, opts) {
            const copy = Object.assign({}, opts);
            for (const key of ['onProgress', 'onFileProgress']) {
              copy[key] = function (...args) {
                const info = key === 'onProgress' ? args[0] : args[1];
                window.__downloadCallbacks.push({ key, loaded:info && info.loaded, total:info && info.total, phase:info && info.phase });
                if (opts && typeof opts[key] === 'function') return opts[key](...args);
              };
            }
            return window.__originalDownload.call(this, id, copy);
          };
        });
        await fp.waitForTimeout(500);
        const card = '[data-slb-kit-card="trap"]';
        await fp.locator(card + ' [data-slb-download]').evaluate(b => b.click());
        async function waitProgress(bytes) {
          const pct = Math.round(bytes / kit.totalBytes * 100);
          await fp.waitForFunction(({card,pct}) => {
            const p = document.querySelector(card + ' [data-slb-progress]');
            return p && Number(p.getAttribute('aria-valuenow')) === pct;
          }, {card,pct});
          return fp.locator(card + ' [data-slb-progress]').evaluate(p => ({ text:p.textContent, now:Number(p.getAttribute('aria-valuenow')), visible:p.getBoundingClientRect().width > 0 }));
        }
        const first = await waitProgress(firstBytes);
        assert(first.visible && first.now > 0 && first.now < 100, JSON.stringify(first));
        assert.equal(await fp.evaluate(() => window.fetch === window.__fetchBeforeDownload), true);

        const cancel = fp.locator(card + ' [data-slb-cancel-download="trap"]');
        const size = await cancel.evaluate(b => { const r=b.getBoundingClientRect(); return {w:r.width,h:r.height}; });
        assert(size.w >= 43.5 && size.h >= 43.5, JSON.stringify(size));
        await cancel.evaluate(b => b.click());
        await fp.waitForSelector(card + ' [data-slb-download="trap"]');
        const cancelled = await fp.evaluate(async () => ({
          installed:(await window.sparkKitLoader.listInstalled()).map(k => k.id),
          failed:window.sparkLibraryBrowserV1.state().failed.trap,
          progress:document.querySelectorAll('[data-slb-progress="trap"]').length
        }));
        assert.deepEqual(cancelled.installed, []);
        assert.match(cancelled.failed, /cancelled/i);
        assert.equal(cancelled.progress, 0);
        for (const res of controlled.responses) res.destroy();
        await fp.evaluate(() => { window.__downloadCallbacks = []; });

        await fp.locator(card + ' [data-slb-download="trap"]').evaluate(b => b.click());
        const resumed = await waitProgress(resumedBytes);
        assert(resumed.visible && resumed.now > first.now, JSON.stringify({first,resumed}));
        const callbacks = await fp.evaluate(() => window.__downloadCallbacks);
        assert.equal(callbacks[0].loaded, firstBytes, JSON.stringify(callbacks));
        assert(callbacks.some(c => c.key === 'onProgress') && callbacks.some(c => c.key === 'onFileProgress'), JSON.stringify(callbacks));
        assert.equal(controlled.log.length, 2, JSON.stringify(controlled.log));
        assert.equal(controlled.log[1].range, 'bytes=' + firstBytes + '-');
        assert.equal(controlled.log[1].status, 206);
        assert.equal(await fp.evaluate(() => window.fetch === window.__fetchBeforeDownload), true);

        controlled.responses[controlled.responses.length - 1].end(controlled.remainder);
        await fp.waitForFunction(() => window.sparkLibraryBrowserV1.state().installed.includes('trap'));
        for (const d of kit.inventory.drumKits) installedDrum.add(d.name);
        return { first, resumed, range:controlled.log[1], cancelSize:size };
      } finally {
        if (controlled) for (const res of controlled.responses) if (!res.writableEnded) res.destroy();
        controlled = null;
        await fp.evaluate(() => {
          if (window.__originalDownload) window.sparkKitLoader.download = window.__originalDownload;
          delete window.__originalDownload;
        });
      }
    });

    await check('drum kit chooser title and All Kits count match after partial and full downloads', async () => {
      const out = [await countSnapshot('partial')];
      await fp.evaluate(async ids => {
        for (const o of document.querySelectorAll('.slb-overlay')) o.hidden = true;
        window.sparkLibraryBrowserV1.openLibrary({ tab:'catalog' });
        for (const id of ids) {
          if (!(await window.sparkLibraryBrowserV1.downloadKit(id))) throw new Error('Download failed: ' + id);
        }
      }, manifest.kits.map(k => k.id).filter(id => id !== 'trap'));
      for (const n of expectedDrums) installedDrum.add(n);
      out.push(await countSnapshot('after'));
      const search = await fp.evaluate(() => {
        const s = document.getElementById('slbKitSearch');
        s.value = 'Trap: ATL Midnight'; s.dispatchEvent(new Event('input', {bubbles:true}));
        const o = document.getElementById('slbKitChooser');
        return { title:o.querySelector('.slb-head h2 .slb-sub').textContent, chip:o.querySelector('[data-slb-cat="all"] .slb-n').textContent, rows:o.querySelectorAll('[data-slb-kit]').length };
      });
      assert.deepEqual(search, {title:'  1 kit',chip:'1',rows:1});
      return out;
    });
  } finally {
    if (fresh) await fresh.ctx.close();
  }


  await check('every project-load path shows the missing-kit prompt above the tour', async () => {
    const f=await open();
    const pg=f.page, seen=[];
    try{
      await f.ctx.addInitScript(() => {
        window.__projectLoads=[];
        window.addEventListener('spark:project-loaded',e=>window.__projectLoads.push(e.detail&&e.detail.source));
      });
      await pg.reload({waitUntil:'load',timeout:60000});
      const ready=async()=>{
        await pg.waitForFunction(()=>window.galaSparkLab&&window.sparkProjectsV1&&window.sparkKitLibraryV1&&window.sparkLibraryBrowserV1);
        await pg.waitForTimeout(1200);
      };
      await ready();

      const project={
        format:'spark-project-v1',
        project:{title:'Missing kit regression',P:{key:0,scale:'Major',prog:'I–V–vi–IV (pop)',tempo:96},
          tracks:[{id:'missing1',name:'Keys',role:'keys',inst:'Lo-Fi Dusty Rhodes',vol:0.8,mute:false,solo:false,events:[[0,60]],
            kitRef:{kitId:'lofi',kitVersion:'1.0.1',soundId:'x'}}],kit:'Spark Kit'}
      };
      const clear=()=>pg.evaluate(async()=>{
        window.dispatchEvent(new CustomEvent('spark:project-loaded',{detail:{snap:{tracks:[]}}}));
        await new Promise(r=>setTimeout(r,300));
        const e=document.getElementById('slbMissing');if(e)e.remove();
        window.__projectLoads=[];
      });
      const expectPrompt=async(label,reload=false)=>{
        if(reload)await ready();
        try{await pg.waitForSelector('#slbMissing',{timeout:10000});}
        catch(e){throw new Error(label+': missing-kit prompt did not appear; '+JSON.stringify(await pg.evaluate(()=>({
          loads:window.__projectLoads,tracks:window.galaSparkLab.getTracks().map(t=>({inst:t.inst,kitRef:t.kitRef}))}))));}
        await pg.waitForTimeout(300);
        const r=await pg.evaluate(()=>{
          const box=document.getElementById('slbMissing'),btn=box&&box.querySelector('[data-slb="missing-download"]');
          for(const id of ['ftShade','ftRing','ftCard']){const e=document.getElementById(id);if(e)e.remove();}
          const shade=document.createElement('div');shade.id='ftShade';
          shade.style.cssText='position:fixed;inset:0;z-index:2147482000';document.body.appendChild(shade);
          const rect=btn.getBoundingClientRect(),hit=document.elementFromPoint(rect.left+rect.width/2,rect.top+rect.height/2);
          const out={text:box.textContent,hit:!!hit&&btn.contains(hit),z:Number(getComputedStyle(box).zIndex),loads:window.__projectLoads.slice()};
          shade.remove();
          return out;
        });
        assert(r.text.toLowerCase().includes('lo-fi'),label+' '+JSON.stringify(r));
        assert(r.hit&&r.z>2147482000,label+' '+JSON.stringify(r));
        assert(r.loads.length>0,label+' did not emit spark:project-loaded '+JSON.stringify(r));
        if(label!=='engine openFile deferred'){
          const refs=await pg.evaluate(()=>window.galaSparkLab.getTracks().map(t=>t.kitRef&&t.kitRef.kitId).filter(Boolean));
          assert.deepEqual(refs,['lofi'],label+' removed the saved kit reference');
        }
        seen.push(label);
      };

      const importMissing=()=>pg.evaluate(p=>{
        const r=window.sparkProjectsV1.importSparkJson(JSON.stringify(p));
        if(!r.ok)throw new Error(r.error);
        return window.sparkProjectsV1.getActiveId();
      },project);

      await clear();
      const importedId=await importMissing();
      await expectPrompt('Projects import');

      await pg.evaluate(()=>window.sparkProjectsV1.createProject({title:'Clean song'}));
      await pg.waitForFunction(()=>!document.getElementById('slbMissing'));
      await clear();
      await pg.evaluate(id=>window.sparkProjectsV1.openProject(id),importedId);
      await expectPrompt('Projects open');

      await pg.evaluate(()=>{window.galaSparkLab.saveProj();window.sparkProjectsV1.saveActiveNow({skipCloud:true});});
      await pg.reload({waitUntil:'load',timeout:60000});
      await expectPrompt('autosave restore',true);

      // Create an engine file from the imported song, then switch to a clean song.
      const bytes=await pg.evaluate(()=>{
        const u=window.sparkEngineDec10.project.exportFile({name:'Missing kit engine file'});
        let s='';for(let i=0;i<u.length;i++)s+=String.fromCharCode(u[i]);return btoa(s);
      });
      await pg.evaluate(()=>window.sparkProjectsV1.createProject({title:'Clean song before engine open'}));
      await pg.waitForFunction(()=>!document.getElementById('slbMissing'));
      await clear();
      await Promise.all([
        pg.waitForNavigation({waitUntil:'load',timeout:60000}),
        pg.evaluate(b64=>{
          const u=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
          return window.sparkEngineDec10.project.openFile(u);
        },bytes)
      ]);
      await expectPrompt('engine openFile with reload',true);

      await pg.evaluate(()=>window.sparkProjectsV1.createProject({title:'Clean song before deferred open'}));
      await pg.waitForFunction(()=>!document.getElementById('slbMissing'));
      await clear();
      await pg.evaluate(async b64=>{
        const u=Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
        await window.sparkEngineDec10.project.openFile(u,{reload:false});
      },bytes);
      await expectPrompt('engine openFile deferred');
      await pg.reload({waitUntil:'load',timeout:60000});
      await expectPrompt('engine openFile deferred reload',true);

      await pg.evaluate(()=>window.sparkProjectsV1.createProject({title:'Clean song before jam'}));
      await pg.waitForFunction(()=>!document.getElementById('slbMissing'));
      await clear();
      await Promise.all([
        pg.waitForNavigation({waitUntil:'load',timeout:60000}),
        pg.evaluate(p=>{
          window.GALA_SPARK_JAM_V1.openFile(new File([JSON.stringify({format:'SPARK-JAM',version:1,title:'Missing kit jam',project:p.project})],'test.jam'));
        },project)
      ]);
      await expectPrompt('.jam open',true);

      await pg.evaluate(()=>window.sparkProjectsV1.createProject({title:'Clean song before cloud'}));
      await pg.waitForFunction(()=>!document.getElementById('slbMissing'));
      await clear();
      const cloud=await pg.evaluate(async p=>{
        // Cloud responses are local mocks; no network request leaves the browser.
        const original=window.fetch;
        const id=window.sparkProjectsV1.getActiveId();
        const now=Date.now()+60000;
        const cloudSnap={...p.project,id,title:'Cloud missing kit',createdAt:now,updatedAt:now};
        cloudSnap.tracks=cloudSnap.tracks.map(t=>({...t,events:[[0,60]]}));
        // Use a separate cloud-only project as well as an active-project update.
        const makeDoc=s=>({fields:{
          id:{stringValue:s.id},title:{stringValue:s.title},
          createdAt:{integerValue:String(s.createdAt)},updatedAt:{integerValue:String(s.updatedAt)},
          payload:{stringValue:JSON.stringify({P:s.P,tracks:s.tracks,kit:s.kit,timelineBars:8,meter:'4/4'})}
        }});
        const other={...cloudSnap,id:'cloud-only-missing',title:'Cloud-only missing kit'};
        const oldSession=localStorage.getItem('spark-firebase-auth-session-v1');
        localStorage.setItem('spark-firebase-auth-session-v1',JSON.stringify({idToken:'local-test',refreshToken:'local-test',localId:'local-user',expiresAt:Date.now()+864e5}));
        let mode='other';
        window.fetch=function(url,opts){
          const u=String(url&&url.url||url);
          if(u.startsWith('https://firestore.googleapis.com/')){
            const method=(opts&&opts.method)||'GET';
            if(method==='GET'&&u.includes('/projects?'))return Promise.resolve(new Response(JSON.stringify({documents:[makeDoc(mode==='active'?cloudSnap:other)]}),{status:200,headers:{'Content-Type':'application/json'}}));
            if(method==='GET')return Promise.resolve(new Response(JSON.stringify(makeDoc(cloudSnap)),{status:200}));
            return Promise.resolve(new Response('{}',{status:200}));
          }
          return original.apply(this,arguments);
        };
        try{
          // Pull a project that exists only in the mocked cloud, then open it.
          mode='other';
          const status=await window.sparkProjectsV1.syncNow({silent:true});
          // Evict its local body so opening it must fetch the song from the cloud.
          for(const k of Object.keys(localStorage)){
            if(k.endsWith(other.id)){
              try{const v=JSON.parse(localStorage.getItem(k));if(v&&v.id===other.id&&Array.isArray(v.tracks))localStorage.removeItem(k);}catch(_){}
            }
          }
          const previousFetch=window.fetch;
          window.fetch=function(url,opts){
            const u=String(url&&url.url||url);
            if(u.startsWith('https://firestore.googleapis.com/')&&u.endsWith('/'+other.id)){
              return Promise.resolve(new Response(JSON.stringify(makeDoc(other)),{status:200}));
            }
            return previousFetch.apply(this,arguments);
          };
          await window.sparkProjectsV1.openProject(other.id);
          return {status,id:other.id,loads:window.__projectLoads.slice()};
        }finally{
          window.fetch=original;
          if(oldSession===null)localStorage.removeItem('spark-firebase-auth-session-v1');else localStorage.setItem('spark-firebase-auth-session-v1',oldSession);
        }
      },project);
      assert(cloud.loads.length>0,'cloud sync '+JSON.stringify(cloud));
      await expectPrompt('cloud project restore');
      return seen;
    }finally{await f.ctx.close();}
  });

  await check('axe-core: library, kit chooser and instrument picker', async () => {
    const axePath=[process.env.AXE_PATH,'/tmp/spark-axe-copy/axe.min.js','/workspace/cap-social/app/node_modules/axe-core/axe.min.js'].filter(Boolean).find(p=>fs.existsSync(p))
      || (()=>{try{return require.resolve('axe-core/axe.min.js');}catch(_){return null;}})();
    const r=await page.evaluate(async source=>{
      if(source&&!window.axe){(0,eval)(source);}
      const out=[];
      const views=[
        ['slbLibrary',()=>window.sparkLibraryBrowserV1.openLibrary({tab:'catalog'})],
        ['slbKitChooser',()=>window.sparkLibraryBrowserV1.openKitChooser()],
        ['slbPicker',()=>window.sparkLibraryBrowserV1.openPicker()]
      ];
      for(const [id,show] of views){
        for(const o of document.querySelectorAll('.slb-overlay'))o.hidden=true;
        await show();await new Promise(r=>setTimeout(r,600));
        const root=document.getElementById(id);
        const controls=[...root.querySelectorAll('button, input, select, [role=button]')].filter(e=>{
          const q=e.getBoundingClientRect(),s=getComputedStyle(e);
          return q.width>0&&q.height>0&&s.visibility!=='hidden'&&s.display!=='none';
        });
        const small=controls.filter(e=>{const q=e.getBoundingClientRect();return q.width<43.5||q.height<43.5;})
          .map(e=>({text:(e.getAttribute('aria-label')||e.textContent||'').trim().slice(0,60),w:+e.getBoundingClientRect().width.toFixed(1),h:+e.getBoundingClientRect().height.toFixed(1)}));
        let violations=[],incomplete=[],passed=[];
        if(window.axe){
          const a=await window.axe.run(root,{rules:{'label-content-name-mismatch':{enabled:true}},resultTypes:['violations','incomplete','passes']});
          const brief=v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>n.target.join(' ')).slice(0,12),count:v.nodes.length});
          violations=a.violations.map(brief);incomplete=a.incomplete.filter(v=>v.id==='label-content-name-mismatch').map(brief);
          passed=a.passes.filter(v=>v.id==='label-content-name-mismatch').map(v=>v.nodes.length);
        }
        out.push({id,controls:controls.length,small,violations,incomplete,passed});
      }
      for(const o of document.querySelectorAll('.slb-overlay'))o.hidden=true;
      window.sparkLibraryBrowserV1.openLibrary({tab:'catalog'});
      await new Promise(r=>setTimeout(r,300));
      const cards=[...document.querySelectorAll('#slbLibrary button[data-slb-detail]')].map(b=>({
        visible:b.innerText.replace(/\s+/g,' ').trim(),label:b.getAttribute('aria-label')
      }));
      document.getElementById('slbLibrary').hidden=true;
      return {out,cards,axe:window.axe?window.axe.version:null};
    },axePath?fs.readFileSync(axePath,'utf8'):null);
    assert(r.cards.length>0);
    const cardNames=await (async()=>{
      await pgOpenLibrary();
      const loc=page.locator('#slbLibrary button[data-slb-detail]');
      const names=[];
      for(let i=0;i<await loc.count();i++)names.push(await loc.nth(i).ariaSnapshot());
      await page.evaluate(()=>{document.getElementById('slbLibrary').hidden=true;});
      return names;
    })();
    async function pgOpenLibrary(){
      await page.evaluate(()=>window.sparkLibraryBrowserV1.openLibrary({tab:'catalog'}));
      await page.waitForTimeout(300);
    }
    const norm=s=>s.replace(/\s+/g,' ').trim().toLowerCase();
    r.cards.forEach((c,i)=>{
      assert(norm(c.label||cardNames[i]||'').includes(norm(c.visible).slice(0,Math.min(norm(c.visible).length,40))),JSON.stringify({c,name:cardNames[i]}));
      assert(norm(c.label||cardNames[i]||'').includes(norm(c.visible)),JSON.stringify({c,name:cardNames[i]}));
    });
    const violations=r.out.flatMap(v=>v.violations.map(x=>({view:v.id,...x})));
    assert.deepEqual(violations,[],JSON.stringify(violations));
    assert.deepEqual(r.out.flatMap(v=>v.small.map(s=>({view:v.id,...s}))),[]);
    assert(r.axe,'axe-core is required; set AXE_PATH to axe.min.js');
    return {axe:r.axe,views:r.out.map(v=>({view:v.id,controls:v.controls,violations:v.violations.length,labelPasses:v.passed[0]||0,incomplete:v.incomplete.length}))};
  });
  await check('zero off-site requests',async()=>assert.deepEqual(external,[]));
  await browser.close();
  return results;
}

const requests=[];
let controlled=null;
(async()=>{
 const srv=http.createServer((req,res)=>{
   const p=decodeURIComponent((req.url||'/').split('?')[0]);requests.push(p);
   if(controlled&&p==='/kits/'+controlled.id+'/kit.json'){
     const c=controlled,buf=fs.readFileSync(path.join(ROOT,p));
     c.attempt++;
     const range=req.headers.range||null;
     const start=range?Number(/^bytes=(\d+)-$/.exec(range)[1]):0;
     const status=range?206:200;
     c.log.push({range,status});c.responses.push(res);
     const headers={'Content-Type':'application/json','Content-Length':buf.length-start,'Cache-Control':'no-store'};
     if(range)headers['Content-Range']='bytes '+start+'-'+(buf.length-1)+'/'+buf.length;
     res.writeHead(status,headers);
     const until=c.attempt===1?c.firstBytes:c.resumedBytes;
     c.remainder=buf.subarray(until);
     res.write(buf.subarray(start,until));
     return;
   }
   let f=path.join(ROOT,p==='/'?'index.html':p);
   if(p==='/gala-infinity.json'){res.writeHead(200,{'Content-Type':'application/json'});res.end('{}');return;}
   if(!f.startsWith(ROOT)||!fs.existsSync(f)){res.writeHead(404);res.end('not found');return;}
   if(fs.statSync(f).isDirectory())f=path.join(f,'index.html');
   res.writeHead(200,{'Content-Type':MIME[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'});
   fs.createReadStream(f).pipe(res);
 });
 await new Promise(r=>srv.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+srv.address().port+'/';
 const arg=process.argv[2]||'all';
 try{
   for(const d of arg==='all'?['desktop','iphone']:[arg]){
     const r=await run(d,base);
     console.log('TOTAL',d,r.filter(x=>x.ok).length+'/'+r.length);
     if(r.some(x=>!x.ok))process.exitCode=1;
   }
 }finally{srv.close();}
})().catch(e=>{console.error(e);process.exit(1);});
