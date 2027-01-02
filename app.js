const $=s=>document.querySelector(s);
const fmt=v=>{v=Math.round((+v||0)*100)/100;if(Object.is(v,-0))v=0;return v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let state=null;try{state=JSON.parse(localStorage.getItem('payroll-v1')||'null')}catch(e){state=null}

/* ===== المزامنة مع موقع الرواتب المستقل =====
   web: العمل على الموقع نفسه والحفظ عليه. fixed: نسخة جهاز ثابتة تسحب
   أوتوماتيك مرة يومياً. portable: فلاشة تسحب بس عند «مزامنة المحمول».
   السحب دائماً نسخة طبق الأصل من الموقع ويستبدل نسخة الجهاز. */
const PAYROLL_CFG=window.PAYROLL_CONFIG||{mode:'fixed',siteUrl:'https://tailor-payroll-system.vercel.app'};
if(window.payrollAPI&&window.payrollAPI.mode)PAYROLL_CFG.mode=window.payrollAPI.mode;
const PAYROLL_SITE=(PAYROLL_CFG.siteUrl||'https://tailor-payroll-system.vercel.app').replace(/\/$/,'');
const PAYROLL_API=(PAYROLL_CFG.apiBase||PAYROLL_SITE).replace(/\/$/,'');
const PAYROLL_WEB='https://tailor-payroll-system.vercel.app/';
const PAYROLL_DOWNLOADS={windows:'https://github.com/tailorcompany9/payroll-demo/releases/download/v61/Payroll-Windows-Fixed-Setup-v61.exe',android:'https://github.com/tailorcompany9/payroll-demo/releases/download/v61/Payroll-Mobile-Fixed-v61.apk',portable:'https://github.com/tailorcompany9/payroll-demo/releases/download/v61/Payroll-Flash-Portable-v61.zip'};
function payrollDownloadButtons(){return `<div style="display:grid;gap:10px;margin:14px 0">
<a class="act" href="${PAYROLL_DOWNLOADS.windows}" style="display:block;text-align:center;padding:14px;border-radius:12px;text-decoration:none;font-weight:900">⬇️ تنزيل برنامج ويندوز إصدار 61 — يتثبت على سطح المكتب</a>
<a class="act" href="${PAYROLL_DOWNLOADS.android}" style="display:block;text-align:center;padding:14px;border-radius:12px;text-decoration:none;font-weight:900">⬇️ تنزيل برنامج أندرويد إصدار 61</a>
<a class="act" href="${PAYROLL_DOWNLOADS.portable}" style="display:block;text-align:center;padding:14px;border-radius:12px;text-decoration:none;font-weight:900">⬇️ تنزيل البرنامج المحمول (الفلاشة) إصدار 61</a></div>`}
function payrollSessionHeaders(){const t=localStorage.getItem('payroll-token');return t?{Authorization:'Bearer '+t}:{}}
function payrollStateHeaders(){const t=PAYROLL_CFG.mode==='web'?(localStorage.getItem('payroll-token')||localStorage.getItem('payroll-sync-token')):(localStorage.getItem('payroll-sync-token')||localStorage.getItem('payroll-token'));return t?{Authorization:'Bearer '+t}:{}}
function payrollAuthHeaders(){return payrollStateHeaders()}
let payrollAfterLogin=null;
async function payrollEnsureSession(next){
  try{const r=await fetch(PAYROLL_API+'/api/auth',{cache:'no-store',headers:payrollSessionHeaders()});const d=await r.json().catch(()=>({}));
    if(d.authed)return true;
  }catch(e){alert('مفيش اتصال بالموقع — اتأكد من النت وحاول تاني');return false}
  payrollAfterLogin=next||null;
  await payrollLoginScreen();
  return false;
}
let payrollPushT=null;
function payrollStatus(msg){const el=document.querySelector('#payrollSyncStatus');if(el)el.textContent=msg}
function payrollBar(){
  if(document.querySelector('#payrollBar'))return;
  if(PAYROLL_CFG.mode==='demo'){
    const bar=document.createElement('div');bar.id='payrollBar';
    bar.style.cssText='display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:8px 12px;background:#fff8e1;border-bottom:1px solid var(--line);font-size:14px;font-weight:800';
    bar.innerHTML='🧪 نسخة تجريبية ببيانات وهمية — نفس شاشات وحسابات موقع الرواتب إصدار 61، والتعديلات بتتحفظ في متصفحك بس ومش بتروح لأي موقع.';
    document.querySelector('header')?.after(bar);return;
  }
  const bar=document.createElement('div');bar.id='payrollBar';
  bar.style.cssText='display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:8px 12px;background:#fff;border-bottom:1px solid var(--line);font-size:14px';
  const last=localStorage.getItem('payroll-last-sync');
  bar.innerHTML=`<a href="${PAYROLL_WEB}" target="_blank" rel="noopener" style="font-weight:800;color:var(--brand-dark)">🌐 فتح موقع الرواتب</a>`
   +(PAYROLL_CFG.mode==='portable'?`<button class="act" onclick="payrollPull(true)">🔄 مزامنة المحمول</button>`:`<button class="ghost" onclick="payrollPull(true)">🔄 مزامنة الآن</button>`)
   +(PAYROLL_CFG.mode==='web'?'':`<button class="ghost" onclick="payrollSetToken()">🔑 رمز مزامنة هذا الجهاز</button>`)
   +`<button class="ghost" onclick="payrollDeviceToken()">➕ إنشاء رمز لجهاز جديد</button>`
   +`<button class="ghost" onclick="payrollDevices()">📱 الأجهزة والمزامنة</button><button class="ghost" onclick="payrollDownloads()">⬇️ تنزيل البرامج</button>`
   +`<button class="ghost" onclick="payrollChangePassword()">🔐 تغيير كلمة سر الرواتب</button>`
   +`<span id="payrollSyncStatus">العمل على موقع الرواتب المستقل — الحفظ على الموقع${last&&PAYROLL_CFG.mode!=='web'?' · آخر مزامنة: '+new Date(last).toLocaleString('ar-KW'):''}</span>`;
  document.querySelector('header')?.after(bar);
}

/* نافذة إدخال داخل البرنامج — window.prompt لا يعمل داخل برنامج
   الويندوز (Electron) ولا في WebView الموبايل، فكان زر المزامنة
   ما بيطلبش الرمز أصلاً. دي الخانة اللي بيتلصق فيها الرمز. */
function payrollAsk(o){
  return new Promise(resolve=>{
    document.querySelector('#payrollAskBox')?.remove();
    const box=document.createElement('div');box.id='payrollAskBox';
    box.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px';
    box.innerHTML=`<div style="background:#fff;border-radius:16px;max-width:520px;width:100%;padding:22px;box-shadow:0 18px 50px rgba(0,0,0,.35)">
      <h2 style="margin:0 0 8px;font-size:20px">${esc(o.title)}</h2>
      <p style="margin:0 0 14px;line-height:1.9">${o.body||''}</p>
      <input id="payrollAskInput" dir="${o.ltr?'ltr':'rtl'}" autocomplete="off" spellcheck="false"
        placeholder="${esc(o.placeholder||'')}" value="${esc(o.value||'')}"
        style="width:100%;box-sizing:border-box;padding:13px;border:2px solid var(--brand,#0b6b4f);border-radius:10px;font-size:16px;text-align:${o.ltr?'left':'right'}">
      <div id="payrollAskErr" style="color:#c0392b;font-weight:700;min-height:24px;margin-top:6px"></div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:8px">
        <button class="act" id="payrollAskOk" style="flex:1;padding:13px;font-size:16px">${esc(o.okText||'حفظ')}</button>
        ${o.copy?'<button class="ghost" id="payrollAskCopy" style="padding:13px">📋 نسخ الرمز</button>':''}
        <button class="ghost" id="payrollAskCancel" style="padding:13px">إلغاء</button>
      </div></div>`;
    document.body.appendChild(box);
    const inp=box.querySelector('#payrollAskInput'),err=box.querySelector('#payrollAskErr');
    const done=v=>{box.remove();resolve(v)};
    box.querySelector('#payrollAskOk').onclick=()=>{
      const v=inp.value.trim();
      if(!v&&!o.allowEmpty){err.textContent='الخانة فاضية — الصق الرمز الأول';inp.focus();return}
      done(v)};
    box.querySelector('#payrollAskCancel').onclick=()=>done(null);
    const cp=box.querySelector('#payrollAskCopy');
    if(cp)cp.onclick=async()=>{inp.select();
      try{await navigator.clipboard.writeText(inp.value);cp.textContent='اتنسخ ✓'}
      catch(e){document.execCommand&&document.execCommand('copy');cp.textContent='اتنسخ ✓'}};
    inp.addEventListener('keydown',e=>{if(e.key==='Enter')box.querySelector('#payrollAskOk').click();
      if(e.key==='Escape')done(null)});
    setTimeout(()=>{inp.focus();if(o.value)inp.select()},50);
  });
}
async function payrollAskToken(){
  return payrollAsk({title:'🔑 رمز مزامنة هذا الجهاز',ltr:true,okText:'حفظ الرمز والمزامنة',
    placeholder:'الصق رمز المزامنة هنا',
    body:'١) افتح <a href="'+PAYROLL_WEB+'" target="_blank" rel="noopener"><b>موقع الرواتب</b></a> وسجّل دخولك.<br>٢) اضغط زر «➕ إنشاء رمز لجهاز جديد» وانسخ الرمز.<br>٣) الصقه في الخانة دي واضغط «حفظ الرمز والمزامنة».<br>الرمز بيتحفظ على الجهاز ده مرة واحدة بس، وبعدها المزامنة لوحدها.'});
}
async function payrollSetToken(){
  const token=await payrollAskToken();
  if(!token)return;
  localStorage.setItem('payroll-sync-token',token);
  payrollPull(true);
}
async function payrollDeviceToken(){
  if(!await payrollEnsureSession(()=>payrollDeviceToken()))return;
  const name=await payrollAsk({title:'➕ إنشاء رمز لجهاز جديد',okText:'إنشاء الرمز',allowEmpty:true,
    placeholder:'اسم الجهاز (مثلاً: كمبيوتر المحل / موبايلي / الفلاشة)',
    body:'اكتب اسم الجهاز اللي هيزامن، وبعدها انسخ الرمز والصقه في البرنامج على الجهاز نفسه.'});
  if(name===null)return;
  try{const r=await fetch(PAYROLL_API+'/api/devices',{method:'POST',headers:{'content-type':'application/json',...payrollSessionHeaders()},body:JSON.stringify({name:name||'جهاز'})});
    const d=await r.json();if(!r.ok)throw new Error(d.error||'ما كملش');
    await payrollAsk({title:'➕ إنشاء رمز لجهاز جديد',ltr:true,copy:true,okText:'تمام، نسخته',value:d.token,
      body:'انسخ الرمز ده والصقه في البرنامج على الجهاز نفسه (زر «🔑 رمز مزامنة هذا الجهاز»).<br><b>بيظهر مرة واحدة بس.</b>'});
  }catch(e){alert('توليد الرمز ما كملش: '+e.message)}
}
async function payrollChangePassword(){
  if(!await payrollEnsureSession(()=>payrollChangePassword()))return;
  const current=await payrollAsk({title:'🔐 تغيير كلمة سر الرواتب',okText:'التالي',placeholder:'كلمة السر الحالية',body:'اكتب كلمة السر الحالية الأول.'});
  if(!current)return;
  const next=await payrollAsk({title:'🔐 تغيير كلمة سر الرواتب',okText:'تغيير كلمة السر',placeholder:'كلمة السر الجديدة (8 على الأقل)',body:'كلمة السر الجديدة 8 حروف أو أرقام على الأقل. بعد التغيير أي دخول قديم هيبطل.'});
  if(!next)return;
  try{const r=await fetch(PAYROLL_API+'/api/auth',{method:'PUT',headers:{'content-type':'application/json',...payrollSessionHeaders()},body:JSON.stringify({current,next})});
    const d=await r.json().catch(()=>({}));if(!r.ok)throw new Error(d.error||'ما كملش');
    if(d.token)localStorage.setItem('payroll-token',d.token);
    alert('اتغيرت كلمة سر الرواتب ✓');
  }catch(e){alert('تغيير كلمة السر ما كملش: '+e.message)}
}
function payrollFmtWhen(iso){
  if(!iso)return null;
  const d=new Date(iso);if(isNaN(d))return null;
  return d.toLocaleString('ar-KW',{day:'numeric',month:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'});
}
function payrollDevicesHtml(devices){
  if(!devices.length)return '<p style="line-height:1.9">لسه مفيش أجهزة بتزامن.<br>اضغط «➕ إنشاء رمز لجهاز جديد» واعمل رمز لكل جهاز (كمبيوتر / موبايل / فلاشة) والصقه في البرنامج على الجهاز نفسه.</p>';
  return '<div style="display:grid;gap:10px">'+devices.map(d=>`
    <div style="border:1px solid var(--line,#d8e2dc);border-radius:12px;padding:12px 14px">
      <div style="font-weight:900;font-size:17px">📱 ${esc(d.name||'جهاز')}</div>
      <div style="margin-top:6px;line-height:1.9">
        🔄 آخر مزامنة: <b>${payrollFmtWhen(d.lastSyncAt)||'لسه ما زامنش'}</b><br>
        📥 آخر نسخة إكسيل نزلت: <b>${payrollFmtWhen(d.lastExcelAt)||'لسه ما نزلش إكسيل'}</b>
      </div>
      <button class="ghost" data-del-device="${esc(d.id)}" data-del-name="${esc(d.name||'جهاز')}" style="margin-top:10px;padding:9px 16px;color:#c0392b;border-color:#e6b0aa;font-weight:800">🗑 حذف الجهاز</button>
    </div>`).join('')+'</div>';
}
async function payrollDownloads(){
  document.querySelector('#payrollDownloadsBox')?.remove();
  const box=document.createElement('div');box.id='payrollDownloadsBox';
  box.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px';
  box.innerHTML=`<div style="background:#fff;border-radius:16px;max-width:560px;width:100%;max-height:88vh;overflow:auto;padding:22px;box-shadow:0 18px 50px rgba(0,0,0,.35)">
    <h2 style="margin:0 0 6px;font-size:20px">⬇️ تنزيل برامج الرواتب</h2>
    <p style="margin:0;line-height:1.9">اختار النسخة المناسبة لجهازك. بعد التنزيل والتثبيت، اعمل رمز من زر «➕ إنشاء رمز لجهاز جديد» في الموقع والصقه في البرنامج من زر «🔑 رمز مزامنة هذا الجهاز».</p>
    ${payrollDownloadButtons()}
    <button class="ghost" id="payrollDownloadsClose" style="width:100%;padding:12px">إغلاق</button></div>`;
  document.body.appendChild(box);
  box.querySelector('#payrollDownloadsClose').onclick=()=>box.remove();
  box.addEventListener('click',e=>{if(e.target===box)box.remove()});
}
/* تنزيل كود البرمجة الكامل ZIP من صفحة الإعدادات (الموقع بس، بعد تسجيل الدخول). */
async function payrollDownloadSource(btn){
  if(!await payrollEnsureSession(()=>payrollDownloadSource(btn)))return;
  const msg=document.querySelector('#sourceMsg');
  if(btn)btn.disabled=true;
  if(msg)msg.textContent=tr('جارٍ تجهيز ملف الكود…');
  try{
    const r=await fetch(PAYROLL_API+'/api/source-code',{cache:'no-store',headers:payrollSessionHeaders()});
    if(!r.ok){let e='تعذر التنزيل';try{e=(await r.json()).error||e}catch(_){}throw new Error(e)}
    const blob=await r.blob();
    const name='كود-الرواتب-الكامل-'+new Date().toISOString().slice(0,10)+'.zip';
    if(window.AndroidNative&&AndroidNative.saveDownload){
      const b64=await new Promise((res,rej)=>{const fr=new FileReader();fr.onload=()=>res(String(fr.result).split(',')[1]);fr.onerror=rej;fr.readAsDataURL(blob)});
      AndroidNative.saveDownload(b64,name);
    }else{
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
    }
    if(msg)msg.innerHTML=`<div class="ok">${tr('تم تنزيل الملف:')} <b>${esc(name)}</b><br>${tr('هتلاقيه في مجلد')} <b>${tr('التنزيلات (Downloads)')}</b>.</div>`;
  }catch(e){if(msg)msg.innerHTML=`<div class="err">${tr('حدث خطأ:')} ${esc(e.message)}</div>`}
  if(btn)btn.disabled=false;
}
/* حجم قاعدة البيانات وعدّاد عمليات الشهر — في الإعدادات، بعد تسجيل الدخول.
   العدّاد داخلي تقريبي بيعد كل عملية قاعدة بيانات السيستم بينفذها،
   ومش هو رقم Prisma الرسمي. */
async function payrollDbStats(){
  const box=document.querySelector('#dbStatsBox');if(!box)return;
  try{
    const r=await fetch(PAYROLL_API+'/api/db-stats',{cache:'no-store',headers:payrollSessionHeaders()});
    const d=await r.json().catch(()=>({}));
    if(r.status===401){box.innerHTML='<button class="ghost" onclick="payrollEnsureSession(()=>payrollDbStats())">تسجيل دخول الرواتب لعرض الحجم والعمليات</button>';return}
    if(!r.ok)throw new Error(d.error||'تعذر القياس');
    const gb=b=>(b/1073741824).toFixed(3);
    const sizePct=Math.min(100,d.bytes/d.limitBytes*100);
    const opsPct=Math.min(100,d.opsUsed/d.opsLimit*100);
    const bar=(pct,color)=>`<div style="height:14px;background:#e3ece7;border-radius:8px;overflow:hidden;margin:6px 0"><div style="height:100%;width:${pct.toFixed(2)}%;background:${color};border-radius:8px"></div></div>`;
    box.innerHTML=`
    <div style="line-height:1.9">
      <b>حجم قاعدة البيانات:</b> ${gb(d.bytes)} جيجا من 2 جيجا (${sizePct.toFixed(1)}٪) — الباقي ${gb(Math.max(0,d.limitBytes-d.bytes))} جيجا
      ${bar(sizePct,d.warn?'#e67e22':'var(--brand,#0b6b4f)')}
      ${d.warn?'<div style="color:#d35400;font-weight:900">⚠️ تنبيه: حجم قاعدة البيانات وصل 1.75 جيجا أو أكثر، قرب من حد الـ2 جيجا.</div>':''}
      <b>عمليات قاعدة البيانات هذا الشهر (${esc(d.month)}):</b> المستعمل ${d.opsUsed.toLocaleString('en-US')} من 200,000 — الباقي ${d.opsRemaining.toLocaleString('en-US')} عملية
      ${bar(opsPct,opsPct>=87.5?'#e67e22':'var(--brand,#0b6b4f)')}
      <div>الحد الشهري بيتجدد يوم <b>${esc(d.renewalDate)}</b>.</div>
      <div style="color:#5a7268">ده عدّاد داخلي تقريبي: السيستم بيعد كل عملية قاعدة بيانات بينفذها من إصدار 54، وعمليات الشهر اللي قبله مش محسوبة. الرقم الرسمي عند Prisma وممكن يختلف شوية.</div>
    </div>`;
  }catch(e){
    box.innerHTML='<p style="color:#c0392b;font-weight:700">ما قدرناش نقيس حجم قاعدة البيانات والعمليات: '+esc(e.message)+'</p>';
  }
}
async function payrollDevices(){
  if(!await payrollEnsureSession(()=>payrollDevices()))return;
  document.querySelector('#payrollDevicesBox')?.remove();
  const box=document.createElement('div');box.id='payrollDevicesBox';
  box.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px';
  box.innerHTML=`<div style="background:#fff;border-radius:16px;max-width:560px;width:100%;max-height:88vh;overflow:auto;padding:22px;box-shadow:0 18px 50px rgba(0,0,0,.35)">
    <h2 style="margin:0 0 14px;font-size:20px">📱 الأجهزة اللي بتزامن</h2>
    <div id="payrollDevicesBody">بيحمّل…</div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:16px">
      <button class="ghost" id="payrollDevicesRefresh" style="flex:1;padding:12px">🔄 تحديث</button>
      <button class="act" id="payrollDevicesClose" style="flex:1;padding:12px">تمام</button>
    </div></div>`;
  document.body.appendChild(box);
  const load=async()=>{
    const body=box.querySelector('#payrollDevicesBody');
    try{const r=await fetch(PAYROLL_API+'/api/devices',{cache:'no-store',headers:payrollSessionHeaders()});
      const d=await r.json();if(!r.ok)throw new Error(d.error||'ما كملش');
      body.innerHTML=payrollDevicesHtml(d.devices||[]);
      body.querySelectorAll('[data-del-device]').forEach(btn=>btn.onclick=async()=>{
        const name=btn.dataset.delName;
        if(!confirm('حذف جهاز «'+name+'»؟\nالجهاز ده مش هيقدر يزامن تاني غير برمز جديد.'))return;
        btn.disabled=true;btn.textContent='بيحذف…';
        try{const r=await fetch(PAYROLL_API+'/api/devices',{method:'DELETE',headers:{'content-type':'application/json',...payrollSessionHeaders()},body:JSON.stringify({id:btn.dataset.delDevice})});
          const dd=await r.json();if(!r.ok)throw new Error(dd.error||'ما كملش');
          await load();
        }catch(e){alert('ما قدرناش نحذف الجهاز: '+e.message);btn.disabled=false;btn.textContent='🗑 حذف الجهاز'}
      });
    }catch(e){body.innerHTML='<p style="color:#c0392b;font-weight:700">ما قدرناش نجيب الأجهزة: '+esc(e.message)+'</p>'}
  };
  box.querySelector('#payrollDevicesRefresh').onclick=load;
  box.querySelector('#payrollDevicesClose').onclick=()=>box.remove();
  box.addEventListener('click',e=>{if(e.target===box)box.remove()});
  load();
}
/* الجهاز يبلّغ الموقع إن نسخة إكسيل نزلت عنده، عشان تبان في «الأجهزة والمزامنة». */
function payrollReportExcel(at){
  const token=localStorage.getItem('payroll-sync-token')||'';
  if(PAYROLL_CFG.mode==='web'||!token)return;
  fetch(PAYROLL_SITE+'/api/devices',{method:'POST',headers:{'content-type':'application/json',Authorization:'Bearer '+token},
    body:JSON.stringify({action:'excel',at:at||new Date().toISOString()})}).catch(()=>{});
}
let payrollPullBusy=false;
async function payrollPull(manual){
  if(payrollPullBusy)return false;
  if(localStorage.getItem('payroll-local-dirty')==='1'&&PAYROLL_CFG.mode==='fixed'){
    // تعديلات الجهاز بتترفع الأول، وبعدها السحب يجيب أحدث نسخة
    payrollStatus('بيرفع تعديلات الجهاز للموقع الأول…');
    await payrollPushNow();
    if(localStorage.getItem('payroll-local-dirty')==='1'){
      payrollStatus('⚠ تعديلات الجهاز لسه ما وصلتش الموقع — اتأكد من النت ورمز المزامنة وحاول تاني');
      if(manual)alert('تعديلات الجهاز لسه ما وصلتش الموقع، فالمزامنة وقفت عشان ما تمسحهاش. اتأكد من النت ورمز المزامنة وحاول تاني.');
      return false;
    }
  }
  if(localStorage.getItem('payroll-local-dirty')==='1'){
    if(!manual){payrollStatus('⚠ فيه تعديلات على الجهاز ده لسه ما اتزامنتش — المزامنة الأوتوماتيك واقفة عشان ما تمسحهاش');return false}
    if(!confirm('فيه تعديلات اتعملت على الجهاز ده ومش موجودة على الموقع. المزامنة هتستبدلها بنسخة الموقع وتضيع. متأكد؟'))return false;
  }
  payrollPullBusy=true;
  try{return await payrollPullInner(manual)}finally{payrollPullBusy=false}
}
async function payrollPullInner(manual){
  let token=localStorage.getItem('payroll-sync-token')||'';
  if(!token){
    if(!manual){payrollStatus('لسه ما اتزامنش — اضغط «🔑 رمز مزامنة هذا الجهاز» والصق الرمز مرة واحدة');return false}
    token=await payrollAskToken();
    if(!token)return false;
    localStorage.setItem('payroll-sync-token',token)}
  payrollStatus('بيسحب نسخة الموقع…');
  try{
    const ctl=typeof AbortController!=='undefined'?new AbortController():null;const timer=ctl?setTimeout(()=>ctl.abort(),25000):null;
    let r;try{r=await fetch(PAYROLL_SITE+'/api/state',{cache:'no-store',headers:{Authorization:'Bearer '+token},signal:ctl?ctl.signal:undefined})}finally{if(timer)clearTimeout(timer)}
    if(r.status===401){localStorage.removeItem('payroll-sync-token');
      if(manual){payrollStatus('الرمز اللي كان محفوظ مش صالح — الصق رمز جديد');
        const t2=await payrollAskToken();if(t2){localStorage.setItem('payroll-sync-token',t2);return payrollPull(true)}return false}
      throw new Error('رمز مزامنة هذا الجهاز غير صالح، اعمل واحد جديد من موقع الرواتب بزر «➕ إنشاء رمز لجهاز جديد»')}
    if(!r.ok)throw new Error('الموقع رد '+r.status);
    const d=await r.json();
    if(!d.state||!Array.isArray(d.state.employees)||!Array.isArray(d.state.movements)||!d.state.monthly||typeof d.state.monthly!=='object')throw new Error('نسخة الموقع مش سليمة');
    state=d.state;payrollBaseUpdatedAt=d.updatedAt||null;normalizeState(state);payrollBaseState=JSON.parse(JSON.stringify(state));
    localStorage.setItem('payroll-v1',JSON.stringify(state));
    localStorage.setItem('payroll-last-sync',new Date().toISOString());localStorage.removeItem('payroll-local-dirty');localStorage.setItem('payroll-synced-state','1');
    payrollStatus('آخر مزامنة: '+new Date().toLocaleString('ar-KW')+' ✓ نسخة طبق الأصل من الموقع');
    curMonth=state.months.includes(currentYm())?currentYm():state.months[state.months.length-1];renderNav();render();
    if(manual)toast('اتزامن — نسخة طبق الأصل من الموقع ✓');
    payrollDailyExcel(false);
    return true;
  }catch(e){payrollStatus('المزامنة ما كملتش: '+e.message);if(manual)alert('المزامنة ما كملتش: '+e.message);return false}
}
function payrollAutoDaily(){
  if(PAYROLL_CFG.mode!=='fixed')return;
  const check=()=>{const last=localStorage.getItem('payroll-last-sync');
    if(!last||new Date(last).toDateString()!==new Date().toDateString()||localStorage.getItem('payroll-synced-state')!=='1')payrollPull(false)};
  check();payrollDailyExcel(false);setInterval(()=>{check();payrollDailyExcel(false)},30*60*1000);
}
/* الإكسيل اليومي الأوتوماتيك (ويندوز ثابت بس): مرة كل يوم في المجلد
   اللي اختاره المستخدم على جهازه، بعد ما تكون البيانات متزامنة. */
let payrollDailyBusy=false;
async function payrollDailyExcel(manual){
  if(PAYROLL_CFG.mode!=='fixed'||!window.payrollAPI||!payrollAPI.exportDailyExcel||payrollDailyBusy)return null;
  if(!state||localStorage.getItem('payroll-synced-state')!=='1')return null;
  payrollDailyBusy=true;
  try{
    const r=await payrollAPI.exportDailyExcel(state,stmtEmp);
    if(r&&r.path&&!r.skipped){payrollReportExcel(r.lastAt);payrollStatus('📥 نزل إكسيل النهاردة: '+r.path)}
    if(manual){
      const msg=document.querySelector('#dailyMsg');
      if(msg)msg.innerHTML=r&&r.needsFolder?'<div class="warn">اختار مجلد الإكسيل اليومي الأول من الزر اللي فوق.</div>'
        :r&&r.path?`<div class="ok">تم تنزيل الملف في:<br><b dir="ltr">${esc(r.path)}</b></div>`:'تم الإلغاء';
      payrollDailyInfoFill();
    }
    return r;
  }catch(e){if(manual){const msg=document.querySelector('#dailyMsg');if(msg)msg.innerHTML='<div class="err">الإكسيل اليومي ما نزلش: '+esc(e.message)+'</div>'}return null}
  finally{payrollDailyBusy=false}
}
async function payrollDailyInfoFill(){
  const el=document.querySelector('#dailyInfo');if(!el||!window.payrollAPI||!payrollAPI.dailyExcelInfo)return;
  try{const i=await payrollAPI.dailyExcelInfo();
    el.innerHTML='المجلد: <b dir="ltr">'+esc(i.folder)+'</b>'+(i.chosen?'':' (لسه ما اخترتش مجلد — اضغط «اختيار مجلد الإكسيل اليومي»)')
      +(i.lastPath?'<br>آخر نسخة: <b dir="ltr">'+esc(i.lastPath)+'</b>':'<br>لسه ما نزلش إكسيل يومي.');
  }catch(e){el.textContent='تعذر قراءة إعدادات الإكسيل اليومي.'}
}
async function payrollChooseDailyFolder(){
  if(!window.payrollAPI||!payrollAPI.chooseDailyExcelFolder)return;
  await payrollAPI.chooseDailyExcelFolder();payrollDailyInfoFill();payrollDailyExcel(true);
}
let payrollBaseUpdatedAt=null,payrollDirty=false,payrollBaseState=null;
/* الحفظ متسلسل: طلب واحد بس في الطريق في أي وقت، والتعديل أثناء
   الحفظ يستنى دوره ويتبعت بأساس النسخة الجديدة.
   ولو حصل تعارض حقيقي نادر (شاشة تانية حفظت في نفس الوقت)،
   السيستم بيجيب الأحدث ويدمج تعديلك عليه تلقائياً ويحفظ، بدل
   ما يضيع تعديلك ويطلع تنبيه. سبب الرسالة المتكررة قبل كده كان
   أساس النسخة مقصوصاً لمللي ثانية فما بيطابقش قيمة القاعدة. */
let payrollPushInFlight=false,payrollEditGen=0,payrollConflicted=false;
function payrollPush(){
  if(PAYROLL_CFG.mode!=='web'&&PAYROLL_CFG.mode!=='fixed')return;
  if(PAYROLL_CFG.mode==='fixed'&&!localStorage.getItem('payroll-sync-token')){payrollStatus('⚠ التعديل اتحفظ على الجهاز بس — اضغط «🔑 رمز مزامنة هذا الجهاز» والصق الرمز عشان يوصل الموقع');return}
  payrollDirty=true;payrollEditGen++;
  if(payrollConflicted){payrollStatus(PAYROLL_CFG.mode==='web'?'⚠ البيانات اتغيّرت من مكان تاني — حدّث الصفحة قبل أي تعديل جديد':'⚠ البيانات اتغيّرت من مكان تاني — اضغط «🔄 مزامنة الآن» قبل أي تعديل جديد');return}
  clearTimeout(payrollPushT);
  payrollPushT=setTimeout(payrollPushNow,400);
}
const payrollEq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function payrollMerge3(base,local,server){
  if(payrollEq(local,server))return local;
  if(payrollEq(base,local))return server;
  if(payrollEq(base,server))return local;
  const plain=x=>x&&typeof x==='object'&&!Array.isArray(x);
  if(plain(local)&&plain(server)){
    const out={};const keys=new Set([...Object.keys(base||{}),...Object.keys(local),...Object.keys(server)]);
    for(const k of keys){
      const inL=k in local,inS=k in server,inB=base&&k in base;
      if(inL&&inS)out[k]=payrollMerge3(inB?base[k]:undefined,local[k],server[k]);
      else if(inL&&!inS){if(!inB||!payrollEq(base[k],local[k]))out[k]=local[k]}
      else if(inS&&!inL){if(inB&&!payrollEq(base[k],server[k]))out[k]=server[k]}
    }
    return out;
  }
  if(Array.isArray(local)&&Array.isArray(server)
     &&local.every(x=>plain(x)&&x.id!==undefined)&&server.every(x=>plain(x)&&x.id!==undefined)){
    const bMap=new Map((Array.isArray(base)?base:[]).filter(x=>plain(x)&&x.id!==undefined).map(x=>[x.id,x]));
    const lMap=new Map(local.map(x=>[x.id,x]));
    const out=[];
    for(const sv of server){
      if(lMap.has(sv.id))out.push(payrollMerge3(bMap.get(sv.id),lMap.get(sv.id),sv));
      else if(!bMap.has(sv.id)||!payrollEq(bMap.get(sv.id),sv))out.push(sv);
    }
    for(const lv of local)if(!server.some(x=>x.id===lv.id))out.push(lv);
    return out;
  }
  return local; // نفس الخانة اتغيرت في الناحيتين: تعديل الشاشة الحالية يكسب
}
async function payrollRecoverConflict(){
  const r=await fetch(PAYROLL_API+'/api/state',{cache:'no-store',headers:payrollAuthHeaders()});
  if(!r.ok)throw new Error(r.status);
  const d=await r.json();
  const merged=payrollMerge3(payrollBaseState||d.state,state,d.state);
  state=merged;normalizeState(state);
  payrollBaseUpdatedAt=d.updatedAt||null;
  payrollBaseState=JSON.parse(JSON.stringify(d.state));
  try{localStorage.setItem('payroll-v1',JSON.stringify(state))}catch(e){}
  renderNav();render();
}
async function payrollPushNow(retry){
  if(payrollPushInFlight||payrollConflicted)return;
  payrollPushInFlight=true;
  const sentGen=payrollEditGen;
  const sentState=JSON.parse(JSON.stringify(state));
  try{const r=await fetch(PAYROLL_API+'/api/state',{method:'PUT',keepalive:true,headers:{'content-type':'application/json',...payrollAuthHeaders()},body:JSON.stringify({state:sentState,baseUpdatedAt:payrollBaseUpdatedAt})});
    const d=await r.json().catch(()=>({}));
    if(r.status===409&&d.conflict&&!retry){
      payrollPushInFlight=false;
      await payrollRecoverConflict();
      payrollStatus('اتزامن مع أحدث نسخة واتحفظ تعديلك ✓');
      return payrollPushNow(true);
    }
    if(r.status===409){payrollConflicted=true;payrollDirty=true;
      payrollStatus(PAYROLL_CFG.mode==='web'?'⚠ البيانات اتغيّرت من مكان تاني — حدّث الصفحة':'⚠ البيانات اتغيّرت من مكان تاني — اضغط «🔄 مزامنة الآن»');
      alert((d.error||'البيانات اتغيّرت من مكان تاني.')+'\nتعديلك الأخير ما اتحفظش على الموقع عشان ما يمسحش شغل أحدث.');return}
    if(!r.ok)throw new Error(r.status);
    payrollBaseUpdatedAt=d.updatedAt||payrollBaseUpdatedAt;
    payrollBaseState=sentState;
    if(payrollEditGen===sentGen){payrollDirty=false;
      if(PAYROLL_CFG.mode==='fixed'){localStorage.removeItem('payroll-local-dirty');localStorage.setItem('payroll-last-sync',new Date().toISOString());localStorage.setItem('payroll-synced-state','1')}
      payrollStatus('اتحفظ على الموقع ✓ '+new Date().toLocaleTimeString('ar-KW'));}
  }catch(e){payrollStatus('⚠ الحفظ على الموقع ما كملش — التعديل محفوظ على الجهاز، اتأكد من النت وهيترفع في المزامنة الجاية');if(PAYROLL_CFG.mode==='web')alert('الحفظ على الموقع ما كملش. ما تقفلش الصفحة وجرّب أي تعديل تاني.')}
  finally{payrollPushInFlight=false;
    if(!payrollConflicted&&payrollEditGen!==sentGen)payrollPushNow();}
}
window.addEventListener('beforeunload',e=>{if(payrollDirty&&PAYROLL_CFG.mode==='web'){e.preventDefault();e.returnValue=''}});

let page='home', curMonth=null, search='', deptFilter='', stmtEmp=null, editingPayEmp=null, kashfFilter='', homeYear=null;
function save(){let localOk=true;try{localStorage.setItem(PAYROLL_CFG.mode==='demo'?'payroll-demo-v50':'payroll-v1',JSON.stringify(state))}catch(e){localOk=false}try{window.AndroidNative&&AndroidNative.saveData&&AndroidNative.saveData(JSON.stringify(state))}catch(e){}if(PAYROLL_CFG.mode!=='web'&&PAYROLL_CFG.mode!=='demo')try{localStorage.setItem('payroll-local-dirty','1')}catch(e){}if(!localOk&&PAYROLL_CFG.mode!=='web'){alert(tr('تعذر الحفظ على الجهاز، التعديل لم يُحفظ. نزّل نسخة احتياطية من صفحة تصدير إكسيل.'));return false}toast('تم الحفظ ✓');payrollPush();return true}
let toastT;function toast(m){const t=$('#toast');t.textContent=m;t.style.display='block';clearTimeout(toastT);toastT=setTimeout(()=>t.style.display='none',2200)}
function payrollLoading(msg){
  const m=document.querySelector('#main');
  if(m)m.innerHTML=`<div class="panel" style="text-align:center;padding:44px 18px"><div style="font-size:42px">🧾</div><h2>${msg||'بيحمّل بيانات الرواتب…'}</h2><p>استنى ثواني، البيانات جاية من الموقع.</p></div>`;
}
function payrollLoadError(msg){
  const m=document.querySelector('#main');
  if(m)m.innerHTML=`<div class="panel" style="text-align:center;padding:40px 18px"><h2>برنامج الرواتب</h2><p>${esc(msg)}</p><p style="display:flex;gap:10px;justify-content:center;flex-wrap:wrap"><button class="act" onclick="init()">🔄 حاول تاني</button></p></div>`;
}

async function payrollLoginScreen(){
  let setup=false;
  try{const r=await fetch(PAYROLL_API+'/api/auth',{cache:'no-store',headers:payrollSessionHeaders()});const d=await r.json();setup=!!d.setup}catch(e){}
  const m=document.querySelector('#main');
  m.innerHTML=`<div class="panel" style="max-width:420px;margin:30px auto;text-align:center">
    <div style="font-size:42px">🧾</div><h2>${setup?'حط كلمة سر للرواتب':'دخول الرواتب'}</h2>
    <p>${setup?'أول مرة: اختار كلمة سر خاصة بالرواتب، هتدخل بيها بعد كده.':'اكتب كلمة سر الرواتب.'}</p>
    <input id="payPw" type="password" placeholder="كلمة سر الرواتب" style="width:100%;text-align:center;margin:8px 0" autocomplete="current-password">
    ${setup?'<input id="payPw2" type="password" placeholder="اكتبها تاني للتأكيد" style="width:100%;text-align:center;margin:8px 0" autocomplete="new-password">':''}
    <div id="payPwErr" style="color:#c0392b;font-weight:700;min-height:24px"></div>
    <button class="act" style="width:100%" onclick="payrollLogin(${setup})">${setup?'حفظ والدخول':'دخول'}</button></div>`;
  const inp=document.querySelector('#payPw');inp?.focus();
  inp?.addEventListener('keydown',e=>{if(e.key==='Enter')payrollLogin(setup)});
}
async function payrollLogin(setup){
  const password=document.querySelector('#payPw').value;
  const confirm=setup?document.querySelector('#payPw2').value:'';
  const err=document.querySelector('#payPwErr');
  try{
    const r=await fetch(PAYROLL_API+'/api/auth',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({password,confirm})});
    const d=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error(d.error||'تعذر الدخول');
    if(d.token)localStorage.setItem('payroll-token',d.token);
    await init();
    if(PAYROLL_CFG.mode!=='web'&&localStorage.getItem('payroll-synced-state')!=='1'&&localStorage.getItem('payroll-local-dirty')!=='1')await payrollPull(false);
    const next=payrollAfterLogin;payrollAfterLogin=null;if(next)next();
  }catch(e){err.textContent=e.message}
}
async function init(){
  payrollLoading();
  try{
    if(PAYROLL_CFG.mode==='demo'){
      try{state=JSON.parse(localStorage.getItem('payroll-demo-v50')||'null')}catch(e){state=null}
      if(!state||!Array.isArray(state.employees)){
        const seed=await (await fetch('seed.json')).json();
        const cur=currentYm(), prev=ymFromIndex(ymIndex(cur)-1);
        state={employees:seed,startMonth:prev,statementMonths:[prev,cur],history:[],settings:{},
          movements:[
            {id:1,date:prev+'-05',empId:1,type:'أوفر تايم',amount:30,note:'تجريبي'},
            {id:2,date:prev+'-10',empId:2,type:'سلفه',amount:50,note:'تجريبي'},
            {id:3,date:prev+'-12',empId:3,type:'غياب',amount:1,note:'تجريبي'},
            {id:4,date:cur+'-08',empId:1,type:'خصومات',amount:10,note:'تجريبي'},
            {id:5,date:cur+'-09',empId:2,type:'خصومات اخري',amount:5,note:'تجريبي'}],
          monthly:{[prev]:{2:{pieces:40,model:10,deduct:20,notes:'تجريبي'},12:{traveling:true,travelDebtFrom:prev}},
                   [cur]:{2:{pieces:35,model:9,deduct:30},12:{traveling:true}}}};
        localStorage.setItem('payroll-demo-v50',JSON.stringify(state));
      }
    }
    if(PAYROLL_CFG.mode==='web'){
      const ctl=typeof AbortController!=='undefined'?new AbortController():null;
      const timer=ctl?setTimeout(()=>ctl.abort(),25000):null;
      let r;
      try{r=await fetch(PAYROLL_API+'/api/state',{credentials:'same-origin',cache:'no-store',headers:payrollAuthHeaders(),signal:ctl?ctl.signal:undefined})}
      finally{if(timer)clearTimeout(timer)}
      if(r.status===401||r.status===403){await payrollLoginScreen();return}
      if(!r.ok)throw new Error('الموقع رد '+r.status);
      const d=await r.json();state=d.state;payrollBaseUpdatedAt=d.updatedAt||null;payrollBaseState=JSON.parse(JSON.stringify(state));
      if(!state||!Array.isArray(state.employees))throw new Error('بيانات الرواتب اللي وصلت مش سليمة');
    }
    if(!state){
      state={employees:[],movements:[],monthly:{},history:[],startMonth:'2026-12',months:['2026-12'],statementMonths:['2026-12'],settings:{},resetEpoch:1};
      localStorage.setItem('payroll-v1',JSON.stringify(state));
    }
    normalizeState(state);curMonth=state.months.includes(currentYm())?currentYm():state.months[state.months.length-1];stmtEmp=state.employees[0]?.id;applySettings();renderNav();payrollBar();render();payrollAutoDaily();
  }catch(e){payrollLoadError('تعذر تحميل بيانات الرواتب من الموقع. اتأكد من النت وحاول تاني.')}
}
const PAGES=[['home','🏠 الرئيسية'],['employees','👥 الموظفون'],['movements','📅 الحركات اليومية'],['payroll','💰 الرواتب الشهرية'],['loans','💵 السلف'],['statement','🧾 كشف حساب'],['reports','📊 تقارير'],['eos','🏁 نهاية الخدمة والإجازات'],['customize','🛠️ التخصيص والحسابات'],['export','📥 تنزيل إكسيل والبيانات'],['settings','⚙️ الإعدادات']];
function renderNav(){const cur=PAGES.find(([k])=>k===page);$('#nav').innerHTML=`<div class="navdrop"><button class="navtoggle" onclick="toggleNav(event)" aria-haspopup="true">☰ ${cur?cur[1]:''} ▾</button><div class="navmenu" id="navMenu">${PAGES.map(([k,l])=>`<button class="${page===k?'active':''}" onclick="go('${k}')">${l}</button>`).join('')}</div></div>`}
function toggleNav(e){e.stopPropagation();$('#navMenu')?.classList.toggle('open')}
document.addEventListener('click',e=>{if(!e.target.closest('.navdrop'))$('#navMenu')?.classList.remove('open')});
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('#navMenu')?.classList.remove('open')});
function go(p){page=p;search='';editingPayEmp=null;kashfFilter='';renderNav();render();window.scrollTo(0,0)}
function isRealEmp(e){return !!(e&&(String(e.dept||'').trim()||String(e.job||'').trim()||String(e.type||'').trim()||+e.salary||+e.rate1||+e.rate2||+e.bank||+e.insurance))}
function realEmps(){return state.employees.filter(isRealEmp)}
/* حذف الموظف = آخر شهر داوم فيه: يفضل في كشوف الشهور لحد الشهر ده،
   ويختفي من كشوف الشهور اللي بعده، وبياناته وحركاته ما تتمسحش */
