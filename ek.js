/* Dijital Dünya Saati – ek modül
   index.html'de ana <script> bloğundan SONRA yüklenir: <script src="ek.js"></script>
   Ekler: Toplantı Planlayıcı (veritabanına kayıt + paylaşım linki), Hakkında ve Ekip künyesi,
   alarm/geri sayım için takvim (.ics) dışa aktarma. */
(function(){
"use strict";

/* ====== EKİP KÜNYESİ: BURAYI KENDİ BİLGİLERİNLE DOLDUR (grup varsa her üye için bir satır ekle) ====== */
var TEAM=[
  {ad:"Sedef",soyad:"Elmas",bolum:"Ön-Yüz Yazılım Geliştirme",rol:{tr:"Tasarım, kodlama, sunucu (Worker) ve veritabanı",en:"Design, coding, server (Worker) and database"}}
];
/* ================================================================================================= */

var API=(typeof AI_URL==="string"?AI_URL:"").replace(/\/+$/,"");
var sel=[],statsTxt=null;
var BACK='<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>';

var st=document.createElement("style");
st.textContent=
".pwrap{overflow-x:auto;margin-top:12px;border-radius:14px}"+
".pgrid{border-collapse:collapse;width:100%;min-width:420px;background:var(--card)}"+
".pgrid th,.pgrid td{border:1px solid var(--bd);padding:7px 8px;text-align:center;font-variant-numeric:tabular-nums;font-size:.92rem}"+
".pgrid th{font-family:'Barlow Condensed',sans-serif;letter-spacing:.1em;text-transform:uppercase;font-weight:600;font-size:.8rem}"+
".pgrid td.work,.legend i.work{background:rgba(76,175,125,.42)}"+
".pgrid td.ok,.legend i.ok{background:rgba(224,165,46,.34)}"+
".pgrid td.wknd,.legend i.wknd{background:rgba(110,90,255,.3)}"+
".pgrid td.bad,.legend i.bad{background:rgba(220,70,70,.24)}"+
".pgrid td.bad{color:var(--mut)}"+
".pgrid td small{color:var(--mut);margin-left:3px}"+
".pgrid tr.best td{outline:2px solid var(--ac);outline-offset:-2px;font-weight:700}"+
".legend{display:flex;flex-wrap:wrap;gap:6px 14px;font-size:.82rem;color:var(--mut);margin:12px 0 4px}"+
".legend i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:5px;vertical-align:-1px;border:1px solid var(--bd)}"+
".pchip[aria-pressed=true]{border-color:var(--ac);color:var(--ac);background:rgba(201,169,110,.2)}"+
".team{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px;margin:10px 0 4px}"+
".tcard{background:var(--card);border:1px solid var(--bd);border-radius:16px;padding:16px;backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px)}"+
".tcard .city{font-size:1.2rem}"+
".about h3{font-family:'Bebas Neue',sans-serif;font-weight:400;letter-spacing:.07em;font-size:1.6rem;margin:26px 0 6px}"+
".about p,.about li{max-width:70ch}"+
".about li{margin:6px 0}"+
".icsbtn{margin-right:8px}"+
"#pl_url{flex:1;min-width:220px}";
document.head.appendChild(st);

function el(p,tag,txt,cls){var e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;p.appendChild(e);return e}
function dm(d){return d>0?" +1":d<0?" −1":""}

/* ---------- Sayfa iskeletleri ---------- */
var main=document.querySelector("main");
function mk(id,html){var s=document.createElement("section");s.id=id;s.hidden=true;s.innerHTML=html;main.appendChild(s)}
var back='<button class="back" data-go="menu" type="button">'+BACK+'</button>';
mk("toplanti",
 '<div class="top">'+back+'<h2 id="pl_h"></h2></div>'+
 '<p class="meta" id="pl_intro"></p>'+
 '<div class="dt"><label><span id="pl_lt"></span><input type="text" id="pl_title" maxlength="60"></label>'+
 '<label><span id="pl_ld"></span><input type="date" id="pl_date"></label></div>'+
 '<div class="meta" id="pl_lc"></div><div class="chips" id="pl_cities"></div>'+
 '<div class="legend" id="pl_leg"></div><div class="sum" id="pl_best"></div>'+
 '<div class="pwrap"><table class="pgrid" id="pl_grid"></table></div>'+
 '<div class="dt" style="margin-top:14px"><button class="go" id="pl_save" type="button"></button><span class="meta" id="pl_msg"></span></div>'+
 '<div class="sum" id="pl_link" hidden><div class="ai"><input id="pl_url" readonly><button class="go" id="pl_copy" type="button"></button></div></div>');
mk("hakkinda",
 '<div class="top">'+back+'<h2 id="hk_h"></h2></div><div class="about" id="hk_body"></div>');

/* ---------- Menü düğmeleri ---------- */
var nav=document.querySelector(".menu");
function mbtn(g){var b=document.createElement("button");b.className="mbtn";b.type="button";b.innerHTML="<b></b><small></small>";b.onclick=function(){go(g)};return b}
var mPlan=mbtn("toplanti"),mAbout=mbtn("hakkinda");
nav.insertBefore(mPlan,nav.children[2]);nav.appendChild(mAbout);
Array.prototype.forEach.call(document.querySelectorAll("#toplanti .back,#hakkinda .back"),function(b){b.onclick=function(){go("menu")}});
pages.push("toplanti","hakkinda");

/* ---------- Toplantı Planlayıcı ---------- */
function status(tz,L){
  var h=L.h;
  if(wk(tz,L.wd))return h>=10&&h<20?"wknd":"bad";
  if(h>=9&&h<18)return "work";
  if((h>=7&&h<9)||(h>=18&&h<22))return "ok";
  return "bad";
}
var SC={work:3,ok:1,wknd:0,bad:-100};
function rows(){
  var ds=$("pl_date").value;if(!ds)return null;
  var p=ds.split("-"),start=wallToMs(myTz,+p[0],+p[1],+p[2],0,0),out=[];
  for(var i=0;i<24;i++){
    var ms=start+i*3600000,d=new Date(ms),me=loc(myTz,d),bad=0,score=0;
    var cells=sel.map(function(tz){var L=loc(tz,d),s=status(tz,L);score+=SC[s];if(s==="bad")bad++;return {tz:tz,L:L,s:s,dd:L.day-me.day}});
    out.push({i:i,ms:ms,cells:cells,bad:bad,score:score});
  }
  return out;
}
function bestOf(rs){return rs.slice().sort(function(a,b){return a.bad-b.bad||b.score-a.score||a.i-b.i}).slice(0,3)}
function renderChips(){
  var box=$("pl_cities");box.textContent="";
  CITIES.forEach(function(c){
    var b=el(box,"button",cn(c),"chip pchip");b.type="button";b.setAttribute("aria-pressed",sel.indexOf(c[3])>=0?"true":"false");
    b.onclick=function(){
      var i=sel.indexOf(c[3]),m=$("pl_msg");m.textContent="";
      if(i>=0){if(sel.length<=2){m.textContent=T("En az 2 ülke seçili olmalı.","At least 2 countries must stay selected.");return}sel.splice(i,1)}
      else if(sel.length>=5){m.textContent=T("En fazla 5 ülke seçebilirsin.","You can select at most 5 countries.");return}
      else sel.push(c[3]);
      $("pl_link").hidden=true;renderChips();renderPlan();
    };
  });
}
function renderPlan(){
  $("pl_h").textContent=T("Toplantı Planlayıcı","Meeting Planner");
  $("pl_intro").textContent=T("2–5 ülke seç. Her ülkenin mesai (09–18), uygun (07–09 ve 18–22) ve uyku saatleri hesaba katılır; herkes için en uygun saatler bulunur. Saatler senin saat diliminde listelenir.","Select 2–5 countries. Working hours (09–18), acceptable hours (07–09 and 18–22) and sleeping hours of each country are taken into account to find the best times for everyone. Times are listed in your time zone.");
  $("pl_lt").textContent=T("Toplantı başlığı (isteğe bağlı)","Meeting title (optional)");
  $("pl_ld").textContent=T("Tarih","Date");
  $("pl_lc").textContent=T("Ülkeler (en fazla 5):","Countries (max 5):");
  $("pl_save").textContent=T("Planı kaydet ve link oluştur","Save plan and create link");
  $("pl_copy").textContent=T("Kopyala","Copy");
  $("pl_leg").innerHTML='<span><i class="work"></i></span><span><i class="ok"></i></span><span><i class="wknd"></i></span><span><i class="bad"></i></span>';
  var lg=$("pl_leg").children;
  lg[0].appendChild(document.createTextNode(T("Mesai","Working hours")));
  lg[1].appendChild(document.createTextNode(T("Uygun","Acceptable")));
  lg[2].appendChild(document.createTextNode(T("Hafta sonu","Weekend")));
  lg[3].appendChild(document.createTextNode(T("Uygun değil","Not suitable")));
  var g=$("pl_grid"),bx=$("pl_best");g.textContent="";bx.textContent="";
  var rs=rows();
  if(!rs){bx.textContent=T("Bir tarih seç.","Pick a date.");return}
  var best=bestOf(rs),bi={};best.forEach(function(r){bi[r.i]=1});
  var hd=el(bx,"b",best[0].bad===0?T("Önerilen toplantı saatleri","Suggested meeting times"):T("Herkes için uygun saat yok; en az sorunlu saatler","No hour suits everyone; least problematic times"));
  var ul=el(bx,"ul");
  best.forEach(function(r){
    var parts=r.cells.map(function(c){return cn(info(c.tz))+" "+hm(c.L.h*60+c.L.m)+dm(c.dd)});
    var bad=r.cells.filter(function(c){return c.s==="bad"}).map(function(c){return cn(info(c.tz))});
    el(ul,"li",hhmmIn(myTz,r.ms)+" ("+T("senin saatinle","your time")+") → "+parts.join(", ")+(bad.length?" · "+T("uygun değil: ","not suitable: ")+bad.join(", "):""));
  });
  var thr=el(el(g,"thead"),"tr");
  el(thr,"th",T("Senin saatin","Your time"));
  sel.forEach(function(tz){el(thr,"th",cn(info(tz)))});
  var tb=el(g,"tbody");
  rs.forEach(function(r){
    var tr=el(tb,"tr",null,bi[r.i]?"best":"");
    el(tr,"td",hhmmIn(myTz,r.ms));
    r.cells.forEach(function(c){
      var td=el(tr,"td",pad(c.L.h)+":"+pad(c.L.m),c.s);
      if(c.dd)el(td,"small",dm(c.dd).trim());
    });
  });
}
$("pl_save").onclick=async function(){
  var b=this,m=$("pl_msg"),rs=rows();
  if(!API){m.textContent=T("Sunucu adresi (AI_URL) tanımlı değil.","Server URL (AI_URL) is not set.");return}
  if(!rs){m.textContent=T("Bir tarih seç.","Pick a date.");return}
  b.disabled=true;m.textContent=T("Kaydediliyor...","Saving...");
  try{
    var r=await fetch(API+"/api/meetings",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title:$("pl_title").value.trim(),date:$("pl_date").value,tzs:sel,slots:bestOf(rs).map(function(x){return x.ms})})});
    var j={};try{j=await r.json()}catch(e){}
    if(!r.ok||j.error)throw new Error(j.error||("HTTP "+r.status));
    $("pl_url").value=location.origin+location.pathname+"?plan="+j.id+"#toplanti";
    $("pl_link").hidden=false;m.textContent=T("Plan veritabanına kaydedildi. Linki paylaşabilirsin.","Plan saved to the database. You can share the link.");
  }catch(e){m.textContent=T("Hata: ","Error: ")+e.message}
  b.disabled=false;
};
$("pl_copy").onclick=function(){
  var u=$("pl_url");u.select();
  try{if(navigator.clipboard)navigator.clipboard.writeText(u.value);else document.execCommand("copy")}catch(e){}
  $("pl_msg").textContent=T("Link kopyalandı.","Link copied.");
};
$("pl_date").onchange=function(){$("pl_link").hidden=true;renderPlan()};
async function loadPlan(){
  var id=new URLSearchParams(location.search).get("plan");
  if(!id||!API)return;
  try{
    var r=await fetch(API+"/api/meetings?id="+encodeURIComponent(id)),j=await r.json();
    if(!r.ok||j.error)throw new Error("x");
    var tz=(j.tzs||[]).filter(function(z){return info(z)});
    if(tz.length>=2)sel=tz.slice(0,5);
    $("pl_title").value=j.title||"";$("pl_date").value=j.date;
    renderChips();renderPlan();go("toplanti");
  }catch(e){$("pl_msg").textContent=T("Paylaşılan plan bulunamadı.","The shared plan could not be found.")}
}

