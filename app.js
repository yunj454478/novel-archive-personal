const DB_NAME="novel-archive-db", DB_VERSION=1, STORE="projects";
let db, currentProject=null, currentEpisode=null, selected=new Set(), selectionMode=false, saveTimer=null, homeQuery="", projectTab="episodes";
let libraryView=(()=>{try{return localStorage.getItem("novel-archive-library-view")==="list"?"list":"grid"}catch{return "grid"}})();
const WRITING_DEFAULTS={font:"serif",size:"normal",paper:"dark",spacing:"normal",indent:false,theme:"dark",accent:"pink"};
let writingPrefs={...WRITING_DEFAULTS,...(()=>{try{return JSON.parse(localStorage.getItem("novel-archive-writing-prefs")||"{}")}catch{return {}}})()};
function writingFont(){return writingPrefs.font==="sans"?'-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif':'"Archive Myeongjo","AppleMyungjo","Batang","바탕",serif'}
function writingSize(){return ({small:"14px",normal:"17px",large:"20px"})[writingPrefs.size]||"17px"}
function mobileWritingSize(){return ({small:"16px",normal:"18px",large:"21px"})[writingPrefs.size]||"18px"}
function writingSpacing(){return ({narrow:"1.55",normal:"1.95",wide:"2.35"})[writingPrefs.spacing]||"1.95"}
function applyWritingPrefs(){document.documentElement.dataset.indent=writingPrefs.indent?"on":"off";document.documentElement.dataset.theme=writingPrefs.theme==="light"?"light":"dark";document.documentElement.dataset.accent=["pink","yellow","green"].includes(writingPrefs.accent)?writingPrefs.accent:"pink";document.documentElement.style.setProperty("--writing-size-mobile",mobileWritingSize());document.documentElement.dataset.paper=writingPrefs.paper==="light"?"light":"dark";document.documentElement.style.setProperty("--writing-font",writingFont());document.documentElement.style.setProperty("--writing-size",writingSize());document.documentElement.style.setProperty("--writing-spacing",writingSpacing());const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.content=writingPrefs.theme==="light"?"#ffffff":"#0b0b0e";if(typeof nativeArchive==="function")nativeArchive("setTheme",{theme:writingPrefs.theme}).catch(()=>{})}
function saveWritingPrefs(){try{localStorage.setItem("novel-archive-writing-prefs",JSON.stringify(writingPrefs))}catch{}applyWritingPrefs()}
function showAppSettings(){
 modal(`<div class="modal-head"><h2>화면 설정</h2><button id="closeAppSettings" aria-label="닫기">×</button></div>
 <div class="setting-group"><span class="setting-label">배경</span><button class="setting-btn" data-app-theme="dark">다크 모드</button><button class="setting-btn" data-app-theme="light">라이트 모드</button></div>
 <div class="setting-group"><span class="setting-label">포인트 색상</span><button class="setting-btn" data-app-accent="pink">핑크</button><button class="setting-btn" data-app-accent="green">그린</button><button class="setting-btn" data-app-accent="yellow">옐로우</button></div>`);
 $("#closeAppSettings").onclick=closeModal;
 function sync(){document.querySelectorAll("[data-app-theme],[data-app-accent]").forEach(b=>{const active=b.dataset.appTheme?b.dataset.appTheme===writingPrefs.theme:b.dataset.appAccent===writingPrefs.accent;b.classList.toggle("active",active);b.setAttribute("aria-pressed",String(active))})}
 document.querySelectorAll("[data-app-theme]").forEach(b=>b.onclick=()=>{writingPrefs.theme=b.dataset.appTheme;saveWritingPrefs();sync()});
 document.querySelectorAll("[data-app-accent]").forEach(b=>b.onclick=()=>{writingPrefs.accent=b.dataset.appAccent;saveWritingPrefs();sync()});
 sync();
}
const $=s=>document.querySelector(s);
function openDB(){return new Promise((resolve,reject)=>{const r=indexedDB.open(DB_NAME,DB_VERSION);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(STORE))r.result.createObjectStore(STORE,{keyPath:"id"})};r.onsuccess=()=>{db=r.result;resolve()};r.onerror=()=>reject(r.error)})}
function allProjects(){return new Promise((res,rej)=>{const r=db.transaction(STORE).objectStore(STORE).getAll();r.onsuccess=()=>res(r.result.sort((a,b)=>(b.updated||0)-(a.updated||0)));r.onerror=()=>rej(r.error)})}
function put(p){return new Promise((res,rej)=>{const tx=db.transaction(STORE,"readwrite");tx.oncomplete=()=>res();tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error||Error("저장 중단"));tx.objectStore(STORE).put(p)})}
function uid(){return crypto.randomUUID?crypto.randomUUID():Date.now()+"-"+Math.random().toString(16).slice(2)}
function esc(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function toast(s){const t=$("#toast");t.textContent=s;t.classList.remove("hidden");setTimeout(()=>t.classList.add("hidden"),2300)}
function fmt(n){return new Intl.NumberFormat("ko-KR").format(n||0)}
function activeEpisodes(p){return (p.episodes||[]).filter(e=>!e.deletedAt).sort((a,b)=>a.number-b.number)}
function persist(){clearTimeout(saveTimer);if(!currentProject)return;currentProject.updated=Date.now();put(currentProject).then(()=>{const st=$("#saveStatus");if(st)st.textContent="저장됨"}).catch(()=>toast("저장에 실패했어요."))}
function scheduleSave(){const st=$("#saveStatus");if(st)st.textContent="저장 중…";clearTimeout(saveTimer);saveTimer=setTimeout(persist,350)}
let modalScrollY=0, modalCloseHook=null;
function modal(html,kind=""){
 const overlay=$("#modal"),card=$("#modalCard");
 if(overlay.classList.contains("hidden")){
  modalScrollY=window.scrollY;
  document.body.style.top=-modalScrollY+"px";
  document.body.classList.add("modal-open");
 }
 card.className="modal-card"+(kind?" "+kind:"");
 card.innerHTML=html;overlay.classList.remove("hidden");
}
function closeModal(){
 const overlay=$("#modal");if(overlay.classList.contains("hidden"))return;
 overlay.classList.add("hidden");document.body.classList.remove("modal-open");
 document.body.style.top="";window.scrollTo(0,modalScrollY);
 const hook=modalCloseHook;modalCloseHook=null;if(hook)hook();
}
$("#modal").addEventListener("click",e=>{if(e.target===$("#modal"))closeModal()});
function fileToData(f){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(f)})}
function openPlanImage(im,onDelete){
 const viewer=$("#imageViewer"),stage=$("#imageViewerStage"),img=$("#imageViewerImg");
 if(!im?.data||!/^data:image\//i.test(im.data)){toast("이미지를 열 수 없어요.");return}
 const previousFocus=document.activeElement;
 $("#imageViewerName").textContent=im.name||"첨부 이미지";
 img.src=im.data;img.alt=im.name||"첨부 이미지";
 stage.scrollTo(0,0);
 $("#imageViewerClose").onclick=()=>viewer.close();
 $("#imageViewerDelete").onclick=()=>{
  if(onDelete&&confirm("첨부 이미지를 삭제할까요?")){viewer.close();onDelete()}
 };
 $("#imageViewerDownload").onclick=()=>{
  try{
   const [header,payload]=im.data.split(",",2),mime=header.match(/^data:([^;,]+)/i)?.[1]||"image/png";
   const raw=header.includes(";base64")?atob(payload):decodeURIComponent(payload);
   const bytes=header.includes(";base64")?Uint8Array.from(raw,c=>c.charCodeAt(0)):new TextEncoder().encode(raw);
   const url=URL.createObjectURL(new Blob([bytes],{type:mime}));
   const ext=({"image/jpeg":"jpg","image/png":"png","image/webp":"webp","image/gif":"gif","image/heic":"heic","image/svg+xml":"svg"})[mime]||"img";
   const a=document.createElement("a");a.href=url;a.download=(im.name||"첨부 이미지."+ext).replace(/[\\/:*?"<>|]/g,"_");
   document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
  }catch{toast("이미지를 다운로드하지 못했어요.")}
 };
 viewer.onclose=()=>{img.removeAttribute("src");previousFocus?.focus()};
 viewer.showModal();
}
function renderHome(focusPos=null){
 document.body.classList.remove("editing","keyboard-open");
 clearTimeout(saveTimer);currentProject=null;currentEpisode=null;
 allProjects().then(ps=>{
  const live=ps.filter(p=>!p.deletedAt);
  const q=homeQuery.trim().toLocaleLowerCase();
  const shown=live.filter(p=>!q||[p.title,p.genre,p.description,...activeEpisodes(p).map(e=>e.title)].join(" ").toLocaleLowerCase().includes(q));
  $("#app").innerHTML=`<section class="home-head"><div><div class="eyebrow">LIBRARY</div><h1>보관함</h1></div><button class="primary" id="newProject"><span class="plus" aria-hidden="true">＋</span>새 작품</button></section>
  <div class="searchbar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg><input id="homeSearch" type="text" placeholder="작품명, 장르, 회차 제목 검색" value="${esc(homeQuery)}"><button class="ghost" id="clearSearch" aria-label="검색 지우기">×</button></div>
  <div class="section-line"><div><strong>${q?"검색 결과":"전체 작품"}</strong><div class="muted">${shown.length}개 작품</div></div><div class="view-switch" role="group" aria-label="보관함 보기 방식"><button data-view="grid" aria-pressed="${libraryView==="grid"}">▦ 보드</button><button data-view="list" aria-pressed="${libraryView==="list"}">☰ 목록</button></div></div>
  <div class="${libraryView==="list"?"book-list":"grid"}">${shown.map(p=>`<article class="book" role="button" tabindex="0" data-open="${p.id}"><div class="cover">${p.cover?`<img src="${p.cover}" alt="">`:`<span>✦</span>`}<span class="cover-shade"></span></div><div class="book-info"><div class="book-title">${esc(p.title)}</div><div class="muted">${activeEpisodes(p).length}화 · ${esc(p.genre||"장르 미지정")}</div></div></article>`).join("")}</div>
  ${shown.length?"":`<div class="empty">${q?"검색 결과가 없어요. 다른 검색어를 입력해 보세요.":"아직 등록된 작품이 없어요. 첫 작품을 만들어 보세요."}</div>`}
  <div class="library-footer"><button id="homeBackup">전체 백업 만들기</button></div>`;
  document.querySelectorAll("[data-view]").forEach(b=>b.onclick=()=>{libraryView=b.dataset.view;try{localStorage.setItem("novel-archive-library-view",libraryView)}catch{}renderHome()});
  $("#newProject").onclick=()=>newProjectModal();
  if(focusPos!==null){const inp=$("#homeSearch");inp.focus();inp.setSelectionRange(focusPos,focusPos)}
  $("#homeSearch").oninput=e=>{homeQuery=e.target.value;renderHome(e.target.selectionStart)};
  $("#clearSearch").onclick=()=>{homeQuery="";renderHome()};
  $("#homeBackup").onclick=backupAll;
  document.querySelectorAll("[data-open]").forEach(x=>{x.onclick=()=>openProject(x.dataset.open);x.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();openProject(x.dataset.open)}}});
 });
}
function newProjectModal(){modal(`<div class="modal-head"><div><div class="eyebrow">NEW PROJECT</div><h2>새 작품 만들기</h2></div><button class="icon-btn" id="cancelModal">×</button></div><label>작품 제목</label><input id="pTitle" type="text" placeholder="작품 제목을 입력하세요"><label>장르</label><input id="pGenre" type="text" placeholder="예: 로맨스 판타지"><label>작품 소개</label><textarea id="pDesc" rows="3" placeholder="작품에 대한 간단한 소개"></textarea><label>표지 이미지</label><input id="pCover" type="file" accept="image/*"><div class="toolbar end"><button id="cancelModal2">취소</button><button class="primary" id="createProject">작품 만들기</button></div>`);
 $("#cancelModal").onclick=$("#cancelModal2").onclick=closeModal;
 $("#createProject").onclick=async()=>{const title=$("#pTitle").value.trim();if(!title){toast("작품 제목을 입력해 주세요.");return}const f=$("#pCover").files[0];const cover=f?await fileToData(f):null;const p={id:uid(),title,genre:$("#pGenre").value.trim(),description:$("#pDesc").value,cover,episodes:[],plans:[],created:Date.now(),updated:Date.now()};await put(p);closeModal();openProject(p.id)};
}
async function openProject(id){const ps=await allProjects();currentProject=ps.find(p=>p.id===id&&!p.deletedAt);if(!currentProject)return;selected.clear();selectionMode=false;projectTab="episodes";renderProject()}
function readingPosition(projectId){
 try{return JSON.parse(localStorage.getItem("novel-archive-reading-"+projectId)||"null")}catch{return null}
}
function rememberReading(projectId,episodeId,ratio){
 try{localStorage.setItem("novel-archive-reading-"+projectId,JSON.stringify({episodeId,ratio:Math.max(0,Math.min(1,ratio)),updated:Date.now()}))}catch{}
}
function renderProject(){
 document.body.classList.remove("editing","keyboard-open");
 const p=currentProject, eps=activeEpisodes(p);
 $("#app").innerHTML=`<button class="back" id="homeBack">← 보관함</button>
 <div class="project-hero">${p.cover?`<img class="hero-backdrop" src="${esc(p.cover)}" alt="" aria-hidden="true"><img class="hero-cover" src="${esc(p.cover)}" alt="작품 표지">`:`<div class="hero-cover hero-placeholder" aria-label="기본 표지">✦</div>`}
 <div class="hero-details"><div class="hero-genre">${esc(p.genre||"MY NOVEL")}</div><h1>${esc(p.title)}</h1></div>
 <button class="icon-btn" id="editProject" title="작품 정보 수정" aria-label="작품 정보 수정">···</button></div>
 <section class="panel project-info"><div class="section-line"><strong>작품 정보</strong><button class="ghost" id="infoEdit">수정</button></div><div class="info-label">장르</div><div>${esc(p.genre||"미지정")}</div><div class="info-label">작품 소개</div>${(p.description||"").length>160||(p.description||"").split("\n").length>4 ? `<details class="description-details"><summary><span class="info-description">${esc(p.description)}</span><span class="more-label"></span></summary></details>` : `<div class="info-description">${esc(p.description||"아직 작품 소개가 없습니다.")}</div>`}</section>
 <div class="project-tabs" role="tablist" aria-label="작품 메뉴"><button role="tab" data-tab="episodes" aria-selected="${projectTab==="episodes"}">회차 목록</button><button role="tab" data-tab="plans" aria-selected="${projectTab==="plans"}">작품 구상</button></div>
 <div id="tabContent" role="tabpanel"></div>
 ${(()=>{const pos=readingPosition(p.id),ep=eps.find(e=>e.id===pos?.episodeId);return ep?`<div class="continue-bar"><button class="primary" id="continueReading">이어보기 <small>${ep.number}화${ep.title?.trim()?` · ${esc(ep.title.trim())}`:""}</small></button></div>`:""})()}`;
 const continueButton=$("#continueReading");if(continueButton)continueButton.onclick=()=>openReader(readingPosition(p.id).episodeId);
 $("#homeBack").onclick=()=>renderHome();$("#editProject").onclick=$("#infoEdit").onclick=editProjectModal;
 document.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{projectTab=b.dataset.tab;selectionMode=false;selected.clear();renderProject()});
 if(projectTab==="plans"){renderPlans();return}
 $("#tabContent").innerHTML=`<div class="toolbar"><button class="primary" id="addEpisode">＋ 회차 추가</button><button id="exportAll">전체 TXT 내보내기</button><button id="toggleSelect" aria-pressed="${selectionMode}">${selectionMode?"선택 종료":"선택하기"}</button></div>
 <div class="section-line"><strong>회차 목록</strong><span class="muted">${eps.length}화</span></div>
 <div class="panel episode-list" id="episodeList">${eps.map(e=>`<div class="episode" data-row="${e.id}">${selectionMode?`<input type="checkbox" aria-label="${e.number}화 선택" data-select="${e.id}" ${selected.has(e.id)?"checked":""}>`:""}<div class="episode-thumb" aria-hidden="true">${p.cover?'<img class="episode-cover" alt="">':'✦'}</div><div class="ep-main" data-episode="${e.id}"><div class="ep-title">${e.number}화${e.title?.trim()?`. ${esc(e.title.trim())}`:""}</div><div class="ep-meta">${fmt((e.content||"").length)}자 · ${e.updated?new Date(e.updated).toLocaleDateString("ko-KR"):"미작성"}</div></div><button class="icon-btn" data-menu="${e.id}" aria-label="회차 정보 수정">···</button></div>`).join("")||`<div class="empty">아직 회차가 없습니다.<br>첫 회차를 추가해 보세요.</div>`}</div>
 ${selectionMode?`<div class="toolbar"><button id="selectAll">전체 선택</button><button id="exportSelected">선택 TXT</button><button class="danger" id="deleteSelected">선택 회차 휴지통으로</button><span class="muted" id="selectionCount">${selected.size}개 선택</span></div>`:""}`;
 $("#addEpisode").onclick=newEpisode;$("#exportAll").onclick=()=>exportEpisodes(true);
 $("#toggleSelect").onclick=()=>{selectionMode=!selectionMode;selected.clear();renderProject()};
 const updateSelection=()=>{const count=$("#selectionCount");if(count)count.textContent=selected.size+"개 선택";for(const id of ["#exportSelected","#deleteSelected"]){const b=$(id);if(b)b.disabled=!selected.size}};
 const toggleEpisode=id=>{selected.has(id)?selected.delete(id):selected.add(id);const box=document.querySelector(`[data-select="${id}"]`);if(box)box.checked=selected.has(id);updateSelection()};
 document.querySelectorAll(".episode-cover").forEach(img=>img.src=p.cover);
 document.querySelectorAll("[data-select]").forEach(x=>x.onchange=()=>{x.checked?selected.add(x.dataset.select):selected.delete(x.dataset.select);updateSelection()});
 document.querySelectorAll("[data-episode]").forEach(x=>x.onclick=()=>selectionMode?toggleEpisode(x.dataset.episode):openReader(x.dataset.episode));
 document.querySelectorAll("[data-menu]").forEach(x=>x.onclick=()=>episodeMenu(x.dataset.menu));
 if(selectionMode){
  $("#selectAll").onclick=()=>{eps.forEach(e=>selected.add(e.id));document.querySelectorAll("[data-select]").forEach(x=>x.checked=true);updateSelection()};
  $("#exportSelected").onclick=()=>exportEpisodes(false);
  $("#deleteSelected").onclick=()=>{if(!selected.size)return;if(confirm(`선택한 ${selected.size}개 회차를 휴지통으로 이동할까요?`)){p.episodes.forEach(e=>{if(selected.has(e.id))e.deletedAt=Date.now()});selected.clear();selectionMode=false;persist();renderProject()}};
  updateSelection();
 }
}

