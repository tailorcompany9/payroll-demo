// Payroll calculation engine — same rules as the original workbook,
// with the silent faults fixed (daily movements now reach the months).
const MONTHS = [
  { key: 'DES', label: 'ديسمبر 2026', date: '2026-12-01' },
  { key: 'JAN', label: 'يناير 2027', date: '2027-01-01' },
  { key: 'FEB', label: 'فبراير 2027', date: '2027-02-01' },
  { key: 'MAR', label: 'مارس 2027', date: '2027-03-01' },
  { key: 'APR', label: 'أبريل 2027', date: '2027-04-01' },
  { key: 'MAY', label: 'مايو 2027', date: '2027-05-01' },
  { key: 'JUN', label: 'يونيو 2027', date: '2027-06-01' },
  { key: 'JUL', label: 'يوليو 2027', date: '2027-07-01' },
  { key: 'AUG', label: 'أغسطس 2027', date: '2027-08-01' },
  { key: 'SEP', label: 'سبتمبر 2027', date: '2027-09-01' },
  { key: 'OCT', label: 'أكتوبر 2027', date: '2027-10-01' },
  { key: 'NOV', label: 'نوفمبر 2027', date: '2027-11-01' },
  { key: 'DES27', label: 'ديسمبر 2027', date: '2027-12-01' },
];
const MOVE_TYPES = ['أوفر تايم', 'مكافئات', 'إضافات اخري', 'غياب', 'اقامه', 'سلفه', 'خصومات', 'خصومات اخري', 'ما قبله'];
const n = (v) => (typeof v === 'number' && isFinite(v) ? v : parseFloat(v) || 0);

// state: { employees:[], movements:[{id,date,empId,type,amount,note}], monthly:{ monthKey:{ empId:{pieces,model,deduct,insDed,notes,salary,rate1,rate2,bank} } } }
function computeAll(state) {
  const result = {}; // monthKey -> { empId: row }
  let prev = null;
  for (const month of MONTHS) {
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
  for (const r of Object.values(rows)) for (const k of ['salary','overtime','bonus','otherAdd','absenceDed','totalDue','residence','loan','deductions','otherDed','prevBalance','totalOwed','deduct','insDed','bank','cash','remaining','pieces','model'])
    t[k] = (t[k] || 0) + (r[k] || 0);
  return t;
}
if (typeof module !== 'undefined') module.exports = { MONTHS, MOVE_TYPES, computeAll, monthTotals };
