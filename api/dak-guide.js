import {fetchData,getLookup} from '../lib/sources.js';
import {parseDakBoard} from '../lib/dak-guide.js';

export default async function handler(req,res) {
  if (req.method && req.method!=='GET') {res.setHeader('Allow','GET');return res.status(405).json({error:'GET 요청만 지원합니다.'});}
  res.setHeader('Cache-Control','no-store');
  const q=new URL(req.url,'http://localhost').searchParams;
  const deck=q.get('deck')||'',set=q.get('set')||'';
  if (!/^[a-f0-9]{64}$/.test(deck) || !/^TFTSet\d{1,3}$/.test(set)) return res.status(400).json({error:'덱 요청이 올바르지 않습니다.'});
  const source=new URL('https://tft.dakgg.io/api/v1/meta-statistics-details');
  source.search=new URLSearchParams({deck,hl:'ko',from:'web'});
  try {
    const [payload,lookup]=await Promise.all([fetchData(source.href),getLookup(set)]);
    const d=payload?.metaDeckDetail;
    if (d?.stableKeyHash!==deck || ![d.season,d.set].every(x=>String(x)===set.slice(6))) {
      return res.status(404).json({error:'현재 덱의 원본 배치를 찾지 못했습니다.'});
    }
    res.setHeader('Cache-Control','public, s-maxage=300, stale-while-revalidate=600');
    return res.status(200).json({detail:parseDakBoard(d,lookup)});
  } catch(err) {
    console.warn('DAK.GG board:',err.message);
    return res.status(err.status===404?404:502).json({error:'롤체지지 원본 배치를 불러오지 못했습니다.'});
  }
}
