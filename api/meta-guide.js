import { loadMetaGuide } from '../lib/sources.js';

export default async function handler(req, res) {
  if (req.method && req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).json({error:'GET 요청만 지원합니다.'}); }
  res.setHeader('Cache-Control','no-store');
  const q = new URL(req.url, 'http://localhost').searchParams;
  const cluster=q.get('cluster')||'', comp=q.get('comp')||'', set=q.get('set')||'';
  if (!/^\d{1,7}$/.test(cluster) || !/^\d{1,12}$/.test(comp) || !/^TFTSet\d{1,3}$/.test(set)) {
    return res.status(400).json({error:'덱 요청이 올바르지 않습니다.'});
  }
  try {
    const detail=await loadMetaGuide({cluster,comp,set});
    res.setHeader('Cache-Control','public, s-maxage=300, stale-while-revalidate=600');
    return res.status(200).json({detail});
  } catch (err) {
    if (err.status===404) return res.status(404).json({error:err.message});
    console.warn('MetaTFT guide:',err.message);
    return res.status(502).json({error:'원본 상세 데이터를 불러오지 못했습니다.'});
  }
}
