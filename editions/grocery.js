/* LoopShift Commerce edition: Grocery. Everything that differs between editions lives here and in data/grocery.js;
   all other files are shared, so a change to them reaches every edition. */
(function(){
'use strict';
const LS = window.LS = window.LS || {};
LS.ED = {
  id: "grocery",
  name: "Grocery",
  tag: "MVP demo · sample data",
  searchHint: "Search in English or Hindi, for example: basmati 25kg or हल्दी",
  uploadHint: "Basmati rice 25kg x 2\nअरहर दाल 30 किलो - 1\nRefined oil 15 ltr tin x 3",
  csvExample: "PKD-950,Oregano Seasoning 500g,ओरेगैनो,PKD,500,g,pack,260,5,230",
  titleSuffix: "",
  stateKey: "loopshift-mvp-state-v1",
  company: "LoopShift Wholesale (demo)",
  unitWords: "kg|g|gm|l|ltr|ml|pc|pcs|x|nos|no|pkt|packet|bag|bori|बोरी|बोरा|पैकेट|टीन|tin|can|किलो|ली",
  aiSystem: 'You read handwritten purchase orders sent to an Indian grocery wholesaler. Notes may be in Hindi (Devanagari), English or a mix, often with Hinglish words (chawal, dal, tel, bori). Transcribe each order line, then match it to exactly one SKU from the catalogue, choosing the pack size the customer means (for example "2 बोरी" of rice usually means 25kg or 50kg bags; a tin of oil is 15L or 15kg). Quantity is the number of selling units. Be honest in confidence: lower it when handwriting is unclear, the size is ambiguous, or several SKUs fit.',
  productDefaults: {sku:'',name:'',hi:'',cat:'RIC',packSize:1,packUnit:'kg',sellUnit:'pack',price:'',gst:5,aliases:[],lead:5,zone:'Rack A',active:true},
  customerDefaults: {name:'',cat:'Restaurant',contact:'',phone:'',email:'',gstin:'',area:'',bill:'',ship:'Same as billing',credit:50000,portal:false,active:true},
};
LS.SUPPLIERS = ['Bharat Agro Suppliers','Jharkhand Grain Co.','Eastern Spice Traders','Kolkata Oil Mills','Fresh Dairy Co-op','Metro Packaging Pvt','Coldline Frozen Foods','Hygiene Plus Distributors'];
})();
