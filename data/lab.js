/* LoopShift B2B Commerce MVP, school lab supplies edition: sample master data and history generator.
   Everything here is made-up demo data for a supplier of chemistry, physics and general
   laboratory supplies to schools and junior colleges around Ranchi. Schools, people and
   prices are invented. */
(function(){
'use strict';
const LS = window.LS = window.LS || {};
LS.EDITION = 'lab';

/* ---------- seeded random ---------- */
function rng(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
LS.rng = rng;

/* ---------- categories ---------- */
const CATS = [
  {id:'ACD',name:'Acids & bases',hi:'अम्ल और क्षार',col:'#e5484d',group:'Chemistry'},
  {id:'SLT',name:'Salts & inorganic reagents',hi:'लवण और अभिकर्मक',col:'#3e9ae6',group:'Chemistry'},
  {id:'ORG',name:'Solvents & organic chemicals',hi:'विलायक',col:'#f5a524',group:'Chemistry'},
  {id:'IND',name:'Indicators, stains & test solutions',hi:'सूचक और परीक्षण घोल',col:'#d6409f',group:'Chemistry'},
  {id:'GLS',name:'Glassware',hi:'कांच के उपकरण',col:'#7cc4dd',group:'Chemistry'},
  {id:'HDW',name:'Lab hardware & heating',hi:'प्रयोगशाला उपकरण',col:'#8b8d98',group:'Chemistry'},
  {id:'SAF',name:'Safety gear',hi:'सुरक्षा उपकरण',col:'#f2c94c',group:'General'},
  {id:'MEC',name:'Mechanics & measurement',hi:'यांत्रिकी और मापन',col:'#6e56cf',group:'Physics'},
  {id:'OPT',name:'Optics',hi:'प्रकाशिकी',col:'#12a594',group:'Physics'},
  {id:'ELE',name:'Electricity & magnetism',hi:'विद्युत और चुंबकत्व',col:'#f76b15',group:'Physics'},
  {id:'KIT',name:'Experiment kits',hi:'प्रयोग किट',col:'#30a46c',group:'Physics'},
  {id:'CON',name:'Lab consumables',hi:'उपभोग्य सामग्री',col:'#b9a98a',group:'General'}
];
LS.CATS = CATS;
LS.SHELF = {ACD:1095,SLT:1460,ORG:1095,IND:540,CON:730}; // typical shelf life in days for sample items; glassware, hardware and physics items do not expire

/* name | hindi | aliases (comma) | price per base unit (₹/kg, ₹/L or ₹/pc) | gst% | variants "size+unit sellunit"
   Grades: AR = analytical reagent, LR = laboratory reagent. */
const ITEMS = {
ACD:[
 ['Hydrochloric Acid 35% LR','हाइड्रोक्लोरिक अम्ल','hcl,conc hcl,muriatic acid,hydrochloric,नमक का तेजाब',260,18,'500ml bottle,2.5L bottle'],
 ['Hydrochloric Acid 37% AR','हाइड्रोक्लोरिक अम्ल एआर','hcl ar,hydrochloric ar',640,18,'500ml bottle,2.5L bottle'],
 ['Sulphuric Acid 98% LR','सल्फ्यूरिक अम्ल','h2so4,conc h2so4,sulphuric,sulfuric,oil of vitriol,गंधक का तेजाब',300,18,'500ml bottle,2.5L bottle'],
 ['Nitric Acid 69% LR','नाइट्रिक अम्ल','hno3,nitric,शोरे का तेजाब',420,18,'500ml bottle,2.5L bottle'],
 ['Glacial Acetic Acid LR','एसिटिक अम्ल','acetic acid,ch3cooh,glacial,acetic',380,18,'500ml bottle,2.5L bottle'],
 ['Oxalic Acid Dihydrate AR','ऑक्सैलिक अम्ल','oxalic,oxalic acid',900,18,'500g jar'],
 ['Sodium Hydroxide Pellets LR','कास्टिक सोडा','naoh,caustic soda,sodium hydroxide',520,18,'500g jar'],
 ['Potassium Hydroxide Pellets LR','पोटैशियम हाइड्रॉक्साइड','koh,potassium hydroxide,caustic potash',900,18,'500g jar'],
 ['Ammonia Solution 25% LR','अमोनिया घोल','nh4oh,liquor ammonia,ammonium hydroxide,ammonia',240,18,'500ml bottle,2.5L bottle'],
 ['Calcium Hydroxide LR','बुझा चूना','slaked lime,lime water,calcium hydroxide',220,18,'500g jar']
],
SLT:[
 ['Copper Sulphate Pentahydrate LR','नीला थोथा','cuso4,blue vitriol,copper sulphate,copper sulfate,नीला थोथा',560,18,'500g jar'],
 ['Potassium Permanganate AR','पोटैशियम परमैंगनेट','kmno4,potassium permanganate,permanganate,लाल दवा',1500,18,'100g jar,500g jar'],
 ['Ferrous Ammonium Sulphate AR','मोहर लवण','mohr salt,mohrs salt,fas,ferrous ammonium sulphate',1300,18,'500g jar'],
 ['Sodium Chloride AR','सोडियम क्लोराइड','nacl,sodium chloride,common salt',380,18,'500g jar'],
 ['Sodium Carbonate Anhydrous LR','धोने का सोडा','na2co3,washing soda,soda ash,sodium carbonate',300,18,'500g jar'],
 ['Sodium Bicarbonate LR','खाने का सोडा','nahco3,baking soda,sodium bicarbonate',260,18,'500g jar'],
 ['Silver Nitrate AR','सिल्वर नाइट्रेट','agno3,silver nitrate',96000,18,'25g bottle'],
 ['Barium Chloride LR','बेरियम क्लोराइड','bacl2,barium chloride',900,18,'500g jar'],
 ['Lead Nitrate LR','लेड नाइट्रेट','lead nitrate,pb no3',1800,18,'100g jar,500g jar'],
 ['Zinc Granules LR','जस्ते के दाने','zinc,zn granules,zinc granules,जस्ता',1400,18,'500g jar'],
 ['Magnesium Ribbon LR','मैग्नीशियम रिबन','mg ribbon,magnesium,magnesium ribbon,मैग्नीशियम',7200,18,'25g roll'],
 ['Iron Filings LR','लोहे का बुरादा','iron filings,iron dust,iron powder',280,18,'500g jar'],
 ['Marble Chips LR','संगमरमर के टुकड़े','caco3,marble chips,calcium carbonate,marble',220,18,'500g jar'],
 ['Potassium Dichromate AR','पोटैशियम डाइक्रोमेट','k2cr2o7,dichromate,potassium dichromate',2200,18,'500g jar'],
 ['Ferric Chloride Anhydrous LR','फेरिक क्लोराइड','fecl3,ferric chloride',1100,18,'500g jar'],
 ['Ammonium Chloride LR','नौसादर','nh4cl,naushadar,ammonium chloride',300,18,'500g jar'],
 ['Sodium Thiosulphate LR','हाइपो','hypo,na2s2o3,sodium thiosulphate,thiosulphate',340,18,'500g jar'],
 ['Potash Alum LR','फिटकरी','alum,fitkari,potash alum',260,18,'500g jar'],
 ['Zinc Sulphate LR','ज़िंक सल्फेट','znso4,white vitriol,zinc sulphate',420,18,'500g jar'],
 ['Ferrous Sulphate LR','हरा कसीस','feso4,green vitriol,kasis,ferrous sulphate',300,18,'500g jar']
],
ORG:[
 ['Acetone LR','एसीटोन','acetone',320,18,'500ml bottle,2.5L bottle'],
 ['Methanol LR','मेथनॉल','methyl alcohol,methanol',260,18,'500ml bottle,2.5L bottle'],
 ['Glycerine LR','ग्लिसरीन','glycerol,glycerin,glycerine',380,18,'500ml bottle'],
 ['Liquid Paraffin LR','लिक्विड पैराफिन','paraffin oil,liquid paraffin',280,18,'500ml bottle'],
 ['Formaldehyde Solution 37% LR','फॉर्मेलिन','formalin,formaldehyde',260,18,'500ml bottle'],
 ['Ethyl Acetate LR','एथिल एसीटेट','ethyl acetate',380,18,'500ml bottle'],
 ['Soluble Starch LR','स्टार्च','starch,soluble starch',480,18,'500g jar'],
 ['Glucose Anhydrous LR','ग्लूकोज़','glucose,dextrose',360,18,'500g jar'],
 ['Denatured Spirit','स्प्रिट','spirit,methylated spirit,denatured spirit,lamp spirit',140,18,'1L bottle,5L can']
],
IND:[
 ['Phenolphthalein Indicator Solution','फिनॉल्फ्थेलिन','phenolphthalein,php,phenol indicator,phenolphthalien',1200,18,'125ml bottle,500ml bottle'],
 ['Methyl Orange Indicator Solution','मिथाइल ऑरेंज','methyl orange,mo indicator',1100,18,'125ml bottle'],
 ['Universal Indicator Solution','यूनिवर्सल सूचक','universal indicator',2800,18,'125ml bottle'],
 ['Litmus Paper Blue','नीला लिटमस पेपर','blue litmus,litmus blue,लिटमस',0.45,5,'100pc pack'],
 ['Litmus Paper Red','लाल लिटमस पेपर','red litmus,litmus red',0.45,5,'100pc pack'],
 ['pH Paper Strips 1-14','पीएच पेपर','ph paper,ph strips,ph strip',1.2,5,'100pc pack'],
 ['Iodine Solution 0.1N','आयोडीन घोल','iodine,iodine solution,lugol',1400,18,'125ml bottle,500ml bottle'],
 ['Fehling Solution A and B','फेहलिंग घोल','fehling,fehlings',1600,18,'500ml set'],
 ['Benedict Reagent','बेनेडिक्ट घोल','benedict,benedicts',1200,18,'500ml bottle'],
 ['Methylene Blue Stain','मेथिलीन ब्लू','methylene blue',2400,18,'125ml bottle'],
 ['Safranin Stain','सैफ्रानिन','safranin,safranine',2400,18,'125ml bottle']
],
GLS:[
 ['Beaker Borosilicate 100ml','बीकर 100 मिली','beaker,बीकर',95,18,'1pc piece,12pc box'],
 ['Beaker Borosilicate 250ml','बीकर 250 मिली','beaker,बीकर',140,18,'1pc piece,12pc box'],
 ['Beaker Borosilicate 500ml','बीकर 500 मिली','beaker,बीकर',230,18,'1pc piece,6pc box'],
 ['Conical Flask 250ml','शंक्वाकार फ्लास्क','conical flask,erlenmeyer,flask,titration flask',170,18,'1pc piece,12pc box'],
 ['Round Bottom Flask 500ml','गोल पेंदी फ्लास्क','rb flask,round bottom flask',380,18,'1pc piece'],
 ['Measuring Cylinder 100ml','मापक सिलेंडर 100 मिली','measuring cylinder,cylinder',320,18,'1pc piece,6pc box'],
 ['Measuring Cylinder 10ml','मापक सिलेंडर 10 मिली','measuring cylinder,cylinder',160,18,'1pc piece,6pc box'],
 ['Test Tube 15x125mm','परखनली','test tube,testtube,परखनली',9,18,'100pc box'],
 ['Boiling Tube 25x150mm','क्वथन नली','boiling tube,big test tube',22,18,'50pc box'],
 ['Burette 50ml with Stopcock','ब्यूरेट','burette,buret,ब्यूरेट',620,18,'1pc piece'],
 ['Volumetric Pipette 20ml','पिपेट','pipette,pipet,पिपेट',210,18,'1pc piece'],
 ['Volumetric Flask 250ml','मापक फ्लास्क','volumetric flask,standard flask,measuring flask',520,18,'1pc piece'],
 ['Glass Funnel 65mm','कीप','funnel,keep,कीप',85,18,'1pc piece,12pc box'],
 ['Petri Dish 90mm','पेट्री डिश','petri dish,petri',70,18,'10pc pack'],
 ['Watch Glass 75mm','वॉच ग्लास','watch glass',35,18,'12pc box'],
 ['Glass Rod 6mm','कांच की छड़','glass rod,stirring rod',18,18,'10pc pack'],
 ['Reagent Bottle 250ml','अभिकर्मक बोतल','reagent bottle',120,18,'1pc piece,12pc box'],
 ['Dropping Bottle 125ml','ड्रॉपर बोतल','dropping bottle,dropper bottle',95,18,'12pc box'],
 ['Glass Slide 75x25mm','स्लाइड','glass slide,microscope slide,slide',2.2,18,'50pc box'],
 ['Cover Slip 18mm','कवर स्लिप','cover slip,cover glass',0.9,18,'100pc box'],
 ['Separating Funnel 250ml','पृथक्कारी कीप','separating funnel',780,18,'1pc piece'],
 ['Desiccator 150mm','डेसिकेटर','desiccator',2600,18,'1pc piece']
],
HDW:[
 ['Bunsen Burner with Stopcock','बुन्सन बर्नर','bunsen,burner,bunsen burner',420,18,'1pc piece'],
 ['Spirit Lamp Glass','स्प्रिट लैंप','spirit lamp,lamp',110,18,'1pc piece,12pc box'],
 ['Tripod Stand Iron','तिपाई','tripod,tripod stand',140,18,'1pc piece'],
 ['Wire Gauze Ceramic Centre','तार की जाली','wire gauze,gauze,jali',45,18,'10pc pack'],
 ['Test Tube Stand Wooden 12 Holes','परखनली स्टैंड','test tube stand,tube stand,tube rack',160,18,'1pc piece'],
 ['Test Tube Holder Wooden','परखनली होल्डर','test tube holder,holder',25,18,'12pc pack'],
 ['Retort Stand with Clamp and Boss','बुरेट स्टैंड','retort stand,burette stand,clamp stand,stand',650,18,'1pc piece'],
 ['China Dish 75mm','चीनी मिट्टी की प्याली','china dish,evaporating dish',90,18,'1pc piece,6pc box'],
 ['Crucible with Lid 30ml','क्रूसिबल','crucible',75,18,'6pc box'],
 ['Mortar and Pestle 100mm','खरल','mortar pestle,mortar,khal',260,18,'1pc piece'],
 ['Wash Bottle 500ml','वॉश बोतल','wash bottle',85,18,'1pc piece,6pc pack'],
 ['Plastic Dropper 3ml','ड्रॉपर','dropper,pasteur pipette',6,18,'50pc pack'],
 ['Spatula Stainless Steel','स्पैचुला','spatula',40,18,'10pc pack'],
 ['Crucible Tongs','चिमटा','tongs,chimta',70,18,'1pc piece'],
 ['Rubber Cork Assorted','रबर कॉर्क','cork,rubber cork,rubber stopper,dat',4.5,18,'50pc pack'],
 ['Rubber Tubing 6mm 10m','रबर नली','rubber tubing,rubber tube,pipe',420,18,'1pc roll']
],
SAF:[
 ['Lab Coat Cotton Small','लैब कोट छोटा','lab coat,apron,coat',420,5,'1pc piece'],
 ['Lab Coat Cotton Medium','लैब कोट मध्यम','lab coat,apron,coat',420,5,'1pc piece'],
 ['Lab Coat Cotton Large','लैब कोट बड़ा','lab coat,apron,coat',440,5,'1pc piece'],
 ['Safety Goggles Splash Proof','सुरक्षा चश्मा','goggles,safety goggles,safety glasses,chashma',160,18,'1pc piece,10pc box'],
 ['Nitrile Gloves Medium','दस्ताने मध्यम','gloves,nitrile gloves,dastane',7,18,'100pc box'],
 ['Nitrile Gloves Large','दस्ताने बड़े','gloves,nitrile gloves,dastane',7,18,'100pc box'],
 ['Heat Resistant Gloves','गर्मी रोधी दस्ताने','heat gloves,heat resistant gloves',340,18,'1pc pair'],
 ['First Aid Kit Laboratory','प्राथमिक चिकित्सा किट','first aid,first aid kit,first aid box',1250,18,'1pc kit'],
 ['Eye Wash Bottle 500ml','आई वॉश','eye wash,eyewash',380,18,'1pc piece'],
 ['Fire Extinguisher CO2 2kg','अग्निशामक','fire extinguisher,extinguisher,co2',3400,18,'1pc piece'],
 ['Fire Blanket 1.2m','अग्नि कंबल','fire blanket',1600,18,'1pc piece'],
 ['Chemical Spill Kit','रासायनिक रिसाव किट','spill kit,chemical spill',2800,18,'1pc kit'],
 ['Face Mask 3 Ply','मास्क','mask,face mask',1.8,5,'100pc box']
],
MEC:[
 ['Vernier Callipers 15cm','वर्नियर कैलिपर्स','vernier,vernier calipers,vernier callipers,callipers,calipers,vernier caliper',320,18,'1pc piece'],
 ['Screw Gauge 0-25mm','स्क्रू गेज','screw gauge,micrometer',290,18,'1pc piece'],
 ['Spherometer','गोलाईमापी','spherometer',260,18,'1pc piece'],
 ['Spring Balance 500g','कमानीदार तुला','spring balance',140,18,'1pc piece'],
 ['Metre Scale Wooden 1m','मीटर स्केल','metre scale,meter scale,ruler,scale',95,18,'1pc piece'],
 ['Simple Pendulum Bob Set','लोलक','pendulum,bob,pendulum bob',180,18,'1pc set'],
 ['Slotted Weights 10g to 100g','खांचेदार बाट','slotted weights,weight set,weights,hanger',650,18,'1pc set'],
 ['Digital Stopwatch','विराम घड़ी','stop watch,stopwatch',340,18,'1pc piece'],
 ['Inclined Plane with Protractor','आनत तल','inclined plane',1450,18,'1pc piece'],
 ['Pulley Single Aluminium','घिरनी','pulley,ghirni',120,18,'1pc piece'],
 ['Sonometer with Accessories','सोनोमीटर','sonometer',2800,18,'1pc piece'],
 ['Tuning Fork Set of 8','स्वरित्र द्विभुज','tuning fork,tuning forks',1600,18,'1pc set'],
 ['Digital Balance 200g 0.01g','डिजिटल तराजू','digital balance,weighing balance,balance,scale',3800,18,'1pc piece']
],
OPT:[
 ['Convex Lens 15cm Focal 50mm','उत्तल लेंस','convex lens,lens,convex',70,18,'1pc piece,10pc box'],
 ['Concave Lens 15cm Focal 50mm','अवतल लेंस','concave lens,concave',70,18,'1pc piece,10pc box'],
 ['Concave Mirror 15cm with Stand','अवतल दर्पण','concave mirror,mirror',120,18,'1pc piece'],
 ['Convex Mirror 15cm with Stand','उत्तल दर्पण','convex mirror,mirror',120,18,'1pc piece'],
 ['Glass Prism Equilateral 50mm','प्रिज़्म','prism,glass prism',110,18,'1pc piece,10pc box'],
 ['Glass Slab Rectangular 75x50mm','कांच का स्लैब','glass slab,slab',90,18,'1pc piece'],
 ['Optical Bench 1m Metal','प्रकाशीय बेंच','optical bench',2400,18,'1pc piece'],
 ['Board Pins','आलपिन','pins,board pins,alpin,drawing pins',0.25,18,'500pc box'],
 ['Lens Holder Stand','लेंस होल्डर','lens holder,lens stand',85,18,'1pc piece'],
 ['Ray Box with Slits','रे बॉक्स','ray box',950,18,'1pc piece']
],
ELE:[
 ['Ammeter 0-3A DC','एमीटर','ammeter',380,18,'1pc piece'],
 ['Voltmeter 0-5V DC','वोल्टमीटर','voltmeter',380,18,'1pc piece'],
 ['Galvanometer 30-0-30','गैल्वेनोमीटर','galvanometer',420,18,'1pc piece'],
 ['Rheostat 50 Ohm 2A','धारा नियंत्रक','rheostat',880,18,'1pc piece'],
 ['Resistance Box 0-10 Ohm','प्रतिरोध बॉक्स','resistance box,res box',950,18,'1pc piece'],
 ['Metre Bridge','मीटर ब्रिज','metre bridge,meter bridge,slide wire bridge',1650,18,'1pc piece'],
 ['Potentiometer 10 Wire','विभवमापी','potentiometer',3200,18,'1pc piece'],
 ['Battery Eliminator 2-12V 2A','बैटरी एलिमिनेटर','battery eliminator,eliminator,power supply',1150,18,'1pc piece'],
 ['Plug Key One Way','प्लग कुंजी','plug key,key',65,18,'1pc piece'],
 ['Connecting Wire with Crocodile Clips','जोड़ने वाले तार','connecting wire,connecting wires,wire,wires,patch cord',14,18,'10pc bundle'],
 ['Bar Magnet 75mm','छड़ चुंबक','bar magnet,magnet,chumbak,चुंबक',140,18,'1pc pair'],
 ['Magnetic Compass 25mm','चुंबकीय सुई','compass,magnetic needle,magnetic compass',45,18,'1pc piece,10pc box'],
 ['Dry Cell 1.5V AA','सेल','cell,battery,aa cell,cells',18,18,'10pc pack'],
 ['Solenoid Coil on Board','परिनालिका','solenoid',260,18,'1pc piece'],
 ['Nichrome Wire 26 SWG','नाइक्रोम तार','nichrome,nichrome wire',2200,18,'50g roll']
],
KIT:[
 ['Class 10 Physics Lab Kit','कक्षा 10 भौतिकी किट','physics kit,class 10 physics kit',6800,18,'1pc kit'],
 ['Class 10 Chemistry Lab Kit','कक्षा 10 रसायन किट','chemistry kit,class 10 chemistry kit',7400,18,'1pc kit'],
 ['Ohm Law Apparatus Kit','ओम का नियम किट','ohms law kit,ohm law,ohms law',1850,18,'1pc kit'],
 ['Optics Experiment Kit','प्रकाशिकी किट','optics kit',2600,18,'1pc kit'],
 ['Electromagnetism Demo Kit','विद्युत चुंबकत्व किट','electromagnetism kit,em kit',2200,18,'1pc kit'],
 ['Simple Circuit Kit Class 6 to 8','सरल परिपथ किट','circuit kit,simple circuit',950,18,'1pc kit'],
 ['Molecular Model Kit Student','आणविक मॉडल','molecular model,ball and stick,model kit',650,18,'1pc kit']
],
CON:[
 ['Filter Paper Circles 11cm','फिल्टर पेपर','filter paper,filter',2.4,5,'100pc pack'],
 ['Filter Paper Circles 12.5cm','फिल्टर पेपर बड़ा','filter paper,filter',3,5,'100pc pack'],
 ['Distilled Water','आसुत जल','distilled water,di water,aasut jal',22,5,'5L can,20L can'],
 ['Absorbent Cotton Wool','रुई','cotton,cotton wool,rui',420,5,'400g roll'],
 ['Tissue Roll','टिशू','tissue,tissue paper',40,18,'6pc pack'],
 ['Bottle Labels','लेबल','labels,stickers,bottle labels',1.5,18,'100pc pack'],
 ['Graph Paper A4','ग्राफ पेपर','graph paper,graph',0.8,5,'100pc pack'],
 ['Matchbox','माचिस','match box,matchbox,matches',2,5,'10pc pack'],
 ['Glassware Cleaning Detergent','कांच साफ़ करने का घोल','detergent,glassware detergent,lab soap',180,18,'1L bottle,5L can'],
 ['Test Tube Brush','परखनली ब्रश','brush,test tube brush',25,18,'12pc pack']
]};

const ZONE = {ACD:'Acid cabinet',SLT:'Chemical rack',IND:'Chemical rack',ORG:'Solvent store',GLS:'Glassware rack',HDW:'Hardware rack',SAF:'Safety shelf',MEC:'Instrument shelf',OPT:'Instrument shelf',ELE:'Instrument shelf',KIT:'Kit store',CON:'Consumables rack'};
const LEAD = {ACD:6,SLT:6,ORG:6,IND:5,GLS:5,HDW:5,SAF:4,MEC:8,OPT:8,ELE:8,KIT:10,CON:3};

function parseVariant(v){
  const m = v.match(/^([\d.]+)(kg|g|L|ml|pc)\s+(\w+)$/);
  return {size:+m[1],unit:m[2],sell:m[3]};
}
/* sample minimum selling price: about 12% under list, rounded like the list price */
function minSell(price){ const m=price*0.88; return price>=100?Math.round(m):Math.round(m*2)/2; }
function baseQty(size,unit){ // in kg / L / pc
  if(unit==='g')return size/1000; if(unit==='ml')return size/1000; return size;
}
function sizeLabel(pv){
  if(pv.unit==='pc') return pv.size>1 ? '('+pv.sell+' of '+pv.size+')' : '';
  return pv.size+pv.unit;
}

function buildProducts(){
  const r = rng(7);
  const out = [];
  for(const c of CATS){
    let n = 0;
    for(const it of ITEMS[c.id]){
      const [name,hi,al,ppu,gst,vars] = it;
      for(const v of vars.split(',')){
        const pv = parseVariant(v.trim());
        n++;
        const bq = baseQty(pv.size,pv.unit);
        const bulk = pv.unit==='pc' ? (bq>=50?0.9:bq>=10?0.94:1) : (bq>=5?0.9:bq>=2?0.92:1);
        let price = ppu*bq*bulk*(0.97+r()*0.06);
        price = price>=100?Math.round(price):Math.round(price*2)/2;
        const big = bq>=5 && /L|kg/.test(pv.unit);
        const lbl = sizeLabel(pv);
        out.push({
          sku:c.id+'-'+String(n).padStart(3,'0'), name:lbl?name+' '+lbl:name, base:name, hi, cat:c.id,
          aliases:al.split(',').map(s=>s.trim()).filter(Boolean),
          packSize:pv.size, packUnit:pv.unit, sellUnit:pv.sell, price, gst, floor: minSell(price),
          active:true, lead: LEAD[c.id] + Math.floor(r()*3),
          zone: big?'Bulk store':ZONE[c.id],
          isNew:false
        });
      }
    }
  }
  return out;
}

/* ---------- customers ---------- */
const AREAS = ['Lalpur','Harmu','Doranda','Kanke Road','Bariatu','Morabadi','Hinoo','Ashok Nagar','Kokar','Ratu Road','Argora','Namkum','Hatia','Booty More','Circular Road','Piska More','Dhurwa','Tupudana','Bundu','Ormanjhi'];
const CUST_DEFS = [
 ['CBSE school',['Kanke Valley Public School','Harmu Heritage School','Morabadi Model Senior Secondary','Bariatu Academy','Hill View International School','Swarnarekha Public School','Ashok Nagar Senior Secondary School','Doranda Central Academy','Greenwood Public School Kokar','Ratu Road Vidya Niketan','Sunbeam Senior Secondary School','Argora Scholars Academy','Tagore Public School Hatia','Dhurwa Modern School','Lotus Valley School Namkum','Kendriya Style Model School Hinoo','Pioneer Public School','Bright Future Senior Secondary']],
 ['ICSE school',['St. Columba Style Convent School','Lalpur Convent High School','Loreto Style Girls School Ranchi','Bishop Westcott Style School','Sacred Heart Convent Doranda','Holy Family School Kanke','Carmel Style Girls High School','Don Bosco Style Academy Booty More','St. Michael Style School Piska More','Mount Carmel Style School']],
 ['Govt school',['Govt. Upgraded High School Namkum','Govt. Girls High School Hinoo','Rajkiya Utkramit Vidyalaya Ormanjhi','Govt. Model School Bundu','Govt. Plus Two High School Kanke','Govt. High School Tupudana','Kasturba Gandhi Balika Vidyalaya Ratu','Govt. Senior Secondary School Hatia','Govt. Plus Two High School Doranda','Govt. Middle School Argora','Govt. High School Kokar','Govt. Inter College Bundu']],
 ['Junior college',['Ranchi Junior Science College','Doranda Inter Science College','Morabadi Plus Two College','Jharkhand Science Academy (Inter)','Lalpur Women\'s Inter College','Kanke Road Science Institute']],
 ['Coaching centre',['Apex Science Classes','Pinnacle JEE Academy','Vigyan Tutorials','Concept Physics Centre','Momentum NEET Classes','Bright Minds Science Tuition']]
];
const FIRST=['Rakesh','Sunita','Amit','Pooja','Vikas','Neha','Sanjay','Anita','Rohit','Kavita','Manoj','Priya','Deepak','Ritu','Arun','Meena','Suresh','Shalini','Ajay','Nisha','Rajesh','Seema','Vivek','Anjali','Pankaj','Rekha','Alok','Swati','Nitin','Kiran','Joseph','Mary','Thomas','Agnes'];
const LAST=['Sharma','Gupta','Verma','Singh','Agarwal','Mahato','Prasad','Kumar','Jha','Sahu','Oraon','Mishra','Tiwari','Khan','Das','Munda','Pandey','Srivastava','Toppo','Ekka','Kujur','Lakra'];
const ROLE = {'CBSE school':['Lab assistant','Chemistry teacher','Physics teacher','Head of science','Bursar'],'ICSE school':['Lab assistant','Science coordinator','Bursar','Chemistry teacher'],'Govt school':['Principal','Science teacher','Headmaster'],'Junior college':['Lab in-charge','HoD Chemistry','HoD Physics','Purchase clerk'],'Coaching centre':['Centre manager','Physics faculty','Owner']};

function buildCustomers(){
  const r = rng(11);
  const out=[{id:'C000',name:'Cash / Walk-in Customer',cat:'Walk-in',contact:'Counter sale',phone:'',email:'',gstin:'',area:'Counter',bill:'Counter sale, no address',ship:'Collected at warehouse',credit:0,outstanding:0,portal:false,active:true,freq:0}];
  let n=1;
  for(const [cat,names] of CUST_DEFS){
    for(const nm of names){
      let area=AREAS.find(a=>nm.includes(a))||AREAS[Math.floor(r()*AREAS.length)];
      const f=FIRST[Math.floor(r()*FIRST.length)], l=LAST[Math.floor(r()*LAST.length)];
      const role=ROLE[cat][Math.floor(r()*ROLE[cat].length)];
      const plot = 10+Math.floor(r()*380);
      const credit = cat==='CBSE school'?75000+Math.round(r()*5)*25000:cat==='ICSE school'?75000+Math.round(r()*5)*25000:cat==='Govt school'?50000+Math.round(r()*2)*25000:cat==='Junior college'?150000+Math.round(r()*6)*25000:25000+Math.round(r()*3)*10000;
      out.push({
        id:'C'+String(n).padStart(3,'0'), name:nm, cat, contact:f+' '+l+' ('+role+')',
        phone:'+91 9'+String(Math.floor(r()*900000000)+100000000),
        email:nm.toLowerCase().replace(/[^a-z]+/g,'.').replace(/^\.|\.$/g,'').slice(0,22)+'@example.in',
        gstin: cat==='Govt school'||cat==='Coaching centre'&&r()<0.5?'':'20'+'ABCDEFGHJK'[Math.floor(r()*10)]+'AAT'+'ABCDEFGHJK'[Math.floor(r()*10)]+String(1000+Math.floor(r()*8999))+'MZ1Z'+Math.floor(r()*9),
        area, bill:plot+', '+area+', Ranchi, Jharkhand 8340'+String(Math.floor(r()*30)).padStart(2,'0'),
        ship: r()<0.7?'Same as billing':'Science lab store, '+nm+', '+area+', Ranchi',
        credit, outstanding:0, portal: cat==='Govt school'?r()<0.1:r()<0.45, active:true,
        freq: cat==='Junior college'?0.32+r()*0.1:cat==='CBSE school'?0.15+r()*0.1:cat==='ICSE school'?0.14+r()*0.08:cat==='Govt school'?0.05+r()*0.05:0.07+r()*0.05,
        size: cat==='Junior college'?1.5:cat==='Coaching centre'?0.7:cat==='Govt school'?0.9:1
      });
      n++;
    }
  }
  return out;
}

/* customer-type price adjustments (% vs base list) */
LS.CAT_DISC = {'Walk-in':3,'CBSE school':0,'ICSE school':0,'Govt school':-2,'Junior college':-4,'Coaching centre':1};

LS.SUPPLIERS = ['Vadodara Fine Chemicals','Kolkata Reagents & Solvents','Haridwar Lab Glass Works','Ambala Scientific Instruments','EduKit Manufacturers Ambala','Delhi Safety Gear Pvt','Ranchi Paper & Consumables'];

function dayKey(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
LS.dayKey = dayKey;
function parseDay(k){const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)}
LS.parseDay = parseDay;

/* school calendar: how busy ordering is on a given date (0 = closed) */
function season(dt){
  const dow=dt.getDay(), m=dt.getMonth()+1, d=dt.getDate();
  if(dow===0) return 0;
  let f = dow===6?0.45:1;
  if(m===10 && d>=16 && d<=22) f*=0.15;            // Durga Puja break
  if(m===11 && d>=6 && d<=16) f*=0.3;              // Diwali and Chhath
  if((m===12 && d>=24) || (m===1 && d<=1)) f*=0.2; // winter break
  if((m===5 && d>=15) || m===6) f*=0.25;           // summer vacation
  if((m===11 && d>=20) || m===12 || m===1) f*=1.35; // practical exams and pre-boards
  if(m===4) f*=1.5;                                // new session restocking
  return f;
}
LS.season = season;

/* ---------- world generator ----------
   anchorKey: 'YYYY-MM-DD' of the demo's "today" when data was generated. */
LS.generate = function(anchorKey){
  const r = rng(2026);
  const products = buildProducts();
  const customers = buildCustomers();
  const anchor = parseDay(anchorKey);
  const DAYS = 120;
  const t0 = new Date(anchor); t0.setDate(t0.getDate()-DAYS);
  const dayTs = (d,h,m)=>{const x=new Date(anchor);x.setDate(x.getDate()+d);x.setHours(h,m||0,0,0);return x.getTime()};

  /* product demand profiles: practical-exam staples climb, a few slow-moving instruments sit */
  const STAPLE = /test tube 15|filter paper circles 11|hydrochloric acid 35|litmus|distilled water|nitrile gloves medium|beaker borosilicate 250|connecting wire|sulphuric|phenolphthalein|conical flask|dropper|glass slide|graph paper|sodium hydroxide|copper sulphate/i;
  const RISING = /oxalic|permanganate|ferrous ammonium|phenolphthalein|methyl orange|burette|pipette|vernier|screw gauge|metre bridge|rheostat|galvanometer|resistance box/i;
  const DEAD = /desiccator|potentiometer|ray box|separating funnel|fire blanket|spherometer|formaldehyde|tuning fork/i;
  const OVER = /lab coat cotton small|molecular model|inclined plane|safranin|ethyl acetate/i;
  const SHORT = /test tube 15|nitrile gloves medium|filter paper circles 11|bar magnet/i;
  const prof = {};
  products.forEach((p,i)=>{
    const u = r();
    let pop = 0.35+Math.pow(u,1.8)*4;
    if(STAPLE.test(p.name)) pop = 3.5+u*3;
    let kind='normal';
    const roll=r();
    if(DEAD.test(p.base)) kind='dead';
    else if(OVER.test(p.base)) kind='overstock';
    else if(SHORT.test(p.base)) kind='short';
    else if(RISING.test(p.base)) kind='rising';
    else if(roll<0.04 && !STAPLE.test(p.name)) kind='dead';
    else if(roll<0.08 && !STAPLE.test(p.name)) kind='overstock';
    if(kind==='overstock') pop=Math.min(pop,0.5);
    if(kind==='short'||kind==='rising') pop=Math.max(pop,2.2);
    if(p.price>2500) pop*=0.45;
    prof[p.sku]={pop,kind};
  });
  // two brand-new products with short history
  const newOnes=[{sku:'IND-901',name:'Digital pH Meter Pocket',base:'Digital pH Meter Pocket',hi:'डिजिटल पीएच मीटर',cat:'IND',aliases:['ph meter','digital ph','ph pen'],packSize:1,packUnit:'pc',sellUnit:'piece',price:1450,floor:1275,gst:18,active:true,lead:7,zone:'Instrument shelf',isNew:true},
                 {sku:'KIT-901',name:'Solar Energy Experiment Kit',base:'Solar Energy Experiment Kit',hi:'सौर ऊर्जा किट',cat:'KIT',aliases:['solar kit','solar panel kit'],packSize:1,packUnit:'pc',sellUnit:'kit',price:1650,floor:1450,gst:18,active:true,lead:9,zone:'Kit store',isNew:true}];
  newOnes.forEach(p=>{products.push(p);prof[p.sku]={pop:2.2,kind:'new',since:-12}});

  /* what each kind of customer buys */
  const catAffinity = {
    'CBSE school':{ACD:1.2,SLT:1.2,ORG:0.8,IND:1.2,GLS:1.3,HDW:1.1,SAF:1,MEC:1.2,OPT:1.1,ELE:1.2,KIT:0.8,CON:1.2},
    'ICSE school':{ACD:1.1,SLT:1.2,ORG:0.9,IND:1.3,GLS:1.3,HDW:1.1,SAF:1.1,MEC:1.1,OPT:1.1,ELE:1.1,KIT:0.7,CON:1.2},
    'Govt school':{ACD:0.7,SLT:0.8,ORG:0.3,IND:1,GLS:1,HDW:1.3,SAF:0.6,MEC:0.8,OPT:0.9,ELE:0.9,KIT:2.2,CON:1.1},
    'Junior college':{ACD:1.7,SLT:1.7,ORG:1.4,IND:1.5,GLS:1.6,HDW:1.2,SAF:1.1,MEC:1.2,OPT:1,ELE:1.4,KIT:0.3,CON:1.3},
    'Coaching centre':{ACD:0.3,SLT:0.4,ORG:0.2,IND:0.5,GLS:0.5,HDW:0.6,SAF:0.4,MEC:1.4,OPT:1.3,ELE:1.5,KIT:1.8,CON:0.8}
  };
  const favs = {};
  for(const c of customers){
    if(c.id==='C000')continue;
    const aff = catAffinity[c.cat];
    const scored = products.map(p=>{
      let w=(prof[p.sku].pop+0.15)*(aff[p.cat]||0.5)*(0.3+r());
      const bq = baseQty(p.packSize,p.packUnit);
      const multi = p.packUnit==='pc' && p.packSize>1;
      if(c.cat==='Junior college') w*= (p.packUnit==='L'&&bq>=2.5)||multi?1.6:p.packUnit==='ml'&&bq<=0.125?0.7:1;
      else if(c.cat==='Govt school'||c.cat==='Coaching centre') w*= (p.packUnit==='L'&&bq>=2.5)?0.4:p.price>3000?0.5:1;
      else w*= (p.packUnit==='L'&&bq>=2.5)?0.7:1;
      return [p.sku,w,Math.pow(r(),1/Math.max(1e-6,w))];
    }).sort((a,b)=>b[2]-a[2]).map(x=>[x[0],x[1]]);
    favs[c.id]=scored.slice(0,30+Math.floor(r()*30));
  }

  /* orders */
  const orders=[]; let seq=10001;
  const pmap = Object.fromEntries(products.map(p=>[p.sku,p]));
  const cmap = Object.fromEntries(customers.map(c=>[c.id,c]));
  function catPrice(c,p){return Math.round(p.price*(1+(LS.CAT_DISC[c.cat]||0)/100)*100)/100}
  const CLASS_SET = {MEC:1,OPT:1,ELE:1};
  function qtyFor(p,c){
    const single = p.packUnit==='pc' && p.packSize===1;
    let q;
    if(p.sellUnit==='kit') q = 1+Math.floor(r()*(c.cat==='Govt school'?4:2));
    else if(single && p.price>=1500) q = 1+Math.floor(r()*2);
    else if(single && CLASS_SET[p.cat]) q = 4+Math.floor(r()*12);            // class sets for practicals
    else if(single && (p.cat==='GLS'||p.cat==='HDW')) q = 2+Math.floor(r()*11);
    else if(single && p.cat==='SAF') q = p.base.startsWith('Lab Coat')?5+Math.floor(r()*16):1+Math.floor(r()*4);
    else if(p.packUnit==='pc') q = 1+Math.floor(r()*4);                      // boxes and packs
    else if(p.packUnit==='L' && p.packSize>=5) q = 1+Math.floor(r()*3);
    else q = 1+Math.floor(r()*4);                                            // bottles and jars
    return Math.max(1,Math.round(q*(c.size||1)*(0.7+r()*0.6)));
  }
  // negotiated prices: annual rate contracts with some schools and colleges
  const special = {};
  customers.filter(c=>c.cat!=='Walk-in'&&c.cat!=='Coaching centre'&&r()<0.5).forEach(c=>{
    special[c.id]={};
    favs[c.id].slice(0,5+Math.floor(r()*8)).forEach(([sku])=>{
      const p=pmap[sku]; const base=catPrice(c,p);
      special[c.id][sku]= Math.round(base*(0.93+r()*0.04)*(base>=100?1:100))/(base>=100?1:100);
    });
  });
  function priceFor(c,p){ const s=special[c.id]&&special[c.id][p.sku]; return s!=null?s:catPrice(c,p) }
  const walkPool = products.filter(p=>p.price<600).map(p=>[p.sku,prof[p.sku].pop+0.2]);

  for(let d=-DAYS; d<=0; d++){
    const dt=new Date(anchor);dt.setDate(dt.getDate()+d);
    let sf = season(dt);
    if(d>=-1) sf=Math.max(sf,0.8); // keep live work on the board for the demo
    if(!sf) continue;
    for(const c of customers){
      if(c.id==='C000'){ if(r()>0.3*Math.min(1,sf)) continue; }
      else { if(r()>(c.freq||0.1)*1.4*sf*(d===0?1.8:1)) continue; }
      const pool = c.id==='C000'?walkPool:favs[c.id];
      const nLines = c.id==='C000'?1+Math.floor(r()*3):4+Math.floor(r()*(c.cat==='Junior college'?14:c.cat==='Coaching centre'?4:9));
      const used=new Set(); const lines=[];
      const tot = pool.reduce((s,x)=>s+x[1],0);
      for(let k=0;k<nLines*3&&lines.length<nLines;k++){
        let x=r()*tot, sku=pool[0][0];
        for(const [s,w] of pool){x-=w;if(x<=0){sku=s;break}}
        if(used.has(sku))continue;
        const pr=prof[sku];
        if(pr.kind==='dead' && d>-75) continue;
        if(pr.kind==='new' && d<pr.since) continue;
        if(pr.kind==='overstock' && r()<0.6) continue;
        if(pr.kind==='rising' && d<-28 && r()<0.6) continue;
        used.add(sku);
        const p=pmap[sku];
        let q=c.id==='C000'?1+Math.floor(r()*3):qtyFor(p,c);
        if(pr.kind==='rising' && d>=-28) q=Math.ceil(q*1.4);
        lines.push({sku,q,price:c.id==='C000'?catPrice(c,p):priceFor(c,p),gst:p.gst});
      }
      if(!lines.length)continue;
      const chR=r();
      const ch = c.id==='C000'?'staff':chR<(c.cat==='Govt school'?0.55:0.3)?'handwritten':(c.portal&&chR<0.6)?'portal':'staff';
      const h = 9+Math.floor(r()*6), m=Math.floor(r()*60);
      orders.push({id:'ORD-'+(seq++),cust:c.id,ch,ts:dayTs(d,h,m),lines,st:'Delivered',seed:true});
    }
  }
  orders.sort((a,b)=>a.ts-b.ts);
  orders.forEach((o,i)=>o.id='ORD-'+(10001+i));

  /* statuses for the most recent orders */
  const today = orders.filter(o=>o.ts>=dayTs(0,0));
  const yest = orders.filter(o=>o.ts>=dayTs(-1,0)&&o.ts<dayTs(0,0));
  yest.forEach(o=>{o.st=r()<0.85?'Delivered':'Dispatched'});
  const plan=['Dispatched','Dispatched','Dispatched','Packed','Packed','Packed','Picking','Picking','Picking','Picking','Confirmed','Confirmed','Confirmed','Confirmed','Confirmed','Pending approval','Pending approval','Pending approval','Draft','Draft'];
  today.sort((a,b)=>a.ts-b.ts).forEach((o,i)=>{ o.st = plan[Math.floor(i/today.length*plan.length)] || 'Confirmed';
    if(o.st==='Pending approval') o.ch='portal';
    if(o.st==='Draft') o.ch='handwritten';
  });
  // ensure portal customers for pending approval
  today.filter(o=>o.st==='Pending approval').forEach(o=>{ if(!cmap[o.cust].portal){ cmap[o.cust].portal=true; } });

  /* ---------- inventory simulation ---------- */
  // daily demand per sku for fulfilled + live orders
  const demand = {}; // sku -> array DAYS+1
  products.forEach(p=>demand[p.sku]=new Array(DAYS+1).fill(0));
  const dayIdx = ts=>{const dd=Math.floor((ts-t0.getTime())/864e5);return Math.min(DAYS,Math.max(0,dd))};
  for(const o of orders){ if(o.st==='Draft'||o.st==='Pending approval')continue; for(const l of o.lines) demand[l.sku][dayIdx(o.ts)]+=l.q }

  const txns=[]; let tid=1;
  const tx=(ts,sku,type,dP,dR,ref,note)=>txns.push({id:tid++,ts,sku,type,dP,dR,ref:ref||'',note:note||''});
  const SUP=LS.SUPPLIERS;
  const supFor = c=>({ACD:0,SLT:0,ORG:1,IND:0,GLS:2,HDW:2,SAF:5,MEC:3,OPT:3,ELE:3,KIT:4,CON:6})[c];
  const grnSeq={n:5001};
  for(const p of products){
    const pr=prof[p.sku]; const dem=demand[p.sku];
    const total=dem.reduce((a,b)=>a+b,0);
    const add=Math.max(0.05,total/(DAYS+1));
    const lead=p.lead;
    let stock;
    if(pr.kind==='new'){ stock=0 } else stock=Math.ceil(add*(18+r()*25))+(pr.kind==='dead'?Math.ceil(3+r()*12):0);
    const startTs=t0.getTime()-864e5+8*36e5;
    if(stock>0) tx(startTs,p.sku,'OPENING',stock,0,'OB','Opening balance');
    let onOrder=0, arrival=-1, arrQty=0;
    for(let i=0;i<=DAYS;i++){
      const d=i-DAYS;
      const ts=dayTs(d,6,30);
      if(pr.kind==='new' && d===pr.since){ const q=Math.ceil(add*30)+10; tx(ts,p.sku,'RECEIPT',q,0,'GRN-'+(grnSeq.n++),SUP[supFor(p.cat)]); stock+=q; }
      if(i===arrival){ tx(ts,p.sku,'RECEIPT',arrQty,0,'GRN-'+(grnSeq.n++),SUP[supFor(p.cat)]); stock+=arrQty; onOrder=0; arrival=-1; }
      if(pr.kind==='overstock' && d===-70){ const q=Math.ceil(add*120)+20; tx(ts,p.sku,'RECEIPT',q,0,'GRN-'+(grnSeq.n++),SUP[supFor(p.cat)]+' (bulk deal)'); stock+=q; }
      const need=dem[i];
      if(need>stock){ const q=need-stock+Math.ceil(add*(pr.kind==='short'&&d>-12?0.5:3)); tx(dayTs(d,6,45),p.sku,'RECEIPT',q,0,'GRN-'+(grnSeq.n++),SUP[supFor(p.cat)]+' (urgent)'); stock+=q; }
      stock-=need;
      const rop=add*(lead+3);
      const allowReorder = !(pr.kind==='short'&&d>-14) && pr.kind!=='dead' && pr.kind!=='overstock';
      if(allowReorder && !onOrder && stock<rop && i+lead<=DAYS){ onOrder=1; arrival=i+lead; arrQty=Math.ceil(add*(12+r()*14)) }
      else if(allowReorder && !onOrder && stock<rop){ /* arrives after today: open PO, not booked */ }
    }
  }
  // adjustments sprinkled
  for(let k=0;k<26;k++){
    const p=products[Math.floor(r()*products.length)];
    const d=-Math.floor(r()*DAYS);
    const neg=r()<0.75;
    tx(dayTs(d,18,10),p.sku,'ADJUST',neg?-(1+Math.floor(r()*3)):1+Math.floor(r()*2),0,'ADJ-'+(300+k),neg?['Broken in storage','Bottle leaked','Cap seal damaged','Count correction'][Math.floor(r()*4)]:'Count correction (found extra)');
  }
  // order movements: issue for dispatched/delivered, reserve for live
  for(const o of orders){
    for(const l of o.lines){
      if(o.st==='Delivered'||o.st==='Dispatched') tx(o.ts+5*36e5,l.sku,'ISSUE',-l.q,0,o.id,'Dispatched to customer');
      else if(['Confirmed','Picking','Packed'].includes(o.st)) tx(o.ts+10*6e4,l.sku,'RESERVE',0,l.q,o.id,'Reserved for order');
    }
  }
  txns.sort((a,b)=>a.ts-b.ts||a.id-b.id);
  // keep physical stock from ever going below zero: flip damaging adjustments where needed
  const runMin={}, run={};
  for(const t of txns){ run[t.sku]=(run[t.sku]||0)+t.dP; runMin[t.sku]=Math.min(runMin[t.sku]==null?0:runMin[t.sku],run[t.sku]); }
  for(const t of txns){ if(runMin[t.sku]<0 && t.type==='ADJUST' && t.dP<0){ t.dP=-t.dP; t.note='Count correction (found extra)'; } }
  const run2={}; const fix={};
  for(const t of txns){ run2[t.sku]=(run2[t.sku]||0)+t.dP; if(run2[t.sku]<0) fix[t.sku]=Math.max(fix[t.sku]||0,-run2[t.sku]); }
  for(const sku in fix){ const op=txns.find(t=>t.sku===sku&&t.dP>0); if(op) op.dP+=fix[sku]; }
  txns.forEach((t,i)=>t.id=i+1);

  // outstanding balances: recent 20 days of delivered value, partially paid
  const ordVal = o=>o.lines.reduce((s,l)=>s+l.q*l.price*(1+l.gst/100),0);
  for(const o of orders){ if(o.ts>dayTs(-20,0) && (o.st==='Delivered'||o.st==='Dispatched')) cmap[o.cust].outstanding += ordVal(o)*(r()<0.5?1:0.4) }
  customers.forEach(c=>{
    if(c.credit){ const over=r()<0.12; const cap = c.credit*(over ? 1.04+r()*0.12 : 0.1+r()*0.75); c.outstanding = over ? cap : Math.min(c.outstanding, cap); }
    c.outstanding=Math.round(c.outstanding/100)*100; delete c.freq; delete c.size;});
  customers.find(c=>c.id==='C000').outstanding=0;

  // picking / packing details for in-flight seed orders
  for(const o of orders){
    if(o.st==='Packed'||o.st==='Dispatched'){
      o.pick={ts:o.ts+2*36e5,by:'Ramesh (picker)',lines:o.lines.map(l=>({picked:l.q,ok:true}))};
      o.pack={ts:o.ts+3*36e5,by:'Sunil (packer)',pkgs:1+Math.floor(o.lines.length/4)+' cartons',note:''};
    }
    if(o.st==='Dispatched') o.disp={ts:o.ts+5*36e5,vehicle:'JH01 '+['AB','CD','EF'][Math.floor(r()*3)]+' '+(1000+Math.floor(r()*8999)),driver:['Mukesh','Bablu','Raju'][Math.floor(r()*3)]};
    if(o.st==='Picking') o.pick={ts:null,by:'',lines:o.lines.map(()=>({picked:null,ok:false}))};
  }

  // AI review stats for historical handwritten orders
  for(const o of orders){ if(o.ch==='handwritten'){ o.ai={lines:o.lines.length,auto:Math.max(0,o.lines.length-Math.floor(r()*3)),corrected:0}; o.ai.corrected=o.lines.length-o.ai.auto } }

  return {anchor:anchorKey,products,customers,orders,txns,special,days:DAYS,t0:t0.getTime(),nextSeq:10001+orders.length,nextGrn:grnSeq.n};
};

/* ---------- sample handwritten notes ---------- */

/* ---------- sample handwritten notes (indent lists from school labs) ---------- */
LS.SAMPLE_NOTES = [
 {id:'s1',title:'Chemistry lab indent from a CBSE school',cust:'Kanke Valley Public School',lang:'English',
  head:'Kanke Valley Public School - Chem Lab',
  lines:['Conc. HCl 2.5 L - 2 btl','KMnO4 500g - 1 jar','Oxalic acid 500 g x 2','Phenolphthalein 125ml - 3','Burette 50ml - 10 nos','Conical flask 250ml - 2 box','Filter paper 11cm - 5 pkt','Nitrile gloves (M) - 2 box'],
  // expect: [sku, quantity, confidence] for the prepared reading
  expect:[['ACD-002',2,0.9],['SLT-003',1,0.88],['ACD-011',2,0.93],['IND-001',3,0.91],['GLS-016',10,0.95],['GLS-008',2,0.72],['CON-001',5,0.9],['SAF-006',2,0.86]]},
 {id:'s2',title:'Physics practicals list from an ICSE school',cust:'Lalpur Convent High School',lang:'English',
  head:'Lalpur Convent - Physics practicals',
  lines:['Vernier callipers - 15','Screw gauge - 15','Convex lens 15cm - 10','Glass prism 50mm x 10','Ammeter 0-3A - 6','Voltmeter 0-5V x 6','Connecting wires - 3 bundle','Battery eliminator - 4'],
  expect:[['MEC-001',15,0.95],['MEC-002',15,0.94],['OPT-001',10,0.78],['OPT-007',10,0.84],['ELE-001',6,0.92],['ELE-002',6,0.92],['ELE-010',3,0.81],['ELE-008',4,0.9]]},
 {id:'s3',title:'Hindi and English list from a government school',cust:'Rajkiya Utkramit Vidyalaya Ormanjhi',lang:'Mixed',
  head:'राजकीय उत्क्रमित विद्यालय, ओरमांझी',
  lines:['परखनली - 2 डिब्बा','Beaker 250ml - 12','नीला लिटमस पेपर - 10 पैकेट','Spirit lamp - 6','मैग्नीशियम रिबन - 2','Bar magnet - 5 जोड़ी','Distilled water 5 L - 4 can','नीला थोथा 500g - 1'],
  expect:[['GLS-014',2,0.82],['GLS-003',12,0.74],['IND-005',10,0.88],['HDW-002',6,0.9],['SLT-013',2,0.7],['ELE-011',5,0.85],['CON-003',4,0.91],['SLT-001',1,0.58]]}
];

})();