function empActiveIn(e,ym){return isRealEmp(e)&&(!e.lastMonth||ym<=e.lastMonth)}
function realEmpsIn(ym){return state.employees.filter(e=>empActiveIn(e,ym))}
function render(){if(document.body)document.body.dataset.page=page;({home:pgHome,employees:pgEmployees,movements:pgMovements,payroll:pgPayroll,loans:pgLoans,statement:pgStatement,reports:pgReports,eos:pgEos,customize:pgCustomize,export:pgExport,settings:pgSettings})[page]()}
/* شريط سحب يمين/يسار ثابت أسفل الشاشة دايماً أثناء وجود الجدول
   العريض في الشاشة، متزامن مع سحب الجدول نفسه، من غير ما تنزل
   لآخر الصفحة عشان تلاقيه. */
function setupHScroll(){document.querySelectorAll('.tblwrap:not(.kashfwrap)').forEach(w=>{
  let bar=w.nextElementSibling;
  if(!bar||!bar.classList.contains('hscroll')){bar=document.createElement('div');bar.className='hscroll';bar.setAttribute('aria-hidden','true');bar.innerHTML='<div></div>';w.after(bar)}
  bar._wrap=w;
  if(!bar._bound){bar._bound=true;
    bar.addEventListener('scroll',()=>{const ww=(bar.previousElementSibling&&bar.previousElementSibling.classList.contains('tblwrap'))?bar.previousElementSibling:bar._wrap;if(ww&&Math.abs(ww.scrollLeft-bar.scrollLeft)>1)ww.scrollLeft=bar.scrollLeft});
    const upd=()=>{const ww=bar._wrap;if(!ww||!ww.isConnected){bar.style.display='none';return}
      const need=ww.scrollWidth>ww.clientWidth+2;
      const r=ww.getBoundingClientRect();
      const area=x=>{const q=x.getBoundingClientRect();return Math.max(0,Math.min(q.bottom,window.innerHeight)-Math.max(q.top,0))*q.width};
      /* الشريط ظاهر طول ما في جدول عريض محتاج تمرير في الصفحة،
         حتى لو الجدول لسه تحت الشاشة، وبيختفي بس لو مفيش جدول.
         لو أكتر من جدول، الشريط للجدول الأوضح في الشاشة. */
      const eligible=[...document.querySelectorAll('.tblwrap:not(.kashfwrap)')]
        .filter(x=>x.scrollWidth>x.clientWidth+2);
      const winner=eligible.reduce((best,x)=>(!best||area(x)>area(best)+1)?x:best,null);
      const visible=need&&winner===ww;
      bar.style.display=(need&&visible)?'':'none';
      bar.style.left=r.left+'px';bar.style.right='auto';bar.style.width=r.width+'px';
      bar.firstChild.style.width=ww.scrollWidth+'px'};
    bar._upd=upd;
    window.addEventListener('scroll',upd,{passive:true});
    window.addEventListener('resize',upd);
    if(window.ResizeObserver){const ro=new ResizeObserver(upd);ro.observe(document.body)}}
  if(!w._hscrollBound){w._hscrollBound=true;
    w.addEventListener('scroll',()=>{const b=w.nextElementSibling;
      if(b&&b.classList.contains('hscroll')&&Math.abs(b.scrollLeft-w.scrollLeft)>1)b.scrollLeft=w.scrollLeft})}
  bar._upd&&bar._upd()})}
const _render0=render;render=function(){_render0();requestAnimationFrame(setupHScroll)};
/* تغيير الشهر والتبويبات بيرسموا الصفحة مباشرة (pgPayroll/pgLoans/
   pgStatement) من غير ما يعدّوا على render، فالشريط القديم بيتمسح مع
   إعادة الرسم والجديد ما بيتركبش. مراقبة محتوى الصفحة بتضمن تركيب
   الشريط بعد أي إعادة رسم مهما كان مصدرها. */
let _hscrollQueued=false;
function queueHScroll(){if(_hscrollQueued)return;_hscrollQueued=true;
  requestAnimationFrame(()=>{_hscrollQueued=false;
    document.querySelectorAll('.hscroll').forEach(b=>{
      if(!b.previousElementSibling||!b.previousElementSibling.classList.contains('tblwrap'))b.remove()});
    setupHScroll()})}
if(window.MutationObserver){const _mainEl=document.querySelector('#main');
  if(_mainEl)new MutationObserver(queueHScroll).observe(_mainEl,{childList:true,subtree:true})}


/* ---------- الشهور: الرواتب أوتوماتيك، والتحديد لكشف الحساب بس ---------- */
function months(){return monthsOf(state)}
function stmtMonths(){return statementMonthsOf(state)}
function curMonthObj(){return months().find(m=>m.key===curMonth)||months()[months().length-1]}
function monthsBtn(){return `<button class="ghost" onclick="monthsForm()">🗓 تحديد شهور كشف الحساب</button>`}
function monthsForm(){
  const dlg=$('#dlg');const ms=stmtMonths();
  dlg.innerHTML=`<h2>🗓 تحديد شهور كشف الحساب</h2>
  <p style="margin:4px 0 12px;line-height:1.8">التحديد ده لكشف الحساب بس. الرواتب الشهرية أوتوماتيك: أول ما الشهر يبدأ بيتحسب على طول من غير ما تحدده.</p>
  <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px">${ms.map(m=>`<span style="background:#eef6f1;border:1px solid #cfe0d7;border-radius:20px;padding:5px 12px">${m.label} <button class="danger" style="padding:1px 8px" onclick="delMonth('${m.key}')" title="حذف الشهر من كشف الحساب">✕</button></span>`).join('')}</div>
  <form class="grid" method="dialog" onsubmit="addMonth(event)">
  <label>إضافة شهر<input name="ym" type="month" required></label>
  <div style="display:flex;gap:8px;align-items:end"><button class="act">➕ إضافة الشهر</button></div></form>
  <form class="grid" method="dialog" onsubmit="setMonthRange(event)" style="margin-top:12px">
  <label>من شهر<input name="from" type="month" value="${ms[0].key}" required></label>
  <label>إلى شهر<input name="to" type="month" value="${ms[ms.length-1].key}" required></label>
  <div style="display:flex;gap:8px;align-items:end"><button class="act">تطبيق الفترة</button>
  <button class="ghost" type="button" onclick="document.querySelector('#dlg').close()">إغلاق</button></div></form>`;
  dlg.showModal();
}
function refreshMonths(){normalizeState(state);save();monthsForm();render()}
function addMonth(ev){ev.preventDefault();const ym=new FormData(ev.target).get('ym');if(!ym)return;
  if(ym<'2020-01'||ym>ymFromIndex(ymIndex(currentYm())+60)){toast('الشهر ده بعيد قوي، اتأكد من السنة');return}
  if(state.statementMonths.includes(ym)){toast('الشهر ده موجود أصلاً');return}
  state.statementMonths.push(ym);refreshMonths();}
function delMonth(ym){if(state.statementMonths.length<=1){toast('لازم يفضل شهر واحد على الأقل');return}
  state.statementMonths=state.statementMonths.filter(m=>m!==ym);refreshMonths();}
function setMonthRange(ev){ev.preventDefault();const f=new FormData(ev.target);
  let [y1,m1]=f.get('from').split('-').map(Number);const [y2,m2]=f.get('to').split('-').map(Number);
  if(y1*12+m1>y2*12+m2){toast('شهر البداية بعد شهر النهاية');return}
  const list=[];while(y1*12+m1<=y2*12+m2){list.push(`${y1}-${String(m1).padStart(2,'0')}`);m1++;if(m1>12){m1=1;y1++}if(list.length>120){toast('الفترة كبيرة قوي، أقصى حاجة 120 شهر');return}}
  state.statementMonths=list;refreshMonths();}

/* ---------- سجل تعديلات الموظف ---------- */
function logEdit(empId,text){
  state.history=state.history||[];
  state.history.unshift({id:Date.now()+Math.random(),ts:new Date().toLocaleString('ar-EG'),empId,text});
  if(state.history.length>5000)state.history.length=5000;
}
function empHistory(id){
  const e=state.employees.find(x=>x.id===id);if(!e)return;
  const list=(state.history||[]).filter(h=>h.empId===id);
  const dlg=$('#dlg');
  dlg.innerHTML=`<h2>📋 تعديلات ${esc(e.name)}</h2>
  ${list.length?`<div style="max-height:55vh;overflow:auto">${list.map(h=>`<div style="border-bottom:1px solid #e6efe9;padding:8px 2px"><div>${esc(h.text)}</div><div style="color:#5a7268;font-size:12px">${esc(h.ts)}</div></div>`).join('')}</div>`
    :'<p>لسه ما فيش تعديلات متسجلة على الموظف ده. أي تعديل من دلوقتي هيظهر هنا.</p>'}
  <div style="display:flex;gap:8px;margin-top:14px"><button class="ghost" type="button" onclick="document.querySelector('#dlg').close()">إغلاق</button></div>`;
  dlg.showModal();
}
function empNameCell(e){return `<td class="name" style="cursor:pointer" title="اضغط لعرض تعديلات الموظف" onclick="empHistory(${e.id})">${esc(e.name)}</td>`}

/* ---------- الرئيسية ---------- */
/* جدول لكل سنة بشهورها الـ12 بس، وكل سنة شهورها برواتبهم.
   الشهر اللي لسه ما بدأش أو قبل بداية الشغل يظهر «—» لحد ما يبدأ ويتحسب. */
function homeYearStats(all){
  const auto=months();
  const autoKeys=new Set(auto.map(m=>m.key));
  const firstYear=Number(auto[0].key.slice(0,4));
  const lastYear=Number(auto[auto.length-1].key.slice(0,4));
  const years=[];
  for(let y=lastYear;y>=firstYear;y--){
    const stats=[];
    for(let m=1;m<=12;m++){
      const key=`${y}-${String(m).padStart(2,'0')}`;
      const label=makeMonth(key).label;
      const monthName=label.replace(/ \d{4}$/,'');
      if(!autoKeys.has(key)||key>currentYm()){
        stats.push({key,label,monthName,active:false,present:null,travelers:null,total:null,salaries:null,bank:null,cash:null,remaining:null});
        continue;
      }
      const rows=all[key]||{};
      const real=realEmpsIn(key);
      const travelers=real.filter(e=>rows[e.id]?.traveling).length;
      const subset={};for(const e of real)subset[e.id]=rows[e.id];
      const t=monthTotals(subset);
      stats.push({key,label,monthName,active:true,present:real.length-travelers,travelers,total:real.length,
        salaries:(t.bank||0)+(t.cash||0),bank:t.bank||0,cash:t.cash||0,remaining:t.remaining||0});
    }
    years.push({year:y,stats});
  }
  return years;
}
function homeNames(key,kind){
  const rows=computeAll(state)[key]||{};
  const list=realEmpsIn(key).filter(e=>kind==='travelers'?rows[e.id]?.traveling:!rows[e.id]?.traveling);
  const title=kind==='travelers'?'✈️ المسافرون':'المداومون';
  const dlg=$('#dlg');
  dlg.innerHTML=`<h2 style="margin:0 0 6px">${title} — ${makeMonth(key).label}</h2>
  <div style="color:#5a7268;margin-bottom:10px">${list.length} موظف</div>
  <div style="max-height:55vh;overflow:auto;border:1px solid #d9e6df;border-radius:10px;padding:6px 12px">
  ${list.map(e=>`<div style="display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid #e6efe9;padding:8px 2px"><b>${esc(e.name)}</b><span style="color:#5a7268">${esc((e.dept||'').trim())}</span></div>`).join('')||'<div style="padding:10px 2px">لا يوجد موظفون</div>'}
  </div>
  <div style="display:flex;gap:8px;margin-top:14px"><button class="ghost" type="button" onclick="document.querySelector('#dlg').close()">إغلاق</button></div>`;
  dlg.showModal();
}
function homeCountBtn(x,kind){
  if(!x.active)return '—';
  const n=kind==='travelers'?x.travelers:x.present;
  const label=kind==='travelers'?'المسافرين':'المداومين';
  return `<button type="button" title="اضغط لعرض أسماء ${label} في ${x.label}" onclick="homeNames('${x.key}','${kind}')" style="background:none;border:0;color:#0b6b4f;font:inherit;font-weight:700;cursor:pointer;text-decoration:underline;text-underline-offset:3px;padding:2px 6px">${kind==='travelers'&&n?'✈️ ':''}${n}</button>`;
}
function homeChart(stats){
  const colors=['#0b6b4f','#b8860b','#1d7a8c','#7a4f9d','#c0392b','#2e7d32','#ef6c00','#455a64','#8e24aa','#00838f','#6d4c41','#3949ab'];
  const active=stats.filter(x=>x.active);
  const total=active.reduce((a,x)=>a+Math.max(0,x.salaries||0),0);
  const cx=170,cy=170,r=132,ir=76;
  const pt=(rad,ang)=>[(cx+rad*Math.cos(ang)).toFixed(2),(cy+rad*Math.sin(ang)).toFixed(2)];
  let ang=-Math.PI/2,slices='';
  if(total>0){
    slices=active.map((x,i)=>{
      const val=Math.max(0,x.salaries||0);if(!val)return '';
      const sweep=val/total*Math.PI*2,start=ang,end=ang+sweep;ang=end;
      const pct=(val/total*100).toFixed(1);
      const title=`<title>${x.label}: ${fmt(x.salaries)} د.ك (${pct}%)</title>`;
      const stroke=x.key===curMonth?' stroke="#17352b" stroke-width="4"':' stroke="#fff" stroke-width="2"';
      if(sweep>=Math.PI*2-0.0001)
        return `<circle cx="${cx}" cy="${cy}" r="${(r+ir)/2}" fill="none" stroke="${colors[stats.indexOf(x)%12]}" stroke-width="${r-ir}">${title}</circle>`;
      const [x1,y1]=pt(r,start),[x2,y2]=pt(r,end),[x3,y3]=pt(ir,end),[x4,y4]=pt(ir,start);
      const large=sweep>Math.PI?1:0;
      return `<path d="M ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} L ${x3} ${y3} A ${ir} ${ir} 0 ${large} 0 ${x4} ${y4} Z" fill="${colors[stats.indexOf(x)%12]}"${stroke}>${title}</path>`;
    }).join('');
  }else{
    slices=`<circle cx="${cx}" cy="${cy}" r="${(r+ir)/2}" fill="none" stroke="#cfd8d2" stroke-width="${r-ir}"><title>لا توجد رواتب بعد</title></circle>`;
  }
  const yearTotal=active.reduce((a,x)=>a+(x.salaries||0),0);
  const legend=stats.map((x,i)=>{
    const pct=x.active&&total>0?(Math.max(0,x.salaries||0)/total*100).toFixed(1):'0.0';
    const dim=x.active?'':'color:#9db3a8';
    return `<div style="display:grid;grid-template-columns:14px minmax(64px,1fr) auto 58px;align-items:center;gap:8px;box-sizing:border-box;width:100%;padding:6px 10px;border-radius:9px;${x.key===curMonth?'background:#fff8e6;font-weight:800':''}${dim}">
      <span style="width:14px;height:14px;border-radius:50%;background:${x.active?colors[i%12]:'#d7e0da'}"></span>
      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${x.monthName}</span>
      <span dir="ltr" style="white-space:nowrap;text-align:left;font-variant-numeric:tabular-nums">${x.active?fmt(x.salaries):'—'}</span>
      <span dir="ltr" style="white-space:nowrap;text-align:left;color:#5a7268;font-variant-numeric:tabular-nums">${x.active?pct+'%':''}</span></div>`;
  }).join('');
  return `<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:10px 26px;padding:6px 0 14px;box-sizing:border-box;max-width:100%;overflow:hidden">
    <svg role="img" aria-label="رسم بياني دائري لإجمالي رواتب شهور السنة" viewBox="0 0 340 340" style="display:block;width:min(340px,88vw);height:auto;flex:0 1 340px">
      ${slices}
      <text x="${cx}" y="${cy-8}" text-anchor="middle" font-size="17" fill="#5a7268">إجمالي السنة</text>
      <text x="${cx}" y="${cy+24}" text-anchor="middle" font-size="25" font-weight="800" fill="#17352b">${fmt(yearTotal)}</text>
      <text x="${cx}" y="${cy+48}" text-anchor="middle" font-size="15" fill="#5a7268">د.ك</text>
    </svg>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(270px,100%),1fr));gap:2px 14px;flex:1 1 300px;min-width:0;max-width:760px;box-sizing:border-box">${legend}</div>
  </div>`;
}
function pgHome(){
  const all=computeAll(state);
  const years=homeYearStats(all);
  const flat=years.flatMap(y=>y.stats);
  const cur=flat.find(x=>x.key===curMonth)||flat.filter(x=>x.active).pop();
  if(!years.some(y=>y.year===homeYear))homeYear=Number(cur.key.slice(0,4));
  const yearPanels=years.filter(y=>y.year===homeYear).map(({year,stats})=>{
    const active=stats.filter(x=>x.active);
    const sum=k=>active.reduce((a,x)=>a+(x[k]||0),0);
    const rows=stats.map(x=>`<tr${x.key===curMonth?' style="background:#fff8e6"':''}><td class="name">${x.label}</td><td>${x.active?x.total:'—'}</td><td>${homeCountBtn(x,'present')}</td><td>${homeCountBtn(x,'travelers')}</td><td>${x.active?`<b>${fmt(x.salaries)}</b>`:'—'}</td></tr>`).join('');
    return `<div class="panel"><h2>📊 رواتب سنة ${year}</h2>${homeChart(stats)}
    <div class="tblwrap" style="max-height:none;min-height:0"><table>
    <thead><tr><th>الشهر</th><th>إجمالي الموظفين</th><th>مداوم</th><th>مسافر</th><th>رواتب</th></tr></thead>
    <tbody>${rows}</tbody>
    <tfoot><tr><td class="name">إجمالي سنة ${year}</td><td></td><td></td><td></td><td>${fmt(sum('salaries'))}</td></tr></tfoot>
    </table></div></div>`;
  }).join('');
  $('#main').innerHTML=`
  <div class="toolbar"><label style="font-weight:700">السنة <select onchange="homeYear=+this.value;pgHome()">${years.map(y=>`<option value="${y.year}" ${homeYear===y.year?'selected':''}>${y.year}</option>`).join('')}</select></label></div>
  ${yearPanels}`;
}

/* ---------- الموظفون ---------- */
function empList(){const q=search.trim();return state.employees.filter(e=>(!q||e.name.includes(q)||(e.dept||'').includes(q)||(e.job||'').includes(q))&&(!deptFilter||(e.dept||'').trim()===deptFilter))}
function empRows(){const cf=custFields('employee');const cols=visibleScopeCols('employees',EMP_COLS);
  const cell=(e,k)=>k==='id'?`<td>${e.id}</td>`
    :k==='name'?`<td class="name" style="cursor:pointer" title="اضغط لعرض تعديلات الموظف" onclick="empHistory(${e.id})">${esc(e.name)}${e.lastMonth?`<div style="color:#c0392b;font-size:12.5px;font-weight:700">آخر شهر داوم فيه: ${makeMonth(e.lastMonth).label}</div>`:''}</td>`
    :['dept','job','type'].includes(k)?`<td>${esc(e[k])}</td>`
    :`<td class="${payCellClass(k,e[k])}">${fmt(e[k])}</td>`;
  return empList().map(e=>`<tr>${cols.map(([k])=>cell(e,k)).join('')}${cf.map(f=>`<td>${custValCell(empCustomVal(e,f),f.type)}</td>`).join('')}
  <td style="white-space:nowrap"><button class="ghost" onclick="empForm(${e.id})">تعديل</button> <button class="danger" onclick="delEmp(${e.id})">${e.lastMonth?'تعديل آخر شهر':'حذف'}</button></td></tr>`).join('')}