function activePlans(p){return (p.plans||[]).filter(n=>!n.deletedAt).sort((a,b)=>(b.created||b.updated||0)-(a.created||a.updated||0))}
const PLAN_TYPES={character:"등장인물",world:"세계관",plot:"줄거리",other:"기타"};
function renderPlans(){
 const notes=activePlans(currentProject);
 $("#tabContent").innerHTML=`
 ${Object.entries(PLAN_TYPES).map(([type,label])=>{
 const group=notes.filter(n=>(PLAN_TYPES[n.type]?n.type:"other")===type);
 return `<section class="plan-group"><div class="section-line"><strong>${label}</strong><div class="row"><span class="muted">${group.length}개</span><button class="plan-add" data-add-type="${type}" aria-label="${label} 추가">＋</button></div></div>
 <div class="panel episode-list">${group.map(n=>`<button class="plan-row" data-open-plan="${esc(n.id)}"><span>${esc(n.title||"제목 없음")}</span><span class="muted">›</span></button>`).join("")||'<div class="muted plan-empty">아직 자료가 없습니다.</div>'}</div></section>`;
 }).join("")}`;
 document.querySelectorAll("[data-add-type]").forEach(b=>b.onclick=()=>planEditor(undefined,b.dataset.addType));
 document.querySelectorAll("[data-open-plan]").forEach(b=>b.onclick=()=>planEditor(b.dataset.openPlan));
}
function planEditor(id,defaultType="character"){
 const p=currentProject,n=(p.plans||[]).find(x=>x.id===id&&!x.deletedAt);
 let body=n?.blocks?n.blocks.filter(b=>!b.image).map(b=>b.text||"").join(""):(n?.body||"");
 let images=n?.blocks?n.blocks.filter(b=>b.image).map(b=>({data:b.image,name:b.name})):(n?.images||[]).map(im=>({...im}));
 let dirty=false,loading=false;
 $("#app").innerHTML=`<button class="back" id="planBack">← 작품 구상</button>
 <div class="editor-top"><div><div class="eyebrow">${esc(p.title)} · 작품 구상</div><textarea id="planTitle" class="title-input plan-title-area" rows="1" autocomplete="off" autocapitalize="sentences" inputmode="text" aria-label="구상 제목" placeholder="구상 제목">${esc(n?.title||"")}</textarea></div></div>
 <label for="planType">분류</label><select id="planType">${Object.entries(PLAN_TYPES).map(([k,v])=>`<option value="${k}" ${(n?.type||defaultType)===k?"selected":""}>${v}</option>`).join("")}</select>
 <label for="planBody">내용</label><textarea id="planBody" name="creative-note-body" autocomplete="off" autocapitalize="sentences" class="editor" placeholder="내용을 작성하세요.">${esc(body)}</textarea>
 <section class="panel"><label for="planFile">이미지 첨부</label><input id="planFile" type="file" accept="image/*" multiple><div id="planPreviews" class="plan-images"></div></section>
 <div class="toolbar"><button class="primary" id="savePlan">저장</button>${n?'<button class="danger" id="deletePlan">휴지통으로</button>':""}</div>`;
 function previews(){
  $("#planPreviews").innerHTML=images.map((im,i)=>`<div class="preview-image"><button class="preview-open" data-view-image="${i}" aria-label="이미지 보기"><img src="${esc(im.data)}" alt="${esc(im.name||"첨부 이미지")}"></button></div>`).join("");
  document.querySelectorAll("[data-view-image]").forEach(b=>b.onclick=()=>{
   const i=Number(b.dataset.viewImage);
   openPlanImage(images[i],()=>{images.splice(i,1);dirty=true;previews()});
  });
 }
 previews();
 $("#planTitle").oninput=$("#planType").onchange=$("#planBody").oninput=()=>dirty=true;
 $("#planTitle").addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.isComposing&&e.keyCode!==229){e.preventDefault();$("#planTitle").blur()}});
 $("#planFile").onchange=async e=>{
  const files=[...e.target.files];if(!files.length)return;
  loading=true;$("#savePlan").disabled=true;
  try{for(const f of files)if(f.type.startsWith("image/")){images.push({data:await fileToData(f),name:f.name});dirty=true}previews()}
  catch{toast("이미지를 읽지 못했어요.");previews()}
  finally{loading=false;$("#savePlan").disabled=false;$("#planFile").value=""}
 };
 $("#planBack").onclick=()=>{if(loading)return;if(dirty&&!confirm("저장하지 않은 변경 사항을 버릴까요?"))return;renderProject()};
 $("#savePlan").onclick=async()=>{
  const title=$("#planTitle").value.replace(/[\r\n]+/g," ").trim();if(!title){toast("제목을 입력해 주세요.");return}
  const body=$("#planBody").value;
  const entry={...(n||{}),id:n?.id||uid(),created:n?.created||n?.updated||Date.now(),type:$("#planType").value,title,body,images,updated:Date.now()};
  delete entry.blocks;
  const old=p.plans||[];p.plans=n?old.map(x=>x.id===id?entry:x):[...old,entry];
  $("#savePlan").disabled=true;
  try{p.updated=Date.now();await put(p);renderProject();toast("구상 자료를 저장했어요.")}catch{p.plans=old;$("#savePlan").disabled=false;toast("저장하지 못했어요. 기기 저장 공간을 확인해 주세요.")}
 };
 if(n)$("#deletePlan").onclick=async()=>{if(!confirm("구상 자료를 휴지통으로 이동할까요?"))return;n.deletedAt=Date.now();try{await put(p);renderProject();toast("휴지통으로 이동했어요.")}catch{delete n.deletedAt;toast("저장하지 못했어요.")}};
}
function newEpisode(){const next=Math.max(0,...activeEpisodes(currentProject).map(e=>e.number))+1;modal(`<div class="modal-head"><h2>새 회차</h2><button class="icon-btn" id="cancelModal">×</button></div><label>회차 번호</label><input id="eNumber" type="number" min="1" value="${next}"><label>회차 제목</label><input id="eTitle" type="text" placeholder="회차 제목"><div class="toolbar end"><button id="cancelModal2">취소</button><button class="primary" id="createEpisode">작성 시작</button></div>`);$("#cancelModal").onclick=$("#cancelModal2").onclick=closeModal;$("#createEpisode").onclick=()=>{const number=Math.max(1,Number($("#eNumber").value)||next);if(currentProject.episodes.some(e=>!e.deletedAt&&e.number===number)){toast("이미 사용 중인 회차 번호예요.");return}const e={id:uid(),number,title:$("#eTitle").value.trim(),content:"",created:Date.now(),updated:Date.now()};currentProject.episodes.push(e);persist();closeModal();openEpisode(e.id)}}
function openEpisode(id){currentEpisode=currentProject.episodes.find(e=>e.id===id&&!e.deletedAt);if(!currentEpisode)return;renderEditor()}
function plainManuscriptHTML(text=""){
 return String(text).split(/\r?\n/).map((line,i)=>i===0?esc(line)||"<br>":"<div>"+(esc(line)||"<br>")+"</div>").join("");
}
function manuscriptHTML(html){
 const doc=new DOMParser().parseFromString(html||"","text/html");
 function clean(node){
  if(node.nodeType===3)return esc(node.textContent);
  if(node.nodeType!==1)return "";
  const tag=node.tagName.toLowerCase();
  if(["script","style"].includes(tag))return "";
  const inside=[...node.childNodes].map(clean).join("");
  if(tag==="br")return "<br>";
  if(node.getAttribute("data-tone")==="normal" || (tag==="font" && ["#29252d","#f3eff5"].includes((node.getAttribute("color")||"").toLowerCase())))return '<span data-tone="normal">'+inside+'</span>';
  if(node.getAttribute("data-tone")==="muted" || (tag==="font" && node.getAttribute("color")==="#888888") || node.style?.color==="rgb(136, 136, 136)")return '<span data-tone="muted">'+inside+'</span>';
  if(["div","p","b","i","u","strong","em"].includes(tag))return "<"+tag+">"+inside+"</"+tag+">";
  return inside;
 }
 return [...doc.body.childNodes].map(clean).join("");
}
function renderEditor(){
 const e=currentEpisode;applyWritingPrefs();$("#app").innerHTML=`<button class="back" id="projectBack">← ${esc(currentProject.title)}</button><div class="editor-top"><div><div class="eyebrow">${e.number}화 · ${esc(currentProject.title)}</div><input id="episodeTitle" type="text" value="${esc(e.title)}" placeholder="회차 제목" class="title-input"></div><span id="saveStatus" class="status">저장됨</span></div><div class="writing-settings"><div class="setting-group"><span class="setting-label">글꼴</span><button class="setting-btn ${writingPrefs.font==="serif"?"active":""}" data-font="serif">명조체</button><button class="setting-btn ${writingPrefs.font==="sans"?"active":""}" data-font="sans">고딕체</button></div><div class="setting-group"><span class="setting-label">크기</span><button class="setting-btn ${writingPrefs.size==="small"?"active":""}" data-size="small">작게</button><button class="setting-btn ${writingPrefs.size==="normal"?"active":""}" data-size="normal">보통</button><button class="setting-btn ${writingPrefs.size==="large"?"active":""}" data-size="large">크게</button></div><div class="setting-group"><span class="setting-label">줄간격</span><button class="setting-btn ${writingPrefs.spacing==="narrow"?"active":""}" data-spacing="narrow">좁게</button><button class="setting-btn ${writingPrefs.spacing==="normal"?"active":""}" data-spacing="normal">보통</button><button class="setting-btn ${writingPrefs.spacing==="wide"?"active":""}" data-spacing="wide">넓게</button></div><div class="setting-group"><span class="setting-label">들여쓰기</span><button class="setting-btn" data-indent="off">OFF</button><button class="setting-btn" data-indent="on">ON</button></div><div class="setting-group"><span class="setting-label">원고</span><button class="setting-btn ${writingPrefs.paper==="dark"?"active":""}" data-paper-choice="dark">다크</button><button class="setting-btn ${writingPrefs.paper==="light"?"active":""}" data-paper-choice="light">화이트</button></div></div><div class="editor-topbar"><div class="editor-toolrows"><div class="format-tools" role="toolbar" aria-label="글자 서식"><button data-format="bold" aria-label="굵게"><b>B</b></button><button data-format="italic" aria-label="기울임"><i>I</i></button><button data-format="underline" aria-label="밑줄"><u>U</u></button><button id="mutedFormat" aria-label="흐린 글씨" aria-pressed="false"><span class="gray-a">A</span></button></div><div class="format-tools punctuation-tools" role="toolbar" aria-label="문장 부호"><button data-insert-pair="“|”" aria-label="큰따옴표">“ ”</button><button data-insert-pair="‘|’" aria-label="작은따옴표">‘ ’</button><button data-insert-text="…" aria-label="말줄임표">…</button><button data-insert-text="—" aria-label="줄표">—</button></div></div><button id="readMode" class="read-button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 6c-3-2-6-2-10-1v13c4-1 7-1 10 1 3-2 6-2 10-1V5c-4-1-7-1-10 1zM12 6v13"/></svg>읽기 모드</button></div><div id="editor" class="editor rich-editor" contenteditable="true" role="textbox" aria-multiline="true" aria-label="원고 작성" data-placeholder="이곳에 원고를 작성하세요…">${e.contentHTML!==undefined?manuscriptHTML(e.contentHTML):plainManuscriptHTML(e.content||"")}</div><div class="row between editor-meta"><span class="muted" id="charCount"></span><span class="muted">자동 저장</span></div><nav class="editor-bottombar" aria-label="회차 도구"><button id="prevEpisode">← 이전</button><button id="nextEpisode">다음 →</button><button id="copyEpisode">전체 복사</button><button id="singleTxt">TXT</button></nav>`;
 $("#projectBack").onclick=()=>{persist();renderProject()};
 function syncControls(){
  document.querySelectorAll("[data-font], [data-size], [data-spacing], [data-indent], [data-paper-choice]").forEach(x=>{
   const active=x.dataset.font?x.dataset.font===writingPrefs.font:x.dataset.size?x.dataset.size===writingPrefs.size:x.dataset.spacing?x.dataset.spacing===writingPrefs.spacing:x.dataset.indent?((x.dataset.indent==="on")===!!writingPrefs.indent):x.dataset.paperChoice===writingPrefs.paper;
   x.classList.toggle("active",active);x.setAttribute("aria-pressed",String(active));
  });
 }
 document.querySelectorAll("[data-font]").forEach(b=>b.onclick=()=>{writingPrefs.font=b.dataset.font;saveWritingPrefs();syncControls()});
 document.querySelectorAll("[data-size]").forEach(b=>b.onclick=()=>{writingPrefs.size=b.dataset.size;saveWritingPrefs();syncControls()});
 document.querySelectorAll("[data-spacing]").forEach(b=>b.onclick=()=>{writingPrefs.spacing=b.dataset.spacing;saveWritingPrefs();syncControls()});
 document.querySelectorAll("[data-indent]").forEach(b=>b.onclick=()=>{writingPrefs.indent=b.dataset.indent==="on";saveWritingPrefs();syncControls()});
 document.querySelectorAll("[data-paper-choice]").forEach(b=>b.onclick=()=>{writingPrefs.paper=b.dataset.paperChoice;saveWritingPrefs();syncControls()});
 syncControls();
 document.body.classList.add("editing");
 const header=document.querySelector("header");
 const headerSize=()=>document.documentElement.style.setProperty("--header-height",header.offsetHeight+"px");
 headerSize();
 if(window.editorHeaderObserver)window.editorHeaderObserver.disconnect();
 window.editorHeaderObserver=new ResizeObserver(headerSize);window.editorHeaderObserver.observe(header);
 if(window.visualViewport){
  if(window.editorViewportCleanup)window.editorViewportCleanup();
  const viewport=window.visualViewport;
  let baseHeight=Math.max(window.innerHeight,viewport.height*viewport.scale);
  const updateKeyboard=()=>{
   const focused=document.activeElement;
   const scale=viewport.scale||1;
   const visibleHeight=viewport.height*scale;
   const keyboardInset=Math.max(0,window.innerHeight-(viewport.height+viewport.offsetTop));
   document.documentElement.style.setProperty("--keyboard-inset",keyboardInset+"px");
   const editing=focused===$("#editor");
   if(!editing&&Math.abs(scale-1)<0.05)baseHeight=Math.max(window.innerHeight,visibleHeight);
   const open=editing&&Math.abs(scale-1)<0.05&&baseHeight-visibleHeight>120;
   document.body.classList.toggle("keyboard-open",open);
  };
  const afterFocus=()=>requestAnimationFrame(updateKeyboard);
  const onOrientation=()=>{baseHeight=window.innerHeight;afterFocus()};
  viewport.addEventListener("resize",updateKeyboard);
  document.addEventListener("focusin",afterFocus);document.addEventListener("focusout",afterFocus);
  window.addEventListener("orientationchange",onOrientation);
  window.editorViewportCleanup=()=>{viewport.removeEventListener("resize",updateKeyboard);document.removeEventListener("focusin",afterFocus);document.removeEventListener("focusout",afterFocus);window.removeEventListener("orientationchange",onOrientation)};
  updateKeyboard();
 }
 const editor=$("#editor");
 function saveEditor(){e.content=editor.innerText.replace(/\r/g,"");e.contentHTML=manuscriptHTML(editor.innerHTML);e.updated=Date.now();updateCount();scheduleSave()}
 editor.oninput=saveEditor;
 editor.onpaste=ev=>{ev.preventDefault();document.execCommand("insertText",false,ev.clipboardData.getData("text/plain"));saveEditor()};
 let savedRange=null;
 function rememberSelection(){const sel=window.getSelection();if(sel.rangeCount&&editor.contains(sel.anchorNode)&&editor.contains(sel.focusNode))savedRange=sel.getRangeAt(0).cloneRange()}
 function restoreSelection(){editor.focus();if(savedRange){const sel=window.getSelection();sel.removeAllRanges();sel.addRange(savedRange)}}
 function insertPair(pair){
  const [opening,closing]=pair.split("|"),sel=window.getSelection();
  restoreSelection();
  const range=window.getSelection().getRangeAt(0);
  const selected=range.extractContents();
  const start=document.createTextNode(opening),end=document.createTextNode(closing);
  const fragment=document.createDocumentFragment();fragment.append(start,selected,end);
  range.insertNode(fragment);
  const caret=document.createRange();caret.setStartBefore(end);caret.collapse(true);
  sel.removeAllRanges();sel.addRange(caret);savedRange=caret.cloneRange();
  saveEditor();updateFormats();updateMuted();
 }
 document.querySelectorAll("[data-insert-pair]").forEach(button=>{
  button.onpointerdown=ev=>{rememberSelection();ev.preventDefault()};
  button.onclick=()=>insertPair(button.dataset.insertPair);
 });
 document.querySelectorAll("[data-insert-text]").forEach(button=>{
  button.onpointerdown=ev=>{rememberSelection();ev.preventDefault()};
  button.onclick=()=>{restoreSelection();document.execCommand("insertText",false,button.dataset.insertText);rememberSelection();saveEditor();updateFormats();updateMuted()};
 });
 function updateFormats(){document.querySelectorAll("[data-format]").forEach(b=>{const on=document.queryCommandState(b.dataset.format);b.classList.toggle("active",on);b.setAttribute("aria-pressed",String(on))})}
 function isMuted(){const color=document.queryCommandValue("foreColor");return String(color).toLowerCase()==="#888888"||String(color)==="rgb(136, 136, 136)"}
 function updateMuted(){const on=isMuted();$("#mutedFormat").classList.toggle("active",on);$("#mutedFormat").setAttribute("aria-pressed",String(on))}
 editor.onkeyup=editor.onmouseup=editor.ontouchend=()=>{rememberSelection();updateFormats();updateMuted()};
 $("#mutedFormat").onpointerdown=ev=>{rememberSelection();ev.preventDefault()};
 $("#mutedFormat").onclick=()=>{
  editor.focus();if(savedRange){const sel=window.getSelection();sel.removeAllRanges();sel.addRange(savedRange)}
  const reset=isMuted();document.execCommand("styleWithCSS",false,false);
  document.execCommand("foreColor",false,reset?(writingPrefs.paper==="light"?"#29252d":"#f3eff5"):"#888888");
  rememberSelection();updateMuted();saveEditor();
 };
 document.querySelectorAll("[data-format]").forEach(b=>{
  b.onpointerdown=ev=>{rememberSelection();ev.preventDefault()};
  b.onclick=()=>{editor.focus();if(savedRange){const sel=window.getSelection();sel.removeAllRanges();sel.addRange(savedRange)}document.execCommand(b.dataset.format,false);rememberSelection();updateFormats();saveEditor()};
 });
 $("#episodeTitle").oninput=()=>{e.title=$("#episodeTitle").value;e.updated=Date.now();scheduleSave()};
 function updateCount(){const v=e.content||"";$("#charCount").textContent=`${fmt(v.length)}자 · 공백 제외 ${fmt(v.replace(/\s/g,"").length)}자`};updateCount();
 const sorted=activeEpisodes(currentProject),i=sorted.findIndex(x=>x.id===e.id);
 $("#prevEpisode").disabled=i<=0;$("#nextEpisode").disabled=i>=sorted.length-1;
 $("#prevEpisode").onclick=()=>{if(i>0){persist();openEpisode(sorted[i-1].id)}};$("#nextEpisode").onclick=()=>{if(i<sorted.length-1){persist();openEpisode(sorted[i+1].id)}};
 $("#readMode").onclick=()=>{persist();openReader(e.id)};
 $("#copyEpisode").onclick=()=>copyManuscript(e.content||"",e.contentHTML);
 $("#singleTxt").onclick=()=>downloadText(`${currentProject.title}_${e.number}화.txt`,`${e.number}화. ${e.title}\n\n${e.content}`);
}
function openReader(id){
 const episodes=activeEpisodes(currentProject),projectId=currentProject.id;
 let index=episodes.findIndex(e=>e.id===id);if(index<0)return;
 let expanded=true,barsVisible=true,settingsOpen=false;
 const resume=readingPosition(projectId);
 function showPage(){
  const e=episodes[index],pos=readingPosition(projectId);
  const ratio=pos?.episodeId===e.id?pos.ratio||0:0;
  modal(`<div class="reader-head"><button id="closeRead" class="icon-btn" aria-label="작품으로 돌아가기">←</button><div class="reader-heading"><div class="eyebrow">${e.number}화</div><h2>${esc(e.title?.trim()||`${e.number}화`)}</h2></div><div class="reader-actions"><button id="readerSettings">설정</button><button id="editFromReader">집필</button></div></div>
   <article class="reading-view reader-content" tabindex="0" aria-label="원고 읽기. 터치하면 메뉴를 표시합니다."><div class="reader-text">${e.contentHTML!==undefined?manuscriptHTML(e.contentHTML):plainManuscriptHTML(e.content||"")}</div></article>
   <nav class="reader-nav" aria-label="읽기 회차 이동"><button id="readerPrev" ${index===0?"disabled":""}>← 이전화</button><div class="reading-progress"><progress id="readProgress" max="100" value="0"></progress><span id="readPercent">0%</span></div><button id="readerNext" ${index===episodes.length-1?"disabled":""}>다음화 →</button></nav>
   <section id="readerPrefs" class="reader-prefs hidden" aria-label="화면 설정"><div class="row between"><strong>화면 설정</strong><button id="closeReaderPrefs">닫기</button></div>
   ${[["font","글꼴",[["serif","명조체"],["sans","고딕체"]]],["size","크기",[["small","작게"],["normal","보통"],["large","크게"]]],["spacing","줄간격",[["narrow","좁게"],["normal","보통"],["wide","넓게"]]],["indent","들여쓰기",[["off","OFF"],["on","ON"]]],["paper","원고 배경",[["dark","다크"],["light","화이트"]]],["theme","앱 배경",[["dark","다크 모드"],["light","라이트 모드"]]],["accent","포인트 색상",[["pink","핑크"],["green","그린"],["yellow","옐로우"]]]].map(([key,label,opts])=>`<div class="setting-group"><span class="setting-label">${label}</span>${opts.map(([v,t])=>`<button class="setting-btn" data-pref="${key}" data-value="${v}">${t}</button>`).join("")}</div>`).join("")}</section>`,"reader-card reader-expanded reading-screen");
  const card=$("#modalCard"),content=$(".reader-content");
  function showBars(show){barsVisible=show;card.classList.toggle("reader-bars-hidden",expanded&&!show&&!settingsOpen)}
  function updateProgress(){
   const max=content.scrollHeight-content.clientHeight;
   const value=max>0?Math.max(0,Math.min(1,content.scrollTop/max)):0;
   $("#readProgress").value=value*100;$("#readPercent").textContent=Math.round(value*100)+"%";
   rememberReading(projectId,e.id,value);
  }
  $("#closeRead").onclick=closeModal;
  $("#editFromReader").onclick=()=>{modalCloseHook=null;closeModal();openEpisode(e.id);window.scrollTo(0,0)};
  function syncPrefs(){
   card.querySelectorAll("[data-pref]").forEach(b=>{
    const key=b.dataset.pref,v=b.dataset.value;
    const active=key==="indent"?!!writingPrefs.indent===(v==="on"):writingPrefs[key]===v;
    b.classList.toggle("active",active);b.setAttribute("aria-pressed",String(active));
   });
  }
  $("#readerSettings").onclick=()=>{settingsOpen=true;$("#readerPrefs").classList.remove("hidden");showBars(true);syncPrefs()};
  $("#closeReaderPrefs").onclick=()=>{settingsOpen=false;$("#readerPrefs").classList.add("hidden");showBars(true)};
  card.querySelectorAll("[data-pref]").forEach(b=>b.onclick=()=>{
   const key=b.dataset.pref;writingPrefs[key]=key==="indent"?b.dataset.value==="on":b.dataset.value;
   saveWritingPrefs();syncPrefs();
  });
  content.addEventListener("scroll",()=>{
   updateProgress();
   const atTop=content.scrollTop<=2,atBottom=content.scrollTop+content.clientHeight>=content.scrollHeight-2;
   showBars(atTop||atBottom);
  },{passive:true});
  content.addEventListener("click",()=>{if(!settingsOpen)showBars(!barsVisible)});
  content.addEventListener("keydown",ev=>{if(ev.key==="Enter"||ev.key===" "){ev.preventDefault();showBars(!barsVisible)}});
  $("#readerPrev").onclick=()=>{if(index>0){index--;showPage()}};
  $("#readerNext").onclick=()=>{if(index<episodes.length-1){index++;showPage()}};
  settingsOpen=false;showBars(true);
  requestAnimationFrame(()=>{if(!content.isConnected)return;content.scrollTop=ratio*Math.max(0,content.scrollHeight-content.clientHeight);updateProgress()});
 }
 showPage();
 modalCloseHook=()=>{if(!document.body.classList.contains("editing"))renderProject()};
}

