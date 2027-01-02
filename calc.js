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
  state.startMonth = startYm(state, now);
  state.months = autoMonthKeys(state, now);
  const chosen=validYms(state.statementMonths).filter(ym=>ym>=state.startMonth);
  state.statementMonths = chosen.length?chosen:state.months.filter(ym=>ym<=currentYm(now));
  return state;
}
const MOVE_TYPES = ['أوفر تايم', 'مكافئات', 'إضافات اخري', 'غياب', 'اقامه', 'سلفه', 'خصومات', 'خصومات اخري', 'ما قبله'];
const n = (v) => (typeof v === 'number' && isFinite(v) ? v : parseFloat(v) || 0);

// state: { employees:[], movements:[{id,date,empId,type,amount,note}], startMonth:'YYYY-MM', statementMonths:['YYYY-MM'],
//          monthly:{ 'YYYY-MM':{ empId:{pieces,model,deduct,insDed,notes,salary,rate1,rate2,bank} } } }
let _calcCache = { key: null, result: null };
function computeAll(state) {
  // الحساب بيتطلب كذا مرة في نفس الرسم؛ النتيجة بتتخزن لحد ما البيانات تتغير
  let cacheKey = null;
  try { cacheKey = currentYm() + '|' + JSON.stringify(state); } catch (e) { cacheKey = null; }
  if (cacheKey && _calcCache.key === cacheKey) return _calcCache.result;
  const result = {}; // monthKey -> { empId: row }
  let prev = null;
  // فهرس الحركات مرة واحدة: موظف|شهر|نوع -> مجموع، بدل مسح كل الحركات لكل خانة
  const moveIndex = new Map();
  for (const m of state.movements || []) {
    const k = m.empId + '|' + String(m.date || '').slice(0, 7) + '|' + m.type;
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
      const absenceDed = (salary / 30) * absenceDays;
      const totalDue = salary + rate1 * pieces + rate2 * model + overtime + bonus + otherAdd - absenceDed;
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
        deduct, insurance, insDed, insBase, insYear, insDeductedYear, bank, bankGross, travelDebtFrom, travelDebt, cash, remaining, kashf, traveling, notes: man.notes || '',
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

if (typeof module !== 'undefined') module.exports = { MONTHS, MOVE_TYPES, computeAll, monthTotals, monthsOf, statementMonthsOf, autoMonthKeys, statementMonthKeys, calcMonthKeys, currentYm, nextYm, makeMonth, normalizeState, buildReport, ymIndex, ymFromIndex, LEGACY_KEYS };
