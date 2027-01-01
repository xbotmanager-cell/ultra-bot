// Modern 3D black pairing page: GET /pair (status + QR + pairing code, live poll).
// Whole page black mode: glass 3D tilt card, foil light, lime accent.
export function pairPageHtml() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ultra Bot — Pair WhatsApp</title>
<style>
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
:root{--lime:#9ce800;--lime2:#c8ff3d;--ink:#050505;--mut:#9aa39c;--line:rgba(255,255,255,.09)}
html,body{margin:0;min-height:100%}
body{font-family:Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#000;color:#f4f6f4;min-height:100vh;display:grid;place-items:center;padding:22px 16px 34px;overflow-x:hidden;position:relative}
/* black 3D stage: glow orbs + grid floor */
.orb{position:fixed;border-radius:50%;filter:blur(70px);pointer-events:none;z-index:0}
.o1{width:420px;height:420px;background:rgba(156,232,0,.20);top:-140px;left:-110px;animation:float 9s ease-in-out infinite}
.o2{width:360px;height:360px;background:rgba(0,229,255,.13);bottom:-130px;right:-100px;animation:float 11s ease-in-out infinite reverse}
.o3{width:220px;height:220px;background:rgba(255,214,10,.10);top:42%;left:62%;animation:float 13s ease-in-out infinite}
@keyframes float{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-26px) scale(1.06)}}
.floor{position:fixed;left:-20%;right:-20%;bottom:-12%;height:46%;z-index:0;pointer-events:none;
background:linear-gradient(rgba(156,232,0,.14) 1px,transparent 1px),linear-gradient(90deg,rgba(156,232,0,.14) 1px,transparent 1px);
background-size:44px 44px;transform:perspective(520px) rotateX(64deg);transform-origin:top;
-webkit-mask-image:linear-gradient(to bottom,transparent,#000 45%);mask-image:linear-gradient(to bottom,transparent,#000 45%)}
.stage{perspective:1400px;z-index:1;width:min(460px,100%)}
.card{position:relative;transform-style:preserve-3d;will-change:transform;
background:linear-gradient(155deg,rgba(255,255,255,.09),rgba(255,255,255,.03) 42%,rgba(156,232,0,.06));
border:1px solid var(--line);border-radius:28px;padding:30px 26px 24px;
box-shadow:0 40px 90px rgba(0,0,0,.85),0 18px 34px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.14),0 0 0 1px rgba(0,0,0,.4),0 24px 70px rgba(156,232,0,.10);
backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);overflow:hidden}
.card::before{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;
background:radial-gradient(520px circle at var(--gx,50%) var(--gy,0%),rgba(200,255,61,.16),rgba(0,229,255,.06) 42%,transparent 68%)}
.card::after{content:"";position:absolute;inset:0;border-radius:inherit;pointer-events:none;
background:linear-gradient(115deg,transparent 30%,rgba(255,255,255,.09) 46%,transparent 62%);transform:translateX(var(--sheen,-60%))}
.z{transform:translateZ(38px);position:relative}.z2{transform:translateZ(56px);position:relative}
.logo{width:62px;height:62px;border-radius:19px;display:grid;place-items:center;font-size:31px;
background:linear-gradient(145deg,#1c2410,#0a0d06);border:1px solid rgba(156,232,0,.4);
box-shadow:0 14px 30px rgba(0,0,0,.7),0 0 26px rgba(156,232,0,.28),inset 0 1px 0 rgba(255,255,255,.18)}
h1{margin:16px 0 5px;font-size:27px;letter-spacing:-.4px}
h1 b{background:linear-gradient(90deg,var(--lime),var(--lime2),#ffd60a);-webkit-background-clip:text;background-clip:text;color:transparent}
.sub{color:var(--mut);margin:0 0 18px;font-size:14px;line-height:1.55}
.badge{display:inline-flex;align-items:center;gap:8px;padding:7px 14px;border-radius:999px;font-size:13px;font-weight:800;
background:rgba(255,176,32,.12);color:#ffb020;border:1px solid rgba(255,176,32,.35)}
.badge i{width:8px;height:8px;border-radius:50%;background:currentColor;box-shadow:0 0 12px currentColor;animation:pulse 1.6s infinite}
.badge.on{background:rgba(156,232,0,.13);color:var(--lime2);border-color:rgba(156,232,0,.45)}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.35}}
.qr{background:#fff;border-radius:20px;padding:16px;display:grid;place-items:center;margin:18px 0 6px;min-height:130px;color:#111;
box-shadow:0 22px 44px rgba(0,0,0,.65),0 0 34px rgba(156,232,0,.22)}
.qr img{width:238px;height:238px;display:block}
.code{font-size:36px;font-weight:900;letter-spacing:5px;text-align:center;color:#fff;cursor:pointer;
background:linear-gradient(160deg,rgba(156,232,0,.14),rgba(255,255,255,.03));
border:1px dashed rgba(156,232,0,.55);border-radius:20px;padding:18px 10px 13px;margin:16px 0 6px;
text-shadow:0 0 22px rgba(156,232,0,.55);box-shadow:inset 0 1px 0 rgba(255,255,255,.12),0 18px 38px rgba(0,0,0,.55)}
.code small{display:block;font-size:11px;letter-spacing:2px;color:var(--mut);font-weight:700;margin-top:6px;text-shadow:none}
ol{color:#c9d2ca;font-size:14px;line-height:1.75;padding-left:20px;margin:16px 0}
ol b{color:#fff}
label{font-size:12px;font-weight:800;letter-spacing:1.4px;color:var(--mut);text-transform:uppercase}
input{width:100%;margin:8px 0 14px;padding:15px 16px;border-radius:15px;border:1px solid rgba(255,255,255,.14);
background:rgba(0,0,0,.55);color:#fff;font-size:17px;outline:none;transition:.2s;box-shadow:inset 0 2px 10px rgba(0,0,0,.6)}
input:focus{border-color:var(--lime);box-shadow:0 0 0 3px rgba(156,232,0,.22),0 0 24px rgba(156,232,0,.18)}
button{width:100%;padding:16px;border:0;border-radius:16px;cursor:pointer;color:#0d1204;font-weight:900;font-size:16px;
background:linear-gradient(92deg,var(--lime),var(--lime2) 55%,#ffd60a);
box-shadow:0 16px 34px rgba(156,232,0,.28),0 8px 18px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.55);transition:.18s}
button:active{transform:translateY(2px) scale(.99)}button:disabled{opacity:.55;cursor:wait}
.err{color:#ff7b72;font-size:14px;min-height:20px;margin:10px 2px 0}
.foot{text-align:center;color:#5f6a61;font-size:12px;margin-top:16px;letter-spacing:.4px}
@media (prefers-reduced-motion:reduce){.orb,.badge i{animation:none}.card{transform:none!important}}
</style></head><body>
<div class="orb o1"></div><div class="orb o2"></div><div class="orb o3"></div><div class="floor"></div>
<div class="stage"><main class="card" id="card">
<div class="z2"><div class="logo">🤖</div>
<h1>Ultra <b>Bot</b></h1>
<p class="sub">Pair the bot number with WhatsApp. Session and all data are stored in Supabase — no disk.</p>
<span id="badge" class="badge"><i></i>Checking…</span></div>
<div class="z"><div id="qr" class="qr" style="display:none"></div>
<div id="code" class="code" style="display:none" title="Tap to copy"></div>
<ol><li>WhatsApp → <b>Settings → Linked devices</b></li>
<li><b>Link a device → Link with phone number instead</b></li>
<li>Enter the bot number below, then enter the pairing code</li></ol>
<label for="num">Bot phone number</label>
<input id="num" inputmode="tel" autocomplete="tel" placeholder="2557xxxxxxxx">
<button id="btn">Get pairing code</button><p id="err" class="err"></p>
<p class="foot">VIEBET ODDS BOT · SUPABASE SESSION · 18+</p></div>
</main></div>
<script>
const $=id=>document.getElementById(id),card=$('card');
function tilt(x,y){const r=card.getBoundingClientRect(),px=(x-r.left)/r.width,py=(y-r.top)/r.height;
card.style.transform='rotateX('+((.5-py)*10).toFixed(2)+'deg) rotateY('+((px-.5)*12).toFixed(2)+'deg)';
card.style.setProperty('--gx',(px*100)+'%');card.style.setProperty('--gy',(py*100)+'%');
card.style.setProperty('--sheen',((px*130-65))+'%')}
addEventListener('pointermove',e=>tilt(e.clientX,e.clientY),{passive:true});
addEventListener('pointerleave',()=>{card.style.transform=''});
let lastCode='';
async function poll(){try{const r=await fetch('/pair/status');const s=await r.json();
$('badge').innerHTML='<i></i>'+(s.connected?'Connected':'Not connected');
$('badge').className='badge'+(s.connected?' on':'');
if(s.pairingCode&&!s.connected){lastCode=s.pairingCode;$('code').style.display='block';
$('code').innerHTML=s.pairingCode+'<small>TAP TO COPY</small>'}else $('code').style.display='none';
if(s.qrDataUrl&&!s.connected){$('qr').style.display='grid';$('qr').innerHTML='<img alt="WhatsApp QR" src="'+s.qrDataUrl+'">'}else $('qr').style.display='none';
}catch(e){}}
$('code').onclick=()=>{if(lastCode&&navigator.clipboard)navigator.clipboard.writeText(lastCode.replace(/[^A-Z0-9]/gi,''))};
$('btn').onclick=async()=>{$('err').textContent='';const number=$('num').value.replace(/\\D/g,'');
if(number.length<10){$('err').textContent='Enter a valid number with country code.';return}
$('btn').disabled=true;$('btn').textContent='Requesting…';
try{const r=await fetch('/pair/code',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({number})});
const s=await r.json();if(!r.ok)throw new Error(s.error||'Failed');poll()}
catch(e){$('err').textContent=e.message}
$('btn').disabled=false;$('btn').textContent='Get pairing code'};
poll();setInterval(poll,3000);
</script></body></html>`;
}
