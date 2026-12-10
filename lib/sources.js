import { buildItems, createLookup, decorateComp, metaDeckDetail, parseAcademy, parseQQ, qqSeasons } from './tft.js';
import { metaCompBuilds, parseMetaGuide } from './meta-guide.js';
import { DAKGG_API_URL, parseDakgg, decorateDakggComp } from './dakgg.js';

export async function fetchData(url, json = true) {
  const response = await fetch(url, { signal: AbortSignal.timeout(15000), headers: { Accept: json ? 'application/json' : 'text/html,text/plain' } });
  if (!response.ok) throw Object.assign(new Error(`원본 서버 응답 오류 (${response.status})`), { status: response.status });
  return json ? response.json() : response.text();
}

const lookups = new Map();
export async function getLookup(set) {
  if (!/^TFTSet\d+(?:_\w+)?$/.test(set)) throw new Error('알 수 없는 세트');
  const old = lookups.get(set);
  if (old && old.expires > Date.now()) return old.value;
  const value = createLookup(await fetchData(`https://data.metatft.com/lookups/${set}_latest_ko_kr.json`), set);
  lookups.set(set, { value, expires: Date.now() + 300000 });
  return value;
}

const META_COMPS = 'https://api-hc.metatft.com/tft-comps-api/comps_data?queue=1100';
let metaSnapshot;
function readMetaComps() {
  if (metaSnapshot && metaSnapshot.expires > Date.now()) return metaSnapshot.value;
  const value = fetchData(META_COMPS).then(payload => {
    const data = payload?.results?.data;
    if (!data?.cluster_details || !Object.keys(data.cluster_details).length) throw new Error('MetaTFT 데이터 구조가 변경되었습니다.');
    return data;
  }).catch(error => {
    if (metaSnapshot?.value === value) metaSnapshot = null;
    throw error;
  });
  metaSnapshot = {value, expires:Date.now()+300000};
  return value;
}
export async function loadMetaGuide({cluster, comp, set}) {
  const listing = await readMetaComps();
  const entry = listing.cluster_details[comp];
  if (String(listing.cluster_id)!==cluster || listing.tft_set!==set || !entry || String(entry.Cluster)!==comp || typeof entry.units_string!=='string') {
    throw Object.assign(new Error('원본 덱 목록이 갱신됐습니다. 덱리스트를 새로고침해 주세요.'), {status:404});
  }
  const url = new URL('https://api-hc.metatft.com/tft-comps-api/comp_details');
  url.search = new URLSearchParams({comp, cluster_id:cluster});
  const [payload, lookup] = await Promise.all([fetchData(url.href),getLookup(set)]);
  if (String(payload.cluster_id)!==cluster || payload.tft_set!==set || String(payload.results?.cluster)!==comp) throw new Error('원본 상세 데이터가 현재 덱과 일치하지 않습니다.');
  return parseMetaGuide(payload.results, entry.units_string.split(',').map(id=>id.trim()).filter(Boolean).slice(0,16), lookup);
}

export async function loadSource(source) {
  let result;
  if (source === 'metatft') {
    const data = await readMetaComps();
    const lookup = await getLookup(data.tft_set);
    result = { set: data.tft_set,
      tierNote: '원시 평균 순위 기준 S(<4.25), A(<4.50). 원본의 필터·보정 적용 티어와 다를 수 있습니다. SS는 별도 생성하지 않습니다.',
      comps: Object.values(data.cluster_details).filter(c => Number.isFinite(c.overall?.avg) && c.overall.avg < 4.5).sort((a,b) => a.overall.avg - b.overall.avg)
        .map(c => ({ c, unitIds: c.units_string.split(',').map(id => id.trim()).filter(Boolean) })).map(({ c, unitIds }) => ({
        id: String(c.Cluster), metaGuide: {cluster:String(data.cluster_id), set:data.tft_set}, name: c.name_string.split(',').map(id => lookup.names.get(id.trim()) || id.trim()).join(' · '),
        tier: c.overall.avg < 4.25 ? 'S' : 'A', avgPlacement: c.overall.avg,
        unitIds, unitItems: buildItems(unitIds, c.builds, lookup), detail: { ...metaDeckDetail(c, lookup), itemBuilds: metaCompBuilds(c.builds, unitIds, lookup) }, sourceUrl: 'https://www.metatft.com/comps',
      })),
    };
  } else if (source === 'academy') {
    result = { ...parseAcademy(await fetchData('https://tftacademy.com/api/tierlist/comps')), tierNote: 'Academy의 공개 SS·S·A 티어와 표시 순서입니다.' };
  } else if (source === 'dakgg') {
    result = parseDakgg(await fetchData(DAKGG_API_URL));
  } else if (source === 'qq') {
    // The mode registry lags behind season changes; the unit data file carries the live season.
    const seasons = qqSeasons(...await Promise.all([
      fetchData('https://game.gtimg.cn/images/lol/act/img/tft/js/chess.js').catch(() => null),
      fetchData('https://lol.qq.com/tft/js/tft-mode-registry.js', false).catch(() => ''),
    ]));
    if (!seasons.length) throw new Error('QQ 현재 세트를 확인할 수 없습니다.');
    let season, payload, failure;
    for (season of seasons) {
      try {
        payload = await fetchData(`https://game.gtimg.cn/images/lol/act/tftzlkauto/json/lineupJson/${season}/6/lineup_detail_total.json`);
        break;
      } catch (error) {
        // Only an unpublished season may fall back to the previous one.
        if (error.status !== 404) throw error;
        failure = error;
      }
    }
    if (!payload) throw failure;
    result = { set: `TFTSet${season.slice(1)}`, comps: parseQQ(payload, season), tierNote: 'QQ의 공개 SS·S·A 티어와 표시 순서입니다. 덱명은 원문입니다.' };
  } else throw new Error('지원하지 않는 데이터 소스');
  // DAK.GG ships its own champion names and images; its list remains usable if
  // the optional MetaTFT team-code lookup is temporarily inaccessible.
  let lookup;
  if (source === 'dakgg') {
    try { lookup = await getLookup(result.set); }
    catch (error) { console.warn('DAK.GG 팀코드 매핑 불가:', error.message); }
  } else lookup = await getLookup(result.set);
  return {
    source, ...result, fetchedAt: new Date().toISOString(),
    lookupMetadata: lookup?.metadata || null,
    comps: result.comps.map(c => source === 'dakgg' ? decorateDakggComp(c, lookup) : decorateComp(c, lookup)),
  };
}

export function sourceHandler(source) {
  return async (req, res) => {
    if (req.method && req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({ error: 'GET 요청만 지원합니다.' }); }
    try {
      const data = await loadSource(source);
      res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
      return res.status(200).json(data);
    } catch (error) {
      console.error(`${source}:`, error.message);
      res.setHeader('Cache-Control', 'no-store');
      return res.status(502).json({ source, error: error.message });
    }
  };
}
