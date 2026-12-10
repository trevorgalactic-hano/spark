/* Spark mockup — shared sample project + canvas drawing (all names are SAMPLE data) */
const PROJECT={name:'Neon Skyline (sample)',bpm:96,sig:'4/4',key:'A minor'};
const TRACKS=[
 {id:'drums',name:'Drums',kind:'midi',inst:'Analog Kit',color:'#D4AF37',vol:-4.2,pan:0,m:0,s:0,r:0,lv:[.62,.58],pk:.78,ins:['EQ','Comp'],
  regions:[[3,4,'Verse Beat'],[7,4,'Verse Beat'],[11,4,'Chorus Beat'],[15,4,'Chorus Beat']]},
 {id:'bass',name:'Bass',kind:'midi',inst:'Sub Synth',color:'#22D3EE',vol:-6.0,pan:0,m:0,s:0,r:0,lv:[.55,.52],pk:.68,ins:['EQ','Sat'],
  regions:[[3,8,'Sub Bass'],[11,8,'Sub Bass · Chorus']]},
 {id:'keys',name:'Keys',kind:'midi',inst:'Velvet Piano',color:'#A78BFA',vol:-8.5,pan:-.22,m:0,s:0,r:0,lv:[.44,.40],pk:.6,ins:['EQ','Verb'],sel:1,
  regions:[[1,4,'Intro Pad'],[5,6,'Chords'],[11,8,'Chords · Chorus']]},
 {id:'guitar',name:'Guitar',kind:'audio',inst:'Input 1',color:'#34D399',vol:-9.8,pan:.35,m:1,s:0,r:0,lv:[0,0],pk:0,ins:['Amp','Verb'],
  regions:[[7,4,'Clean Riff'],[11,4,'Clean Riff 2']]},
 {id:'lead',name:'Lead Vocal',kind:'audio',inst:'Input 2',color:'#FB7185',vol:-3.1,pan:0,m:0,s:0,r:1,lv:[.7,.66],pk:.84,ins:['De-ess','Comp'],
  regions:[[7,4,'Verse 1'],[11,4,'Chorus'],[15,4,'Chorus 2']]},
 {id:'bvox',name:'Backing Vox',kind:'audio',inst:'Input 2',color:'#FB923C',vol:-11.4,pan:.18,m:0,s:0,r:0,lv:[.36,.34],pk:.5,ins:['EQ','Verb'],
  regions:[[11,4,'Harmony'],[15,4,'Harmony 2']]},
];
const hash=(n,seed)=>{let x=Math.sin(n*127.1+seed*311.7)*43758.5453;return x-Math.floor(x)};
const hexA=(hex,a)=>{const n=parseInt(hex.slice(1),16);return `rgba(${n>>16},${(n>>8)&255},${n&255},${a})`};
const lighten=(hex,t)=>{const n=parseInt(hex.slice(1),16);const f=c=>Math.round(c+(255-c)*t);return `rgb(${f(n>>16)},${f((n>>8)&255)},${f(n&255)})`};
const seedOf=(t)=>[...t.id].reduce((a,c)=>a+c.charCodeAt(0),0);

function setupCanvas(c,w,h){const dpr=window.devicePixelRatio||1;c.width=Math.round(w*dpr);c.height=Math.round(h*dpr);c.style.width=w+'px';c.style.height=h+'px';const g=c.getContext('2d');g.scale(dpr,dpr);return g}
function rr(g,x,y,w,h,r){g.beginPath();g.roundRect(x,y,w,h,r)}