/* ---------- Hakkında ve Ekip ---------- */
function loadStats(){
  if(!API||statsTxt!==null)return;
  statsTxt="";
  fetch(API+"/api/stats").then(function(r){return r.json()}).then(function(j){
    if(j.error)throw new Error(j.error);
    statsTxt=T("Canlı veritabanı: ","Live database: ")+j.meetings+T(" toplantı planı, "," meeting plans, ")+j.questions+T(" yapay zekâ sorusu kayıtlı."," AI questions stored.");
    var e=$("hk_stats");if(e)e.textContent=statsTxt;
  }).catch(function(){statsTxt=null});
}
function renderAbout(){
  $("hk_h").textContent=T("Hakkında ve Ekip","About & Team");
  var b=$("hk_body");b.textContent="";
  el(b,"h3",T("Proje hakkında","About the project"));
  el(b,"p",T("Dijital Dünya Saati, farklı ülkelerdeki insanlarla çalışan ya da iletişimde olanların “şu an orada saat kaç, ne zaman aramalıyım?” sorusunu tek yerde çözer. Canlı saatlerin yanında iki ülkeyi mesai ve uyku saatleriyle kıyaslar, 2–5 ülke için ortak toplantı saati önerir, planı veritabanına kaydedip paylaşılabilir bir link üretir ve saat konularındaki soruları yapay zekâ asistanıyla yanıtlar.","Digital World Clock answers “what time is it there, and when should I call?” in one place. Besides live clocks it compares two countries by working and sleeping hours, suggests shared meeting times for 2–5 countries, saves plans to a database with a shareable link, and answers time-zone questions with an AI assistant."));
  el(b,"h3",T("Ekip künyesi","Team"));
  var tm=el(b,"div",null,"team");
  TEAM.forEach(function(m){
    var c=el(tm,"div",null,"tcard");
      el(c,"div",m.ad+" "+m.soyad,"city");
    el(c,"div",T("Bölüm: ","Department: ")+m.bolum,"cmeta");
    el(c,"div",T("Sorumluluk: ","Responsibility: ")+(m.rol?m.rol[lang==="en"?"en":"tr"]:""),"cmeta");
  });
  el(b,"h3",T("Teknik yapı","Technical structure"));
  var u=el(b,"ul");
  [T("Ön yüz: HTML, CSS ve JavaScript (GitHub Pages)","Front end: HTML, CSS and JavaScript (GitHub Pages)"),
   T("Sunucu tarafı: Cloudflare Worker (yapay zekâ ve API uçları)","Server side: Cloudflare Worker (AI and API endpoints)"),
   T("Veritabanı: Cloudflare D1 (toplantı planları ve yapay zekâ soru kayıtları)","Database: Cloudflare D1 (meeting plans and AI question log)"),
   T("Yapay zekâ: Cloudflare Workers AI","AI: Cloudflare Workers AI"),
   T("Dış API’ler: worldtimeapi.org, sunrise-sunset.org","External APIs: worldtimeapi.org, sunrise-sunset.org")].forEach(function(t){el(u,"li",t)});
  el(b,"p",statsTxt||"","meta").id="hk_stats";
  el(b,"h3",T("Bilinen sınırlamalar","Known limitations"));
  var l=el(b,"ul");
  [T("Alarmlar tarayıcı sekmesi açıkken çalar. Sekme kapalıyken çalmak için sunucu tabanlı anlık bildirim (push) altyapısı gerekir. Çözüm olarak alarm ve geri sayımlar takvim dosyası (.ics) olarak telefonun takvimine aktarılabilir.","Alarms ring only while the browser tab is open. Ringing with the tab closed would need a server-based push notification system. As a workaround, alarms and countdowns can be exported as calendar files (.ics) to the phone’s calendar."),
   T("worldtimeapi.org zaman zaman erişilemez; bu durumda tarayıcının saat dilimi verisiyle yerel hesap kullanılır.","worldtimeapi.org is sometimes unavailable; the site then falls back to local calculation from the browser’s time-zone data."),
   T("Gün doğumu ve batımı yerel hesapla birkaç dakika sapabilir; API ile doğrulanabilir.","Sunrise and sunset from local calculation can be off by a few minutes; they can be verified with the API."),
   T("Mesai saatleri her ülke için 09:00–18:00 varsayılır; resmi tatiller dikkate alınmaz.","Working hours are assumed to be 09:00–18:00 in every country; public holidays are not considered."),
   T("Yapay zekâ cevapları hatalı olabilir; yoğunlukta cevap gecikebilir ya da alınamayabilir.","AI answers can be wrong; under heavy load answers may be slow or unavailable.")].forEach(function(t){el(l,"li",t)});
  loadStats();
}

