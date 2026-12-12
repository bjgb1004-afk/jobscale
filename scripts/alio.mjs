/**
 * 재정경제부_공공기관 채용정보 조회서비스(잡알리오) → jobs.json item 변환.
 * 한전·코레일 같은 이름 있는 공공기관 공고를 받는다. 지방공기업 데이터와 달리 급여 칸이 없고,
 * 대신 학력조건·채용구분(신입/경력)·채용인원이 있어 그걸 카드에 보여준다.
 *
 * API: https://apis.data.go.kr/1051000/recruitment/list (공공데이터포털 15125273)
 * 응답 필드(명세 기준): recrutPblntSn, instNm, recrutPbancTtl, hireTypeNmLst, acbgCondNmLst,
 *   recrutSeNm, recrutNope, ncsCdNmLst, workRgnNmLst, pbancBgngYmd, pbancEndYmd, ongoingYn, srcUrl
 * 실응답 확인(2026-12-12, 진행중 503건): {resultCode, resultMsg, totalCount, result:[{...}]}, 날짜 'YYYYMMDD',
 * 지역 '서울'·'경남'·'전남광주' 같은 줄임말, 고용형태 '비정규직' 321건·'정규직' 82건·'무기계약직' 43건,
 * 학력 '학력무관' 383건. 다른 모양에도 견디게 관대하게 읽는다.
 */

export const ALIO_ENDPOINT = 'https://apis.data.go.kr/1051000/recruitment/list';

// 근무지역 이름 → jobs.json 지역 코드. 줄임말·옛 이름 모두 받는다. '전국'은 모든 지역에 넣는다.
const REGION_ALIAS = [
  ['007001', /서울/], ['007002', /부산/], ['007003', /대구/], ['007004', /인천/],
  ['007006', /대전/], ['007007', /울산/], ['007008', /경기/], ['007009', /강원/],
  ['007010', /충북|충청북/], ['007011', /충남|충청남/], ['007012', /전북|전라북/],
  ['007013', /전남|전라남|광주/], ['007014', /경북|경상북/], ['007015', /경남|경상남/],
  ['007016', /제주/], ['007017', /세종/]
];

/** '서울특별시,경기도' / '전국' → 지역 코드 배열. 해외·미상은 빈 배열. */
export function regionCodes(names, allCodes) {
  const parts = String(names || '').split(/[,·/]/).map((s) => s.trim()).filter(Boolean);
  if (parts.some((p) => /전국/.test(p))) return allCodes.slice();
  const out = [];
  for (const p of parts) {
    for (const [code, re] of REGION_ALIAS) {
      if (re.test(p) && !out.includes(code)) out.push(code);
    }
  }
  return out;
}

/** '20261231' / '2026-12-31' / '2026.12.31' → '2026-12-31'. 못 읽으면 ''. */
export function normDate(v) {
  const d = String(v || '').replace(/\D/g, '');
  return d.length >= 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : '';
}

/** 응답 JSON에서 공고 배열을 꺼낸다. result:[{...}] 또는 result:[{item:{...}}] 둘 다. */
export function extractRows(json) {
  const list = json && (json.result || (json.response && json.response.body && json.response.body.items)) || [];
  const arr = Array.isArray(list) ? list : (Array.isArray(list.item) ? list.item : [list.item].filter(Boolean));
  return arr.map((r) => (r && r.item ? r.item : r)).filter((r) => r && typeof r === 'object');
}

const s = (v) => (v == null ? '' : String(v).trim());

/** 학력조건 목록 → 지원 가능한 가장 낮은 학력 하나. '고졸,대졸(4년),석사' → '고졸 이상'. */
export function eduLabel(list) {
  const v = s(list);
  if (!v) return '';
  if (/학력무관/.test(v)) return '학력무관';
  if (/고졸/.test(v)) return '고졸 이상';
  if (/대졸\(2~3년\)/.test(v)) return '초대졸 이상';
  if (/대졸/.test(v)) return '대졸 이상';
  if (/석사|박사/.test(v)) return '석·박사';
  return v.split(',')[0];
}

/** 공고 1건 → 지역별 item 배열(근무지가 여러 곳이면 지역마다 하나씩, 같은 url). */
export function toAlioItems(row, allCodes, today) {
  const end = normDate(row.pbancEndYmd);
  if (!end || end < today) return [];
  if (s(row.ongoingYn) && s(row.ongoingYn) !== 'Y') return [];
  const codes = regionCodes(row.workRgnNmLst, allCodes);
  if (!codes.length) return [];
  const hire = s(row.hireTypeNmLst);
  const base = {
    src: 'alio',
    org: s(row.instNm),
    title: s(row.recrutPbancTtl),
    field: s(row.ncsCdNmLst).split(',').slice(0, 2).map((x) => x.replace(/\./g, '·')).join(', '),
    jobType: hire.split(',')[0] || '',
    emp: /(^|[^비])정규직|무기계약/.test(hire) ? 'regular' : 'contract', // '비정규직'을 정규직으로 읽지 않게
    edu: eduLabel(row.acbgCondNmLst),
    career: s(row.recrutSeNm),
    headcount: Number(row.recrutNope) > 0 ? Number(row.recrutNope) : null,
    income: '',
    incomeWon: null,
    incomeBound: 'none',
    end,
    addr: s(row.workRgnNmLst).split(',').map((x) => x.trim()).filter(Boolean).join(', '),
    url: s(row.srcUrl) || 'https://job.alio.go.kr/recruit.do'
  };
  return codes.map((code) => ({ id: `a${s(row.recrutPblntSn)}-${code}`, sido: code, ...base }));
}

/** 진행 중 공고를 페이지 단위로 전부 받는다. 실패하면 throw — 호출 쪽에서 지방공기업 데이터만으로 계속한다. */
export async function fetchAlio(key, allCodes, today, fetchImpl = fetch) {
  const rows = [];
  const per = 100;
  for (let page = 1; page <= 20; page++) {
    const url = `${ALIO_ENDPOINT}?serviceKey=${encodeURIComponent(key)}&resultType=json&ongoingYn=Y&numOfRows=${per}&pageNo=${page}`;
    const res = await fetchImpl(url);
    const text = await res.text();
    let json;
    try { json = JSON.parse(text); } catch { throw new Error(`알리오 응답이 JSON이 아님 (HTTP ${res.status}): ${text.slice(0, 120)}`); }
    const got = extractRows(json);
    rows.push(...got);
    if (got.length < per) break;
  }
  const items = [];
  for (const row of rows) items.push(...toAlioItems(row, allCodes, today));
  return items;
}
