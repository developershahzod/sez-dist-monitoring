import{c as d}from"./index-BwXDOPpb.js";/**
 * @license lucide-react v0.460.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const r=d("Box",[["path",{d:"M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z",key:"hh9hay"}],["path",{d:"m3.3 7 8.7 5 8.7-5",key:"g66t2b"}],["path",{d:"M12 22V12",key:"d0xqtd"}]]),l={14533:{lotId:14533,territoryId:95,folder:"bim/twins/paxta-zavod",modelBytes:14209496,title:{ru:"Хлопкоочистительный завод",uz:"Paxtani qayta ishlash zavodi",en:"Cotton processing plant"}}},s=t=>t!=null?l[t]??null:null,c="twin",e=new Set;function f(t,o){if(!e.has(t.folder)){e.add(t.folder);for(const a of["data.json","model.glb"])fetch(o(`${t.folder}/${a}`)).catch(()=>e.delete(t.folder))}}export{r as B,c as T,f as p,s as t};
