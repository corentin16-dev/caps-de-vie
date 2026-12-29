// Caps de vie : calcul des caps, partagé par la page et le script de notification.
// Ce fichier doit rester identique dans les deux dépôts (site et données).

export const DAY=864e5;
export const pad=n=>String(n).padStart(2,'0');
export const fmt=n=>n.toLocaleString('fr-FR');
export const parseD=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
export const ymd=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
export const utcDay=d=>Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/DAY;
export const plusDays=(b,n)=>{const d=new Date(b);d.setDate(d.getDate()+n);return d};
export const today=()=>{const n=new Date();return new Date(n.getFullYear(),n.getMonth(),n.getDate())};
const norm=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();

/* Calendrier des fêtes (prénom:jjmm) */
export const FETES=Object.fromEntries(('basile:0201,genevieve:0301,odilon:0401,edouard:0501,melaine:0601,raymond:0701,lucien:0801,alix:0901,guillaume:1001,paulin:1101,tatiana:1201,yvette:1301,nina:1401,remi:1501,remy:1501,marcel:1601,roseline:1701,prisca:1801,marius:1901,sebastien:2001,fabien:2001,agnes:2101,vincent:2201,paule:2601,pauline:2601,angele:2701,gildas:2901,martine:3001,marcelle:3101,'+
'ella:0102,blaise:0302,veronique:0402,agathe:0502,gaston:0602,eugenie:0702,jacqueline:0802,apolline:0902,arnaud:1002,felix:1202,beatrice:1302,valentin:1402,claude:1502,claudine:1502,julienne:1602,alexis:1702,bernadette:1802,gabin:1902,aimee:2002,isabelle:2202,lazare:2302,modeste:2402,romeo:2502,nestor:2602,honorine:2702,romain:2802,romane:2802,'+
'aubin:0103,casimir:0403,olive:0503,colette:0603,felicite:0703,francoise:0903,vivien:1003,rosine:1103,justine:1203,rodrigue:1303,mathilde:1403,louise:1503,benedicte:1603,patrice:1703,patrick:1703,cyrille:1803,cyril:1803,joseph:1903,josephine:1903,clemence:2103,lea:2203,victorien:2303,larissa:2603,gontran:2803,gwladys:2903,amedee:3003,benjamin:3103,'+
'hugues:0104,hugo:0104,sandrine:0204,richard:0304,isidore:0404,irene:0504,marcellin:0604,julie:0804,gautier:0904,fulbert:1004,stanislas:1104,jules:1204,ida:1304,maxime:1404,paterne:1504,anicet:1704,parfait:1804,emma:1904,odette:2004,anselme:2104,alexandre:2204,alexandra:2204,georges:2304,fidele:2404,marc:2504,alida:2604,zita:2704,valerie:2804,robert:3004,'+
'jeremie:0105,jeremy:0105,boris:0205,zoe:0205,philippe:0305,sylvain:0405,florian:0405,judith:0505,prudence:0605,gisele:0705,desire:0805,pacome:0905,solange:1005,estelle:1105,achille:1205,rolande:1305,matthias:1405,denise:1505,honore:1605,pascal:1705,pascale:1705,eric:1805,yves:1905,yvon:1905,bernardin:2005,constantin:2105,emile:2205,didier:2305,donatien:2405,sophie:2505,berenger:2605,germain:2805,aymar:2905,ferdinand:3005,jeanne:3005,petronille:3105,perrine:3105,'+
'justin:0106,blandine:0206,kevin:0306,clotilde:0406,igor:0506,norbert:0606,gilbert:0706,medard:0806,diane:0906,landry:1006,barnabe:1106,guy:1206,antoine:1306,elisee:1406,germaine:1506,herve:1706,leonce:1806,romuald:1906,silvere:2006,rodolphe:2106,alban:2206,audrey:2306,jean:2406,baptiste:2406,prosper:2506,anthelme:2606,fernand:2706,irenee:2806,pierre:2906,paul:2906,martial:3006,'+
'thierry:0107,martinien:0207,thomas:0307,tom:0307,florent:0407,mariette:0607,raoul:0707,thibault:0807,thibaut:0807,amandine:0907,ulrich:1007,benoit:1107,olivier:1207,henri:1307,joel:1307,camille:1407,donald:1507,charlotte:1707,caroline:1707,frederic:1807,frederique:1807,arsene:1907,marina:2007,marine:2007,victor:2107,madeleine:2207,brigitte:2307,christine:2407,jacques:2507,anne:2607,anna:2607,annie:2607,joachim:2607,nathalie:2707,samson:2807,marthe:2907,juliette:3007,ignace:3107,'+
'alphonse:0108,lydie:0308,vianney:0408,abel:0508,gaetan:0708,dominique:0808,laurent:1008,claire:1108,clara:1108,suzanne:1108,clarisse:1208,hippolyte:1308,evrard:1408,marie:1508,maryse:1508,manon:1508,marion:1508,armel:1608,hyacinthe:1708,helene:1808,jean-eudes:1908,bernard:2008,samuel:2008,christophe:2108,fabrice:2208,rose:2308,barthelemy:2408,louis:2508,loic:2508,ludovic:2508,natacha:2608,monique:2708,augustin:2808,sabine:2908,fiacre:3008,aristide:3108,'+
'gilles:0109,ingrid:0209,gregoire:0309,gregory:0309,rosalie:0409,raissa:0509,bertrand:0609,reine:0709,adrien:0809,adrienne:0809,alain:0909,ines:1009,adelphe:1109,apollinaire:1209,aime:1309,roland:1509,edith:1609,renaud:1709,nadege:1809,emilie:1909,davy:2009,matthieu:2109,mathieu:2109,maurice:2209,constant:2309,thecle:2409,hermann:2509,come:2609,damien:2609,venceslas:2809,michel:2909,michelle:2909,gabriel:2909,gabrielle:2909,raphael:2909,raphaelle:2909,jerome:3009,'+
'therese:0110,leger:0210,gerard:0310,francois:0410,fleur:0510,bruno:0610,serge:0710,pelagie:0810,denis:0910,ghislain:1010,firmin:1110,wilfried:1210,geraud:1310,juste:1410,aurelie:1510,edwige:1610,baudouin:1710,luc:1810,lucas:1810,rene:1910,renee:1910,adeline:2010,celine:2110,elodie:2210,florentin:2410,crepin:2510,dimitri:2610,emeline:2710,simon:2810,jude:2810,narcisse:2910,quentin:3110,'+
'hubert:0311,charles:0411,sylvie:0511,bertille:0611,carine:0711,karine:0711,geoffroy:0811,theodore:0911,theo:0911,leon:1011,leo:1011,martin:1111,christian:1211,brice:1311,sidoine:1411,albert:1511,arthur:1511,malo:1511,marguerite:1611,margot:1611,margaux:1611,elisabeth:1711,elise:1711,elisa:1711,lisa:1711,aude:1811,tanguy:1911,edmond:2011,cecile:2211,clement:2311,flora:2411,catherine:2511,delphine:2611,severin:2711,saturnin:2911,andre:3011,andree:3011,'+
'florence:0112,viviane:0212,xavier:0312,barbara:0412,gerald:0512,nicolas:0612,ambroise:0712,romaric:1012,daniel:1112,danielle:1112,chantal:1212,lucie:1312,odile:1412,ninon:1512,alice:1612,gael:1712,gaelle:1712,gatien:1812,urbain:1912,theophile:2012,armand:2312,adele:2412,emmanuel:2512,emmanuelle:2512,noel:2512,etienne:2612,stephane:2612,stephanie:2612,david:2912,roger:3012,sylvestre:3112').split(',').map(x=>{const[k,v]=x.split(':');return[k,v]}));

