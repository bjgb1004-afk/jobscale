/**
 * 임금계산기 — 순수 함수만. DOM 접근 없음. score.js와 같은 틀.
 * 브라우저(<script>)와 node(require) 양쪽에서 동작.
 *
 * 소득세는 국세청 간이세액표 자체(수천 행 표)를 베끼지 않고, 그 표를 만드는 공식
 * (소득세법 §47/§55/§59)을 구현한다. 자녀세액공제·경로우대공제·급여수준별 세액공제
 * 한도축소 구간은 생략한 간소화판이라 네이버 계산기와 정확히 1원까지는 안 맞을 수 있음.
 * 자세한 설계는 tasks/specs/2026-10-31-wage-calculator-design.md 참고.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.WageCalc = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var WEEKS_PER_MONTH = 4.345; // score.js와 동일 값 (이 파일은 score.js에 의존하지 않음)

  // 근로자 부담 요율(연도별). 산재보험은 전액 사업주 부담이라 제외. 매년 말~1월에 다음 해 값을 확인해 추가한다.
  // 2026-12 확인: 국민연금 — 국민연금공단 연도별 표(2026 9.5%, 2027 10.0%의 절반)
  //   건강보험 — 보건복지부 정책브리핑 7.19% 2027까지 동결(근로자 절반 3.595%)
  //   장기요양 — 건강보험료 × 13.14%(2026) / 13.90%(2027), 장기요양위원회 의결(2027분은 2차 자료로 확인)
  //   고용보험(실업급여) — 0.9%. 2027년 1.0% 인상안은 시행령 반영 전이라 0.9%로 둔다. 시행되면 갱신.
  var RATES_BY_YEAR = {
    2026: { nationalPension: 0.0475, healthInsurance: 0.03595, longTermCare: 0.1314, employmentInsurance: 0.009 },
    2027: { nationalPension: 0.05,   healthInsurance: 0.03595, longTermCare: 0.139,  employmentInsurance: 0.009 }
  };
  var RATES_2026 = RATES_BY_YEAR[2026]; // 기존 이름 호환

  // 해당 연도 요율. 아직 없는 해(예: 2028)면 가장 최근 값을 쓰고, 그 이전 해면 가장 오래된 값을 쓴다.
  function ratesFor(year) {
    var years = Object.keys(RATES_BY_YEAR).map(Number).sort();
    if (RATES_BY_YEAR[year]) return RATES_BY_YEAR[year];
    return RATES_BY_YEAR[year > years[years.length - 1] ? years[years.length - 1] : years[0]];
  }

  // 한국 기준 올해(기기 시간대와 무관)
  function currentYearKST(now) {
    return new Date((now || new Date()).getTime() + 9 * 3600 * 1000).getUTCFullYear();
  }

  function monthlyFromHourly(hourly, hoursPerDay, daysPerWeek) {
    return (hourly || 0) * (hoursPerDay || 0) * (daysPerWeek || 0) * WEEKS_PER_MONTH;
  }

  function monthlyFromDaily(daily, daysPerWeek) {
    return (daily || 0) * (daysPerWeek || 0) * WEEKS_PER_MONTH;
  }

  function monthlyFromAnnual(annual) {
    return (annual || 0) / 12;
  }

  // 입력: { type: 'hourly'|'daily'|'monthly'|'annual', amount, hoursPerDay, daysPerWeek }
  // 출력: 세전 금액 { hourly, daily, monthly, annual } 전부.
  function convertAll(input) {
    var hoursPerDay = input.hoursPerDay || 0;
    var daysPerWeek = input.daysPerWeek || 0;
    var monthly;
    if (input.type === 'hourly') monthly = monthlyFromHourly(input.amount, hoursPerDay, daysPerWeek);
    else if (input.type === 'daily') monthly = monthlyFromDaily(input.amount, daysPerWeek);
    else if (input.type === 'annual') monthly = monthlyFromAnnual(input.amount);
    else monthly = input.amount || 0; // monthly

    var hoursPerMonth = hoursPerDay * daysPerWeek * WEEKS_PER_MONTH;
    var daysPerMonth = daysPerWeek * WEEKS_PER_MONTH;
    return {
      hourly: hoursPerMonth > 0 ? monthly / hoursPerMonth : 0,
      daily: daysPerMonth > 0 ? monthly / daysPerMonth : 0,
      monthly: monthly,
      annual: monthly * 12
    };
  }

  function insuranceDeduction(monthlyWon, rates) {
    rates = rates || ratesFor(currentYearKST());
    var nationalPension = monthlyWon * rates.nationalPension;
    var healthInsurance = monthlyWon * rates.healthInsurance;
    var longTermCare = healthInsurance * rates.longTermCare;
    var employmentInsurance = monthlyWon * rates.employmentInsurance;
    return {
      nationalPension: nationalPension,
      healthInsurance: healthInsurance,
      longTermCare: longTermCare,
      employmentInsurance: employmentInsurance,
      total: nationalPension + healthInsurance + longTermCare + employmentInsurance
    };
  }

  // 구간표 공통 계산: value가 속한 구간을 찾아 base + (value - floor) * rate
  function applyBrackets(value, brackets) {
    for (var i = 0; i < brackets.length; i++) {
      var b = brackets[i];
      if (value <= b.upto) return b.base + (value - b.floor) * b.rate;
    }
    var last = brackets[brackets.length - 1];
    return last.base + (value - last.floor) * last.rate;
  }

  var EARNED_INCOME_DEDUCTION = [
    { floor: 0, upto: 5000000, base: 0, rate: 0.7 },
    { floor: 5000000, upto: 15000000, base: 3500000, rate: 0.4 },
    { floor: 15000000, upto: 45000000, base: 7500000, rate: 0.15 },
    { floor: 45000000, upto: 100000000, base: 12000000, rate: 0.05 },
    { floor: 100000000, upto: Infinity, base: 14750000, rate: 0.02 }
  ];

  var TAX_BRACKETS = [
    { floor: 0, upto: 14000000, base: 0, rate: 0.06 },
    { floor: 14000000, upto: 50000000, base: 840000, rate: 0.15 },
    { floor: 50000000, upto: 88000000, base: 6240000, rate: 0.24 },
    { floor: 88000000, upto: 150000000, base: 15360000, rate: 0.35 },
    { floor: 150000000, upto: 300000000, base: 37060000, rate: 0.38 },
    { floor: 300000000, upto: 500000000, base: 94060000, rate: 0.4 },
    { floor: 500000000, upto: 1000000000, base: 174060000, rate: 0.42 },
    { floor: 1000000000, upto: Infinity, base: 384060000, rate: 0.45 }
  ];

  function earnedIncomeTaxCredit(calculatedTax) {
    if (calculatedTax <= 1300000) return calculatedTax * 0.55;
    return 715000 + (calculatedTax - 1300000) * 0.3;
  }

  // 부양가족수: 본인 포함 인원 수(기본 1).
  function incomeTax(monthlyWon, dependents) {
    dependents = dependents || 1;
    var annualEstimate = monthlyWon * 12;
    var earnedIncomeDeduction = applyBrackets(annualEstimate, EARNED_INCOME_DEDUCTION);
    var earnedIncomeAmount = Math.max(0, annualEstimate - earnedIncomeDeduction);
    var personalDeduction = dependents * 1500000;
    var taxBase = Math.max(0, earnedIncomeAmount - personalDeduction);
    var calculatedTax = applyBrackets(taxBase, TAX_BRACKETS);
    var credit = earnedIncomeTaxCredit(calculatedTax);
    var annualTax = Math.max(0, calculatedTax - credit);
    var monthlyIncomeTax = annualTax / 12;
    return {
      incomeTax: monthlyIncomeTax,
      localIncomeTax: monthlyIncomeTax * 0.1,
      total: monthlyIncomeTax * 1.1
    };
  }

  // 가산수당 — 근로기준법 §56. 통상시급 기준.
  //   평일 연장근로: 1.5배 (월 합계 시간)
  //   휴일(특근): 1일 8시간 이내 1.5배, 8시간 초과분 2배 → 그래서 "1회당 시간 × 월 횟수"로 받는다.
  // 월 합계 시간 하나로 받으면 8시간 경계를 하루 단위로 못 자른다.
  function extraPay(hourly, opts) {
    opts = opts || {};
    hourly = hourly || 0;
    var otHours = Math.max(0, opts.overtimeHours || 0);
    var holPerDay = Math.max(0, opts.holidayHoursPerDay || 0);
    var holDays = Math.max(0, opts.holidayDays || 0);
    var overtime = hourly * otHours * 1.5;
    var holidayHours = holPerDay * holDays;
    var holiday = hourly * holDays * (Math.min(holPerDay, 8) * 1.5 + Math.max(0, holPerDay - 8) * 2);
    return {
      overtimeHours: otHours,
      overtime: overtime,
      holidayHours: holidayHours,
      holiday: holiday,
      total: overtime + holiday
    };
  }

  // taxFreeAmount: 비과세액(식대 등, 월 기준). 4대보험·세금 산정 기준에서 제외된다.
  function netPay(monthlyWon, dependents, rates, taxFreeAmount) {
    var taxableMonthly = Math.max(0, monthlyWon - (taxFreeAmount || 0));
    var insurance = insuranceDeduction(taxableMonthly, rates);
    var tax = incomeTax(taxableMonthly, dependents);
    var deducted = insurance.total + tax.total;
    return {
      gross: monthlyWon,
      taxFreeAmount: taxFreeAmount || 0,
      insurance: insurance,
      tax: tax,
      deducted: deducted,
      net: monthlyWon - deducted
    };
  }

  return {
    RATES_2026: RATES_2026,
    RATES_BY_YEAR: RATES_BY_YEAR,
    ratesFor: ratesFor,
    monthlyFromHourly: monthlyFromHourly,
    monthlyFromDaily: monthlyFromDaily,
    monthlyFromAnnual: monthlyFromAnnual,
    convertAll: convertAll,
    insuranceDeduction: insuranceDeduction,
    incomeTax: incomeTax,
    extraPay: extraPay,
    netPay: netPay
  };
});