/* ---------- Takvime ekle (.ics) ---------- */
function icsUtc(ms){return new Date(ms).toISOString().replace(/[-:]/g,"").replace(/\.\d+Z$/,"Z")}
function icsLocal(tz,ms){
  var p={};
  new Intl.DateTimeFormat("en-US",{timeZone:tz,hourCycle:"h23",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit"}).formatToParts(new Date(ms)).forEach(function(x){p[x.type]=x.value});
  return p.year+p.month+p.day+"T"+p.hour+p.minute+p.second;
}
function esc(s){return String(s).replace(/[\\;,]/g,"\\$&").replace(/\n/g,"\\n")}
function buildIcs(title,start,tz,daily,id){
  var end=start+900000,L=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Dijital Dunya Saati//TR","CALSCALE:GREGORIAN","BEGIN:VEVENT","UID:"+id+"@dijital-dunya-saati","DTSTAMP:"+icsUtc(Date.now())];
  if(daily)L.push("DTSTART;TZID="+tz+":"+icsLocal(tz,start),"DTEND;TZID="+tz+":"+icsLocal(tz,end),"RRULE:FREQ=DAILY");
  else L.push("DTSTART:"+icsUtc(start),"DTEND:"+icsUtc(end));
  L.push("SUMMARY:"+esc(title),"BEGIN:VALARM","TRIGGER:PT0S","ACTION:DISPLAY","DESCRIPTION:"+esc(title),"END:VALARM","END:VEVENT","END:VCALENDAR");
  return L.join("\r\n");
}
function download(name,txt){
  var u=URL.createObjectURL(new Blob([txt],{type:"text/calendar;charset=utf-8"})),a=document.createElement("a");
  a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(u)},4000);
}
function decorate(){
  Array.prototype.forEach.call(document.querySelectorAll("#al_list [data-alid]"),function(m){
    var box=m.closest(".alarm"),r=box&&box.querySelector(".aright");if(!r||r.querySelector(".icsbtn"))return;
    var a=alarms.filter(function(x){return String(x.id)===m.dataset.alid})[0];if(!a)return;
    var b=el(r,"button",T("Takvime ekle","Add to calendar"),"go icsbtn");b.type="button";r.insertBefore(b,r.firstChild);
    b.onclick=function(){
      var start=Math.round((Date.now()+alarmSecs(a,new Date())*1000)/60000)*60000;
      download("alarm.ics",buildIcs((a.label||"Alarm")+" – "+cn(info(a.tz))+" "+a.hm,start,a.tz,!!a.daily,a.id));
    };
  });
  Array.prototype.forEach.call(document.querySelectorAll("#ct_list [data-cdid]"),function(box){
    if(box.querySelector(".icsbtn"))return;
    var k=cds.filter(function(z){return String(z.id)===box.dataset.cdid})[0];if(!k)return;
    var b=document.createElement("button");b.type="button";b.className="rmbtn icsbtn";b.textContent=T("Takvime ekle","Add to calendar");
    b.onclick=function(){download("geri-sayim.ics",buildIcs(k.ny?T("Yeni yıl ","New Year ")+k.ny:(k.label||T("Hedef","Target")),k.ms,k.tz,false,k.id))};
    box.insertBefore(b,box.querySelector(".rmbtn"));
  });
}
var _ra=window.renderAlarms,_rc=window.renderCounts;
window.renderAlarms=function(){_ra();decorate()};
window.renderCounts=function(){_rc();decorate()};
var tip=document.createElement("p");tip.className="meta";
$("alarm").querySelector("p.meta").insertAdjacentElement("afterend",tip);