/* تحديث النتائج فقط من غير إعادة رسم خانة البحث، عشان الكتابة ما تفقدش التركيز ولا تقفل لوحة المفاتيح */
function updateEmpRows(){const b=$('#empRows');if(b)b.innerHTML=empRows();const c=$('#empCount');if(c)c.textContent=empList().length+' موظف'}
function pgEmployees(){
  const depts=[...new Set(state.employees.map(e=>e.dept.trim()).filter(Boolean))];
  $('#main').innerHTML=`
  <div class="toolbar"><input type="search" placeholder="ابحث بالاسم أو القسم أو الوظيفة…" value="${esc(search)}" oninput="search=this.value;updateEmpRows()">
  <select onchange="deptFilter=this.value;updateEmpRows()"><option value="">كل الأقسام</option>${depts.map(d=>`<option ${deptFilter===d?'selected':''}>${esc(d)}</option>`).join('')}</select>
  <button class="act" onclick="empForm()">➕ موظف جديد</button><button class="ghost" onclick="document.querySelector('#empImportFile').click()">📥 استيراد إكسيل</button><input id="empImportFile" type="file" accept=".xlsx,.csv" style="display:none" onchange="importEmployeesFile(this)"><span id="empCount">${empList().length} موظف</span></div>
  <div class="tblwrap"><table><thead><tr>${visibleScopeCols('employees',EMP_COLS).map(([k,l])=>`<th>${esc(scopeLabel('employees',k,l))}</th>`).join('')}${custFields('employee').map(f=>`<th>${esc(f.label)}</th>`).join('')}<th></th></tr></thead>
  <tbody id="empRows">${empRows()}</tbody></table></div>`;
}
/* ---------- استيراد بيانات الموظفين من شيت إكسيل ----------
   يقرأ صفحة «بيانات الموظفين» لو موجودة، وإلا أول صفحة فيها عنوان
   «اسم الموظف». معاينة قبل التنفيذ: الجديد يتضاف، والموجود بنفس
   الاسم تتحدّث بياناته، ومفيش حاجة تتمسح. */
