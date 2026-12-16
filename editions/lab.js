/* LoopShift Commerce edition: Lab Supplies. Everything that differs between editions lives here and in data/lab.js;
   all other files are shared, so a change to them reaches every edition. */
(function(){
'use strict';
const LS = window.LS = window.LS || {};
LS.ED = {
  id: "lab",
  name: "Lab Supplies",
  tag: "Lab supplies demo · sample data",
  searchHint: "Search in English or Hindi, for example: hcl 2.5L, burette or परखनली",
  uploadHint: "Conc. HCl 2.5 L - 2 btl\nपरखनली - 2 डिब्बा\nVernier callipers - 15",
  csvExample: "SLT-950,Potassium Iodide AR 100g,पोटैशियम आयोडाइड,SLT,100,g,jar,640,18,560",
  titleSuffix: " · Lab Supplies",
  stateKey: "loopshift-lab-mvp-state-v1",
  company: "LoopShift Lab Supplies (demo)",
  unitWords: "kg|g|gm|l|ltr|ml|pc|pcs|x|nos|no|pkt|packet|bag|bori|बोरी|बोरा|पैकेट|डिब्बा|जोड़ी|टीन|tin|can|किलो|ली|btl|bottle|bottles|jar|jars|box|boxes|set|sets|pair|pairs|bundle|piece|pieces|conc",
  aiSystem: 'You read handwritten indent lists sent by school and college science labs to an Indian laboratory supplies distributor. Notes are usually in English, sometimes in Hindi (Devanagari) or a mix, and use lab shorthand: chemical formulas (HCl, KMnO4, CuSO4), grades (AR, LR), "conc." for concentrated, "btl" for bottle, "nos" for pieces, and local names such as नीला थोथा (copper sulphate) or परखनली (test tube). Transcribe each order line, then match it to exactly one SKU from the catalogue, choosing the pack size and grade the customer means (for example 2.5 L of an acid is the 2.5L bottle; "2 box" of test tubes is two boxes of 100; instruments like vernier callipers are counted in pieces). Quantity is the number of selling units. Be honest in confidence: lower it when handwriting is unclear, the size is ambiguous, or several SKUs fit.',
  productDefaults: {sku:'',name:'',hi:'',cat:'SLT',packSize:500,packUnit:'g',sellUnit:'jar',price:'',gst:18,aliases:[],lead:6,zone:'Chemical rack',active:true},
  customerDefaults: {name:'',cat:'CBSE school',contact:'',phone:'',email:'',gstin:'',area:'',bill:'',ship:'Same as billing',credit:50000,portal:false,active:true},
  packLabel: function(p){ return p.packUnit==='pc' ? (p.packSize>1?'×'+p.packSize:'1') : (p.packSize+p.packUnit).replace('.0',''); },
  scoreBoost: function(t,p){ let s=0;
    if(/(डिब्बा|\bbox|\bboxes)/.test(t)) s += p.sellUnit==='box' ? 0.25 : 0;
    if(/(\bbtl|bottle|\bjar\b)/.test(t)) s += (p.sellUnit==='bottle'||p.sellUnit==='jar') ? 0.1 : 0;
    if(/(जोड़ी|\bpair)/.test(t)) s += p.sellUnit==='pair' ? 0.2 : 0;
    if(/(\bnos\b|\bpcs?\b|piece)/.test(t)) s += (p.packUnit==='pc'&&p.packSize===1) ? 0.15 : 0;
    return s; },
};
})();