async function copyManuscript(text,html){
 if(!text){toast("복사할 원고가 없어요.");return}
 const formatted=manuscriptHTML(html===undefined?esc(text).replace(/\n/g,"<br>"):html)
  .replace(/<span data-tone="muted">/g,'<span style="color:#888888">');
 try{
  if(!navigator.clipboard?.write||!window.ClipboardItem)throw Error("Clipboard unavailable");
  await navigator.clipboard.write([new ClipboardItem({"text/html":new Blob([formatted],{type:"text/html"}),"text/plain":new Blob([text],{type:"text/plain"})})]);
  toast("서식을 포함해 원고 전체를 복사했어요.");return;
 }catch{}
 try{
  const handler=ev=>{ev.preventDefault();ev.clipboardData.setData("text/html",formatted);ev.clipboardData.setData("text/plain",text)};
  document.addEventListener("copy",handler,{once:true});
  const ok=document.execCommand("copy");document.removeEventListener("copy",handler);
  if(ok){toast("원고 전체를 복사했어요.");return}
 }catch{}
 try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);toast("일반 텍스트로 복사했어요.");return}}catch{}
 modal(`<div class="modal-head"><h2>원고 복사</h2><button id="closeCopy">닫기</button></div><p class="muted">아래 원고를 전체 선택한 뒤 복사해 주세요.</p><textarea id="copyFallback" class="copy-fallback" readonly></textarea><div class="toolbar"><button id="selectCopy">전체 선택</button></div>`);
 $("#copyFallback").value=text;$("#closeCopy").onclick=closeModal;
 $("#selectCopy").onclick=()=>{const t=$("#copyFallback");t.focus();t.select();t.setSelectionRange(0,t.value.length)};
}