const EMP_IMPORT_HEADERS={name:['اسم الموظف','الاسم','name'],dept:['القسم','dept','department'],job:['الوظيف','الوظيفة','الوظيفه','job'],type:['نوع الاجر','نوع الأجر','نوع اجر','type'],salary:['الراتب الثابت','الراتب','salary'],rate1:['قطعه 1','قطعة 1','قطعه1','العمولة','العموله','rate1'],rate2:['قطعه 2','قطعة 2','قطعه2','عمولة الموديل','عموله الموديل','rate2'],bank:['البنك','bank'],insurance:['التامين','التأمين','insurance']};
function normHeader(s){return String(s??'').trim().toLowerCase().replace(/[ً-ٰٟ]/g,'').replace(/[إأآ]/g,'ا').replace(/ة/g,'ه').replace(/\s+/g,' ')}
function xmlDecode(s){return String(s??'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&#(\d+);/g,(m,n)=>String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi,(m,n)=>String.fromCodePoint(parseInt(n,16))).replace(/&amp;/g,'&')}
async function unzipEntries(buf){
  const dv=new DataView(buf),u8=new Uint8Array(buf);let eocd=-1;
  for(let i=buf.byteLength-22;i>=Math.max(0,buf.byteLength-66000);i--){if(dv.getUint32(i,true)===0x06054b50){eocd=i;break}}
  if(eocd<0)throw new Error('الملف مش إكسيل سليم');
  const count=dv.getUint16(eocd+10,true);let off=dv.getUint32(eocd+16,true);const files={};
  const dec=new TextDecoder();
  for(let n=0;n<count;n++){
    if(dv.getUint32(off,true)!==0x02014b50)break;
    const method=dv.getUint16(off+10,true),csize=dv.getUint32(off+20,true);
    const nlen=dv.getUint16(off+28,true),elen=dv.getUint16(off+30,true),clen=dv.getUint16(off+32,true);
    const name=dec.decode(u8.subarray(off+46,off+46+nlen));
    const lho=dv.getUint32(off+42,true);
    const lnlen=dv.getUint16(lho+26,true),lelen=dv.getUint16(lho+28,true);
    const data=u8.subarray(lho+30+lnlen+lelen,lho+30+lnlen+lelen+csize);
    files[name]={method,data};off+=46+nlen+elen+clen;
  }
  return async name=>{
    const f=files[name];if(!f)return null;
    if(f.method===0)return dec.decode(f.data);
    const stream=new Blob([f.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return await new Response(stream).text();
  };
}
function sheetRows(xml,shared){
  const rows=[];
  for(const rm of xml.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)){
    const cells=[];
    for(const cm of rm[1].matchAll(/<c\s+([^>]*)>([\s\S]*?)<\/c>|<c\s+([^>]*)\/>/g)){
      const attrs=cm[1]||cm[3]||'',inner=cm[2]||'';
      const ref=(attrs.match(/r="([A-Z]+)\d+"/)||[])[1];if(!ref)continue;
      let col=0;for(const ch of ref)col=col*26+(ch.charCodeAt(0)-64);col--;
      const t=(attrs.match(/t="([^"]+)"/)||[])[1];
      let val='';
      if(t==='inlineStr')val=[...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(m=>xmlDecode(m[1])).join('');
      else{const vm=inner.match(/<v>([\s\S]*?)<\/v>/);if(vm)val=t==='s'?shared[+vm[1]]??'':xmlDecode(vm[1])}
      cells[col]=val;
    }
    rows.push(cells);
  }
  return rows;
}
async function readXlsxSheets(file){
  const get=await unzipEntries(await file.arrayBuffer());
  const wb=await get('xl/workbook.xml');if(!wb)throw new Error('الملف مش إكسيل سليم');
  const rels=await get('xl/_rels/workbook.xml.rels')||'';
  const relMap={};for(const m of rels.matchAll(/<Relationship[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g))relMap[m[1]]=m[2];
  for(const m of rels.matchAll(/<Relationship[^>]*Target="([^"]+)"[^>]*Id="([^"]+)"/g))relMap[m[2]]=m[1];
  let shared=[];
  const ss=await get('xl/sharedStrings.xml');
  if(ss)shared=[...ss.matchAll(/<si>([\s\S]*?)<\/si>/g)].map(si=>[...si[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(m=>xmlDecode(m[1])).join(''));
  const sheets=[];
  for(const m of wb.matchAll(/<sheet[^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)){
    let target=relMap[m[2]]||'';target=target.replace(/^\//,'').replace(/^xl\//,'');
    const xml=await get('xl/'+target);if(xml)sheets.push({name:xmlDecode(m[1]),rows:sheetRows(xml,shared)});
  }
  return sheets;
}
function employeesFromRows(rows){
  const nameAliases=EMP_IMPORT_HEADERS.name.map(normHeader);
  const hi=rows.findIndex(r=>r.some(c=>nameAliases.includes(normHeader(c))));
  if(hi<0)return null;
  const colOf={};
  rows[hi].forEach((c,i)=>{const h=normHeader(c);for(const k of Object.keys(EMP_IMPORT_HEADERS))if(EMP_IMPORT_HEADERS[k].map(normHeader).includes(h)&&!(k in colOf))colOf[k]=i});
  const out=[];const num=v=>{const t=String(v??'').replace(/[٠-٩]/g,d=>'٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[,\s]/g,'');const n=parseFloat(t);if(isFinite(n)&&n<0)out.negatives=(out.negatives||0)+1;return isFinite(n)&&n>0?n:0};
  for(const r of rows.slice(hi+1)){
    const name=String(r[colOf.name]??'').trim();if(!name)continue;
    const txt=v=>{const s=String(v??'').trim();return s==='0'?'':s};
    out.push({name,dept:txt(r[colOf.dept]),job:txt(r[colOf.job]),type:txt(r[colOf.type]),
      salary:num(r[colOf.salary]),rate1:num(r[colOf.rate1]),rate2:num(r[colOf.rate2]),bank:num(r[colOf.bank]),insurance:num(r[colOf.insurance])});
  }
  return out;
}
function parseCsvRows(text){
  const rows=[];let row=[],cell='',q=false;
  for(let i=0;i<text.length;i++){const c=text[i];
    if(q){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++}else q=false}else cell+=c}
    else if(c==='"')q=true;
    else if(c===','||c===';'||c==='\t'){row.push(cell);cell=''}
    else if(c==='\n'){row.push(cell);rows.push(row);row=[];cell=''}
    else if(c!=='\r')cell+=c;
  }
  row.push(cell);rows.push(row);return rows;
}
let pendingEmpImport=null;
async function importEmployeesFile(input){
  const file=input.files?.[0];input.value='';if(!file)return;
  try{
    let list=null;
    if(/\.csv$/i.test(file.name)){
      const text=await file.text();
      list=employeesFromRows(parseCsvRows(text));
    }else{
      const sheets=await readXlsxSheets(file);
      const preferred=sheets.find(s=>normHeader(s.name)===normHeader('بيانات الموظفين'));
      list=(preferred&&employeesFromRows(preferred.rows))||null;
      if(!list)for(const s of sheets){list=employeesFromRows(s.rows);if(list)break}
    }
    if(!list||!list.length){alert('ما لقيتش بيانات موظفين في الملف. لازم يبقى فيه صفحة «بيانات الموظفين» أو عنوان «اسم الموظف».');return}
    const existing=new Map(state.employees.map(e=>[e.name.trim(),e]));
    const seen=new Set();let added=0,updated=0,dup=0;
    for(const d of list){if(seen.has(d.name)){dup++;continue}seen.add(d.name);if(existing.has(d.name))updated++;else added++}
    pendingEmpImport=list;
    const dlg=$('#dlg');
    dlg.innerHTML=`<h2 style="margin:0 0 10px">استيراد بيانات الموظفين</h2>
    <p style="margin:0 0 12px;line-height:1.9">الملف فيه <b>${list.length}</b> موظف: <b>${added}</b> جديد هيتضاف، و<b>${updated}</b> موجود بنفس الاسم هتتحدّث بياناته (القسم والوظيفة ونوع الأجر والراتب والقطعة والبنك والتأمين).${dup?`<br>وفيه ${dup} اسم مكرر جوه الملف نفسه هيتاخد أول واحد بس.`:''}<br>${list.negatives?`<br>⚠ فيه ${list.negatives} قيمة سالبة في الملف هتتاخد صفر.`:''}<br>مفيش أي موظف هيتمسح، والحركات والرواتب القديمة زي ما هي.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="act" type="button" onclick="applyEmpImport()">استيراد</button>
    <button class="ghost" type="button" onclick="pendingEmpImport=null;document.querySelector('#dlg').close()">إلغاء</button></div>`;
    dlg.showModal();
  }catch(e){alert('تعذر قراءة الملف: '+e.message)}
}
function applyEmpImport(){
  if(!pendingEmpImport)return;
  const existing=new Map(state.employees.map(e=>[e.name.trim(),e]));
  const seen=new Set();let added=0,updated=0;
  for(const d of pendingEmpImport){
    if(seen.has(d.name))continue;seen.add(d.name);
    const e=existing.get(d.name);
    if(e){for(const k of Object.keys(d))if(d[k]!==''&&d[k]!==0)e[k]=d[k];logEdit(e.id,'تحديث بيانات الموظف من استيراد إكسيل');updated++}
    else{const nid=Math.max(0,...state.employees.map(x=>x.id))+1;state.employees.push({id:nid,...d,type:d.type||'ثابت'});logEdit(nid,'إضافة الموظف من استيراد إكسيل');added++}
  }
  pendingEmpImport=null;$('#dlg').close();save();pgEmployees();
  toast(`اتستورد: ${added} جديد و${updated} اتحدّث ✓`);
}
function empForm(id){
  const e=id?state.employees.find(x=>x.id===id):{name:'',dept:'',job:'',type:'ثابت',salary:0,rate1:0,rate2:0,bank:0,insurance:20};
  const dlg=$('#dlg');
  dlg.innerHTML=`<h2>${id?'تعديل موظف':'موظف جديد'}</h2><form class="grid" method="dialog" onsubmit="saveEmp(event,${id||0})">
  ${[['name','اسم الموظف','text'],['dept','القسم','text'],['job','الوظيفة','text'],['type','نوع الأجر (ثابت / قطعة / ثابت + عموله)','text'],['salary','الراتب الثابت','number'],['rate1','قطعة 1','number'],['rate2','قطعة 2','number'],['bank','البنك','number'],['insurance','التأمين','number']]
    .map(([k,l,t])=>`<label>${l}<input name="${k}" type="${t}" step="any" ${t==='number'?'min="0" inputmode="decimal"':''} ${k==='dept'?'list="deptList"':k==='job'?'list="jobList"':k==='type'?'list="typeList"':''} value="${esc(e[k])}" ${k==='name'?'required':''} ${id&&['salary','rate1','rate2','bank','insurance'].includes(k)?'disabled':''}></label>`).join('')}
  ${custFields('employee').filter(f=>f.type!=='formula').map(f=>`<label>${esc(f.label)}<input name="cf_${f.id}" type="${f.type==='number'?'number':'text'}" step="any" value="${esc((e.custom||{})[f.id]??'')}"></label>`).join('')}
  <datalist id="deptList">${[...new Set(state.employees.map(x=>(x.dept||'').trim()).filter(Boolean))].map(d=>`<option value="${esc(d)}">`).join('')}</datalist>
  <datalist id="jobList">${[...new Set(state.employees.map(x=>(x.job||'').trim()).filter(Boolean))].map(d=>`<option value="${esc(d)}">`).join('')}</datalist>
  <datalist id="typeList"><option value="ثابت"><option value="قطعه"><option value="ثابت + عموله"></datalist>
  ${id?'<p style="grid-column:1/-1;margin:0;color:#5a7268">الراتب والعمولة وعمولة الموديل والبنك والتأمين تتعدل من الرواتب الشهرية في الشهر المطلوب، وتسري عليه وعلى اللي بعده بس.</p>':''}
  <div style="display:flex;gap:8px"><button class="act">حفظ</button><button class="ghost" type="button" onclick="document.querySelector('#dlg').close()">إلغاء</button></div></form>`;
  dlg.showModal();
}
const EMP_LABELS={name:'الاسم',dept:'القسم',job:'الوظيفة',type:'نوع الأجر',salary:'الراتب الثابت',rate1:'العمولة',rate2:'عمولة الموديل',bank:'البنك',insurance:'التأمين'};
function saveEmp(ev,id){
  ev.preventDefault();const f=new FormData(ev.target);const d=Object.fromEntries(f);
  ['name','dept','job','type'].forEach(k=>{if(k in d)d[k]=String(d[k]).trim()});
  ['salary','rate1','rate2','bank','insurance'].forEach(k=>{if(k in d)d[k]=parseFloat(d[k])||0});
  if(['salary','rate1','rate2','bank','insurance'].some(k=>k in d&&d[k]<0)){alert(tr('المبالغ لا تكون بالسالب'));return}
  const oldName=id?state.employees.find(x=>x.id===id)?.name:'';
  if((!id||d.name!==String(oldName||'').trim())&&state.employees.some(x=>x.id!==id&&x.name.trim()===d.name)){
    alert(tr('الاسم ده مسجل لموظف تاني، ولازم كل اسم يبقى مختلف عشان الحسابات وكشف الحساب والإكسيل ما يتلخبطوش'));return}
  const cfVals={};for(const f of custFields('employee')){const v=d['cf_'+f.id];delete d['cf_'+f.id];cfVals[f.id]=f.type==='number'?(parseFloat(v)||0):String(v||'').trim()}
  if(id){
    const e=state.employees.find(x=>x.id===id);e.custom={...(e.custom||{}),...cfVals};
    for(const k of Object.keys(d)) if(String(e[k]??'')!==String(d[k]??''))
      logEdit(id,`تعديل ${EMP_LABELS[k]||k}: من «${e[k]??''}» إلى «${d[k]??''}»`);
    Object.assign(e,d);
  } else {
    const nid=Math.max(0,...state.employees.map(x=>x.id))+1;
    state.employees.push({id:nid,...d,custom:cfVals});
    logEdit(nid,'إضافة الموظف');
  }
  $('#dlg').close();save();pgEmployees();
}

/* حذف الموظف: يختار آخر شهر داوم فيه، فيفضل في كشوف الشهور القديمة
   لحد الشهر ده ويختفي من الكشوف الجديدة اللي بعده، من غير ما بياناته تتمسح */
function delEmp(id){
  const e=state.employees.find(x=>x.id===id);if(!e)return;
  const auto=months();
  const start=auto[0].key, cur=auto[auto.length-1].key;
  const opts=[];for(let i=ymIndex(start);i<=ymIndex(cur)+12;i++)opts.push(ymFromIndex(i));
  const sel=e.lastMonth||cur;
  const dlg=$('#dlg');
  dlg.innerHTML=`<h2 style="margin:0 0 10px">حذف الموظف «${esc(e.name)}»</h2>
  <p style="margin:0 0 12px;line-height:1.9">اختار <b>آخر شهر داوم فيه</b>: هيفضل ظاهر في كشوف الشهور القديمة لحد الشهر ده، ومش هيظهر في كشوف الشهور اللي بعده. بياناته وحركاته ورواتبه القديمة هتفضل زي ما هي.</p>
  <label style="display:flex;flex-direction:column;gap:6px;font-weight:700">آخر شهر داوم فيه
  <select id="lastMonthSel" style="font-size:calc(var(--fs)*1.02);font-weight:700;padding:11px">${opts.map(ym=>`<option value="${ym}" ${ym===sel?'selected':''}>${makeMonth(ym).label}</option>`).join('')}</select></label>
  <div style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap">
    <button class="act" type="button" style="background:#c0392b" onclick="saveLastMonth(${id})">حذف من بعد الشهر ده</button>
    ${e.lastMonth?`<button class="ghost" type="button" onclick="restoreEmp(${id})">إرجاعه للعمل</button>`:''}
    <button class="ghost" type="button" onclick="document.querySelector('#dlg').close()">إلغاء</button>
  </div>`;
  dlg.showModal();
}
function saveLastMonth(id){
  const e=state.employees.find(x=>x.id===id);if(!e)return;
  const ym=document.querySelector('#lastMonthSel')?.value;
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym||''))return;
  e.lastMonth=ym;
  logEdit(id,`حذف الموظف: آخر شهر داوم فيه ${makeMonth(ym).label}، ويظهر في كشوف الشهور لحد الشهر ده بس`);
  $('#dlg').close();save();toast(`اتحذف من بعد ${makeMonth(ym).label} ✓`);render();
}
function restoreEmp(id){
  const e=state.employees.find(x=>x.id===id);if(!e)return;
  delete e.lastMonth;
  logEdit(id,'إرجاع الموظف للعمل (إلغاء الحذف)');
  $('#dlg').close();save();toast('رجع الموظف للعمل ✓');render();
}

/* ---------- الحركات اليومية ---------- */
/* ---------- فلترة الخانات زي الإكسيل: فلتر على كل عمود ---------- */
let colFilters={payroll:{},movements:{},loans:{},eos:{},eosMoves:{}};
function colVal(scope,key,item,rows){
  if(scope==='payroll'){const r=rows[item.id];
    if(key==='name')return item.name||'(فارغ)';
    if(key==='kashf')return r.kashf?String(r.kashf):'(فارغ)';
    if(key==='traveling')return r.traveling?'مسافر':'مداوم';
    if(key==='notes')return r.notes?String(r.notes):'(فارغ)';
    return fmt(r[key]);}
  if(scope==='loans'){if(key==='name')return item.name||'(فارغ)';
    if(key==='dept')return item.dept||'(فارغ)';
    if(key==='lastLoan')return item.lastLoan||'(فارغ)';
    return fmt(item[key]);}
  if(scope==='eos'){const r=item.r,c=item.c;
    if(key==='name')return r.name||'(فارغ)';
    if(key==='civilId')return r.civilId?String(r.civilId):'(فارغ)';
    if(key==='hireDate')return r.hireDate||'(فارغ)';
    if(key==='stopDate')return r.stopDate||'لسه شغال';
    if(key==='endType')return r.endType==='resignation'?'استقالة (عقد غير محدد)':r.endType==='estimate'?'لسه شغال — تقدير':'انتهاء/إنهاء';
    return fmt(c[key]);}
  if(scope==='eosMoves'){
    if(key==='name')return item.name||'(فارغ)';
    if(key==='type')return item.type||'(فارغ)';
    if(key==='date')return item.date||'(فارغ)';
    if(key==='amount')return fmt(item.amount);
    if(key==='note')return item.note?String(item.note):'(فارغ)';
    return '';}
  if(key==='date')return item.date||'(فارغ)';
  if(key==='emp')return state.employees.find(e=>e.id===item.empId)?.name||'(فارغ)';
  if(key==='type')return item.type||'(فارغ)';
  if(key==='amount')return fmt(item.amount);
  if(key==='note')return item.note?String(item.note):'(فارغ)';
  return '';}
function colItems(scope){return scope==='loans'?loanRowsData():scope==='payroll'
  ?realEmpsIn(curMonth)
  :scope==='eos'?eosAllRows()
  :scope==='eosMoves'?eosAllMoves()
  :state.movements;}
function passColFilters(scope,item,rows){
  const f=colFilters[scope];
  return Object.keys(f).every(k=>f[k].includes(colVal(scope,k,item,rows)));}
function fbtn(scope,key,label){
  const on=!!colFilters[scope][key];
  return `<th>${label} <button type="button" class="fbtn${on?' on':''}" title="فلتر ${label}" onclick="openColFilter('${scope}','${key}','${label}')">▼</button></th>`;}
function clearAllBtn(scope){
  return Object.keys(colFilters[scope]).length
    ?`<button class="ghost" onclick="colFilters.${scope}={};render()">✕ مسح كل الفلاتر</button>`:'';}
function openColFilter(scope,key,label){
  const rows=scope==='payroll'?computeAll(state)[curMonth]:null;
  const vals=[...new Set(colItems(scope).map(it=>colVal(scope,key,it,rows)))]
    .sort((a,b)=>(parseFloat(a)-parseFloat(b))||String(a).localeCompare(String(b),'ar'));
  const cur=colFilters[scope][key];
  const dlg=$('#dlg');
  dlg.innerHTML=`<h2 style="margin:0 0 10px">فلتر: ${label}</h2>
  <input class="fsearch" type="search" placeholder="ابحث في القيم ثم اضغط تطبيق…" style="width:100%;margin-bottom:10px" oninput="[...document.querySelectorAll('.fopt')].forEach(l=>l.style.display=l.textContent.includes(this.value)?'':'none')">
  <div style="display:flex;gap:8px;margin-bottom:10px">
    <button class="ghost" type="button" onclick="document.querySelectorAll('.fopt input').forEach(c=>{if(c.closest('.fopt').style.display!=='none')c.checked=true})">تحديد الكل</button>
    <button class="ghost" type="button" onclick="document.querySelectorAll('.fopt input').forEach(c=>{if(c.closest('.fopt').style.display!=='none')c.checked=false})">إلغاء الكل</button>
  </div>
  <div style="max-height:46vh;overflow:auto;border:1px solid #d9e6df;border-radius:10px;padding:8px">
  ${vals.map(v=>`<label class="fopt" style="display:flex;gap:8px;align-items:center;padding:6px 4px;cursor:pointer"><input type="checkbox" value="${encodeURIComponent(v)}" ${!cur||cur.includes(v)?'checked':''}> ${esc(v)}</label>`).join('')||'<div>لا توجد قيم</div>'}
  </div>
  <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">
    <button class="act" type="button" onclick="applyColFilter('${scope}','${key}',${vals.length})">تطبيق</button>
    <button class="ghost" type="button" onclick="delete colFilters.${scope}['${key}'];document.querySelector('#dlg').close();render()">مسح الفلتر</button>
    <button class="ghost" type="button" onclick="document.querySelector('#dlg').close()">إغلاق</button>
  </div>`;
  dlg.showModal();}
function applyColFilter(scope,key,total){
  /* لو كتبت في بحث الفلتر ودست تطبيق، الفلترة على اللي ظاهر قدامك بس.
     قبل كده القيم المخفية كانت لسه معلّمة فالتطبيق يعتبره «الكل» ويلغي الفلتر. */
  const q=(document.querySelector('.fsearch')?.value||'').trim();
  let boxes=[...document.querySelectorAll('.fopt input')];
  if(q)boxes=boxes.filter(c=>c.closest('.fopt').style.display!=='none');
  const checked=boxes.filter(c=>c.checked).map(c=>decodeURIComponent(c.value));
  if(!q&&checked.length>=total)delete colFilters[scope][key];
  else colFilters[scope][key]=checked;
  $('#dlg').close();render();
  toast(checked.length?tr('اتطبق الفلتر ✓'):tr('اتطبق الفلتر: لا توجد قيم معلّمة'));}

/* اختيار الموظف بالبحث بالاسم: اكتب ويفلتر وانت بتكتب بدل قائمة طويلة */
function empDatalist(id){return `<datalist id="${id}">${realEmps().map(e=>`<option value="${esc(e.name)}"></option>`).join('')}</datalist>`}
function empByName(name){return realEmps().find(e=>e.name.trim()===String(name||'').trim())}
function stmtMoveEmpSearch(v){const e=empByName(v);if(v.trim()&&!e)return;stmtMoveEmp=e?String(e.id):'';const b=document.querySelector('#stmtMovesBody');if(b)b.innerHTML=stmtMovesRows();const c=document.querySelector('#stmtMovesCount');if(c)c.textContent=stmtMovesList().length+' حركة';const p=document.querySelector('#stmtMovesPrint');if(p)p.innerHTML=stmtMovesPrint();}
function stmtEmpSearch(v){const e=empByName(v);if(e&&e.id!==stmtEmp){stmtEmp=e.id;pgStatement();}}
function moveList(){
  const q=search.trim();
  return [...state.movements].filter(m=>passColFilters('movements',m)
    &&(!q||(state.employees.find(e=>e.id===m.empId)?.name||'').includes(q)||m.type.includes(q)||String(m.note||'').includes(q)||String(m.date).includes(q)))
    .sort((a,b)=>String(b.date).localeCompare(String(a.date)));}
function moveRowsHtml(){
  const cols=visibleScopeCols('movements',MOVE_COLS);
  const cell=m=>({date:`<td>${esc(m.date)}</td>`,
    emp:`<td class="name">${esc(state.employees.find(e=>e.id===m.empId)?.name||'')}</td>`,
    type:`<td>${esc(m.type)}</td>`,amount:`<td>${fmt(m.amount)}</td>`,
    note:`<td data-notranslate>${esc(m.note)}</td>`});
  return moveList().map(m=>`<tr>${cols.map(([k])=>cell(m)[k]).join('')}
  <td class="actcell" style="white-space:nowrap"><button class="ghost" onclick="moveForm(${m.id})">تعديل</button> <button class="danger" onclick="delMove(${m.id})">حذف</button></td></tr>`).join('')
  ||`<tr><td colspan="${cols.length+1}">لا توجد حركات في البحث أو الفلتر الحالي</td></tr>`;}
function updateMoveRows(){const b=$('#moveRows');if(b)b.innerHTML=moveRowsHtml();const c=$('#moveCount');if(c)c.textContent=moveList().length+' حركة'}
function pgMovements(){
  $('#main').innerHTML=`
  <div class="toolbar"><button class="act" onclick="moveForm()">➕ حركة جديدة</button>
  <input type="search" placeholder="ابحث بالاسم أو الحركة أو البيان…" value="${esc(search)}" oninput="search=this.value;updateMoveRows()">
  <span id="moveCount">${moveList().length} حركة</span>${clearAllBtn('movements')}</div>
  <div class="tblwrap"><table><thead><tr>${visibleScopeCols('movements',MOVE_COLS).map(([k,l])=>fbtn('movements',k,scopeLabel('movements',k,l))).join('')}<th></th></tr></thead>
  <tbody id="moveRows">${moveRowsHtml()}</tbody></table></div>`;
}
function moveForm(id){
  const dlg=$('#dlg');const today=new Date().toISOString().slice(0,10);
  const mv=id?state.movements.find(m=>m.id===id):null;
  dlg.innerHTML=`<h2>${mv?'تعديل حركة يومية':'حركة يومية جديدة'}</h2><form class="grid" method="dialog" onsubmit="saveMove(event,${mv?mv.id:0})">
  <label>التاريخ<input name="date" type="date" value="${mv?esc(mv.date):today}" required></label>
  <label>اسم الموظف<input name="empName" list="empListMove" placeholder="ابحث بالاسم…" autocomplete="off" required value="${mv?esc(state.employees.find(e=>e.id===mv.empId)?.name||''):''}">${empDatalist('empListMove')}</label>
  <label>الحركة<select name="type">${allMoveTypes().map(t=>`<option ${mv&&mv.type===t?'selected':''}>${esc(t)}</option>`).join('')}</select></label>
  <label>المبلغ (أو أيام الغياب)<input name="amount" type="number" step="any" min="0" inputmode="decimal" value="${mv?esc(mv.amount):''}" required></label>
  <label>بيان<input name="note" value="${mv?esc(mv.note):''}"></label>
  <div style="display:flex;gap:8px;align-items:end"><button class="act">حفظ</button><button class="ghost" type="button" onclick="document.querySelector('#dlg').close()">إلغاء</button></div></form>`;
  dlg.showModal();
}
function saveMove(ev,id){ev.preventDefault();const d=Object.fromEntries(new FormData(ev.target));
  const emp=empByName(d.empName);if(!emp){alert(tr('اختر موظفاً من نتائج البحث بالاسم'));return;}
  const amount=parseFloat(d.amount);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(d.date)||isNaN(amount)){alert(tr('اتأكد من التاريخ والمبلغ'));return}
  if(amount<0){alert(tr('المبلغ لا يكون بالسالب'));return}
  if(d.type==='غياب'){const others=state.movements.filter(m=>m.empId===emp.id&&m.type==='غياب'&&String(m.date).slice(0,7)===d.date.slice(0,7)&&m.id!==id).reduce((a,m)=>a+(parseFloat(m.amount)||0),0);
    if(others+amount>31){alert(tr('أيام الغياب في الشهر لا تزيد عن 31 يوم'));return}}
  if(emp.lastMonth&&d.date.slice(0,7)>emp.lastMonth){alert(tr(`الموظف «${emp.name}» آخر شهر داوم فيه ${makeMonth(emp.lastMonth).label}، فما ينفعش تسجل له حركة في شهر بعده. لو رجع الشغل ارجعه من صفحة الموظفين الأول.`));return}
  if(d.date>new Date().toISOString().slice(0,10)&&!confirm(tr('تاريخ الحركة في المستقبل، متأكد إن التاريخ صح؟')))return;
  const data={date:d.date,empId:emp.id,type:d.type,amount,note:d.note||''};
  if(id){
    const m=state.movements.find(m=>m.id===id);
    logEdit(m.empId,`تعديل حركة ${m.type} بتاريخ ${m.date}: المبلغ من ${fmt(m.amount)} إلى ${fmt(data.amount)}${data.type!==m.type?`، والنوع إلى ${data.type}`:''}${data.date!==m.date?`، والتاريخ إلى ${data.date}`:''}`);
    Object.assign(m,data);
  } else {
    state.movements.push({id:Date.now(),...data});
    logEdit(data.empId,`إضافة حركة ${data.type} بمبلغ ${fmt(data.amount)} بتاريخ ${data.date}`);
  }
  $('#dlg').close();save();if(page==='statement')pgStatement();else pgMovements();}
function delMove(id){const m=state.movements.find(m=>m.id===id);if(m&&confirm(tr('حذف الحركة؟'))){logEdit(m.empId,`حذف حركة ${m.type} بمبلغ ${fmt(m.amount)} بتاريخ ${m.date}`);state.movements=state.movements.filter(m=>m.id!==id);save();if(page==='statement')pgStatement();else pgMovements()}}

/* ---------- الرواتب الشهرية ---------- */
const COLS=[['salary','الراتب الأساسي'],['rate1','العمولة'],['rate2','عمولة الموديل'],['pieces','عدد القطع'],['model','الموديل'],['overtime','أوفر تايم'],['bonus','مكافئات'],['otherAdd','إضافات أخرى'],['absenceDays','أيام الغياب'],['absenceDed','خصم الغياب'],['totalDue','إجمالي ما له'],['residence','إقامة'],['loan','سلفة'],['deductions','خصومات'],['otherDed','خصومات أخرى'],['travelDebt','مديونية سفر'],['prevBalance','ما قبله'],['totalOwed','إجمالي ما عليه'],['deduct','يخصم'],['insurance','التأمين'],['insDed','خصم التأمين'],['bank','بنك'],['cash','باقي ما له'],['remaining','متبقي عليه']];
const EDITABLE={pieces:1,model:1,deduct:1,insDed:1};
/* الراتب الأساسي والعمولة وعمولة الموديل والتأمين والبنك: عرض فقط،
   وما تتعدلش غير بعد دوس «تعديل»، وما تتطبقش غير بعد دوس «حفظ» */
const GUARDED={salary:1,rate1:1,rate2:1,insurance:1,bank:1};
/* تعليم الخانات: كل خانة «باقي ما له» بلون مختلف، و«متبقي عليه» كلها أحمر فاتح، وإجمالي ما عليه أحمر واضح والتأمين أزرق لو فيه قيمة */
const payCellClass=(k,v)=>[v<0?'neg':'',k==='cash'?'cash-due':'',k==='totalOwed'&&v>0?'owed':'',(k==='remaining'||k==='travelDebt')&&v>0?'owed-remaining':'',k==='insurance'&&v>0?'insurance':''].filter(Boolean).join(' ');
const normAr=s=>String(s||'').trim().replace(/\s+/g,' ').replace(/[إأآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').toLowerCase();
function visiblePayEmps(rows){const q=normAr(search);return state.employees.filter(e=>{const r=rows[e.id];return empActiveIn(e,curMonth)
  &&(!q||normAr(e.name).includes(q)||String(r.kashf||'').includes(q))
  &&(!kashfFilter||(kashfFilter==='__none'?!String(r.kashf||'').trim():String(r.kashf||'').trim()===kashfFilter))
  &&passColFilters('payroll',e,rows)})}
function payRows(rows){const mf=custFields('monthly');return visiblePayEmps(rows).map(e=>{const r=rows[e.id];const ed=editingPayEmp===e.id;return `<tr>${empNameCell(e)}${visibleCols().map(([k])=>GUARDED[k]
    ?(ed?`<td class="${payCellClass(k,r[k])}"><input type="number" step="any" min="0" inputmode="decimal" data-pay-emp="${e.id}" data-pay-key="${k}" value="${k==='insurance'?(r.insBase??''):k==='bank'?(r.bankGross??r.bank??''):(r[k]??'')}"></td>`
        :`<td data-pay-cell="${e.id}:${k}" class="${payCellClass(k,r[k])}">${fmt(r[k])}</td>`)
    :EDITABLE[k]
    ?`<td><input type="number" step="${k==='pieces'||k==='model'?'1':'any'}" min="0" inputmode="${k==='pieces'||k==='model'?'numeric':'decimal'}" data-pay-input="${e.id}:${k}" value="${r[k]||''}" onchange="setMonthly(${e.id},'${k}',this.value)"></td>`
    :`<td data-pay-cell="${e.id}:${k}" class="${payCellClass(k,r[k])}">${fmt(r[k])}</td>`).join('')}${mf.map(f=>f.type==='formula'
      ?`<td title="${esc((r.custom||{})[f.id+'_err']||('معادلة: '+f.formula))}">${fmt((r.custom||{})[f.id]||0)}${(r.custom||{})[f.id+'_err']?' ⚠️':''}</td>`
      :f.type==='number'
      ?`<td><input type="number" step="any" inputmode="decimal" value="${(r.custom||{})[f.id]||''}" onchange="setMonthlyCustom(${e.id},'${f.id}',this.value)"></td>`
      :`<td><input class="wide" value="${esc((r.custom||{})[f.id]||'')}" onchange="setMonthlyCustom(${e.id},'${f.id}',this.value)"></td>`).join('')}
    <td><input placeholder="رقم الكشف" data-pay-input="${e.id}:kashf" value="${esc(r.kashf)}" onchange="setMonthly(${e.id},'kashf',this.value)"></td><td><input class="wide" data-pay-input="${e.id}:notes" value="${esc(r.notes)}" onchange="setMonthly(${e.id},'notes',this.value)"></td><td class="actcell" style="white-space:nowrap"><label style="display:inline-flex;gap:5px;align-items:center;cursor:pointer;white-space:nowrap;margin-inline-end:6px"><input type="checkbox" style="width:20px;height:20px" ${r.traveling?'':'checked'} ${ed?`data-pay-present="${e.id}"`:`onchange="setTraveling(${e.id},!this.checked)"`}> ${r.traveling?'✈️ مسافر':'مداوم'}</label>${r.traveling?`<button class="ghost" style="padding:4px 8px;margin-inline-end:6px" title="تعديل شهر بداية حساب مديونية السفر" onclick="editTravelDebtFrom(${e.id})">${r.travelDebtFrom?'مديونية من '+makeMonth(r.travelDebtFrom).label:'حدد شهر المديونية'}</button>`:''}${ed
    ?`<button class="act" onclick="savePayEdit(${e.id})">حفظ</button> <button class="ghost" onclick="cancelPayEdit()">إلغاء</button>`
    :`<button class="ghost" onclick="startPayEdit(${e.id})">تعديل</button>`}</td></tr>`}).join('')}
function startPayEdit(id){editingPayEmp=id;updatePayRows();const i=document.querySelector(`input[data-pay-emp="${id}"]`);if(i){i.focus();i.select()}}
function cancelPayEdit(){editingPayEmp=null;updatePayRows()}
function savePayEdit(empId){
  const oldRow=(computeAll(state)[curMonth]||{})[empId]||{};
  const inputs=[...document.querySelectorAll(`input[data-pay-emp="${empId}"]`)];
  state.monthly[curMonth]=state.monthly[curMonth]||{};
  state.monthly[curMonth][empId]=state.monthly[curMonth][empId]||{};
  for(const inp of inputs){if((parseFloat(inp.value)||0)<0){alert(tr('المبالغ لا تكون بالسالب'));return}}
  let changed=0;
  for(const inp of inputs){const k=inp.dataset.payKey;const v=parseFloat(inp.value)||0;
    const oldCmp=k==='bank'?(oldRow.bankGross??oldRow.bank):oldRow[k];
      if(String(oldCmp??'')!==String(v)){state.monthly[curMonth][empId][k]=v;changed++;
      logEdit(empId,`تعديل ${MONTHLY_LABELS[k]||k} في ${makeMonth(curMonth).label}: من ${fmt(oldCmp)} إلى ${fmt(v)}`);}}
  const presentBox=document.querySelector(`input[data-pay-present="${empId}"]`);
  if(presentBox&&!oldRow.traveling&&!presentBox.checked&&pendingTravelFrom[empId]===undefined){
    askTravelDebtFrom(empId,curMonth,from=>{pendingTravelFrom[empId]=from;savePayEdit(empId)},()=>updatePayRows());
    return}
  if(presentBox&&!!oldRow.traveling===presentBox.checked){
    state.monthly[curMonth][empId].traveling=!presentBox.checked;changed++;
    if(!presentBox.checked){state.monthly[curMonth][empId].travelDebtFrom=pendingTravelFrom[empId]||curMonth;delete pendingTravelFrom[empId]}
    else state.monthly[curMonth][empId].travelDebtFrom=null;
    logEdit(empId,presentBox.checked?`تعليم الموظف مداوماً من ${makeMonth(curMonth).label}`:`تعليم الموظف مسافراً (إلغاء علامة المداوم) من ${makeMonth(curMonth).label}، ومديونية السفر تُحسب من ${makeMonth(state.monthly[curMonth][empId].travelDebtFrom).label}`);}
  editingPayEmp=null;
  if(changed)save();else toast('ما فيش تغيير يتحفظ');
  updatePayRows();
}
/* مجاميع كل كشف: باقي ما له وبنك الموظفين اللي عليه ومجموعهم */
function kashfSummary(rows){
  const groups={};
  for(const e of state.employees){if(!empActiveIn(e,curMonth))continue;const r=rows[e.id];if(r.traveling)continue;
    const key=r.kashf?String(r.kashf):'__none';
    groups[key]=groups[key]||{count:0,cash:0,bank:0};
    groups[key].count++;groups[key].cash+=Math.max(0,r.cash||0);groups[key].bank+=Math.max(0,r.bank||0);}
  const keys=Object.keys(groups).sort((a,b)=>a==='__none'?1:b==='__none'?-1:(parseFloat(a)-parseFloat(b))||String(a).localeCompare(String(b)));
  if(!keys.length)return '';
  return `<div class="panel kashfpanel"><h2 style="font-size:17px;margin:0 0 8px">🧾 مجاميع الكشوف — ${curMonthObj().label}</h2>
  <div class="tblwrap kashfwrap"><table><thead><tr><th>رقم الكشف</th><th>عدد الموظفين</th><th class="pcash">باقي ما له</th><th>بنك</th><th>المجموع (باقي ما له + بنك)</th></tr></thead>
  <tbody>${keys.map(k=>{const g=groups[k];return `<tr><td class="name">${k==='__none'?'بدون كشف':esc(k)}</td><td>${g.count}</td><td class="cash-due">${fmt(g.cash)}</td><td>${fmt(g.bank)}</td><td><b>${fmt(g.cash+g.bank)}</b></td></tr>`}).join('')}</tbody></table></div></div>`;
}
function kashfOptions(rows){
  const vals=[...new Set(realEmpsIn(curMonth).map(e=>String(rows[e.id]?.kashf||'').trim()).filter(Boolean))]
    .sort((a,b)=>(parseFloat(a)-parseFloat(b))||String(a).localeCompare(String(b)));
  return `<option value="">كل الكشوف</option>${vals.map(v=>`<option value="${esc(v)}" ${kashfFilter===v?'selected':''}>كشف ${esc(v)}</option>`).join('')}<option value="__none" ${kashfFilter==='__none'?'selected':''}>بدون كشف</option>`;
}
function payTotalsRow(rows){
  const subset={};for(const e of visiblePayEmps(rows))subset[e.id]=rows[e.id];
  const t=monthTotals(subset);
  const travelers=visiblePayEmps(rows).filter(e=>rows[e.id].traveling).length;
  const mf=custFields('monthly');
  return `<tr><td class="name">الإجمالي</td>${visibleCols().map(([k])=>`<td class="${payCellClass(k,t[k]||0)}">${fmt(t[k]||0)}</td>`).join('')}${mf.map(f=>`<td>${f.type!=='text'?fmt(visiblePayEmps(rows).reduce((a,e)=>a+(((rows[e.id].custom||{})[f.id])||0),0)):''}</td>`).join('')}<td></td><td></td><td>✈️ ${travelers} مسافر</td></tr>`;
}
/* تحديث النتائج فقط من غير إعادة رسم خانة البحث، عشان الكتابة ما تفقدش التركيز ولا تقفل لوحة المفاتيح */
function updatePayRows(){const rows=computeAll(state)[curMonth];const b=$('#payRows');if(b)b.innerHTML=payRows(rows);
  const ks=$('#kashfSelect');if(ks){const cur=kashfFilter;ks.innerHTML=kashfOptions(rows);ks.value=[...ks.options].some(o=>o.value===cur)?cur:'';if(ks.value!==cur)kashfFilter=ks.value}
  const f=$('#payTotals');if(f)f.innerHTML=payTotalsRow(rows);
  const sm=$('#kashfSummary');if(sm)sm.innerHTML=kashfSummary(rows);
  const ps=$('#printSheet');if(ps)ps.innerHTML=printSheet(rows);}
/* شيت الطباعة: الفلتر الحالي بس، وخانات محددة، والمجاميع تحت */
function printSheet(rows){
  const emps=visiblePayEmps(rows).filter(e=>!rows[e.id].traveling);
  const subset={};for(const e of emps)subset[e.id]=rows[e.id];
  const t=monthTotals(subset);
  const kashfs=[...new Set(emps.map(e=>String(rows[e.id].kashf||'')).filter(Boolean))]
    .sort((a,b)=>(parseFloat(a)-parseFloat(b))||String(a).localeCompare(String(b)));
  const kashfTop=kashfFilter==='__none'?'بدون كشف'
    :kashfFilter?`كشف رقم ${esc(kashfFilter)}`
    :kashfs.length===1?`كشف رقم ${esc(kashfs[0])}`
    :kashfs.length>1?`كشوف رقم ${kashfs.map(esc).join('، ')}`:'بدون كشف';
  return `<h2>رواتب شهر ${curMonthObj().label} ${kashfTop}</h2>
  <table class="printtable payrollprint"><colgroup><col style="width:26%"><col style="width:13%"><col style="width:10%"><col style="width:12%"><col style="width:10%"><col style="width:13%"><col style="width:16%"></colgroup><thead><tr><th>الاسم</th><th>إجمالي ما له</th><th>يخصم</th><th>خصم التأمين</th><th>البنك</th><th class="pcash">باقي ما له</th><th>ملاحظات</th></tr></thead>
  <tbody>${emps.map(e=>{const r=rows[e.id];return `<tr><td class="pname">${esc(e.name)}</td><td class="pdue ${r.totalDue<0?'neg':''}">${fmt(r.totalDue)}</td><td class="${r.deduct<0?'neg':''}">${fmt(r.deduct)}</td><td class="${r.insDed<0?'neg':''}">${fmt(r.insDed)}</td><td class="${r.bank<0?'neg':''}">${fmt(r.bank)}</td><td class="pcash ${r.cash<0?'neg':''}">${fmt(r.cash)}</td><td>${esc(r.notes||'')}</td></tr>`}).join('')||'<tr><td colspan="7">لا يوجد موظفون في الفلتر الحالي</td></tr>'}</tbody>
  <tfoot><tr><td class="pname">الإجمالي</td><td class="pdue">${fmt(t.totalDue||0)}</td><td>${fmt(t.deduct||0)}</td><td>${fmt(t.insDed||0)}</td><td>${fmt(t.bank||0)}</td><td class="pcash">${fmt(t.cash||0)}</td><td></td></tr></tfoot></table>`;
}
function pgPayroll(){
  const all=computeAll(state);const rows=all[curMonth];
  $('#main').innerHTML=`
  <div id="kashfSummary">${kashfSummary(rows)}</div>
  <div class="toolbar paytoolbar"><select onchange="curMonth=this.value;editingPayEmp=null;kashfFilter='';colFilters.payroll={};pgPayroll()">${months().map(m=>`<option value="${m.key}" ${curMonth===m.key?'selected':''}>${m.label}</option>`).join('')}</select>
  <input type="search" placeholder="🔍 ابحث بالاسم…" aria-label="بحث بالاسم في الرواتب الشهرية" style="flex:1 1 260px;font-size:calc(var(--fs)*1.02);font-weight:600" value="${esc(search)}" oninput="search=this.value;updatePayRows()">
  <select id="kashfSelect" aria-label="تصفية برقم الكشف" onchange="kashfFilter=this.value;updatePayRows()">${kashfOptions(rows)}</select>
  <button class="ghost" onclick="payrollPrintPreview()">🖨 طباعة</button>${clearAllBtn('payroll')}</div>
  <div class="tblwrap"><table><thead><tr>${fbtn('payroll','name','الاسم')}${visibleCols().map(c=>fbtn('payroll',c[0],colLabel(c[0],c[1]))).join('')}${custFields('monthly').map(f=>`<th>${esc(f.label)}${f.effect==='add'?' (+)':f.effect==='subtract'?' (−)':''}</th>`).join('')}${fbtn('payroll','kashf','رقم الكشف')}${fbtn('payroll','notes','ملاحظات')}<th>تعديل <button type="button" class="fbtn${colFilters.payroll.traveling?' on':''}" title="فلتر مداوم / مسافر" onclick="openColFilter('payroll','traveling','مداوم / مسافر')">▼</button></th></tr></thead>
  <tbody id="payRows">${payRows(rows)}</tbody>
  <tfoot id="payTotals">${payTotalsRow(rows)}</tfoot></table></div>
  <div id="printSheet" class="printsheet">${printSheet(rows)}</div>`;
}
const MONTHLY_LABELS={salary:'الراتب الأساسي',rate1:'العمولة',rate2:'عمولة الموديل',insurance:'التأمين',bank:'البنك',pieces:'عدد القطع',model:'الموديل',deduct:'يخصم',insDed:'خصم التأمين',notes:'ملاحظات',kashf:'رقم الكشف'};
function setMonthly(empId,key,val){
  const oldRow=(computeAll(state)[curMonth]||{})[empId]||{};
  const oldVal=oldRow[key];
  if(key!=='notes'&&key!=='kashf'&&val!==''&&parseFloat(val)<0){
    alert(tr('المبالغ لا تكون بالسالب'));updatePayRows();return}
  if(key==='insDed'&&parseFloat(val)>0&&(oldRow.insBase||0)<=0){
    alert(tr('الموظف ده ما عليهوش تأمين أصلاً، فلا يصح خصم تأمين منه'));updatePayRows();return}
  if(key==='insDed'&&parseFloat(val)>0&&oldRow.insDeductedYear&&!(oldRow.insDed>0)){
    alert(tr('التأمين اتخصم خلاص في شهر قبل كده في نفس السنة، فما يتخصمش تاني'));updatePayRows();return}
  if(key==='insDed'&&parseFloat(val)>(oldRow.insBase||0)){
    alert(tr('خصم التأمين أكبر من مبلغ التأمين نفسه'));updatePayRows();return}
  state.monthly[curMonth]=state.monthly[curMonth]||{};
  state.monthly[curMonth][empId]=state.monthly[curMonth][empId]||{};
  if(val===''&&key!=='notes'&&key!=='kashf') delete state.monthly[curMonth][empId][key];
  else state.monthly[curMonth][empId][key]=(key==='notes'||key==='kashf')?String(val).trim():(parseFloat(val)||0);
  const newVal=(computeAll(state)[curMonth]||{})[empId]?.[key];
  if(String(oldVal??'')!==String(newVal??''))
    logEdit(empId,`تعديل ${MONTHLY_LABELS[key]||key} في ${makeMonth(curMonth).label}: من ${(key==='notes'||key==='kashf')?`«${oldVal||''}»`:fmt(oldVal)} إلى ${(key==='notes'||key==='kashf')?`«${newVal||''}»`:fmt(newVal)}`);
  save();
  /* تحديث صف الموظف والمجاميع في مكانهم: التركيز وموضع التمرير يفضلوا ثابتين
     وانت بتدخل قطع 100 موظف ورا بعض */
  const rows=computeAll(state)[curMonth];const r=rows[empId];
  if(r)for(const [k] of COLS){const c=document.querySelector(`[data-pay-cell="${empId}:${k}"]`);
    if(c){c.textContent=fmt(r[k]);c.className=payCellClass(k,r[k])}}
  const f=$('#payTotals');if(f)f.innerHTML=payTotalsRow(rows);
  const sm=$('#kashfSummary');if(sm)sm.innerHTML=kashfSummary(rows);
  const ps=$('#printSheet');if(ps)ps.innerHTML=printSheet(rows);
  if(key==='kashf')updatePayRows();
}
function setMonthlyCustom(empId,fid,val){
  const f=custFields('monthly').find(x=>x.id===fid);if(!f)return;
  state.monthly[curMonth]=state.monthly[curMonth]||{};
  state.monthly[curMonth][empId]=state.monthly[curMonth][empId]||{};
  const man=state.monthly[curMonth][empId];man.custom=man.custom||{};
  if(val===''||val==null)delete man.custom[fid];
  else man.custom[fid]=f.type==='number'?(parseFloat(val)||0):String(val).trim();
  logEdit(empId,`تعديل خانة «${f.label}» في ${makeMonth(curMonth).label} إلى ${f.type==='number'?fmt(man.custom[fid]||0):'«'+(man.custom[fid]||'')+'»'}`);
  save();updatePayRows();
}


/* علامة المداوم: الكل معلّم مداوم، وشيل العلامة يخليه مسافر من الشهر ده ويكمل في اللي بعده لحد ما ترجع العلامة يدوياً.
   عند تسجيله مسافراً السيستم يسأل: أبدأ أحسب له مديونية من أي شهر؟ ولا تُحسب مديونية إلا من الشهر المختار. */
let pendingTravelFrom={},travelFromCb=null,travelFromCancel=null;
function askTravelDebtFrom(empId,def,cb,onCancel){
  const emp=state.employees.find(e=>e.id===empId);
  travelFromCb=cb;travelFromCancel=onCancel||null;
  const dlg=$('#dlg');
  dlg.innerHTML=`<h2 style="margin:0 0 8px">✈️ تسجيل مسافر — ${esc(emp?emp.name:'')}</h2>
  <p style="margin:0 0 12px;line-height:1.8">أبدأ أحسب له مديونية السفر من أي شهر؟<br>راتبه هينزل في البنك عادي، ومبلغ البنك في كل شهر سفر من الشهر اللي تختاره هيتحسب مديونية عادية في شهره، بعد «خصومات أخرى» وداخل «إجمالي ما عليه» زي الإقامة والسلفة بالظبط.</p>
  <label style="display:block;margin-bottom:14px">شهر بداية حساب المديونية
  <select id="travelFromSel" style="display:block;width:100%;margin-top:6px;padding:11px;font-size:calc(var(--fs)*1.02);font-weight:700">${months().map(m=>`<option value="${m.key}" ${m.key===(def||curMonth)?'selected':''}>${m.label}</option>`).join('')}</select></label>
  <div style="display:flex;gap:8px;flex-wrap:wrap">
    <button class="act" type="button" onclick="confirmTravelFrom()">تأكيد</button>
    <button class="ghost" type="button" onclick="cancelTravelFrom()">إلغاء</button>
  </div>`;
  dlg.showModal();
}
function confirmTravelFrom(){
  const v=document.querySelector('#travelFromSel')?.value||curMonth;
  $('#dlg').close();
  const cb=travelFromCb;travelFromCb=null;travelFromCancel=null;
  if(cb)cb(v);
}
function cancelTravelFrom(){
  $('#dlg').close();
  const c=travelFromCancel;travelFromCb=null;travelFromCancel=null;
  if(c)c();
}
/* أول شهر في رحلة السفر الحالية (آخر مرة اتحول فيها من مداوم لمسافر) */
function travelTripStart(empId){
  const all=computeAll(state);let start=null,was=false;
  for(const m of months()){const t=!!(all[m.key]||{})[empId]?.traveling;
    if(t&&!was)start=m.key;was=t;}
  return start||curMonth;
}
/* تعديل شهر بداية المديونية لاحقاً لو اتختار غلط، ويعيد الحساب من الشهر الجديد */
function editTravelDebtFrom(empId){
  const row=(computeAll(state)[curMonth]||{})[empId]||{};
  askTravelDebtFrom(empId,row.travelDebtFrom||curMonth,from=>{
    const start=travelTripStart(empId);
    state.monthly[start]=state.monthly[start]||{};
    state.monthly[start][empId]=state.monthly[start][empId]||{};
    state.monthly[start][empId].travelDebtFrom=from;
    logEdit(empId,`تعديل شهر بداية حساب مديونية السفر إلى ${makeMonth(from).label}`);
    save();
    if(page==='statement')pgStatement();else updatePayRows();
    toast('مديونية السفر تُحسب من '+makeMonth(from).label+' ✓');
  });
}
function setTraveling(empId,checked){
  if(checked){
    askTravelDebtFrom(empId,curMonth,from=>{
      state.monthly[curMonth]=state.monthly[curMonth]||{};
      state.monthly[curMonth][empId]=state.monthly[curMonth][empId]||{};
      state.monthly[curMonth][empId].traveling=true;
      state.monthly[curMonth][empId].travelDebtFrom=from;
      logEdit(empId,`تعليم الموظف مسافراً (إلغاء علامة المداوم) من ${makeMonth(curMonth).label}، ومديونية السفر تُحسب من ${makeMonth(from).label}`);
      save();updatePayRows();
    },()=>updatePayRows());
    return;
  }
  state.monthly[curMonth]=state.monthly[curMonth]||{};
  state.monthly[curMonth][empId]=state.monthly[curMonth][empId]||{};
  state.monthly[curMonth][empId].traveling=false;
  state.monthly[curMonth][empId].travelDebtFrom=null;
  logEdit(empId,`تعليم الموظف مداوماً من ${makeMonth(curMonth).label}`);
  save();updatePayRows();
}

/* ---------- صفحة السلف ---------- */
/* لكل موظف أخد سلفة: إجمالي السلف مجمع، وإجمالي اللي اتدفع (يخصم) مجمع، والباقي */
function loanRowsData(){
  const all=computeAll(state);
  return realEmps().map(e=>{
    const loans=state.movements.filter(m=>m.empId===e.id&&m.type==='سلفه')
      .sort((a,b)=>String(a.date).localeCompare(String(b.date)));
    const taken=loans.reduce((a,m)=>a+(parseFloat(m.amount)||0),0);
    const paid=months().filter(m=>!e.lastMonth||m.key<=e.lastMonth).reduce((a,m)=>a+((all[m.key]||{})[e.id]?.deduct||0),0);
    return {id:e.id,name:e.name,dept:(e.dept||'').trim(),count:loans.length,
      taken,paid,remaining:taken-paid,
      lastLoan:loans.length?loans[loans.length-1].date:''};
  }).filter(r=>r.count>0);
}
function loanVisible(){return loanRowsData().filter(r=>
  (!search||r.name.includes(search))&&passColFilters('loans',r))}
function loanRowsHtml(){
  return loanVisible().map(r=>`<tr><td class="name" style="cursor:pointer" title="اضغط لعرض تفاصيل سلف الموظف" onclick="loanDetail(${r.id})">${esc(r.name)}</td>
  <td>${esc(r.dept)}</td><td>${r.count}</td><td>${fmt(r.taken)}</td><td>${fmt(r.paid)}</td>
  <td class="${r.remaining>0?'neg':''}"><b>${fmt(r.remaining)}</b></td><td>${esc(r.lastLoan||'—')}</td></tr>`).join('')
  ||'<tr><td colspan="7">لا يوجد موظفون أخدوا سلف في الفلتر الحالي</td></tr>';
}
function loanTotalsHtml(){
  const list=loanVisible();
  const t=list.reduce((a,r)=>({taken:a.taken+Math.max(0,r.taken),paid:a.paid+Math.max(0,r.paid),remaining:a.remaining+Math.max(0,r.remaining)}),{taken:0,paid:0,remaining:0});
  return `<tr><td class="name">الإجمالي (${list.length} موظف)</td><td></td><td>${list.reduce((a,r)=>a+r.count,0)}</td>
  <td>${fmt(t.taken)}</td><td>${fmt(t.paid)}</td><td class="${t.remaining>0?'neg':''}">${fmt(t.remaining)}</td><td></td></tr>`;
}
function loanCardsHtml(){
  const list=loanVisible();
  const t=list.reduce((a,r)=>({taken:a.taken+Math.max(0,r.taken),paid:a.paid+Math.max(0,r.paid),remaining:a.remaining+Math.max(0,r.remaining)}),{taken:0,paid:0,remaining:0});
  return `<div class="card"><div class="t">إجمالي السلف</div><div class="v">${fmt(t.taken)} د.ك</div></div>
  <div class="card"><div class="t">إجمالي المدفوع (يخصم)</div><div class="v green">${fmt(t.paid)} د.ك</div></div>
  <div class="card"><div class="t">الباقي</div><div class="v ${t.remaining>0?'red':'green'}">${fmt(t.remaining)} د.ك</div></div>
  <div class="card"><div class="t">موظفون أخدوا سلف</div><div class="v">${list.length}</div></div>`;
}
/* تحديث النتائج فقط من غير إعادة رسم خانة البحث، عشان الكتابة ما تفقدش التركيز ولا تقفل لوحة المفاتيح */
function updateLoanRows(){
  const b=$('#loanRows');if(b)b.innerHTML=loanRowsHtml();
  const f=$('#loanTotals');if(f)f.innerHTML=loanTotalsHtml();
  const c=$('#loanCards');if(c)c.innerHTML=loanCardsHtml();
  const p=document.querySelector('.printsheet');if(p&&loanTab==='summary')p.innerHTML=loanSummaryPrint();
}
let loanTab='summary', loanMonth='';
function loanTabsHtml(){
  return `<div class="toolbar" style="margin-bottom:10px"><select class="tabselect" onchange="loanTab=this.value;pgLoans()">
    <option value="summary" ${loanTab==='summary'?'selected':''}>💵 السلف</option>
    <option value="monthly" ${loanTab==='monthly'?'selected':''}>🧾 السلفة وإجمالي ما له بالشهر</option></select></div>`;
}
/* التاب التانية: الاسم وإجمالي ما له حسب فلتر الشهر والسلفة اللي عليه
   (باقي السلفة لحد آخر الشهر المختار)، وجنبها خانة «يخصم» فاضية */
function loanMonthRowsData(){
  const all=computeAll(state);
  const ym=loanMonth||curMonth;
  return realEmpsIn(ym).filter(e=>!(all[ym]||{})[e.id]?.traveling).map(e=>{
    const taken=state.movements
      .filter(m=>m.empId===e.id&&m.type==='سلفه'&&String(m.date).slice(0,7)<=ym)
      .reduce((a,m)=>a+(parseFloat(m.amount)||0),0);
    const paid=months().filter(m=>m.key<=ym)
      .reduce((a,m)=>a+((all[m.key]||{})[e.id]?.deduct||0),0);
    return {id:e.id,name:e.name,totalDue:(all[ym]||{})[e.id]?.totalDue||0,
      loanRemaining:taken-paid};
  }).filter(r=>r.loanRemaining>0&&(!search||r.name.includes(search)));
}
function loanMonthRowsHtml(){
  return loanMonthRowsData().map(r=>`<tr><td class="name">${esc(r.name)}</td>
  <td>${fmt(r.totalDue)}</td><td class="neg"><b>${fmt(r.loanRemaining)}</b></td><td></td></tr>`).join('')
  ||'<tr><td colspan="4">لا يوجد موظفون عليهم سلفة في الشهر ده</td></tr>';
}
function loanMonthTotalsHtml(){
  const list=loanMonthRowsData();
  return `<tr><td class="name">الإجمالي (${list.length} موظف)</td>
  <td>${fmt(list.reduce((a,r)=>a+Math.max(0,r.totalDue),0))}</td>
  <td>${fmt(list.reduce((a,r)=>a+r.loanRemaining,0))}</td><td></td></tr>`;
}
function loanMonthPrint(){
  const list=loanMonthRowsData();
  return `<h2>السلفة وإجمالي ما له — ${makeMonth(loanMonth||curMonth).label}</h2>
  <table class="printtable"><thead><tr><th>الاسم</th><th>إجمالي ما له</th><th>السلفة اللي عليه</th><th>يخصم</th></tr></thead>
  <tbody>${list.map(r=>`<tr><td class="pname">${esc(r.name)}</td><td class="pdue">${fmt(r.totalDue)}</td><td>${fmt(r.loanRemaining)}</td><td class="pblank"></td></tr>`).join('')||'<tr><td colspan="4">لا يوجد موظفون عليهم سلفة في الشهر ده</td></tr>'}</tbody>
  <tfoot><tr><td class="pname">الإجمالي</td><td class="pdue">${fmt(list.reduce((a,r)=>a+Math.max(0,r.totalDue),0))}</td><td>${fmt(list.reduce((a,r)=>a+r.loanRemaining,0))}</td><td class="pblank"></td></tr></tfoot></table>`;
}
/* طباعة السلف بطريقتين: الأولى الاسم وإجمالي السلف والمدفوع والباقي بس،
   والتانية الاسم والباقي وتوقيع الموظف (خانة فاضية للتوقيع) */
function loanSummaryPrint(mode){
  const list=loanVisible();
  const t=list.reduce((a,r)=>({taken:a.taken+Math.max(0,r.taken),paid:a.paid+Math.max(0,r.paid),remaining:a.remaining+Math.max(0,r.remaining)}),{taken:0,paid:0,remaining:0});
  if(mode==='sign'){
    return `<h2>السلف — توقيع الموظف</h2>
    <table class="printtable"><thead><tr><th>الاسم</th><th>الباقي</th><th>توقيع الموظف</th></tr></thead>
    <tbody>${list.map(r=>`<tr><td class="pname">${esc(r.name)}</td><td>${fmt(r.remaining)}</td><td class="pblank"></td></tr>`).join('')||'<tr><td colspan="3">لا يوجد موظفون أخدوا سلف في الفلتر الحالي</td></tr>'}</tbody>
    <tfoot><tr><td class="pname">الإجمالي (${list.length} موظف)</td><td>${fmt(t.remaining)}</td><td class="pblank"></td></tr></tfoot></table>`;
  }
  return `<h2>السلف</h2>
  <table class="printtable"><thead><tr><th>الاسم</th><th>إجمالي السلف</th><th>المدفوع</th><th>الباقي</th></tr></thead>
  <tbody>${list.map(r=>`<tr><td class="pname">${esc(r.name)}</td><td>${fmt(r.taken)}</td><td>${fmt(r.paid)}</td><td>${fmt(r.remaining)}</td></tr>`).join('')||'<tr><td colspan="4">لا يوجد موظفون أخدوا سلف في الفلتر الحالي</td></tr>'}</tbody>
  <tfoot><tr><td class="pname">الإجمالي (${list.length} موظف)</td><td>${fmt(t.taken)}</td><td>${fmt(t.paid)}</td><td>${fmt(t.remaining)}</td></tr></tfoot></table>`;
}
function printLoans(mode){
  const p=document.querySelector('.printsheet');
  if(p)p.innerHTML=loanSummaryPrint(mode);
  payrollPrintPreview();
}
function updateLoanMonthRows(){
  const b=$('#loanMonthRows');if(b)b.innerHTML=loanMonthRowsHtml();
  const f=$('#loanMonthTotals');if(f)f.innerHTML=loanMonthTotalsHtml();
  const p=$('#loanPrintSheet');if(p)p.innerHTML=loanMonthPrint();
}
function pgLoans(){
  if(loanTab==='monthly'){
    if(!loanMonth||!months().some(m=>m.key===loanMonth))loanMonth=curMonth;
    $('#main').innerHTML=`${loanTabsHtml()}
    <div class="toolbar"><select onchange="loanMonth=this.value;pgLoans()">${months().map(m=>`<option value="${m.key}" ${loanMonth===m.key?'selected':''}>${m.label}</option>`).join('')}</select>
    <input placeholder="ابحث بالاسم…" value="${esc(search)}" oninput="search=this.value;updateLoanMonthRows()">
    <button class="ghost" onclick="payrollPrintPreview()">🖨 طباعة</button></div>
    <div class="tblwrap"><table><thead><tr><th>الاسم</th><th>إجمالي ما له</th><th>السلفة اللي عليه</th><th>يخصم</th></tr></thead>
    <tbody id="loanMonthRows">${loanMonthRowsHtml()}</tbody>
    <tfoot id="loanMonthTotals">${loanMonthTotalsHtml()}</tfoot></table></div>
    <div id="loanPrintSheet" class="printsheet">${loanMonthPrint()}</div>`;
    return;
  }
  $('#main').innerHTML=`${loanTabsHtml()}
  <div class="toolbar"><input placeholder="ابحث بالاسم…" value="${esc(search)}" oninput="search=this.value;updateLoanRows()">
  <button class="ghost" onclick="printLoans('summary')">🖨 طباعة السلف</button>
  <button class="ghost" onclick="printLoans('sign')">🖨 طباعة توقيع الموظف</button>${clearAllBtn('loans')}</div>
  <div class="cards" id="loanCards">${loanCardsHtml()}</div>
  <div class="tblwrap"><table><thead><tr>${fbtn('loans','name','الاسم')}${fbtn('loans','dept','القسم')}${fbtn('loans','count','عدد السلف')}${fbtn('loans','taken','إجمالي السلف')}${fbtn('loans','paid','إجمالي المدفوع (يخصم)')}${fbtn('loans','remaining','الباقي')}${fbtn('loans','lastLoan','آخر سلفة')}</tr></thead>
  <tbody id="loanRows">${loanRowsHtml()}</tbody>
  <tfoot id="loanTotals">${loanTotalsHtml()}</tfoot></table></div>
  <div class="printsheet">${loanSummaryPrint()}</div>`;
}
function loanDetail(id){
  const e=state.employees.find(x=>x.id===id);if(!e)return;
  const all=computeAll(state);
  const loans=state.movements.filter(m=>m.empId===id&&m.type==='سلفه')
    .sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  const r=loanRowsData().find(x=>x.id===id)||{taken:0,paid:0,remaining:0};
  const pays=months().filter(m=>!e.lastMonth||m.key<=e.lastMonth).map(m=>({label:m.label,deduct:(all[m.key]||{})[id]?.deduct||0})).filter(p=>p.deduct);
  const dlg=$('#dlg');
  dlg.innerHTML=`<h2>💵 سلف ${esc(e.name)}</h2>
  <div class="cards" style="grid-template-columns:repeat(auto-fit,minmax(120px,1fr))">
    <div class="card"><div class="t">إجمالي السلف</div><div class="v" style="font-size:19px">${fmt(r.taken)} د.ك</div></div>
    <div class="card"><div class="t">إجمالي المدفوع</div><div class="v green" style="font-size:19px">${fmt(r.paid)} د.ك</div></div>
    <div class="card"><div class="t">الباقي</div><div class="v ${r.remaining>0?'red':'green'}" style="font-size:19px">${fmt(r.remaining)} د.ك</div></div>
  </div>
  <h3 style="margin:10px 0 6px;color:#064e3b">السلف اللي أخدها</h3>
  ${loans.length?`<div class="tblwrap" style="box-shadow:none;max-height:32vh;min-height:0"><table><thead><tr><th>التاريخ</th><th>المبلغ</th><th>بيان</th></tr></thead>
  <tbody>${loans.map(m=>`<tr><td>${esc(m.date)}</td><td>${fmt(m.amount)}</td><td>${esc(m.note||'')}</td></tr>`).join('')}</tbody></table></div>`:'<p>لا توجد سلف مسجلة.</p>'}
  <h3 style="margin:14px 0 6px;color:#064e3b">المدفوع (يخصم) بالشهور</h3>
  ${pays.length?`<div class="tblwrap" style="box-shadow:none;max-height:32vh;min-height:0"><table><thead><tr><th>الشهر</th><th>يخصم</th></tr></thead>
  <tbody>${pays.map(p=>`<tr><td class="name">${p.label}</td><td>${fmt(p.deduct)}</td></tr>`).join('')}</tbody></table></div>`:'<p>لسه ما اتدفعش حاجة.</p>'}
  <div style="display:flex;gap:8px;margin-top:14px"><button class="ghost" type="button" onclick="document.querySelector('#dlg').close()">إغلاق</button></div>`;
  dlg.showModal();
}

/* ---------- كشف حساب ---------- */
/* كيرو هو اللي يحدد خانات طباعة كشف الحساب، واختياره بيتحفظ */
const STMT_COLS=[['month','الشهر'],['kashf','رقم الكشف'],...COLS];
function stmtPrintCols(){
  const saved=Array.isArray(state.stmtPrintCols)?state.stmtPrintCols.filter(k=>STMT_COLS.some(c=>c[0]===k)):[];
  return saved.length?saved:STMT_COLS.map(c=>c[0]);
}
function stmtColsForm(){
  const cur=stmtPrintCols();const dlg=$('#dlg');
  dlg.innerHTML=`<h2 style="margin:0 0 10px">🖨 خانات طباعة كشف الحساب</h2>
  <p style="margin:0 0 10px;color:#46635a">علّم على الخانات اللي عايزها تطلع في الطباعة بس، واختيارك هيتحفظ.</p>
  <div style="display:flex;gap:8px;margin-bottom:10px">
    <button class="ghost" type="button" onclick="document.querySelectorAll('.scol input').forEach(c=>c.checked=true)">تحديد الكل</button>
    <button class="ghost" type="button" onclick="document.querySelectorAll('.scol input').forEach(c=>c.checked=false)">إلغاء الكل</button>
  </div>
  <div style="max-height:50vh;overflow:auto;border:1px solid #d9e6df;border-radius:10px;padding:8px;display:grid;grid-template-columns:1fr 1fr;gap:2px 10px">
  ${STMT_COLS.map(([k,l])=>`<label class="scol" style="display:flex;gap:8px;align-items:center;padding:6px 4px;cursor:pointer"><input type="checkbox" value="${k}" ${cur.includes(k)?'checked':''}> ${l}</label>`).join('')}
  </div>
  <div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">
    <button class="act" type="button" onclick="saveStmtCols()">حفظ</button>
    <button class="ghost" type="button" onclick="document.querySelector('#dlg').close()">إغلاق</button>
  </div>`;
  dlg.showModal();
}
function saveStmtCols(){
  const checked=[...document.querySelectorAll('.scol input:checked')].map(c=>c.value);
  if(!checked.length){toast('اختار خانة واحدة على الأقل للطباعة');return}
  state.stmtPrintCols=checked;
  $('#dlg').close();save();pgStatement();
}
function stmtVisibleMonths(){const emp=state.employees.find(e=>e.id===stmtEmp);
  return stmtMonths().filter(m=>!emp?.lastMonth||m.key<=emp.lastMonth);}
function stmtPrintSheet(all){
  const emp=state.employees.find(e=>e.id===stmtEmp);
  const cols=STMT_COLS.filter(([k])=>stmtPrintCols().includes(k));
  const cell=(k,m,r)=>k==='month'?`<td class="pname">${m.label}</td>`
    :k==='kashf'?`<td>${esc(r.kashf||'—')}</td>`
    :`<td class="${k==='cash'?'pcash':k==='totalDue'?'pdue':''} ${r[k]<0?'neg':''}">${fmt(r[k])}</td>`;
  const totals={};for(const m of stmtVisibleMonths()){const r=all[m.key]?.[stmtEmp]||{};
    for(const [k] of cols)if(k!=='month'&&k!=='kashf'&&!r.traveling)totals[k]=(totals[k]||0)+Math.max(0,r[k]||0);}
  return `<div${cols.length>8?' class="landscape"':''}><h2>كشف حساب — ${esc(emp?emp.name:'')}</h2>
  <table class="printtable"><thead><tr>${cols.map(([k,l])=>`<th class="${k==='cash'?'pcash':''}">${l}</th>`).join('')}</tr></thead>
  <tbody>${stmtVisibleMonths().map(m=>{const r=all[m.key]?.[stmtEmp]||{};return `<tr>${cols.map(([k])=>cell(k,m,r)).join('')}</tr>`}).join('')}</tbody>
  <tfoot><tr>${cols.map(([k],i)=>i===0?'<td class="pname">الإجمالي</td>'
    :k==='month'||k==='kashf'?'<td></td>'
    :`<td class="${k==='cash'?'pcash':k==='totalDue'?'pdue':''}">${fmt(totals[k]||0)}</td>`).join('')}</tr></tfoot></table></div>`;
}
let stmtTab='account', stmtMoveEmp='', stmtMoveMonth='';
function stmtMovesList(){
  return [...state.movements]
    .filter(m=>(!stmtMoveEmp||m.empId===+stmtMoveEmp)
      &&(!stmtMoveMonth||String(m.date).slice(0,7)===stmtMoveMonth))
    .sort((a,b)=>String(b.date).localeCompare(String(a.date)));
}
function stmtMoveMonths(){
  const keys=new Set(months().map(m=>m.key));
  for(const m of state.movements){const ym=String(m.date||'').slice(0,7);if(/^\d{4}-\d{2}$/.test(ym))keys.add(ym);}
  return [...keys].sort().reverse().map(makeMonth);
}
function stmtMovesRows(){
  return stmtMovesList().map(m=>`<tr><td>${esc(m.date)}</td><td class="name">${esc(state.employees.find(e=>e.id===m.empId)?.name||'')}</td><td>${esc(m.type)}</td><td>${fmt(m.amount)}</td><td>${esc(m.note||'')}</td>
  <td class="actcell" style="white-space:nowrap"><button class="ghost" onclick="moveForm(${m.id})">تعديل</button> <button class="danger" onclick="delMove(${m.id})">حذف</button></td></tr>`).join('')
  ||'<tr><td colspan="6">لا توجد حركات يومية في الفلتر الحالي</td></tr>';
}
function stmtMovesPrint(){
  const emp=stmtMoveEmp?state.employees.find(e=>e.id===+stmtMoveEmp):null;
  const mon=stmtMoveMonth?makeMonth(stmtMoveMonth).label:'كل الشهور';
  return `<h2>الحركات اليومية — ${esc(emp?emp.name:'كل الموظفين')} — ${mon}</h2>
  <table class="printtable"><thead><tr><th>التاريخ</th><th>اسم الموظف</th><th>الحركة</th><th>المبلغ / الأيام</th><th>بيان</th></tr></thead>
  <tbody>${stmtMovesList().map(m=>`<tr><td>${esc(m.date)}</td><td class="pname">${esc(state.employees.find(e=>e.id===m.empId)?.name||'')}</td><td>${esc(m.type)}</td><td>${fmt(m.amount)}</td><td>${esc(m.note||'')}</td></tr>`).join('')||'<tr><td colspan="5">لا توجد حركات يومية في الفلتر الحالي</td></tr>'}</tbody></table>`;
}
function pgStatement(){
  if(!state.employees.some(e=>e.id===stmtEmp))stmtEmp=state.employees[0]?.id;
  const all=computeAll(state);
  const tabs=`<div class="toolbar" style="margin-bottom:10px"><select class="tabselect" onchange="stmtTab=this.value;pgStatement()">
    <option value="account" ${stmtTab==='account'?'selected':''}>🧾 كشف الحساب</option>
    <option value="moves" ${stmtTab==='moves'?'selected':''}>📅 الحركات اليومية</option></select></div>`;
  if(stmtTab==='moves'){
    $('#main').innerHTML=`${tabs}
    <div class="toolbar">
      <input list="empListStmtMoves" placeholder="كل الموظفين — ابحث بالاسم…" autocomplete="off" value="${stmtMoveEmp?esc(state.employees.find(e=>e.id===+stmtMoveEmp)?.name||''):''}" oninput="stmtMoveEmpSearch(this.value)">${empDatalist('empListStmtMoves')}
      <select onchange="stmtMoveMonth=this.value;pgStatement()"><option value="">كل الشهور</option>${stmtMoveMonths().map(m=>`<option value="${m.key}" ${stmtMoveMonth===m.key?'selected':''}>${m.label}</option>`).join('')}</select>
      <button class="act" onclick="moveForm()">➕ حركة جديدة</button>
      <button class="ghost" onclick="payrollPrintPreview()">🖨 طباعة</button>
      <span id="stmtMovesCount">${stmtMovesList().length} حركة</span></div>
    <div class="tblwrap"><table><thead><tr><th>التاريخ</th><th>اسم الموظف</th><th>الحركة</th><th>المبلغ / الأيام</th><th>بيان</th><th></th></tr></thead>
    <tbody id="stmtMovesBody">${stmtMovesRows()}</tbody></table></div>
    <div class="printsheet" id="stmtMovesPrint">${stmtMovesPrint()}</div>`;
    return;
  }
  $('#main').innerHTML=`${tabs}
  <div class="toolbar"><input list="empListStmt" placeholder="ابحث باسم الموظف…" autocomplete="off" value="${esc(state.employees.find(e=>e.id===stmtEmp)?.name||'')}" oninput="stmtEmpSearch(this.value)" onchange="stmtEmpSearch(this.value)">${empDatalist('empListStmt')}
  <button class="ghost" onclick="stmtColsForm()">🖨 خانات الطباعة</button>
  <button class="ghost" onclick="payrollPrintPreview()">🖨 طباعة</button>${monthsBtn()}</div>
  ${(()=>{const r=all[curMonth]?.[stmtEmp]||{};return r.traveling||r.travelDebtFrom?`<div class="panel" style="padding:10px 14px;margin-bottom:10px">✈️ ${r.traveling?'مسافر حالياً':'كان مسافراً'} — ${r.travelDebtFrom?'مديونية السفر تُحسب من شهر <b>'+makeMonth(r.travelDebtFrom).label+'</b>':'لسه ما اتحددش شهر بداية حساب مديونية السفر'}${r.traveling?` <button class="ghost" style="padding:4px 10px" onclick="editTravelDebtFrom(${stmtEmp})">تعديل شهر بداية المديونية</button>`:''}</div>`:''})()}
  <div class="tblwrap"><table><thead><tr><th>الشهر</th><th>رقم الكشف</th>${visibleCols().map(c=>`<th>${esc(colLabel(c[0],c[1]))}</th>`).join('')}</tr></thead>
  <tbody>${stmtEmp==null?`<tr><td colspan="${visibleCols().length+2}">لا يوجد موظفون بعد — ضيف موظف أو استورد إكسيل من صفحة الموظفين</td></tr>`:stmtVisibleMonths().map(m=>{const r=all[m.key]?.[stmtEmp]||{};return `<tr><td class="name">${m.label}</td><td>${esc(r.kashf||'—')}</td>${visibleCols().map(([k])=>`<td class="${payCellClass(k,r[k])}">${fmt(r[k])}</td>`).join('')}</tr>`}).join('')}</tbody></table></div>
  <div class="printsheet">${stmtPrintSheet(all)}</div>`;
}


/* ---------- الإعدادات: اللون والخط والعنوان واللغة ---------- */
const DEFAULT_TITLE=document.querySelector('header h1')?.textContent||'برنامج الرواتب';
const FONTS=[["'Segoe UI',Tahoma,Arial,sans-serif",'Segoe UI'],["Tahoma,Arial,sans-serif",'Tahoma'],["Arial,sans-serif",'Arial'],["'Traditional Arabic','Times New Roman',serif",'Traditional Arabic'],["'Simplified Arabic',Tahoma,sans-serif",'Simplified Arabic'],["Georgia,'Times New Roman',serif",'Georgia']];
const COLOR_PRESETS=['#0b6b4f','#1d4ed8','#7c3aed','#b45309','#be123c','#0f766e','#334155','#a16207'];
function settings(){if(!state)return{};state.settings=state.settings||{};return state.settings}
function cust(){sanitizeCustom(state);return state.custom}
function custFields(place){return customFieldsOf(state,place)}
function colLabel(k,def){return (cust().colLabels||{})[k]||def}
function visibleCols(){const h=new Set(cust().hiddenCols||[]);return COLS.filter(([k])=>!h.has(k))}
function custValCell(v,type){return type==='number'||type==='formula'?fmt(v||0):esc(v||'—')}
function scopeLabel(scope,k,def){const m=cust().colLabels||{};return m[scope+':'+k]||(scope==='payroll'?m[k]:'')||def}
function scopeHidden(scope,k){const h=cust().hiddenCols||[];return h.includes(scope+':'+k)||(scope==='payroll'&&h.includes(k))}
function visibleScopeCols(scope,cols){return cols.filter(([k])=>!scopeHidden(scope,k))}
const EMP_COLS=[['id','#'],['name','اسم الموظف'],['dept','القسم'],['job','الوظيفة'],['type','نوع الأجر'],['salary','الراتب الثابت'],['rate1','قطعة 1'],['rate2','قطعة 2'],['bank','البنك'],['insurance','التأمين']];
const MOVE_COLS=[['date','التاريخ'],['emp','اسم الموظف'],['type','الحركة'],['amount','المبلغ / الأيام'],['note','بيان']];
const EOS_COLS=[['name','اسم الموظف'],['civilId','رقم مدني'],['hireDate','تاريخ التعيين'],['stopDate','تاريخ التوقف'],['endType','نوع الانتهاء'],['salary','آخر راتب شامل'],['eosTotal','إجمالي نهاية الخدمة'],['eosPaid','رصيد مدفوع'],['eosDue','نهاية خدمة مستحق'],['leaveTotal','إجمالي رصيد إجازات'],['leavePaid','إجازات مدفوعة'],['leaveDue','رصيد إجازات مستحق'],['totalEntitlements','إجمالي مستحقاته'],['paidTotal','المدفوع من مستحقاته'],['remainingTotal','باقي مستحقاته']];
function empCustomVal(e,f){
  if(f.type!=='formula')return (e.custom||{})[f.id];
  return evalFormula(f.formula,{salary:e.salary,rate1:e.rate1,rate2:e.rate2,bank:e.bank,insurance:e.insurance}).value;
}
function allMoveTypes(){return [...MOVE_TYPES,...(cust().moveTypes||[]).filter(m=>!m.deleted).map(m=>m.name)]}
const I18N={
'برنامج الرواتب — تجريبي':'Payroll Program — Demo','برنامج الرواتب':'Payroll Program',
'نسخة تجريبية ببيانات وهمية للتجربة فقط — البرنامج الأصلي على الويندوز ببياناتك الحقيقية':'Demo with fake data for trying only — the real program on Windows has your real data',
'الموظفون والحركات اليومية والرواتب الشهرية والسلف وكشف الحساب — يعمل بدون إنترنت وبياناتك على جهازك':'Employees, daily movements, monthly payroll, loans and statements — works offline, your data stays on your device',
'إصدار':'Version','الرئيسية':'Home','الموظفون':'Employees','الحركات اليومية':'Daily Movements','الرواتب الشهرية':'Monthly Payroll',
'السلف':'Loans','تقارير':'Reports','كشف حساب':'Statement','كشف الحساب':'Statement','تصدير إكسيل':'Export Excel','الإعدادات':'Settings',
'رواتب سنة':'Payroll of','إجمالي سنة':'Total of','إجمالي السنة':'Year total','إجمالي الموظفين':'Total employees','مداوم':'Present','مسافر':'Traveling',
'المداومون':'Present employees','المسافرون':'Traveling employees','المداومين':'present employees','المسافرين':'traveling employees',
'لا يوجد موظفون':'No employees','اضغط لعرض أسماء':'Click to show names of','لا توجد رواتب بعد':'No payroll yet',
'رسم بياني دائري لإجمالي رواتب شهور السنة':'Pie chart of monthly payroll totals','السنة':'Year','الشهر':'Month','رواتب':'Payroll',
'يناير':'January','فبراير':'February','مارس':'March','أبريل':'April','مايو':'May','يونيو':'June','يوليو':'July','أغسطس':'August','سبتمبر':'September','أكتوبر':'October','نوفمبر':'November','ديسمبر':'December',
'ابحث بالاسم أو رقم الكشف':'Search by name or statement no.','ابحث باسم الموظف':'Search by employee name','ابحث بالاسم':'Search by name','ابحث في القيم ثم اضغط تطبيق':'Search values then press Apply','ابحث في القيم':'Search values','اتطبق الفلتر ✓':'Filter applied ✓','اتطبق الفلتر: لا توجد قيم معلّمة':'Filter applied: no values ticked',
'كل الأقسام':'All departments','موظف جديد':'New employee','اسم الموظف':'Employee name','القسم':'Department','الوظيفة':'Job','نوع الأجر':'Pay type',
'الراتب الثابت':'Fixed salary','قطعة':'Piece','البنك':'Bank','التأمين':'Insurance','تعديل':'Edit','حذف':'Delete','حفظ':'Save','إلغاء':'Cancel','إغلاق':'Close',
'تعديل موظف':'Edit employee','إضافة الموظف':'Add employee','نوع الأجر (ثابت / قطعة / ثابت + عموله)':'Pay type (fixed / piece / fixed + commission)',
'ثابت + عموله':'Fixed + commission','ثابت':'Fixed','الراتب والعمولة وعمولة الموديل والبنك والتأمين تتعدل من الرواتب الشهرية في الشهر المطلوب، وتسري عليه وعلى اللي بعده بس.':'Salary, commission, model commission, bank and insurance are edited from Monthly Payroll in the required month, applying from that month onward only.',
'حذف الموظف':'Delete employee','آخر شهر داوم فيه':'Last month worked','تعديل آخر شهر':'Edit last month','إرجاعه للعمل':'Restore to work','حذف من بعد الشهر ده':'Remove after this month','هيتمسح الموظف وحركاته اليومية وبيانات رواتبه الشهرية، ومش هينفع التراجع.':'The employee, their daily movements and monthly payroll data will be deleted. This cannot be undone.',
'اضغط لعرض تعديلات الموظف':'Click to show employee edits','تعديلات':'Edits of','لسه ما فيش تعديلات متسجلة على الموظف ده. أي تعديل من دلوقتي هيظهر هنا.':'No edits recorded for this employee yet. Any edit from now on will appear here.',
'الراتب الأساسي':'Base salary','العمولة':'Commission','عمولة الموديل':'Model commission','عدد القطع':'Pieces','الموديل':'Model',
'تعليم الموظف مداوماً من':'Marking employee present from','تعليم الموظف مسافراً (إلغاء علامة المداوم) من':'Marking employee traveling (removing present mark) from',
'حركة جديدة':'New movement','التاريخ':'Date','الحركة':'Movement','المبلغ / الأيام':'Amount / days','بيان':'Note','لا توجد حركات مسجلة بعد':'No movements recorded yet',
'تعديل حركة يومية':'Edit daily movement','حركة يومية جديدة':'New daily movement','المبلغ (أو أيام الغياب)':'Amount (or absence days)',
'اختر موظفاً من نتائج البحث بالاسم':'Choose an employee from the name search results','تعديل حركة':'Edit movement','إضافة حركة':'Add movement',
'حذف الحركة؟':'Delete this movement?','حذف حركة':'Delete movement','بمبلغ':'amount','بتاريخ':'on','المبلغ من':'Amount from','، والنوع إلى':', type to','، والتاريخ إلى':', date to',
'أوفر تايم':'Overtime','مكافئات':'Bonuses','إضافات اخري':'Other additions','إضافات أخرى':'Other additions','غياب':'Absence','أيام الغياب':'Absence days','خصم الغياب':'Absence deduction',
'اقامه':'Residence','إقامة':'Residence','سلفه':'Loan','سلفة':'Loan','خصومات اخري':'Other deductions','خصومات أخرى':'Other deductions','خصومات':'Deductions','ما قبله':'Previous balance',
'فلتر':'Filter','مسح كل الفلاتر':'Clear all filters','تحديد الكل':'Select all','إلغاء الكل':'Clear all','لا توجد قيم':'No values','تطبيق':'Apply','مسح الفلتر':'Clear filter',
'إجمالي ما له':'Total due','يخصم':'Deduct','خصم التأمين':'Insurance deduction','باقي ما له':'Remaining due','إجمالي ما عليه':'Total owed','متبقي عليه':'Remaining owed',
'رقم الكشف':'Statement no.','ملاحظات':'Notes','بدون كشف':'No statement','كل الكشوف':'All statements','كشوف رقم':'Statements','كشف رقم':'Statement','كشف':'Statement',
'مجاميع الكشوف':'Statement totals','عدد الموظفين':'Employees','المجموع (باقي ما له + بنك)':'Total (remaining due + bank)','بنك':'Bank','مديونية سفر':'Travel debt',
'رواتب شهر':'Payroll of','لا يوجد موظفون في الفلتر الحالي':'No employees in the current filter','فلتر مداوم / مسافر':'Present / traveling filter','مداوم / مسافر':'Present / traveling',
'ما فيش تغيير يتحفظ':'No change to save','طباعة':'Print','طباعة السلف':'Print loans','طباعة توقيع الموظف':'Print employee signature','توقيع الموظف':'Employee signature','المدفوع':'Paid','السلف — توقيع الموظف':'Loans — employee signature','الإجمالي':'Total','الاسم':'Name','د.ك':'KWD','تجريبي':'Demo','موظف':'employee','شهر':'month',
'السلفة وإجمالي ما له بالشهر':'Loan & total due by month','السلفة وإجمالي ما له':'Loan & total due','السلفة اللي عليه':'Outstanding loan',
'إجمالي السلف':'Total loans','إجمالي المدفوع (يخصم)':'Total paid (deduct)','إجمالي المدفوع':'Total paid','الباقي':'Remaining','عدد السلف':'Loans count','آخر سلفة':'Last loan',
'موظفون أخدوا سلف':'Employees who took loans','اضغط لعرض تفاصيل سلف الموظف':'Click to show employee loan details',
'لا يوجد موظفون أخدوا سلف في الفلتر الحالي':'No employees with loans in the current filter','لا يوجد موظفون عليهم سلفة في الشهر ده':'No employees with an outstanding loan this month',
'السلف اللي أخدها':'Loans taken','المبلغ':'Amount','لا توجد سلف مسجلة.':'No loans recorded.','المدفوع (يخصم) بالشهور':'Paid (deduct) by month','لسه ما اتدفعش حاجة.':'Nothing paid yet.','سلف':'loans',
'تحديد شهور كشف الحساب':'Set statement months','حذف الشهر من كشف الحساب':'Remove month from statement','إضافة شهر':'Add month','إضافة الشهر':'Add the month',
'من شهر':'From month','إلى شهر':'To month','تطبيق الفترة':'Apply period','الشهر ده موجود أصلاً':'This month already exists','لازم يفضل شهر واحد على الأقل':'At least one month must remain',
'شهر البداية بعد شهر النهاية':'Start month is after end month','الفترة كبيرة قوي، أقصى حاجة':'Period too long, maximum',
'التحديد ده لكشف الحساب بس. الرواتب الشهرية أوتوماتيك: أول ما الشهر يبدأ بيتحسب على طول من غير ما تحدده.':'This selection is for the statement only. Monthly payroll is automatic: as soon as a month starts it is calculated right away.',
'خانات الطباعة':'Print columns','خانات طباعة كشف الحساب':'Statement print columns','علّم على الخانات اللي عايزها تطلع في الطباعة بس، واختيارك هيتحفظ.':'Tick the columns you want in print only; your choice is saved.',
'اختار خانة واحدة على الأقل للطباعة':'Choose at least one column for printing','كل الشهور':'All months','كل الموظفين':'All employees','لا توجد حركات يومية في الفلتر الحالي':'No daily movements in the current filter',
'تنزيل شيت إكسيل طبق الأصل من ملفك':'Download an Excel sheet identical to your file','تنزيل شيت الإكسيل':'Download Excel sheet',
'نسخة احتياطية من بيانات البرنامج':'Backup of program data','تنزيل نسخة احتياطية':'Download backup','استرجاع نسخة':'Restore backup',
'جارٍ تجهيز الملف':'Preparing the file','تم تنزيل الملف:':'File downloaded:','تم الإلغاء':'Cancelled',
'كود البرمجة الكامل':'Full Source Code','تنزيل كود البرمجة الكامل ZIP':'Download Full Source Code ZIP','جارٍ تجهيز ملف الكود…':'Preparing the code file…','هتلاقيه في مجلد':'You will find it in the','التنزيلات (Downloads)':'Downloads folder',
'في النسخة التجريبية التصدير مقفول، وبيشتغل في برنامج الويندوز ببياناتك الحقيقية.':'Export is locked in the demo; it works in the Windows program with your real data.',
'حدث خطأ:':'An error occurred:','تم الحفظ':'Saved',
'دي نسخة تجريبية ببيانات وهمية. البرنامج الأصلي على الويندوز فيه تصدير إكسيل طبق الأصل من ملفك.':'This is a demo with fake data. The real Windows program contains an identical Excel export.',
'جرّب: ضيف حركة يومية، أو عدّل عدد القطع في الرواتب الشهرية، وهتلاقي الحسابات بتتحدث لوحدها.':'Try: add a daily movement, or edit piece counts in Monthly Payroll, and the calculations update by themselves.',
'اللون':'Color','الخط':'Font','حجم الخط':'Font size','عنوان البرنامج':'Program title','اللغة':'Language','العربية':'Arabic','الإنجليزية':'English',
'اختر لون البرنامج':'Choose the program color','لون مخصص':'Custom color','رجوع للافتراضي':'Reset to default',
'الإعدادات بتتحفظ على الجهاز وتفضل ثابتة.':'Settings are saved on this device and stay fixed.',
'المبالغ لا تكون بالسالب':'Amounts cannot be negative','المبلغ لا يكون بالسالب':'Amount cannot be negative',
'أيام الغياب في الشهر لا تزيد عن 31 يوم':'Absence days in a month cannot exceed 31',
'تاريخ الحركة في المستقبل، متأكد إن التاريخ صح؟':'Movement date is in the future. Is the date correct?',
'اتأكد من التاريخ والمبلغ':'Check the date and amount','الشهر ده بعيد قوي، اتأكد من السنة':'That month is too far away, check the year',
'الاسم ده مسجل لموظف تاني، ولازم كل اسم يبقى مختلف عشان الحسابات وكشف الحساب والإكسيل ما يتلخبطوش':'This name belongs to another employee; every name must be unique so accounts, statements and Excel do not mix up',
'الموظف ده ما عليهوش تأمين أصلاً، فلا يصح خصم تأمين منه':'This employee has no insurance, so no insurance deduction applies',
'خصم التأمين أكبر من مبلغ التأمين نفسه':'Insurance deduction is larger than the insurance amount itself',
'تعذر الحفظ على الجهاز، التعديل لم يُحفظ. نزّل نسخة احتياطية من صفحة تصدير إكسيل.':'Could not save on this device; the change was not saved. Download a backup from Export Excel.',
'الملف ده مش نسخة احتياطية سليمة':'This file is not a valid backup','الملف ده مش نسخة احتياطية من برنامج الرواتب':'This file is not a payroll program backup',
'استرجاع النسخة دي هيستبدل البيانات الحالية كلها. متأكد؟ نزّل نسخة احتياطية من الحالية الأول لو محتاجها.':'Restoring will replace all current data. Are you sure? Download a backup of the current data first if you need it.',
'تعذر قراءة الملف':'Could not read the file','ابحث بالاسم أو القسم أو الوظيفة':'Search by name, department or job',
'ابحث بالاسم أو الحركة أو البيان':'Search by name, movement or note','لا توجد حركات في البحث أو الفلتر الحالي':'No movements in the current search or filter',
'حركة':'movement'
};
const I18N_KEYS=Object.keys(I18N).sort((a,b)=>b.length-a.length);
function tr(s){if(settings().lang!=='en'||!s)return s;let out=String(s);for(const k of I18N_KEYS)if(out.includes(k))out=out.split(k).join(I18N[k]);return out}
let translating=false;
/* الترجمة قابلة للرجوع: بنحفظ النص العربي الأصلي قبل ترجمته، ولما اللغة ترجع عربي بنرجّع الأصل —
   خصوصاً النصوص الثابتة اللي مش بتتعاد كتابتها مع كل صفحة (سطر التعريف وشارة الإصدار في الأعلى). */
const ORIG_TEXT=new WeakMap(),ORIG_ATTR=new WeakMap();
function translateDom(){
  if(translating)return;translating=true;
  const en=settings().lang==='en';
  const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
  const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
  for(const n of nodes){
    if(n.parentElement?.closest('header h1,.name,.pname,[data-notranslate]'))continue;
    const saved=ORIG_TEXT.get(n);
    if(en){
      if(saved&&n.nodeValue===saved.translated)continue;
      const t=tr(n.nodeValue);
      if(t!==n.nodeValue){ORIG_TEXT.set(n,{orig:n.nodeValue,translated:t});n.nodeValue=t}
    }else if(saved&&n.nodeValue===saved.translated){n.nodeValue=saved.orig;ORIG_TEXT.delete(n)}
  }
  document.querySelectorAll('[placeholder],[title]').forEach(el=>{
    let saved=ORIG_ATTR.get(el);
    for(const a of ['placeholder','title']){
      const v=el.getAttribute(a);if(!v)continue;
      const s=saved&&saved[a];
      if(en){
        if(s&&v===s.translated)continue;
        const t=tr(v);
        if(t!==v){saved=saved||{};saved[a]={orig:v,translated:t};ORIG_ATTR.set(el,saved);el.setAttribute(a,t)}
      }else if(s&&v===s.translated){el.setAttribute(a,s.orig);delete saved[a]}
    }
  });
  translating=false;
}
new MutationObserver(()=>{if(settings().lang==='en')translateDom()}).observe(document.documentElement,{childList:true,subtree:true});
function applySettings(){
  const s=settings(),color=s.color||'#0b6b4f',font=s.font||FONTS[0][0],size=s.fontSize||18;
  const root=document.documentElement.style;
  root.setProperty('--brand',color);
  root.setProperty('--font',font);
  root.setProperty('--fs',size+'px');
  /* العنوان الافتراضي بيترجم مع اللغة ويرجع عربي معاها؛ العنوان اللي كتبه المستخدم بنفسه يفضل زي ما هو */
  const title=s.title||(s.lang==='en'?tr(DEFAULT_TITLE):DEFAULT_TITLE);
  const h=document.querySelector('header h1');if(h)h.textContent=title;
  document.title=title;
  document.documentElement.lang=s.lang==='en'?'en':'ar';
  document.documentElement.dir=s.lang==='en'?'ltr':'rtl';
  translateDom();
}
function setSetting(k,v){settings()[k]=v;save();applySettings();renderNav();render()}
function resetSettings(){state.settings={};save();applySettings();renderNav();render()}

/* ---------- نهاية الخدمة والإجازات: تاب مستقل بعيد عن الرواتب ----------
   هيكل الشيت اللي بعته كيرو (بيانات + حركات + موظف واحد) من غير بياناته
   التجريبية، والحساب مصحح على قانون العمل الكويتي في calc.js. */
let eosSel=null, eosSearch='', eosSort='name', eosSortDir=1;
let eosMoveSearch='', eosMoveSort='date', eosMoveSortDir=-1;
function eosData(){ if(!state.endOfService)state.endOfService={records:[],movements:[]}; return state.endOfService; }
function eosAllRows(){const d=eosData();const R=getRules(state);return d.records.map(r=>({r,c:computeEosRecord(r,d.movements,{rules:R,fields:custFields('eos')})}));}
function eosAllMoves(){const d=eosData();return d.movements.map(m=>({...m,name:d.records.find(x=>x.id===m.recordId)?.name||'—'}));}
const EOS_SORTS=[['name','الاسم'],['totalEntitlements','إجمالي مستحقاته'],['remainingTotal','باقي مستحقاته'],['eosDue','نهاية خدمة مستحق'],['eosTotal','إجمالي نهاية الخدمة'],['leaveDue','رصيد إجازات مستحق'],['salary','آخر راتب شامل'],['hireDate','تاريخ التعيين']];
function eosVisibleRows(){
  const q=normAr(eosSearch);
  const rows=eosAllRows().filter(x=>passColFilters('eos',x)
    &&(!q||normAr(x.r.name).includes(q)||String(x.r.civilId||'').includes(eosSearch.trim())));
  const k=eosSort;
  return rows.sort((a,b)=>{
    const va=k==='name'?a.r.name:k==='hireDate'?(a.r.hireDate||'9999'):a.c[k];
    const vb=k==='name'?b.r.name:k==='hireDate'?(b.r.hireDate||'9999'):b.c[k];
    const cmp=(typeof va==='number'&&typeof vb==='number')?va-vb:String(va).localeCompare(String(vb),'ar');
    return cmp*eosSortDir||String(a.r.name).localeCompare(String(b.r.name),'ar');});}
function eosMoveVisible(){
  const q=normAr(eosMoveSearch);
  const list=eosAllMoves().filter(m=>passColFilters('eosMoves',m)
    &&(!q||normAr(m.name).includes(q)||normAr(m.type).includes(q)||String(m.date||'').includes(eosMoveSearch.trim())||String(m.amount).includes(eosMoveSearch.trim())||normAr(m.note||'').includes(q)));
  const k=eosMoveSort;
  return list.sort((a,b)=>{
    const cmp=k==='amount'?(+a.amount||0)-(+b.amount||0):String(a[k]||'').localeCompare(String(b[k]||''),'ar');
    return cmp*eosMoveSortDir||String(b.date||'').localeCompare(String(a.date||''));});}
function eosCardsHtml(rows){
  const tot=k=>rows.reduce((a,x)=>a+(x.c[k]||0),0);
  return `<div class="card"><div class="t">إجمالي مستحقاته</div><div class="v">${fmt(tot('totalEntitlements'))} د.ك</div></div>
    <div class="card"><div class="t">المدفوع من مستحقاته</div><div class="v red">${fmt(tot('paidTotal'))} د.ك</div></div>
    <div class="card"><div class="t">باقي مستحقاته</div><div class="v green">${fmt(tot('remainingTotal'))} د.ك</div></div>`;}
function eosRowsHtml(rows){
  const typeLabel=t=>t==='resignation'?'استقالة (عقد غير محدد)':t==='estimate'?'لسه شغال — تقدير':'انتهاء/إنهاء';
  const cols=visibleScopeCols('eos',EOS_COLS);
  const cell=(r,c,k)=>k==='name'?`<td class="name" style="cursor:pointer;text-decoration:underline" title="اضغط لعرض بيان الموظف بالتفصيل" onclick="eosStatementPopup(${r.id})">${esc(r.name)}</td>`
    :k==='civilId'?`<td>${esc(r.civilId||'—')}</td>`
    :k==='hireDate'?`<td>${esc(r.hireDate||'—')}</td>`
    :k==='stopDate'?`<td>${esc(r.stopDate||'لسه شغال')}</td>`
    :k==='endType'?`<td>${typeLabel(r.endType)}</td>`
    :k==='remainingTotal'?`<td class="${c.overpaid>0?'neg':''}"><b>${fmt(c.remainingTotal)}</b>${c.overpaid>0?'<br>⚠️ مدفوع أكبر':''}</td>`
    :['eosDue','leaveDue'].includes(k)?`<td><b>${fmt(c[k])}</b></td>`
    :`<td>${fmt(c[k])}</td>`;
  return rows.map(({r,c})=>`<tr style="${r.id===eosSel?'outline:2px solid var(--brand)':''}">
    ${cols.map(([k])=>cell(r,c,k)).join('')}${custFields('eos').map(f=>`<td>${custValCell(f.type==='formula'?(c.custom||{})[f.id]:(r.custom||{})[f.id],f.type)}</td>`).join('')}
    <td class="actcell"><button class="ghost" onclick="eosStatementPopup(${r.id})">🧾 بيان</button>
    <button class="ghost" onclick="eosForm(${r.id})">✏️ تعديل</button>
    <button class="ghost" onclick="eosMoveForm(${r.id})">➕ حركة</button>
    <button class="danger" onclick="delEos(${r.id})">حذف</button></td></tr>`).join('')
    ||`<tr><td colspan="${cols.length+custFields('eos').length+1}">لا يوجد موظفون في البحث أو الفلتر الحالي — امسح البحث أو الفلاتر.</td></tr>`;}
function eosFootHtml(rows){
  const tot=k=>rows.reduce((a,x)=>a+(x.c[k]||0),0);
  const cols=visibleScopeCols('eos',EOS_COLS);
  return `<tr>${cols.map(([k],i)=>i===0?`<td class="name">الإجمالي (${rows.length} موظف)</td>`
    :['civilId','hireDate','stopDate','endType'].includes(k)?'<td></td>'
    :`<td>${fmt(tot(k))}</td>`).join('')}${custFields('eos').map(()=>'<td></td>').join('')}<td></td></tr>`;}
function eosPrintHtml(rows){
  const tot=k=>rows.reduce((a,x)=>a+(x.c[k]||0),0);
  const sel=rows.find(x=>x.r.id===eosSel);
  return `<h2>نهاية الخدمة والإجازات</h2>
  <table class="printtable"><thead><tr><th>الاسم</th><th>إجمالي نهاية الخدمة</th><th>رصيد مدفوع</th><th>نهاية خدمة مستحق</th><th>إجمالي رصيد إجازات</th><th>إجازات مدفوعة</th><th>رصيد إجازات مستحق</th><th>إجمالي مستحقاته</th><th>المدفوع من مستحقاته</th><th class="pcash">باقي مستحقاته</th></tr></thead><tbody>
  ${rows.map(({r,c})=>`<tr><td class="pname">${esc(r.name)}</td><td>${fmt(c.eosTotal)}</td><td>${fmt(c.eosPaid)}</td><td>${fmt(c.eosDue)}</td><td>${fmt(c.leaveTotal)}</td><td>${fmt(c.leavePaid)}</td><td>${fmt(c.leaveDue)}</td><td>${fmt(c.totalEntitlements)}</td><td>${fmt(c.paidTotal)}</td><td class="pcash">${fmt(c.remainingTotal)}</td></tr>`).join('')}
  </tbody><tfoot><tr><td class="pname">الإجمالي</td><td>${fmt(tot('eosTotal'))}</td><td>${fmt(tot('eosPaid'))}</td><td>${fmt(tot('eosDue'))}</td><td>${fmt(tot('leaveTotal'))}</td><td>${fmt(tot('leavePaid'))}</td><td>${fmt(tot('leaveDue'))}</td><td>${fmt(tot('totalEntitlements'))}</td><td>${fmt(tot('paidTotal'))}</td><td class="pcash">${fmt(tot('remainingTotal'))}</td></tr></tfoot></table>
  ${sel?`<h2 style="font-size:22px;margin:18px 0 8px">بيان ${esc(sel.r.name)}</h2><pre style="white-space:pre-wrap;font-family:inherit;line-height:2">${esc(eosStatement(sel.r,sel.c))}</pre>`:''}`;}
function eosMoveRowsHtml(list){
  return list.map(m=>`<tr><td class="name">${esc(m.name)}</td><td>${esc(m.type)}</td><td>${fmt(m.amount)}</td><td>${esc(m.date||'—')}</td><td>${esc(m.note||'')}</td>
    <td class="actcell"><button class="danger" onclick="delEosMove(${m.id})">حذف</button></td></tr>`).join('')
    ||'<tr><td colspan="6">لا توجد حركات مدفوع في البحث أو الفلتر الحالي.</td></tr>';}
function eosMoveFootHtml(list){
  return `<tr><td class="name">الإجمالي (${list.length} حركة)</td><td></td><td>${fmt(list.reduce((a,m)=>a+(+m.amount||0),0))}</td><td colspan="3"></td></tr>`;}
/* تحديث النتائج فقط من غير إعادة رسم خانة البحث، عشان الكتابة ما تفقدش التركيز */
function updateEosRows(){
  const rows=eosVisibleRows();
  const b=$('#eosRows');if(b)b.innerHTML=eosRowsHtml(rows);
  const f=$('#eosFoot');if(f)f.innerHTML=eosFootHtml(rows);
  const c=$('#eosCards');if(c)c.innerHTML=eosCardsHtml(rows);
  const n=$('#eosCount');if(n)n.textContent=rows.length+' موظف';
  const p=$('#eosPrint');if(p)p.innerHTML=eosPrintHtml(rows);}
function updateEosMoveRows(){
  const list=eosMoveVisible();
  const b=$('#eosMoveRows');if(b)b.innerHTML=eosMoveRowsHtml(list);
  const f=$('#eosMoveFoot');if(f)f.innerHTML=eosMoveFootHtml(list);
  const n=$('#eosMoveCount');if(n)n.textContent=list.length+' حركة';}
function pgEos(){
  normalizeState(state);
  const d=eosData();
  const rows=eosVisibleRows();
  const moves=eosMoveVisible();
  if(!eosSel||!d.records.some(r=>r.id===eosSel))eosSel=d.records[0]?.id||null;
  $('#main').innerHTML=`
  <div class="panel"><h2>🏁 نهاية الخدمة والإجازات</h2>
  <p style="margin:0;line-height:1.9">حاجتين بس: نهاية خدمة وإجازة، والسيستم بيحسبهم. سجّل «رصيد مدفوع» لما تدفع من نهاية الخدمة، و«إجازات مدفوعة» لما تدفع من الإجازات، وكل واحدة تتخصم من مكانها. موظفو الرواتب ظاهرين بالأسماء وراتب البنك مقرباً لأقرب 10، وباقي البيانات تملاها من «تعديل». تقدر تبحث بالاسم، وتفلتر أي عمود من زرار ▼ جنب اسمه زي الإكسيل، وترتب الجدول من «ترتيب حسب».</p></div>
  <div class="toolbar">
    <button class="act" onclick="eosForm()">➕ إضافة موظف</button>
    <button class="ghost" onclick="eosMoveForm()">➕ حركة مدفوع</button>
    <button class="ghost" onclick="updateEosRows();payrollPrintPreview()">🖨 طباعة الكشف</button>
    <input type="search" placeholder="🔍 ابحث بالاسم أو الرقم المدني…" aria-label="بحث بالاسم في نهاية الخدمة" style="flex:1 1 240px" value="${esc(eosSearch)}" oninput="eosSearch=this.value;updateEosRows()">
    <label style="display:flex;gap:6px;align-items:center">ترتيب حسب
      <select onchange="eosSort=this.value;updateEosRows()">${EOS_SORTS.map(([k,l])=>`<option value="${k}" ${eosSort===k?'selected':''}>${l}</option>`).join('')}</select></label>
    <button class="ghost" title="عكس اتجاه الترتيب" onclick="eosSortDir*=-1;pgEos()">${eosSortDir>0?'⬆️ تصاعدي':'⬇️ تنازلي'}</button>
    <span id="eosCount">${rows.length} موظف</span>${clearAllBtn('eos')}
  </div>
  <div class="cards" id="eosCards">${eosCardsHtml(rows)}</div>
  <div class="tblwrap"><table><thead><tr>
    ${visibleScopeCols('eos',EOS_COLS).map(([k,l])=>fbtn('eos',k,scopeLabel('eos',k,l))).join('')}${custFields('eos').map(f=>`<th>${esc(f.label)}</th>`).join('')}<th>إجراءات</th>
  </tr></thead><tbody id="eosRows">${eosRowsHtml(rows)}
  </tbody><tfoot id="eosFoot">${eosFootHtml(rows)}</tfoot></table></div>
  <div class="panel"><h2>حركات المدفوع</h2>
  <div class="toolbar">
    <input type="search" placeholder="🔍 ابحث بالموظف أو النوع أو التاريخ أو المبلغ…" aria-label="بحث في حركات المدفوع" style="flex:1 1 260px" value="${esc(eosMoveSearch)}" oninput="eosMoveSearch=this.value;updateEosMoveRows()">
    <label style="display:flex;gap:6px;align-items:center">ترتيب حسب
      <select onchange="eosMoveSort=this.value;updateEosMoveRows()">
        <option value="date" ${eosMoveSort==='date'?'selected':''}>التاريخ</option>
        <option value="amount" ${eosMoveSort==='amount'?'selected':''}>المبلغ</option>
        <option value="name" ${eosMoveSort==='name'?'selected':''}>اسم الموظف</option>
        <option value="type" ${eosMoveSort==='type'?'selected':''}>النوع</option></select></label>
    <button class="ghost" title="عكس اتجاه الترتيب" onclick="eosMoveSortDir*=-1;pgEos()">${eosMoveSortDir>0?'⬆️ تصاعدي':'⬇️ تنازلي'}</button>
    <span id="eosMoveCount">${moves.length} حركة</span>${clearAllBtn('eosMoves')}
  </div>
  <div class="tblwrap" style="min-height:0;max-height:none"><table><thead><tr>${fbtn('eosMoves','name','اسم الموظف')}${fbtn('eosMoves','type','النوع')}${fbtn('eosMoves','amount','المبلغ')}${fbtn('eosMoves','date','التاريخ')}${fbtn('eosMoves','note','ملاحظة')}<th>إجراءات</th></tr></thead>
  <tbody id="eosMoveRows">${eosMoveRowsHtml(moves)}</tbody>
  <tfoot id="eosMoveFoot">${eosMoveFootHtml(moves)}</tfoot></table></div></div>
  <div class="printsheet" id="eosPrint">${eosPrintHtml(rows)}</div>`;
}
/* بيان الموظف: نافذة منبثقة فيها كل الحسبة بالتفصيل، مش تحت الصفحة */
function eosStatementPopup(id){
  const d=eosData();const r=d.records.find(x=>x.id===id);if(!r)return;
  eosSel=id;
  const c=computeEosRecord(r,d.movements,{rules:getRules(state),fields:custFields('eos')});
  const s=c.service;
  const typeLabel=r.endType==='resignation'?'استقالة من عقد غير محدد المدة':r.endType==='estimate'?'لسه شغال — تقدير حتى اليوم':'انتهاء عقد أو إنهاء من الشركة';
  const R=getRules(state);const ratioLabel=(Math.round(c.ratio*10000)/100)+'٪ حسب قواعد صفحة التخصيص';
  const row=(k,v,bold)=>`<div style="display:flex;justify-content:space-between;gap:14px;padding:7px 0;border-bottom:1px solid var(--line)"><span>${k}</span><b style="white-space:nowrap;${bold?'font-size:1.12em':''}">${v}</b></div>`;
  const sec=t=>`<h3 style="margin:18px 0 4px;color:var(--brand)">${t}</h3>`;
  const dlg=$('#dlg');
  dlg.style.width='min(760px,96vw)';
  dlg.innerHTML=`<h2 style="margin:0 0 2px">🧾 بيان ${esc(r.name)}</h2>
  <p style="margin:0;color:#5a7268">${r.civilId?'رقم مدني: '+esc(r.civilId)+' | ':''}${typeLabel}</p>
  ${sec('مدة الخدمة')}
  ${row('تاريخ التعيين',esc(r.hireDate||'— لسه ما اتملاش'))}
  ${row('تاريخ التوقف',esc(r.stopDate||'لسه شغال — الحساب تقدير حتى اليوم'))}
  ${row('مدة الخدمة',`${s.years} سنة و${s.months} شهر و${s.restDays} يوم`,1)}
  ${row('بالأيام والسنين',`${s.days} يوم = ${c.years.toFixed(3)} سنة`)}
  ${sec('الراتب وأجر اليوم')}
  ${row('آخر راتب شامل (أساس المكافأة)',fmt(c.salary)+' د.ك')}
  ${row('أجر اليوم = الراتب ÷ '+R.eosDailyDivisor,fmt(c.salary)+' ÷ '+R.eosDailyDivisor+' = '+fmt(c.daily)+' د.ك',1)}
  ${sec('حساب مكافأة نهاية الخدمة')}
  ${row('أول '+R.eosFirstYears+' سنوات',`${c.firstYears.toFixed(3)} سنة × ${R.eosFirstDays} يوماً = ${c.firstDays.toFixed(1)} يوم`)}
  ${row('حساب أول خمسة',`${c.firstDays.toFixed(1)} يوم × ${fmt(c.daily)} = ${fmt(c.firstAmount)} د.ك`,1)}
  ${c.afterYears>0?row('ما بعد أول '+R.eosFirstYears+' سنوات',`${c.afterYears.toFixed(3)} سنة × ${R.eosAfterDays} يوماً = ${c.afterDays.toFixed(1)} يوم`)+row('حساب ما بعد الخمسة',`${c.afterDays.toFixed(1)} يوم × ${fmt(c.daily)} = ${fmt(c.afterAmount)} د.ك`,1):row('ما بعد أول '+R.eosFirstYears+' سنوات','لا شيء — الخدمة لسه ما عدتش '+R.eosFirstYears+' سنوات')}
  ${row('مجموع أيام المكافأة',`${c.eosDays.toFixed(1)} يوم × ${fmt(c.daily)} = ${fmt(c.eosBeforeCap)} د.ك`)}
  ${row('الحد الأقصى (أجر '+R.eosCapMonths+' شهراً)',fmt(c.salary)+' × '+R.eosCapMonths+' = '+fmt(c.cap)+' د.ك'+(c.capped?' — الحساب عداه فاتحددت بيه':' — الحساب ما عداش الحد'))}
  ${row('المكافأة قبل النسبة',fmt(c.eosGross)+' د.ك')}
  ${row('النسبة المستحقة',ratioLabel)}
  ${row('إجمالي نهاية الخدمة',fmt(c.eosTotal)+' د.ك',1)}
  ${row('رصيد مدفوع (اللي دفعته أول بأول)','− '+fmt(c.eosPaid)+' د.ك')}
  ${row('نهاية خدمة مستحق',fmt(c.eosDue)+' د.ك',1)}
  ${sec('حساب الإجازات')}
  ${row('الإجازة المستحقة بالأيام',`${R.leaveDaysPerYear} يوماً × ${c.years.toFixed(3)} سنة = ${c.leaveAccruedDays.toFixed(1)} يوم`)}
  ${row('إجمالي رصيد إجازات بالفلوس',`${c.leaveAccruedDays.toFixed(1)} يوم × ${fmt(c.daily)} = ${fmt(c.leaveTotal)} د.ك`,1)}
  ${row('إجازات مدفوعة','− '+fmt(c.leavePaid)+' د.ك ('+c.leavePaidDays.toFixed(1)+' يوم)')}
  ${row('رصيد إجازات مستحق',fmt(c.leaveDue)+' د.ك — المتبقي '+c.leaveRemainingDays.toFixed(1)+' يوم',1)}
  ${sec('المجموع النهائي')}
  ${row('إجمالي مستحقاته',fmt(c.eosTotal)+' + '+fmt(c.leaveTotal)+' = '+fmt(c.totalEntitlements)+' د.ك',1)}
  ${row('المدفوع من مستحقاته',fmt(c.eosPaid)+' + '+fmt(c.leavePaid)+' = '+fmt(c.paidTotal)+' د.ك')}
  ${row('باقي مستحقاته',fmt(c.remainingTotal)+' د.ك',1)}
  ${c.overpaid>0?`<p style="color:#c0392b;font-weight:900">⚠️ تنبيه: المدفوع أكبر من إجمالي مستحقاته بـ ${fmt(c.overpaid)} د.ك، راجع القيود.</p>`:''}
  <div style="display:flex;gap:8px;margin-top:18px;flex-wrap:wrap">
  <button class="act" onclick="eosPrintEmployee(${r.id})">🖨 طباعة حساب الموظف وحركاته</button>
  <button class="ghost" onclick="document.querySelector('#dlg').close()">إغلاق</button></div>`;
  dlg.showModal();
}
/* طباعة من المنبثقة: حساب الموظف، ثم كل عملياته، وتحتها شرح الحسبة
   التفصيلي زي المنبثقة — الموظف ده بس، مش الكشف كله */
function eosPrintEmployee(id){
  const d=eosData();const r=d.records.find(x=>x.id===id);if(!r)return;
  eosSel=id;
  const c=computeEosRecord(r,d.movements,{rules:getRules(state),fields:custFields('eos')});
  const moves=d.movements.filter(m=>m.recordId===id).slice()
    .sort((a,b)=>String(a.date||'').localeCompare(String(b.date||'')));
  const sum=t=>moves.filter(m=>m.type===t).reduce((a,m)=>a+(+m.amount||0),0);
  const line=(k,v)=>`<tr><td class="pname">${k}</td><td>${fmt(v)}</td></tr>`;
  const sheet=document.querySelector('#eosPrint');
  if(sheet)sheet.innerHTML=`<h2>حساب نهاية الخدمة والإجازات — ${esc(r.name)}</h2>
  <table class="printtable"><tbody>
  ${line('إجمالي نهاية الخدمة',c.eosTotal)}
  ${line('رصيد مدفوع',c.eosPaid)}
  ${line('نهاية خدمة مستحق',c.eosDue)}
  ${line('إجمالي رصيد إجازات',c.leaveTotal)}
  ${line('إجازات مدفوعة',c.leavePaid)}
  ${line('رصيد إجازات مستحق',c.leaveDue)}
  ${line('إجمالي مستحقاته',c.totalEntitlements)}
  ${line('المدفوع من مستحقاته',c.paidTotal)}
  <tr><td class="pname">باقي مستحقاته</td><td class="pcash">${fmt(c.remainingTotal)}</td></tr>
  </tbody></table>
  <h2 style="font-size:22px;margin:18px 0 8px">كل عمليات ${esc(r.name)} (${moves.length} عملية)</h2>
  <table class="printtable"><thead><tr><th>التاريخ</th><th>النوع</th><th>المبلغ</th><th>ملاحظة</th></tr></thead><tbody>
  ${moves.map(m=>`<tr><td>${esc(m.date||'—')}</td><td class="pname">${esc(m.type)}</td><td>${fmt(m.amount)}</td><td>${esc(m.note||'')}</td></tr>`).join('')
    ||'<tr><td colspan="4">لا توجد عمليات مدفوع لهذا الموظف.</td></tr>'}
  </tbody><tfoot>
  <tr><td class="pname" colspan="2">إجمالي رصيد مدفوع</td><td>${fmt(sum('رصيد مدفوع'))}</td><td></td></tr>
  <tr><td class="pname" colspan="2">إجمالي إجازات مدفوعة</td><td>${fmt(sum('إجازات مدفوعة'))}</td><td></td></tr>
  </tfoot></table>
  <h2 style="font-size:22px;margin:18px 0 8px">شرح الحسبة بالتفصيل</h2>
  <pre style="white-space:pre-wrap;font-family:inherit;line-height:2;font-size:16px">${esc(eosStatement(r,c))}</pre>`;
  document.querySelector('#dlg')?.close();
  payrollPrintPreview();
}
function eosForm(id){
  const d=eosData();const r=d.records.find(x=>x.id===id)||{};
  const dlg=$('#dlg');dlg.style.width='';
  dlg.innerHTML=`<h2>${id?'✏️ تعديل':'➕ إضافة'} موظف — نهاية الخدمة والإجازات</h2>
  <form class="grid" method="dialog" onsubmit="saveEos(event,${id||'null'})">
  <label>اسم الموظف<input name="name" required ${r.empId?'disabled':''} value="${esc(r.name||'')}"></label>
  <label>رقم مدني<input name="civilId" value="${esc(r.civilId||'')}"></label>
  <label>تاريخ التعيين<input name="hireDate" type="date" value="${esc(r.hireDate||'')}"></label>
  <label>تاريخ التوقف (سيبه فاضي لو لسه شغال)<input name="stopDate" type="date" value="${esc(r.stopDate||'')}"></label>
  <label>نوع الانتهاء<select name="endType">
    <option value="termination" ${r.endType==='termination'?'selected':''}>انتهاء عقد أو إنهاء من الشركة</option>
    <option value="resignation" ${r.endType==='resignation'?'selected':''}>استقالة من عقد غير محدد المدة</option>
    <option value="estimate" ${r.endType==='estimate'||!r.endType?'selected':''}>لسه شغال — تقدير</option></select></label>
  <label>آخر راتب شامل (د.ك)${r.empId?' — من البنك مقرباً لأقرب 10':''}<input name="salary" type="number" step="0.001" min="0" ${r.empId?'disabled':'required'} value="${r.salary??''}"></label>
  ${custFields('eos').filter(f=>f.type!=='formula').map(f=>`<label>${esc(f.label)}<input name="cf_${f.id}" type="${f.type==='number'?'number':'text'}" step="any" value="${esc((r.custom||{})[f.id]??'')}"></label>`).join('')}
  <p style="line-height:1.9;margin:0">نهاية الخدمة والإجازة بيتحسبوا تلقائياً من تاريخ التعيين. اللي يتدفع سجّله حركة من زر «حركة».</p>
  <div style="display:flex;gap:8px;align-items:end"><button class="act">حفظ</button>
  <button class="ghost" type="button" onclick="document.querySelector('#dlg').close()">إلغاء</button></div></form>`;
  dlg.showModal();
}
function saveEos(ev,id){
  ev.preventDefault();const f=Object.fromEntries(new FormData(ev.target));
  if(f.stopDate&&f.hireDate&&f.stopDate<f.hireDate){toast('تاريخ التوقف قبل تاريخ التعيين، راجعه');return}
  const d=eosData();
  const old=id?d.records.find(x=>x.id===id):null;
  const rec={name:(f.name||old?.name||'').trim(),civilId:f.civilId.trim(),hireDate:f.hireDate,stopDate:f.stopDate||'',
    endType:f.stopDate?f.endType:'estimate',salary:f.salary!=null?+f.salary||0:(old?.salary||0),
    leaveTakenDays:old?.leaveTakenDays||0,leaveRemainingDays:old?.leaveRemainingDays||0};
  const cfVals={};for(const fld of custFields('eos')){const v=f['cf_'+fld.id];cfVals[fld.id]=fld.type==='number'?(parseFloat(v)||0):String(v||'').trim()}
  if(id){const ex=d.records.find(x=>x.id===id);Object.assign(ex,rec);ex.custom={...(ex.custom||{}),...cfVals};eosSel=id}
  else{rec.id=Math.max(0,...d.records.map(x=>x.id))+1;rec.custom=cfVals;d.records.push(rec);eosSel=rec.id}
  $('#dlg').close();save();pgEos();
}
function delEos(id){
  const d=eosData();const r=d.records.find(x=>x.id===id);
  if(!confirm('حذف '+r.name+' من نهاية الخدمة وحركاته؟ الرواتب مش هتتأثر.'))return;
  if(r.empId){d.deletedEmpIds=d.deletedEmpIds||[];if(!d.deletedEmpIds.includes(r.empId))d.deletedEmpIds.push(r.empId)}
  d.records=d.records.filter(x=>x.id!==id);
  d.movements=d.movements.filter(m=>m.recordId!==id);
  save();pgEos();
}
function eosMoveForm(recordId){
  const d=eosData();
  if(!d.records.length){toast('ضيف موظف في نهاية الخدمة الأول');return}
  const dlg=$('#dlg');dlg.style.width='';
  dlg.innerHTML=`<h2>➕ حركة مدفوع</h2>
  <form class="grid" method="dialog" onsubmit="saveEosMove(event)">
  <label>اسم الموظف<select name="recordId">${d.records.map(r=>`<option value="${r.id}" ${r.id===(recordId||eosSel)?'selected':''}>${esc(r.name)}</option>`).join('')}</select></label>
  <label>النوع<select name="type">${EOS_MOVE_TYPES.map(t=>`<option>${t}</option>`).join('')}</select></label>
  <label>المبلغ (د.ك)<input name="amount" type="number" step="0.5" min="0" required></label>
  <label>التاريخ<input name="date" type="date" value="${new Date().toISOString().slice(0,10)}"></label>
  <label>ملاحظة<input name="note"></label>
  <div style="display:flex;gap:8px;align-items:end"><button class="act">حفظ الحركة</button>
  <button class="ghost" type="button" onclick="document.querySelector('#dlg').close()">إلغاء</button></div></form>
  <p style="line-height:1.9">«رصيد مدفوع» يتخصم من إجمالي نهاية الخدمة، و«إجازات مدفوعة» تتخصم من إجمالي رصيد إجازات.</p>`;
  dlg.showModal();
}
function saveEosMove(ev){
  ev.preventDefault();const f=Object.fromEntries(new FormData(ev.target));
  const d=eosData();
  d.movements.push({id:Date.now(),recordId:+f.recordId,type:f.type,amount:+f.amount||0,date:f.date||'',note:(f.note||'').trim()});
  eosSel=+f.recordId;$('#dlg').close();save();pgEos();
}
function delEosMove(id){
  if(!confirm('حذف الحركة دي؟'))return;
  const d=eosData();d.movements=d.movements.filter(m=>m.id!==id);save();pgEos();
}

/* ---------- التخصيص والحسابات: كيرو يضيف ويعدّل ويشيل بنفسه ----------
   ١) قواعد الحساب (نهاية الخدمة والإجازة ونسب الاستقالة والحدود
      وخصم الغياب): تتعدل في مسودة، و«معاينة الأثر» توري الفرق على
      البيانات الحالية قبل أي تطبيق، والتطبيق ما بيتمش غير بعد معاينة
      نفس الأرقام، واللي قبل آخر تطبيق محفوظ للاسترجاع.
   ٢) خانات إضافية: إضافة/تعديل/حذف (إخفاء قابل للاسترجاع، القيم
      ما تتمسحش) في الموظفين أو الرواتب الشهرية أو نهاية الخدمة،
      والرقمية الشهرية ممكن تتزود أو تتخصم من «إجمالي ما له».
   ٣) خانات الرواتب الشهرية الأصلية: إظهار/إخفاء وتغيير الاسم. */
let custDraft=null, custPreviewKey='', custPreviewHtml='';
const RULE_FIELDS=[
 ['eosDailyDivisor','أجر اليوم في نهاية الخدمة = الراتب ÷','الافتراضي 26'],
 ['eosFirstYears','أول كام سنة بسعر مختلف','الافتراضي 5 سنين'],
 ['eosFirstDays','أيام مكافأة عن كل سنة من أول سنين','الافتراضي 15 يوم'],
 ['eosAfterDays','أيام مكافأة عن كل سنة بعدها','الافتراضي 26 يوم (شهر)'],
 ['eosCapMonths','الحد الأقصى للمكافأة: أجر كام شهر','الافتراضي 18 شهر (سنة ونصف)'],
 ['leaveDaysPerYear','أيام الإجازة عن كل سنة خدمة','الافتراضي 30 يوم'],
 ['eosSalaryRound','تقريب راتب نهاية الخدمة لأقرب','الافتراضي 10، وصفر يعني من غير تقريب'],
 ['absenceDivisor','خصم يوم الغياب = الراتب ÷','الافتراضي 30'],
];
const RESIGN_FIELDS=[
 ['resignT1','استقالة أقل من كام سنة'],['resignR0','نسبتها ٪'],
 ['resignT2','ثم أقل من كام سنة'],['resignR1','نسبتها ٪'],
 ['resignT3','ثم أقل من كام سنة'],['resignR2','نسبتها ٪'],
 ['resignR3','نسبة اللي فوق كده ٪'],
];
const PLACE_LABELS={employee:'صفحة الموظفين',monthly:'الرواتب الشهرية',eos:'نهاية الخدمة والإجازات'};
function custDraftInit(){if(!custDraft)custDraft={...getRules(state)};return custDraft}
function custSetRule(k,v){custDraftInit()[k]=parseFloat(v);custPreviewKey='';custPreviewHtml='';
  const b=$('#custApplyBtn');if(b)b.disabled=true;const pv=$('#custPreview');if(pv)pv.innerHTML='<p class="warn">الأرقام اتغيرت، دوس «معاينة الأثر» الأول قبل التطبيق.</p>'}
function custTotalsFor(st){
  const d=st.endOfService||{records:[],movements:[]};const R=getRules(st);
  const eos=d.records.map(r=>({name:r.name,c:computeEosRecord(r,d.movements,{rules:R})}));
  const rows=computeAll(st)[curMonth]||{};
  const pay=Object.values(rows).filter(r=>!r.traveling);
  const sum=(list,k)=>list.reduce((a,x)=>a+(x[k]||0),0);
  return {eos,
    eosTotal:eos.reduce((a,x)=>a+x.c.totalEntitlements,0),
    eosRemaining:eos.reduce((a,x)=>a+x.c.remainingTotal,0),
    payDue:sum(pay,'totalDue'),payCash:sum(pay,'cash'),payAbsence:sum(pay,'absenceDed')};
}
function custPreview(){
  const draft=sanitizeRules(custDraftInit());
  const clone=JSON.parse(JSON.stringify(state));
  clone.custom=clone.custom||{};clone.custom.rules=draft;
  normalizeState(clone);
  const before=custTotalsFor(state),after=custTotalsFor(clone);
  const diffs=[];
  after.eos.forEach((x,i)=>{const b=before.eos[i];if(b&&Math.abs(x.c.remainingTotal-b.c.remainingTotal)>0.005)
    diffs.push({name:x.name,from:b.c.remainingTotal,to:x.c.remainingTotal})});
  const line=(label,a,b)=>`<tr><td class="name">${label}</td><td>${fmt(a)}</td><td>${fmt(b)}</td><td class="${Math.abs(b-a)>0.005?(b>a?'neg':'green'):''}"><b>${b-a>0?'+':''}${fmt(b-a)}</b></td></tr>`;
  custPreviewHtml=`<div class="ok"><b>معاينة الأثر على بياناتك الحالية — لسه ما اتطبقش حاجة:</b></div>
  <div class="tblwrap" style="min-height:0;max-height:none"><table>
  <thead><tr><th>البند</th><th>دلوقتي</th><th>بعد التطبيق</th><th>الفرق</th></tr></thead><tbody>
  ${line('إجمالي مستحقات نهاية الخدمة والإجازات (كل الموظفين)',before.eosTotal,after.eosTotal)}
  ${line('باقي مستحقات نهاية الخدمة والإجازات (كل الموظفين)',before.eosRemaining,after.eosRemaining)}
  ${line('إجمالي ما له — رواتب '+curMonthObj().label,before.payDue,after.payDue)}
  ${line('باقي ما له — رواتب '+curMonthObj().label,before.payCash,after.payCash)}
  ${line('خصم الغياب — رواتب '+curMonthObj().label,before.payAbsence,after.payAbsence)}
  </tbody></table></div>
  <p style="line-height:1.9">${diffs.length?`هيتأثر <b>${diffs.length}</b> موظف في باقي مستحقاته${diffs.length<=12?': '+diffs.map(d=>`${esc(d.name)} من ${fmt(d.from)} إلى ${fmt(d.to)}`).join('، '):'، وأكبرهم: '+diffs.slice().sort((a,b)=>Math.abs(b.to-b.from)-Math.abs(a.to-a.from)).slice(0,8).map(d=>`${esc(d.name)} من ${fmt(d.from)} إلى ${fmt(d.to)}`).join('، ')}`:'مفيش موظف هيتأثر بالأرقام دي.'}</p>`;
  custPreviewKey=JSON.stringify(draft);
  const pv=$('#custPreview');if(pv)pv.innerHTML=custPreviewHtml;
  const b=$('#custApplyBtn');if(b)b.disabled=false;
}
function custApply(){
  const draft=sanitizeRules(custDraftInit());
  if(custPreviewKey!==JSON.stringify(draft)){toast('عاين الأثر الأول قبل التطبيق');return}
  if(!confirm('تطبيق قواعد الحساب الجديدة على كل البيانات؟ اللي قبلها هيتحفظ وتقدر ترجعه من نفس الصفحة.'))return;
  cust().prevRules=getRules(state);
  cust().rules=draft;
  normalizeState(state);
  custDraft={...draft};custPreviewKey='';custPreviewHtml='';
  save();toast('اتطبقت قواعد الحساب الجديدة ✓');pgCustomize();
}
function custRestorePrev(){
  const prev=cust().prevRules;if(!prev)return;
  if(!confirm('رجوع لقواعد الحساب اللي قبل آخر تطبيق؟'))return;
  cust().prevRules=getRules(state);cust().rules=sanitizeRules(prev);
  normalizeState(state);custDraft={...cust().rules};custPreviewKey='';custPreviewHtml='';
  save();toast('رجعت قواعد الحساب اللي قبلها ✓');pgCustomize();
}
function custResetDefaults(){
  custDraft={...DEFAULT_RULES};custPreviewKey='';custPreviewHtml='';
  pgCustomize();toast('المسودة رجعت لافتراضي قانون العمل — عاين الأثر وبعدين طبّق');
}
function custFieldForm(id){
  const f=id?cust().fields.find(x=>x.id===id):null;
  const dlg=$('#dlg');dlg.style.width='';
  dlg.innerHTML=`<h2>${f?'✏️ تعديل خانة':'➕ خانة جديدة'}</h2>
  <form class="grid" method="dialog" onsubmit="custSaveField(event,'${id||''}')">
  <label>اسم الخانة<input name="label" required maxlength="60" value="${esc(f?.label||'')}" placeholder="مثلاً: بدل انتقال"></label>
  <label>تظهر فين<select name="place" ${f?'disabled':''}>
    ${Object.entries(PLACE_LABELS).map(([k,l])=>`<option value="${k}" ${f&&f.place===k?'selected':''}>${l}</option>`).join('')}</select></label>
  <label>نوعها<select name="type" onchange="document.querySelector('#formulaBox').style.display=this.value==='formula'?'':'none'">
    <option value="number" ${f&&f.type==='number'?'selected':''}>رقم / مبلغ</option>
    <option value="text" ${f&&f.type==='text'?'selected':''}>كلام</option>
    <option value="formula" ${f&&f.type==='formula'?'selected':''}>معادلة زي الإكسيل</option></select></label>
  <label id="formulaBox" style="grid-column:1/-1;${f&&f.type==='formula'?'':'display:none'}">المعادلة
    <input name="formula" dir="ltr" style="text-align:left" placeholder="=salary*10% + 20" value="${esc(f?.formula||'')}" oninput="custFormulaPreview(this)">
    <span id="formulaPreview" style="color:#5a7268;font-size:13px">اكتب المعادلة وهيتعاين ناتجها على أرقام تجريبية قبل الحفظ.</span>
    <span style="color:#5a7268;font-size:12.5px;line-height:1.8">${Object.entries(FORMULA_VARS).map(([place,vars])=>`<b>${PLACE_LABELS[place]}:</b> `+Object.entries(vars).map(([k,l])=>`<code dir="ltr">${k}</code> = ${l}`).join('، ')).join('<br>')}</span></label>
  <label>تأثيرها في الحساب (للرقمية أو المعادلة في الرواتب الشهرية بس)<select name="effect">
    <option value="none" ${f&&f.effect==='none'?'selected':''}>من غير تأثير — للعرض بس</option>
    <option value="add" ${f&&f.effect==='add'?'selected':''}>تتزود على «إجمالي ما له»</option>
    <option value="subtract" ${f&&f.effect==='subtract'?'selected':''}>تتخصم من «إجمالي ما له»</option></select></label>
  <div style="display:flex;gap:8px;align-items:end"><button class="act">حفظ الخانة</button>
  <button class="ghost" type="button" onclick="document.querySelector('#dlg').close()">إلغاء</button></div></form>
  <p style="line-height:1.9">مثال: خانة «بدل انتقال» رقم في الرواتب الشهرية وتتزود على إجمالي ما له، هتظهر عمود في جدول الرواتب تكتب فيه مبلغ كل موظف كل شهر.</p>`;
  dlg.showModal();
}
function custFormulaPreview(inp){
  const sample={salary:260,rate1:2,rate2:3,pieces:40,model:10,overtime:20,bonus:10,otherAdd:5,
    absenceDays:1,absenceDed:9,totalDue:300,residence:10,loan:20,deductions:5,otherDed:5,travelDebt:0,
    prevBalance:15,totalOwed:55,deduct:10,insurance:20,insDed:0,bank:100,cash:190,remaining:45,
    daily:10,years:8,eosTotal:1500,eosPaid:100,eosDue:1400,leaveTotal:2400,leavePaid:200,leaveDue:2200,
    totalEntitlements:3900,paidTotal:300,remainingTotal:3600};
  const res=evalFormula(inp.value,sample);
  const el=document.querySelector('#formulaPreview');
  if(el)el.innerHTML=res.error?`⚠️ <b style="color:#c0392b">${esc(res.error)}</b>`
    :`معاينة على أرقام تجريبية: الناتج = <b>${fmt(res.value)}</b>`;
  return res;
}
function custSaveField(ev,id){
  ev.preventDefault();const d=Object.fromEntries(new FormData(ev.target));
  const label=String(d.label||'').trim();if(!label)return;
  if(cust().fields.some(f=>!f.deleted&&f.id!==id&&f.label===label&&(f.place===(d.place||cust().fields.find(x=>x.id===id)?.place)))){
    alert('في خانة بنفس الاسم في نفس المكان، غيّر الاسم عشان ما تتلخبطش');return}
  const place=d.place||cust().fields.find(x=>x.id===id)?.place;
  if(d.type==='formula'){
    const sample={};for(const k of Object.keys(FORMULA_VARS[place]||{}))sample[k]=100;
    const res=evalFormula(d.formula,sample);
    if(res.error){alert('المعادلة فيها غلطة: '+res.error);return}
  }
  if(id){const f=cust().fields.find(x=>x.id===id);Object.assign(f,{label,type:d.type,formula:d.formula||'',effect:d.type!=='text'?d.effect:'none'});}
  else cust().fields.push({id:'f'+Date.now().toString(36),label,place,type:d.type,formula:d.formula||'',
    effect:place==='monthly'&&d.type!=='text'?d.effect:'none',hidden:false,deleted:false});
  $('#dlg').close();save();toast('اتحفظت الخانة ✓');pgCustomize();
}
function custToggleField(id,prop){
  const f=cust().fields.find(x=>x.id===id);if(!f)return;
  if(prop==='deleted'&&!f.deleted&&!confirm(`حذف خانة «${f.label}»؟ هتختفي من الجداول، وقيمها هتفضل محفوظة وتقدر ترجعها من هنا في أي وقت.`))return;
  f[prop]=!f[prop];save();pgCustomize();
}
function custColToggle(scope,k,show){
  const h=new Set(cust().hiddenCols||[]);const key=scope+':'+k;
  if(show){h.delete(key);if(scope==='payroll')h.delete(k)}else h.add(key);
  cust().hiddenCols=[...h];save();
}
function custColLabel(scope,k,v){
  v=String(v||'').trim();const key=scope+':'+k;
  if(v)cust().colLabels[key]=v;else{delete cust().colLabels[key];if(scope==='payroll')delete cust().colLabels[k]}
  save();toast('اتحفظ اسم الخانة ✓');
}
function custColsSection(scope,title,cols){
  return `<div class="panel"><h2>${title}</h2>
  <p style="line-height:1.9;margin-top:0">شيل علامة أي خانة تخفيها من الجدول، وغيّر اسمها من الخانة اللي جنبها. الحساب نفسه ما بيتأثرش.</p>
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:8px 18px">
  ${cols.map(([k,l])=>`<div style="display:flex;gap:8px;align-items:center">
    <label style="display:flex;gap:6px;align-items:center;flex:0 0 auto;cursor:pointer">
      <input type="checkbox" style="width:20px;height:20px" ${!scopeHidden(scope,k)?'checked':''} onchange="custColToggle('${scope}','${k}',this.checked)"> ${l}</label>
    <input placeholder="اسم جديد (اختياري)" value="${esc(scopeLabel(scope,k,'')===l?'':scopeLabel(scope,k,''))}" onchange="custColLabel('${scope}','${k}',this.value)" style="flex:1;min-width:0">
  </div>`).join('')}
  </div></div>`;
}
function custMoveTypeForm(name){
  const m=name?(cust().moveTypes||[]).find(x=>x.name===name):null;
  const dlg=$('#dlg');dlg.style.width='';
  dlg.innerHTML=`<h2>${m?'✏️ تعديل نوع حركة':'➕ نوع حركة جديد'}</h2>
  <form class="grid" method="dialog" onsubmit="custSaveMoveType(event,'${esc(name||'')}')">
  <label>اسم الحركة<input name="name" required maxlength="60" value="${esc(m?.name||'')}" placeholder="مثلاً: بدل سكن"></label>
  <label>تتحسب فين في الرواتب<select name="bucket">
    <option value="none" ${m&&m.bucket==='none'?'selected':''}>للتسجيل بس — من غير حساب</option>
    ${MOVE_TYPES.map(t=>`<option value="${t}" ${m&&m.bucket===t?'selected':''}>زي «${t}» بالظبط</option>`).join('')}
  </select></label>
  <div style="display:flex;gap:8px;align-items:end"><button class="act">حفظ</button>
  <button class="ghost" type="button" onclick="document.querySelector('#dlg').close()">إلغاء</button></div></form>
  <p style="line-height:1.9">مثال: حركة «بدل سكن» تتحسب زي «إضافات اخري» هتزود إجمالي ما له، وحركة «جزاء» زي «خصومات» هتزود إجمالي ما عليه.</p>`;
  dlg.showModal();
}
function custSaveMoveType(ev,oldName){
  ev.preventDefault();const d=Object.fromEntries(new FormData(ev.target));
  const name=String(d.name||'').trim();if(!name)return;
  if(MOVE_TYPES.includes(name)){alert('الاسم ده نوع حركة أصلي موجود أصلاً');return}
  if((cust().moveTypes||[]).some(m=>!m.deleted&&m.name===name&&m.name!==oldName)){alert('في نوع حركة بنفس الاسم');return}
  if(oldName){
    const m=cust().moveTypes.find(x=>x.name===oldName);
    if(m.name!==name)for(const mv of state.movements)if(mv.type===oldName)mv.type=name;
    Object.assign(m,{name,bucket:d.bucket});
  }else cust().moveTypes.push({name,bucket:d.bucket,deleted:false});
  $('#dlg').close();save();toast('اتحفظ نوع الحركة ✓');pgCustomize();
}
function custDelMoveType(name){
  const m=(cust().moveTypes||[]).find(x=>x.name===name);if(!m)return;
  const used=state.movements.filter(mv=>mv.type===name).length;
  if(!m.deleted&&!confirm(`حذف نوع حركة «${name}»؟ ${used?'في '+used+' حركة مسجلة بيه هتفضل زي ما هي في الحركات، بس النوع مش هيظهر في الاختيارات ولا هيتحسب. ':''}وتقدر ترجعه من هنا.`))return;
  m.deleted=!m.deleted;save();pgCustomize();
}
function pgCustomize(){
  normalizeState(state);
  const draft=custDraftInit();
  const fields=cust().fields;
  const ruleInput=([k,l,hint])=>`<label>${l}<input type="number" step="any" min="0" inputmode="decimal" value="${draft[k]}" onchange="custSetRule('${k}',this.value)"><span style="color:#5a7268;font-size:12.5px">${hint}</span></label>`;
  $('#main').innerHTML=`
  <div class="panel"><h2>🛠️ التخصيص والحسابات</h2>
  <p style="margin:0;line-height:1.9">من هنا تضيف وتعدّل وتشيل بنفسك من غير مصمم: قواعد الحساب، وخانات إضافية، وخانات الرواتب الشهرية. قواعد الحساب ما بتتطبقش غير بعد ما تعاين أثرها على بياناتك، واللي قبل آخر تطبيق محفوظ للرجوع.</p></div>

  <div class="panel"><h2>🧮 قواعد الحساب — نهاية الخدمة والإجازة والاستقالة</h2>
  <form class="grid" onsubmit="event.preventDefault()">${RULE_FIELDS.map(ruleInput).join('')}</form>
  <h3 style="margin:16px 0 8px">نسب الاستقالة من عقد غير محدد المدة</h3>
  <form class="grid" onsubmit="event.preventDefault()">${RESIGN_FIELDS.map(([k,l])=>ruleInput([k,l,'الافتراضي قانون العمل الكويتي'])).join('')}</form>
  <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px">
    <button class="act" type="button" onclick="custPreview()">👁 معاينة الأثر قبل التطبيق</button>
    <button class="act" type="button" id="custApplyBtn" ${custPreviewKey?'':'disabled'} onclick="custApply()">✅ تطبيق القواعد الجديدة</button>
    <button class="ghost" type="button" onclick="custDraft=null;custPreviewKey='';custPreviewHtml='';pgCustomize()">إلغاء التعديل</button>
    <button class="ghost" type="button" onclick="custResetDefaults()">رجوع لافتراضي قانون العمل</button>
    ${cust().prevRules?'<button class="ghost" type="button" onclick="custRestorePrev()">↩ استرجاع اللي قبل آخر تطبيق</button>':''}
  </div>
  <div id="custPreview" style="margin-top:14px">${custPreviewHtml||'<p class="warn">عدّل الأرقام اللي عايزها وبعدين دوس «معاينة الأثر» عشان تشوف الفرق على بياناتك قبل ما تطبق.</p>'}</div></div>

  <div class="panel"><h2>➕ خانات إضافية من عندك</h2>
  <div class="toolbar"><button class="act" onclick="custFieldForm()">➕ خانة جديدة</button></div>
  ${fields.length?`<div class="tblwrap" style="min-height:0;max-height:none"><table>
    <thead><tr><th>اسم الخانة</th><th>تظهر فين</th><th>نوعها</th><th>تأثيرها</th><th>الحالة</th><th>إجراءات</th></tr></thead>
    <tbody>${fields.map(f=>`<tr${f.deleted?' style="opacity:.55"':''}>
      <td class="name">${esc(f.label)}</td><td>${PLACE_LABELS[f.place]}</td>
      <td>${f.type==='formula'?'معادلة: <code dir="ltr">'+esc(f.formula)+'</code>':f.type==='number'?'رقم / مبلغ':'كلام'}</td>
      <td>${f.place==='monthly'&&f.type!=='text'?(f.effect==='add'?'تتزود على إجمالي ما له':f.effect==='subtract'?'تتخصم من إجمالي ما له':'عرض بس'):'عرض بس'}</td>
      <td>${f.deleted?'محذوفة':f.hidden?'مخفية':'ظاهرة'}</td>
      <td class="actcell" style="white-space:nowrap">
        ${f.deleted?`<button class="ghost" onclick="custToggleField('${f.id}','deleted')">↩ استرجاع</button>`
        :`<button class="ghost" onclick="custFieldForm('${f.id}')">تعديل</button>
          <button class="ghost" onclick="custToggleField('${f.id}','hidden')">${f.hidden?'إظهار':'إخفاء'}</button>
          <button class="danger" onclick="custToggleField('${f.id}','deleted')">حذف</button>`}
      </td></tr>`).join('')}</tbody></table></div>`
  :'<p style="line-height:1.9">لسه مفيش خانات إضافية. دوس «خانة جديدة» وضيف اللي ناقصك، زي «بدل انتقال» في الرواتب الشهرية أو «رقم الإقامة» في الموظفين.</p>'}
  </div>

  ${custColsSection('payroll','📋 خانات الرواتب الشهرية — إظهار وإخفاء وتسمية',COLS)}
  ${custColsSection('employees','👥 خانات صفحة الموظفين — إظهار وإخفاء وتسمية',EMP_COLS)}
  ${custColsSection('eos','🏁 خانات نهاية الخدمة والإجازات — إظهار وإخفاء وتسمية',EOS_COLS)}
  ${custColsSection('movements','📅 خانات الحركات اليومية — إظهار وإخفاء وتسمية',MOVE_COLS)}

  <div class="panel"><h2>📅 أنواع الحركات اليومية</h2>
  <p style="line-height:1.9;margin-top:0">الأنواع الأصلية: ${MOVE_TYPES.join('، ')}. وضيف أنواعك انت وحدد كل نوع يتحسب زي إيه في الرواتب، أو للتسجيل بس.</p>
  <div class="toolbar"><button class="act" onclick="custMoveTypeForm()">➕ نوع حركة جديد</button></div>
  ${(cust().moveTypes||[]).length?`<div class="tblwrap" style="min-height:0;max-height:none"><table>
    <thead><tr><th>اسم الحركة</th><th>تتحسب فين</th><th>الحالة</th><th>إجراءات</th></tr></thead>
    <tbody>${cust().moveTypes.map(m=>`<tr${m.deleted?' style="opacity:.55"':''}>
      <td class="name">${esc(m.name)}</td><td>${m.bucket==='none'?'للتسجيل بس':'زي «'+esc(m.bucket)+'»'}</td>
      <td>${m.deleted?'محذوف':'ظاهر'}</td>
      <td class="actcell" style="white-space:nowrap">${m.deleted
        ?`<button class="ghost" onclick="custDelMoveType('${esc(m.name)}')">↩ استرجاع</button>`
        :`<button class="ghost" onclick="custMoveTypeForm('${esc(m.name)}')">تعديل</button>
          <button class="danger" onclick="custDelMoveType('${esc(m.name)}')">حذف</button>`}</td></tr>`).join('')}
    </tbody></table></div>`:'<p style="line-height:1.9">لسه مفيش أنواع حركات من عندك.</p>'}
  </div>

  <div class="panel"><h2>⚙️ إعدادات البرنامج</h2>
  <form class="grid" onsubmit="event.preventDefault()">
  <label>عنوان البرنامج<input value="${esc(settings().title||DEFAULT_TITLE)}" onchange="setSetting('title',this.value.trim())"></label>
  <label>اللغة<select onchange="setSetting('lang',this.value)">
    <option value="ar" ${settings().lang!=='en'?'selected':''}>العربية</option>
    <option value="en" ${settings().lang==='en'?'selected':''}>الإنجليزية (English)</option></select></label>
  <label>الخط<select onchange="setSetting('font',this.value)">
    ${FONTS.map(([v,l])=>`<option value="${esc(v)}" ${(settings().font||FONTS[0][0])===v?'selected':''}>${l}</option>`).join('')}</select></label>
  <label>حجم الخط<select onchange="setSetting('fontSize',+this.value)">
    ${[16,17,18,19,20,22,24].map(n=>`<option value="${n}" ${(settings().fontSize||18)===n?'selected':''}>${n}</option>`).join('')}</select></label>
  <label>لون البرنامج<input type="color" value="${esc(settings().color||'#0b6b4f')}" onchange="setSetting('color',this.value)" style="height:48px;padding:2px;cursor:pointer"></label>
  </form></div>
`;
}


function pgSettings(){
  const s=settings(),color=s.color||'#0b6b4f';
  $('#main').innerHTML=`<div class="panel" style="max-width:640px"><h2>⚙️ الإعدادات</h2>
  <form class="grid" onsubmit="event.preventDefault()">
  <label>عنوان البرنامج<input value="${esc(s.title||DEFAULT_TITLE)}" onchange="setSetting('title',this.value.trim())"></label>
  <label>اللغة<select onchange="setSetting('lang',this.value)">
    <option value="ar" ${s.lang!=='en'?'selected':''}>العربية</option>
    <option value="en" ${s.lang==='en'?'selected':''}>الإنجليزية (English)</option></select></label>
  <label>الخط<select onchange="setSetting('font',this.value)">
    ${FONTS.map(([v,l])=>`<option value="${esc(v)}" ${(s.font||FONTS[0][0])===v?'selected':''}>${l}</option>`).join('')}</select></label>
  <label>حجم الخط<select onchange="setSetting('fontSize',+this.value)">
    ${[16,17,18,19,20,22,24].map(n=>`<option value="${n}" ${(s.fontSize||18)===n?'selected':''}>${n}</option>`).join('')}</select></label>
  </form>
  <p style="margin:16px 0 8px;font-weight:700">اللون — اختر لون البرنامج</p>
  <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center">
    ${COLOR_PRESETS.map(c=>`<button type="button" title="${c}" onclick="setSetting('color','${c}')" style="width:42px;height:42px;border-radius:50%;background:${c};border:${color===c?'4px solid #17352b':'2px solid #c9d8d0'};cursor:pointer"></button>`).join('')}
    <label style="display:flex;align-items:center;gap:6px">لون مخصص <input type="color" value="${esc(color)}" onchange="setSetting('color',this.value)" style="width:52px;height:42px;padding:2px;cursor:pointer"></label>
  </div>
  <p style="color:#5a7268">الإعدادات بتتحفظ على الجهاز وتفضل ثابتة.</p>
  <button class="ghost" onclick="resetSettings()">رجوع للافتراضي</button> <button class="act" onclick="go('customize')">🛠️ التخصيص والحسابات — إضافة وتعديل وحذف خانات وقواعد</button>
  ${PAYROLL_CFG.mode==='demo'?'':`<hr style="border:none;border-top:1px solid var(--line);margin:20px 0">
  <h3 style="margin:0 0 10px">🗄️ حجم قاعدة البيانات وعدّاد العمليات</h3>
  <div id="dbStatsBox">بيقيس…</div>
  <hr style="border:none;border-top:1px solid var(--line);margin:20px 0">
  <h3 style="margin:0 0 10px">💻 كود البرمجة ونسخة البيانات</h3>
  <p style="margin:0 0 10px">«كود البرمجة الكامل» كود برمجي بس من غير أي بيانات، تحطه في أداة برمجة أو تديه لمصمم يطلعلك البرنامج زي ما هو بآخر تحديث. و«نسخة بيانات البرنامج» ملف بياناتك انت للاحتياط والاسترجاع.</p>
  <button class="act" onclick="payrollDownloadSource(this)">⬇️ تنزيل كود البرمجة الكامل ZIP</button>
  <button class="ghost" onclick="backup()">⬇️ تنزيل نسخة بيانات البرنامج (احتياطية)</button>
  <div id="sourceMsg" style="margin-top:12px"></div>`}</div>`;
  if(PAYROLL_CFG.mode!=='demo')payrollDbStats();
}


/* ---------- تقارير: أرقام من نفس جداول الرواتب، كل رقم يوديك لمصدره ---------- */
let repMonth='',repDept='',repKashf='';
function repOpenPayroll(){curMonth=repMonth||curMonth;kashfFilter=repKashf||'';search='';go('payroll')}
function repOpenEmp(id){stmtEmp=id;stmtTab='account';go('statement')}
function repName(r){return `<td class="name" style="cursor:pointer" title="اضغط لفتح كشف حساب الموظف" onclick="repOpenEmp(${r.id})">${esc(r.name)}</td>`}
function pgReports(){
  if(!repMonth||!months().some(m=>m.key===repMonth))repMonth=curMonth;
  const rep=buildReport(state,{month:repMonth,dept:repDept,kashf:repKashf});
  const depts=[...new Set(realEmps().map(e=>String(e.dept||'').trim()).filter(Boolean))].sort();
  const rowsAll=computeAll(state)[repMonth]||{};
  const kashfs=[...new Set(realEmpsIn(repMonth).map(e=>String(rowsAll[e.id]?.kashf||'')).filter(Boolean))]
    .sort((a,b)=>(parseFloat(a)-parseFloat(b))||String(a).localeCompare(String(b)));
  const period=`${rep.monthLabel}${repDept?' — قسم '+esc(repDept):''}${repKashf?(repKashf==='__none'?' — بدون كشف':' — كشف رقم '+esc(repKashf)):''}`;
  const card=(t,v,cls)=>`<div class="card" style="cursor:pointer" title="اضغط لفتح الرواتب الشهرية مصدر الرقم" onclick="repOpenPayroll()"><div class="t">${t}</div><div class="v ${cls||''}">${fmt(v)} د.ك</div></div>`;
  const cmpKeys=[['totalDue','إجمالي ما له'],['deduct','يخصم'],['insDed','خصم التأمين'],['bank','البنك'],['cash','باقي ما له'],['totalOwed','إجمالي ما عليه'],['travelDebt','مديونية سفر']];
  const tbl=(title,head,body,foot)=>`<div class="panel"><h2>${title}</h2><div class="tblwrap"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody>${foot?`<tfoot>${foot}</tfoot>`:''}</table></div></div>`;
  $('#main').innerHTML=`
  <div class="toolbar">
    <select onchange="repMonth=this.value;pgReports()">${months().map(m=>`<option value="${m.key}" ${repMonth===m.key?'selected':''}>${m.label}</option>`).join('')}</select>
    <select onchange="repDept=this.value;pgReports()"><option value="">كل الأقسام</option>${depts.map(d=>`<option value="${esc(d)}" ${repDept===d?'selected':''}>${esc(d)}</option>`).join('')}</select>
    <select onchange="repKashf=this.value;pgReports()"><option value="">كل الكشوف</option>${kashfs.map(k=>`<option value="${esc(k)}" ${repKashf===k?'selected':''}>كشف ${esc(k)}</option>`).join('')}<option value="__none" ${repKashf==='__none'?'selected':''}>بدون كشف</option></select>
    <button class="ghost" onclick="payrollPrintPreview()">🖨 طباعة التقارير</button>
    <button class="act" onclick="exportReports()">📥 تنزيل التقارير إكسيل</button>
  </div>
  <div id="repMsg"></div>
  <div class="panel"><h2>📊 تقارير ${period}</h2>
  <p style="margin:0">الموظفون: <b>${rep.employeeCount}</b> (مداوم ${rep.workingCount} — مسافر ${rep.travelerCount}). الإجماليات بنفس قاعدة الجداول: السلبيات والمسافر ما بيتجمعوش. اضغط أي رقم أو اسم عشان تروح لمصدره.</p></div>
  <div class="cards">
    ${card('إجمالي ما له',rep.totals.totalDue||0)}
    ${card('باقي ما له (كاش)',rep.totals.cash||0)}
    ${card('البنك',rep.totals.bank||0)}
    ${card('يخصم',rep.totals.deduct||0)}
    ${card('خصم التأمين',rep.totals.insDed||0)}
    ${card('إجمالي ما عليه',rep.totals.totalOwed||0,'red')}
    ${card('مديونيات متبقية',rep.debtsTotal,'red')}
    ${card('سلف متبقية',rep.loansTotal,'red')}
  </div>
  ${tbl(`مقارنة ${rep.monthLabel} بـ ${rep.prevLabel}`,'<th>البند</th><th>'+rep.monthLabel+'</th><th>'+rep.prevLabel+'</th><th>الفرق</th>',
    cmpKeys.map(([k,l])=>{const a=rep.totals[k]||0,b=rep.prevTotals?(rep.prevTotals[k]||0):0,d=a-b;
      return `<tr><td class="name" style="cursor:pointer" onclick="repOpenPayroll()">${l}</td><td>${fmt(a)}</td><td>${rep.prevTotals?fmt(b):'—'}</td><td class="${d>0?'neg':''}"><b>${rep.prevTotals?(d>0?'+':'')+fmt(d):'—'}</b></td></tr>`}).join(''))}
  ${tbl(`مديونيات الموظفين المتبقية — حتى آخر ${rep.monthLabel} (الأكبر الأول)`,'<th>الاسم</th><th>القسم</th><th>إجمالي ما عليه</th><th>يخصم</th><th>المتبقي عليه</th>',
    rep.debts.map(r=>`<tr>${repName(r)}<td>${esc(r.dept||'—')}</td><td>${fmt(r.totalOwed)}</td><td>${fmt(r.deduct)}</td><td class="neg"><b>${fmt(r.remaining)}</b></td></tr>`).join('')||'<tr><td colspan="5">لا توجد مديونيات متبقية في الفترة دي</td></tr>',
    `<tr><td class="name">الإجمالي (${rep.debts.length} موظف)</td><td></td><td></td><td></td><td>${fmt(rep.debtsTotal)}</td></tr>`)}
  ${tbl(`السلف المتبقية — حتى آخر ${rep.monthLabel}`,'<th>الاسم</th><th>القسم</th><th>إجمالي السلف</th><th>المدفوع (يخصم)</th><th>المتبقي</th>',
    rep.loans.map(r=>`<tr>${repName(r)}<td>${esc(r.dept||'—')}</td><td>${fmt(r.taken)}</td><td>${fmt(r.paid)}</td><td class="neg"><b>${fmt(r.remaining)}</b></td></tr>`).join('')||'<tr><td colspan="5">لا توجد سلف متبقية في الفترة دي</td></tr>',
    `<tr><td class="name">الإجمالي (${rep.loans.length} موظف)</td><td></td><td></td><td></td><td>${fmt(rep.loansTotal)}</td></tr>`)}
  ${tbl(`المسافرون ومديونية السفر — ${rep.monthLabel}`,'<th>الاسم</th><th>القسم</th><th>مسافر منذ</th><th>المديونية تُحسب من</th><th>مديونية الشهر</th><th>إجمالي مديونية السفر</th><th>المتبقي عليه</th>',
    rep.travelers.map(r=>`<tr>${repName(r)}<td>${esc(r.dept||'—')}</td><td>${r.since?makeMonth(r.since).label:'—'}</td><td>${r.debtFrom?makeMonth(r.debtFrom).label:'لسه ما اتحددش'}</td><td>${fmt(r.monthDebt)}</td><td><b>${fmt(r.totalTravelDebt)}</b></td><td class="neg">${fmt(r.remaining)}</td></tr>`).join('')||'<tr><td colspan="7">لا يوجد مسافرون في الفترة دي</td></tr>',
    `<tr><td class="name">الإجمالي (${rep.travelers.length} مسافر)</td><td></td><td></td><td></td><td>${fmt(rep.travelDebtMonthTotal)}</td><td>${fmt(rep.travelers.reduce((a,r)=>a+r.totalTravelDebt,0))}</td><td></td></tr>`)}
  ${tbl(`أعلى الرواتب (إجمالي ما له) — ${rep.monthLabel}`,'<th>الاسم</th><th>القسم</th><th>إجمالي ما له</th><th>بنك</th><th>باقي ما له</th>',
    rep.topDue.map(r=>`<tr>${repName(r)}<td>${esc(r.dept||'—')}</td><td><b>${fmt(r.totalDue)}</b></td><td>${fmt(r.bank)}</td><td>${fmt(r.cash)}</td></tr>`).join('')||'<tr><td colspan="5">لا توجد رواتب في الفترة دي</td></tr>')}
  ${tbl(`أعلى الخصومات — ${rep.monthLabel}`,'<th>الاسم</th><th>القسم</th><th>إقامة</th><th>سلفة</th><th>خصومات</th><th>خصومات أخرى</th><th>مديونية سفر</th><th>الإجمالي</th>',
    rep.topDed.map(r=>`<tr>${repName(r)}<td>${esc(r.dept||'—')}</td><td>${fmt(r.residence)}</td><td>${fmt(r.loan)}</td><td>${fmt(r.ded)}</td><td>${fmt(r.otherDed)}</td><td>${fmt(r.travelDebt)}</td><td class="neg"><b>${fmt(r.deductions)}</b></td></tr>`).join('')||'<tr><td colspan="8">لا توجد خصومات في الفترة دي</td></tr>')}
  <div class="printsheet">${reportsPrint(rep,period)}</div>`;
}
function reportsPrint(rep,period){
  const t=rep.totals;
  const sec=(title,head,body)=>`<h2 style="font-size:22px;margin:18px 0 8px">${title}</h2><table class="printtable"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
  return `<h2>تقارير الرواتب — ${period}</h2>
  ${sec('إجماليات الشهر','<th>إجمالي ما له</th><th>يخصم</th><th>خصم التأمين</th><th>البنك</th><th class="pcash">باقي ما له</th><th>إجمالي ما عليه</th>',
    `<tr><td>${fmt(t.totalDue||0)}</td><td>${fmt(t.deduct||0)}</td><td>${fmt(t.insDed||0)}</td><td>${fmt(t.bank||0)}</td><td class="pcash">${fmt(t.cash||0)}</td><td>${fmt(t.totalOwed||0)}</td></tr>`)}
  ${sec('مديونيات متبقية','<th>الاسم</th><th>المتبقي عليه</th>',
    rep.debts.map(r=>`<tr><td class="pname">${esc(r.name)}</td><td>${fmt(r.remaining)}</td></tr>`).join('')||'<tr><td colspan="2">لا توجد</td></tr>')}
  ${sec('سلف متبقية','<th>الاسم</th><th>المتبقي</th>',
    rep.loans.map(r=>`<tr><td class="pname">${esc(r.name)}</td><td>${fmt(r.remaining)}</td></tr>`).join('')||'<tr><td colspan="2">لا توجد</td></tr>')}
  ${sec('المسافرون ومديونية السفر','<th>الاسم</th><th>مسافر منذ</th><th>إجمالي مديونية السفر</th>',
    rep.travelers.map(r=>`<tr><td class="pname">${esc(r.name)}</td><td>${r.since?makeMonth(r.since).label:'—'}</td><td>${fmt(r.totalTravelDebt)}</td></tr>`).join('')||'<tr><td colspan="3">لا يوجد مسافرون</td></tr>')}`;
}
async function exportReports(){
  const msg=$('#repMsg');
  if(PAYROLL_CFG.mode==='demo'){msg.innerHTML='<div class="warn">في النسخة التجريبية تنزيل الإكسيل مقفول عشان البيانات وهمية، وبيشتغل في الموقع والبرامج ببياناتك الحقيقية.</div>';return}
  msg.textContent='جارٍ تجهيز ملف التقارير…';
  const opts={month:repMonth,dept:repDept,kashf:repKashf};
  try{
    if(window.payrollAPI&&payrollAPI.exportReports){
      const r=await payrollAPI.exportReports(state,opts);
      msg.innerHTML=r?`<div class="ok">تم تنزيل الملف في:<br><b dir="ltr">${esc(r)}</b></div>`:'تم الإلغاء';
      if(r)payrollReportExcel();return;
    }
    const headers={'content-type':'application/json',...payrollAuthHeaders()};
    if(!headers.Authorization){const t=localStorage.getItem('payroll-sync-token');if(t)headers.Authorization='Bearer '+t}
    const r=await fetch(PAYROLL_API+'/api/export',{method:'POST',headers,body:JSON.stringify({report:opts})});
    if(!r.ok){let e='تعذر التنزيل';try{e=(await r.json()).error||e}catch(_){}throw new Error(e)}
    const blob=await r.blob();
    const name='تقارير-الرواتب-'+repMonth+'.xlsx';
    if(window.AndroidNative&&AndroidNative.saveDownload){
      const b64=await new Promise((res,rej)=>{const fr=new FileReader();fr.onload=()=>res(String(fr.result).split(',')[1]);fr.onerror=rej;fr.readAsDataURL(blob)});
      AndroidNative.saveDownload(b64,name);
    }else{
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
    }
    msg.innerHTML=`<div class="ok">تم تنزيل الملف: <b>${esc(name)}</b><br>هتلاقيه في مجلد <b>التنزيلات (Downloads)</b>.</div>`;
    payrollReportExcel();
  }catch(e){msg.innerHTML=`<div class="err">ملف التقارير ما نزلش: ${esc(e.message==='Failed to fetch'?'مفيش اتصال بالموقع — اتأكد من النت وحاول تاني':e.message)}</div>`}
}

/* ---------- تصدير إكسيل ---------- */
function pgExport(){
  $('#main').innerHTML=`<div class="panel"><h2>📥 تنزيل شيت إكسيل طبق الأصل من ملفك</h2>
  <p>ينزّل نفس ملفك بنفس الصفحات والتنسيق والمعادلات: الرئيسية، بيانات الموظفين، الحركات اليومية، الشهور الأوتوماتيك (${months()[0].label} إلى ${months()[months().length-1].label}، وملف الإكسيل بياخد آخر 13 شهر)، وكشف حساب — محدّثاً ببيانات البرنامج الحالية، ومع إصلاح الأخطاء الصامتة التي كانت تمنع الحركات اليومية من الوصول للشهور.</p>
  <button class="act" onclick="doExport()">تنزيل شيت الإكسيل</button>
  <div id="expMsg" style="margin-top:12px"></div></div>
  ${PAYROLL_CFG.mode==='fixed'&&window.payrollAPI&&payrollAPI.exportDailyExcel?`<div class="panel"><h2>📥 الإكسيل اليومي الأوتوماتيك</h2>
  <p>مرة واحدة كل يوم، بعد المزامنة، بينزل شيت «الرواتب-تاريخ اليوم.xlsx» لوحده في المجلد اللي تختاره على الجهاز ده.</p>
  <p id="dailyInfo">بيحمّل…</p>
  <button class="ghost" onclick="payrollChooseDailyFolder()">📁 اختيار مجلد الإكسيل اليومي</button>
  <button class="act" onclick="payrollDailyExcel(true)">تنزيل إكسيل النهاردة دلوقتي</button>
  <div id="dailyMsg" style="margin-top:12px"></div></div>`:''}
  <div class="panel"><h2>نسخة بيانات البرنامج (احتياطية)</h2>
  <button class="ghost" onclick="backup()">⬇️ تنزيل نسخة بيانات البرنامج</button>
  <label class="ghost" style="display:inline-block">استرجاع نسخة بيانات البرنامج <input type="file" accept=".json" style="display:none" onchange="restore(this)"></label></div>`;
  payrollDailyInfoFill();
}
async function doExport(){
  const msg=$('#expMsg');
  if(PAYROLL_CFG.mode==='demo'){msg.innerHTML='<div class="warn">في النسخة التجريبية تنزيل الإكسيل مقفول عشان البيانات وهمية، وبيشتغل في الموقع وبرامج الويندوز والموبايل والفلاشة ببياناتك الحقيقية.</div>';return}
  msg.textContent='جارٍ تجهيز الملف…';
  try{
    if(PAYROLL_CFG.mode==='fixed'&&localStorage.getItem('payroll-local-dirty')==='1'){msg.textContent='بيرفع تعديلات الجهاز للموقع الأول…';await payrollPushNow();if(localStorage.getItem('payroll-local-dirty')==='1')throw new Error('تعديلات الجهاز لسه ما وصلتش الموقع — اتأكد من النت ورمز المزامنة وحاول تاني');msg.textContent='جارٍ تجهيز الملف…'}
    if(window.payrollAPI){const r=await window.payrollAPI.exportExcel(state,stmtEmp);msg.innerHTML=r?`<div class="ok">تم تنزيل الملف في:<br><b dir="ltr">${esc(r)}</b></div>`:'تم الإلغاء';if(r)payrollReportExcel();return}
    const headers={'content-type':'application/json',...payrollAuthHeaders()};
    if(!headers.Authorization){const t=localStorage.getItem('payroll-sync-token');if(t)headers.Authorization='Bearer '+t}
    const r=await fetch(PAYROLL_API+'/api/export',{method:'POST',headers,body:JSON.stringify({stmtEmp})});
    if(!r.ok){let e='تعذر التنزيل';try{e=(await r.json()).error||e}catch(_){}throw new Error(e)}
    const blob=await r.blob();
    const name='الرواتب-'+new Date().toISOString().slice(0,10)+'.xlsx';
    if(window.AndroidNative&&AndroidNative.saveDownload){
      const b64=await new Promise((res,rej)=>{const fr=new FileReader();fr.onload=()=>res(String(fr.result).split(',')[1]);fr.onerror=rej;fr.readAsDataURL(blob)});
      AndroidNative.saveDownload(b64,name);
      msg.innerHTML=`<div class="ok">تم تنزيل الملف: <b>${esc(name)}</b><br>هتلاقيه في مجلد <b>التنزيلات (Downloads)</b> على موبايلك.</div>`;
    }else{
      const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
      msg.innerHTML=`<div class="ok">تم تنزيل الملف: <b>${esc(name)}</b><br>هتلاقيه في مجلد <b>التنزيلات (Downloads)</b>.</div>`;
    }
    payrollReportExcel();
  }catch(e){msg.innerHTML=`<div class="err">الإكسيل ما نزلش: ${esc(e.message==='Failed to fetch'?'مفيش اتصال بالموقع — اتأكد من النت وحاول تاني':e.message)}</div>`}
}
function backup(){
  const name='نسخة-بيانات-البرنامج-'+new Date().toISOString().slice(0,10)+'.json';
  if(window.AndroidNative&&AndroidNative.exportDataNamed){AndroidNative.exportDataNamed(JSON.stringify(state),name);toast('نزلت نسخة بيانات البرنامج في التنزيلات: '+name);return}
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(state)],{type:'application/json'}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);toast('نزلت نسخة بيانات البرنامج في التنزيلات: '+name)}
function restore(inp){const f=inp.files[0];if(!f)return;f.text().then(t=>{
  let data;try{data=JSON.parse(t)}catch(e){alert(tr('الملف ده مش نسخة احتياطية سليمة'));return}
  if(!data||!Array.isArray(data.employees)||!Array.isArray(data.movements)||typeof data.monthly!=='object'||!data.monthly){
    alert(tr('الملف ده مش نسخة احتياطية من برنامج الرواتب'));return}
  if(!confirm(tr('استرجاع النسخة دي هيستبدل البيانات الحالية كلها. متأكد؟ نزّل نسخة احتياطية من الحالية الأول لو محتاجها.')))return;
  data.resetEpoch=Math.max(Number(state?.resetEpoch||0),Number(data.resetEpoch||0));state=normalizeState(data);curMonth=state.months.includes(currentYm())?currentYm():state.months[state.months.length-1];stmtEmp=realEmps()[0]?.id;
  applySettings();save();renderNav();render();
}).catch(()=>alert(tr('تعذر قراءة الملف')));inp.value=''}

/* ===== معاينة الطباعة داخل البرنامج =====
   نافذة طباعة الويندوز في برنامج سطح المكتب لا تعرض معاينة أصلاً
   («This app doesn't support print preview»)، فالمعاينة هنا بالعربية
   داخل البرنامج نفسه: تشوف اللي هيتطبع بالحرف، وبعدين «طباعة الآن»
   تولّد PDF وتفتحه للطباعة منه، أو «حفظ PDF» تحفظه في التنزيلات. */
const PRINT_CSS=`
*{box-sizing:border-box}body{margin:0;background:#fff;color:#000;font-family:'Segoe UI',Tahoma,Arial,sans-serif}
.printsheet{display:block;color:#000;padding:6mm}
.printsheet h2{text-align:center;color:#000;margin:0 0 12px;font-size:28px;font-weight:900;line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.printkashf{text-align:center;font-size:32px;font-weight:900;color:#000;background:#e3e3e3;border:3px solid #000;border-radius:12px;padding:10px 18px;margin:0 auto 14px;width:fit-content;max-width:100%}
table.printtable{table-layout:fixed;max-width:100%;border-collapse:collapse;font-size:17px;font-weight:900;color:#000;white-space:normal;line-height:1.35;width:100%;word-break:normal;overflow-wrap:normal}
table.printtable th{background:#333;color:#fff;font-size:17px;font-weight:900;border:2px solid #000;padding:9px 6px;text-align:center;word-break:normal;overflow-wrap:normal;line-height:1.3}
table.printtable td{font-weight:900;border:1.8px solid #555;padding:8px 6px;background:#fff;text-align:center;white-space:nowrap;word-break:normal;overflow-wrap:normal}
table.printtable tbody tr:nth-child(even) td{background:#f0f0f0}
table.printtable td.pname{background:#dedede!important;font-weight:900;color:#000;text-align:start;white-space:normal;overflow-wrap:break-word}
table.printtable td.pdue{background:#bdbdbd!important;font-weight:900;color:#000}
table.printtable tfoot td{background:#c9c9c9!important;font-weight:900;font-size:18px;border-top:3px solid #000;white-space:nowrap}
table.printtable tfoot td.pname{background:#b5b5b5!important}
table.printtable tfoot td.pdue{background:#a3a3a3!important}
table.printtable th.pcash{background:#000!important;color:#fff!important}
table.printtable td.pcash{background:#2b2b2b!important;color:#fff!important;font-weight:900;font-size:19px;white-space:nowrap}
table.printtable td.pcash.neg{color:#fff!important;text-decoration:underline;text-underline-offset:4px}
table.printtable tfoot td.pcash{background:#000!important;color:#fff!important;font-size:20px}
table.printtable td.pblank{min-width:120px;height:42px;background:#fff!important}
table.printtable.payrollprint{table-layout:fixed}table.printtable.payrollprint th,table.printtable.payrollprint td{overflow-wrap:normal;word-break:normal}table.printtable.payrollprint td:last-child{white-space:normal;overflow-wrap:break-word}
.neg{color:#000;text-decoration:underline;text-underline-offset:3px}
.printsheet.dense table.printtable{font-size:10.5px}.printsheet.dense table.printtable th{font-size:10.5px;padding:5px 2px}.printsheet.dense table.printtable td{padding:5px 2px}.printsheet.dense table.printtable td.pcash{font-size:11px}.printsheet.dense table.printtable tfoot td{font-size:11px}
thead{display:table-header-group}tfoot{display:table-row-group}tr{break-inside:avoid}
@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}`;
let ppState=null;
function payrollPrintDoc(landscape){
  return `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(ppState.title)}</title><style>${PRINT_CSS}@page{size:A4 ${landscape?'landscape':'portrait'};margin:0}</style></head><body><div class="printsheet ${ppState.cols>12?'dense':''}">${ppState.html}</div></body></html>`;
}
function payrollPrintPreview(){
  const sheet=document.querySelector('.printsheet');
  if(!sheet||!sheet.innerHTML.trim()){toast('ما فيش حاجة جاهزة للطباعة في الصفحة دي');return}
  const cols=Math.max(0,...[...sheet.querySelectorAll('tr')].map(r=>r.cells.length));
  const title=(sheet.querySelector('h2')?.textContent||'طباعة الرواتب').trim();
  ppState={cols,html:sheet.innerHTML,title,landscape:!!sheet.querySelector('.landscape')||cols>=8,returnFocus:document.activeElement,scrollY:window.scrollY};
  document.querySelector('#printPreview')?.remove();
  if(!document.querySelector('#ppStyle')){const st=document.createElement('style');st.id='ppStyle';st.textContent=PRINT_CSS;document.head.appendChild(st)}
  const box=document.createElement('div');box.id='printPreview';
  box.innerHTML=`<div class="pp-head">
    <div class="pp-title">🖨 معاينة الطباعة — ${esc(title)}</div>
    <div class="pp-tools">
      <span id="ppPages"></span>
      <button class="ghost" type="button" onclick="ppOrient(false)">عمودي</button>
      <button class="ghost" type="button" onclick="ppOrient(true)">أفقي</button>
      <button class="act" type="button" onclick="ppPrintNow()">🖨 طباعة الآن</button>
      <button class="ghost" type="button" onclick="ppSavePdf()">💾 حفظ PDF</button>
      <button class="ghost" type="button" onclick="ppClose()">✖ إغلاق المعاينة</button>
    </div>
    <div class="pp-note">دي نفس الصفحة اللي هتتطبع بالحرف، أبيض وأسود. «طباعة الآن» تفتح ملف الطباعة وتطبع منه على طابعتك، و«حفظ PDF» يحفظه في التنزيلات.</div>
  </div>
  <div class="pp-scroll"><div class="pp-page ${ppState.landscape?'land':''}"><div class="printsheet ${ppState.cols>12?'dense':''}">${ppState.html}</div></div></div>`;
  document.body.appendChild(box);
  document.body.style.overflow='hidden';
  ppMeasure();
  box.querySelector('.pp-tools .act')?.focus();
}
function ppMeasure(){
  const page=document.querySelector('#printPreview .pp-page');if(!page||!ppState)return;
  const w=page.clientWidth,h=page.scrollHeight;
  const ratio=ppState.landscape?210/297:297/210;
  const pages=Math.max(1,Math.ceil(h/(w*ratio)-0.02));
  const el=document.querySelector('#ppPages');
  if(el)el.textContent=`عدد الصفحات التقريبي: ${pages} — ${ppState.landscape?'أفقي':'عمودي'} A4`;
}
function ppOrient(land){
  if(!ppState)return;ppState.landscape=land;
  document.querySelector('#printPreview .pp-page')?.classList.toggle('land',land);
  ppMeasure();
}
function ppClose(){
  document.querySelector('#printPreview')?.remove();
  document.body.style.overflow='';
  if(ppState){window.scrollTo(0,ppState.scrollY||0);ppState.returnFocus?.focus?.()}
  ppState=null;
}
async function ppPdf(openIt){
  if(!ppState)return;
  const html=payrollPrintDoc(ppState.landscape);
  if(window.payrollAPI&&payrollAPI.printPdf){
    toast('جارٍ تجهيز ملف الطباعة…');
    try{
      const r=await payrollAPI.printPdf({html,title:ppState.title,landscape:ppState.landscape,open:openIt});
      if(r)toast((openIt?'اتفتح ملف الطباعة، اطبع منه على طابعتك. ':'اتحفظ ملف الطباعة في التنزيلات: ')+r.split(/[\\/]/).pop());
    }catch(e){toast('تعذر تجهيز ملف الطباعة — حاول تاني')}
    return;
  }
  if(window.AndroidNative&&AndroidNative.printHtml){AndroidNative.printHtml(html);return}
  const st=document.createElement('style');st.id='ppPageStyle';
  st.textContent=`@page{size:A4 ${ppState.landscape?'landscape':'portrait'};margin:0}`;
  document.head.appendChild(st);
  ppClose();
  setTimeout(()=>{window.print();setTimeout(()=>st.remove(),1000)},60);
}
function ppPrintNow(){ppPdf(true)}
function ppSavePdf(){ppPdf(false)}
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&document.querySelector('#printPreview'))ppClose();
});

/* ===== التنقل بلوحة المفاتيح في الجداول =====
   الأسهم يمين وشمال تنقل بين الخلايا (بمراعاة اتجاه العربية)،
   وفوق وتحت بين الصفوف، وEnter ينزل للصف اللي تحته، وTab زي ما هو.
   جوه خانة كتابة الأسهم تتحرك في النص، وعند آخر النص تنقل للخلية اللي جنبها. */
function cellFocusEl(cell){
  if(!cell)return null;
  return cell.querySelector('input:not([type=checkbox]),select,textarea,button:not([disabled])')||cell;
}
function focusCell(cell){
  if(!cell)return false;
  document.querySelectorAll('td.cellfocus,th.cellfocus').forEach(c=>c.classList.remove('cellfocus'));
  cell.classList.add('cellfocus');
  if(!cell.hasAttribute('tabindex'))cell.setAttribute('tabindex','-1');
  const el=cellFocusEl(cell);
  el.focus({preventScroll:true});
  cell.scrollIntoView({block:'nearest',inline:'nearest'});
  return true;
}
document.addEventListener('focusin',e=>{
  const cell=e.target.closest?.('#main td,#main th');
  if(!cell)return;
  document.querySelectorAll('td.cellfocus,th.cellfocus').forEach(c=>{if(c!==cell)c.classList.remove('cellfocus')});
  cell.classList.add('cellfocus');
});
document.addEventListener('keydown',e=>{
  if(document.querySelector('#printPreview'))return;
  const cell=e.target.closest?.('#main td,#main th');
  if(!cell)return;
  const rtl=(document.documentElement.dir||'rtl')!=='ltr';
  let dCol=0,dRow=0;
  if(e.key==='ArrowLeft')dCol=rtl?1:-1;
  else if(e.key==='ArrowRight')dCol=rtl?-1:1;
  else if(e.key==='ArrowDown')dRow=1;
  else if(e.key==='ArrowUp')dRow=-1;
  else if(e.key==='Enter'&&e.target.matches('input:not([type=checkbox]),select'))dRow=1;
  else return;
  const t=e.target;
  if((e.key==='ArrowLeft'||e.key==='ArrowRight')&&t.matches('input[type=text],input[type=search],input:not([type]),textarea')){
    const v=t.value||'',a=t.selectionStart,b=t.selectionEnd;
    if(a!==b)return;
    /* اتجاه حركة المؤشر في النص: الشمال ينقص موضعه في النص الإنجليزي/الأرقام ويزيده في العربي، فنخرج عند الحد اللي في اتجاه السهم */
    const atStart=a===0,atEnd=a===v.length;
    const arabic=/[\u0600-\u06FF]/.test(v);
    const towardStart=arabic?(e.key==='ArrowRight'):(e.key==='ArrowLeft');
    if(towardStart?!atStart:!atEnd)return;
  }
  if(e.key==='Enter'&&t.matches('select'))return;
  const row=cell.parentElement,table=cell.closest('table');
  if(!row||!table)return;
  const rows=[...table.querySelectorAll('tr')].filter(r=>r.offsetParent!==null||r.cells.length);
  const ri=rows.indexOf(row),ci=[...row.cells].indexOf(cell);
  let target=null;
  if(dCol){
    let c=ci+dCol;
    while(c>=0&&c<row.cells.length&&!target){
      const cand=row.cells[c];
      if(cand.offsetParent!==null||cand.getClientRects().length)target=cand;else c+=dCol;
    }
  }else if(dRow){
    let r=ri+dRow;
    while(r>=0&&r<rows.length&&!target){
      const cand=rows[r].cells[Math.min(ci,rows[r].cells.length-1)];
      if(cand&&(cand.offsetParent!==null||cand.getClientRects().length))target=cand;else r+=dRow;
    }
  }
  if(target){e.preventDefault();focusCell(target)}
});


init();
