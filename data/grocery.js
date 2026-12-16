/* LoopShift B2B Commerce MVP: sample master data and history generator.
   Everything here is made-up demo data for an Indian grocery wholesaler. */
(function(){
'use strict';
const LS = window.LS = window.LS || {};

/* ---------- seeded random ---------- */
function rng(seed){return function(){seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
LS.rng = rng;

/* ---------- categories ---------- */
const CATS = [
  {id:'RIC',name:'Rice & grains',hi:'चावल और अनाज',col:'#e8c872'},
  {id:'FLR',name:'Atta & flours',hi:'आटा',col:'#e9d9b0'},
  {id:'DAL',name:'Dals & pulses',hi:'दालें',col:'#f2b134'},
  {id:'OIL',name:'Oils & ghee',hi:'तेल और घी',col:'#f6d743'},
  {id:'SPW',name:'Whole spices',hi:'साबुत मसाले',col:'#a0522d'},
  {id:'SPG',name:'Ground spices & masalas',hi:'पिसे मसाले',col:'#d9481c'},
  {id:'SUG',name:'Sugar, salt & jaggery',hi:'चीनी, नमक, गुड़',col:'#cfd8dc'},
  {id:'TEA',name:'Tea & coffee',hi:'चाय और कॉफ़ी',col:'#6d4c41'},
  {id:'DRY',name:'Dairy & chilled',hi:'डेयरी',col:'#9ad0f5'},
  {id:'DFR',name:'Dry fruits & nuts',hi:'मेवे',col:'#c58b4e'},
  {id:'SAU',name:'Sauces & condiments',hi:'सॉस और अचार',col:'#c62828'},
  {id:'FRZ',name:'Frozen foods',hi:'फ्रोज़न',col:'#4fc3f7'},
  {id:'PKD',name:'Packaged & bakery needs',hi:'पैकेज्ड सामान',col:'#ab47bc'},
  {id:'PKG',name:'Packaging & disposables',hi:'पैकेजिंग',col:'#90a4ae'},
  {id:'CLN',name:'Cleaning supplies',hi:'सफ़ाई',col:'#26a69a'}
];
LS.CATS = CATS;
LS.SHELF = {RIC:540,FLR:120,DAL:365,OIL:270,SPW:540,SPG:300,SUG:720,TEA:365,DRY:21,DFR:240,SAU:270,FRZ:180,PKD:180}; // demo: typical shelf life in days by category

/* name | hindi | aliases (comma) | price per base unit (₹/kg, ₹/L or ₹/pc) | gst% | variants "size+unit sellunit" */
const ITEMS = {
RIC:[
 ['Basmati Rice Premium','बासमती चावल प्रीमियम','basmati,chawal basmati,बासमती',118,5,'1kg pack,5kg bag,25kg bag'],
 ['Basmati Rice Classic','बासमती चावल क्लासिक','basmati classic,biryani rice',92,5,'5kg bag,25kg bag'],
 ['Sella Basmati Rice','सेला बासमती चावल','sella,chawal sella,सेला',88,5,'5kg bag,25kg bag'],
 ['Sona Masoori Rice','सोना मसूरी चावल','sona masoori,masoori',56,5,'10kg bag,25kg bag'],
 ['Kolam Rice','कोलम चावल','kolam',52,5,'25kg bag'],
 ['Parboiled Rice','उसना चावल','usna,arwa,parboiled,मोटा चावल',38,0,'25kg bag,50kg bag'],
 ['Broken Rice','टुकड़ा चावल','tukda,kanki,broken',30,0,'25kg bag'],
 ['Poha Thick','पोहा मोटा','poha,chuda,चूड़ा',54,5,'1kg pack,5kg bag,25kg bag'],
 ['Poha Thin','पोहा पतला','thin poha',58,5,'1kg pack,25kg bag'],
 ['Suji Rava','सूजी','suji,rava,sooji,रवा',42,5,'1kg pack,5kg bag,25kg bag'],
 ['Dalia Wheat','दलिया','daliya,broken wheat',44,5,'1kg pack,25kg bag'],
 ['Sabudana','साबूदाना','sago,sabudana',78,5,'1kg pack,5kg bag'],
 ['Ragi Whole','रागी','ragi,mandua,मडुआ',48,0,'5kg bag'],
 ['Jowar','ज्वार','jowar,sorghum',46,0,'5kg bag'],
 ['Bajra','बाजरा','bajra,millet',40,0,'5kg bag'],
 ['Murmura Puffed Rice','मुरमुरा','murmura,muri,मुढ़ी',70,5,'1kg pack,5kg bag']
],
FLR:[
 ['Chakki Atta','चक्की आटा','atta,gehun atta,आटा',38,0,'5kg bag,10kg bag,50kg bag'],
 ['Maida','मैदा','maida,refined flour',36,0,'1kg pack,25kg bag,50kg bag'],
 ['Besan','बेसन','besan,gram flour,चने का आटा',92,5,'1kg pack,5kg bag,25kg bag'],
 ['Corn Flour','कॉर्न फ्लोर','cornflour,corn starch,arrowroot',70,5,'500g pack,1kg pack'],
 ['Rice Flour','चावल का आटा','rice atta,chawal atta',48,5,'1kg pack,5kg bag'],
 ['Multigrain Atta','मल्टीग्रेन आटा','multigrain',62,5,'5kg bag'],
 ['Sattu Chana','सत्तू','sattu',110,5,'1kg pack,5kg bag'],
 ['Makka Atta','मक्का आटा','makki atta,maize flour',44,0,'5kg bag']
],
DAL:[
 ['Toor Dal','अरहर दाल','arhar,tuvar,toor,अरहर',148,0,'1kg pack,5kg bag,30kg bag'],
 ['Moong Dal Yellow','मूंग दाल पीली','moong dal,मूंग',128,0,'1kg pack,5kg bag,30kg bag'],
 ['Moong Whole Green','साबुत मूंग','sabut moong,green moong',118,0,'1kg pack,5kg bag'],
 ['Masoor Dal','मसूर दाल','masoor,red lentil,मसूर',96,0,'1kg pack,5kg bag,30kg bag'],
 ['Chana Dal','चना दाल','chana dal,चना',92,0,'1kg pack,5kg bag,30kg bag'],
 ['Urad Dal White','उड़द दाल धुली','urad dhuli,urad',132,0,'1kg pack,5kg bag,30kg bag'],
 ['Urad Whole Black','साबुत उड़द','sabut urad,kali urad',116,0,'1kg pack,5kg bag'],
 ['Kabuli Chana','काबुली चना','chole,kabuli,छोले',124,0,'1kg pack,5kg bag,30kg bag'],
 ['Kala Chana','काला चना','black chana,kala chana',84,0,'1kg pack,5kg bag'],
 ['Rajma Red','राजमा','rajma,kidney beans',138,0,'1kg pack,5kg bag'],
 ['Lobia','लोबिया','lobia,black eyed beans',104,0,'1kg pack'],
 ['Matar Dry White','सूखी मटर','dry peas,matar',62,0,'1kg pack,30kg bag'],
 ['Soya Chunks','सोया बड़ी','soya badi,nutri',96,5,'1kg pack,5kg bag']
],
OIL:[
 ['Mustard Oil Kachi Ghani','सरसों तेल','sarson tel,mustard oil,सरसों',168,5,'1L bottle,5L can,15L tin'],
 ['Refined Soybean Oil','रिफाइंड सोयाबीन तेल','refined,soya oil,soybean',132,5,'1L pouch,5L can,15L tin'],
 ['Refined Sunflower Oil','रिफाइंड सूरजमुखी तेल','sunflower,surajmukhi,refined',148,5,'1L pouch,5L can,15L tin'],
 ['Groundnut Oil','मूंगफली तेल','groundnut,mungfali tel',190,5,'1L bottle,15L tin'],
 ['Rice Bran Oil','राइस ब्रान तेल','rice bran',142,5,'1L pouch,15L tin'],
 ['Palm Oil','पाम तेल','palmolein,palm',108,5,'15L tin'],
 ['Desi Ghee','देसी घी','ghee,ghi,घी',620,5,'1L tin,15kg tin'],
 ['Vanaspati','वनस्पति घी','dalda,vanaspati',140,5,'1kg pack,15kg tin'],
 ['Olive Oil Pomace','ऑलिव ऑयल','olive',560,5,'1L bottle']
],
SPW:[
 ['Jeera Cumin','जीरा','jeera,cumin,जीरा',420,5,'1kg pack,5kg bag'],
 ['Rai Mustard Seeds','राई','rai,sarson dana',120,5,'1kg pack'],
 ['Methi Seeds','मेथी दाना','methi,fenugreek',110,5,'1kg pack'],
 ['Saunf Fennel','सौंफ','saunf,fennel',210,5,'1kg pack'],
 ['Dhaniya Whole','साबुत धनिया','sabut dhaniya,coriander seeds',150,5,'1kg pack,5kg bag'],
 ['Kali Mirch','काली मिर्च','kali mirch,black pepper',780,5,'250g pack,1kg pack'],
 ['Laung Cloves','लौंग','laung,cloves',1150,5,'100g pack,1kg pack'],
 ['Elaichi Green','हरी इलायची','elaichi,cardamom,इलायची',2900,5,'100g pack,1kg pack'],
 ['Badi Elaichi','बड़ी इलायची','badi elaichi,black cardamom',1700,5,'100g pack,1kg pack'],
 ['Dalchini','दालचीनी','dalchini,cinnamon',520,5,'250g pack,1kg pack'],
 ['Tej Patta','तेज पत्ता','tej patta,bay leaf',160,5,'250g pack,1kg pack'],
 ['Sukhi Lal Mirch','सूखी लाल मिर्च','dry red chilli,sukhi mirch,साबुत मिर्च',260,5,'1kg pack,5kg bag'],
 ['Ajwain','अजवाइन','ajwain,carom',240,5,'1kg pack'],
 ['Kalonji','कलौंजी','kalonji,nigella',260,5,'1kg pack'],
 ['Javitri Mace','जावित्री','javitri,mace',2600,5,'100g pack'],
 ['Jaiphal Nutmeg','जायफल','jaiphal,nutmeg',1200,5,'100g pack'],
 ['Star Anise','चक्र फूल','chakri phool,star anise',980,5,'100g pack']
],
SPG:[
 ['Haldi Powder','हल्दी पाउडर','haldi,turmeric,हल्दी',190,5,'500g pack,1kg pack,5kg bag'],
 ['Lal Mirch Powder','लाल मिर्च पाउडर','mirchi powder,red chilli powder,lal mirch,मिर्च',260,5,'500g pack,1kg pack,5kg bag'],
 ['Kashmiri Mirch Powder','कश्मीरी मिर्च पाउडर','kashmiri mirch,deghi',420,5,'500g pack,1kg pack'],
 ['Dhaniya Powder','धनिया पाउडर','dhaniya powder,coriander powder,धनिया',170,5,'500g pack,1kg pack,5kg bag'],
 ['Jeera Powder','जीरा पाउडर','jeera powder,cumin powder',470,5,'500g pack,1kg pack'],
 ['Garam Masala','गरम मसाला','garam masala,गरम मसाला',560,5,'500g pack,1kg pack'],
 ['Chaat Masala','चाट मसाला','chaat masala',420,5,'500g pack,1kg pack'],
 ['Kitchen King Masala','किचन किंग मसाला','kitchen king',520,5,'500g pack,1kg pack'],
 ['Pav Bhaji Masala','पाव भाजी मसाला','pav bhaji',480,5,'500g pack'],
 ['Chole Masala','छोले मसाला','chole masala',470,5,'500g pack'],
 ['Biryani Masala','बिरयानी मसाला','biryani masala',640,5,'500g pack,1kg pack'],
 ['Sambar Masala','सांभर मसाला','sambar',430,5,'500g pack'],
 ['Amchur Powder','अमचूर','amchur,dry mango',360,5,'500g pack'],
 ['Hing Compounded','हींग','hing,asafoetida',2400,5,'100g pack'],
 ['Kasuri Methi','कसूरी मेथी','kasuri methi',420,5,'500g pack'],
 ['Meat Masala','मीट मसाला','meat masala,chicken masala',560,5,'500g pack'],
 ['Tandoori Masala','तंदूरी मसाला','tandoori',520,5,'500g pack']
],
SUG:[
 ['Sugar','चीनी','chini,sugar,शक्कर,चीनी',44,5,'1kg pack,5kg bag,50kg bag'],
 ['Iodised Salt','नमक','namak,salt,नमक',22,0,'1kg pack,25kg bag'],
 ['Rock Salt','सेंधा नमक','sendha,rock salt',60,0,'1kg pack'],
 ['Black Salt','काला नमक','kala namak',70,0,'1kg pack'],
 ['Jaggery','गुड़','gud,gur,jaggery',58,0,'1kg pack,10kg bag'],
 ['Mishri','मिश्री','mishri,rock sugar',96,5,'1kg pack'],
 ['Icing Sugar','पिसी चीनी','powdered sugar,icing',70,5,'1kg pack']
],
TEA:[
 ['CTC Tea Leaf','चाय पत्ती','chai patti,tea,चायपत्ती',360,5,'250g pack,1kg pack,5kg bag'],
 ['Dust Tea','डस्ट चाय','dust tea,chai dust',330,5,'1kg pack,5kg bag'],
 ['Green Tea Bags','ग्रीन टी','green tea',2.4,5,'100pc box'],
 ['Instant Coffee','इंस्टेंट कॉफ़ी','coffee,instant coffee',1100,5,'200g pack,1kg pack'],
 ['Filter Coffee Powder','फ़िल्टर कॉफ़ी','filter coffee',640,5,'500g pack']
],
DRY:[
 ['Paneer Fresh','पनीर','paneer,पनीर',360,5,'1kg block,5kg block'],
 ['Butter Salted','मक्खन','butter,makkhan',540,5,'500g block,5kg block'],
 ['Fresh Cream','फ्रेश क्रीम','cream,malai',260,5,'1L pack'],
 ['Skimmed Milk Powder','दूध पाउडर','milk powder,dairy whitener',380,5,'1kg pack,25kg bag'],
 ['Khoya','खोया','khoya,mawa',420,5,'1kg block'],
 ['Processed Cheese','चीज़','cheese,cheese block',520,12,'1kg block'],
 ['Mozzarella Cheese','मोज़रेला चीज़','mozzarella,pizza cheese',460,12,'2kg block'],
 ['Curd','दही','dahi,curd',70,0,'5kg bucket']
],
DFR:[
 ['Kaju W320','काजू','kaju,cashew,काजू',920,5,'1kg pack,10kg box'],
 ['Kaju Broken','काजू टुकड़ा','kaju tukda,broken cashew',720,5,'1kg pack'],
 ['Badam','बादाम','badam,almond',840,5,'1kg pack'],
 ['Kishmish','किशमिश','kishmish,raisins',360,5,'1kg pack'],
 ['Akhrot Giri','अखरोट','akhrot,walnut',1100,5,'1kg pack'],
 ['Pista','पिस्ता','pista,pistachio',1650,5,'250g pack,1kg pack'],
 ['Magaz Melon Seeds','मगज़','magaz,char magaz',780,5,'1kg pack'],
 ['Makhana','मखाना','makhana,fox nut',980,5,'250g pack,1kg pack'],
 ['Chironji','चिरौंजी','chironji',1900,5,'250g pack'],
 ['Khajoor Dates','खजूर','khajur,dates',260,5,'1kg pack']
],
SAU:[
 ['Tomato Ketchup','टमाटर सॉस','ketchup,tomato sauce,सॉस',120,5,'1kg pouch,5kg can'],
 ['Soy Sauce','सोया सॉस','soya sauce',90,5,'750ml bottle,5L can'],
 ['Green Chilli Sauce','हरी मिर्च सॉस','green chilli sauce',95,5,'750ml bottle,5L can'],
 ['Red Chilli Sauce','लाल मिर्च सॉस','red chilli sauce',95,5,'750ml bottle,5L can'],
 ['Vinegar Synthetic','सिरका','sirka,vinegar',40,5,'750ml bottle,5L can'],
 ['Mayonnaise Veg','मेयोनीज़','mayo,mayonnaise',170,5,'1kg pouch'],
 ['Schezwan Sauce','शेज़वान सॉस','schezwan',190,5,'1kg pouch'],
 ['Tomato Puree','टमाटर प्यूरी','puree',90,5,'1kg pouch'],
 ['Mixed Pickle','मिक्स अचार','achar,pickle',150,12,'5kg bucket'],
 ['Ginger Garlic Paste','अदरक लहसुन पेस्ट','ginger garlic,adrak lehsun',140,5,'1kg pouch'],
 ['Imli Tamarind','इमली','imli,tamarind',130,5,'1kg pack']
],
FRZ:[
 ['Frozen Green Peas','फ्रोज़न मटर','matar,frozen peas,मटर',120,5,'1kg pack,5kg bag'],
 ['French Fries','फ्रेंच फ्राइज़','fries,french fries',150,5,'2.5kg pack'],
 ['Frozen Sweet Corn','स्वीट कॉर्न','sweet corn,corn',160,5,'1kg pack'],
 ['Frozen Mixed Veg','मिक्स वेज','mix veg',140,5,'1kg pack'],
 ['Frozen Veg Momos','वेज मोमो','momos',8,5,'50pc pack'],
 ['Frozen Malabar Paratha','मालाबार पराठा','paratha',9,5,'20pc pack']
],
PKD:[
 ['Hakka Noodles','हक्का नूडल्स','noodles,chowmein,चाउमीन',96,12,'1kg pack'],
 ['Pasta Penne','पास्ता','pasta,penne',120,12,'1kg pack'],
 ['Seviyan Vermicelli','सेवइयां','sewai,vermicelli,seviyan',90,5,'1kg pack'],
 ['Papad Urad','पापड़','papad,papadum',260,5,'1kg pack'],
 ['Baking Powder','बेकिंग पाउडर','baking powder',260,18,'500g pack'],
 ['Baking Soda','खाने का सोडा','soda,meetha soda',90,18,'500g pack'],
 ['Custard Powder','कस्टर्ड पाउडर','custard',220,18,'500g pack'],
 ['Food Colour Orange','फ़ूड कलर','food colour,rang',480,18,'100g pack'],
 ['Kesar Saffron','केसर','kesar,saffron',220,5,'1g pack'],
 ['Rooh Afza Style Syrup','शरबत','sharbat,rose syrup',160,18,'750ml bottle']
],
PKG:[
 ['Aluminium Foil 72m','एल्युमिनियम फॉयल','foil,silver foil,पन्नी',620,18,'1pc roll'],
 ['Cling Film 300m','क्लिंग फिल्म','cling,wrap',780,18,'1pc roll'],
 ['Silver Container 750ml','सिल्वर कंटेनर','silver container,foil container,डिब्बा',4.2,18,'100pc pack'],
 ['Silver Container 450ml','सिल्वर कंटेनर छोटा','small container',3.4,18,'100pc pack'],
 ['Paper Plates 10in','पेपर प्लेट','paper plate,thali,दोना पत्तल',1.6,18,'100pc pack'],
 ['Paper Cups 150ml','पेपर कप','paper cup,glass,कप',0.9,18,'100pc pack'],
 ['Tissue Napkins','टिशू पेपर','tissue,napkin',0.4,18,'100pc pack'],
 ['Garbage Bags Large','कचरा बैग','garbage bag,dustbin bag',6,18,'30pc pack'],
 ['Biryani Box Kraft','बिरयानी बॉक्स','biryani box,kraft box',7.5,18,'50pc pack'],
 ['Butter Paper','बटर पेपर','butter paper',380,18,'1pc roll']
],
CLN:[
 ['Dishwash Liquid','डिशवॉश लिक्विड','dishwash,bartan sabun',85,18,'5L can'],
 ['Floor Cleaner','फ़्लोर क्लीनर','floor cleaner,phenyl',70,18,'5L can'],
 ['Hand Wash','हैंड वॉश','handwash,soap',95,18,'5L can'],
 ['Scrub Pads','स्क्रब पैड','scrub,jhaawa',12,18,'10pc pack'],
 ['Kitchen Degreaser','डीग्रीज़र','degreaser',140,18,'5L can']
]};

function parseVariant(v){
  const m = v.match(/^([\d.]+)(kg|g|L|ml|pc|m)\s+(\w+)$/);
  return {size:+m[1],unit:m[2],sell:m[3]};
}
/* sample minimum selling price: about 12% under list, rounded like the list price */
function minSell(price){ const m=price*0.88; return price>=100?Math.round(m):Math.round(m*2)/2; }
function baseQty(size,unit){ // in kg / L / pc
  if(unit==='g')return size/1000; if(unit==='ml')return size/1000; return size;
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
        const bulk = bq>=25?0.93:bq>=10?0.95:bq>=5?0.97:1;
        let price = ppu*bq*bulk*(0.97+r()*0.06);
        price = price>=100?Math.round(price):Math.round(price*2)/2;
        const big = (bq>=10 && /kg|L/.test(pv.unit))||pv.sell==='tin';
        out.push({
          sku:c.id+'-'+String(n).padStart(3,'0'), name:name+' '+(pv.size+pv.unit), base:name, hi, cat:c.id,
          aliases:al.split(',').map(s=>s.trim()).filter(Boolean),
          packSize:pv.size, packUnit:pv.unit, sellUnit:pv.sell, price, gst, floor: minSell(price),
          active:true, lead: c.id==='DRY'?2:c.id==='FRZ'?3:c.id==='DFR'||c.id==='SPW'?7:4 + Math.floor(r()*3),
          zone: big?'Bulk store':['Rack A','Rack B','Rack C','Chiller'][c.id==='DRY'||c.id==='FRZ'?3:Math.floor(r()*3)],
          isNew:false
        });
      }
    }
  }
  return out;
}

/* ---------- customers ---------- */
const AREAS = ['Lalpur','Harmu','Doranda','Kanke Road','Bariatu','Morabadi','Hinoo','Ashok Nagar','Kokar','Main Road','Upper Bazar','Ratu Road','Argora','Namkum','Hatia','Booty More','Circular Road','Piska More'];
const CUST_DEFS = [
 ['Restaurant',['Sharma Bhojnalaya','Spice Route Restaurant','Punjabi Tadka Dhaba','Annapurna Veg Restaurant','The Tandoor House','Biryani Junction','Green Leaf Family Restaurant','Moti Mahal Eatery','Chowmein Corner','South Spice Dosa Point','Baba Dhaba','Curry Leaf Bistro','Royal Rasoi','Maa Tara Hotel & Restaurant','Kebab Nation','Haldiram Style Sweets & Snacks','Café Morabadi','Delhi Darbar Restaurant','Udupi Sagar','Taste of Bihar','Momo Magic','Rasoi Ghar','Hotel Amrapali Restaurant','Pind Balluchi Style Kitchen']],
 ['Caterer',['Royal Caterers','Shubh Vivah Caterers','Annapurna Caterers','Krishna Banquets & Catering','Mangalam Event Caterers','Laxmi Tiffin Services','Utsav Catering Co.','Aashirwad Caterers','Shree Balaji Caterers','Daily Dabba Tiffins']],
 ['Hotel',['Hotel Kaveri','Hotel Ranchi Residency','The Capitol Hill Inn','Hotel Yuvraj Palace','Green Acres Resort','Hotel Arya','Hotel Radisson Style Suites','Lake View Hotel']],
 ['Institution',['Green Valley School Hostel Mess','City Care Hospital Canteen','Engineering College Boys Mess','Central Police Training Mess','Sunrise Old Age Home','Tech Park Corporate Cafeteria','Nursing College Hostel','Ramakrishna Ashram Kitchen','Steel Plant Staff Canteen','Women\'s Hostel Mess Doranda']],
 ['Retailer',['Mahavir Kirana Store','Gupta General Store','Jai Maa Durga Provision','Agarwal Super Mart','Daily Needs Mart','Shiv Shakti Kirana','Om Sai Provision Store','Fresh Basket Mini Mart','Ram Laxman Traders','Bajrang Kirana']]
];
const FIRST=['Rakesh','Sunita','Amit','Pooja','Vikas','Neha','Sanjay','Anita','Rohit','Kavita','Manoj','Priya','Deepak','Ritu','Arun','Meena','Suresh','Shalini','Ajay','Nisha','Rajesh','Seema','Vivek','Anjali','Pankaj','Rekha','Alok','Swati','Nitin','Kiran'];
const LAST=['Sharma','Gupta','Verma','Singh','Agarwal','Mahato','Prasad','Kumar','Jha','Sahu','Oraon','Mishra','Tiwari','Khan','Das','Munda','Pandey','Srivastava'];

function buildCustomers(){
  const r = rng(11);
  const out=[{id:'C000',name:'Cash / Walk-in Customer',cat:'Walk-in',contact:'Counter sale',phone:'',email:'',gstin:'',area:'Counter',bill:'Counter sale, no address',ship:'Collected at warehouse',credit:0,outstanding:0,portal:false,active:true,freq:0}];
  let n=1;
  for(const [cat,names] of CUST_DEFS){
    for(const nm of names){
      const area=AREAS[Math.floor(r()*AREAS.length)];
      const f=FIRST[Math.floor(r()*FIRST.length)], l=LAST[Math.floor(r()*LAST.length)];
      const plot = 10+Math.floor(r()*380);
      const credit = cat==='Retailer'?50000+Math.round(r()*4)*25000:cat==='Restaurant'?75000+Math.round(r()*5)*25000:cat==='Caterer'?150000+Math.round(r()*6)*25000:cat==='Hotel'?200000+Math.round(r()*6)*50000:150000+Math.round(r()*8)*50000;
      const big = cat==='Institution'||cat==='Hotel'||cat==='Caterer';
      out.push({
        id:'C'+String(n).padStart(3,'0'), name:nm, cat, contact:f+' '+l,
        phone:'+91 9'+String(Math.floor(r()*900000000)+100000000),
        email:nm.toLowerCase().replace(/[^a-z]+/g,'.').replace(/^\.|\.$/g,'').slice(0,22)+'@example.in',
        gstin: cat==='Retailer'&&r()<0.3?'':'20'+'ABCDEFGHJK'[Math.floor(r()*10)]+'AAPL'+String(1000+Math.floor(r()*8999))+'MZ1Z'+Math.floor(r()*9),
        area, bill:plot+', '+area+', Ranchi, Jharkhand 8340'+String(Math.floor(r()*30)).padStart(2,'0'),
        ship: r()<0.8?'Same as billing':'Kitchen gate, '+plot+'A, '+area+', Ranchi',
        credit, outstanding:0, portal: r()<0.35, active:true,
        freq: cat==='Institution'?0.9:cat==='Hotel'?0.75:cat==='Restaurant'?0.55+r()*0.35:cat==='Caterer'?0.35+r()*0.3:0.4+r()*0.3,
        size: big?1.6:cat==='Retailer'?1.2:1
      });
      n++;
    }
  }
  return out;
}

/* category price adjustments (% vs base list) */
LS.CAT_DISC = {'Walk-in':3,'Restaurant':0,'Hotel':-1.5,'Caterer':-2.5,'Institution':-3.5,'Retailer':-4};

function dayKey(d){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
LS.dayKey = dayKey;
function parseDay(k){const [y,m,d]=k.split('-').map(Number);return new Date(y,m-1,d)}
LS.parseDay = parseDay;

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

  /* product demand profiles */
  const prof = {};
  products.forEach((p,i)=>{
    const u = r();
    // zipf-like popularity
    let pop = 0.4+Math.pow(u,1.6)*6;
    let kind='normal';
    const roll=r();
    if(roll<0.07){kind='dead'}               // no sales in last ~75 days
    else if(roll<0.13){kind='overstock'}      // slow + big old receipt
    else if(roll<0.20){kind='short'}          // running low now
    else if(roll<0.25){kind='rising'}         // demand increasing
    if(kind==='overstock')pop=Math.min(pop,0.6);
    if(kind==='short'||kind==='rising')pop=Math.max(pop,2.5);
    prof[p.sku]={pop,kind};
  });
  // two brand-new products with short history
  const newOnes=[{sku:'PKD-901',name:'Peri Peri Seasoning 1kg',base:'Peri Peri Seasoning',hi:'पेरी पेरी मसाला',cat:'PKD',aliases:['peri peri','piri piri'],packSize:1,packUnit:'kg',sellUnit:'pack',price:540,floor:475,gst:5,active:true,lead:6,zone:'Rack C',isNew:true},
                 {sku:'SAU-901',name:'Mint Mayonnaise 1kg',base:'Mint Mayonnaise',hi:'पुदीना मेयो',cat:'SAU',aliases:['mint mayo','pudina mayo'],packSize:1,packUnit:'kg',sellUnit:'pouch',price:210,floor:185,gst:5,active:true,lead:5,zone:'Chiller',isNew:true}];
  newOnes.forEach(p=>{products.push(p);prof[p.sku]={pop:3,kind:'new',since:-12}});

  /* customer favourites */
  const catAffinity = {
    Restaurant:{RIC:1,FLR:1,DAL:1,OIL:1.3,SPG:1.4,SPW:1,DRY:1.4,SAU:1.3,FRZ:1,PKG:1.5,PKD:0.8,SUG:0.8,TEA:0.6,DFR:0.7,CLN:0.7},
    Caterer:{RIC:1.5,FLR:1.2,DAL:1.3,OIL:1.5,SPG:1.2,SPW:1.1,DRY:1.3,DFR:1.4,PKG:1.4,SUG:1,SAU:0.8,FRZ:0.6,PKD:0.6,TEA:0.6,CLN:0.5},
    Hotel:{RIC:1.2,FLR:1,DAL:1,OIL:1,SPG:1,SPW:1,DRY:1.4,TEA:1.3,SUG:1.1,SAU:1.1,FRZ:1.1,PKD:1,DFR:1,PKG:0.8,CLN:1.2},
    Institution:{RIC:1.8,FLR:1.8,DAL:1.8,OIL:1.4,SPG:1,SPW:0.7,SUG:1.4,TEA:1.4,DRY:0.8,SAU:0.4,FRZ:0.4,PKD:0.6,DFR:0.2,PKG:0.6,CLN:1.2},
    Retailer:{RIC:1.3,FLR:1.3,DAL:1.4,OIL:1.3,SPG:1.2,SPW:1.2,SUG:1.4,TEA:1.4,DFR:1,PKD:1.2,SAU:0.8,DRY:0.3,FRZ:0.2,PKG:0.4,CLN:0.8}
  };
  const favs = {};
  for(const c of customers){
    if(c.id==='C000')continue;
    const aff = catAffinity[c.cat];
    const scored = products.map(p=>{
      let w=(prof[p.sku].pop+0.15)*(aff[p.cat]||0.5)*(0.3+r());
      const bq = baseQty(p.packSize,p.packUnit);
      if(c.cat==='Retailer') w*= bq<=1?1.8:bq>=25?0.6:1;
      else if(c.cat==='Institution') w*= bq>=10?1.8:bq<=1?0.4:1;
      else w*= bq>=25?1.1:1;
      return [p.sku,w,Math.pow(r(),1/Math.max(1e-6,w))];
    }).sort((a,b)=>b[2]-a[2]).map(x=>[x[0],x[1]]);
    favs[c.id]=scored.slice(0,26+Math.floor(r()*24));
  }

  /* orders */
  const orders=[]; let seq=10001;
  const pmap = Object.fromEntries(products.map(p=>[p.sku,p]));
  const cmap = Object.fromEntries(customers.map(c=>[c.id,c]));
  function catPrice(c,p){return Math.round(p.price*(1+(LS.CAT_DISC[c.cat]||0)/100)*100)/100}
  function qtyFor(p,c){
    const bq=baseQty(p.packSize,p.packUnit);
    let q = bq>=25?1+Math.floor(r()*3):bq>=10?1+Math.floor(r()*4):bq>=5?1+Math.floor(r()*5):p.packUnit==='pc'?1+Math.floor(r()*6):2+Math.floor(r()*10);
    return Math.max(1,Math.round(q*(c.size||1)*(0.7+r()*0.6)));
  }
  // special prices: top customers get negotiated prices on some favourites
  const special = {};
  customers.filter(c=>c.cat!=='Walk-in'&&(c.cat!=='Retailer')&&r()<0.55).forEach(c=>{
    special[c.id]={};
    favs[c.id].slice(0,5+Math.floor(r()*8)).forEach(([sku])=>{
      const p=pmap[sku]; const base=catPrice(c,p);
      special[c.id][sku]= Math.round(base*(0.94+r()*0.04)*(base>=100?1:100))/(base>=100?1:100);
    });
  });
  function priceFor(c,p){ const s=special[c.id]&&special[c.id][p.sku]; return s!=null?s:catPrice(c,p) }

  for(let d=-DAYS; d<=0; d++){
    const dt=new Date(anchor);dt.setDate(dt.getDate()+d);
    const dow = dt.getDay();
    for(const c of customers){
      if(c.id==='C000'){ if(r()<0.35 && dow!==0){} else continue; }
      let prob = c.freq||0.2;
      if(dow===0) prob*=0.25;
      if(c.cat==='Caterer' && (dow===5||dow===6)) prob*=1.6;
      if(r()>prob) continue;
      const pool = c.id==='C000'?products.filter(p=>baseQty(p.packSize,p.packUnit)<=5).map(p=>[p.sku,prof[p.sku].pop+0.2]):favs[c.id];
      const nLines = c.id==='C000'?1+Math.floor(r()*4):3+Math.floor(r()*(c.cat==='Institution'?12:9));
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
        if(pr.kind==='rising' && d<-21 && r()<0.55) continue;
        used.add(sku);
        const p=pmap[sku];
        let q=qtyFor(p,c);
        if(pr.kind==='rising' && d>=-21) q=Math.ceil(q*1.4);
        lines.push({sku,q,price:priceFor(c,p),gst:p.gst});
      }
      if(!lines.length)continue;
      const chR=r();
      const ch = c.id==='C000'?'staff':chR<0.22?'handwritten':(c.portal&&chR<0.42)?'portal':'staff';
      const h = 7+Math.floor(r()*6), m=Math.floor(r()*60);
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
  const SUP=['Bharat Agro Suppliers','Jharkhand Grain Co.','Eastern Spice Traders','Kolkata Oil Mills','Fresh Dairy Co-op','Metro Packaging Pvt','Coldline Frozen Foods','Hygiene Plus Distributors'];
  const supFor = c=>({RIC:1,FLR:1,DAL:1,OIL:3,SPW:2,SPG:2,SUG:1,TEA:2,DRY:4,DFR:2,SAU:0,FRZ:6,PKD:0,PKG:5,CLN:7})[c];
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
    tx(dayTs(d,18,10),p.sku,'ADJUST',neg?-(1+Math.floor(r()*3)):1+Math.floor(r()*2),0,'ADJ-'+(300+k),neg?['Damaged in storage','Torn bag','Leaking tin','Count correction'][Math.floor(r()*4)]:'Count correction (found extra)');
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
      o.pack={ts:o.ts+3*36e5,by:'Sunil (packer)',pkgs:1+Math.floor(o.lines.length/4)+' bags',note:''};
    }
    if(o.st==='Dispatched') o.disp={ts:o.ts+5*36e5,vehicle:'JH01 '+['AB','CD','EF'][Math.floor(r()*3)]+' '+(1000+Math.floor(r()*8999)),driver:['Mukesh','Bablu','Raju'][Math.floor(r()*3)]};
    if(o.st==='Picking') o.pick={ts:null,by:'',lines:o.lines.map(()=>({picked:null,ok:false}))};
  }

  // AI review stats for historical handwritten orders
  for(const o of orders){ if(o.ch==='handwritten'){ o.ai={lines:o.lines.length,auto:Math.max(0,o.lines.length-Math.floor(r()*3)),corrected:0}; o.ai.corrected=o.lines.length-o.ai.auto } }

  return {anchor:anchorKey,products,customers,orders,txns,special,days:DAYS,t0:t0.getTime(),nextSeq:10001+orders.length,nextGrn:grnSeq.n};
};

