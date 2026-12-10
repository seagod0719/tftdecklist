import test from 'node:test';
import assert from 'node:assert/strict';
import {parseDakBoard} from '../lib/dak-guide.js';
const lookup={set:'TFTSet19',units:new Map([['Tank',{name:'앞줄 기물',cost:4}],['Carry',{name:'뒷줄 기물',cost:3}]]),items:new Map([['Gear',{name:'장착 아이템'}]])};
test('DAK board preserves source positions, exact stars and equipped items',()=>{
 const r=parseDakBoard({deckPlacement:{units:[
  {cell:22,championKey:'Tank',star:2,items:['Gear','Gear']},
  {cell:7,championKey:'Carry',star:3,items:['Gear']},
  {cell:22,championKey:'Duplicate',star:1},
  {cell:29,championKey:'Invalid',star:4},
 ]}},lookup);
 assert.deepEqual(r.board.map(u=>[u.name,u.row,u.col,u.stars,u.cost,u.items.length]),[
 ['앞줄 기물',0,0,2,4,2],['뒷줄 기물',3,6,3,3,1],
 ]);
 assert.deepEqual(parseDakBoard({},lookup),{});
});

test('DAK published board overrides the fallback, but not a private draft',()=>{
 const r=parseDakBoard({deckPlacement:{units:[{cell:1,championKey:'Carry',star:1}]},extra:{boards:[
  {is_draft:true,cells:[{cell:6,championKey:'Carry',star:1}]},
  {is_draft:false,cells:[{cell:7,championKey:'Carry',star:2,items:['Gear']}]}
 ]}},lookup);
 assert.deepEqual(r.board.map(x=>[x.row,x.col,x.stars,x.items.length]),[[3,6,2,1]]);
 assert.match(r.boardNote,/원본의 추천 배치/);
});
