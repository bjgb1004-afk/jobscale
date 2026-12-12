/**
 * 상태관리 + localStorage + 렌더링. 프레임워크 없음, 순수 DOM API.
 * score.js(계산)와 strings.ko.js/i18n.js(문구)만 의존.
 */
(function () {
  'use strict';

  var STORAGE_KEYS = {
    jobs: 'jobscale.jobs',
    weights: 'jobscale.weights',
    limits: 'jobscale.limits',
    targets: 'jobscale.targets',
    feedSido: 'jobscale.feedSido',
    feedCommute: 'jobscale.feedCommute',
    feedLanded: 'jobscale.feedLanded',
    includeCommute: 'jobscale.includeCommute',
    rateAsked: 'jobscale.rateAsked'
  };

  var TEMPLATES = {
    parenting: { pay: 3, commute: 5, endTime: 5, startTime: 4, days: 4, intensity: 3, stability: 2 },
    money:     { pay: 5, commute: 2, endTime: 1, startTime: 1, days: 1, intensity: 1, stability: 2 },
    easy:      { pay: 3, commute: 3, endTime: 3, startTime: 2, days: 3, intensity: 5, stability: 3 },
    balance:   { pay: 3, commute: 4, endTime: 4, startTime: 3, days: 5, intensity: 3, stability: 4 }
  };

  var DEFAULT_WEIGHTS = { pay: 3, commute: 3, endTime: 3, startTime: 3, days: 3, intensity: 3, stability: 3 };
  var DEFAULT_LIMITS = { minPay: null, maxEndTime: null, maxCommute: null, maxDays: null };
  var LABEL_KEY = {
    pay: 'weight.pay', commute: 'weight.commute', endTime: 'weight.endTime',
    startTime: 'weight.startTime', days: 'weight.days', intensity: 'weight.intensity', stability: 'weight.stability'
  };

  function clone(obj) { return Array.isArray(obj) ? obj.slice() : Object.assign({}, obj); }

  // 왕복 통근시간(분). 저장값이 없거나 깨졌으면 60분. load()는 숫자 기본값을 {}로 복제해 버리므로 여기서 거른다.
  function normCommute(v) {
    var n = typeof v === 'number' ? v : NaN;
    if (!isFinite(n) || n < 0) return 60;
    return Math.min(300, Math.round(n));
  }

  // 기기별 보기 설정은 공유 열람 중이어도 '내 데이터 덮어쓰기' 확인을 띄우면 안 되므로 persist()를 거치지 않는다.
  function savePref(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  function load(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : clone(fallback);
    } catch (e) {
      return clone(fallback);
    }
  }
  // 공유 링크로 열람 중(state.viewOnly)일 때 첫 저장 시도는 "내 원래 데이터를 덮어쓴다"는
  // 확인을 한 번 받는다 — 그 전엔 아무 것도 localStorage에 쓰지 않는다.
  function persist(key, value) {
    if (state.viewOnly) {
      if (!confirm(t('share.overwriteConfirm'))) return;
      state.viewOnly = false;
      var banner = document.getElementById('share-banner');
      if (banner) banner.hidden = true;
    }
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch (e) { /* ponytail: 저장공간 초과 등은 조용히 무시 — 다음 저장 때 재시도됨 */ }
  }

  var state = {
    jobs: load(STORAGE_KEYS.jobs, []),
    weights: load(STORAGE_KEYS.weights, DEFAULT_WEIGHTS),
    limits: load(STORAGE_KEYS.limits, DEFAULT_LIMITS),
    targets: load(STORAGE_KEYS.targets, JobScore.DEFAULT_TARGETS),
    editingJobId: null,
    viewOnly: false,
    // 출퇴근 시간을 일한 시간으로 칠지 — 이 앱의 기본 관점은 '친다'지만 끌 수 있다.
    includeCommute: load(STORAGE_KEYS.includeCommute, true) !== false,
    feedSido: load(STORAGE_KEYS.feedSido, null), // 마지막에 고른 지역을 기억한다
    feedCommute: normCommute(load(STORAGE_KEYS.feedCommute, 60)), // 왕복 분. 공고 카드 실질시급 계산용
    feedFilter: 'recommended', // 공고 찾기 칩 필터: recommended | regular | all | urgent
    feed: null,      // data/jobs.json 내용 (한 번만 받아서 재사용)
    feedState: 'idle' // idle | loading | error
  };

  function persistJobs() { persist(STORAGE_KEYS.jobs, state.jobs); }
  function persistWeights() { persist(STORAGE_KEYS.weights, state.weights); }
  function persistLimits() { persist(STORAGE_KEYS.limits, state.limits); }
  function persistTargets() { persist(STORAGE_KEYS.targets, state.targets); }

  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uid() { return 'j' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  // 백업 파일/공유 링크처럼 외부에서 들어온 데이터는 형태가 깨져 있을 수 있어, 점수 계산이
  // 필요로 하는 최소 필드(pay.amount/pay.unit, start, end)가 없는 job은 걸러낸다.
  function sanitizeJobs(list) {
    if (!Array.isArray(list)) return [];
    return list.filter(function (j) {
      return j && typeof j === 'object' && j.pay && typeof j.pay.amount === 'number' &&
        typeof j.pay.unit === 'string' && typeof j.start === 'string' && typeof j.end === 'string';
    });
  }
  function clampWeights(weights) {
    var out = clone(DEFAULT_WEIGHTS);
    if (weights) {
      JobScore.SCORE_KEYS.forEach(function (k) {
        if (typeof weights[k] === 'number') out[k] = Math.max(0, Math.min(5, Math.round(weights[k])));
      });
    }
    return out;
  }
  function numOrNull(v) {
    if (v === '' || v == null) return null;
    var n = Number(v);
    return isNaN(n) ? null : n;
  }

  // ---------- 라우팅 (네이티브 hidden 속성, 프레임워크 없음) ----------
  // history.pushState로 화면 이동을 기록해서, 안드로이드/브라우저 뒤로가기가
  // 앱을 바로 이탈하지 않고 이전 화면(홈)으로 돌아오게 한다. fromPopstate가 true면
  // (뒤로가기로 호출된 경우) 다시 pushState하지 않아 히스토리가 쌓이지 않게 한다.
  function showView(name, fromPopstate) {
    document.querySelectorAll('.view').forEach(function (v) { v.hidden = (v.id !== 'view-' + name); });
    // 공고 추가 버튼만 data-nav가 없다(뷰 전환이 아니라 폼을 여는 버튼) — jobform일 때 직접 켠다.
    document.querySelectorAll('.tabbar button').forEach(function (b) {
      var on = b.getAttribute('data-nav') === name;
      b.classList.toggle('active', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    // 지금 어느 화면인지 한 줄로 — 탭 이름만으로는 이 화면에서 뭘 하는지 안 보인다.
    var sub = document.getElementById('view-title');
    if (sub) sub.textContent = t('view.' + name);
    // 공고 추가 버튼은 순위·비교표에서만. 폼·계산기 위에 떠 있으면 입력칸을 가린다.
    var fab = document.getElementById('add-job-btn');
    if (fab) fab.hidden = !(name === 'home' || name === 'compare') || state.jobs.length === 0;
    if (name === 'criteria') renderCriteria();
    if (name === 'compare') renderCompare();
    if (name === 'home') renderHome();
    if (name === 'feed') openFeed();
    window.scrollTo(0, 0);
    if (!fromPopstate) {
      if (name === 'home') history.replaceState({ view: 'home' }, '');
      else history.pushState({ view: name }, '');
    }
  }

  // ---------- 홈 ----------
  // 활성 템플릿은 저장하지 않고 현재 가중치에서 되찾는다 — 앱을 다시 열거나 백업을 복원해도
  // 선택 상태가 그대로 보인다(예전엔 메모리에만 있어서 재실행하면 표시가 사라졌다).
  function matchedTemplate() {
    return Object.keys(TEMPLATES).filter(function (name) {
      return JobScore.SCORE_KEYS.every(function (k) { return TEMPLATES[name][k] === state.weights[k]; });
    })[0] || null;
  }

  function updateTemplateButtons() {
    var active = matchedTemplate();
    document.querySelectorAll('[data-template]').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-template') === active);
    });
  }

  // 공고에서 담아온 job은 근무시간 등을 표준값으로 채웠다 — 추정값을 숨기지 않고 드러낸다.
  // 카드를 누르면 수정 화면으로 가고, 거기서 저장하면 needsCheck 없는 job으로 덮여 배지가 사라진다.
  function renderNeedsCheck(job) {
    var fields = Array.isArray(job.needsCheck) ? job.needsCheck : [];
    if (!fields.length) return '';
    var notes = fields.map(function (f) { return t('job.needsCheck.' + f); }).join(' ');
    return '<span class="needs-check">' + t('job.needsCheck') + '</span>' +
      '<span class="needs-check-note">' + escapeHtml(notes) + '</span>';
  }

  // 통근을 빼면 계산 결과가 곧 명목시급이다 — 숫자만 바꾸고 라벨을 두면 거짓말이 된다.
  function wageLabel() {
    return state.includeCommute ? t('wage.realLabel') : t('wage.nominalLabel');
  }

  // 로동자 같은 현장직 채용 계정이 반응을 얻는 방식 그대로: 공고마다 핵심 숫자를 ✓ 목록으로.
  // 문장보다 '월 300만원 / 3조2교대 / 기숙사'가 훨씬 빨리 읽힌다.
  function perkLabels(job) {
    return ['dorm', 'shuttle', 'conversion'].filter(function (k) { return job[k]; })
      .map(function (k) { return t('perk.' + k); });
  }
  function jobFacts(job, raw) {
    var pay = t('fact.pay', { pay: Math.round(raw.monthlyPayWon / 10000).toLocaleString() });
    if (typeof job.bonusPct === 'number' && job.bonusPct > 0) pay += ' · ' + t('fact.bonus', { pct: job.bonusPct });
    var hours = t('fact.hours', { start: job.start, end: job.end, days: job.daysPerWeek });
    if (job.shift) hours = t('shift.' + job.shift) + ' · ' + hours;
    var facts = [pay, hours, t('fact.commute', { min: job.commuteMin })];
    var perks = perkLabels(job);
    if (perks.length) facts.push(perks.join(' · '));
    return facts;
  }
  function factsHtml(list) {
    return '<ul class="facts">' + list.map(function (f) { return '<li>' + escapeHtml(f) + '</li>'; }).join('') + '</ul>';
  }

  function renderHome() {
    updateTemplateButtons();
    var result = JobScore.rankJobs(state.jobs, state.weights, state.targets, state.limits, state.includeCommute);
    var listEl = document.getElementById('job-list');
    var explainEl = document.getElementById('explain-text');
    document.getElementById('job-count-label').textContent = t('home.myJobs', { count: state.jobs.length });

    explainEl.textContent = '';

    var fab = document.getElementById('add-job-btn');
    if (fab) fab.hidden = state.jobs.length === 0; // 빈 화면엔 큰 '첫 공고 추가' 버튼이 이미 있다
    if (state.jobs.length === 0) {
      listEl.innerHTML = '<div class="empty-card"><p>' + t('home.empty') + '</p>' +
        '<button type="button" class="primary-btn" id="empty-add">' + t('home.addFirst') + '</button>' +
        '<button type="button" class="ghost-btn" id="empty-feed">' + t('home.findFeed') + '</button></div>';
      listEl.querySelector('#empty-add').addEventListener('click', function () { openJobForm(null); });
      listEl.querySelector('#empty-feed').addEventListener('click', function () { showView('feed'); });
      return;
    }
    if (result.error === 'ALL_REJECTED') {
      listEl.innerHTML = '<p class="notice">' + t('home.allRejected') + '</p>' + renderRejectedList(result.rejected);
      bindCardOpen(listEl);
      bindDeleteButtons(listEl, renderHome);
      return;
    }
    if (result.error === 'NO_WEIGHTS') {
      listEl.innerHTML = '<p class="notice">' + t('home.noWeights') + '</p>';
      return;
    }

    // 1위는 짙은 hero 카드 + "가장 잘 맞음" 꼬리표, 나머지는 순위 숫자만.
    var html = result.ranked.map(function (r, i) {
      var sourceLink = r.job.sourceUrl
        ? '<a class="job-source-link" href="' + escapeHtml(r.job.sourceUrl) + '" target="_blank" rel="noopener">' + t('home.viewSource') + '</a>'
        : '';
      return '<li class="job-card' + (i === 0 ? ' hero' : '') + '" data-id="' + r.job.id + '">' +
        '<span class="job-rank">' + (i === 0 ? t('home.heroTag') : i + 1) + '</span>' +
        '<div class="job-main">' +
          '<span class="job-name">' + escapeHtml(r.job.name) + '</span>' +
          renderNeedsCheck(r.job) +
          factsHtml(jobFacts(r.job, r.raw)) +
          '<div class="job-foot">' +
            '<span class="job-wage">' + wageLabel() + ' ' + Math.round(r.raw.realWageWon).toLocaleString() + t('wage.won') + '</span>' +
            '<span class="job-score">' + Math.round(r.total) + '<i>' + t('score.suffix') + '</i></span>' +
          '</div>' +
          sourceLink +
        '</div>' +
        '<button type="button" class="job-delete-btn" data-id="' + r.job.id + '" aria-label="' + t('job.delete') + '">✕</button>' +
        '</li>';
    }).join('');

    if (result.ranked.length === 1) html += '<p class="hint">' + t('home.oneJobHint') + '</p>';
    html += renderRejectedList(result.rejected);
    listEl.innerHTML = '<ul class="job-cards">' + html + '</ul>' + renderRatePrompt();
    bindRatePrompt(listEl);

    var explain = JobScore.explainData(result.ranked, state.weights);
    explainEl.textContent = buildExplainSentence(explain);

    bindCardOpen(listEl);
    bindDeleteButtons(listEl, renderHome);
  }

  // 별점 안내 — 공고 3개 이상 비교해 본 사람에게 평생 한 번, 비모달 카드로만 묻는다.
  // 웹앱(TWA)이라 구글 인앱 리뷰 창을 못 쓰므로 스토어 페이지로 보낸다.
  // 정책: 보상 없음, 별점 높을 사람만 고르지 않음, 누르든 닫든 다시 묻지 않음.
  var PLAY_URL = 'https://play.google.com/store/apps/details?id=io.github.bjgb1004_afk.jobscore';
  function rateAsked() {
    try { return localStorage.getItem(STORAGE_KEYS.rateAsked) === '1'; } catch (e) { return true; }
  }
  function markRateAsked() {
    try { localStorage.setItem(STORAGE_KEYS.rateAsked, '1'); } catch (e) {}
  }
  function renderRatePrompt() {
    if (state.viewOnly || state.jobs.length < 3 || rateAsked()) return '';
    return '<div class="rate-card" id="rate-card"><p>' + t('rate.prompt') + '</p>' +
      '<div class="rate-actions"><a id="rate-card-go" href="' + PLAY_URL + '" target="_blank" rel="noopener">' + t('rate.link') + '</a>' +
      '<button type="button" id="rate-card-later">' + t('rate.later') + '</button></div></div>';
  }
  function bindRatePrompt(container) {
    var card = container.querySelector('#rate-card');
    if (!card) return;
    function done() { markRateAsked(); card.remove(); }
    container.querySelector('#rate-card-go').addEventListener('click', done);
    container.querySelector('#rate-card-later').addEventListener('click', done);
  }

  // 카드를 누르면 수정 화면. 전부 탈락한 경우에도 붙여야 한다 — 안 그러면 조건에 걸린 공고를
  // 고칠 길이 삭제밖에 없다(담아온 공고는 추정값 때문에 전부 탈락하는 일이 실제로 생긴다).
  function bindCardOpen(container) {
    container.querySelectorAll('.job-card').forEach(function (card) {
      card.addEventListener('click', function (e) {
        if (e.target.closest('.job-source-link') || e.target.closest('.job-delete-btn') || e.target.closest('.reject-delete-btn')) return;
        openJobForm(card.getAttribute('data-id'));
      });
    });
  }

  // 순위 목록(job-delete-btn)과 탈락 카드(reject-delete-btn) 둘 다 같은 공용 삭제 버튼 패턴.
  function bindDeleteButtons(container, onDeleted) {
    container.querySelectorAll('.job-delete-btn, .reject-delete-btn').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (deleteJobById(btn.getAttribute('data-id'))) onDeleted();
      });
    });
  }

  function renderRejectedList(rejected) {
    if (!rejected || rejected.length === 0) return '';
    return '<ul class="job-cards rejected">' + rejected.map(function (r) {
      var reasonText = r.reasons.map(function (reason) {
        return t('reason.' + reason.code, { actual: reason.actual, limit: reason.limit });
      }).join(', ');
      return '<li class="job-card rejected-card" data-id="' + r.job.id + '">' +
        '<span class="job-name">' + escapeHtml(r.job.name) + '</span>' +
        '<span class="reject-label">' + t('home.rejectedLabel') + '</span>' +
        '<span class="reject-reason">' + escapeHtml(reasonText) + '</span>' +
        // 담아온 공고는 퇴근시간 등이 추정값이라 그것 때문에 탈락하기 쉽다.
        // 탈락 카드에서도 "이 값은 추정"이라고 말해주지 않으면 고칠 생각을 못 한다.
        renderNeedsCheck(r.job) +
        '<button type="button" class="reject-delete-btn" data-id="' + r.job.id + '" aria-label="' + t('job.delete') + '">✕</button>' +
        '</li>';
    }).join('') + '</ul>';
  }

  function jobNameById(id) {
    var j = state.jobs.filter(function (x) { return x.id === id; })[0];
    return j ? j.name : '';
  }

  // 조사(이/가, 은/는, 과/와)는 언어별 문법이라 KO_JOSA(strings.ko.js)에 위임.
  // ponytail: 다른 언어 붙을 때 KO_JOSA가 없으면 빈 문자열 — 그 언어의 strings.*.js에서 필요하면 각자 구현.
  function josa(fn, word) {
    return (window.KO_JOSA && window.KO_JOSA[fn]) ? window.KO_JOSA[fn](word) : '';
  }

  function buildExplainSentence(explain) {
    if (!explain) return '';
    var topName = jobNameById(explain.topJobId);
    var best1 = t(LABEL_KEY[explain.bestKeys[0]]);
    var sentence;
    if (explain.bestKeys.length > 1) {
      sentence = t('explain.top2', {
        top: topName, topSubj: josa('subject', topName),
        best1: best1, best1And: josa('and', best1),
        best2: t(LABEL_KEY[explain.bestKeys[1]])
      });
    } else {
      sentence = t('explain.top1', { top: topName, topSubj: josa('subject', topName), best1: best1 });
    }
    if (explain.compareJobId) {
      var worst = t(LABEL_KEY[explain.worstKey]);
      sentence += t('explain.weakerThan', {
        worst: worst, worstTopic: josa('topic', worst),
        compare: jobNameById(explain.compareJobId)
      });
    }
    return sentence;
  }

  // ---------- 템플릿 (P6) ----------
  function applyTemplate(name) {
    if (name === 'custom') { showView('criteria'); return; }
    state.weights = clone(TEMPLATES[name]);
    persistWeights();
    showView('home');
  }

  // ---------- 내 기준 화면 (P2 + P3) ----------
  function renderCriteria() {
    JobScore.SCORE_KEYS.forEach(function (key) {
      var input = document.querySelector('[data-weight="' + key + '"]');
      if (input) input.value = state.weights[key] || 0;
      updateStarLabel(key);
    });
    document.getElementById('limit-minPay').value = state.limits.minPay == null ? '' : state.limits.minPay;
    document.getElementById('limit-maxEndTime').value = state.limits.maxEndTime || '';
    document.getElementById('limit-maxCommute').value = state.limits.maxCommute == null ? '' : state.limits.maxCommute;
    document.getElementById('limit-maxDays').value = state.limits.maxDays == null ? '' : state.limits.maxDays;

    document.getElementById('target-commute').value = state.targets.commuteTarget;
    document.getElementById('target-endTime').value = state.targets.endTimeTarget;
    document.getElementById('target-startTime').value = state.targets.startTimeTarget;
    document.getElementById('target-days').value = state.targets.daysTarget;

    renderCriteriaLiveRank();
  }

  function updateStarLabel(key) {
    var v = Math.max(0, Math.min(5, state.weights[key] || 0));
    var el = document.querySelector('[data-star-label="' + key + '"]');
    if (el) el.textContent = '★'.repeat(v) + '☆'.repeat(5 - v);
  }

  // P2 완료판정: 별 바꾸면 0.1초 내 순위 변경 — 기준 화면 안에 미리보기 순위를 띄워 즉시 보여준다.
  function renderCriteriaLiveRank() {
    var el = document.getElementById('criteria-live-rank');
    if (!el) return;
    var result = JobScore.rankJobs(state.jobs, state.weights, state.targets, state.limits, state.includeCommute);
    if (result.ranked.length === 0) { el.innerHTML = ''; return; }
    el.innerHTML = result.ranked.map(function (r, i) {
      return '<div class="live-rank-row"><span>' + (i + 1) + '. ' + escapeHtml(r.job.name) +
        '</span><span class="live-rank-score">' + Math.round(r.total) + t('score.suffix') + '</span>' +
        '<button type="button" class="job-delete-btn" data-id="' + r.job.id + '" aria-label="' + t('job.delete') + '">✕</button>' +
        '</div>';
    }).join('');
    bindDeleteButtons(el, renderCriteriaLiveRank);
  }

  function saveCriteria() {
    JobScore.SCORE_KEYS.forEach(function (key) {
      var input = document.querySelector('[data-weight="' + key + '"]');
      if (input) state.weights[key] = parseInt(input.value, 10) || 0;
    });
    state.limits.minPay = numOrNull(document.getElementById('limit-minPay').value);
    state.limits.maxEndTime = document.getElementById('limit-maxEndTime').value || null;
    state.limits.maxCommute = numOrNull(document.getElementById('limit-maxCommute').value);
    state.limits.maxDays = numOrNull(document.getElementById('limit-maxDays').value);

    var commuteTargetInput = parseInt(document.getElementById('target-commute').value, 10);
    state.targets.commuteTarget = isNaN(commuteTargetInput) ? JobScore.DEFAULT_TARGETS.commuteTarget : commuteTargetInput;
    state.targets.endTimeTarget = document.getElementById('target-endTime').value || JobScore.DEFAULT_TARGETS.endTimeTarget;
    state.targets.startTimeTarget = document.getElementById('target-startTime').value || JobScore.DEFAULT_TARGETS.startTimeTarget;
    var daysTargetInput = parseInt(document.getElementById('target-days').value, 10);
    state.targets.daysTarget = isNaN(daysTargetInput) ? JobScore.DEFAULT_TARGETS.daysTarget : daysTargetInput;

    persistWeights(); persistLimits(); persistTargets();
    showView('home');
  }

  // ---------- 공고 등록 폼 (P1) ----------
  // score.js가 월급=만원 단위, 시급·일급=원 단위로 계산하므로(monthlyPayWon 참고) 입력창
  // 옆에 단위를 보여줘야 사람이 헷갈려서 10000배 틀린 값을 넣는 걸 막을 수 있다.
  function updatePayUnitLabel() {
    var isMonthly = document.getElementById('jf-payType').value === 'monthly';
    document.getElementById('jf-payUnit').textContent = t(isMonthly ? 'unit.manwon' : 'unit.won');
  }

  // prefill: 공유하기로 들어온 공고를 파싱한 값(shareParse 결과). 새 공고(id 없음)일 때만 쓰임.
  function openJobForm(id, prefill) {
    state.editingJobId = id || null;
    var job = id ? state.jobs.filter(function (j) { return j.id === id; })[0] : null;
    state.draftSourceUrl = job ? job.sourceUrl : (prefill && prefill.sourceUrl) || null;
    document.getElementById('jf-name').value = job ? job.name : (prefill && prefill.name) || '';
    document.getElementById('jf-payAmount').value = job ? job.pay.amount : (prefill && prefill.payAmount) || '';
    document.getElementById('jf-payType').value = job ? job.pay.unit : (prefill && prefill.payType) || 'monthly';
    updatePayUnitLabel();
    document.getElementById('jf-start').value = job ? job.start : (prefill && prefill.start) || '09:00';
    document.getElementById('jf-end').value = job ? job.end : (prefill && prefill.end) || '18:00';
    document.getElementById('jf-days').value = job ? job.daysPerWeek : (prefill && prefill.daysPerWeek) || 5;
    document.getElementById('jf-commute').value = job ? job.commuteMin : '';
    document.getElementById('jf-break').value = job ? job.breakMin : '';
    document.getElementById('jf-intensity').value = job ? job.intensity : 'normal';
    document.getElementById('jf-employmentType').value = job ? job.employmentType : 'regular';
    document.getElementById('jf-insurance').checked = job ? !!job.insurance : false;
    document.getElementById('jf-weekendWork').checked = job ? !!job.weekendWork : false;
    var src = job || prefill || {};
    document.getElementById('jf-shift').value = src.shift || '';
    document.getElementById('jf-bonus').value = typeof src.bonusPct === 'number' ? src.bonusPct : '';
    document.getElementById('jf-dorm').checked = !!src.dorm;
    document.getElementById('jf-shuttle').checked = !!src.shuttle;
    document.getElementById('jf-conversion').checked = !!src.conversion;
    document.getElementById('jf-delete').hidden = !job;
    document.getElementById('jf-paste').value = '';
    document.getElementById('jf-paste-result').textContent = '';
    clearFormErrors();
    showView('jobform');
  }

  // 공유 인텐트로는 급여·근무시간이 안 넘어오는 경우가 대부분이다(구인앱이 링크만 보내거나,
  // 사람인처럼 자체 공유창을 써서 아예 목록에 안 뜬다). 그래서 공고 화면에서 복사한 텍스트를
  // 직접 붙여넣어 같은 파서로 채우는 경로를 둔다 — 정보가 실제로 있는 유일한 출처가 화면 텍스트다.
  function applyPastedText() {
    var resultEl = document.getElementById('jf-paste-result');
    var text = document.getElementById('jf-paste').value.trim();
    if (!text) { resultEl.textContent = ''; return; }

    var parsed = ShareParse.parse({ title: '', text: text, url: '' });
    var filled = [];
    function fill(id, value, labelKey) {
      if (value == null || value === '') return;
      document.getElementById(id).value = value;
      filled.push(t(labelKey));
    }
    fill('jf-name', parsed.name, 'job.name');
    if (parsed.payAmount != null) {
      document.getElementById('jf-payType').value = parsed.payType;
      fill('jf-payAmount', parsed.payAmount, 'job.pay');
      updatePayUnitLabel();
    }
    fill('jf-start', parsed.start, 'job.start');
    fill('jf-end', parsed.end, 'job.end');
    fill('jf-days', parsed.daysPerWeek, 'job.days');
    fill('jf-shift', parsed.shift, 'job.shift');
    fill('jf-bonus', parsed.bonusPct, 'job.bonus');
    ['dorm', 'shuttle', 'conversion'].forEach(function (k) {
      if (!parsed[k]) return;
      document.getElementById('jf-' + k).checked = true;
      filled.push(t('perk.' + k));
    });
    if (parsed.sourceUrl) state.draftSourceUrl = parsed.sourceUrl;

    resultEl.textContent = filled.length
      ? t('job.paste.filled', { fields: filled.join(', ') })
      : t('job.paste.nothing');
  }

  function clearFormErrors() {
    document.querySelectorAll('.field-error').forEach(function (el) { el.textContent = ''; });
  }

  function validateJobForm() {
    clearFormErrors();
    var ok = true;
    function requireField(fieldId, errId) {
      if (!document.getElementById(fieldId).value) {
        document.getElementById(errId).textContent = t('job.validation.required');
        ok = false;
      }
    }
    requireField('jf-name', 'jf-name-err');
    requireField('jf-payAmount', 'jf-payAmount-err');
    requireField('jf-start', 'jf-start-err');
    requireField('jf-end', 'jf-end-err');
    requireField('jf-commute', 'jf-commute-err');

    var payVal = document.getElementById('jf-payAmount').value;
    if (payVal && (isNaN(Number(payVal)) || Number(payVal) < 0)) {
      document.getElementById('jf-payAmount-err').textContent = t('job.validation.number'); ok = false;
    }
    var commuteVal = document.getElementById('jf-commute').value;
    if (commuteVal && (isNaN(Number(commuteVal)) || Number(commuteVal) < 0)) {
      document.getElementById('jf-commute-err').textContent = t('job.validation.number'); ok = false;
    }
    return ok;
  }

  function saveJobForm() {
    if (!validateJobForm()) return;
    var job = {
      id: state.editingJobId || uid(),
      name: document.getElementById('jf-name').value.trim(),
      pay: { amount: Number(document.getElementById('jf-payAmount').value), unit: document.getElementById('jf-payType').value },
      start: document.getElementById('jf-start').value,
      end: document.getElementById('jf-end').value,
      daysPerWeek: parseInt(document.getElementById('jf-days').value, 10) || 5,
      commuteMin: Number(document.getElementById('jf-commute').value),
      breakMin: parseInt(document.getElementById('jf-break').value, 10) || 0,
      intensity: document.getElementById('jf-intensity').value,
      employmentType: document.getElementById('jf-employmentType').value,
      insurance: document.getElementById('jf-insurance').checked,
      weekendWork: document.getElementById('jf-weekendWork').checked,
      shift: document.getElementById('jf-shift').value,
      bonusPct: numOrNull(document.getElementById('jf-bonus').value),
      dorm: document.getElementById('jf-dorm').checked,
      shuttle: document.getElementById('jf-shuttle').checked,
      conversion: document.getElementById('jf-conversion').checked,
      sourceUrl: state.draftSourceUrl || null
    };
    if (state.editingJobId) {
      state.jobs = state.jobs.map(function (j) { return j.id === job.id ? job : j; });
    } else {
      state.jobs.push(job);
    }
    persistJobs();
    state.editingJobId = null;
    showView('home');
  }

  // 등록폼의 삭제 버튼(state.editingJobId)과 탈락 카드의 바로삭제(id 직접 전달)가 공용으로 쓴다.
  function deleteJobById(id) {
    var job = state.jobs.filter(function (j) { return j.id === id; })[0];
    if (job && !confirm(t('job.deleteConfirm', { name: job.name }))) return false;
    state.jobs = state.jobs.filter(function (j) { return j.id !== id; });
    persistJobs();
    return true;
  }

  function deleteJob() {
    if (!state.editingJobId) return;
    if (!deleteJobById(state.editingJobId)) return;
    state.editingJobId = null;
    showView('home');
  }

  // ---------- 공고 찾기 (공공기관 채용공고) ----------
  // 앱은 서버가 없다(정적 사이트). 그래서 공공데이터 API를 브라우저에서 직접 부르지 않고,
  // GitHub Actions가 하루 한 번 받아 커밋해둔 data/jobs.json만 읽는다 — 인증키가 앱에 안 들어간다.
  function openFeed() {
    if (state.feed || state.feedState === 'loading') { renderFeed(); return; }
    state.feedState = 'loading';
    renderFeed();
    fetch('./data/jobs.json')
      .then(function (res) { if (!res.ok) throw new Error('http ' + res.status); return res.json(); })
      .then(function (data) { state.feed = data; state.feedState = 'idle'; })
      .catch(function () { state.feedState = 'error'; })
      .then(function () { renderFeed(); });
  }

  function jobBySourceUrl(url) {
    if (!url) return null;
    return state.jobs.filter(function (j) { return j.sourceUrl === url; })[0] || null;
  }

  // ---------- 공고 찾기 보조 ----------
  var DOW = ['일', '월', '화', '수', '목', '금', '토'];
  function shortDate(ymd) {
    var d = new Date(ymd + 'T00:00:00Z');
    if (isNaN(d)) return ymd || '';
    return (d.getUTCMonth() + 1) + '/' + d.getUTCDate() + '(' + DOW[d.getUTCDay()] + ')';
  }
  // "서울특별시 중구 동호로8다길 22" → "서울 중구". 카드에선 어느 동네인지만 보이면 된다.
  function shortPlace(addr) {
    if (!addr) return '';
    var parts = String(addr).split(/\s+/);
    var sido = (parts[0] || '').replace(/(특별자치시|특별자치도|특별시|광역시|도)$/, '');
    return [sido, parts[1] || ''].join(' ').trim();
  }
  var FEED_FILTERS = ['recommended', 'regular', 'all', 'urgent'];
  // 의사·약사 같은 면허 직종은 연봉이 높아 위로 올라오지만 대부분의 사용자와 무관하다 — 추천에서 뺀다.
  var LICENSED = /전공의|레지던트|약무직|약제직|전문의|전담의|의사직|공중보건의|의사\s*\(|의사\s*채용|약사|수의사|변호사|한의사|치과의사/;
  // 임원·기관장 공모도 연봉이 높아 위로 오지만 일반 구직과 무관하다.
  var EXECUTIVE = /임원|상임이사|비상임|이사장|사장\s*(공모|초빙)|원장\s*(공모|초빙)|본부장\s*(공모|초빙)|감사\s*(공모|초빙)|초빙/;
  function isLicensed(it) {
    var text = (it.title || '') + ' ' + (it.field || '');
    return LICENSED.test(text) || EXECUTIVE.test(text);
  }
  // 추천 = 정규직(무기계약 포함)이고, 이름 있는 공공기관(알리오)이거나 연봉이 2,600만원 이상인 공고.
  function isRecommended(it) {
    if (it.emp !== 'regular' || isLicensed(it)) return false;
    if (it.src === 'alio') return it.edu !== '석·박사'; // 연구직(석·박사 전용)은 대부분과 무관
    return typeof it.incomeWon === 'number' && it.incomeWon >= 26000000;
  }
  function feedFilterMatch(it, today, filter) {
    switch (filter) {
      case 'recommended': return isRecommended(it);
      case 'regular': return it.emp === 'regular' && !isLicensed(it);
      case 'urgent': return FeedImport.daysLeft(it.end, today) <= 3;
      default: return true;
    }
  }
  // 추천·정규직은 '좋아 보이는 순'(공공기관 → 연봉 높은 순 → 마감 빠른 순), 전체·마감임박은 마감순.
  function feedSort(list, filter) {
    if (filter !== 'recommended' && filter !== 'regular') return list;
    return list.slice().sort(function (a, b) {
      var aa = a.src === 'alio' ? 1 : 0, bb = b.src === 'alio' ? 1 : 0;
      if (aa !== bb) return bb - aa;
      var ai = a.incomeWon || 0, bi = b.incomeWon || 0;
      if (ai !== bi) return bi - ai;
      if ((b.headcount || 0) !== (a.headcount || 0)) return (b.headcount || 0) - (a.headcount || 0);
      return String(a.end).localeCompare(String(b.end));
    });
  }
  function fmtIncome(it) {
    // '2800만원 이상' → '2,800만원 이상'. 숫자에 쉼표만 넣어 한눈에 읽히게.
    return String(it.income || '').replace(/\d{4,}/g, function (n) { return Number(n).toLocaleString(); });
  }
  function feedHeadline(it) {
    if (it.src === 'alio') {
      var parts = [it.jobType || t('feed.filter.regular')];
      if (it.headcount) parts.push(t('feed.headcount', { n: it.headcount }));
      return parts.join(' · ');
    }
    return it.income ? t('feed.fact.income', { income: fmtIncome(it) }) : '';
  }
  function feedFacts(it) {
    var facts = [];
    if (it.src === 'alio') {
      var who = [it.edu, it.career].filter(Boolean).join(' · ');
      if (who) facts.push(who);
      if (it.field) facts.push(t('feed.fact.field', { field: it.field }));
      if (it.addr) facts.push(t('feed.fact.place', { place: it.addr }));
    } else {
      var kind = [it.jobType, it.field].filter(Boolean).join(' · ');
      if (kind) facts.push(kind);
      var place = shortPlace(it.addr);
      if (place) facts.push(t('feed.fact.place', { place: place }));
    }
    if (it.end) facts.push(t('feed.fact.end', { date: shortDate(it.end) }));
    return facts;
  }
  function renderFeedFilters(all, today) {
    var el = document.getElementById('feed-filters');
    if (!el) return;
    el.innerHTML = FEED_FILTERS.map(function (f) {
      var n = all.filter(function (it) { return feedFilterMatch(it, today, f); }).length;
      var on = f === state.feedFilter;
      return '<button type="button" class="chip' + (on ? ' active' : '') + '" data-feed-filter="' + f + '" aria-pressed="' + on + '">' +
        t('feed.filter.' + f) + ' <b>' + n + '</b></button>';
    }).join('');
    el.querySelectorAll('[data-feed-filter]').forEach(function (btn) {
      btn.addEventListener('click', function () { state.feedFilter = btn.getAttribute('data-feed-filter'); renderFeed(); });
    });
  }

  function renderFeed() {
    var listEl = document.getElementById('feed-list');
    var sourceEl = document.getElementById('feed-source');
    var selEl = document.getElementById('feed-sido');

    if (state.feedState === 'loading') { listEl.innerHTML = '<p class="empty">' + t('feed.loading') + '</p>'; return; }
    if (state.feedState === 'error' || !state.feed) { listEl.innerHTML = '<p class="notice">' + t('feed.error') + '</p>'; return; }

    var regions = state.feed.regions || {};
    var codes = Object.keys(regions);
    if (!state.feedSido || codes.indexOf(state.feedSido) < 0) state.feedSido = codes[0] || null;
    if (selEl.options.length !== codes.length) {
      selEl.innerHTML = codes.map(function (c) {
        return '<option value="' + escapeHtml(c) + '">' + escapeHtml(regions[c]) + '</option>';
      }).join('');
    }
    selEl.value = state.feedSido;

    // 공공데이터는 출처 표시가 이용 조건이다 — 선택이 아니다.
    sourceEl.textContent = t('feed.source', { source: state.feed.source || '', updated: state.feed.updated || '' });

    // JSON이 최대 하루 묵을 수 있어 렌더 시점에도 마감 지난 건을 거른다.
    var today = FeedImport.todayKST();
    var all = FeedImport.visibleItems(state.feed.items, state.feedSido, today);
    var urgentCount = all.filter(function (it) { return FeedImport.daysLeft(it.end, today) <= 3; }).length;
    renderFeedFilters(all, today);
    var items = feedSort(all.filter(function (it) { return feedFilterMatch(it, today, state.feedFilter); }), state.feedFilter);

    // 로동자식 머리말: "날짜 · 지역 · 몇 건 · 급한 건" 한 줄이면 오늘 볼 게 얼마인지 바로 안다.
    var summary = '<p class="feed-summary">' + escapeHtml(t('feed.summary', {
      date: shortDate(today), region: regions[state.feedSido] || '', count: all.length
    })) + (urgentCount ? '<span class="feed-summary-urgent">' + escapeHtml(t('feed.summaryUrgent', { count: urgentCount })) + '</span>' : '') + '</p>';

    if (!all.length) { listEl.innerHTML = '<p class="empty">' + t('feed.empty') + '</p>'; return; }
    if (!items.length) { listEl.innerHTML = summary + '<p class="empty">' + t('feed.filterEmpty') + '</p>'; return; }

    var anyAdded = false;
    var html = items.map(function (it, idx) {
      var left = FeedImport.daysLeft(it.end, today);
      // 추천 탭 맨 위 3건은 '오늘의 추천'으로 묶어 보여준다 — 다 훑지 않아도 볼 게 생긴다.
      var lead = '';
      if (state.feedFilter === 'recommended' && items.length > 3) {
        if (idx === 0) lead = '<li class="feed-section">' + t('feed.todayPick') + '</li>';
        if (idx === 3) lead = '<li class="feed-section">' + t('feed.more') + '</li>';
      }
      var added = !!jobBySourceUrl(it.url);
      if (added) anyAdded = true;
      var wageHtml = feedWageHtml(it);
      var action = it.incomeWon === 0
        ? '<span class="feed-unpaid">' + t('feed.unpaid') + '</span>'   // 무급은 점수로 견줄 게 없다
        : '<button type="button" class="feed-add-btn" data-feed-id="' + escapeHtml(it.id) + '"' +
          (added ? ' disabled>' + t('feed.added') : '>' + t('feed.add')) + '</button>';
      return lead + '<li class="feed-card' + (it.src === 'alio' ? ' alio' : '') + '">' +
        '<div class="feed-head">' +
          '<span class="feed-dday' + (left <= 3 ? ' urgent' : '') + '">' +
            (left === 0 ? t('feed.ddayToday') : t('feed.dday', { days: left })) + '</span>' +
          '<span class="feed-org">' + escapeHtml(it.org) + '</span>' +
        '</div>' +
        '<p class="feed-title">' + escapeHtml(it.title) + '</p>' +
        (feedHeadline(it) ? '<p class="feed-headline">' + escapeHtml(feedHeadline(it)) + '</p>' : '') +
        factsHtml(feedFacts(it)) +
        wageHtml +
        '<div class="feed-actions">' +
          (it.url ? '<a class="job-source-link" href="' + escapeHtml(it.url) + '" target="_blank" rel="noopener">' + t('home.viewSource') + '</a>' : '') +
          '<span class="feed-btns">' +
            (wageHtml ? '<button type="button" class="feed-share-btn" data-feed-share="' + escapeHtml(it.id) + '">' + t('feed.share') + '</button>' : '') +
            action +
          '</span>' +
        '</div>' +
        '</li>';
    }).join('');

    listEl.innerHTML = summary +
      '<ul class="feed-cards">' + html + '</ul>' +
      (anyAdded ? '<p class="hint">' + t('feed.addedToast') + '</p>' : '');

    listEl.querySelectorAll('.feed-add-btn').forEach(function (btn) {
      btn.addEventListener('click', function () { addFromFeed(btn.getAttribute('data-feed-id')); });
    });
    listEl.querySelectorAll('.feed-share-btn').forEach(function (btn) {
      btn.addEventListener('click', function () { shareFeedItem(btn.getAttribute('data-feed-share')); });
    });
  }

  // 카드에 보여줄 실질시급. 급여 미기재·무급이면 빈 문자열(→ 공유 버튼도 안 나옴).
  function wageLabelFor(it, est) {
    var key = it.incomeBound === 'min' ? 'feed.wageRealMin' : it.incomeBound === 'max' ? 'feed.wageRealMax' : 'feed.wageReal';
    return t(key, { won: Math.round(est.realWon).toLocaleString() });
  }

  function feedWageHtml(it) {
    var est = FeedImport.estimateWage(it, state.feedCommute);
    if (!est) return '';
    var basis = state.feedCommute > 0
      ? t('feed.wageBasis', { nominal: Math.round(est.nominalWon).toLocaleString(), min: state.feedCommute })
      : t('feed.wageBasisNoCommute', { nominal: Math.round(est.nominalWon).toLocaleString() });
    return '<p class="feed-wage">' + wageLabelFor(it, est) + '</p>' +
           '<p class="feed-wage-basis">' + escapeHtml(basis) + '</p>';
  }

  // ---------- 공고 한 건 공유 (결과 문구 + Play 링크) ----------
  // referrer의 utm은 Play Console 획득 보고서에서 '공유로 설치된 수'를 가려내려는 것. 개인정보는 싣지 않는다.
  var SHARE_URL = PLAY_URL + '&referrer=' + encodeURIComponent('utm_source=app_share&utm_medium=feed_card&utm_campaign=wage_card');

  function shareFeedItem(id) {
    var it = ((state.feed && state.feed.items) || []).filter(function (i) { return i.id === id; })[0];
    var est = it && FeedImport.estimateWage(it, state.feedCommute);
    if (!it || !est) return;
    var text = t('feed.shareText', {
      org: it.org && (it.title || '').indexOf(it.org) !== 0 ? it.org + ' ' : '', // 제목이 기관명으로 시작하면 중복이라 뺀다
      title: it.title || '',
      income: it.income || '',
      wage: wageLabelFor(it, est),
      commute: state.feedCommute > 0 ? t('feed.shareCommute', { min: state.feedCommute }) : ''
    });
    var msgEl = document.getElementById('feed-share-msg');
    if (msgEl) msgEl.textContent = '';
    if (navigator.share) {
      navigator.share({ text: text, url: SHARE_URL }).catch(function () {});
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text + '\n' + SHARE_URL).then(function () {
        if (msgEl) msgEl.textContent = t('feed.shareCopied');
      }).catch(function () {});
    }
  }

  // 등록 폼을 거치지 않으므로, 폼이 보장하던 유효성을 feedImport.js가 대신 지킨다.
  function addFromFeed(id) {
    var item = ((state.feed && state.feed.items) || []).filter(function (i) { return i.id === id; })[0];
    if (!item || jobBySourceUrl(item.url)) return;
    state.jobs.push(FeedImport.buildJob(item, uid(), { commuteOneWayMin: state.feedCommute / 2 }));
    persistJobs();
    renderFeed();
  }

  // ---------- 나란히 비교 (P5) ----------
  function renderCompare() {
    var result = JobScore.rankJobs(state.jobs, state.weights, state.targets, state.limits, state.includeCommute);
    var el = document.getElementById('compare-table-wrap');
    if (result.ranked.length === 0) {
      el.innerHTML = '<p class="empty">' + t('compare.empty') + '</p>';
      return;
    }
    var rows = [
      { label: t('compare.pay'), get: function (r) { return Math.round(r.raw.monthlyPayWon / 10000) + t('unit.manwon'); }, val: function (r) { return r.raw.monthlyPayWon; } },
      { label: wageLabel(), get: function (r) { return Math.round(r.raw.realWageWon).toLocaleString() + t('wage.won'); }, val: function (r) { return r.raw.realWageWon; } },
      { label: t('compare.workTime'), get: function (r) { return r.job.start + '~' + r.job.end; } },
      { label: t('compare.commute'), get: function (r) { return r.job.commuteMin + t('unit.min'); }, val: function (r) { return -r.job.commuteMin; } },
      { label: t('compare.days'), get: function (r) { return r.job.daysPerWeek + t('unit.day'); } },
      { label: t('compare.intensity'), get: function (r) { return t('intensity.' + r.job.intensity); } },
      { label: t('compare.weekendWork'), get: function (r) { return t(r.job.weekendWork ? 'unit.yes' : 'unit.no'); } }
    ];
    // 현장직 조건은 하나라도 적힌 공고가 있을 때만 행을 만든다 — 사무직끼리 비교할 땐 빈 줄만 늘어난다.
    var any = function (fn) { return result.ranked.some(function (r) { return fn(r.job); }); };
    var unknown = '<span class="muted">' + t('compare.unknown') + '</span>';
    if (any(function (j) { return j.shift; })) rows.push({ label: t('compare.shift'), get: function (r) { return r.job.shift ? t('shift.' + r.job.shift) : unknown; } });
    if (any(function (j) { return typeof j.bonusPct === 'number'; })) rows.push({ label: t('compare.bonus'), get: function (r) { return typeof r.job.bonusPct === 'number' ? r.job.bonusPct + '%' : unknown; } });
    if (any(function (j) { return perkLabels(j).length; })) rows.push({ label: t('compare.perks'), get: function (r) { var p = perkLabels(r.job); return p.length ? escapeHtml(p.join(', ')) : unknown; } });
    var head = '<tr><th></th>' + result.ranked.map(function (r) { return '<th>' + escapeHtml(r.job.name) + '</th>'; }).join('') + '</tr>';
    // 줄마다 가장 좋은 값을 진하게 — 표를 다 읽지 않아도 어느 공고가 어디서 앞서는지 보인다.
    var body = rows.map(function (row) {
      var best = null;
      if (row.val && result.ranked.length > 1) {
        var vals = result.ranked.map(row.val);
        var top = Math.max.apply(null, vals);
        if (vals.filter(function (v) { return v === top; }).length < vals.length) best = top;
      }
      return '<tr><th>' + row.label + '</th>' + result.ranked.map(function (r) {
        var isBest = best !== null && row.val(r) === best;
        return '<td' + (isBest ? ' class="best"' : '') + '>' + row.get(r) + '</td>';
      }).join('') + '</tr>';
    }).join('');
    var scoreRow = '<tr class="total-row"><th>' + t('compare.total') + '</th>' + result.ranked.map(function (r) {
      return '<td><div class="bar"><div class="bar-fill" style="width:' + Math.round(r.total) + '%"></div></div>' + Math.round(r.total) + t('score.suffix') + '</td>';
    }).join('') + '</tr>';
    var deleteRow = '<tr><th></th>' + result.ranked.map(function (r) {
      return '<td><button type="button" class="job-delete-btn" data-id="' + r.job.id + '" aria-label="' + t('job.delete') + '">✕</button></td>';
    }).join('') + '</tr>';
    el.innerHTML = '<table class="compare-table"><thead>' + head + '</thead><tbody>' + body + scoreRow + deleteRow + '</tbody></table>';
    var hint = document.getElementById('compare-scroll-hint');
    if (hint) hint.hidden = el.scrollWidth <= el.clientWidth;
    bindDeleteButtons(el, renderCompare);
  }

  // ---------- 임금계산기 ----------
  // calc-type이 시급/일급이면 '원' 단위 입력, 월급/연봉이면 '만원' 단위 입력
  // (등록폼의 updatePayUnitLabel과 같은 이유 — 숫자를 1만배 잘못 넣는 실수를 막음).
  function updateCalcUnitLabel() {
    var type = document.getElementById('calc-type').value;
    var isWon = type === 'hourly' || type === 'daily';
    document.getElementById('calc-amount-unit').textContent = t(isWon ? 'unit.won' : 'unit.manwon');
  }

  function won(n) { return Math.round(n).toLocaleString() + t('wage.won'); }

  function runCalculator() {
    document.getElementById('calc-amount-err').textContent = '';
    var amountInput = document.getElementById('calc-amount').value;
    if (!amountInput) {
      document.getElementById('calc-amount-err').textContent = t('job.validation.required');
      return;
    }
    if (isNaN(Number(amountInput)) || Number(amountInput) < 0) {
      document.getElementById('calc-amount-err').textContent = t('job.validation.number');
      return;
    }
    var type = document.getElementById('calc-type').value;
    var isManwon = type === 'monthly' || type === 'annual';
    var amount = Number(amountInput) * (isManwon ? 10000 : 1);
    var hoursPerDay = Number(document.getElementById('calc-hoursPerDay').value) || 0;
    var daysPerWeek = Number(document.getElementById('calc-daysPerWeek').value) || 0;
    var dependents = parseInt(document.getElementById('calc-dependents').value, 10) || 1;
    var taxFree = Number(document.getElementById('calc-taxFree').value) || 0;
    var otHours = Number(document.getElementById('calc-otHours').value) || 0;
    var holHoursPerDay = Number(document.getElementById('calc-holHoursPerDay').value) || 0;
    var holDays = Number(document.getElementById('calc-holDays').value) || 0;

    var converted = WageCalc.convertAll({ type: type, amount: amount, hoursPerDay: hoursPerDay, daysPerWeek: daysPerWeek });
    // 가산수당은 기본급에서 역산한 통상시급 기준. 세전 총액에 더해야 4대보험·세금도 같이 늘어난다.
    var extra = WageCalc.extraPay(converted.hourly, { overtimeHours: otHours, holidayHoursPerDay: holHoursPerDay, holidayDays: holDays });
    var grossMonthly = converted.monthly + extra.total;
    var net = WageCalc.netPay(grossMonthly, dependents, null, taxFree);

    var el = document.getElementById('calc-result');
    el.hidden = false;
    el.innerHTML =
      '<h3>' + t('calc.result.pretaxTitle') + '</h3>' +
      '<div class="calc-row"><span>' + t('calc.result.hourly') + '</span><span>' + won(converted.hourly) + '</span></div>' +
      '<div class="calc-row"><span>' + t('calc.result.daily') + '</span><span>' + won(converted.daily) + '</span></div>' +
      '<div class="calc-row"><span>' + t('calc.result.monthly') + '</span><span>' + won(converted.monthly) + '</span></div>' +
      '<div class="calc-row"><span>' + t('calc.result.annual') + '</span><span>' + won(converted.annual) + '</span></div>' +
      (extra.total > 0
        ? '<h3>' + t('calc.result.extraTitle') + '</h3>' +
          '<div class="calc-row"><span>' + t('calc.result.overtime') + '</span><span>+' + won(extra.overtime) + '</span></div>' +
          '<div class="calc-row"><span>' + t('calc.result.holiday') + '</span><span>+' + won(extra.holiday) + '</span></div>' +
          '<div class="calc-row net"><span>' + t('calc.result.grossTotal') + '</span><span>' + won(grossMonthly) + '</span></div>'
        : '') +
      '<h3>' + t('calc.result.deductionTitle') + '</h3>' +
      '<div class="calc-row"><span>' + t('calc.result.insurance') + '</span><span>-' + won(net.insurance.total) + '</span></div>' +
      '<div class="calc-row"><span>' + t('calc.result.tax') + '</span><span>-' + won(net.tax.total) + '</span></div>' +
      '<div class="calc-row net"><span>' + t('calc.result.net') + '</span><span>' + won(net.net) + '</span></div>';
  }

  // ---------- 백업/복원 (P7) ----------
  function exportBackup() {
    var data = { jobs: state.jobs, weights: state.weights, limits: state.limits, targets: state.targets, savedAt: new Date().toISOString() };
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = 'jobscale-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
    alert(t('backup.exportDone'));
  }

  function importBackup(file) {
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(reader.result);
        if (!Array.isArray(data.jobs)) throw new Error('invalid');
        state.jobs = sanitizeJobs(data.jobs);
        state.weights = clampWeights(data.weights);
        state.limits = data.limits || clone(DEFAULT_LIMITS);
        state.targets = data.targets || clone(JobScore.DEFAULT_TARGETS);
        persistJobs(); persistWeights(); persistLimits(); persistTargets();
        alert(t('backup.importDone'));
        showView('home');
      } catch (e) {
        alert(t('backup.importError'));
      }
    };
    reader.readAsText(file);
  }

  // ---------- 링크 공유 (P7) — 서버 없이 URL 해시에 데이터를 담는다 ----------
  function buildShareLink() {
    var data = { jobs: state.jobs, weights: state.weights, limits: state.limits, targets: state.targets };
    var encoded = encodeURIComponent(btoa(unescape(encodeURIComponent(JSON.stringify(data)))));
    return location.origin + location.pathname + '#share=' + encoded;
  }

  function shareResult() {
    var link = buildShareLink();
    if (navigator.share) {
      navigator.share({ title: t('app.title'), url: link }).catch(function () {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(link).then(function () { alert(t('share.copied')); });
    } else {
      prompt(t('share.link'), link);
    }
  }

  function loadFromShareHash() {
    var m = location.hash.match(/share=([^&]+)/);
    if (!m) return false;
    try {
      var json = decodeURIComponent(escape(atob(decodeURIComponent(m[1]))));
      var data = JSON.parse(json);
      state.jobs = sanitizeJobs(data.jobs);
      state.weights = clampWeights(data.weights);
      state.limits = data.limits || clone(DEFAULT_LIMITS);
      state.targets = data.targets || clone(JobScore.DEFAULT_TARGETS);
      state.viewOnly = true;
      document.getElementById('share-banner').hidden = false;
      return true;
    } catch (e) { return false; }
  }

  // ---------- 공유 받기 (다른 앱의 "공유하기" → 공고 등록 폼 자동 채움) ----------
  // manifest.json의 share_target(GET)이 index.html?title=&text=&url= 형태로 전달함.
  // 파싱은 shareParse.js(순수함수, 별도 테스트 있음)에 위임 — 여기선 폼에 꽂는 것만 담당.
  function handleIncomingShare() {
    var params = new URLSearchParams(location.search);
    if (!params.has('title') && !params.has('text') && !params.has('url')) return;
    var prefill = ShareParse.parse({
      title: params.get('title') || '',
      text: params.get('text') || '',
      url: params.get('url') || ''
    });
    history.replaceState(null, '', location.pathname + location.hash);
    openJobForm(null, prefill);
  }

  // ---------- 초기화 ----------
  // 저장된 공고가 하나도 없는 첫 실행은 빈 홈 대신 '공고 찾기'(바로 결과가 보임)로 시작한다. 한 번만.
  // 공유 링크로 열었거나 다른 앱에서 공유받아 폼이 열린 경우엔 건드리지 않는다.
  function maybeLandOnFeed() {
    var params = new URLSearchParams(location.search);
    var incoming = params.has('title') || params.has('text') || params.has('url');
    if (state.viewOnly || incoming || state.jobs.length > 0) return;
    try { if (localStorage.getItem(STORAGE_KEYS.feedLanded) === '1') return; } catch (e) { return; }
    try { localStorage.setItem(STORAGE_KEYS.feedLanded, '1'); } catch (e) {}
    showView('feed');
  }

  function populateSelect(id, values, prefix) {
    var sel = document.getElementById(id);
    sel.innerHTML = values.map(function (v) { return '<option value="' + v + '">' + t(prefix + v) + '</option>'; }).join('');
  }

  function init() {
    applyI18n();
    loadFromShareHash();
    populateSelect('jf-intensity', JobScore.INTENSITY_LEVELS, 'intensity.');
    populateSelect('jf-employmentType', JobScore.EMPLOYMENT_TYPES, 'employment.');
    populateSelect('jf-shift', ['', 'day', 'two', 'three2', 'four2', 'three', 'four3'], 'shift.');

    document.querySelectorAll('[data-nav]').forEach(function (btn) {
      btn.addEventListener('click', function () { showView(btn.getAttribute('data-nav')); });
    });
    document.querySelectorAll('[data-template]').forEach(function (btn) {
      btn.addEventListener('click', function () { applyTemplate(btn.getAttribute('data-template')); });
    });
    document.getElementById('add-job-btn').addEventListener('click', function () { openJobForm(null); });
    document.getElementById('criteria-save-btn').addEventListener('click', saveCriteria);
    document.getElementById('jobform-save-btn').addEventListener('click', saveJobForm);
    document.getElementById('jobform-cancel-btn').addEventListener('click', function () { showView('home'); });
    document.getElementById('jf-delete').addEventListener('click', deleteJob);
    document.getElementById('jf-payType').addEventListener('change', updatePayUnitLabel);
    document.getElementById('jf-paste-apply').addEventListener('click', applyPastedText);
    var commuteOpt = document.getElementById('opt-includeCommute');
    commuteOpt.checked = state.includeCommute;
    commuteOpt.addEventListener('change', function () {
      state.includeCommute = commuteOpt.checked;
      persist(STORAGE_KEYS.includeCommute, state.includeCommute);
      renderCriteria();
    });
    document.getElementById('feed-sido').addEventListener('change', function (e) {
      state.feedSido = e.target.value;
      // 지역 선택은 내 비교 데이터가 아니라 화면 설정이다 — 공유 링크 열람 중에도
      // persist()의 "덮어쓸까요?" 확인을 띄우지 않고 바로 기억한다.
      try { localStorage.setItem(STORAGE_KEYS.feedSido, JSON.stringify(state.feedSido)); } catch (err) {}
      renderFeed();
    });
    document.getElementById('calc-type').addEventListener('change', updateCalcUnitLabel);
    document.getElementById('calc-submit-btn').addEventListener('click', runCalculator);
    updateCalcUnitLabel();

    JobScore.SCORE_KEYS.forEach(function (key) {
      var input = document.querySelector('[data-weight="' + key + '"]');
      if (input) input.addEventListener('input', function () {
        state.weights[key] = parseInt(input.value, 10) || 0;
        updateStarLabel(key);
        persistWeights();
        renderCriteriaLiveRank();
      });
    });

    document.getElementById('backup-export-btn').addEventListener('click', exportBackup);
    document.getElementById('backup-import-input').addEventListener('change', function (e) {
      if (e.target.files[0]) importBackup(e.target.files[0]);
    });
    document.getElementById('share-btn').addEventListener('click', shareResult);

    var commuteInput = document.getElementById('feed-commute');
    commuteInput.value = String(state.feedCommute);
    commuteInput.addEventListener('input', function () {
      state.feedCommute = commuteInput.value === '' ? 0 : normCommute(Number(commuteInput.value));
      savePref(STORAGE_KEYS.feedCommute, state.feedCommute);
      if (state.feed) renderFeed();
    });

    showView('home');
    handleIncomingShare();
    maybeLandOnFeed();
    window.addEventListener('popstate', function (e) {
      showView((e.state && e.state.view) || 'home', true);
    });

    if ('serviceWorker' in navigator) {
      // 크롬은 새 서비스워커 확인을 24시간에 한 번으로 제한한다(자동 체크 기준).
      // register() 직후 update()를 직접 호출하면 이 제한과 무관하게 매번 새 버전을 확인한다.
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        reg.update();
      }).catch(function () {});
    }
  }

  document.addEventListener('DOMContentLoaded', function () {
    try { init(); } catch (e) { console.error('INIT_FAILED', e.message, e.stack); }
  });
})();
