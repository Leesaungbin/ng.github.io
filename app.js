
(function(){
"use strict";

const C = window.NONGJAK_CONFIG || {};
const hasConfig = C.SUPABASE_URL && C.SUPABASE_ANON_KEY &&
  !C.SUPABASE_URL.includes("YOUR_") && !C.SUPABASE_ANON_KEY.includes("YOUR_");
const supabase = hasConfig ? window.supabase.createClient(C.SUPABASE_URL, C.SUPABASE_ANON_KEY) : null;

const state = {
  session:null, profile:null, products:[], categories:[], notices:[],
  orders:[], cs:[], settlements:[], loading:false
};

const fallbackProducts = [
  {id:"demo-1",code:"C-04",name:"무화과",category:"국산 과일",description:"국내산 신선 과일 · 산지직송",supply_price:18500,retail_price:23900,tax_type:"비과세",courier:"한진택배",shipping_policy:"3,000원",cutoff_time:"09:30",origin:"전남",image_url:"",is_published:true},
  {id:"demo-2",code:"A-01",name:"샤인머스캣",category:"국산 과일",description:"프리미엄 선별 상품",supply_price:28900,retail_price:36900,tax_type:"비과세",courier:"한진택배",shipping_policy:"3,000원",cutoff_time:"09:30",origin:"국내산",image_url:"",is_published:true},
  {id:"demo-3",code:"A-02",name:"미니 단호박",category:"농산물",description:"선별 포장 · 산지직송",supply_price:16800,retail_price:21900,tax_type:"비과세",courier:"한진택배",shipping_policy:"3,000원",cutoff_time:"10:00",origin:"국내산",image_url:"",is_published:true},
  {id:"demo-4",code:"B-02",name:"표고버섯 특품",category:"농산물",description:"국내산 원목 표고버섯",supply_price:23800,retail_price:29900,tax_type:"비과세",courier:"한진택배",shipping_policy:"무료",cutoff_time:"10:30",origin:"국내산",image_url:"",is_published:true},
  {id:"demo-5",code:"S-01",name:"두번구운 곱창돌김",category:"식품",description:"국내산 김 · 20봉 구성",supply_price:25500,retail_price:32900,tax_type:"과세",courier:"한진택배",shipping_policy:"2,200원",cutoff_time:"13:00",origin:"국내산",image_url:"",is_published:true},
  {id:"demo-6",code:"F-02",name:"영광 굴비 선물세트",category:"수산물",description:"선물용 포장",supply_price:35800,retail_price:44900,tax_type:"비과세",courier:"한진택배",shipping_policy:"무료",cutoff_time:"09:30",origin:"영광",image_url:"",is_published:true},
  {id:"demo-7",code:"A-08",name:"무안 햇양파",category:"농산물",description:"전남 무안 · 산지직송",supply_price:12900,retail_price:17900,tax_type:"비과세",courier:"한진택배",shipping_policy:"3,000원",cutoff_time:"11:00",origin:"무안",image_url:"",is_published:true},
  {id:"demo-8",code:"F-08",name:"국내산 고춧가루",category:"식품",description:"국내산 100% · 김장용",supply_price:18600,retail_price:23900,tax_type:"과세",courier:"한진택배",shipping_policy:"3,000원",cutoff_time:"10:00",origin:"국내산",image_url:"",is_published:true}
];

const icons = {"국산 과일":"🍎","농산물":"🥬","수산물":"🐟","식품":"📦"};
function esc(s){return String(s??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[m]))}
function won(n){return Number(n||0).toLocaleString("ko-KR")+"원"}
function route(){return location.hash.replace(/^#/,"") || "/products"}
function nav(p){location.hash=p}
function toast(msg){const r=document.getElementById("toast-root");r.innerHTML='<div class="toast">'+esc(msg)+'</div>';setTimeout(()=>r.innerHTML="",2200)}

async function init(){
  if(supabase){
    const {data:{session}} = await supabase.auth.getSession();
    state.session=session;
    if(session) await loadProfile();
    supabase.auth.onAuthStateChange(async(_e,session)=>{
      state.session=session;
      state.profile=null;
      if(session) await loadProfile();
      await loadBase();
      render();
    });
  }
  await loadBase();
  render();
}
async function loadProfile(){
  if(!supabase || !state.session) return;
  const {data,error}=await supabase.from("profiles").select("*").eq("id",state.session.user.id).maybeSingle();
  if(!error) state.profile=data;
}
async function loadBase(){
  if(!supabase){
    state.products=fallbackProducts;
    state.categories=[...new Set(fallbackProducts.map(p=>p.category))];
    state.notices=[{id:1,title:"배송 일정 안내",created_at:new Date().toISOString()}];
    return;
  }
  const [p,n]=await Promise.all([
    supabase.from("products").select("*").eq("is_published",true).order("sort_order",{ascending:true}),
    supabase.from("notices").select("*").eq("is_published",true).order("created_at",{ascending:false}).limit(10)
  ]);
  state.products=(p.data&&p.data.length)?p.data:fallbackProducts;
  state.categories=[...new Set(state.products.map(x=>x.category).filter(Boolean))];
  state.notices=n.data||[];
  if(state.session){
    const o=await supabase.from("orders").select("*, order_items(*)").order("created_at",{ascending:false}).limit(100);
    state.orders=o.data||[];
    const c=await supabase.from("cs_requests").select("*").order("created_at",{ascending:false}).limit(100);
    state.cs=c.data||[];
    const s=await supabase.from("settlements").select("*").order("period_start",{ascending:false}).limit(30);
    state.settlements=s.data||[];
  }
}
function isAdmin(){return state.profile && state.profile.role==="admin"}
function sidebar(){
  const menu = state.session ? `
      <a class="nav-item ${route()==="/dashboard"?"active":""}" href="#/dashboard"><span class="ico">⌂</span>홈</a>
      <a class="nav-item ${route()==="/products"?"active":""}" href="#/products"><span class="ico">□</span>${isAdmin()?"상품 관리":"상품 리스트"}</a>
      <a class="nav-item ${route()==="/order-entry"?"active":""}" href="#/order-entry"><span class="ico">▣</span>주문 입력</a>
      <a class="nav-item ${route()==="/orders"?"active":""}" href="#/orders"><span class="ico">▤</span>주문 관리</a>
      <a class="nav-item ${route()==="/cs"?"active":""}" href="#/cs"><span class="ico">◎</span>CS 관리</a>
      <a class="nav-item ${route()==="/settlement"?"active":""}" href="#/settlement"><span class="ico">◉</span>정산 관리</a>
      <a class="nav-item ${route()==="/notices"?"active":""}" href="#/notices"><span class="ico">?</span>공지사항</a>` : `
      <a class="nav-item ${route()==="/products"?"active":""}" href="#/products"><span class="ico">⌂</span>홈</a>
      <a class="nav-item ${route()==="/notices"?"active":""}" href="#/notices"><span class="ico">?</span>공지사항</a>`;
  return `<aside class="sidebar" id="sidebar">
    <div class="brand"><div class="brand-logo">농작</div><div><div class="brand-name">농작 발주몰</div><div class="brand-sub">${state.session?"판매자 전용":"B2B ORDER"}</div></div></div>
    <div class="nav-section">${menu}</div>
    <div class="contact-card"><strong>Contacts</strong>농작 공급센터<br>평일 09:00 ~ 18:00<br>주말 및 공휴일 휴무</div>
  </aside>`;
}
function topbar(){
  const who=state.profile?.manager_name || state.session?.user?.email || "";
  return `<header class="topbar">
    <button class="btn btn-light menu-btn" onclick="document.getElementById('sidebar').classList.toggle('open')">☰</button>
    <div class="searchbox"><input id="topSearch" placeholder="상품을 검색하세요"><button class="btn btn-light" onclick="searchFromTop()">검색</button></div>
    <div class="top-actions">
      ${state.session?`
        <button class="btn btn-outline desktop-only" onclick="showPayment()">결제금액보기</button>
        <span class="sub desktop-only">${esc(who)} 님</span>
        <button class="btn btn-outline desktop-only" onclick="nav('/profile')">내정보</button>
        <button class="btn btn-light" onclick="logout()">로그아웃</button>
      `:`
        <button class="btn btn-outline" onclick="nav('/signup')">회원가입</button>
        <button class="btn btn-light" onclick="nav('/login')">로그인</button>
      `}
    </div>
  </header>`;
}
function shell(content){return `<div class="app-shell">${sidebar()}<main class="main">${topbar()}<section class="content">${content}</section></main><footer class="footer">농작 발주몰 · B2B wholesale ordering system</footer></div>`}

function productCard(p){
  const img=p.image_url?`<img src="${esc(p.image_url)}" alt="${esc(p.name)}">`:`<div class="product-fallback">${icons[p.category]||"📦"}</div>`;
  return `<article class="product-card" data-name="${esc((p.name+" "+(p.code||"")).toLowerCase())}" data-cat="${esc(p.category||"")}">
    <div class="product-thumb">${img}<span class="badge">${esc(p.tax_type||"")}</span><span class="cutoff">발주마감: ${esc(p.cutoff_time||"-")}</span>
      <a class="option-bar" href="#/product/${p.id}">옵션보기</a>
    </div>
    <div class="product-body"><div class="product-name">[${esc(p.code||"")}]${esc(p.name)}</div><div class="product-desc">${esc(p.description||"")}</div>
      <div class="supply-price">${state.session?"공급가 "+won(p.supply_price):"공급가 로그인 후 확인 가능"}</div>
    </div>
  </article>`;
}
function productsPage(){
  return shell(`<div class="page-head"><div><h1>상품 리스트</h1><div class="sub">상품수 : ${state.products.length}개</div></div>
    <div><button class="btn btn-outline" onclick="exportProducts()">엑셀 다운로드</button><button class="btn btn-primary admin-only" onclick="openProductAdmin()">+ 상품 등록</button></div></div>
    <div class="panel catalog-filter">
      <div class="tabs"><button class="tab active" onclick="filterCat(this,'')">전체보기</button>${state.categories.map(c=>`<button class="tab" onclick="filterCat(this,'${esc(c)}')">${esc(c)}</button>`).join("")}</div>
      <div class="filter-row"><span class="sub">검색</span><input id="catalogQ" placeholder="상품명 또는 상품코드를 입력하세요" oninput="filterProducts()"><button class="btn btn-primary" onclick="filterProducts()">검색하기</button><button class="btn btn-light" onclick="resetFilter()">검색 초기화</button></div>
    </div>
    <div class="product-grid" id="productGrid">${state.products.map(productCard).join("")}</div>`);
}
function dashboardPage(){
  if(!state.session) return productsPage();
  const now=Date.now(), sevenDaysAgo=now-(7*24*60*60*1000);
  const recentOrders=state.orders.filter(o=>new Date(o.created_at).getTime()>=sevenDaysAgo);
  const counts={wait:0,accepted:0,ordered:0,ready:0,shipping:0,done:0};
  recentOrders.forEach(o=>{if(o.status==="주문대기")counts.wait++; if(o.status==="주문접수")counts.accepted++; if(o.status==="발주완료")counts.ordered++; if(o.status==="배송준비중")counts.ready++; if(o.status==="배송중")counts.shipping++; if(o.status==="배송완료")counts.done++;});
  const todayKey=new Date().toLocaleDateString("ko-KR");
  const thisMonth=new Date().getMonth(), thisYear=new Date().getFullYear();
  const todayTotal=state.orders.filter(o=>new Date(o.created_at).toLocaleDateString("ko-KR")===todayKey).reduce((a,b)=>a+Number(b.total_amount||0),0);
  const monthTotal=state.orders.filter(o=>{const d=new Date(o.created_at);return d.getFullYear()===thisYear&&d.getMonth()===thisMonth}).reduce((a,b)=>a+Number(b.total_amount||0),0);
  const productTotals={};
  state.orders.forEach(o=>(o.order_items||[]).forEach(i=>{const key=i.product_name||"상품";productTotals[key]=(productTotals[key]||0)+Number(i.line_total||0)}));
  const productRows=Object.entries(productTotals).sort((a,b)=>b[1]-a[1]).slice(0,6);
  return shell(`<div class="page-head"><div><h1>최근 7일간 주문 현황</h1></div><div class="sub">마지막 업데이트 ${new Date().toLocaleString("ko-KR")}</div></div>
    <div class="panel kpi-grid">
      <div class="kpi"><span class="sub">총 주문건수</span><b>${recentOrders.length}</b></div>
      <div class="kpi"><span class="sub">주문대기</span><b>${counts.wait}</b></div>
      <div class="kpi"><span class="sub">주문접수</span><b>${counts.accepted}</b></div>
      <div class="kpi"><span class="sub">발주완료</span><b>${counts.ordered}</b></div>
      <div class="kpi"><span class="sub">배송준비중</span><b>${counts.ready}</b></div>
      <div class="kpi"><span class="sub">배송중</span><b>${counts.shipping}</b></div>
      <div class="kpi"><span class="sub">배송완료</span><b>${counts.done}</b></div>
    </div>
    <div class="dashboard-grid">
      <div class="panel dashboard-card"><h3>공지사항</h3>${state.notices.length?state.notices.slice(0,6).map(n=>`<div class="simple-row"><span>${esc(n.title)}</span><span class="sub">${new Date(n.created_at).toLocaleDateString("ko-KR")}</span></div>`).join(""):`<div class="empty">등록된 공지사항이 없습니다.</div>`}</div>
      <div class="panel dashboard-card"><h3>기간별 매입</h3><div class="simple-row"><span>오늘</span><b>${won(todayTotal)}</b></div><div class="simple-row"><span>이번 달</span><b>${won(monthTotal)}</b></div></div>
      <div class="panel dashboard-card"><h3>상품별 매입</h3>${productRows.length?productRows.map(([name,total])=>`<div class="simple-row"><span>${esc(name)}</span><b>${won(total)}</b></div>`).join(""):`<div class="empty">데이터가 없습니다.</div>`}</div>
    </div>`);
}
function productDetailPage(id){
  const p=state.products.find(x=>String(x.id)===String(id));
  if(!p) return shell(`<div class="empty">상품을 찾을 수 없습니다.</div>`);
  const img=p.image_url?`<img src="${esc(p.image_url)}">`:`<div class="product-fallback">${icons[p.category]||"📦"}</div>`;
  return shell(`<div class="panel detail-card"><div class="detail-image">${img}</div><div>
    <div class="sub">${esc(p.category||"")}</div><div class="detail-title">[${esc(p.code||"")}]${esc(p.name)}</div>
    <table class="table"><thead><tr><th>상품명</th><th>단위</th><th>공급가</th><th>소비자가</th><th>과세여부</th><th>택배사</th><th>배송비 정책</th><th>수량</th></tr></thead>
    <tbody><tr><td>${esc(p.name)}</td><td>${esc(p.unit||"-")}</td><td><b style="color:#246bb5">${state.session?won(p.supply_price):"로그인 필요"}</b></td><td>${won(p.retail_price)}</td><td>${esc(p.tax_type||"")}</td><td>${esc(p.courier||"")}</td><td>${esc(p.shipping_policy||"")}</td>
    <td><div class="qty"><button onclick="stepQty(-1)">−</button><input id="orderQty" type="number" min="0" value="0"><button onclick="stepQty(1)">+</button></div></td></tr></tbody></table>
    <div style="display:flex;justify-content:flex-end;margin-top:12px"><button class="btn btn-primary" onclick="placeOrder('${p.id}')">주문하기</button></div>
    <div style="margin-top:28px;line-height:2;font-size:13px"><b>발주마감시간</b>　${esc(p.cutoff_time||"-")}<br><b>출고지</b>　${esc(p.origin||"-")}</div>
  </div></div>`);
}
function authLogin(){
  return `<div class="auth-page"><div class="auth-card" style="max-width:520px"><div class="auth-logo"><span>농작</span> 발주몰</div>
  <div class="form-section"><div class="form-grid"><label>이메일(로그인 아이디)</label><input id="loginEmail" type="email" autocomplete="email"><label>비밀번호</label><input id="loginPassword" type="password"></div></div>
  <div class="auth-actions"><button class="btn btn-light" onclick="nav('/products')">나가기</button> <button class="btn btn-primary" onclick="login()">로그인</button></div>
  <div style="text-align:center;margin-top:18px;font-size:12px"><a href="#/signup" style="color:#246bb5">회원가입</a></div>
  ${!hasConfig?`<div style="margin-top:18px;padding:12px;background:#fff6db;font-size:12px">Supabase 연결 전입니다. config.js에 URL과 anon key를 넣으면 실제 로그인이 작동합니다.</div>`:""}
  </div></div>`;
}
function authSignup(){
  return `<div class="auth-page"><div class="auth-card"><div class="auth-logo"><span>농작</span> 발주몰</div>
    <div class="accordion">서비스 이용 약관 및 정책 안내</div><div class="accordion">개인정보 수집 및 이용 안내</div>
    <div class="agree-row"><label><input id="agree1" type="checkbox"> 이용약관(필수)에 모두 동의합니다</label><label><input id="agree2" type="checkbox"> 개인정보 수집 및 이용(필수)에 모두 동의합니다</label></div>
    <div class="form-section"><h3>계정 정보</h3><div class="form-grid">
      <label>이메일(로그인 아이디)*</label><input id="signupEmail" type="email" placeholder="로그인 및 계정 복구에 사용할 이메일" autocomplete="email">
      <label>비밀번호*</label><input id="signupPassword" type="password" placeholder="8자 이상 권장">
      <label>비밀번호 확인*</label><input id="signupPassword2" type="password">
      <label>담당자명*</label><input id="managerName">
      <label>담당자 휴대폰번호*</label><input id="managerPhone">
    </div></div>
    <div class="form-section"><h3>사업자 정보</h3><div class="form-grid">
      <label>상호명*</label><input id="businessName">
      <label>대표자 성함*</label><input id="representativeName">
      <label>사업자등록번호*</label><input id="businessNo" placeholder="000-00-00000">
      <label>업태/업종*</label><div class="inline"><input id="businessType" placeholder="업태"><input id="businessItem" placeholder="업종"></div>
      <label>우편번호</label><input id="postalCode">
      <label>주소*</label><input id="address1">
      <label>상세 주소</label><input id="address2">
    </div></div>
    <div class="auth-actions"><button class="btn btn-light" onclick="nav('/products')">나가기</button> <button class="btn btn-primary" onclick="signup()">가입하기</button></div>
    ${!hasConfig?`<div style="margin-top:18px;padding:12px;background:#fff6db;font-size:12px">Supabase 연결 후 실제 회원 계정과 사업자 정보가 저장됩니다.</div>`:""}
  </div></div>`;
}
function tablePage(title,cols,rows,actions=""){
  return shell(`<div class="page-head"><div><h1>${title}</h1></div><div>${actions}</div></div><div class="table-wrap"><table class="table"><thead><tr>${cols.map(c=>`<th>${c}</th>`).join("")}</tr></thead><tbody>${rows.length?rows.join(""):`<tr><td colspan="${cols.length}" class="empty">데이터가 없습니다.</td></tr>`}</tbody></table></div>`);
}
function ordersPage(){
  if(!state.session) return authLogin();
  return tablePage("주문 관리",["주문번호","주문일","수령인","금액","상태","송장"],state.orders.map(o=>`<tr><td>${esc(o.order_no)}</td><td>${new Date(o.created_at).toLocaleString("ko-KR")}</td><td>${esc(o.receiver_name||"")}</td><td>${won(o.total_amount)}</td><td><span class="status">${esc(o.status)}</span></td><td>${esc(o.tracking_no||"-")}</td></tr>`));
}
function orderEntryPage(){
  if(!state.session) return authLogin();
  return shell(`<div class="page-head"><div><h1>주문 입력</h1><div class="sub">상품을 선택하고 수량을 입력하세요.</div></div></div><div class="product-grid">${state.products.map(productCard).join("")}</div>`);
}
function csPage(){
  if(!state.session) return authLogin();
  return tablePage("CS 관리",["접수일","주문번호","구분","내용","상태"],state.cs.map(c=>`<tr><td>${new Date(c.created_at).toLocaleString("ko-KR")}</td><td>${esc(c.order_no||"")}</td><td>${esc(c.type||"")}</td><td>${esc(c.message||"")}</td><td><span class="status">${esc(c.status||"접수")}</span></td></tr>`),`<button class="btn btn-primary" onclick="openCsModal()">+ CS 접수</button>`);
}
function settlementPage(){
  if(!state.session) return authLogin();
  return tablePage("정산 관리",["기간","주문건수","매입금액","정산금액","상태"],state.settlements.map(s=>`<tr><td>${esc(s.period_start)} ~ ${esc(s.period_end)}</td><td>${esc(s.order_count)}</td><td>${won(s.purchase_amount)}</td><td>${won(s.settlement_amount)}</td><td><span class="status">${esc(s.status)}</span></td></tr>`));
}
function noticesPage(){
  return tablePage("공지사항",["등록일","제목"],state.notices.map(n=>`<tr><td>${new Date(n.created_at).toLocaleDateString("ko-KR")}</td><td>${esc(n.title)}</td></tr>`));
}
function profilePage(){
  if(!state.session) return authLogin();
  const p=state.profile||{};
  return shell(`<div class="page-head"><div><h1>내정보</h1></div></div><div class="panel" style="padding:20px"><div class="form-grid">
  <label>담당자명</label><input value="${esc(p.manager_name||"")}" disabled><label>휴대폰</label><input value="${esc(p.manager_phone||"")}" disabled>
  <label>상호명</label><input value="${esc(p.business_name||"")}" disabled><label>사업자등록번호</label><input value="${esc(p.business_no||"")}" disabled>
  <label>주소</label><input value="${esc(p.address1||"")}" disabled></div></div>`);
}

async function login(){
  if(!supabase) return toast("먼저 Supabase를 연결해주세요.");
  const email=document.getElementById("loginEmail").value.trim();
  const password=document.getElementById("loginPassword").value;
  const {error}=await supabase.auth.signInWithPassword({email,password});
  if(error) return toast("로그인 실패: "+error.message);
  toast("로그인되었습니다.");nav("/dashboard");
}
async function signup(){
  if(!supabase) return toast("먼저 Supabase를 연결해주세요.");
  if(!document.getElementById("agree1").checked||!document.getElementById("agree2").checked) return toast("필수 약관에 동의해주세요.");
  const email=document.getElementById("signupEmail").value.trim();
  const password=document.getElementById("signupPassword").value;
  if(password!==document.getElementById("signupPassword2").value) return toast("비밀번호가 일치하지 않습니다.");
  const managerName=document.getElementById("managerName").value.trim();
  const managerPhone=document.getElementById("managerPhone").value.trim();
  const businessName=document.getElementById("businessName").value.trim();
  const representativeName=document.getElementById("representativeName").value.trim();
  const businessNo=document.getElementById("businessNo").value.trim();
  const businessType=document.getElementById("businessType").value.trim();
  const businessItem=document.getElementById("businessItem").value.trim();
  const address1=document.getElementById("address1").value.trim();
  if(!email || !password || !managerName || !managerPhone || !businessName || !representativeName || !businessNo || !businessType || !businessItem || !address1) return toast("필수 항목을 모두 입력해주세요.");
  if(password.length < 8) return toast("비밀번호는 8자 이상 입력해주세요.");
  const businessNoDigits=businessNo.replace(/\D/g,"");
  if(businessNoDigits.length!==10) return toast("사업자등록번호 10자리를 확인해주세요.");
  const metadata={
    manager_name:managerName,
    manager_phone:managerPhone,
    business_name:businessName,
    representative_name:representativeName,
    business_no:businessNoDigits,
    business_type:businessType,
    business_item:businessItem,
    postal_code:document.getElementById("postalCode").value.trim(),
    address1:address1,
    address2:document.getElementById("address2").value.trim()
  };
  const {error}=await supabase.auth.signUp({email,password,options:{data:metadata}});
  if(error) return toast("회원가입 실패: "+error.message);
  toast("회원가입 완료. 이메일 인증 설정에 따라 확인 메일이 발송될 수 있습니다.");nav("/login");
}
async function logout(){if(supabase)await supabase.auth.signOut();state.session=null;state.profile=null;nav("/products")}
function stepQty(n){const q=document.getElementById("orderQty");q.value=Math.max(0,Number(q.value||0)+n)}
async function placeOrder(productId){
  if(!state.session){toast("로그인 후 주문 가능합니다.");return nav("/login")}
  const qty=Number(document.getElementById("orderQty").value||0);if(qty<1)return toast("수량을 선택해주세요.");
  const p=state.products.find(x=>String(x.id)===String(productId)); if(!p)return;
  if(!supabase)return toast("Supabase 연결 후 실제 주문 저장이 가능합니다.");
  const receiver=prompt("수령인명을 입력해주세요.",state.profile?.manager_name||""); if(!receiver)return;
  const phone=prompt("수령인 연락처를 입력해주세요.",state.profile?.manager_phone||""); if(!phone)return;
  const address=prompt("배송지 주소를 입력해주세요.",state.profile?.address1||""); if(!address)return;
  const {error}=await supabase.rpc("create_order",{
    p_product_id:p.id, p_quantity:qty, p_receiver_name:receiver, p_receiver_phone:phone, p_address1:address
  });
  if(error)return toast("주문 실패: "+error.message);
  toast("주문이 접수되었습니다.");await loadBase();nav("/orders");
}
function filterCat(el,cat){document.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));el.classList.add("active");document.querySelectorAll(".product-card").forEach(c=>c.style.display=(!cat||c.dataset.cat===cat)?"":"none")}
function filterProducts(){const q=(document.getElementById("catalogQ")?.value||"").toLowerCase();document.querySelectorAll(".product-card").forEach(c=>c.style.display=c.dataset.name.includes(q)?"":"none")}
function resetFilter(){const q=document.getElementById("catalogQ");if(q)q.value="";document.querySelectorAll(".product-card").forEach(c=>c.style.display="")}
function searchFromTop(){const q=document.getElementById("topSearch").value;nav("/products");setTimeout(()=>{const e=document.getElementById("catalogQ");if(e){e.value=q;filterProducts()}},100)}
function showPayment(){const sum=state.orders.filter(o=>!["취소","반품"].includes(o.status)).reduce((a,b)=>a+Number(b.total_amount||0),0);alert("현재 주문 합계: "+won(sum))}
function exportProducts(){
  const rows=[["상품코드","상품명","카테고리","공급가","소비자가","과세여부","택배사","배송비"]];
  state.products.forEach(p=>rows.push([p.code,p.name,p.category,p.supply_price,p.retail_price,p.tax_type,p.courier,p.shipping_policy]));
  const csv=rows.map(r=>r.map(x=>`"${String(x??"").replaceAll('"','""')}"`).join(",")).join("\n");
  const blob=new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="농작_상품목록.csv";a.click();
}
function openCsModal(){
  document.getElementById("toast-root").innerHTML=`<div class="modal-backdrop"><div class="modal"><h3>CS 접수</h3><div class="form-grid"><label>주문번호</label><input id="csOrder"><label>구분</label><select id="csType"><option>문의</option><option>취소</option><option>교환</option><option>반품</option></select><label>내용</label><textarea id="csMsg"></textarea></div><div class="auth-actions"><button class="btn btn-light" onclick="document.getElementById('toast-root').innerHTML=''">닫기</button> <button class="btn btn-primary" onclick="submitCs()">접수</button></div></div></div>`;
}
async function submitCs(){
  if(!supabase)return toast("Supabase 연결이 필요합니다.");
  const {error}=await supabase.from("cs_requests").insert({user_id:state.session.user.id,order_no:document.getElementById("csOrder").value,type:document.getElementById("csType").value,message:document.getElementById("csMsg").value,status:"접수"});
  if(error)return toast(error.message);document.getElementById("toast-root").innerHTML="";await loadBase();render();
}
function openProductAdmin(){
  if(!isAdmin()) return toast("관리자만 상품을 등록할 수 있습니다.");
  document.getElementById("toast-root").innerHTML=`<div class="modal-backdrop"><div class="modal"><h3>상품 등록</h3><div class="form-grid">
    <label>상품코드*</label><input id="pCode"><label>상품명*</label><input id="pName"><label>카테고리*</label><input id="pCategory" placeholder="국산 과일, 농산물 등">
    <label>설명</label><textarea id="pDesc"></textarea><label>단위</label><input id="pUnit" value="1박스"><label>공급가*</label><input id="pSupply" type="number" min="0">
    <label>소비자가</label><input id="pRetail" type="number" min="0"><label>과세여부</label><select id="pTax"><option>비과세</option><option>과세</option></select>
    <label>택배사</label><input id="pCourier" value="한진택배"><label>배송비 정책</label><input id="pShipping" value="3,000원"><label>발주마감</label><input id="pCutoff" value="10:00">
    <label>출고지</label><input id="pOrigin"><label>이미지 URL</label><input id="pImage" placeholder="https://..."></div>
    <div class="auth-actions"><button class="btn btn-light" onclick="document.getElementById('toast-root').innerHTML=''">닫기</button> <button class="btn btn-primary" onclick="submitProduct()">등록</button></div></div></div>`;
}
async function submitProduct(){
  if(!supabase||!isAdmin()) return toast("관리자 권한이 필요합니다.");
  const code=document.getElementById("pCode").value.trim(), name=document.getElementById("pName").value.trim(), category=document.getElementById("pCategory").value.trim(), supply=Number(document.getElementById("pSupply").value||0);
  if(!code||!name||!category||supply<0) return toast("상품코드, 상품명, 카테고리, 공급가를 확인해주세요.");
  const row={code,name,category,description:document.getElementById("pDesc").value.trim(),unit:document.getElementById("pUnit").value.trim()||"1박스",supply_price:supply,retail_price:Number(document.getElementById("pRetail").value||0),tax_type:document.getElementById("pTax").value,courier:document.getElementById("pCourier").value.trim()||"한진택배",shipping_policy:document.getElementById("pShipping").value.trim(),cutoff_time:document.getElementById("pCutoff").value.trim(),origin:document.getElementById("pOrigin").value.trim(),image_url:document.getElementById("pImage").value.trim(),is_published:true,sort_order:state.products.length+1};
  const {error}=await supabase.from("products").insert(row); if(error) return toast("상품 등록 실패: "+error.message);
  document.getElementById("toast-root").innerHTML=""; await loadBase(); render(); toast("상품을 등록했습니다.");
}

function render(){
  document.body.classList.toggle("is-admin",isAdmin());
  const r=route();let html;
  if(r==="/login")html=authLogin();
  else if(r==="/signup")html=authSignup();
  else if(r==="/dashboard")html=dashboardPage();
  else if(r==="/products")html=productsPage();
  else if(r.startsWith("/product/"))html=productDetailPage(r.split("/").pop());
  else if(r==="/order-entry")html=orderEntryPage();
  else if(r==="/orders")html=ordersPage();
  else if(r==="/cs")html=csPage();
  else if(r==="/settlement")html=settlementPage();
  else if(r==="/notices")html=noticesPage();
  else if(r==="/profile")html=profilePage();
  else html=productsPage();
  document.getElementById("app").innerHTML=html;
}
window.addEventListener("hashchange",render);
Object.assign(window,{nav,login,signup,logout,stepQty,placeOrder,filterCat,filterProducts,resetFilter,searchFromTop,showPayment,exportProducts,openCsModal,submitCs,openProductAdmin,submitProduct});
init();
})();
