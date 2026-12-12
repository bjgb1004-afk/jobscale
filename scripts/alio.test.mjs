/**
 * node scripts/alio.test.mjs — 잡알리오 응답 변환을 네트워크 없이 검증한다.
 */
import assert from 'node:assert/strict';
import { regionCodes, normDate, extractRows, toAlioItems, fetchAlio, eduLabel } from './alio.mjs';

const ALL = ['007001', '007003', '007008', '007013', '007014'];
const TODAY = '2026-12-12';

assert.deepEqual(regionCodes('서울특별시,경기도', ALL), ['007001', '007008']);
assert.deepEqual(regionCodes('대구', ALL), ['007003']);
assert.deepEqual(regionCodes('광주광역시', ALL), ['007013'], '광주는 전남광주통합특별시 코드');
assert.deepEqual(regionCodes('경상북도', ALL), ['007014']);
assert.deepEqual(regionCodes('전국', ALL), ALL);
assert.deepEqual(regionCodes('해외', ALL), []);
assert.deepEqual(regionCodes('전남광주', ALL), ['007013'], '실응답의 줄임말');

assert.equal(eduLabel('학력무관,석사'), '학력무관');
assert.equal(eduLabel('고졸,대졸(2~3년),대졸(4년),석사,박사'), '고졸 이상');
assert.equal(eduLabel('대졸(2~3년),대졸(4년)'), '초대졸 이상');
assert.equal(eduLabel('대졸(4년),석사,박사'), '대졸 이상');
assert.equal(eduLabel('석사,박사'), '석·박사');

assert.equal(normDate('20261231'), '2026-12-31');
assert.equal(normDate('2026-12-31'), '2026-12-31');
assert.equal(normDate(''), '');

const ROW = {
  recrutPblntSn: 290001, instNm: '한국전력공사', recrutPbancTtl: '2026년 하반기 고졸 신입사원 채용',
  hireTypeNmLst: '정규직', acbgCondNmLst: '고졸', recrutSeNm: '신입', recrutNope: 120,
  ncsCdNmLst: '전기.전자,경영.회계.사무,건설', workRgnNmLst: '대구광역시,경상북도',
  pbancEndYmd: '20261222', ongoingYn: 'Y', srcUrl: 'https://recruit.kepco.co.kr'
};
// 두 응답 모양 모두 읽는다
assert.equal(extractRows({ result: [ROW] }).length, 1);
assert.equal(extractRows({ result: [{ item: ROW }] })[0].instNm, '한국전력공사');
assert.equal(extractRows({}).length, 0);

const items = toAlioItems(ROW, ALL, TODAY);
assert.equal(items.length, 2, '근무지 2곳이면 지역별로 2건');
assert.deepEqual(items.map((i) => i.sido), ['007003', '007014']);
assert.equal(items[0].emp, 'regular');
assert.equal(items[0].edu, '고졸 이상');
assert.equal(items[0].headcount, 120);
assert.equal(items[0].end, '2026-12-22');
assert.equal(items[0].src, 'alio');
assert.equal(items[0].field, '전기·전자, 경영·회계·사무');
assert.equal(items[0].incomeWon, null, '알리오에는 급여가 없다 — 추정하지 않는다');
assert.notEqual(items[0].id, items[1].id, '지역별 id는 달라야 한다');

assert.equal(toAlioItems({ ...ROW, pbancEndYmd: '20261201' }, ALL, TODAY).length, 0, '마감 지난 건 제외');
assert.equal(toAlioItems({ ...ROW, ongoingYn: 'N' }, ALL, TODAY).length, 0, '진행중 아님 제외');
assert.equal(toAlioItems({ ...ROW, hireTypeNmLst: '비정규직' }, ALL, TODAY)[0].emp, 'contract');
assert.equal(toAlioItems({ ...ROW, hireTypeNmLst: '무기계약직,비정규직' }, ALL, TODAY)[0].emp, 'regular');
assert.equal(toAlioItems({ ...ROW, hireTypeNmLst: '청년인턴(체험형)' }, ALL, TODAY)[0].emp, 'contract');

// 페이지 넘김: 100건 꽉 찬 페이지 다음 페이지를 더 받는다
const pages = [Array.from({ length: 100 }, (_, i) => ({ ...ROW, recrutPblntSn: i })), [ROW]];
let calls = 0;
const fake = async () => ({ status: 200, text: async () => JSON.stringify({ result: pages[calls++] || [] }) });
const all = await fetchAlio('k', ALL, TODAY, fake);
assert.equal(calls, 2);
assert.equal(all.length, 101 * 2);

// 인증 실패처럼 JSON이 아닌 응답은 throw (호출 쪽이 건너뜀)
await assert.rejects(fetchAlio('k', ALL, TODAY, async () => ({ status: 401, text: async () => 'Unauthorized' })));

console.log('alio 테스트 통과');