export function feteAuto(name){const n=norm(name);if(FETES[n])return FETES[n];for(const w of n.split(/[\s-]+/))if(FETES[w])return FETES[w];return null}
export const feteOf=p=>{if(p.fete==='-')return null;const m=/^(\d{1,2})\/(\d{1,2})$/.exec(p.fete||'');if(m)return pad(m[1])+pad(m[2]);return feteAuto(p.name)};
export const feteTxt=v=>v?new Date(2000,+v.slice(2)-1,+v.slice(0,2)).toLocaleDateString('fr-FR',{day:'numeric',month:'long'}):'';

export const TYPES=[
 {k:'days',label:'Jours'},{k:'weeks',label:'Semaines'},{k:'months',label:'Mois'},
 {k:'years',label:'Anniversaires'},{k:'fete',label:'Fêtes'}
];
export const ALL_TYPES=Object.fromEntries(TYPES.map(t=>[t.k,true]));
export const DEFAULT_SETTINGS={remCap:2,remYear:7,types:ALL_TYPES,checkHour:10,testDay:1,testHour:11};
export const DAYS=['dimanche','lundi','mardi','mercredi','jeudi','vendredi','samedi'];
const REPS=[];for(let L=2;L<=5;L++)for(let d=1;d<=9;d++)REPS.push(+String(d).repeat(L));
export const UNIT={days:'jours',weeks:'semaines',months:'mois'};

