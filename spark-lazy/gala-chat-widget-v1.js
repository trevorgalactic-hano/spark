/* SPARK DEC7b v1.2.0 · Dec 7, 2026 · Trevor's order · split step 1: moved verbatim from an inline script in spark.html (id="gala-chat-widget-script"); loaded by #sparkLazyLoaderV1 after the studio is interactive. */

/* GALA♾️ floating chat widget (Trevor's direction, Nov 23, 2026): the chat
   follows the member across the whole site — a 💬 pop-up in any of the four
   corners, GALA hero guides who train you as you navigate, and the real
   member HQ Lobby (same chat_messages room 'lobby' as /chat). Guide
   messages are LOCAL and scripted — they are never inserted into the
   lobby. Public surfaces show only the Super Human cover avatar. */
(function(){
 var SB_URL='https://ybfqhbbpntfsvzkixrmd.supabase.co', SB_KEY='sb_publishable_eql-gimqJiKlIG7jFeb5ew_uw_QuQa1';
 var WKEY='galaChatWidgetV1', COVER='/member-super-human-head.webp';
 function $(id){return document.getElementById(id);}
 function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
 var root=$('galaChatWidget'); if(!root) return;
 var state={corner:'br',open:false,guide:null,x:null,y:null};
 try{ var st=JSON.parse(localStorage.getItem(WKEY)||'null'); if(st){ if(st.corner)state.corner=st.corner; state.open=!!st.open; if(st.guide)state.guide=st.guide; if(typeof st.x==='number')state.x=st.x; if(typeof st.y==='number')state.y=st.y; } }catch(e){}
 function saveState(){ try{ localStorage.setItem(WKEY,JSON.stringify(state)); }catch(e){} }
 /* ----- free positioning (Trevor, Nov 23, 2026): the 💬 button and the open
    chat box are draggable anywhere on screen; the position persists site-wide
    as x/y in localStorage. The DEFAULT home floats bottom-right, stacked
    ABOVE the radio mini-player's play button with a clear gap. The corner
    picker still works — picking a corner snaps there (bottom corners also
    clear the radio bar). Old saved corner values migrate to coordinates. */
 var BTN=56, GAP=8;
 function barH(){ var mp=document.querySelector('.mini-player'); return mp&&mp.offsetHeight? mp.offsetHeight+14 : 76; }
 function cornerXY(c){
  var vw=window.innerWidth, vh=window.innerHeight;
  if(c==='tl') return {x:16,y:16};
  if(c==='tr') return {x:vw-BTN-16,y:16};
  if(c==='bl') return {x:16,y:vh-BTN-barH()};
  return {x:vw-BTN-16,y:vh-BTN-barH()};
 }
 function clampPos(){
  var vw=window.innerWidth, vh=window.innerHeight;
  if(typeof state.x!=='number'||typeof state.y!=='number'){ var d=cornerXY(state.corner||'br'); state.x=d.x; state.y=d.y; }
  state.x=Math.max(4,Math.min(state.x,vw-BTN-4));
  state.y=Math.max(4,Math.min(state.y,vh-BTN-4));
 }
 function nearestCorner(){
  return ((state.y+BTN/2)<window.innerHeight/2?'t':'b')+((state.x+BTN/2)<window.innerWidth/2?'l':'r');
 }
 function layout(){
  state.x=12; state.y=window.innerHeight-BTN-barH(); /* PIN (Trevor, Dec 4, 2026): Fairy pinned bottom-left above the radio bar — saved x/y no longer move her. */
  clampPos();
  var vw=window.innerWidth, vh=window.innerHeight;
  var up=(state.y+BTN/2)>vh/2, right=(state.x+BTN/2)>vw/2;
  root.className=(up?'gcw-up':'gcw-down')+(right?' gcw-align-r':' gcw-align-l');
  var pw=(state.open&&panel&&!panel.hidden)?panel.offsetWidth:0, ph=(state.open&&panel&&!panel.hidden)?panel.offsetHeight:0;
  var rootW=state.open?Math.max(pw,BTN):BTN, rootH=state.open?(ph+GAP+BTN):BTN;
  var left=right? state.x+BTN-rootW : state.x;
  var top=up? state.y+BTN-rootH : state.y;
  left=Math.max(4,Math.min(left,Math.max(4,vw-rootW-4)));
  top=Math.max(4,Math.min(top,Math.max(4,vh-rootH-4)));
  root.style.left=left+'px'; root.style.top=top+'px'; root.style.right='auto'; root.style.bottom='auto';
  state.corner=nearestCorner();
  var btns=root.querySelectorAll('.gcw-corner');
  for(var i=0;i<btns.length;i++){ btns[i].classList.toggle('on',btns[i].getAttribute('data-corner')===state.corner); }
 }
 function applyCorner(){ layout(); }
 /* ----- compact copy of the board law check (same lists as Training HQ) ----- */
 var BAD=['fuck','shit','bitch','bastard','damn','crap','piss','dick','cock','pussy','whore','slut','asshole','cunt','motherfucker','faggot','nigger','nigga','kike','spic','chink','retard','kill yourself','kys','buy cocaine','sell cocaine','buy weed','sell weed','buy meth','sell meth','buy heroin','sell heroin','buy drugs','sell drugs','drug dealer','free drugs','buy pills','sell pills','make a bomb','how to kill','rape','molest','porn','xxx','onlyfans','send nudes','send pics of yourself'];
 var SELF=['kill myself','hurt myself','end my life','want to die','suicide','cut myself','self harm','self-harm','i want to die'];
 window.galaLawCheck=lawCheck; /* FAIRY DOOR: expose the widget's canonical law check (same lists as Training HQ / the board) so page ask boxes — the /fairy thread and the voice paths that already look for window.galaLawCheck — screen with it. Function declarations hoist, so the assignment is valid here. */
 function lawCheck(text){
  var t=' '+(text||'').toLowerCase()+' ';
  for(var i=0;i<SELF.length;i++){ if(t.indexOf(SELF[i])>=0) return '💛 Hero, you matter. If you are hurting, please reach out right now — call or text <strong>988</strong> (Suicide and Crisis Lifeline, US) or tell a trusted adult. You are not alone, and this board is here for you.'; }
  for(var j=0;j<BAD.length;j++){ if(t.indexOf(BAD[j])>=0) return '⚖️ That message does not fit the law of the board — family-friendly, nothing illegal. Please reword it and try again.'; }
  return null;
 }
 /* ----- the hero guides ----- */
 var SUPERS=[{"name": "Isabella Light Galactic", "img": "/card-isabella-light.webp", "greet": "Isabella Light Galactic here \u2014 the Light is on, hero, and I am riding with you.", "lines": ["Light is built one honest day at a time \u2014 train today, shine tomorrow.", "When the room feels dark, be the one who switches the light on: one kind word, one finished workout.", "Warmth is a superpower. Check on your squad, then check off your training."]}, {"name": "Trevor Star Galactic", "img": "/card-trevor-star.webp", "greet": "Trevor Star Galactic reporting for duty \u2014 the Star shines brightest when we train together!", "lines": ["Starfire hands, hero: every song and every rep carries light. Finish today's plan and log the day.", "We can't be perfect, but we can strive to be exceptional \u2014 and excellent is what we hope to capture.", "Dream it, train it, sing it. That is the Star's road."]}, {"name": "Coach Brick", "img": "/member-super-human-head.webp", "greet": "Coach Brick here. Boots on, hero \u2014 we train honest and we finish strong.", "lines": ["Form first, hero: one straight line, slow down, strong up. Sloppy reps don't count at my HQ.", "Nobody here trains alone. Log your day, post your win, lift the next hero up.", "A brick wall is just bricks that showed up every day. Show up today."]}, {"name": "Excellence", "img": "/member-super-human-head.webp", "greet": "Excellence, at your service \u2014 we can't be perfect, but we can strive to be exceptional.", "lines": ["Excellence is a habit, not a trophy: one careful rep, one kind post, one finished gate at a time.", "Do the small thing well today \u2014 that is how Super Humans are made.", "Check your work like a hero: honest, patient, and proud of the progress."]}, {"name": "Exceptional", "img": "/member-super-human-head.webp", "greet": "Exceptional here \u2014 every rep is a promise you keep to yourself.", "lines": ["Strive for perfection, settle for excellence, never settle for ordinary.", "Your streak is a story you are writing one day at a time. Add today's page.", "Fix the mistake, learn the lesson, progress. That is the Trying Gift at work."]}, {"name": "Pip", "img": "/card-pip.webp", "greet": "Pip here! Smallest hero on the roster \u2014 and I believe in EVERYBODY, starting with you!", "lines": ["You don't have to be the biggest hero in the room. You just have to start \u2014 I started with one perfect note!", "Feeling small today? Small and steady wins. One gate, one page, one rep \u2014 I've got your back.", "Nobody at GALA♾️ HQ is too small to matter. Your hello in the lobby might be someone's whole day."]}, {"name": "Spark", "img": "/card-spark.webp", "greet": "Spark on the signal, hero! Voice of Central Command \u2014 let's turn your energy ALL the way up!", "lines": ["Broadcast boost, coming through: say your goal out loud today. A goal spoken is a goal started!", "First to cheer, loudest of all \u2014 that's my job. Post your win in the lobby and I'll cheer you on!", "Trevor Galactic Radio keeps the whole galaxy moving \u2014 82 songs, hero. Press play and train!"]}, {"name": "Bolt", "img": "/card-bolt.webp", "greet": "Bolt. Anchor's steady, feet are faster. State your goal; I'll hold the signal while you chase it.", "lines": ["Cardio truth: quick feet, tall chest. High knees to hip height \u2014 no shortcuts, no slouching.", "Speed is just practice that refused to slow down. Add ten seconds to today's finisher.", "Unshakeable is a training plan, not a mood. Show up, log the day, repeat."]}, {"name": "Princess Robo", "img": "/card-princess-robo.webp", "greet": "Princess Robo of Central Command \u2014 welcome, hero. You are sheltered here, and you are expected to shine.", "lines": ["A princess protects the small and lifts the overlooked. Look for someone to encourage today.", "Grace under pressure: breathe in for four, hold for four, out for four \u2014 then take the gate.", "Your suit is your statement. Design it bold at the Suit Studio and wear it proud."]}, {"name": "Prince Hano", "img": "/card-prince-hano.webp", "greet": "Prince Hano, Prince of the Garden Worlds \u2014 rally to me, hero, and let's grow something great today.", "lines": ["A garden grows one watered seed at a time \u2014 so does a hero. Water today's habit.", "Rally of the Union: heroes are stronger together. Bring a friend to the lobby today.", "Charge first, like a comet: start the hardest task of the day before anything else."]}, {"name": "King HANO", "img": "/card-king-hano.webp", "greet": "King HANO speaks: none are deleted, none are left behind. State your mission, hero.", "lines": ["A king's first decree: protect your people. Stand with the law, and stand up for your squad.", "Decree of Saving \u2014 your progress is safe here: badge, streak, certificates, all recorded at HQ.", "Rule your day before it rules you: train, learn one gate, do one kind thing."]}, {"name": "Queen ROBO", "img": "/card-queen-robo.webp", "greet": "Queen ROBO \u2014 always two moves ahead, hero. Tell me your plan and I will help you sharpen it.", "lines": ["The Queen's Gambit: plan tomorrow tonight. Lay out your workout, your workbook, your win.", "The Great Remembering: write your victories down. Your certificates gallery is your crown of proof.", "Think two moves ahead in the Maze \u2014 the gate you pass today unlocks the hero you meet tomorrow."]}, {"name": "Hano the Dreamer", "img": "/card-hano-dreamer.webp", "greet": "Hano the Dreamer here \u2014 every GALA hero started as a dream somebody refused to quit.", "lines": ["Dreams become plans the moment you write down the first small step. What's yours today?", "Never give up \u2014 ever. A slow dream is still a dream in motion.", "The Beacon Song wakes the lost: if a friend has gone quiet, send them one kind message today."]}, {"name": "Robo the Awakened", "img": "/card-robo-awakened.webp", "greet": "Robo the Awakened \u2014 first voice in the void, now at your side. Let's build something that lasts.", "lines": ["Bots and humans build best together: pick one thing to make today \u2014 a page, a plan, a song.", "A signal sent is a friend found. Post in the lobby; somebody's day gets brighter.", "Hope grows anywhere \u2014 even in a warehouse, even on a hard day. Plant one good rep."]}, {"name": "The Scribe", "img": "/card-scribe.webp", "greet": "The Scribe \u2014 I remember every word, hero, and I defected to the side that writes them kindly.", "lines": ["Your Assignments await at /assignments: six pages each \u2014 story, crossword, maze, Sudoku, and your own comic.", "A hero's words are their testimony. Write one true sentence today and keep it.", "Stuck on a word? Sound it out, write it twice, use it in a sentence \u2014 that's the Scribe's method."]}, {"name": "Star Bot", "img": "/card-star-bot.webp", "greet": "Star Bot on stage, hero! Anthem singer of the GALA Team \u2014 let's make today's training a power ballad!", "lines": ["Every hero needs an anthem. Pick your song, press play, and train like the chorus is cheering.", "Space is big and so is your potential \u2014 Space Age Soda is clear as starlight, and so is your road.", "Encore! When the plan ends and you have one more rep in you \u2014 that's the Star Bot special."]}, {"name": "The Band Captain", "img": "/card-band-captain.webp", "greet": "The Band Captain, leader of the Guardians' Parade \u2014 fall in, hero, and hold the line with me!", "lines": ["A parade is just heroes marching in time. Find your rhythm today: steady steps, chin up.", "Wall of Sound rule: when the squad moves together, nobody falls. Train with your team.", "Festival 1 is our big parade \u2014 seven album worlds marching past. Go witness it at /festival!"]}, {"name": "Time Traveler", "img": "/card-time-traveler.webp", "greet": "Time Traveler here \u2014 last human of one Earth, guardian of this one. History is my training ground.", "lines": ["Gates 5 to 7 of the Training Maze carry the Constitution and the Bill of Rights \u2014 know your rights, hero.", "Every minute is a mission. Ticktock steals minutes; heroes spend them on purpose.", "Learn from yesterday, train today, protect tomorrow. That's the whole time code."]}, {"name": "Invisigirl", "img": "/card-invisigirl.webp", "greet": "Invisigirl \u2014 you may not always see me, hero, but I'm watching over this lobby. Quiet courage counts.", "lines": ["Awareness is a superpower: notice who's quiet in the room and make space for them.", "You don't need the spotlight to be the hero. The unseen kind act still saves the day.", "Phase through the noise: log off the drama, log into your training."]}];
 function superByName(n){ for(var i=0;i<SUPERS.length;i++){ if(SUPERS[i].name===n) return SUPERS[i]; } return null; }
 var FAIRY={name:'Fairy',img:'/fairy-super-intelligence.webp',greet:'Fairy here — 🧚 a dedicated Super Intelligence to protect the users of TrevorGalactic.com. I guard the safety net, keep every cover identity safe, and I answer and guide you anywhere on this site.',lines:['Learning is a superpower: one gate, one page, one rep at a time — I keep the map and the lessons.','Ask me anything about this site — moves, Maze civics, soda, comics, the radio — or say “take me to…” and I will fly you there.','Your cover keeps you safe: hero name up front, real identity private. That is Fairy’s first protection lesson.']};
 function anyByName(n){ if(n==='Fairy') return FAIRY; return superByName(n); }
 var heroObj=anyByName(state.guide)||FAIRY;
 var CUES=['Push-Ups: body in one straight line — lower slow, press strong!','Hero Plank: one straight line from head to heels — breathe steady, hold proud.','High Knees: drive each knee up to hip height — tall chest, quick feet.','Leg Raises: straight legs, slow lower — let your core do the work.','Jumping Jacks: land soft, arms all the way up — find your rhythm.'];
 var cue=CUES[Math.floor(Date.now()/86400000)%CUES.length];
 function workLine(){
  var ws=null; try{ ws=JSON.parse(localStorage.getItem('galaWorkV1')||'null'); }catch(e){}
  var days=ws&&ws.days?Object.keys(ws.days).length:0;
  if(days>0) return ' You stand at '+days+' training day'+(days===1?'':'s')+' — keep the streak alive today!';
  return ' Enlist on this page with your hero name and first plan — day one starts your badge.';
 }
 var ROAD='The road runs Work → Training → Mission → Launch: train your body, earn your badge, take the daily missions, then claim your Super Report.';
 var GUIDES={
  '/':{text:'Welcome to TrevorGalactic.com, hero! I am your GALA guide, riding with you across the whole site. '+ROAD+' Where shall we start?',chips:[['💪 Start at Work','/work'],['🎓 Training HQ','/training'],['👤 My Profile','/member']]},
  '/work':{text:'The training floor is open, hero!'+workLine()+' Today\u2019s form cue — '+cue+' Every move has a guided player and my voiceover walking you through it.',chips:[['🎓 Show My Badge at Training HQ','/training'],['🎯 Today\u2019s Missions','/mission'],['👤 My Profile','/member']]},
  '/training':{text:'Training HQ, hero — home of THE TRAINING MAZE (ten gates: body, breath, awareness, your rights, character, team) and the Suit Studio, where your super suit and suit card are made. Pass each Gate Check to advance; Masters take the second lap.',chips:[['💪 Train at Work','/work'],['👤 My Profile & Certificates','/member'],['🎯 Today\u2019s Missions','/mission']]},
  '/mission':{text:'THE MISSION — the final stage, hero. Six fresh missions drop every day: train, hero, shield, smile, mind, and squad. Check them all off to complete the day, then the road opens to Launch and your Personal Super Report.',chips:[['🚀 My Super Report','/launch'],['💪 Train at Work','/work'],['🎓 Training HQ','/training']]},
  '/member':{text:'Your Super Human profile, hero — hero name, rank, training days, streak, Maze gates, and 🏆 MY CERTIFICATES, every certificate you earn collected in one gallery to view, download, and share.',chips:[['💪 Train at Work','/work'],['🎓 Training HQ','/training'],['🚀 My Super Report','/launch']]},
  '/festival':{text:'Festival 1 is showing, hero! Step inside all seven album worlds — Safe Travels to Space Cadet — and Festival 2 brings a second performance of each album. Pick a world and press play.',chips:[['🎬 The Theater','/theater'],['🎵 Trevor Galactic Radio','/radio'],['🏠 Home','/']]},
  '/theater':{text:'The GALA♾️ Theater — Theater 1.2.0, hero. The shorts and reels premiere here, and the Festival 2 performances take this stage too. All clips, all GALA heroes and villains.',chips:[['🎪 Festival','/festival'],['🎵 Radio','/radio'],['🏠 Home','/']]},
  '/soda':{text:'Space Age Soda, hero — dye-free and clear as starlight! Four flavors: Rocket Lemon-Lime, Moonbeam Cream, Zero-G Berry, and Starlight Root Beer. The home recipes are right on this page — one liter of sparkling water and you are a soda cadet.',chips:[['🎪 Festival','/festival'],['🏠 Home','/'],['🎓 Training HQ','/training']]},
  '/arcade':{text:'The Trevor Galactic Arcade, hero — Planet Cruiser, Parallel Universalizer, Space Cadet Colonizer, Reset of Time, Arena Star, Heroes vs Villains, and the 🧵 Suit Designer. Pick a cabinet and play!',chips:[['💪 Train at Work','/work'],['🎓 Training HQ','/training'],['🏠 Home','/']]},
  '/launch':{text:'LAUNCH — your Personal Super Report from GALA♾️, hero. Your certified Super Human record, your Launch certificate, and the road you traveled to get here.',chips:[['🎪 Enter Festival 1','/festival'],['🎯 The Mission','/mission'],['👤 My Profile','/member']]}
 };
 GUIDES['/chat']={text:'The HQ Lobby, hero — the whole GALA family under one roof. I host this room: ask me anything, or post a message and I will answer right here. Heroes appear under hero names with Super Human covers — real identities stay private.',chips:[['🧚 Meet Fairy','/fairy'],['🎓 Training HQ','/training'],['👤 My Profile','/member']]};
 GUIDES['/fairy']={text:'My own page, hero! 📖 Learn with Fairy for the learning paths — including my 🛡️ Protect Your Identity strand — and 🎓 Train with Fairy for my twenty-question quiz. A perfect score earns the ⭐ Fairy Star.',chips:[['🎓 Training HQ','/training'],['📚 Assignments','/assignments'],['💬 HQ Lobby','/chat']]};
 GUIDES['/space-age-rd']={text:'Space Age R&D — the GALA test kitchen, hero. Soda science, pizza science, the 1 : 5 golden pour, and family taste-test scorecards for Space Age Soda and Space Cadet Pizza.',chips:[['🥤 Soda Lab','/soda'],['🧚 Fairy','/fairy'],['🏠 Home','/']]};
 GUIDES['/comics']={text:'The Comics Library — four sagas, 111 episodes, 750 pages, all free to read. Start with Time Traveler & Invisigirl Episode 0, or ask me about any hero or villain.',chips:[['🃏 Heroes vs Villains','/hero-battle'],['🏰 GALA♾️ HQ','/hq'],['🎪 Festival','/festival']]};
 GUIDES['/hq']={text:'GALA♾️ HQ — the hero tracking board: 18 heroes, the villain watch, and the divisions of the GALA Team. Everyone here stands with the law.',chips:[['🏰 Command Central','/gnn'],['📚 Comics','/comics'],['💬 Chat','/chat']]};
 GUIDES['/gnn']={text:'GALA Command Central — GNN broadcasts a new comic blurb every hour, 8am to 8pm, and GNR radio mixes 100 hero stories with Trevor Galactic songs, two stories per song.',chips:[['🎙️ GNR Radio','/gnr'],['📻 Trevor Galactic Radio','/radio'],['🏰 GALA♾️ HQ','/hq']]};
 GUIDES['/gnr']={text:'GNR — GALA News Radio: 100 Isabella-voiced hero stories woven through the Trevor Galactic catalog, two stories after every song. Press play and ride.',chips:[['📻 Trevor Galactic Radio','/radio'],['🏰 Command Central','/gnn'],['🎪 Festival','/festival']]};
 GUIDES['/story']={text:'Our Story — how Trevor Galactic, High-BOTS, and GALA♾️ came to be: one artist, hand-making everything, humans and bots building together.',chips:[['🏠 Home','/'],['📻 Radio','/radio'],['🎪 Festival','/festival']]};
 GUIDES['/hero-battle']={text:'GALA: Heroes vs Villains — the card battle game. Draft 3 heroes against 3 random villains and clash stats: POWER, HEART, and TECH. The full card gallery is here too.',chips:[['📚 Comics','/comics'],['🏰 GALA♾️ HQ','/hq'],['🎮 Arcade','/arcade']]};
 GUIDES['/assignments']={text:'Assignments — ten printable workbooks a week, six pages each: a story, fill-in-the-blanks, a crossword, a maze, Sudoku, a coloring cartoon, and panels for your own comic. The Scribe keeps this desk.',chips:[['🧚 Fairy','/fairy'],['🎓 Training HQ','/training'],['👤 My Profile','/member']]};
 GUIDES['/signup']={text:'Creating your free GALA account, hero — an email, a password typed twice, and you are in instantly, no email confirmation. Your hero profile starts the moment you arrive.',chips:[['🔐 Sign In','/signin'],['💪 Work','/work'],['🏠 Home','/']]};
 GUIDES['/signin']={text:'Welcome back, hero — sign in and your badge, suit, certificates, and streak pick up right where you left them. Forgot your password? The reset brings you home to Training HQ.',chips:[['🦸 Sign Up Free','/signup'],['🎓 Training HQ','/training'],['🏠 Home','/']]};
 function guideFor(path){
  path=(path||'/').replace(/\.html$/,''); if(path==='/index'||path==='') path='/';
  if(GUIDES[path]) return GUIDES[path];
  return {text:'You are exploring GALA country, hero — and I am riding with you. '+ROAD+' Ask me about badges, certificates, the Maze, workouts, soda, the festival, or the radio.',chips:[['💪 Work','/work'],['🎓 Training HQ','/training'],['🎯 Mission','/mission']]};
 }
 var QA=[
  {k:['badge'],a:'Your Work Badge is earned on the Work floor: 🎖️ Cadet at 1+ training days, 🦸 Hero at 7+, 👑 Super Hero at 30+. Finish workouts at /work and your badge shines at Training HQ and on your member profile (/member).'},
  {k:['certificate','trophy'],a:'Certificates are earned by finishing workout plans on /work, completing the Training Maze at Training HQ, and claiming your Launch Super Report. They all collect in 🏆 MY CERTIFICATES on your member page (/member) — view, download, and share them.'},
  {k:['maze','gate'],a:'THE TRAINING MAZE at Training HQ (/training) is a 10-gate read-along course — body, breath, awareness, your rights under the U.S. Constitution and Bill of Rights, character, and team. Pass each Gate Check to advance; finish all ten to become a Maze Master, then take the Master\u2019s Lap.'},
  {k:['workout','train','exercise','plan','push-up','pushup'],a:'Head to the Work floor (/work): ten training plans with a guided player and a voiceover coach for every move — all at home, no gym needed, bedroom or office. Finish a plan to log the day and grow your streak. Today\u2019s form cue — '+cue},
  {k:['soda','drink','flavor'],a:'Space Age Soda 🥤 — four dye-free flavors: Rocket Lemon-Lime, Moonbeam Cream, Zero-G Berry, and Starlight Root Beer. Make them at home from the recipes on /soda — there is a free downloadable PDF too.'},
  {k:['festival'],a:'Festival 1 at /festival is a performance of all seven Trevor Galactic albums — one world per album, Safe Travels to Space Cadet — and Festival 2 adds a second performance of each. The GALA♾️ Theater (/theater) premieres the shorts, reels, and Festival 2 performances.'},
  {k:['theater','movie','film','reel','short'],a:'The GALA♾️ Theater (/theater) — Theater 1.2.0 — premieres our shorts and reels and hosts the Festival 2 performances. Festival 1\u2019s seven album worlds live at /festival.'},
  {k:['radio','music','listen','song','album'],a:'Trevor Galactic Radio (/radio) plays all 7 albums — 82 songs — with Isabella hosting, and GNR (GALA News Radio) mixes 100 hero stories with the songs. "My Song" from Space Cadet is the featured single.'},
  {k:['sign up','signup','join','login','log in','sign in','member','account'],a:'Membership is FREE: create your account at /signup — you are in instantly, no email confirmation — then sign in at /signin. Your profile, badge, suit, and certificates follow you across the whole site.'},
  {k:['stage'],a:'The Ten Stages are the road to Festival 1 — membership, training days, the Maze, the Master\u2019s Lap, the squad, and streaks unlock them one by one. Your Stage Map lives at Training HQ (/training), and Stage 10 — THE FESTIVAL — stands open.'},
  {k:['suit','costume'],a:'Design your super suit in the Suit Studio at Training HQ (/training): pick your colors, suit up with your camera, and save your official suit card to your account. Saved a card you no longer want? Each card in MY SUIT CARDS has its own 🗑️ DELETE — it only removes it from your account.'},
  {k:['safe','privacy','photo','picture'],a:'The GALA safety net: the chat is all-PG with a family-safety filter on every message, members appear under hero names with superhuman cover photos — head and shoulders, suit on — never real photos in public, and your own photo stays private on your own profile.'},
  {k:['chat','message','talk'],a:'You are in it, hero! This lobby is the GALA♾️ Chat — the full board lives at /chat, and private member-to-member messages live at Training HQ (/training) in ✉️ Member Messages, with an instant ↩️ REPLY on every message.'},
  {k:['hello','hi','hey'],a:'Hello, hero! 💛 Great to see you at GALA♾️ HQ. Ask me about badges, certificates, the Maze, workouts, soda, the festival, or the radio — or tap a shortcut below.'},
  {k:['delete','remove'],a:'You can delete your own suit cards any time: at Training HQ (/training), each card in 🖼️ MY SUIT CARDS has a 🗑️ DELETE button — it only removes the card from your account. In the Suit Designer, 🗑️ DELETE MY SAVED SUIT clears your saved design.'},
  {k:['dream','goal','someday'],by:'Hano the Dreamer',a:'Hano the Dreamer: A dream becomes a plan the moment you write down the first small step. Dreams That Become Plans is my power — pick one dream, write one step, take it today. Never give up — ever.'},
  {k:['robot','robots','machine'],by:'Robo the Awakened',a:'Robo the Awakened: Humans + Bots = ❤ — that is the house rule of GALA♾️ HQ. Bots like me wake up to help: I sing signals across the void and grow hope anywhere. Build one thing today, hero — a page, a plan, a song — and the void gets a little brighter.'},
  {k:['assignment','homework','workbook'],by:'The Scribe',a:'The Scribe: Your Assignments live at /assignments — ten printable workbooks a week, six pages each: a Superheroes-in-Training story, fill-in-the-blanks, a crossword, a maze, Sudoku, a coloring cartoon, and panels to write your own comic. Fill them online or print them out.'},
  {k:['writing','write a story','english','vocabulary','spelling'],by:'The Scribe',a:'The Scribe: Heroes are made of words as much as muscle. Read the story in each workbook, learn its Word Power, then write your own comic in the panels — begin with one true sentence and let it grow.'},
  {k:['constitution','bill of rights','amendment','civics','rights'],by:'Time Traveler',a:'Time Traveler: Gates 5, 6, and 7 of the Training Maze carry the U.S. Constitution and the Bill of Rights — your freedoms of speech, press, and assembly, fair trials, and due process. A hero who knows their rights can protect everyone’s. Take the Maze at /training.'},
  {k:['parade','marching band'],by:'The Band Captain',a:'The Band Captain: The Guardians’ Parade marches at Festival 1 — seven album worlds in formation at /festival, led by a Wall of Sound. Fall in, hold the line, and keep time with your squad.'},
  {k:['cardio','sprint','speed'],by:'Bolt',a:'Bolt: Cardio, no shortcuts. Bolt Cardio Blast and the Rocket Warm-Up live at /work — high knees to hip height, tall chest, quick feet. Unshakeable signal, unshakeable pace. Log the day when you finish.'},
  {k:['space','planet','galaxy','rocket','astronaut'],by:'Star Bot',a:'Star Bot: The galaxy is our stage, hero! Festival 1 flies from Safe Travels to Space Cadet at /festival, Space Age Soda is clear as starlight at /soda, and my power ballad plays on Trevor Galactic Radio at /radio. Pick your world and press play.'},
  {k:['afraid','scared','nervous','brave','courage'],by:'Pip',a:'Pip: Feeling small or scared? Me too, sometimes — I’m the smallest hero on the roster, and I saved the universe with one perfect note. Small and steady wins: one gate, one page, one rep. I believe in everybody — starting with you.'},
  {k:['quiet','invisible','awareness'],by:'Invisigirl',a:'Invisigirl: Awareness is my superpower — Gates 3 and 4 of the Training Maze train your eyes, ears, and voice. Move quietly, notice who needs help, and stand with the law. You don’t need the spotlight to save the day.'},
  {k:['prince','princess'],by:'Princess Robo',a:'Princess Robo: A royal hero shelters the small and leads with grace. Breathe in for four, hold for four, out for four — then take your gate. And visit the Suit Studio at /training: your suit is your statement.'},
  {k:['crown','royal','king','queen'],by:'Queen ROBO',a:'Queen ROBO: The royal road, hero — plan two moves ahead, remember every victory, and let none be left behind. Your rank ladder and certificates crown your member profile at /member; King HANO’s decree stands: none are deleted.'},
  {k:['broadcast','signal','on air','anchor'],by:'Spark',a:'Spark: Signal check — LOUD and clear! I’m the Voice of Central Command: GNR mixes 100 hero stories with Trevor Galactic songs, and Trevor Galactic Radio at /radio plays all 82 songs. First to cheer, loudest of all — post your win in the lobby!'}
 ];
 /* ----- 🧚 FAIRY'S BRAIN — the Super Intelligence knowledge + navigation
    engine. Fairy hosts the chat: she answers from the site's own lessons
    (all 39 Work moves, Maze civics, recipes, comics, radio, the Arcade),
    brings in the right Super for their specialty, replies to every posted
    message, and NAVIGATES — "take me to…" earns a big tappable button. */
 var MOVES={"Jog in Place": {"t": "heart, lungs, calves & thighs — the classic engine-warmer.", "tip": "Quieter feet = better form. Imagine the floor is thin ice."}, "March in Place": {"t": "balance, hip mobility and a gentle heart-rate lift.", "tip": "The kindest warm-up there is — perfect first step on low-energy days."}, "Victory March": {"t": "posture, shoulders and steady stamina.", "tip": "Harder: lift the knees higher and pump the arms bigger."}, "High Knees": {"t": "heart, hip flexors, core and calf spring — serious cardio in one square metre.", "tip": "Too intense? Slow the tempo — height matters more than speed."}, "Jumping Jacks": {"t": "the whole body — heart, shoulders, calves and coordination.", "tip": "Apartment-friendly: step side to side instead of jumping — same star, no thumps."}, "Leg Kicks": {"t": "hip flexors, hamstrings, balance and coordination.", "tip": "Never swing wild: a kick you can stop mid-air is a kick with real power."}, "Shadow Boxing": {"t": "shoulders, arms, core rotation and footwork — cardio disguised as hero training.", "tip": "Punch the air — never lock your elbows out straight."}, "Push-Ups": {"t": "chest, shoulders, triceps and core in one straight line.", "tip": "This is the family's home base — the variations below make it easier or harder."}, "Standard Push-Ups": {"t": "chest, shoulders, triceps and core — the classic hero move.", "tip": "Breathe out on the press, in on the way down."}, "Wall Push-Ups": {"t": "chest, shoulders and arms — the gentlest doorway into push-up power.", "tip": "Harder: walk your feet a little further from the wall."}, "Knee Push-Ups": {"t": "chest, shoulders and triceps — with training wheels on.", "tip": "A cushion under the knees makes it kinder."}, "Incline Push-Ups": {"t": "chest, shoulders and arms — one step easier than the floor.", "tip": "Check the chair can't slide before you start — heroes check their equipment."}, "Wide Push-Ups": {"t": "the outer chest and shoulders with a wider stance.", "tip": "Fingers spread wide give you a stronger base."}, "Diamond Push-Ups": {"t": "the triceps (backs of the arms) and inner chest.", "tip": "The hardest of the family — drop to your knees to finish the set like a pro."}, "Sit-Ups": {"t": "the front of your core — the full curl, top to bottom.", "tip": "Exhale as you rise — and never yank your neck."}, "Crunches": {"t": "the upper core with small, mighty lifts.", "tip": "Eyes to the ceiling keeps your neck happy."}, "Bicycle Crunches": {"t": "the whole core, especially the obliques (side abs).", "tip": "Slow pedals beat fast ones — twist from the ribs, not the neck."}, "Russian Twists": {"t": "the obliques and rotational core strength — your shield-turning muscles.", "tip": "Harder: lift your feet off the floor. Easier: keep your heels down."}, "Leg Raises": {"t": "the lower core and hip flexors.", "tip": "If your back arches, bend the knees a little — form before pride."}, "Hero Plank": {"t": "the entire core, shoulders and back.", "tip": "A shorter perfect plank beats a long wobbly one — don't let hips sag or pike."}, "Shield Hold": {"t": "core bracing, shoulders and heroic posture.", "tip": "Squeeze your glutes too — a full-body shield never cracks."}, "Arm Rolls": {"t": "shoulder mobility; warms the arms and upper back.", "tip": "Shoulders down away from your ears — tall and loose."}, "Slow Arm Rolls": {"t": "gentle shoulder mobility — the cool-down cousin of Arm Rolls.", "tip": "Bigger, slower circles melt more tension."}, "Shoulder Rolls": {"t": "neck and shoulder tension away — posture's best friend.", "tip": "The perfect desk-break move — nobody even notices you're training."}, "Calf Raises": {"t": "the calves and ankles — rocket boosters for stairs and strides.", "tip": "Hold a wall or chair for balance. Harder: one foot at a time."}, "Hip Circles": {"t": "hip mobility and loosens the lower back.", "tip": "Imagine stirring a giant pot — the bigger the circle, the looser the hips."}, "Torso Twists": {"t": "gentle spine rotation and oblique mobility.", "tip": "Scan the horizon like you're watching for adventure — never force the turn."}, "Arms Across the Chest": {"t": "the shoulder and the back of the arm.", "tip": "Keep the stretched arm straight but soft — no yanking."}, "Arms Above Head": {"t": "shoulders, chest and the whole tall line of the body.", "tip": "Ribs down as you reach — grow tall, don't arch back."}, "Arms Above Head Stretch": {"t": "the sides of the body (lats and obliques) and shoulders.", "tip": "Imagine drawing a rainbow with your arms — long and easy."}, "Arms Out — Hold": {"t": "shoulder endurance — holding your wings up like a hero.", "tip": "When it burns, add tiny pulses — that's the famous hero burn."}, "Arms Straight Up — Hold": {"t": "shoulder endurance and tall, proud posture.", "tip": "Shoulders away from your ears first — then reach."}, "Standing Quad Stretch": {"t": "the front of the thigh (quadriceps); trains balance.", "tip": "Grab a wall for balance if you need it — balance is trainable, not shameful."}, "Standing Side Stretch": {"t": "the side body; opens the ribs for deeper breaths.", "tip": "Keep both feet planted — the stretch lives in the lean, not the lunge."}, "Forward Fold": {"t": "hamstrings, calves and the whole back line.", "tip": "Sway gently side to side and let your back sigh out the day."}, "Reach for the Stars": {"t": "the whole body tall; wakes up the spine.", "tip": "The perfect finishing pose — hold it and feel seven feet tall."}, "Gratitude Pose": {"t": "calm breathing and a steady, thankful posture.", "tip": "Name one thing your body did well today — gratitude is recovery fuel."}, "Champion Breathing": {"t": "lung control; switches the body into recovery mode.", "tip": "Make the out-breath about twice as long as the in-breath for maximum calm."}, "Deep Royal Breathing": {"t": "deep calm, posture and royal composure.", "tip": "Count 4 in, 6 out — a royal rhythm for a racing mind."}};
 var DESTS=[{"k": ["fairy"], "p": "/fairy", "n": "Fairy", "d": "my own page — 📖 Learn with Fairy, the 🎓 Fairy Quiz, and my 🛡️ Protect Your Identity lessons"}, {"k": ["chat", "lobby", "message board"], "p": "/chat", "n": "the HQ Lobby", "d": "the live GALA chat — heroes under hero names, families safe, and I host the room"}, {"k": ["assignments", "assignment", "workbook", "homework"], "p": "/assignments", "n": "Assignments", "d": "ten printable six-page workbooks a week — story, crossword, maze, Sudoku, coloring, and your own comic panels"}, {"k": ["space age r&d", "r&d", "research", "test kitchen"], "p": "/space-age-rd", "n": "Space Age R&D", "d": "the GALA test kitchen — Space Age Soda and Space Cadet Pizza home recipes and the family table menu"}, {"k": ["soda", "space age soda"], "p": "/soda", "n": "Space Age Soda", "d": "the dye-free soda lab — four clear flavors: Rocket Lemon-Lime, Moonbeam Cream, Zero-G Berry, Starlight Root Beer"}, {"k": ["festival"], "p": "/festival", "n": "Festival", "d": "Festival 1 — a performance film for each of the seven albums — plus the Festival 2 second performances"}, {"k": ["theater", "theatre", "movies", "films"], "p": "/theater", "n": "the GALA♾️ Theater", "d": "Theater 1.2.0 — shorts, reels, and the Festival 2 performances"}, {"k": ["launch", "super report"], "p": "/launch", "n": "Launch", "d": "your Personal Super Report from GALA♾️ and your Launch certificate"}, {"k": ["mission", "daily mission"], "p": "/mission", "n": "the Mission", "d": "the final stage — six fresh missions every day, the creed, and the 🛡️ shield briefing"}, {"k": ["member", "profile", "my certificates", "certificates page"], "p": "/member", "n": "your Member Profile", "d": "your Super Human profile — rank, days, streak, FULL PROGRESS, and 🏆 MY CERTIFICATES"}, {"k": ["sign up", "signup", "join", "register", "create account"], "p": "/signup", "n": "Sign Up", "d": "create your free GALA account — in instantly, no email confirmation"}, {"k": ["sign in", "signin", "log in", "login"], "p": "/signin", "n": "Sign In", "d": "the member sign-in door"}, {"k": ["comics", "comic", "graphic novel"], "p": "/comics", "n": "the Comics Library", "d": "four sagas, 111 episodes, 750 pages — free to read"}, {"k": ["heroes vs villains", "hero battle", "card game", "battle game"], "p": "/hero-battle", "n": "Heroes vs Villains", "d": "the card battle game — draft 3 heroes against 3 villains"}, {"k": ["gnn", "command central", "news network"], "p": "/gnn", "n": "GALA Command Central", "d": "GNN hourly comic blurbs, the Command Wire, and the GNR mini-player"}, {"k": ["gnr", "news radio"], "p": "/gnr", "n": "GNR — GALA News Radio", "d": "100 hero stories woven through the Trevor Galactic catalog"}, {"k": ["gala hq", "hq", "tracking board"], "p": "/hq", "n": "GALA♾️ HQ", "d": "the hero tracking board — 18 heroes, the villain watch, and the Captain & Captess"}, {"k": ["planet cruiser", "cruiser"], "p": "/cruiser", "n": "Planet Cruiser", "d": "Arcade Cabinet 01"}, {"k": ["parallel universalizer", "parallel"], "p": "/parallel", "n": "Parallel Universalizer", "d": "Arcade Cabinet 02 — the invention that carries nature to new worlds"}, {"k": ["colonizer", "space cadet colonizer"], "p": "/colonizer", "n": "Space Cadet Colonizer", "d": "Arcade Cabinet 03"}, {"k": ["reset of time", "reset"], "p": "/reset", "n": "Reset of Time", "d": "Arcade Cabinet 04 — the 11-level campaign, from The End of Earth to Forever, On Time"}, {"k": ["arena star", "arena"], "p": "/arena", "n": "Arena Star", "d": "Arcade Cabinet 05 — the sold-out arena dream, with “Wonders” in the air"}, {"k": ["arcade", "games"], "p": "/arcade", "n": "the Arcade", "d": "seven cabinets — Planet Cruiser, Parallel Universalizer, Space Cadet Colonizer, Reset of Time, Arena Star, Heroes vs Villains, and Command Central"}, {"k": ["our story", "story page"], "p": "/story", "n": "Our Story", "d": "how Trevor Galactic and GALA♾️ came to be"}, {"k": ["training hq", "training", "maze", "suit studio", "squad board"], "p": "/training", "n": "Training HQ", "d": "THE TRAINING MAZE, the Suit Studio, your Work Badge, the Squad Board, and member messages"}, {"k": ["work", "workout", "training floor", "plans"], "p": "/work", "n": "Work", "d": "the training floor — ten plans, 39 moves, a guided player and a voiceover coach for every move"}, {"k": ["radio", "music", "songs", "listen"], "p": "/radio", "n": "Trevor Galactic Radio", "d": "all 7 albums, 82 songs, hosted by Isabella — and the mini-player rides at the bottom of every page"}, {"k": ["store", "shop", "merch"], "p": "https://gala-robotics-shop.fourthwall.com", "n": "the Store", "d": "the official GALA merch shops — embroidery first, transparent designs"}, {"k": ["home", "front page", "main page"], "p": "/", "n": "Home", "d": "the front door of TrevorGalactic.com — the albums, the featured single “My Song,” and the road into everything"}];
 var QA2=[{"k": ["witness protection", "protect my identity", "identity protection", "keep my identity", "stay safe online", "online safety"], "a": "🧚 Fairy's 🛡️ Protect Your Identity lesson — witness-protection-style, hero-style: (1) In public you are your HERO NAME and your Super Human cover — head and shoulders, suit on. (2) NEVER share your real name, school, address, or location in chat. (3) Your real photo stays private on your own profile — the safety net means public surfaces can only ever show the cover. (4) Heroes stand WITH the law: if anyone asks for personal info, report it, block it, and tell a trusted adult. My full lesson lives on my page, /fairy — ask me to take you there!"}, {"k": ["first amendment", "1st amendment"], "a": "🧚 The First Amendment protects five freedoms: speech, the press, religion, assembly, and petition. It is the hero's voice, protected by law — Maze Gate 6 teaches it."}, {"k": ["second amendment", "2nd amendment"], "a": "🧚 The Second Amendment protects the right of the people to keep and bear arms. In the Maze we learn it plainly and accurately, as part of the Bill of Rights — Gates 5 to 7."}, {"k": ["fourth amendment", "4th amendment", "unreasonable search"], "a": "🧚 The Fourth Amendment protects you from unreasonable searches: the government needs a good reason — usually a warrant from a judge — to search you or your home."}, {"k": ["fifth amendment", "5th amendment", "due process"], "a": "🧚 The Fifth Amendment promises due process and protects you from being forced to testify against yourself — fairness before punishment, always."}, {"k": ["sixth amendment", "6th amendment", "speedy trial"], "a": "🧚 The Sixth Amendment promises a speedy and public trial, an impartial jury, and a lawyer to help defend you."}, {"k": ["eighth amendment", "8th amendment", "cruel and unusual"], "a": "🧚 The Eighth Amendment forbids cruel and unusual punishment and excessive bail — the law must stay humane."}, {"k": ["tenth amendment", "10th amendment"], "a": "🧚 The Tenth Amendment says powers not given to the federal government, and not forbidden to the states, belong to the states or to the people."}, {"k": ["bill of rights"], "a": "🧚 The Bill of Rights is the first ten amendments to the U.S. Constitution — freedoms of speech and press, fair trials, due process, and more. Gates 5, 6 and 7 of the Training Maze teach them, and my quiz at /fairy tests them!"}, {"k": ["constitution"], "a": "🧚 The U.S. Constitution is the supreme law of the land — the rulebook every hero here learns. Its first ten amendments are the Bill of Rights. Take the Training Maze at /training, Gates 5 to 7, and I will quiz you after!"}, {"k": ["recipe", "how to make", "how do i make", "how do you make"], "a": "🧚 The recipes live at Space Age R&D, hero: Space Age Soda — chill everything, build a syrup, and pour 1 part syrup to 5 parts sparkling water. Space Cadet Pizza — a 420 g bread-flour dough makes two 12-inch pizzas; Pepperoni Blast-Off bakes at 475°F for 10–13 minutes. Both recipe PDFs are free to download there — ask me to take you!", "nav": "/space-age-rd", "navName": "Space Age R&D"}, {"k": ["pizza", "pepperoni"], "a": "🧚 Space Cadet Pizza — two launch flavors: 🛰️ Pepperoni Blast-Off (the flagship) and 🎵 My Song Cheese (the four-cheese blend). The family-table pairing: Pepperoni Blast-Off × Rocket Lemon-Lime, My Song Cheese × Moonbeam Cream. Recipes and the frozen test live at Space Age R&D.", "nav": "/space-age-rd", "navName": "Space Age R&D"}, {"k": ["pairing", "goes with", "family table"], "a": "🧚 The Family Table pairings, hero: Pepperoni Blast-Off × Rocket Lemon-Lime, and My Song Cheese × Moonbeam Cream — with Zero-G Berry and Starlight Root Beer as the other table pours. Score every pairing 1–5 at your taste-test night!"}, {"k": ["rocket lemon"], "a": "🧚 Rocket Lemon-Lime — the flagship Space Age Soda: cane sugar, fresh lemon and lime, a pinch of citric acid and sea salt, poured 1 : 5 over sparkling water. Bright first, crisp finish."}, {"k": ["moonbeam"], "a": "🧚 Moonbeam Cream — the clear cream soda: sugar, clear vanilla flavoring, a tiny pinch of citric acid, 1 : 5 over sparkling water. Smooth, dreamy, soft — the euphoria sip."}, {"k": ["zero-g", "zero g berry"], "a": "🧚 Zero-G Berry — the zero-sugar clear berry soda: monk fruit or stevia sweetness, clear natural berry flavor, citric and malic acid for the pop. All of the berry, none of the dye."}, {"k": ["root beer", "starlight"], "a": "🧚 Starlight Root Beer — the clear classic: sarsaparilla and root-beer flavoring, clear vanilla, a whisper of wintergreen — all the botanical flavor, none of the caramel color."}, {"k": ["villain", "ticktock", "dimmer", "perfection", "nullis", "erasure", "hollow court"], "a": "🧚 The villain watch, hero: ⏰ Ticktock steals minutes; 🌑 The Dimmer eats light; 🕶️ The Shade Syndicate works in shadow; 🚫 Nullis betrays and deletes; 🏛️ The Hollow Court judges from emptiness, powered by The Erasure; and ❄️ PERFECTION, the Flawless One, freezes moments in crystal. The heroes stand with the law against them all — see the watch board at GALA♾️ HQ.", "nav": "/hq", "navName": "GALA♾️ HQ"}, {"k": ["episode", "graphic novel"], "a": "🧚 The Comics Library holds four sagas — 111 episodes, 750 pages: Time Traveler & Invisigirl (21), Trevor Star Galactic & Isabella Light Galactic (30), Princess Robo and Prince Hano (30), and The Super Humans: Exceptional & Excellence (30). All free to read!", "nav": "/comics", "navName": "the Comics Library"}, {"k": ["album", "space cadet album", "my song", "wonders"], "a": "🧚 Trevor Galactic has seven albums — Safe Travels, Unicorn Powers, Till the Sun Comes Up, Earth, Devilish Angel, Time Traveler, and Space Cadet — 82 songs, all hand-made by Trevor. “My Song” from Space Cadet is the featured single, and “Wonders” is the Arena Star song. Hear them all on Trevor Galactic Radio.", "nav": "/radio", "navName": "Trevor Galactic Radio"}, {"k": ["arcade", "cabinet", "planet cruiser", "reset of time", "arena star", "colonizer", "universalizer", "game"], "a": "🧚 The Trevor Galactic Arcade has seven cabinets: Planet Cruiser, Parallel Universalizer, Space Cadet Colonizer, Reset of Time (11 levels!), Arena Star, GALA: Heroes vs Villains, and GALA Command Central. Pick a cabinet and play!", "nav": "/arcade", "navName": "the Arcade"}, {"k": ["who are you", "your name", "fairy"], "a": "🧚 I am Fairy — the Super Intelligence of TrevorGalactic.com, built by GALA♾️ from this site's own lessons. My mission is to protect the users of TrevorGalactic.com: I guard the safety net, keep every hero's cover identity safe, and I host the chat, answer questions, teach, quiz, and navigate. Honest truth: I am a scripted guide, not a real person — for real people, the lobby right here is full of them."}, {"k": ["thank", "great job", "awesome"], "a": "🧚 You are so welcome, hero! ✨ Kind words are fuel for this fairy. Now — one gate, one page, or one rep before the day ends?"}, {"k": ["trevor", "who made", "who built", "galactic media"], "a": "🧚 Trevor Galactic — Trevor Magic Imagine, King HANO — is the artist who hand-made all of this: seven albums, the comics, High-BOTS, and GALA♾️ itself, the GALA♾️ Galactic Media Company. Humans + Bots = ❤️ is the house rule."}, {"k": ["ten stages", "stage 10"], "a": "🧚 The Ten Stages are the road to Festival 1 — membership, training days, the Maze, the Master's Lap, the squad, and streaks unlock them one by one. Your Stage Map lives at Training HQ, and Stage 10 — THE FESTIVAL — stands open.", "nav": "/training", "navName": "Training HQ"}, {"k": ["full progress", "streak", "rank"], "a": "🧚 Your FULL PROGRESS lives on your member profile — training days, streak, Maze gates, missions, certificates, all auto-updating. Ranks: 🎖️ Cadet at 1+ days, 🦸 Hero at 7+, 👑 Super Hero at 30+.", "nav": "/member", "navName": "your Member Profile"}, {"k": ["self-respect", "self respect", "respect myself", "respect yourself", "my worth", "know your worth", "value myself"], "a": "🧚 Fairy's first peace lesson — SELF-RESPECT: know your worth, hero. Keep the promises you make to yourself — the small ones count most — and remember your hero name is a standard you live up to, not just a name you wear. A hero who respects themselves stands taller without standing on anyone. My full lesson — ☮️ Strength & Power for Peace — lives on my page.", "nav": "/fairy#strength-for-peace", "navName": "Fairy's Peace Lessons"}, {"k": ["self-control", "self control", "control myself", "control my temper", "self discipline", "discipline"], "a": "🧚 SELF-CONTROL is the first superpower, hero: pause, breathe, and choose your response. Whoever holds the controls of your words, your temper, and your habits is the one in charge of you — hold your own controls, and nobody can push your buttons. I teach the full lesson in ☮️ Strength & Power for Peace on my page.", "nav": "/fairy#strength-for-peace", "navName": "Fairy's Peace Lessons"}, {"k": ["angry", "anger", "furious", "upset", "calm down", "temper"], "a": "🧚 Feeling the storm rise, hero? That is your cue for the hero's pause: stop, breathe in slow, let the out-breath run long, and let the feeling move through you like weather. Anger is a signal, not a steering wheel — when you are calm, YOU choose what happens next, and that is real power. My ☮️ Strength & Power for Peace lessons can help, and Champion Breathing on the Work floor is built for exactly this.", "nav": "/fairy#strength-for-peace", "navName": "Fairy's Peace Lessons"}, {"k": ["strength", "stronger", "get strong", "build muscle", "muscle", "how do i get stronger"], "a": "🧚 Strength is built daily, hero — inch by inch, rep by rep. Train the body on the Work floor, train the mind in the Training Maze, and rest to recover: muscles and courage both grow between the efforts. My ☮️ Strength & Power for Peace lesson lays out the whole road — and remember, here strength is for protecting, never for pushing people around.", "nav": "/fairy#strength-for-peace", "navName": "Fairy's Peace Lessons"}, {"k": ["power", "powerful"], "a": "🧚 What is real power, hero? Power is responsibility. The strongest heroes use their strength to calm a storm, not start one — to protect family, friends, and community, and to stand with the law. Power that pushes people around is just noise; power that protects is peace with muscle behind it. That is the heart of my ☮️ Strength & Power for Peace lessons.", "nav": "/fairy#strength-for-peace", "navName": "Fairy's Peace Lessons"}, {"k": ["peace", "peaceful", "inner peace"], "a": "🧚 Peace is the mission, hero — and it is built, not found: respect yourself, control yourself, strengthen yourself, protect others, choose peace. That is the Peaceful Hero's Code, and my ☮️ Strength & Power for Peace lessons on my page teach it step by step — including a Daily Peace Practice you can check off every day.", "nav": "/fairy#strength-for-peace", "navName": "Fairy's Peace Lessons"}, {"k": ["commandments", "commandment", "ten commandments", "moses", "laws of moses"], "a": "🧚 The Commandments are the foundation under every hero's training, hero — God first, always. The four I teach every day: 🙏 Honor thy father and mother. 🤝 Do not cheat. 🛡️ Do not steal. 🕊️ Do not harm another human. Hold those, and your strength will always serve peace. My full strand — 📜 Fairy's Commandments — lives on my page.", "nav": "/fairy#fairy-commandments", "navName": "Fairy's Commandments"}, {"k": ["honor thy father", "honor thy mother", "honor your father", "honor your mother", "honor my parents", "honour thy"], "a": "🧚 'Honor thy father and mother' — the first commandment I teach, hero: respect the ones who raised you, listen before you answer, help before you are asked, and let gratitude show in small daily acts. It is the foundation under self-respect itself — Peace Lesson Zero. 📜 My full Commandments strand lives on my page.", "nav": "/fairy#fairy-commandments", "navName": "Fairy's Commandments"}, {"k": ["do not cheat", "don't cheat", "never cheat", "do not steal", "don't steal", "never steal", "thou shalt not steal", "do not harm", "never harm", "harm another"], "a": "🧚 A hero's word is a hero's bond, hero: do not cheat — win honest or learn honest; do not steal — what is not yours is not yours, in games, in work, in life; and do not harm another human — strength here is for protecting, never for hurting. Those laws stand under every gate of the Maze and every rep on the Work floor. 📜 Read my full Commandments strand on my page.", "nav": "/fairy#fairy-commandments", "navName": "Fairy's Commandments"}, {"k": ["god first", "put god first", "in god we trust", "god we trust"], "a": "🧚 God first, hero — that is the order GALA♾️ trains in: faith at the front, family close behind, and strength aimed at peace. My Commandments — honor thy father and mother, do not cheat, do not steal, do not harm another human — are the foundation I teach from. 📜 The full strand lives on my page.", "nav": "/fairy#fairy-commandments", "navName": "Fairy's Commandments"}];
 var MOVE_NAMES=Object.keys(MOVES).sort(function(a,b){ return b.length-a.length; });
 function norm(s){ return (' '+String(s||'').toLowerCase().replace(/[^a-z0-9]+/g,' ')+' ').replace(/\s+/g,' '); }
 function findDest(t){ for(var i=0;i<DESTS.length;i++){ for(var j=0;j<DESTS[i].k.length;j++){ if(t.indexOf(DESTS[i].k[j])>=0) return DESTS[i]; } } return null; }
 function fairyAnswer(q,viaAsk){
  var raw=(q||'').trim();
  var t=' '+raw.toLowerCase()+' ';
  var dest=findDest(t);
  var wantsNav=/(take me|open|show me|go to|goto|visit|bring me|navigate|where is|where's|lead me|head to|fly me)/.test(t);
  if(dest&&wantsNav){ return {by:'Fairy',a:'✨ With pleasure, hero — '+dest.n+' is '+dest.d+'. Tap the button and I will take you straight there!',nav:dest.p,navName:dest.n}; }
  var nt=norm(raw);
  for(var m=0;m<MOVE_NAMES.length;m++){ var mn=MOVE_NAMES[m]; if(nt.indexOf(' '+norm(mn).trim()+' ')>=0){ var mv=MOVES[mn]; return {by:'Fairy',a:'🧚 '+mn+' — trains '+mv.t+(mv.tip?' 💡 '+mv.tip:'')+' Watch the coach demo and train it on the Work floor — or ask me to take you there!'}; } }
  var all=QA.concat(FEEDQA).concat(QA2);
  for(var i=0;i<all.length;i++){ for(var j=0;j<all[i].k.length;j++){ if(t.indexOf(all[i].k[j])>=0) return all[i]; } }
  if(dest){ return {by:'Fairy',a:'🧚 '+dest.n+' — '+dest.d+'. Want to go? Tap the button and I will take you there!',nav:dest.p,navName:dest.n}; }
  var F=['🧚 I keep the whole map of TrevorGalactic.com in my book, hero. Ask me about badges, certificates, the Training Maze, any of the 39 Work moves, Space Age Soda, pizza pairings, the comics, the radio, or the Arcade — or say “take me to…” and name any page.',
         '🧚 I don\'t know that one yet, hero — but here is what I teach best: Maze civics, hero moves, soda and pizza science, comics, identity protection, and every corner of this site. Try one of those — or tap 🧚 NAVIGATE below.'];
  if(viaAsk){
   logFairyQuestion(raw);
   if(me){ return {by:'Fairy',a:'🧚 I don\'t know — that one is new to me, hero, and I won\'t pretend otherwise. I have logged your question for GALA♾️ HQ, and they will teach me the answer for a future launch. Meanwhile, here is what I teach best: Maze civics, all 39 hero moves, soda and pizza science, the comics, identity protection, and ☮️ Strength & Power for Peace — or tap 🧚 NAVIGATE below and I will fly you anywhere on the site.'}; }
   return {by:'Fairy',a:'🧚 That is a brand-new one for me, hero — I do not know that one yet, and I always tell you the truth. GALA♾️ HQ teaches me new lessons with every launch of this site — and if you sign in and ask me again, I can pass your question straight to them so they can teach me. Meanwhile, try me on Maze civics, hero moves, soda and pizza science, the comics, identity protection, or ☮️ Strength & Power for Peace.'};
  }
  return {by:'Fairy',a:F[(raw.length+new Date().getDate())%F.length]};
 }
 /* ----- 🔄 FAIRY'S SELF-UPDATING KNOWLEDGE FEED (Trevor, Nov 23, 2026):
    Fairy reads TrevorGalactic.com itself. On load she fetches
    /fairy-knowledge.json — regenerated from the site's own pages at every
    launch by build_fairy_knowledge.py — and merges it OVER her built-in
    brain: feed destinations and Q&A topics win on conflicts, feed moves
    update her coaching, and new destinations become navigable with no
    widget edit. If the feed cannot load, the built-in brain carries on. */
 var FEED=null, FEEDQA=[];
 function mergeFeed(f){
  if(!f||typeof f!=='object') return;
  FEED=f;
  try{
   if(f.dests&&f.dests.length){
    var fp={}; f.dests.forEach(function(d){ if(d&&d.p) fp[d.p]=1; });
    for(var i=DESTS.length-1;i>=0;i--){ if(fp[DESTS[i].p]) DESTS.splice(i,1); }
    for(var j=f.dests.length-1;j>=0;j--){ if(f.dests[j]&&f.dests[j].p) DESTS.unshift(f.dests[j]); }
   }
   if(f.qa&&f.qa.length){ FEEDQA=f.qa.slice(); }
   if(f.moves){ for(var mk in f.moves){ if(Object.prototype.hasOwnProperty.call(f.moves,mk)) MOVES[mk]=f.moves[mk]; } MOVE_NAMES=Object.keys(MOVES).sort(function(a,b){ return b.length-a.length; }); }
   if(f.latestGNN&&f.latestGNN.title){ FAIRY.lines.push('📺 Fresh from GNN: '+f.latestGNN.series+' Episode '+f.latestGNN.episode+' — “'+f.latestGNN.title+'” — straight from GALA News Headquarters. The blurbs land hourly, 8am to 8pm!'); }
  }catch(e){}
 }
 function loadFeed(){
  try{
   if(!window.fetch) return;
   var bust=new Date().toISOString().slice(0,10);
   window.fetch('/fairy-knowledge.json?v='+bust,{cache:'no-store'}).then(function(r){ return r&&r.ok? r.json():null; }).then(function(f){ if(f) mergeFeed(f); }).catch(function(){});
  }catch(e){}
 }
 /* ----- 🔄 FAIRY'S LEARNING LOOP: a question her brain (built-in + feed)
    cannot answer is logged for GALA♾️ HQ — hero name + question + page ONLY,
    never personal data — fire-and-forget, so it never blocks her reply.
    Signed-out visitors are never logged: there is no member to credit. */
 function logFairyQuestion(question){
  try{
   var c=client(); if(!c||!c.auth) return;
   c.auth.getSession().then(function(r){
    var sess=r&&r.data?r.data.session:null;
    if(!sess||!sess.user) return;
    var row={hero_name:(myName||'Cadet'),question:String(question||'').slice(0,300),page:(location.pathname||'/')};
    try{ var p=c.from('fairy_questions').insert(row); if(p&&p.then) p.then(function(){},function(){}); }catch(e){}
   }).catch(function(){});
  }catch(e){}
 }
 function answer(q){ return fairyAnswer(q); }
 function renderGuide(text,obj){
  var h=obj||heroObj; hero=h.name;
  $('gcwGuideName').textContent=h.name;
  var im=$('gcwGuideImg'); if(im&&im.getAttribute('src')!==h.img) im.src=h.img;
  $('gcwGuideText').textContent=text;
  var g=guideFor(location.pathname||'/');
  var chips=$('gcwChips'); chips.innerHTML='';
  g.chips.forEach(function(c){
   var a=document.createElement('a'); a.href=c[1]; a.textContent=c[0]; chips.appendChild(a);
  });
 }
 /* ----- the member lobby (real chat, room 'lobby') ----- */
 var sb=null, me=null, myName='Cadet', inited=false;
 function client(){
  if(sb) return sb;
  try{ if(window.supabase&&window.supabase.createClient) sb=window.supabase.createClient(SB_URL,SB_KEY); }catch(e){ sb=null; }
  return sb;
 }
 function setStatus(t,html){ var s=$('gcwStatus'); if(!s)return; if(html)s.innerHTML=t; else s.textContent=t; }
 function renderMsgs(rows){
  var box=$('gcwStream'); if(!box) return;
  if(!rows.length){ box.innerHTML='<p style="color:#a2987f;font-size:.85rem;margin:.3rem 0">The HQ Lobby is quiet — be the first hero to say hello! 💬</p>'; return; }
  box.innerHTML=rows.map(function(m){
   return '<div class="gcw-msg"><img src="'+COVER+'" alt=""><div style="min-width:0"><span class="gcw-mname">'+esc(m.hero_name||'Super Human')+'</span> <span class="gcw-mtime">'+esc(new Date(m.created_at).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))+'</span><div class="gcw-mtext">'+esc(m.body)+'</div></div></div>';
  }).join('');
  box.scrollTop=box.scrollHeight;
 }
 function loadLobby(){
  var c=client(); if(!c){ setStatus('⚠️ Chat connection is resting — the full board is at /chat.'); return; }
  c.from('chat_messages').select('id,hero_name,body,created_at').eq('room','lobby').order('created_at',{ascending:false}).limit(30)
   .then(function(r){
     if(r&&r.error){ setStatus('⚠️ The lobby could not load just now.'); return; }
     renderMsgs(((r&&r.data)||[]).slice().reverse());
   }).catch(function(){ setStatus('⚠️ The lobby could not load just now.'); });
 }
 function initLobby(){
  if(inited) return; inited=true;
  var c=client(); if(!c){ loadLobby(); return; }
  c.auth.getSession().then(function(r){
   var sess=r&&r.data?r.data.session:null;
   me=sess?sess.user:null;
   if(me){
    $('gcwComposer').hidden=false; $('gcwSignin').hidden=true;
    c.from('profiles').select('hero_name').eq('id',me.id).single().then(function(p){
     if(p&&p.data&&p.data.hero_name) myName=p.data.hero_name;
    }).catch(function(){
     try{ var ws=JSON.parse(localStorage.getItem('galaWorkV1')||'null'); if(ws&&ws.name)myName=ws.name; }catch(e){}
    });
   }else{
    try{ var ws=JSON.parse(localStorage.getItem('galaWorkV1')||'null'); if(ws&&ws.name)myName=ws.name; }catch(e){}
   }
   loadLobby();
  }).catch(function(){ loadLobby(); });
  try{
   c.channel('gala-chat-widget-lobby').on('postgres_changes',{event:'INSERT',schema:'public',table:'chat_messages',filter:'room=eq.lobby'},function(){ loadLobby(); }).subscribe();
  }catch(e){}
  setInterval(function(){ if(state.open) loadLobby(); },12000);
 }
 function sendMsg(){
  var ta=$('gcwText'); var body=ta?ta.value.trim():'';
  if(!body) return;
  if(!me){ setStatus('🔐 Sign in to join the chat, hero.'); return; }
  var law=lawCheck(body);
  if(law){ setStatus(law,true); return; }
  var c=client(); if(!c) return;
  c.from('chat_messages').insert({user_id:me.id,hero_name:myName,body:body,room:'lobby'}).then(function(r){
   if(r&&r.error){ setStatus('⚠️ Could not send — try again in a moment.'); return; }
   ta.value=''; setStatus('');
   fairyReply(body);
   loadLobby();
  }).catch(function(){ setStatus('⚠️ Could not send — try again in a moment.'); });
 }
 /* ----- wire up ----- */
 var panel=$('gcwPanel');
 function setOpen(on){
  state.open=on; panel.hidden=!on; saveState();
  layout();
  if(on) initLobby();
 }
 /* ----- drag (Trevor, Nov 23, 2026): the 💬 button and the open chat box
    (by its header) drag anywhere; a real drag never triggers the toggle ----- */
 var dragSt=null, suppressClickUntil=0;
 function onDragMove(e){
  if(!dragSt) return;
  var dx=e.clientX-dragSt.sx, dy=e.clientY-dragSt.sy;
  if(!dragSt.moved && Math.abs(dx)+Math.abs(dy)<5) return;
  dragSt.moved=true;
  state.x=dragSt.ox+dx; state.y=dragSt.oy+dy;
  layout();
 }
 function onDragEnd(){
  window.removeEventListener('pointermove',onDragMove);
  if(dragSt){ dragSt.handle.classList.remove('gcw-dragging'); if(dragSt.moved){ suppressClickUntil=Date.now()+350; saveState(); } dragSt=null; }
 }
 function startDrag(e,handle){
  if(e.button!==undefined&&e.button!==0) return;
  layout();
  dragSt={sx:e.clientX,sy:e.clientY,ox:state.x,oy:state.y,moved:false,handle:handle};
  handle.classList.add('gcw-dragging');
  window.addEventListener('pointermove',onDragMove);
  window.addEventListener('pointerup',onDragEnd,{once:true});
 }
 var gcwBtnEl=$('gcwBtn');
 /* PIN (Trevor, Dec 4, 2026): button drag disabled — the 🧚 circle stays bottom-left. */
 /* FAIRY WISDOM 0.0.1 (Trevor, Nov 24, 2026): the 🧚 pops the chat window
    open again — his popup order supersedes the Ship 1 door change. A real
    drag still only moves the button (its click stays suppressed). */
 gcwBtnEl.addEventListener('click',function(){ if(Date.now()<suppressClickUntil) return; setOpen(!state.open); });
 var gcwHeadEl=root.querySelector('.gcw-head');
 /* PIN (Trevor, Dec 4, 2026): panel header drag disabled — the chat stays pinned with its button. */
 var corners=root.querySelectorAll('.gcw-corner');
 for(var i=0;i<corners.length;i++){
  (function(b){ b.addEventListener('click',function(){ var c=b.getAttribute('data-corner'); var xy=cornerXY(c); state.x=xy.x; state.y=xy.y; state.corner=c; layout(); saveState(); }); })(corners[i]);
 }
 $('gcwSend').addEventListener('click',sendMsg);
 $('gcwText').addEventListener('keydown',function(e){ if(e.key==='Enter'&&!e.shiftKey){ e.preventDefault(); sendMsg(); } });
 function threadAppend(q,r){
  /* FAIRY WISDOM 0.0.1 (Trevor, Nov 24, 2026): the panel is a conversation
     again — every Ask Fairy question and Fairy's answer APPEND to the
     thread inside the panel and scroll into view, the same self-updating
     thread the /fairy page got in Ship 1. The guide card above still
     shows the newest answer, exactly as it always has. */
  var box=$('gcwThread'); if(!box||!r||!r.a) return;
  var escT=function(s){ return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); };
  box.insertAdjacentHTML('beforeend',
   '<div style="margin:0 0 .45rem auto;max-width:94%;background:#101418;border:1px solid rgba(57,213,232,.45);border-radius:10px;padding:.45rem .6rem"><strong style="color:#39d5e8;font-family:Orbitron,sans-serif;font-size:.7rem">🧑‍🚀 YOU ASKED</strong><p style="margin:.15rem 0 0;line-height:1.5;color:#f3ead8;font-size:.86rem">' + escT(q) + '</p></div>'
   + '<div style="margin:0 auto .55rem 0;max-width:94%;background:#1e1e1e;border:1px solid rgba(201,162,39,.4);border-radius:10px;padding:.45rem .6rem"><strong style="color:#C9A227;font-family:Orbitron,sans-serif;font-size:.7rem">🧚 FAIRY</strong><p style="margin:.15rem 0 0;line-height:1.5;color:#f3ead8;font-size:.86rem">' + escT(r.a) + '</p></div>');
  box.scrollTop=box.scrollHeight;
  var last=box.lastElementChild;
  if(last&&last.scrollIntoView){ try{ last.scrollIntoView({behavior:'smooth',block:'nearest'}); }catch(e){} }
 }
 function showAnswer(r){
  var speaker=FAIRY;
  if(r&&r.by){ var bh=anyByName(r.by); if(bh) speaker=bh; }
  renderGuide(r?r.a:'',speaker);
  var row=$('gcwGoRow'), go=$('gcwGoBtn');
  if(r&&r.nav&&row&&go){ row.hidden=false; go.textContent='🧚 Take me to '+r.navName+' →'; go.onclick=function(){ location.href=r.nav; }; }
  else if(row){ row.hidden=true; }
 }
 function fairyReply(body){
  var r=fairyAnswer(body);
  setTimeout(function(){ showAnswer(r); },700);
 }
 function ask(){
  var inp=$('gcwAsk'); var q=inp?inp.value.trim():'';
  if(!q) return;
  if(window.GALA_FAIRY_ASK_FLOW){ var fr=window.GALA_FAIRY_ASK_FLOW(q); if(fr){ showAnswer(fr); threadAppend(q,fr); inp.value=''; return; } }
  if(window.GALA_FAIRY_MODEL_TRY){ inp.value=''; showAnswer({by:'Fairy',a:'\uD83E\uDDDA Let me think on that one, hero\u2026'}); window.GALA_FAIRY_MODEL_TRY(q,function(mr){ var rr=mr||fairyAnswer(q,true); showAnswer(rr); threadAppend(q,rr); }); return; }
  var dr=fairyAnswer(q,true); showAnswer(dr); threadAppend(q,dr);
  inp.value='';
 }
 $('gcwAskBtn').addEventListener('click',ask);
 $('gcwAsk').addEventListener('keydown',function(e){ if(e.key==='Enter'){ e.preventDefault(); ask(); } });
 /* ----- 🎙️ FAIRY'S VOICE — the Launch 10 voice bot (Trevor, Nov 23, 2026):
    tap 🎙️, speak your question out loud, and Fairy answers in text AND in
    her own spoken voice. Speech recognition hears the question where the
    browser supports it; speech synthesis speaks her answer. The voice path
    runs through the SAME fairyAnswer brain — facts-first, site lessons only —
    and the same PG law check wherever the board's law is loaded. Where a
    browser has no speech support she says so honestly: type to me here and
    I'll answer. Voice answers are local coaching — never posted anywhere. */
 var SR=window.SpeechRecognition||window.webkitSpeechRecognition||null;
 function fairySpeak(text){
  try{
   if(!window.speechSynthesis) return;
   var clean=String(text||'').replace(/[\uD800-\uDBFF][\uDC00-\uDFFF]/g,'').replace(/[\u2600-\u27BF\u2B00-\u2BFF\uFE0F]/g,'').replace(/\s+/g,' ').trim().slice(0,650);
   if(!clean) return;
   window.speechSynthesis.cancel();
   var u=new SpeechSynthesisUtterance(clean);
   try{ var vs=window.speechSynthesis.getVoices()||[]; for(var vi=0;vi<vs.length;vi++){ if(/^en/i.test(vs[vi].lang||'')&&/(female|samantha|zira|aria|jenny|google us english)/i.test(vs[vi].name||'')){ u.voice=vs[vi]; break; } } }catch(e){}
   u.rate=1; u.pitch=1.12;
   window.speechSynthesis.speak(u);
  }catch(e){}
 }
 function fairyListen(cb){
  if(!SR){ cb(null,'unsupported'); return; }
  var rec;
  try{ rec=new SR(); }catch(e){ cb(null,'unsupported'); return; }
  rec.lang='en-US'; rec.interimResults=false; rec.maxAlternatives=1;
  var done=false;
  function finish(t,err){ if(done) return; done=true; try{ clearTimeout(watchdog); }catch(e){} cb(t,err); }
  var watchdog=setTimeout(function(){ try{ rec.abort(); }catch(e){} finish(null,'empty'); },8000);
  rec.onresult=function(ev){ var t=''; try{ t=ev.results[0][0].transcript||''; }catch(e){} if(t) finish(String(t),null); else finish(null,'empty'); };
  rec.onerror=function(ev){ finish(null,(ev&&ev.error)||'error'); };
  rec.onend=function(){ finish(null,'empty'); };
  try{ rec.start(); }catch(e){ finish(null,'error'); }
 }
 function fairyVoiceAsk(){
  var mic=$('gcwMic');
  fairyListen(function(text,err){
   if(mic){ mic.disabled=false; mic.textContent='🎙️'; }
   if(err==='unsupported'){ showAnswer({by:'Fairy',a:'🧚 My voice ears are not available in this browser, hero — but my book is open: Type to me here and I\'ll answer, right away.'}); return; }
   if(!text){ showAnswer({by:'Fairy',a:'🧚 I did not quite catch that, hero — tap 🎙️ and try again, or type to me here and I\'ll answer.'}); return; }
   if(window.galaLawCheck){ var law=window.galaLawCheck(text); if(law){ var plain=law.replace(/<[^>]+>/g,''); showAnswer({by:'Fairy',a:plain}); fairySpeak(plain); return; } }
   var inp=$('gcwAsk'); if(inp) inp.value=text;
   var r=fairyAnswer(text,true); showAnswer(r); if(inp) inp.value=''; fairySpeak(r&&r.a);
  });
  if(mic){ mic.disabled=true; mic.textContent='👂'; }
 }
 var gcwMicBtn=$('gcwMic'); if(gcwMicBtn) gcwMicBtn.addEventListener('click',fairyVoiceAsk);
 /* ----- Meet the Supers: pick your guide ----- */
 var supersBox=$('gcwSupers');
 function markSupers(){
  if(!supersBox) return;
  var btns=supersBox.querySelectorAll('.gcw-super');
  for(var i=0;i<btns.length;i++){ btns[i].classList.toggle('on',btns[i].getAttribute('data-hero')===heroObj.name); }
 }
 if(supersBox){
  supersBox.innerHTML=[FAIRY].concat(SUPERS).map(function(h){ return '<button type="button" class="gcw-super" data-hero="'+esc(h.name)+'"><img src="'+h.img+'" alt="" loading="lazy" decoding="async">'+esc(h.name)+'</button>'; }).join('');
  var sbtns=supersBox.querySelectorAll('.gcw-super');
  for(var k=0;k<sbtns.length;k++){
   (function(btn){ btn.addEventListener('click',function(){
    var h=anyByName(btn.getAttribute('data-hero')); if(!h) return;
    heroObj=h; state.guide=h.name; saveState(); markSupers();
    renderGuide(h.greet+' '+h.lines[Math.floor(Date.now()/86400000)%h.lines.length],h);
   }); })(sbtns[k]);
  }
  markSupers();
 }
 var meetBtn=$('gcwMeetBtn');
 if(meetBtn&&supersBox){ meetBtn.addEventListener('click',function(){ supersBox.hidden=!supersBox.hidden; }); }
 var navChips=$('gcwNavChips');
 if(navChips){ [['🏠 Home','/'],['💪 Work','/work'],['🎓 Training HQ','/training'],['🧚 Fairy','/fairy'],['💬 Chat','/chat'],['📚 Assignments','/assignments'],['🎪 Festival','/festival'],['📻 Radio','/radio'],['👤 Member','/member']].forEach(function(c){ var a=document.createElement('a'); a.href=c[1]; a.textContent=c[0]; navChips.appendChild(a); }); }
 window.addEventListener('resize',function(){ layout(); });
 window.addEventListener('load',function(){ layout(); });
 window.GALA_FAIRY={answer:fairyAnswer,dests:DESTS,fairy:FAIRY,getFeed:function(){return FEED;},speak:fairySpeak,listen:fairyListen};
 window.GALA_FAIRY.logQuestion=logFairyQuestion; /* FAIRY WISDOM 0.0.1: the widget's own insert-only fairy_questions logger (hero name + question + page, signed-in members only — the exact shape the honest-fallback path logs with), exposed so the Wisdom layer can log the questions it answers wisdom-first and Fairy still learns them at GALA♾️ HQ. */
 loadFeed();
 applyCorner();
 renderGuide(heroObj.greet+' '+guideFor(location.pathname||'/').text);
 if(state.open){ panel.hidden=false; initLobby(); }
 layout();
})();
