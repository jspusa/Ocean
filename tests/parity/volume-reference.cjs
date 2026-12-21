/* Isolate quadrature error without changing the AO loop, shader math or
 * quality settings. The pre-sunless legacy shader had only one march. */
'use strict';
const assert=require('node:assert/strict');
module.exports=function fixedSteps(shader,n,{legacy=false}={}){
 assert(n===128||n===256);
 const declaration=/int steps\s*=\s*uQuality==2\?12:uQuality==1\?8:4;/g;
 const loop=/for\(int i=0;i<12;i\+\+\)(?=\{if\(i>=steps\)break;)/g;
 const expected=legacy?1:2;
 assert.equal(shader.match(declaration)?.length,1,'Expected one production sample count');
 assert.equal(shader.match(loop)?.length,expected,'Each march must have the production loop bound');
 assert.equal(shader.match(/if\(i>=steps\)break;/g)?.length,expected,'Unexpected march count');
 return shader.replace(declaration,`int steps=${n};`).replace(loop,`for(int i=0;i<${n};i++)`);
};