function addMonths(b,n){const y=b.getFullYear(),m=b.getMonth()+n;const last=new Date(y,m+1,0).getDate();return new Date(y,m,Math.min(b.getDate(),last))}

/* Tous les caps d'une personne entre from et to (dates locales, bornes comprises). */
export function caps(p,from,to,types=ALL_TYPES){
 const b=parseD(p.birth),out=[],bd=utcDay(b),f=utcDay(from),t=utcDay(to);
 const push=(k,n,date,rep)=>out.push({p,k,n,date,rep});
 const inR=d=>{const x=utcDay(d);return x>=f&&x<=t};
 if(types.days){
  for(let n=Math.max(1000,Math.ceil((f-bd)/1000)*1000);bd+n<=t;n+=1000)push('days',n,plusDays(b,n),false);
  for(const n of REPS){const d=plusDays(b,n);if(inR(d))push('days',n,d,true)}
 }
 if(types.weeks){
  for(let n=Math.max(500,Math.ceil((f-bd)/3500)*500);bd+n*7<=t;n+=500)push('weeks',n,plusDays(b,n*7),false);
  for(const n of REPS)if(n%500){const d=plusDays(b,n*7);if(inR(d))push('weeks',n,d,true)}
 }
 if(types.months){
  for(let n=100;;n+=100){const d=addMonths(b,n);if(utcDay(d)>t)break;if(utcDay(d)>=f)push('months',n,d,false)}
  for(const n of REPS)if(n%12&&n%100){const d=addMonths(b,n);if(inR(d))push('months',n,d,true)}
 }
 if(types.years){for(let y=from.getFullYear();y<=to.getFullYear();y++){const n=y-b.getFullYear();if(n<1)continue;const d=new Date(y,b.getMonth(),Math.min(b.getDate(),new Date(y,b.getMonth()+1,0).getDate()));if(inR(d))push('years',n,d,false)}}
 if(types.fete){const v=feteOf(p);if(v)for(let y=from.getFullYear();y<=to.getFullYear();y++){const d=new Date(y,+v.slice(2)-1,+v.slice(0,2));if(d.getMonth()===+v.slice(2)-1&&inR(d)&&utcDay(d)>bd)push('fete',0,d,false)}}
 return out;
}
const order=(a,b)=>a.date-b.date||(a.k==='years'?-1:b.k==='years'?1:0);
/* Caps de plusieurs personnes sur `years` années à partir d'aujourd'hui, triés. */
export function upcoming(list,types=ALL_TYPES,years=1,from=today()){const t=new Date(from.getFullYear()+years,from.getMonth(),from.getDate());return list.flatMap(p=>caps(p,from,t,types)).sort(order)}
/* Délai de rappel (en jours) d'un cap. */
export const remDays=(c,s=DEFAULT_SETTINGS)=>+(c.k==='years'?s.remYear:s.remCap);
/* Caps dont le rappel tombe le jour `day`. */
export function dueOn(list,settings=DEFAULT_SETTINGS,day=today()){
 const s={...DEFAULT_SETTINGS,...settings},max=Math.max(+s.remCap,+s.remYear);
 return list.flatMap(p=>caps(p,day,plusDays(day,max),s.types||ALL_TYPES)).filter(c=>utcDay(c.date)-utcDay(day)===remDays(c,s)).sort(order);
}
export const ageAt=(p,d)=>{const b=parseD(p.birth);let a=d.getFullYear()-b.getFullYear();if(d.getMonth()<b.getMonth()||(d.getMonth()===b.getMonth()&&d.getDate()<b.getDate()))a--;return a};
export const capTitle=c=>c.k==='years'?c.n+' ans':c.k==='fete'?'Bonne fête':fmt(c.n)+' '+UNIT[c.k];
export const capLong=c=>c.k==='years'?'Anniversaire : '+c.n+' ans':c.k==='fete'?'Fête ('+feteTxt(pad(c.date.getDate())+pad(c.date.getMonth()+1))+')':fmt(c.n)+' '+UNIT[c.k]+(c.rep?' (chiffres répétés)':'');
/* Phrase complète, pour une notification ou un événement de calendrier. */
export const capSentence=c=>c.k==='fete'?'C\u2019est la fête de '+c.p.name:c.k==='years'?c.p.name+' fête ses '+c.n+' ans':c.p.name+' passe le cap des '+fmt(c.n)+' '+UNIT[c.k]+(c.rep?' (chiffres répétés)':'')+', à '+ageAt(c.p,c.date)+' ans';