function episodeMenu(id){const e=currentProject.episodes.find(x=>x.id===id);modal(`<h2>회차 정보 수정</h2><label>회차 번호</label><input id="renumber" type="number" value="${e.number}"><label>회차 제목</label><input id="rename" type="text" value="${esc(e.title)}"><div class="toolbar end"><button id="cancelModal">취소</button><button class="primary" id="saveEpisodeMeta">저장</button></div>`);$("#cancelModal").onclick=closeModal;$("#saveEpisodeMeta").onclick=()=>{const n=Number($("#renumber").value);if(currentProject.episodes.some(x=>x.id!==id&&!x.deletedAt&&x.number===n)){toast("이미 존재하는 회차 번호예요.");return}e.number=n;e.title=$("#rename").value.trim();e.updated=Date.now();persist();closeModal();renderProject()}}
function editProjectModal(){const p=currentProject;modal(`<div class="modal-head"><h2>작품 정보 수정</h2><button class="icon-btn" id="cancelModal">×</button></div><label>작품 제목</label><input id="pTitle" type="text" value="${esc(p.title)}"><label>장르</label><input id="pGenre" type="text" value="${esc(p.genre)}"><label>작품 소개</label><textarea id="pDesc" rows="4">${esc(p.description)}</textarea><label>표지 이미지 변경</label><input id="pCover" type="file" accept="image/*"><div class="toolbar between"><button class="danger" id="deleteProject">휴지통으로 이동</button><div class="row"><button id="cancelModal2">취소</button><button class="primary" id="saveProject">저장</button></div></div>`);$("#cancelModal").onclick=$("#cancelModal2").onclick=closeModal;$("#saveProject").onclick=async()=>{p.title=$("#pTitle").value.trim()||p.title;p.genre=$("#pGenre").value.trim();p.description=$("#pDesc").value;const f=$("#pCover").files[0];if(f)p.cover=await fileToData(f);persist();closeModal();renderProject()};$("#deleteProject").onclick=()=>{if(confirm("작품을 휴지통으로 이동할까요?")){p.deletedAt=Date.now();persist();closeModal();renderHome()}}}
function downloadText(name,text){const blob=new Blob(["\ufeff",text],{type:"text/plain;charset=utf-8"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name.replace(/[\\/:*?"<>|]/g,"_");a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function exportEpisodes(all){const eps=(all?activeEpisodes(currentProject):activeEpisodes(currentProject).filter(e=>selected.has(e.id))).sort((a,b)=>a.number-b.number);if(!eps.length){toast("내보낼 회차를 선택해 주세요.");return}const text=eps.map(e=>`${e.number}화. ${e.title||""}\n\n${e.content||""}`).join("\n\n━━━━━━━━━━━━━━━━━━━━\n\n");downloadText(`${currentProject.title}_${all?"전체":"선택"}_원고.txt`,text)}
function liveBackupProjects(projects){
 return projects.filter(p=>!p.deletedAt).map(p=>({...p,episodes:(p.episodes||[]).filter(e=>!e.deletedAt),plans:(p.plans||[]).filter(n=>!n.deletedAt)}));
}
async function backupAll(){const projects=liveBackupProjects(await allProjects());const payload={format:"novel-archive-backup",version:2,createdAt:new Date().toISOString(),projects};const blob=new Blob([JSON.stringify(payload)],{type:"application/json"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=`novel-archive-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);toast("전체 백업 파일을 만들었어요. 안전한 위치에 보관하세요.")}
async function showTrash(){const ps=await allProjects(),deletedProjects=ps.filter(p=>p.deletedAt),deletedEpisodes=ps.filter(p=>!p.deletedAt).flatMap(p=>(p.episodes||[]).filter(e=>e.deletedAt).map(e=>({p,e})));modal(`<div class="modal-head"><div><div class="eyebrow">RECYCLE BIN</div><h2>휴지통</h2></div><button class="icon-btn" id="closeTrash">×</button></div><p class="muted">휴지통의 항목은 직접 영구 삭제하기 전까지 보관됩니다.</p><h3>삭제한 작품 (${deletedProjects.length})</h3>${deletedProjects.map(p=>`<div class="trash-row"><div class="grow"><strong>${esc(p.title)}</strong><div class="muted">${p.episodes.length}화 포함</div></div><button data-restore-project="${p.id}">복원</button><button class="danger" data-purge-project="${p.id}">영구 삭제</button></div>`).join("")||`<p class="muted">삭제한 작품이 없습니다.</p>`}<h3>삭제한 회차 (${deletedEpisodes.length})</h3>${deletedEpisodes.map(({p,e})=>`<div class="trash-row"><div class="grow"><strong>${esc(p.title)} · ${e.number}화</strong><div class="muted">${esc(e.title||"제목 없음")}</div></div><button data-restore-episode="${p.id}|${e.id}">복원</button><button class="danger" data-purge-episode="${p.id}|${e.id}">영구 삭제</button></div>`).join("")||`<p class="muted">삭제한 회차가 없습니다.</p>`}`);
 const deletedPlans=ps.filter(p=>!p.deletedAt).flatMap(p=>(p.plans||[]).filter(n=>n.deletedAt).map(n=>({p,n})));
 $("#modalCard").insertAdjacentHTML("beforeend",`<h3>삭제한 구상 (${deletedPlans.length})</h3>${deletedPlans.map(({p,n},i)=>`<div class="trash-row"><div class="grow"><strong>${esc(p.title)} · ${esc(n.title)}</strong></div><button data-restore-plan="${i}">복원</button><button class="danger" data-purge-plan="${i}">영구 삭제</button></div>`).join("")||'<p class="muted">삭제한 구상이 없습니다.</p>'}`);
 document.querySelectorAll("[data-restore-plan]").forEach(b=>b.onclick=async()=>{const {p,n}=deletedPlans[Number(b.dataset.restorePlan)];delete n.deletedAt;await put(p);if(currentProject?.id===p.id)currentProject=p;showTrash();toast("구상을 복원했어요.")});
 document.querySelectorAll("[data-purge-plan]").forEach(b=>b.onclick=async()=>{if(!confirm("구상 자료를 영구 삭제할까요?"))return;const {p,n}=deletedPlans[Number(b.dataset.purgePlan)];p.plans=p.plans.filter(x=>x.id!==n.id);await put(p);if(currentProject?.id===p.id)currentProject=p;showTrash();toast("영구 삭제했어요.")});
 $("#closeTrash").onclick=closeModal;
 document.querySelectorAll("[data-restore-project]").forEach(b=>b.onclick=async()=>{const p=ps.find(x=>x.id===b.dataset.restoreProject);delete p.deletedAt;await put(p);showTrash();toast("작품을 복원했어요.")});
 document.querySelectorAll("[data-purge-project]").forEach(b=>b.onclick=async()=>{if(!confirm("작품과 모든 회차를 영구 삭제할까요?"))return;const tx=db.transaction(STORE,"readwrite");tx.objectStore(STORE).delete(b.dataset.purgeProject);tx.oncomplete=()=>{showTrash();toast("영구 삭제했어요.")}});
 document.querySelectorAll("[data-restore-episode]").forEach(b=>b.onclick=async()=>{const [pid,eid]=b.dataset.restoreEpisode.split("|"),p=ps.find(x=>x.id===pid),e=p.episodes.find(x=>x.id===eid);delete e.deletedAt;await put(p);showTrash();toast("회차를 복원했어요.")});
 document.querySelectorAll("[data-purge-episode]").forEach(b=>b.onclick=async()=>{if(!confirm("회차를 영구 삭제할까요?"))return;const [pid,eid]=b.dataset.purgeEpisode.split("|"),p=ps.find(x=>x.id===pid);p.episodes=p.episodes.filter(e=>e.id!==eid);await put(p);showTrash();toast("영구 삭제했어요.")});
}
$("#backupBtn").onclick=backupAll;$("#restoreBtn").onclick=()=>$("#restoreFile").click();$("#trashBtn").onclick=showTrash;$("#settingsBtn").onclick=showAppSettings;
$("#restoreFile").onchange=async ev=>{
 const f=ev.target.files[0];if(!f)return;
 try{
  const data=JSON.parse(await f.text());
  if(data.format!=="novel-archive-backup"||!Array.isArray(data.projects))throw Error("형식이 올바르지 않습니다.");
  if(data.projects.some(p=>!p||!p.id||!Array.isArray(p.episodes)))throw Error("백업 데이터가 손상되었습니다.");
  const projects=liveBackupProjects(data.projects);
  if(!projects.length){toast("복원할 보관함 작품이 없어요.");return}
  if(!confirm(`보관함 작품 ${projects.length}개를 복원할까요? 동일한 작품 ID의 내용은 덮어씁니다. 휴지통 항목은 건너뜁니다.`))return;
  for(const p of projects)await put(p);
  toast("복원이 완료됐어요.");renderHome();
 }catch(e){alert("백업 파일을 읽지 못했습니다: "+e.message)}finally{ev.target.value=""}
};
(async()=>{try{applyWritingPrefs();await openDB();if("serviceWorker"in navigator&&location.protocol.startsWith("http"))navigator.serviceWorker.register("./sw.js").catch(()=>{});renderHome()}catch(e){$("#app").innerHTML=`<div class="empty">이 브라우저에서 로컬 데이터베이스를 열 수 없습니다.</div>`}})();
