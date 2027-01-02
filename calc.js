// Payroll calculation engine — same rules as the original workbook,
// with the silent faults fixed (daily movements now reach the months).
// Monthly payroll is automatic: every month from the start month up to the
// current month AND the next month is generated, so the user can work on
// next month ahead of time. The user only chooses
// which months show in the employee statement (state.statementMonths).
const MONTH_NAMES = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const LEGACY_KEYS = { DES:'2026-12', JAN:'2027-01', FEB:'2027-02', MAR:'2027-03', APR:'2027-04', MAY:'2027-05', JUN:'2027-06', JUL:'2027-07', AUG:'2027-08', SEP:'2027-09', OCT:'2027-10', NOV:'2027-11', DES27:'2027-12' };
const DEFAULT_START = '2026-12';
const YM_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
function makeMonth(ym){ const [y,m]=String(ym).split('-').map(Number); return { key:ym, label:`${MONTH_NAMES[m-1]} ${y}`, date:`${ym}-01` }; }
const MONTHS = Object.values(LEGACY_KEYS).map(makeMonth);
function ymIndex(ym){ const [y,m]=ym.split('-').map(Number); return y*12+(m-1); }
function ymFromIndex(i){ return `${Math.floor(i/12)}-${String(i%12+1).padStart(2,'0')}`; }
function currentYm(now){ const d=now instanceof Date?now:new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`; }
function nextYm(now){ return ymFromIndex(ymIndex(currentYm(now))+1); }
function validYms(list){ return [...new Set((Array.isArray(list)?list:[]).filter(ym=>YM_RE.test(ym)))].sort(); }
function startYm(state, now){
  const cur=currentYm(now);
  const candidates=[];
  if(state && YM_RE.test(state.startMonth||'')) candidates.push(state.startMonth);
  candidates.push(...validYms(state&&state.months));
  candidates.push(...Object.keys((state&&state.monthly)||{}).filter(ym=>YM_RE.test(ym)));
  for(const mv of (state&&state.movements)||[]){ const ym=String(mv.date||'').slice(0,7); if(YM_RE.test(ym)) candidates.push(ym); }
  const past=candidates.filter(ym=>ym<=cur).sort();
  if(past.length) return past[0];
  return DEFAULT_START<=cur?DEFAULT_START:cur;
}
function monthRange(from,to){ const out=[]; for(let i=ymIndex(from);i<=ymIndex(to);i++) out.push(ymFromIndex(i)); return out; }
// Automatic months for monthly payroll/export: start month .. current month
// AND next month (الشهر اللي احنا فيه واللي بعده), so next month can be
// prepared ahead. Home/statement defaults still stop at the current month.
function autoMonthKeys(state, now){ return monthRange(startYm(state,now), nextYm(now)); }
function monthsOf(state, now){ return autoMonthKeys(state,now).map(makeMonth); }
// Months the user chose for the statement only; defaults to the automatic ones.
function statementMonthKeys(state, now){
  const chosen=validYms(state&&state.statementMonths).filter(ym=>ym>=startYm(state,now));
  return chosen.length?chosen:autoMonthKeys(state,now).filter(ym=>ym<=currentYm(now));
}
function statementMonthsOf(state, now){ return statementMonthKeys(state,now).map(makeMonth); }
// Every month that must be calculated: continuous from the earliest needed
// month to the latest, so carry-forward stays correct even when the
// statement skips a month or includes a future one.
function calcMonthKeys(state, now){
  const keys=[...autoMonthKeys(state,now), ...statementMonthKeys(state,now)].sort();
  const from=keys[0], to=keys[keys.length-1];
  // حماية من سنة مكتوبة غلط تعمل مئات الشهور وتعلّق البرنامج (أقصى مدى 50 سنة)
  if(ymIndex(to)-ymIndex(from)>600) return monthRange(from, ymFromIndex(ymIndex(from)+600));
  return monthRange(from, to);
}
function normalizeState(state, now){
  if(!state||typeof state!=='object') return state;
  // تنضيف البيانات المستوردة/المسترجعة: عناصر فاسدة أو أرقام تعريف
  // مش رقمية كانت ممكن تعلّق الصفحات أو تكسر أزرار التعديل والحذف
  if(!Array.isArray(state.employees))state.employees=[];
  if(!Array.isArray(state.movements))state.movements=[];
  const usedIds=new Set();let nextId=1;
  for(const e of state.employees)if(e&&typeof e==='object'&&isFinite(+e.id))nextId=Math.max(nextId,+e.id+1);
  state.employees=state.employees.filter(e=>e&&typeof e==='object'&&!Array.isArray(e));
  for(const e of state.employees){
    e.id=+e.id;if(!isFinite(e.id)||usedIds.has(e.id))e.id=nextId++;usedIds.add(e.id);
    for(const k of ['name','dept','job','type'])e[k]=String(e[k]??'');
    for(const k of ['salary','rate1','rate2','bank','insurance'])e[k]=isFinite(+e[k])?+e[k]:0;
    if(e.lastMonth&&!/^\d{4}-(0[1-9]|1[0-2])$/.test(e.lastMonth))delete e.lastMonth;
  }
  state.movements=state.movements.filter(m=>m&&typeof m==='object'&&!Array.isArray(m));
  state.movements.forEach((m,i)=>{
    m.id=isFinite(+m.id)?+m.id:Date.now()+i;m.empId=+m.empId;
    m.date=String(m.date||'');m.type=String(m.type||'');m.note=String(m.note||'');
    m.amount=isFinite(+m.amount)?+m.amount:0;
  });
  if(!state.monthly||typeof state.monthly!=='object'||Array.isArray(state.monthly))state.monthly={};
  for(const [oldKey,ym] of Object.entries(LEGACY_KEYS)){
    if(state.monthly[oldKey] && !state.monthly[ym]) state.monthly[ym]=state.monthly[oldKey];
    delete state.monthly[oldKey];
  }
  if(!Array.isArray(state.history)) state.history = [];
  sanitizeCustom(state);const RULES=getRules(state);
  state.startMonth = startYm(state, now);
  state.months = autoMonthKeys(state, now);
  const chosen=validYms(state.statementMonths).filter(ym=>ym>=state.startMonth);
  state.statementMonths = chosen.length?chosen:state.months.filter(ym=>ym<=currentYm(now));
  // نهاية الخدمة والإجازات: قسم مستقل تماماً عن الرواتب، بياناته لوحده
  if(!state.endOfService||typeof state.endOfService!=='object'||Array.isArray(state.endOfService))state.endOfService={records:[],movements:[]};
  const eos=state.endOfService;
  if(!Array.isArray(eos.records))eos.records=[];
  if(!Array.isArray(eos.movements))eos.movements=[];
  eos.records=eos.records.filter(r=>r&&typeof r==='object'&&!Array.isArray(r));
  const eosIds=new Set();let eosNext=1;
  for(const r of eos.records)if(isFinite(+r.id))eosNext=Math.max(eosNext,+r.id+1);
  for(const r of eos.records){
    r.id=+r.id;if(!isFinite(r.id)||eosIds.has(r.id))r.id=eosNext++;eosIds.add(r.id);
    for(const k of ['name','civilId','hireDate','stopDate','endType'])r[k]=String(r[k]??'');
    for(const k of ['salary','leaveTakenDays','leaveRemainingDays'])r[k]=isFinite(+r[k])?Math.max(+r[k],0):0;
    if(!['termination','resignation','estimate'].includes(r.endType))r.endType=r.stopDate?'termination':'estimate';
  }
  // نفس موظفي الرواتب يظهروا هنا تلقائياً بالأسماء، وراتب كل واحد هو
  // مبلغ البنك الحالي مقرباً لأقرب 10 (101 تبقى 100). باقي الحقول
  // (رقم مدني/تعيين/توقف/إجازات) تفضل فارغة يملاها كيرو بعدين،
  // ولا تُخترع أي تواريخ أو أرقام. حذف سجل مرتبط يفضل محذوفاً
  // (deletedEmpIds) وما يرجعش مع كل فتح.
  if(!Array.isArray(eos.deletedEmpIds))eos.deletedEmpIds=[];
  eos.deletedEmpIds=[...new Set(eos.deletedEmpIds.map(Number).filter(isFinite))];
  for(const r of eos.records)r.empId=isFinite(+r.empId)&&+r.empId>0?+r.empId:null;
  const realEmp=e=>!!(e&&(String(e.dept||'').trim()||String(e.job||'').trim()||String(e.type||'').trim()||+e.salary||+e.rate1||+e.rate2||+e.bank||+e.insurance));
  const bankNow=e=>{
    let bank=n(e.bank);
    for(const ym of Object.keys(state.monthly||{}).filter(k=>YM_RE.test(k)&&k<=nextYm(now)).sort()){
      const man=(state.monthly[ym]||{})[e.id];
      if(man&&man.bank!=null)bank=n(man.bank);
    }
    const rt=RULES.eosSalaryRound;return rt>0?Math.round(Math.max(bank,0)/rt)*rt:Math.max(bank,0);
  };
  const liveEmpIds=new Set();
  for(const e of state.employees){
    if(!realEmp(e)||eos.deletedEmpIds.includes(e.id))continue;
    liveEmpIds.add(e.id);
    let rec=eos.records.find(r=>r.empId===e.id)
      ||eos.records.find(r=>!r.empId&&r.name.trim()===String(e.name||'').trim());
    if(!rec){
      rec={id:eosNext++,empId:e.id,name:'',civilId:'',hireDate:'',stopDate:'',endType:'estimate',salary:0,leaveTakenDays:0,leaveRemainingDays:0};
      eos.records.push(rec);
    }
    rec.empId=e.id;rec.name=String(e.name||'');rec.salary=bankNow(e);
  }
  const removedIds=new Set(eos.records.filter(r=>r.empId&&!liveEmpIds.has(r.empId)&&!eos.deletedEmpIds.includes(r.empId)
    &&!state.employees.some(e=>e.id===r.empId)).map(r=>r.id));
  if(removedIds.size){
    eos.records=eos.records.filter(r=>!removedIds.has(r.id));
    eos.movements=eos.movements.filter(m=>!removedIds.has(+m.recordId));
  }
  eos.movements=eos.movements.filter(m=>m&&typeof m==='object'&&!Array.isArray(m));
  eos.movements.forEach((m,i)=>{
    m.id=isFinite(+m.id)?+m.id:Date.now()+i;m.recordId=+m.recordId;
    m.date=String(m.date||'');m.type=String(m.type||'');m.note=String(m.note||'');
    m.amount=isFinite(+m.amount)?Math.max(+m.amount,0):0;
  });
  // تبسيط كيرو (v58): عمليتين بس — «رصيد مدفوع» لنهاية الخدمة و
  // «إجازات مدفوعة» للإجازات. أي حركة قديمة «مبالغ مقدمة» بتتحول
  // لـ«رصيد مدفوع» بنفس مبلغها، و«إجازة مدفوعة» لـ«إجازات مدفوعة»،
  // و«إجازة أخدها (أيام)» وخانات الأيام القديمة بتتحول لمبلغ
  // «إجازات مدفوعة» (أيام × أجر اليوم) عشان مفيش فلوس تضيع.
  const recById=id=>eos.records.find(r=>r.id===+id);
  for(const m of eos.movements){
    if(m.type==='مبالغ مقدمة')m.type='رصيد مدفوع';
    else if(m.type==='إجازة مدفوعة')m.type='إجازات مدفوعة';
    else if(m.type==='إجازة أخدها (أيام)'){
      const r=recById(m.recordId), days=m.amount;
      m.type='إجازات مدفوعة';
      m.amount=Math.round(days*((r?+r.salary||0:0)/RULES.eosDailyDivisor)*1000)/1000;
      m.note=(m.note?m.note+' — ':'')+'كانت إجازة أخدها '+days+' يوم';
    }
  }
  for(const r of eos.records){
    const legacyTaken=Math.max(+r.leaveTakenDays||0,0);
    const legacyRemaining=Math.max(+r.leaveRemainingDays||0,0);
    if(legacyTaken>0||legacyRemaining>0){
      let days=legacyTaken;
      if(legacyRemaining>0){
        const accrued=RULES.leaveDaysPerYear*eosYears(r.hireDate,r.stopDate,now instanceof Date?now:new Date());
        days=Math.max(days,Math.max(accrued-legacyRemaining,0));
      }
      if(days>0)eos.movements.push({id:Date.now()+eos.movements.length,recordId:r.id,
        type:'إجازات مدفوعة',amount:Math.round(days*((+r.salary||0)/RULES.eosDailyDivisor)*1000)/1000,date:'',
        note:'كانت أيام إجازة قديمة '+days+' يوم'});
      r.leaveTakenDays=0;r.leaveRemainingDays=0;
    }
  }
  return state;
}
const MOVE_TYPES = ['أوفر تايم', 'مكافئات', 'إضافات اخري', 'غياب', 'اقامه', 'سلفه', 'خصومات', 'خصومات اخري', 'ما قبله'];
/* ===== قواعد الحساب اللي كيرو يقدر يعدّلها بنفسه من صفحة «التخصيص
   والحسابات» من غير مصمم. الافتراضي هو قانون العمل الكويتي الحالي،
   وأي تعديل بيتحفظ في state.custom.rules وبيتعاين أثره قبل التطبيق. */
const DEFAULT_RULES = {
  absenceDivisor: 30,        // خصم يوم الغياب = الراتب ÷ الرقم ده
  eosDailyDivisor: 26,       // أجر اليوم في نهاية الخدمة = الراتب ÷ الرقم ده
  eosFirstYears: 5,          // أول كام سنة بسعر مختلف
  eosFirstDays: 15,          // أيام مكافأة عن كل سنة من أول سنين
  eosAfterDays: 26,         // أيام مكافأة عن كل سنة بعدها (شهر)
  eosCapMonths: 18,          // الحد الأقصى للمكافأة: أجر كام شهر (سنة ونصف)
  leaveDaysPerYear: 30,      // أيام الإجازة السنوية عن كل سنة خدمة
  eosSalaryRound: 10,        // تقريب راتب نهاية الخدمة لأقرب رقم (0 = من غير تقريب)
  resignT1: 3, resignT2: 5, resignT3: 10,          // حدود سنين الاستقالة
  resignR0: 0, resignR1: 50, resignR2: 66.67, resignR3: 100, // النسب ٪
};
function sanitizeRules(raw){
  const r={...DEFAULT_RULES};const src=(raw&&typeof raw==='object'&&!Array.isArray(raw))?raw:{};
  const num=(k,min,max)=>{const v=parseFloat(src[k]);if(isFinite(v))r[k]=Math.min(max,Math.max(min,v));};
  num('absenceDivisor',1,366);num('eosDailyDivisor',1,366);
  num('eosFirstYears',0,50);num('eosFirstDays',0,366);num('eosAfterDays',0,366);
  num('eosCapMonths',0,120);num('leaveDaysPerYear',0,366);num('eosSalaryRound',0,1000);
  num('resignT1',0,50);num('resignT2',0,50);num('resignT3',0,50);
  num('resignR0',0,100);num('resignR1',0,100);num('resignR2',0,100);num('resignR3',0,100);
  // حدود الاستقالة لازم تبقى طالعة بالترتيب
  r.resignT2=Math.max(r.resignT2,r.resignT1);r.resignT3=Math.max(r.resignT3,r.resignT2);
  return r;
}
function getRules(state){return sanitizeRules(state&&state.custom&&state.custom.rules);}
/* خانات إضافية يضيفها كيرو بنفسه: مكانها موظفين/رواتب شهرية/نهاية
   خدمة، ونوعها رقم أو كلام، والرقمية الشهرية ممكن تتزود أو تتخصم
   من «إجمالي ما له». الحذف إخفاء قابل للاسترجاع والقيم ما تتمسحش. */
function sanitizeCustom(state){
  if(!state.custom||typeof state.custom!=='object'||Array.isArray(state.custom))state.custom={};
  const c=state.custom;
  c.rules=sanitizeRules(c.rules);
  if(c.prevRules)c.prevRules=sanitizeRules(c.prevRules);
  if(!Array.isArray(c.fields))c.fields=[];
  const seen=new Set();
  c.fields=c.fields.filter(f=>f&&typeof f==='object'&&!Array.isArray(f)).map(f=>({
    id:String(f.id||'').replace(/[^a-zA-Z0-9_-]/g,'')||('f'+Math.random().toString(36).slice(2,9)),
    label:String(f.label||'خانة').slice(0,60),
    place:['employee','monthly','eos'].includes(f.place)?f.place:'employee',
    type:['text','formula'].includes(f.type)?f.type:'number',
    formula:String(f.formula||'').slice(0,300),
    effect:['add','subtract'].includes(f.effect)?f.effect:'none',
    hidden:!!f.hidden, deleted:!!f.deleted,
  })).filter(f=>{if(seen.has(f.id))return false;seen.add(f.id);return true});
  if(!c.colLabels||typeof c.colLabels!=='object'||Array.isArray(c.colLabels))c.colLabels={};
  for(const k of Object.keys(c.colLabels))c.colLabels[k]=String(c.colLabels[k]||'').slice(0,60);
  if(!Array.isArray(c.moveTypes))c.moveTypes=[];
  const mtSeen=new Set();
  c.moveTypes=c.moveTypes.filter(m=>m&&typeof m==='object').map(m=>({
    name:String(m.name||'').slice(0,60),
    bucket:MOVE_TYPES.includes(m.bucket)?m.bucket:'none',
    deleted:!!m.deleted,
  })).filter(m=>m.name&&!mtSeen.has(m.name)&&mtSeen.add(m.name));
  if(!Array.isArray(c.hiddenCols))c.hiddenCols=[];
  c.hiddenCols=[...new Set(c.hiddenCols.map(String))];
  return c;
}
/* معادلات يكتبها كيرو بنفسه زي الإكسيل، بتتحسب بمحلل آمن من غير
   تنفيذ أي كود: أرقام ومتغيرات و + - * / ٪ وأقواس و min/max/round/abs.
   أي غلطة في المعادلة ترجع صفر مع رسالة، وما تكسرش أي حساب. */
const FORMULA_VARS={
  monthly:{salary:'الراتب الأساسي',rate1:'العمولة',rate2:'عمولة الموديل',pieces:'عدد القطع',model:'الموديل',overtime:'أوفر تايم',bonus:'مكافئات',otherAdd:'إضافات أخرى',absenceDays:'أيام الغياب',absenceDed:'خصم الغياب',totalDue:'إجمالي ما له قبل الخانات الإضافية',residence:'إقامة',loan:'سلفة',deductions:'خصومات',otherDed:'خصومات أخرى',travelDebt:'مديونية سفر',prevBalance:'ما قبله',totalOwed:'إجمالي ما عليه',deduct:'يخصم',insurance:'التأمين',insDed:'خصم التأمين',bank:'بنك',cash:'باقي ما له قبل الخانات الإضافية',remaining:'متبقي عليه'},
  employee:{salary:'الراتب الثابت',rate1:'قطعة 1',rate2:'قطعة 2',bank:'البنك',insurance:'التأمين'},
  eos:{salary:'آخر راتب شامل',daily:'أجر اليوم',years:'سنين الخدمة',eosTotal:'إجمالي نهاية الخدمة',eosPaid:'رصيد مدفوع',eosDue:'نهاية خدمة مستحق',leaveTotal:'إجمالي رصيد إجازات',leavePaid:'إجازات مدفوعة',leaveDue:'رصيد إجازات مستحق',totalEntitlements:'إجمالي مستحقاته',paidTotal:'المدفوع من مستحقاته',remainingTotal:'باقي مستحقاته'},
};
function evalFormula(expr,vars){
  const src=String(expr||'').trim().replace(/^=/,'');
  if(!src)return{value:0,error:'المعادلة فاضية'};
  const tokens=[];let i=0;
  while(i<src.length){
    const ch=src[i];
    if(/\s/.test(ch)){i++;continue}
    if(/[0-9.]/.test(ch)){let j=i;while(j<src.length&&/[0-9.]/.test(src[j]))j++;
      const v=parseFloat(src.slice(i,j));if(!isFinite(v))return{value:0,error:'رقم مش سليم في المعادلة'};
      tokens.push({t:'num',v});i=j;continue}
    if(/[A-Za-z_]/.test(ch)){let j=i;while(j<src.length&&/[A-Za-z0-9_]/.test(src[j]))j++;
      tokens.push({t:'id',v:src.slice(i,j)});i=j;continue}
    if('+-*/%(),'.includes(ch)){tokens.push({t:ch});i++;continue}
    return{value:0,error:'علامة مش مفهومة في المعادلة: '+ch};
  }
  let pos=0;const peek=()=>tokens[pos];
  function parseExpr(){let v=parseTerm();while(peek()&&(peek().t==='+'||peek().t==='-')){const op=tokens[pos++].t;const r=parseTerm();v=op==='+'?v+r:v-r}return v}
  function parseTerm(){let v=parseFactor();
    // ٪ بعد رقم على طول معناها نسبة زي الإكسيل: 10٪ = 0.1
    while(peek()&&peek().t==='%'){pos++;v=v/100}
    while(peek()&&['*','/'].includes(peek().t)){const op=tokens[pos++].t;let r=parseFactor();
      while(peek()&&peek().t==='%'){pos++;r=r/100}
      if(op==='/'&&r===0)throw new Error('قسمة على صفر');v=op==='*'?v*r:v/r}return v}
  function parseFactor(){
    const tk=tokens[pos++];
    if(!tk)throw new Error('المعادلة ناقصة');
    if(tk.t==='-')return -parseFactor();
    if(tk.t==='+')return parseFactor();
    if(tk.t==='num')return tk.v;
    if(tk.t==='('){const v=parseExpr();if(!tokens[pos]||tokens[pos].t!==')')throw new Error('قوس مش مقفول');pos++;return v}
    if(tk.t==='id'){
      if(peek()&&peek().t==='('){
        if(!['min','max','round','abs'].includes(tk.v))throw new Error('دالة مش معروفة: '+tk.v);
        pos++;const args=[parseExpr()];
        while(peek()&&peek().t===','){pos++;args.push(parseExpr())}
        if(!tokens[pos]||tokens[pos].t!==')')throw new Error('قوس مش مقفول');pos++;
        return tk.v==='min'?Math.min(...args):tk.v==='max'?Math.max(...args):tk.v==='abs'?Math.abs(args[0]):Math.round(args[0]*(10**(args[1]||0)))/(10**(args[1]||0));
      }
      if(!(tk.v in (vars||{})))throw new Error('متغير مش معروف: '+tk.v);
      return n(vars[tk.v]);
    }
    throw new Error('المعادلة مش سليمة');
  }
  try{
    const value=parseExpr();
    if(pos<tokens.length)return{value:0,error:'في زيادة مش مفهومة في آخر المعادلة'};
    if(!isFinite(value))return{value:0,error:'نتيجة المعادلة مش رقم سليم'};
    return{value,error:''};
  }catch(e){return{value:0,error:e.message}}
}
function customFieldsOf(state,place){
  const fields=(state&&state.custom&&Array.isArray(state.custom.fields))?state.custom.fields:[];
  return fields.filter(f=>!f.deleted&&!f.hidden&&(!place||f.place===place));
}
const n = (v) => (typeof v === 'number' && isFinite(v) ? v : parseFloat(v) || 0);

// state: { employees:[], movements:[{id,date,empId,type,amount,note}], startMonth:'YYYY-MM', statementMonths:['YYYY-MM'],
//          monthly:{ 'YYYY-MM':{ empId:{pieces,model,deduct,insDed,notes,salary,rate1,rate2,bank} } } }
let _calcCache = { key: null, result: null };
function computeAll(state) {
  // الحساب بيتطلب كذا مرة في نفس الرسم؛ النتيجة بتتخزن لحد ما البيانات تتغير
  let cacheKey = null;
  try { cacheKey = currentYm() + '|' + JSON.stringify(state); } catch (e) { cacheKey = null; }
  if (cacheKey && _calcCache.key === cacheKey) return _calcCache.result;
  const RULES=getRules(state);
  const monthlyFields=customFieldsOf(state,'monthly');
  const result = {}; // monthKey -> { empId: row }
  let prev = null;
  // فهرس الحركات مرة واحدة: موظف|شهر|نوع -> مجموع، بدل مسح كل الحركات لكل خانة
  const moveIndex = new Map();
  const bucketOf={};for(const mt of (state.custom&&state.custom.moveTypes)||[])if(!mt.deleted)bucketOf[mt.name]=mt.bucket;
  for (const m of state.movements || []) {
    const bucket=bucketOf[m.type]||m.type;
    if(bucket==='none')continue;
    const k = m.empId + '|' + String(m.date || '').slice(0, 7) + '|' + bucket;
    moveIndex.set(k, (moveIndex.get(k) || 0) + n(m.amount));
  }
  for (const month of calcMonthKeys(state).map(makeMonth)) {
    const rows = {};
    for (const emp of state.employees) {
      const man = (state.monthly[month.key] || {})[emp.id] || {};
      const p = prev ? prev[emp.id] : null;
      const salary = man.salary != null ? n(man.salary) : p ? p.salary : n(emp.salary);
      const rate1 = man.rate1 != null ? n(man.rate1) : p ? p.rate1 : n(emp.rate1);
      const rate2 = man.rate2 != null ? n(man.rate2) : p ? p.rate2 : n(emp.rate2);
      const bankGross = man.bank != null ? n(man.bank) : p ? n(p.bankGross ?? p.bank) : n(emp.bank);
      // حقول الشهر بس، ما تترحّلش للشهر اللي بعده: عدد القطع والموديل
      // ويخصم وخصم التأمين ورقم الكشف وملاحظات — كلها من تسجيل الشهر
      // نفسه فقط. اللي بيكمل لقدام هو الأساسيات بس: الراتب والعمولتان
      // والبنك ومبلغ التأمين وعلامة المسافر وبداية مديونية السفر.
      const kashf = man.kashf != null ? String(man.kashf) : '';
      // علامة المسافر: تتعلّم في شهر وتكمل في الشهور اللي بعده لحد ما تتشال يدوياً
      const traveling = man.traveling != null ? !!man.traveling : p ? !!p.traveling : false;
      const pieces = n(man.pieces), model = n(man.model);
      const sum = (type) => moveIndex.get(emp.id + '|' + month.key + '|' + type) || 0;
      const overtime = sum('أوفر تايم'), bonus = sum('مكافئات'), otherAdd = sum('إضافات اخري');
      const absenceDays = sum('غياب');
      const absenceDed = (salary / RULES.absenceDivisor) * absenceDays;
      const customVals={};let customAdd=0,customSub=0;
      for(const f of monthlyFields){
        if(f.type==='formula')continue;
        const v=(man.custom||{})[f.id];
        customVals[f.id]=f.type==='number'?n(v):String(v??'');
        if(f.type==='number'&&f.effect==='add')customAdd+=n(v);
        if(f.type==='number'&&f.effect==='subtract')customSub+=n(v);
      }
      const baseTotalDue = salary + rate1 * pieces + rate2 * model + overtime + bonus + otherAdd - absenceDed;
      // خانات المعادلات: بتتحسب من أرقام الشهر، وتأثيرها يتزود أو يتخصم
      const fvars={salary,rate1,rate2,pieces,model,overtime,bonus,otherAdd,absenceDays,absenceDed,
        totalDue:baseTotalDue,residence:sum('اقامه'),loan:sum('سلفه'),deductions:sum('خصومات'),
        otherDed:sum('خصومات اخري'),prevBalance:(p?p.remaining:0)+sum('ما قبله'),
        deduct:n(man.deduct),bank:bankGross,cash:baseTotalDue-n(man.deduct)-bankGross};
      fvars.totalOwed=fvars.residence+fvars.loan+fvars.deductions+fvars.otherDed+fvars.prevBalance;
      fvars.remaining=fvars.totalOwed-fvars.deduct;fvars.travelDebt=0;fvars.insurance=0;fvars.insDed=n(man.insDed);
      for(const f of monthlyFields){
        if(f.type!=='formula')continue;
        const res=evalFormula(f.formula,fvars);
        customVals[f.id]=res.value;customVals[f.id+'_err']=res.error;
        if(f.effect==='add')customAdd+=res.value;
        if(f.effect==='subtract')customSub+=res.value;
      }
      const totalDue = baseTotalDue + customAdd - customSub;
      const residence = sum('اقامه'), loan = sum('سلفه'), deductions = sum('خصومات'), otherDed = sum('خصومات اخري');
      // «ما قبله» يضاف في الشهر المسجل فيه: في أول شهر هو الرصيد الافتتاحي،
      // ولو اتسجل في شهر بعد كده يضاف على المترحّل بدل ما يتتجاهل بصمت
      const prevBalance = (p ? p.remaining : 0) + sum('ما قبله');
      const deduct = n(man.deduct);           // يخصم
      // التأمين بيتخصم مرة واحدة في السنة: لو اتخصم في شهر، باقي شهور
      // السنة ما يجيش عليه تأمين ولا يتخصم تاني، ويرجع أول السنة اللي بعدها.
      // مبلغ التأمين الأساسي قابل للتعديل في أي شهر ويسري من الشهر ده وطالع.
      const insBase = man.insurance != null ? n(man.insurance) : p ? p.insBase : n(emp.insurance);
      const insYear = month.key.slice(0, 4);
      const insDoneThisYear = !!(p && p.insYear === insYear && p.insDeductedYear);
      const insDed = insDoneThisYear ? 0 : n(man.insDed);   // خصم التامين الفعلي
      const insurance = insDoneThisYear ? 0 : insDed > 0 ? Math.max(insBase - insDed, 0) : insBase;
      const insDeductedYear = insDoneThisYear || insDed > 0;
      // مديونية السفر بند خصم عادي تماماً زي الإقامة والسلفة والخصومات
      // الأخرى: عمودها بعد «خصومات أخرى» مباشرة، كل شهر بشهره بمبلغ
      // بنك شهر السفر نفسه، وبتتجمع في «إجمالي ما عليه» كسائر البنود.
      // لا تجميع لاحق ولا خصم منفصل عند الرجوع؛ المتبقي منها بيكمل في
      // «ما قبله» و«متبقي عليه» زي أي مديونية. الاحتساب يبدأ من شهر
      // البداية المختار عند تسجيل الموظف مسافراً (travelDebtFrom)، ولا
      // تُحسب قبل الشهر المختار ولا لمسافر قديم من غير اختيار.
      const travelDebtFrom = Object.prototype.hasOwnProperty.call(man,'travelDebtFrom')
        ? (YM_RE.test(man.travelDebtFrom||'') ? man.travelDebtFrom : null)
        : (p ? p.travelDebtFrom : null);
      const travelDebt = traveling && travelDebtFrom && month.key >= travelDebtFrom
        ? Math.max(bankGross, 0) : 0;
      const totalOwed = residence + loan + deductions + otherDed + travelDebt + prevBalance;
      const netSalary = totalDue - deduct - insDed;
      const bank = bankGross;
      const cash = netSalary - bankGross; // باقي ما له
      const remaining = totalOwed - deduct; // متبقي عليه
      rows[emp.id] = {
        empId: emp.id, name: emp.name, salary, rate1, rate2, pieces, model,
        overtime, bonus, otherAdd, absenceDays, absenceDed, totalDue,
        residence, loan, deductions, otherDed, prevBalance, totalOwed,
        deduct, insurance, insDed, insBase, insYear, insDeductedYear, bank, bankGross, travelDebtFrom, travelDebt, cash, remaining, kashf, traveling, notes: man.notes || '', custom: customVals, customAdd, customSub,
      };
    }
    result[month.key] = rows;
    prev = rows;
  }
  if (cacheKey) _calcCache = { key: cacheKey, result };
  return result;
}
function monthTotals(rows) {
  const t = {};
  for (const r of Object.values(rows || {})) {
    if (r.traveling) continue; // المسافر ما يتجمعش في المجاميع
    for (const k of Object.keys(r))
      if (typeof r[k] === 'number' && isFinite(r[k]) && r[k] > 0) t[k] = (t[k] || 0) + r[k]; // السالب ما يتجمعش
  }
  return t;
}

/* ===== صفحة التقارير: أرقام من نفس حساب الجداول، بلا أي رقم مخترع.
   الإجماليات بقاعدة monthTotals نفسها: السلبيات والمسافر لا تُجمع.
   القوائم الفردية (مديونيات/سلف/سفر) تعرض كل موظف بمبلغه الفعلي. */
function buildReport(state, opts) {
  opts = opts || {};
  normalizeState(state);
  const all = computeAll(state);
  const monthKeys = autoMonthKeys(state);
  const month = monthKeys.includes(opts.month) ? opts.month : (monthKeys.includes(currentYm()) ? currentYm() : monthKeys[monthKeys.length - 1]);
  const prevMonth = ymFromIndex(ymIndex(month) - 1);
  const dept = String(opts.dept || ''), kashf = String(opts.kashf || '');
  const real = e => !!(e && (String(e.dept||'').trim() || String(e.job||'').trim() || String(e.type||'').trim() || +e.salary || +e.rate1 || +e.rate2 || +e.bank || +e.insurance));
  const active = (e, ym) => real(e) && (!e.lastMonth || ym <= e.lastMonth);
  const inFilter = (e, ym) => {
    const r = (all[ym] || {})[e.id] || {};
    return active(e, ym) && (!dept || String(e.dept || '').trim() === dept)
      && (!kashf || (kashf === '__none' ? !r.kashf : String(r.kashf || '') === kashf));
  };
  const totalsFor = ym => {
    const subset = {};
    for (const e of state.employees) if (inFilter(e, ym)) subset[e.id] = (all[ym] || {})[e.id];
    return monthTotals(subset);
  };
  const totals = totalsFor(month);
  const prevTotals = all[prevMonth] ? totalsFor(prevMonth) : null;
  const rows = all[month] || {};
  const emps = state.employees.filter(e => inFilter(e, month));
  const tripStart = id => {
    let start = null, was = false;
    for (const ym of monthKeys) {
      if (ym > month) break;
      const t = !!((all[ym] || {})[id] || {}).traveling;
      if (t && !was) start = ym;
      was = t;
    }
    return start;
  };
  const debts = emps.map(e => ({ id: e.id, name: e.name, dept: e.dept || '', kashf: rows[e.id].kashf || '',
      totalOwed: rows[e.id].totalOwed || 0, deduct: rows[e.id].deduct || 0, remaining: rows[e.id].remaining || 0, traveling: !!rows[e.id].traveling }))
    .filter(r => r.remaining > 0).sort((a, b) => b.remaining - a.remaining);
  const loans = emps.map(e => {
      const taken = state.movements.filter(m => m.empId === e.id && m.type === 'سلفه' && String(m.date).slice(0, 7) <= month)
        .reduce((a, m) => a + n(m.amount), 0);
      const paid = monthKeys.filter(ym => ym <= month && (!e.lastMonth || ym <= e.lastMonth))
        .reduce((a, ym) => a + (((all[ym] || {})[e.id] || {}).deduct || 0), 0);
      return { id: e.id, name: e.name, dept: e.dept || '', taken, paid, remaining: taken - paid };
    }).filter(r => r.taken > 0 && r.remaining > 0).sort((a, b) => b.remaining - a.remaining);
  const travelers = emps.filter(e => rows[e.id].traveling).map(e => {
      const from = rows[e.id].travelDebtFrom || null;
      const debtMonths = monthKeys.filter(ym => ym <= month && ((all[ym] || {})[e.id] || {}).travelDebt > 0);
      return { id: e.id, name: e.name, dept: e.dept || '', since: tripStart(e.id), debtFrom: from,
        monthDebt: rows[e.id].travelDebt || 0,
        totalTravelDebt: debtMonths.reduce((a, ym) => a + all[ym][e.id].travelDebt, 0),
        remaining: rows[e.id].remaining || 0, bank: rows[e.id].bank || 0 };
    }).sort((a, b) => b.totalTravelDebt - a.totalTravelDebt);
  const topDue = emps.filter(e => !rows[e.id].traveling)
    .map(e => ({ id: e.id, name: e.name, dept: e.dept || '', totalDue: rows[e.id].totalDue || 0, cash: rows[e.id].cash || 0, bank: rows[e.id].bank || 0 }))
    .sort((a, b) => b.totalDue - a.totalDue).slice(0, 10);
  const topDed = emps.filter(e => !rows[e.id].traveling)
    .map(e => { const r = rows[e.id]; return { id: e.id, name: e.name, dept: e.dept || '',
      deductions: (r.residence||0) + (r.loan||0) + (r.deductions||0) + (r.otherDed||0) + (r.travelDebt||0),
      residence: r.residence||0, loan: r.loan||0, ded: r.deductions||0, otherDed: r.otherDed||0, travelDebt: r.travelDebt||0 }; })
    .filter(r => r.deductions > 0).sort((a, b) => b.deductions - a.deductions).slice(0, 10);
  return { month, monthLabel: makeMonth(month).label, prevMonth, prevLabel: makeMonth(prevMonth).label,
    dept, kashf, employeeCount: emps.length,
    workingCount: emps.filter(e => !rows[e.id].traveling).length,
    travelerCount: travelers.length,
    totals, prevTotals, debts, loans, travelers, topDue, topDed,
    debtsTotal: debts.reduce((a, r) => a + r.remaining, 0),
    loansTotal: loans.reduce((a, r) => a + r.remaining, 0),
    travelDebtMonthTotal: travelers.reduce((a, r) => a + r.monthDebt, 0) };
}

/* ===== نهاية الخدمة والإجازات — قانون العمل الكويتي (قانون 6 لسنة 2010)
   قسم مستقل بعيد عن الرواتب: لا يقرأ موظفي الرواتب ولا يغيّر أي رقم فيها.
   - الأجر اليومي = الأجر الشامل الشهري ÷ 26.
   - مكافأة نهاية الخدمة للشهري: 15 يوماً عن كل سنة من أول 5 سنوات،
     وشهر (26 يوماً) عن كل سنة بعدها، بحد أقصى أجر سنة ونصف (18 شهراً).
   - الاستقالة من عقد غير محدد المدة: لا شيء قبل 3 سنوات، النصف 3–5،
     الثلثان 5–10، الكامل 10 فأكثر.
   - الإجازة السنوية 30 يوماً عن كل سنة خدمة بالتناسب، بتتحسب تلقائياً
     من تاريخ التعيين وتطلع فلوس اسمها «إجمالي رصيد إجازات».
   - عمليتين بس (تبسيط كيرو v58): «رصيد مدفوع» يتخصم من «إجمالي
     نهاية الخدمة» فيدينا «نهاية خدمة مستحق»، و«إجازات مدفوعة»
     تتخصم من «إجمالي رصيد إجازات» فتدينا «رصيد إجازات مستحق».
     «إجمالي مستحقاته» = إجمالي نهاية الخدمة + إجمالي رصيد إجازات،
     «المدفوع من مستحقاته» = رصيد مدفوع + إجازات مدفوعة،
     «باقي مستحقاته» = إجمالي مستحقاته − المدفوع من مستحقاته.
   البيان يتولد من نفس الأرقام المحسوبة هنا، فلا يختلف عن الجدول أبداً. */
const EOS_MOVE_TYPES = ['رصيد مدفوع', 'إجازات مدفوعة'];
function eosDate(v){ const d=new Date(String(v||'')+'T00:00:00'); return isNaN(d)?null:d; }
function eosYears(hire, stop, today){
  const h=eosDate(hire); if(!h) return 0;
  const e=eosDate(stop)||(today instanceof Date?today:new Date());
  const days=Math.max(0,Math.round((e-h)/86400000));
  return days/365.25;
}
/* مدة الخدمة بالتقويم: سنين وشهور وأيام، عشان البيان يوريها بالتفصيل */
function eosServiceBreakdown(hire, stop, today){
  const h=eosDate(hire); if(!h) return {days:0, years:0, months:0, restDays:0};
  const e=eosDate(stop)||(today instanceof Date?today:new Date());
  const end=new Date(e.getFullYear(),e.getMonth(),e.getDate());
  const days=Math.max(0,Math.round((end-h)/86400000));
  let years=end.getFullYear()-h.getFullYear();
  let anchor=new Date(h.getFullYear()+years,h.getMonth(),h.getDate());
  if(anchor>end){years--;anchor=new Date(h.getFullYear()+years,h.getMonth(),h.getDate());}
  let months=(end.getFullYear()-anchor.getFullYear())*12+(end.getMonth()-anchor.getMonth());
  let mAnchor=new Date(anchor.getFullYear(),anchor.getMonth()+months,anchor.getDate());
  if(mAnchor>end){months--;mAnchor=new Date(anchor.getFullYear(),anchor.getMonth()+months,anchor.getDate());}
  const restDays=Math.max(0,Math.round((end-mAnchor)/86400000));
  return {days, years:Math.max(years,0), months:Math.max(months,0), restDays};
}
function eosRatio(endType, years, rules){
  if(endType!=='resignation') return 1;
  const R=sanitizeRules(rules);
  if(years<R.resignT1) return R.resignR0/100;
  if(years<R.resignT2) return R.resignR1/100;
  if(years<R.resignT3) return R.resignR2/100;
  return R.resignR3/100;
}
function computeEosRecord(rec, movements, today, rules){
  // today ممكن تبقى {today, rules} عشان المعاينة قبل تطبيق قواعد جديدة
  let eosFields=[];if(today&&typeof today==='object'&&!(today instanceof Date)){rules=today.rules;eosFields=today.fields||[];today=today.today;}
  const R=sanitizeRules(rules);
  const salary=Math.max(n(rec&&rec.salary),0);
  const daily=salary/R.eosDailyDivisor;
  const years=eosYears(rec&&rec.hireDate, rec&&rec.stopDate, today);
  const firstYears=Math.min(years,R.eosFirstYears), afterYears=Math.max(years-R.eosFirstYears,0);
  const eosDays=firstYears*R.eosFirstDays+afterYears*R.eosAfterDays;
  const cap=salary*R.eosCapMonths;
  const eosGross=Math.min(eosDays*daily, cap);
  const capped=eosDays*daily>cap&&cap>0;
  const ratio=eosRatio(rec&&rec.endType, years, R);
  const eosEntitled=eosGross*ratio;
  const sumType=t=>(movements||[]).filter(m=>m.recordId===+(rec&&rec.id)&&m.type===t).reduce((a,m)=>a+Math.max(n(m.amount),0),0);
  // إجمالي رصيد إجازات (فلوس): 30 يوماً × سنين الخدمة × أجر اليوم.
  const leaveAccruedDays=R.leaveDaysPerYear*years;
  const leaveAmount=leaveAccruedDays*daily;
  // عمليتين بس. الحركات القديمة (قبل v58) لو وصلت هنا من غير تطبيع
  // بتتحسب في مكانها الصح: «مبالغ مقدمة» مع «رصيد مدفوع»، و«إجازة
  // مدفوعة» و«إجازة أخدها (أيام)» مع «إجازات مدفوعة».
  const eosPaid=sumType('رصيد مدفوع')+sumType('مبالغ مقدمة');
  const leavePaid=sumType('إجازات مدفوعة')+sumType('إجازة مدفوعة')
    +(Math.max(n(rec&&rec.leaveTakenDays),0)+sumType('إجازة أخدها (أيام)'))*daily;
  const eosTotal=eosEntitled;                 // إجمالي نهاية الخدمة
  const leaveTotal=leaveAmount;               // إجمالي رصيد إجازات
  const eosDue=eosTotal-eosPaid;              // نهاية خدمة مستحق
  const leaveDue=leaveTotal-leavePaid;        // رصيد إجازات مستحق
  const totalEntitlements=eosTotal+leaveTotal;   // إجمالي مستحقاته
  const paidTotal=eosPaid+leavePaid;             // المدفوع من مستحقاته
  const remainingTotal=totalEntitlements-paidTotal; // باقي مستحقاته
  const overpaid=Math.max(-remainingTotal,0);
  // تفاصيل البيان المنبثق: كل خطوة لوحدها
  const service=eosServiceBreakdown(rec&&rec.hireDate, rec&&rec.stopDate, today);
  const firstDays=firstYears*R.eosFirstDays, afterDays=afterYears*R.eosAfterDays;
  const firstAmount=firstDays*daily, afterAmount=afterDays*daily;
  const eosBeforeCap=eosDays*daily;
  const leavePaidDays=daily>0?leavePaid/daily:0;
  const leaveRemainingDays=leaveAccruedDays-leavePaidDays;
  const customVals={};
  for(const f of eosFields){
    if(f.type==='formula'){
      const res=evalFormula(f.formula,{salary,daily,years,eosTotal,eosPaid,eosDue,leaveTotal,leavePaid,leaveDue,totalEntitlements,paidTotal,remainingTotal});
      customVals[f.id]=res.value;customVals[f.id+'_err']=res.error;
    }else customVals[f.id]=(rec&&rec.custom||{})[f.id];
  }
  return { salary, daily, years, firstYears, afterYears, eosDays, cap, capped, custom:customVals,
    eosGross, ratio, eosEntitled, eosTotal, leaveAccruedDays, leaveAmount, leaveTotal,
    eosPaid, leavePaid, advances:0, eosDue, leaveDue,
    totalEntitlements, paidTotal, remainingTotal, totalDue:remainingTotal, overpaid,
    service, firstDays, afterDays, firstAmount, afterAmount, eosBeforeCap,
    leavePaidDays, leaveRemainingDays, rules:R };
}
function eosStatement(rec, c, rules){
  const R=sanitizeRules(rules||c.rules);
  const f=v=>(Math.round((+v||0)*1000)/1000).toLocaleString('en-US',{minimumFractionDigits:3,maximumFractionDigits:3});
  const typeLabel=rec.endType==='resignation'?'استقالة من عقد غير محدد المدة':rec.endType==='estimate'?'لسه شغال — تقدير حتى اليوم':'انتهاء عقد أو إنهاء من الشركة';
  const ratioLabel='نسبة الاستقالة المستحقة '+(Math.round(c.ratio*10000)/100)+'٪ حسب حدود ونسب صفحة التخصيص';
  const s=c.service||{days:0,years:0,months:0,restDays:0};
  const lines=[
    `الموظف: ${rec.name||'—'}${rec.civilId?' | رقم مدني: '+rec.civilId:''}`,
    `مدة الخدمة: من ${rec.hireDate||'—'} إلى ${rec.stopDate||'اليوم (لسه شغال)'} = ${s.years} سنة و${s.months} شهر و${s.restDays} يوم (${s.days} يوم = ${c.years.toFixed(3)} سنة) | ${typeLabel}`,
    `آخر راتب شامل: ${f(c.salary)} د.ك (أساس المكافأة هو آخر أجر شامل، لا متوسط الرواتب القديمة؛ لو الراتب اتغير يتحدث الحساب على الجديد)`,
    `أجر اليوم: ${f(c.salary)} ÷ ${R.eosDailyDivisor} = ${f(c.daily)} د.ك`,
    `أول ${R.eosFirstYears} سنوات: ${c.firstYears.toFixed(3)} سنة × ${R.eosFirstDays} يوماً = ${c.firstDays.toFixed(1)} يوم × ${f(c.daily)} = ${f(c.firstAmount)} د.ك`,
  ];
  if(c.afterYears>0)lines.push(`ما بعد أول ${R.eosFirstYears} سنوات: ${c.afterYears.toFixed(3)} سنة × ${R.eosAfterDays} يوماً = ${c.afterDays.toFixed(1)} يوم × ${f(c.daily)} = ${f(c.afterAmount)} د.ك`);
  else lines.push(`ما بعد أول ${R.eosFirstYears} سنوات: لا شيء، الخدمة لسه ما عدتش ${R.eosFirstYears} سنوات`);
  lines.push(`مجموع أيام المكافأة: ${c.eosDays.toFixed(1)} يوم × ${f(c.daily)} = ${f(c.eosBeforeCap)} د.ك قبل الحد الأقصى`);
  lines.push(c.capped
    ?`الحد الأقصى: أجر ${R.eosCapMonths} شهراً = ${f(c.salary)} × ${R.eosCapMonths} = ${f(c.cap)} د.ك — الحساب عداه، فالمكافأة اتحددت بالحد الأقصى ${f(c.eosGross)} د.ك`
    :`الحد الأقصى: أجر ${R.eosCapMonths} شهراً = ${f(c.salary)} × ${R.eosCapMonths} = ${f(c.cap)} د.ك — الحساب ما عداش الحد، فالمكافأة ${f(c.eosGross)} د.ك`);
  lines.push(`النسبة المستحقة: ${ratioLabel} — ${f(c.eosGross)} × ${Math.round(c.ratio*10000)/100}٪ = إجمالي نهاية الخدمة ${f(c.eosTotal)} د.ك`);
  lines.push(`نهاية خدمة مستحق: إجمالي نهاية الخدمة ${f(c.eosTotal)} − رصيد مدفوع ${f(c.eosPaid)} = ${f(c.eosDue)} د.ك`);
  lines.push(`إجمالي رصيد إجازات: ${R.leaveDaysPerYear} يوماً × ${c.years.toFixed(3)} سنة = ${c.leaveAccruedDays.toFixed(1)} يوم × أجر اليوم ${f(c.daily)} = ${f(c.leaveTotal)} د.ك`);
  lines.push(`رصيد إجازات مستحق: إجمالي رصيد إجازات ${f(c.leaveTotal)} − إجازات مدفوعة ${f(c.leavePaid)} د.ك (${c.leavePaidDays.toFixed(1)} يوم) = ${f(c.leaveDue)} د.ك، والمتبقي ${c.leaveRemainingDays.toFixed(1)} يوم`);
  lines.push(`إجمالي مستحقاته: ${f(c.eosTotal)} + ${f(c.leaveTotal)} = ${f(c.totalEntitlements)} د.ك`);
  lines.push(`المدفوع من مستحقاته: رصيد مدفوع ${f(c.eosPaid)} + إجازات مدفوعة ${f(c.leavePaid)} = ${f(c.paidTotal)} د.ك`);
  lines.push(`باقي مستحقاته: ${f(c.totalEntitlements)} − ${f(c.paidTotal)} = ${f(c.remainingTotal)} د.ك${c.overpaid>0?` | تنبيه: المدفوع أكبر من إجمالي مستحقاته بـ ${f(c.overpaid)} د.ك (راجع القيود)`:''}`);
  return lines.join('\n');
}

if (typeof module !== 'undefined') module.exports = { MONTHS, MOVE_TYPES, computeAll, monthTotals, monthsOf, statementMonthsOf, autoMonthKeys, statementMonthKeys, calcMonthKeys, currentYm, nextYm, makeMonth, normalizeState, buildReport, EOS_MOVE_TYPES, computeEosRecord, eosStatement, eosYears, eosRatio, eosServiceBreakdown, ymIndex, ymFromIndex, LEGACY_KEYS, DEFAULT_RULES, sanitizeRules, getRules, sanitizeCustom, customFieldsOf, FORMULA_VARS, evalFormula };