/* ---------- sample handwritten notes ---------- */
LS.SAMPLE_NOTES = [
 {id:'s1',title:'Hindi note from a dhaba',cust:'Sharma Bhojnalaya',lang:'Hindi',
  head:'शर्मा भोजनालय — आज का ऑर्डर',
  lines:['बासमती चावल 25 kg — 2 बोरी','अरहर दाल 30 किलो — 1 बोरा','सरसों तेल 15 ली. टीन — 2','हल्दी पाउडर 1 kg — 3 पैकेट','चीनी 50 kg — 1','पनीर 5 kg — 2','जीरा 1 किलो — 2','मैदा — 1 बोरा'],
  expect:[['basmati premium 25kg',2,0.93],['toor 30kg',1,0.95],['mustard oil 15L',2,0.92],['haldi 1kg',3,0.9],['sugar 50kg',1,0.94],['paneer 5kg',2,0.88],['jeera 1kg',2,0.86],['maida 50kg',1,0.55]]},
 {id:'s2',title:'English note from a hotel',cust:'Hotel Kaveri',lang:'English',
  head:'Hotel Kaveri - order for tomorrow',
  lines:['Basmati rice 25kg x 2','Refined oil 15 ltr tin x 3','Besan 5kg x 2','Kaju 1kg x 2','Tomato ketchup 5 kg can x 1','Paneer 1kg x 10','Silver container 750ml - 3 pkt','Tea leaf 1kg x 4'],
  expect:[['basmati premium 25kg',2,0.84],['soybean 15L',3,0.62],['besan 5kg',2,0.95],['kaju w320 1kg',2,0.9],['ketchup 5kg',1,0.93],['paneer 1kg',10,0.96],['silver container 750ml',3,0.91],['ctc 1kg',4,0.87]]},
 {id:'s3',title:'Mixed Hindi and English from a caterer',cust:'Royal Caterers',lang:'Mixed',
  head:'Royal Caterers — shaadi order 🙏',
  lines:['Chawal sella 25kg - 4','मूंग दाल 5kg - 3','Ghee 15kg tin - 1','गरम मसाला 1kg - 2','Paper plate 5 pkt','Mirchi powder 1kg x 3','Aluminium foil - 2 roll','साबूदाना 2 kg'],
  expect:[['sella 25kg',4,0.9],['moong yellow 5kg',3,0.82],['ghee 15kg',1,0.94],['garam masala 1kg',2,0.92],['paper plates',5,0.89],['lal mirch 1kg',3,0.8],['foil',2,0.93],['sabudana 1kg',2,0.48]]}
];

})();
