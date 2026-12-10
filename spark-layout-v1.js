/* SPARK LAYOUT v1.0.0 — Spark Design, Dec 10, 2026. Proposal, not deployed (Muse owns deploys).
   Spark Mobile and Spark Desktop: two interfaces, ONE engine and ONE project format.
   - Auto (default) picks the layout from screen size + input type:
       Mobile  when the viewport is 900px wide or less, or a touch-only device (pointer:coarse + hover:none)
               whose short side is 600px or less (a phone held sideways);
       Desktop otherwise (laptops, desktops, tablets).
   - A manual switch (Auto / Mobile / Desktop) is saved on this device only: localStorage "sparkLayoutV1".
   - URL override for one page load: ?layout=mobile | desktop | auto. It WINS over the saved switch and is
     not saved (handy for tests and support links). Choosing a layout in Settings removes the URL flag.
   - When the chosen layout already matches the screen (the normal case), this script changes NOTHING.
     Only when a layout is forced against the screen (Desktop on a phone, Mobile on a wide screen) does it
     re-evaluate the page's own width media queries (CSS @media rules and window.matchMedia) against a
     virtual width, so every rung's existing phone/desktop CSS and JS is reused as-is — no CSS or engine code is forked.
   Must load in <head>, before the studio scripts, so their matchMedia checks see the chosen layout.
   No network, no tracking. */