/* content painters — all driven by absolute bar index so patterns are identical at any zoom */
function paintAudio(g,t,reg,ppb,x0,y0,w,h,bar0,bar1){
  const S=32, seed=seedOf(t), mid=y0+h/2, col=lighten(t.color,.35);
  g.fillStyle=col;
  for(let i=Math.floor(bar0*S);i<bar1*S;i++){
    const ab=i/S, local=ab-reg[0];
    const phrase=Math.pow(Math.abs(Math.sin(Math.PI*local/ (t.id==='guitar'?1:2) +seed)),.7);
    const beat=0.55+0.45*hash(Math.floor(ab*8),seed);
    const gate=hash(Math.floor(ab*2),seed+9)>.12?1:.18;
    const a=Math.min(1,(.12+.88*phrase*beat)*gate)*(0.55+0.45*hash(i,seed+3));
    const bh=Math.max(1.5,a*h*0.92);
    const x=x0+(ab-bar0)*ppb;
    g.globalAlpha=.9;
    g.fillRect(x,mid-bh/2,Math.max(1,ppb/S-.9),bh);
  }
  g.globalAlpha=1;
}
function paintMidi(g,t,reg,ppb,x0,y0,w,h,bar0,bar1){
  const seed=seedOf(t), col=lighten(t.color,.3);
  const note=(ab,len,row,rows,alpha=.95)=>{
    const x=x0+(ab-bar0)*ppb, nw=Math.max(2,len*ppb-1.2), nh=Math.max(2.2,(h-2)/rows-1);
    const y=y0+h-2-(row+1)*((h-2)/rows);
    g.globalAlpha=alpha;rr(g,x,y,nw,nh,1);g.fill();
  };
  g.fillStyle=col;
  const b0=Math.max(Math.floor(bar0),reg[0]), b1=Math.min(Math.ceil(bar1),reg[0]+reg[1]);
  for(let b=b0;b<b1;b++){
    const chorus=/Chorus/.test(reg[2]);
    if(t.id==='drums'){
      for(let s=0;s<16;s++){
        const ab=b+s/16;
        if(s%8===0||(s===6&&b%2)||(s===10&&chorus)) note(ab,.04,0,6);              // kick
        if(s===4||s===12) note(ab,.04,2,6,1);                                       // snare
        if(chorus&&s===14&&b%2) note(ab,.04,2,6,.6);
        if(s%2===0) note(ab,.03,5,6,s%4?0.55:0.85);                                 // hats
        if(chorus&&s===7) note(ab,.03,4,6,.7);
      }
    }else if(t.id==='bass'){
      const roots=[2,2,0,1][b%4]; // A F G pattern → row heights
      const pat=chorus?[0,.375,.5,.875]:[0,.5,.75];
      pat.forEach((o,i)=>note(b+o,(pat[i+1]??1)-o-.04,roots+(i%2?2:0),9));
    }else if(t.id==='keys'){
      const ch=[[2,4,6],[1,3,5],[0,2,4],[1,3,6]][b%4];
      const half=/Pad/.test(reg[2])?1:.5;
      for(let o=0;o<1;o+=half) ch.forEach((r,i)=>note(b+o,half-.04,r+(chorus?1:0),11,.9-i*.08));
    }
  }
  g.globalAlpha=1;
}
/* draw one track's regions into a canvas covering bars [barFrom,barTo) */
function drawLane(c,t,o){
  const {barFrom,barTo,ppb,h,labelH=16,pad=3,sel=false,labelMin=6}=o;
  const w=(barTo-barFrom)*ppb, g=setupCanvas(c,w,h);
  t.regions.forEach((reg,ri)=>{
    const [s,len,name]=reg, e=s+len;
    if(e<=barFrom||s>=barTo) return;
    const x=(s-barFrom)*ppb+1, rw=len*ppb-2, y=pad, rh=h-pad*2;
    const vx0=Math.max(x,0), vx1=Math.min(x+rw,w);
    g.save();rr(g,x,y,rw,rh,6);g.clip();
    const gr=g.createLinearGradient(0,y,0,y+rh);gr.addColorStop(0,hexA(t.color,.26));gr.addColorStop(1,hexA(t.color,.12));
    g.fillStyle=gr;g.fillRect(x,y,rw,rh);const sh=g.createLinearGradient(0,y+labelH,0,y+rh);sh.addColorStop(0,'rgba(255,255,255,.05)');sh.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=sh;g.fillRect(x,y+labelH,rw,rh-labelH);
    const lg=g.createLinearGradient(x,0,x+rw,0);lg.addColorStop(0,hexA(t.color,1));lg.addColorStop(1,hexA(t.color,.78));g.fillStyle=lg;g.fillRect(x,y,rw,labelH);
    g.fillStyle='#07101A';g.font='700 11px Barlow, sans-serif';g.textBaseline='middle';
    const tx=Math.min(Math.max(x+8,labelMin),x+rw-60);
    g.save();g.beginPath();g.rect(vx0,y,vx1-vx0,labelH);g.clip();g.fillText((t.kind==='midi'?'♪ ':'〰 ')+name,tx,y+labelH/2+.5);g.restore();
    g.save();g.beginPath();g.rect(vx0,y+labelH,vx1-vx0,rh-labelH);g.clip();
    const cy=y+labelH+3, ch=rh-labelH-6;
    g.shadowColor=hexA(t.color,.9);g.shadowBlur=5;(t.kind==='audio'?paintAudio:paintMidi)(g,t,reg,ppb,0,cy,rw,ch,barFrom,barTo);g.shadowBlur=0;
    g.restore();g.restore();
    // outline
    rr(g,x+.5,y+.5,rw-1,rh-1,6);g.lineWidth=(sel&&t.sel&&ri===1)?2:1;g.strokeStyle=(sel&&t.sel&&ri===1)?'#F3EAD8':hexA(t.color,.55);g.stroke();
  });
}
/* plasma stereo meter: continuous glowing fill (cyan → gold → red) under a fine scan-line mask */
function drawMeter(c,w,h,lv,pk,opts={}){
  const g=setupCanvas(c,w,h), gap=opts.gap||2, cw=(w-gap)/2;
  const grad=g.createLinearGradient(0,h,0,0);
  grad.addColorStop(0,'#0E9DB8');grad.addColorStop(.45,'#22D3EE');grad.addColorStop(.66,'#D4AF37');grad.addColorStop(.82,'#FFD968');grad.addColorStop(.92,'#FF8A5C');grad.addColorStop(1,'#FF3E56');
  for(let ch=0;ch<2;ch++){
    const x=ch*(cw+gap);
    g.fillStyle='rgba(120,150,230,.10)';rr(g,x,0,cw,h,2);g.fill();         // well
    const fh=Math.max(0,Math.min(1,lv[ch]))*h;
    if(fh>0){
      g.save();g.shadowColor=lv[ch]>.8?'rgba(255,140,100,.85)':lv[ch]>.62?'rgba(212,175,55,.8)':'rgba(34,211,238,.85)';g.shadowBlur=8;
      g.fillStyle=grad;rr(g,x,h-fh,cw,fh,2);g.fill();g.restore();
      // plasma core highlight
      const core=g.createLinearGradient(x,0,x+cw,0);core.addColorStop(0,'rgba(255,255,255,0)');core.addColorStop(.5,'rgba(255,255,255,.38)');core.addColorStop(1,'rgba(255,255,255,0)');
      g.fillStyle=core;g.fillRect(x,h-fh,cw,fh);
    }
    if(pk>0){g.save();g.shadowColor='#fff';g.shadowBlur=6;g.fillStyle='#F3EAD8';g.fillRect(x,h-pk*h-1,cw,2);g.restore()}
    // scan-line mask
    g.globalCompositeOperation='destination-out';
    for(let y=h-(opts.step||4);y>0;y-=(opts.step||4)){g.fillStyle='rgba(0,0,0,.55)';g.fillRect(x,y,cw,1)}
    g.globalCompositeOperation='source-over';
  }
}
/* orbital knob: gimbal ring, tick dots, glowing value arc, planet indicator on the ring */
let _kid=0;
function knobSVG(v,size=34,color='#22D3EE',unipolar=false){
  const id='k'+(++_kid), R=size/2-2.5, cx=size/2, cy=size/2, a0=-135, a1=135;
  const pt=(a,rad=R)=>[cx+rad*Math.sin(a*Math.PI/180),cy-rad*Math.cos(a*Math.PI/180)];
  const arc=(from,to,rad=R)=>{const [x0,y0]=pt(from,rad),[x1,y1]=pt(to,rad);return `M${x0.toFixed(2)} ${y0.toFixed(2)} A${rad} ${rad} 0 ${Math.abs(to-from)>180?1:0} ${to>from?1:0} ${x1.toFixed(2)} ${y1.toFixed(2)}`};
  const ang=unipolar?a0+v*(a1-a0):v*a1, base=unipolar?a0:0;
  const [px,py]=pt(ang), [ix,iy]=pt(ang,R*0.5), [jx,jy]=pt(ang,R*0.78);
  const sw=Math.max(2,size/16);
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" overflow="visible">
   <defs><radialGradient id="${id}" cx="35%" cy="28%" r="85%"><stop offset="0" stop-color="#34487D"/><stop offset="1" stop-color="#0A1226"/></radialGradient>
   <filter id="${id}f" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${(size/22).toFixed(1)}" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>
   <circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="rgba(140,170,255,.22)" stroke-width="1" stroke-dasharray="1 3.2"/>
   <path d="${arc(a0,a1)}" stroke="#1F2B4D" stroke-width="${sw}" fill="none" stroke-linecap="round"/>
   ${Math.abs(ang-base)>1?`<path d="${arc(Math.min(base,ang),Math.max(base,ang))}" stroke="${color}" stroke-width="${sw}" fill="none" stroke-linecap="round" filter="url(#${id}f)"/>`:''}
   <circle cx="${cx}" cy="${cy}" r="${R-sw-1.5}" fill="url(#${id})" stroke="rgba(212,175,55,.55)" stroke-width="1"/>
   <line x1="${ix.toFixed(2)}" y1="${iy.toFixed(2)}" x2="${jx.toFixed(2)}" y2="${jy.toFixed(2)}" stroke="#F3EAD8" stroke-width="${Math.max(1.5,size/20)}" stroke-linecap="round"/>
   <circle cx="${px.toFixed(2)}" cy="${py.toFixed(2)}" r="${Math.max(2,size/12)}" fill="#fff" stroke="${color}" stroke-width="1.2" filter="url(#${id}f)"/></svg>`;
}
const KNOB_DEFS='';
/* deep-space starfield, drawn once (static). Twinkle is a separate CSS layer that reduced-motion disables. */
function drawStars(c,w,h,count=260){
  const g=setupCanvas(c,w,h);
  for(let i=0;i<count;i++){
    const x=hash(i,1)*w,y=hash(i,2)*h,r=hash(i,3);
    const tint=hash(i,4);const col=tint<.15?'255,233,166':tint<.4?'191,243,255':'255,255,255';
    g.fillStyle=`rgba(${col},${(0.12+r*0.4).toFixed(2)})`;           // kept faint: stars never exceed ~50% alpha
    g.beginPath();g.arc(x,y,0.4+r*0.9,0,7);g.fill();
  }
}
/* energy-cell pad: glass cell with radial core glow; lit = bright core, ring */
function padHTML(label,color,level,keyLabel){
  const a=level; // 0..1
  return `<button class="pad" style="--pc:${color};--pl:${a}"><span class="core"></span><span class="ring"></span><span class="pl">${label}</span><span class="pk">${keyLabel}</span></button>`;
}
const ICON={
 play:'<svg viewBox="0 0 24 24" width="20" height="20"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg>',
 stop:'<svg viewBox="0 0 24 24" width="18" height="18"><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor"/></svg>',
 rec:'<svg viewBox="0 0 24 24" width="18" height="18"><circle cx="12" cy="12" r="6.5" fill="currentColor"/></svg>',
 loop:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 2l3 3-3 3"/><path d="M4 11V9a4 4 0 014-4h12"/><path d="M7 22l-3-3 3-3"/><path d="M20 13v2a4 4 0 01-4 4H4"/></svg>',
 back:'<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><rect x="5" y="6" width="2.2" height="12" rx="1"/><path d="M19 6v12L9 12z"/></svg>',
 metro:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8L14.5 4h-5z"/><path d="M12 16l4-8"/></svg>',
 inf:'<svg viewBox="0 0 32 16" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M16 8c-2-3.5-4.5-5.5-7.5-5.5C5 2.5 2.5 5 2.5 8s2.5 5.5 6 5.5c3 0 5.5-2 7.5-5.5s4.5-5.5 7.5-5.5c3.5 0 6 2.5 6 5.5s-2.5 5.5-6 5.5c-3 0-5.5-2-7.5-5.5z"/></svg>',
};
function fmtDb(v){return v<=-60?'-∞':(v>0?'+':'')+v.toFixed(1)}