/* ---------- Bağlantılar ---------- */
function renderMine(){
  mPlan.querySelector("b").textContent=T("Toplantı Planlayıcı","Meeting Planner");
  mPlan.querySelector("small").textContent=T("2–5 ülke için ortak saati bul, planı paylaş","Find a shared time for 2–5 countries and share the plan");
  mAbout.querySelector("b").textContent=T("Hakkında ve Ekip","About & Team");
  mAbout.querySelector("small").textContent=T("Proje, ekip künyesi, bilinen sınırlamalar","Project, team and known limitations");
  Array.prototype.forEach.call(document.querySelectorAll("#toplanti .back,#hakkinda .back"),function(b){b.setAttribute("aria-label",T("Menüye dön","Back to menu"))});
  tip.textContent=T("İpucu: “Takvime ekle” ile alarmı telefonunun takvimine aktarırsan sekme kapalıyken de çalar.","Tip: use “Add to calendar” to export the alarm to your phone’s calendar so it rings even when the tab is closed.");
  renderChips();renderPlan();renderAbout();decorate();
}
var _show=window.show;
window.show=function(n){_show(n);if(n==="toplanti")renderPlan();if(n==="hakkinda")renderAbout()};
var _sl=window.setLang;
window.setLang=function(l){_sl(l);renderMine()};

