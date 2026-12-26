// Payroll calculation engine — same rules as the original workbook,
// with the silent faults fixed (daily movements now reach the months).
// The user determines which months are shown: state.months is a list of
// 'YYYY-MM' strings; when absent the original Dec 2026–Dec 2027 range is used.
const MONTH_NAMES = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
const LEGACY_KEYS = { DES:'2026-12', JAN:'2027-01', FEB:'2027-02', MAR:'2027-03', APR:'2027-04', MAY:'2027-05', JUN:'2027-06', JUL:'2027-07', AUG:'2027-08', SEP:'2027-09', OCT:'2027-10', NOV:'2027-11', DES27:'2027-12' };
function makeMonth(ym){ const [y,m]=String(ym).split('-').map(Number); return { key:ym, label:`${MONTH_NAMES[m-1]} ${y}`, date:`${ym}-01` }; }
const MONTHS = Object.values(LEGACY_KEYS).map(makeMonth);
function monthsOf(state){
  const list = (state && Array.isArray(state.months) && state.months.length ? state.months : Object.values(LEGACY_KEYS))
    .filter(ym=>/^\d{4}-(0[1-9]|1[0-2])$/.test(ym));
  return [...new Set(list)].sort().map(makeMonth);
}
// Migrate saved data: legacy monthly keys (DES/JAN/…) become 'YYYY-MM',
// and state.months is filled with the original range when missing.
function normalizeState(state){
  if(!state) return state;
  state.monthly = state.monthly || {};
  for(const [oldKey,ym] of Object.entries(LEGACY_KEYS)){
    if(state.monthly[oldKey] && !state.monthly[ym]) state.monthly[ym]=state.monthly[oldKey];
    delete state.monthly[oldKey];
  }
  if(!Array.isArray(state.months) || !state.months.length) state.months = Object.values(LEGACY_KEYS);
  state.months = [...new Set(state.months.filter(ym=>/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)))].sort();
  if(!state.months.length) state.months = Object.values(LEGACY_KEYS);
  return state;
}
const MOVE_TYPES = ['أوفر تايم', 'مكافئات', 'إضافات اخري', 'غياب', 'اقامه', 'سلفه', 'خصومات', 'خصومات اخري', 'ما قبله'];
const n = (v) => (typeof v === 'number' && isFinite(v) ? v : parseFloat(v) || 0);

// state: { employees:[], movements:[{id,date,empId,type,amount,note}], months:['YYYY-MM'],
//          monthly:{ 'YYYY-MM':{ empId:{pieces,model,deduct,insDed,notes,salary,rate1,rate2,bank} } } }
function computeAll(state) {
  const result = {}; // monthKey -> { empId: row }
  let prev = null;
  for (const month of monthsOf(state)) {
    const rows = {};
    for (const emp of state.employees) {
      const man = (state.monthly[month.key] || {})[emp.id] || {};
      const p = prev ? prev[emp.id] : null;
      const salary = man.salary != null ? n(man.salary) : p ? p.salary : n(emp.salary);
      const rate1 = man.rate1 != null ? n(man.rate1) : p ? p.rate1 : n(emp.rate1);
      const rate2 = man.rate2 != null ? n(man.rate2) : p ? p.rate2 : n(emp.rate2);
      const bank = man.bank != null ? n(man.bank) : p ? p.bank : n(emp.bank);
      const pieces = n(man.pieces), model = n(man.model);
      const sum = (type) => state.movements
        .filter((m) => m.empId === emp.id && m.type === type && String(m.date).slice(0, 7) === month.date.slice(0, 7))
        .reduce((a, m) => a + n(m.amount), 0);
      const overtime = sum('أوفر تايم'), bonus = sum('مكافئات'), otherAdd = sum('إضافات اخري');
      const absenceDays = sum('غياب');
      const absenceDed = (salary / 30) * absenceDays;
      const totalDue = salary + rate1 * pieces + rate2 * model + overtime + bonus + otherAdd - absenceDed;
      const residence = sum('اقامه'), loan = sum('سلفه'), deductions = sum('خصومات'), otherDed = sum('خصومات اخري');
      const prevBalance = p ? p.remaining : sum('ما قبله');
      const totalOwed = residence + loan + deductions + otherDed + prevBalance;
      const deduct = n(man.deduct);           // يخصم
      const insDed = n(man.insDed);           // خصم التامين
      const insurance = !p ? n(emp.insurance) : insDed === 0 ? p.insurance : 20 - insDed;
      const cash = totalDue - deduct - insDed - bank;   // المطلوب كاش
      const remaining = totalOwed - deduct;             // متبقي عليه
      rows[emp.id] = {
        empId: emp.id, name: emp.name, salary, rate1, rate2, pieces, model,
        overtime, bonus, otherAdd, absenceDays, absenceDed, totalDue,
        residence, loan, deductions, otherDed, prevBalance, totalOwed,
        deduct, insurance, insDed, bank, cash, remaining, notes: man.notes || '',
      };
    }
    result[month.key] = rows;
    prev = rows;
  }
  return result;
}
function monthTotals(rows) {
  const t = {};
  for (const r of Object.values(rows || {})) for (const k of ['salary','overtime','bonus','otherAdd','absenceDed','totalDue','residence','loan','deductions','otherDed','prevBalance','totalOwed','deduct','insDed','bank','cash','remaining','pieces','model'])
    t[k] = (t[k] || 0) + (r[k] || 0);
  return t;
}
if (typeof module !== 'undefined') module.exports = { MONTHS, MOVE_TYPES, computeAll, monthTotals, monthsOf, makeMonth, normalizeState, LEGACY_KEYS };