(function(){
'use strict';
var KEY='sparkLayoutV1', PHONE_MAX=900;
var nativeMM=window.matchMedia?window.matchMedia.bind(window):null;
function urlChoice(){ try{ var v=(new URLSearchParams(location.search).get('layout')||'').toLowerCase(); return (v==='mobile'||v==='desktop'||v==='auto')?v:null; }catch(e){ return null; } }
function savedChoice(){ try{ var v=localStorage.getItem(KEY); return (v==='mobile'||v==='desktop')?v:'auto'; }catch(e){ return 'auto'; } }
var URLC=urlChoice();
function choice(){ return URLC||savedChoice(); }
function nm(q){ try{ return nativeMM?nativeMM(q).matches:false; }catch(e){ return false; } }
var W0=window.innerWidth||document.documentElement.clientWidth||1024, H0=window.innerHeight||768;
function autoLayout(){
  if(W0<=PHONE_MAX) return 'mobile';
  if(nm('(pointer:coarse)')&&nm('(hover:none)')&&Math.min(W0,H0)<=600) return 'mobile';
  return 'desktop';
}
var ch=choice(), layout=ch==='auto'?autoLayout():ch;
var nativeLayout=W0<=PHONE_MAX?'mobile':'desktop';
var forced=layout!==nativeLayout;
/* virtual width the page's width queries are evaluated against when forced */
var VW=null, frame=null;
if(forced){
  if(layout==='desktop'){ VW=Math.max(W0,1024);
    /* drop 2: on a touch screen the 'scaled' frame shrinks every control to ~17px; use a PAN frame instead — the Desktop layout is drawn at its real size
       (controls stay >=44px) and the app area pans sideways (#sdApp scrolls; the page itself does not). Scaled stays for mouse/pen screens. */
    frame=(nm('(pointer:coarse)')&&W0<VW)?'pan':'scaled'; }
  else { if(W0<=960){ VW=Math.min(W0,PHONE_MAX); frame='full'; } else { VW=430; frame='narrow'; } }
}
var root=document.documentElement;
root.classList.add('sp-layout-'+layout); root.setAttribute('data-sp-layout',layout); root.setAttribute('data-sp-layout-choice',ch);
if(forced){ root.classList.add('sp-layout-forced'); root.classList.add('sp-frame-'+frame); }

/* ---- width-query evaluation against the virtual width ---- */
var WRE=/\(\s*(min|max)-width\s*:\s*([\d.]+)(px|em|rem)\s*\)/i;
function px(n,u){ n=parseFloat(n); return /r?em/i.test(u)?n*16:n; }
/* returns null when the query has no width feature, else the rewritten query ('' = always, false = never) */
function rewriteOne(q){
  var parts=q.split(/\s+and\s+/i), keep=[], hasW=false, ok=true;
  parts.forEach(function(p){
    var m=p.match(WRE);
    if(m && p.replace(WRE,'').replace(/^\s*(only\s+)?(screen|all)?\s*$/i,'')===''){
      hasW=true; var v=px(m[2],m[3]);
      if(m[1].toLowerCase()==='min'?!(VW>=v):!(VW<=v)) ok=false;
    } else keep.push(p.trim());
  });
  if(!hasW) return null;
  if(!ok) return false;
  return keep.filter(function(k){ return k && !/^(only\s+)?(screen|all)$/i.test(k); }).join(' and ');
}
function rewrite(text){
  var qs=text.split(','), out=[], any=false;
  qs.forEach(function(q){ var r=rewriteOne(q.trim()); if(r===null){ out.push(q.trim()); return; } any=true; if(r===false) return; out.push(r===''?'all':r); });
  if(!any) return null;
  return out.length?out.join(', '):'not all';
}
if(forced && nativeMM){
  window.matchMedia=function(q){
    var r=rewrite(String(q));
    if(r===null) return nativeMM(q);
    var real=nativeMM(r==='not all'?'not all':r);
    return { media:String(q), get matches(){ return r==='not all'?false:(r==='all'?true:real.matches); }, onchange:null,
      addListener:function(f){ try{ real.addListener(f); }catch(e){} }, removeListener:function(f){ try{ real.removeListener(f); }catch(e){} },
      addEventListener:function(t,f){ try{ real.addEventListener(t,f); }catch(e){} }, removeEventListener:function(t,f){ try{ real.removeEventListener(t,f); }catch(e){} },
      dispatchEvent:function(){ return false; } };
  };
}
var done=typeof WeakSet==='function'?new WeakSet():null;
function fixRules(rules){
  if(!rules) return;
  for(var i=0;i<rules.length;i++){
    var r=rules[i];
    if(r.media && r.cssRules && (!done||!done.has(r))){
      if(done) done.add(r);
      var t=r.media.mediaText, n=rewrite(t);
      if(n!==null && n!==t){ try{ r.media.mediaText=n; }catch(e){} }
    }
    if(r.cssRules) fixRules(r.cssRules);
  }
}
function fixSheets(){ if(!forced) return; for(var i=0;i<document.styleSheets.length;i++){ var s=document.styleSheets[i]; try{ fixRules(s.cssRules); }catch(e){} } }
if(forced){
  fixSheets();
  document.addEventListener('DOMContentLoaded',fixSheets);
  window.addEventListener('load',function(){ fixSheets(); setTimeout(fixSheets,1500); });
  try{ new MutationObserver(function(ms){ var hit=false; ms.forEach(function(m){ [].forEach.call(m.addedNodes,function(n){ if(n.nodeName==='STYLE'||n.nodeName==='LINK') hit=true; if(n.nodeName==='LINK') n.addEventListener('load',fixSheets); }); }); if(hit) fixSheets(); }).observe(root,{childList:true,subtree:true}); }catch(e){}
  /* frames: Desktop on a narrow screen is drawn at 1024px and scaled to fit; Mobile on a wide screen is a centred 430px column */
  var st=document.createElement('style'); st.id='spLayoutFrame';
  var css='';
  if(frame==='pan'){
    css='html.sp-frame-pan body.sd-on #sdApp{overflow-x:auto!important;overflow-y:hidden!important;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain}html.sp-frame-pan body.sd-on #sdApp>*{min-width:'+VW+'px!important;box-sizing:border-box}';
  } else if(frame==='scaled'){
    var s=Math.min(1,W0/VW);
    css='html.sp-frame-scaled body.sd-on #sdApp{right:auto!important;bottom:auto!important;width:'+VW+'px!important;height:'+Math.round(H0/s)+'px!important;transform:scale('+s.toFixed(4)+');transform-origin:0 0}';
  } else if(frame==='narrow'){
    css='html.sp-frame-narrow body.sd-on{background:#02040A}html.sp-frame-narrow body.sd-on #sdApp{left:50%!important;right:auto!important;width:'+VW+'px!important;margin-left:-'+(VW/2)+'px;transform:translateZ(0);border-left:1px solid rgba(212,175,55,.35);border-right:1px solid rgba(212,175,55,.35)}';
  }
  st.textContent=css; (document.head||root).appendChild(st);
}
window.sparkLayout={ version:'1.0.0', layout:layout, choice:ch, auto:autoLayout(), forced:forced, virtualWidth:VW, frame:frame,
  source:URLC?'url':(savedChoice()!=='auto'?'saved':'auto'), set:function(c){ if(c!=='auto'&&c!=='mobile'&&c!=='desktop') return false; try{ if(c==='auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY,c); }catch(e){ return false; } try{ var u=new URL(location.href); if(u.searchParams.has('layout')){ u.searchParams.delete('layout'); location.replace(u.toString()); return true; } }catch(e){} location.reload(); return true; },
  refresh:fixSheets };
})();