$("pl_date").value=todayIn(myTz);
["America/New_York","Europe/London","Asia/Tokyo"].forEach(function(z){if(sel.length<3&&z!==myTz&&info(z))sel.push(z)});
sel.unshift(myTz);sel=sel.slice(0,3);
window.setLang(lang);
window.show(location.hash.slice(1)||"menu");


var foot=document.createElement("p");
foot.style.cssText="text-align:center;margin:40px 0 0;font-size:.8rem";
var fa=document.createElement("a");
fa.href="sunum.pdf";fa.target="_blank";fa.rel="noopener";
fa.style.cssText="color:var(--mut);text-decoration:underline;opacity:.85";
foot.appendChild(fa);
main.appendChild(foot);
function renderDeck(){fa.textContent=T("Proje sunumu","Project presentation")}
var _sl2=window.setLang;
window.setLang=function(l){_sl2(l);renderDeck()};
renderDeck();
 /* ---------- Kayıtlı toplantılar listesi ---------- */
var plans=lsGet("plans",[]);
var sv=document.createElement("div");sv.id="pl_saved";sv.style.marginTop="26px";
document.getElementById("toplanti").appendChild(sv);

function addPlan(id){
  var e={id:id,title:$("pl_title").value.trim(),date:$("pl_date").value,tzs:sel.slice()};
  plans=[e].concat(plans.filter(function(x){return x.id!==id})).slice(0,20);
  lsSet("plans",plans);renderSaved();
}
function openPlan(p){
  var tz=(p.tzs||[]).filter(function(z){return info(z)});
  if(tz.length>=2)sel=tz.slice(0,5);
  $("pl_title").value=p.title||"";$("pl_date").value=p.date;
  $("pl_url").value=location.origin+location.pathname+"?plan="+p.id+"#toplanti";
  $("pl_link").hidden=false;$("pl_msg").textContent="";
  renderChips();renderPlan();window.scrollTo(0,0);
}
function renderSaved(){
  sv.textContent="";
  var h=el(sv,"h3",T("Kayıtlı toplantılar","Saved meetings"));
  h.style.cssText="font-family:'Bebas Neue',sans-serif;font-weight:400;letter-spacing:.07em;font-size:1.6rem;margin:0 0 10px";
  if(!plans.length){el(sv,"p",T("Henüz kayıtlı toplantı yok. Yukarıdan bir plan kaydedince burada görünür.","No saved meetings yet. Save a plan above and it will appear here."),"meta");return}
  plans.forEach(function(p){
    var row=el(sv,"div",null,"alarm"),l=el(row,"div",null,"aleft"),r=el(row,"div",null,"aright");
    el(l,"div",p.title||T("Başlıksız toplantı","Untitled meeting"),"acity");
    el(l,"div",p.date+" · "+(p.tzs||[]).map(function(z){var c=info(z);return c?cn(c):z}).join(", "),"cmeta");
    var o=el(r,"button",T("Aç","Open"),"go");o.type="button";o.onclick=function(){openPlan(p)};
    var d=el(r,"button",T("Listeden kaldır","Remove"),"go");d.type="button";
    d.onclick=function(){plans=plans.filter(function(x){return x.id!==p.id});lsSet("plans",plans);renderSaved()};
  });
}
var _save=$("pl_save").onclick;
$("pl_save").onclick=async function(){
  await _save.call(this);
  var m=$("pl_url").value.match(/[?&]plan=([a-z0-9]+)/);
  if(m&&!$("pl_link").hidden)addPlan(m[1]);
};
var _sl3=window.setLang;
window.setLang=function(l){_sl3(l);renderSaved()};
renderSaved();
loadPlan();
})();