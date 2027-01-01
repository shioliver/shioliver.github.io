import{c as o,b6 as c}from"./index-B249Wvt5.js";/**
 * @license lucide-react v0.468.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const p=o("Music",[["path",{d:"M9 18V5l12-2v13",key:"1jmyc2"}],["circle",{cx:"6",cy:"18",r:"3",key:"fqmcym"}],["circle",{cx:"18",cy:"16",r:"3",key:"1hluhg"}]]);/**
 * @license lucide-react v0.468.0 - ISC
 *
 * This source code is licensed under the ISC license.
 * See the LICENSE file in the root directory of this source tree.
 */const w=o("Play",[["polygon",{points:"6 3 20 12 6 21 6 3",key:"1oa8hb"}]]),d=t=>`versions:${t}`,f=15,m=async t=>await c.get(d(t))||[];async function S(t,s,n){const a=await m(t.id),i={version:s,at:new Date().toISOString(),note:n.trim(),name:t.settings.name,objects:t.objects.length,scene:JSON.parse(JSON.stringify(t))};await c.set(d(t.id),[i,...a.filter(r=>r.version!==s)].slice(0,f))}function h(t,s){const n=new Map(s.objects.map(e=>[e.id,e])),a=new Map(t.objects.map(e=>[e.id,e])),i=t.objects.filter(e=>!n.has(e.id)).map(e=>e.name),r=s.objects.filter(e=>!a.has(e.id)).map(e=>e.name),g=t.objects.filter(e=>n.has(e.id)&&JSON.stringify(e)!==JSON.stringify(n.get(e.id))).map(e=>e.name);return{added:i,removed:r,changed:g,narration:JSON.stringify(t.narration)!==JSON.stringify(s.narration),settings:JSON.stringify({...t.settings,project:""})!==JSON.stringify({...s.settings,project:""}),target:t.target.asset!==s.target.asset}}async function l(t){const s=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("ar-studio:"+t));return[...new Uint8Array(s)].map(n=>n.toString(16).padStart(2,"0")).join("")}function u(t,s){const n=Date.now();return t.start&&n<new Date(t.start).getTime()?"notStarted":t.end&&n>new Date(t.end).getTime()?"ended":t.pwHash&&!s?"password":"open"}export{p as M,w as P,u as a,h as d,l as h,m as l,S as s};
