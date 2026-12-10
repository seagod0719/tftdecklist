import test from 'node:test';
import assert from 'node:assert/strict';
import { metaCompBuilds, parseMetaGuide } from '../lib/meta-guide.js';
const lookup = {
  set:'TFTSet19',
  units:new Map([['alias',{apiName:'unit',name:'기물'}],['unit',{apiName:'unit',name:'기물'}]]),
  items:new Map([['a',{apiName:'a',name:'아이템 1'}],['b',{apiName:'b',name:'아이템 2'}],['c',{apiName:'c',name:'아이템 3'}]])
};
test('MetaTFT shows observed build sets and their statistics without inventing priority',()=>{
  const builds=metaCompBuilds([
    {unit:'alias',buildName:['a','b'],avg:3.2,count:400},
    {unit:'missing',buildName:['a'],count:600},
    {unit:'unit',buildName:['b','a'],count:900},
    {unit:'unit',buildName:['c'],avg:4.1,count:20},
    {unit:'unit',buildName:['unknown'],count:200}
  ],['unit'],lookup);
  assert.equal(builds.length,1);
  assert.equal(builds[0].sets.length,2);
  assert.equal(builds[0].sets[0].label,'평균 3.20등 · 400판');
  assert.deepEqual(builds[0].sets[0].items.map(x=>x.name),['아이템 1','아이템 2']);
  assert.equal(builds[0].sets[0].rank,undefined);
});

test('MetaTFT guide mirrors original cell orientation, composition frequency and the closest public augment tier',()=>{
  const data={...lookup, names:new Map([['aug','추천 증강']])};
  data.units=new Map(lookup.units);
  data.units.set('next',{apiName:'next',name:'둘째 기물'});
  data.items=new Map(lookup.items);
  data.items.set('completed',{composition:['a','b']});
  data.items.set('second',{composition:['b','c']});
  const guide=parseMetaGuide({
   positioning:{units:{unit:{positions:[{cell:'cell_25'}]},next:{positions:[{cell:'cell_25'},{cell:'cell_7'}]}}},
   itemNames:[{itemNames:'completed',count:40},{itemNames:'second',count:100}],
   proComps:[
    {distance:.01,content:{visibility:'private',content:{setKey:'TFTSet19',variations:[]}}},
    {distance:.19,content:{visibility:'public',content:{setKey:'TFTSet19',variations:[{title:'Augments',type:'tierlist',tiers:[{label:'S',content:[{type:'augment',apiName:'aug'}]}]}]}}}
   ]
  },['alias','next'],data);
  assert.deepEqual(guide.board.map(x=>[x.row,x.col]),[[0,3],[3,6]]);
  assert.deepEqual(guide.itemPriority.map(x=>x.id),['b','c','a']);
  assert.equal(guide.augments[0].name,'추천 증강');
  assert.match(guide.augments[0].label,/유사 프로 가이드/);
});
