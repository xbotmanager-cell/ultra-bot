// Modern pairing page: GET /pair (status + QR + pairing code, live poll).
export function pairPageHtml() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>VieBet Bot — Pair WhatsApp</title>
<style>
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0b0f0c;color:#f2f5f2;min-height:100vh;display:grid;place-items:center;padding:20px}
.card{width:min(440px,100%);background:#141a15;border:1px solid #263028;border-radius:24px;padding:28px;box-shadow:0 24px 60px rgba(0,0,0,.5)}
h1{margin:0 0 4px;font-size:24px}.sub{color:#9fb3a4;margin:0 0 20px;font-size:14px}
.badge{display:inline-block;padding:6px 12px;border-radius:999px;font-size:13px;font-weight:700;background:#3a2b12;color:#ffb020}
.badge.on{background:#173d1e;color:#7ee787}
.qr{background:#fff;border-radius:16px;padding:14px;display:grid;place-items:center;margin:18px 0;min-height:120px;color:#111}
.qr img{width:240px;height:240px}
.code{font-size:34px;font-weight:800;letter-spacing:4px;text-align:center;background:#0b0f0c;border:1px dashed #3c4a3f;border-radius:16px;padding:16px;margin:14px 0}
label{font-size:13px;color:#9fb3a4}input{width:100%;margin:6px 0 12px;padding:13px 14px;border-radius:12px;border:1px solid #334036;background:#0b0f0c;color:#fff;font-size:16px}
button{width:100%;padding:14px;border:0;border-radius:14px;background:linear-gradient(90deg,#9ce800,#ffd60a);color:#111;font-weight:800;font-size:16px;cursor:pointer}
ol{color:#c7d4ca;font-size:14px;line-height:1.7;padding-left:20px}.err{color:#ff7b72;font-size:14px;min-height:18px}
</style></head><body><main class="card">
<h1>🤖 VieBet WhatsApp Bot</h1><p class="sub">Pair bot number with WhatsApp. Session inahifadhiwa Supabase.</p>
<span id="badge" class="badge">Checking…</span>
<div id="qr" class="qr" style="display:none"></div>
<div id="code" class="code" style="display:none"></div>
<ol><li>WhatsApp → Settings → Linked devices</li><li>Link a device → Link with phone number instead</li><li>Weka namba ya bot, kisha ingiza pairing code hapo juu</li></ol>
<label>Bot phone number (mfano 2557xxxxxxxx)</label>
<input id="num" inputmode="tel" placeholder="2557xxxxxxxx">
<button id="btn">Get pairing code</button><p id="err" class="err"></p>
</main><script>
const $=id=>document.getElementById(id);
async function poll(){try{const r=await fetch('/pair/status');const s=await r.json();
$('badge').textContent=s.connected?'✅ Connected':'⏳ Not connected';
$('badge').className='badge'+(s.connected?' on':'');
if(s.pairingCode&&!s.connected){$('code').style.display='block';$('code').textContent=s.pairingCode}else $('code').style.display='none';
if(s.qrDataUrl&&!s.connected){$('qr').style.display='grid';$('qr').innerHTML='<img alt="QR" src="'+s.qrDataUrl+'">'}else $('qr').style.display='none';
}catch(e){}}
$('btn').onclick=async()=>{$('err').textContent='';const number=$('num').value.replace(/\\D/g,'');
if(number.length<10){$('err').textContent='Weka namba sahihi na country code.';return}
$('btn').disabled=true;$('btn').textContent='Requesting…';
try{const r=await fetch('/pair/code',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({number})});
const s=await r.json();if(!r.ok)throw new Error(s.error||'Failed');poll()}
catch(e){$('err').textContent=e.message}
$('btn').disabled=false;$('btn').textContent='Get pairing code'};
poll();setInterval(poll,3000);
</script></body></html>`;
}
