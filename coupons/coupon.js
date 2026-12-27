(() => {
  'use strict';
  const q=(s,r=document)=>r.querySelector(s);
  const all=(s,r=document)=>Array.from(r.querySelectorAll(s));
  const list=q('#cp-grid'), detail=q('[data-promo-store]'), page=document.body.dataset.couponPage;
  const app=/SsantimeApp\//.test(navigator.userAgent);
  const surface=app?'android_webview':'web';
  const place=list?'hub':detail?'detail':page?'guide':'listing';
  const own=(obj,key)=>Object.prototype.hasOwnProperty.call(obj,key);
  const storeNames={naver:'네이버',ali:'알리익스프레스',iherb:'아이허브',gmarket:'G마켓'};
  const kinds={code:'할인코드',issue:'발급 쿠폰',card:'카드 할인'};
  const routes={'app-coupons.html':'mobile','chrome-extension.html':'chrome','aliexpress-coupons.html':'ali','coupon-troubleshooting.html':'troubleshooting'};
  const entry=new URLSearchParams(location.search);
  let store=own(storeNames,entry.get('store'))?entry.get('store'):'', kind='', query='', offers=[], expanded=false;
  let expiryTimer,searchTimer, loading=false, failed=false, lastRead=0, latestTime=0;
  const evt=(name,props={})=>{
    // Never include codes, URLs, typed strings, customer identifiers or cart contents.
    const state=props.coupon_reason||props.coupon_state||props.coupon_guide||props.coupon_origin||
      props.coupon_store||props.coupon_type||(name==='search'?(props.coupon_count?'found':'empty'):'');
    try{if(typeof window.gtag==='function')window.gtag('event','coupon_'+name,
      {placement:place,state,coupon_surface:surface,coupon_location:place,...props});}catch{}
  };
  const attrs=o=>({coupon_store:o.store,coupon_type:o.kind});
  const make=(tag,cls,label)=>{
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(label!==undefined)el.textContent=label;
    return el;
  };
  function time(){return Math.max(Date.now(),latestTime);}
  function live(o){
    if(!o||!own(storeNames,o.store)||!own(kinds,o.kind))return false;
    if(o.kind==='code'&&!/^[A-Za-z0-9_-]{3,40}$/.test(o.code||''))return false;
    const checked=Date.parse(o.checked),now=time();
    return checked<=now&&now<Math.min(Date.parse(o.expires),Date.parse(o.until),checked+4*60*60*1000);
  }
  async function source(){
    const r=await fetch('/coupons/offers.json',{cache:'no-store',credentials:'omit',signal:typeof AbortSignal!=='undefined'&&AbortSignal.timeout?AbortSignal.timeout(6500):undefined});
    if(!r.ok)throw Error('unavailable');
    const server=Date.parse(r.headers.get('Date'));
    if(Number.isFinite(server))latestTime=Math.max(latestTime,server);
    const body=await r.json();
    if(!Array.isArray(body))throw Error('invalid feed');
    return body.filter(live);
  }
  function announce(message){
    let status=q('#cp-toast');
    if(!status){status=make('div');status.id='cp-toast';status.setAttribute('role','status');document.body.append(status);}
    status.hidden=false;status.textContent=message;
    clearTimeout(status.closeTimer);
    status.closeTimer=setTimeout(()=>status.hidden=true,2600);
  }
  function manual(btn,o){
    const box=btn.closest('.cp-ticket');
    const field=make('input','cp-manual');
    field.readOnly=true;field.value=o.code;field.setAttribute('aria-label','직접 복사할 코드');
    box.querySelector('.cp-manual')?.remove();
    box.append(field);field.focus();field.select();
    announce('선택된 코드를 직접 복사해 주세요.');
    evt('copy_error',{...attrs(o),coupon_reason:'clipboard'});
  }
  async function take(o,btn){
    if(btn.disabled)return;
    btn.disabled=true;
    const copying=o.kind==='code';
    evt(copying?'copy_request':'source_request',attrs(o));
    try{
      const fresh=await source();
      const current=fresh.find(p=>p.id===o.id&&p.kind===o.kind&&p.store===o.store&&p.source===o.source&&p.code===o.code&&p.rule===o.rule&&p.amount===o.amount&&p.detail===o.detail);
      if(!current||!live(o)){
        offers=fresh;draw();announce('행사 정보가 바뀌었어요. 조건을 다시 확인하세요.');
        evt('blocked',{...attrs(o),coupon_reason:'changed'});return;
      }
      if(!copying){
        const url=new URL(o.source);
        if(url.protocol!=='https:')throw Error('source');
        evt('source_click',attrs(o));location.assign(url.href);return;
      }
      try{await navigator.clipboard.writeText(o.code);}
      catch{manual(btn,o);return;}
      evt('copy_success',attrs(o));announce('코드를 복사했어요. 결제창에 붙여 넣으세요.');
    }catch{
      evt('blocked',{...attrs(o),coupon_reason:'recheck'});
      announce('최신 정보를 확인할 수 없어요. 잠시 후 다시 시도하세요.');
      failed=true;offers=[];draw();
    }finally{btn.disabled=false;}
  }
  const dt=(iso,opts)=>new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',...opts}).format(new Date(iso));
  function ticket(o,compact=false){
    const box=make('article','cp-ticket'+(compact?' cp-mini':''));
    const top=make('div','cp-line');
    top.append(make('b','',o.name),make('span','cp-kind',kinds[o.kind]));
    const end=o.fixed_end?dt(Date.parse(o.until)-1,{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})+'까지':'종료일 미정';
    top.append(make('small','',end));
    const more=make('details');
    more.append(make('summary','','사용 조건'),make('p','',o.detail));
    const src=make('a','cp-src','판매처 행사 원문 ↗');
    src.href=o.source;src.rel='noopener nofollow';src.target='_blank';
    src.addEventListener('click',e=>{if(!live(o)){e.preventDefault();draw();return;}evt('reference_click',attrs(o));});
    more.append(src);
    more.ontoggle=()=>{if(more.open)evt('terms_view',attrs(o));};
    const btn=make('button','cp-action');
    if(o.kind==='code')btn.append(make('code','',o.code),make('b','','코드 복사'));
    else btn.append(make('b','',o.kind==='issue'?'판매처에서 쿠폰 받기 ↗':'카드 행사 확인 ↗'));
    btn.onclick=()=>take(o,btn);
    const foot=make('div','cp-foot');
    foot.append(more,make('small','',dt(o.checked,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'})+' 행사 확인'));
    box.append(top,make('h2','',o.amount),make('p','',o.rule),btn,foot);
    return box;
  }
  function filters(id,values,chosen,onChange){
    const row=q(id);
    const before=row.scrollLeft;
    row.replaceChildren();
    for(const [key,label] of [['','전체'],...values]){
      const b=make('button','',label);
      b.setAttribute('aria-pressed',String(key===chosen));
      b.onclick=()=>onChange(key);row.append(b);
    }
    row.scrollLeft=before;
  }
  const norm=s=>s.toLowerCase().replace(/\s+/g,'');
  let searchCount=null;
  function flushSearch(){
    if(searchCount===null)return;
    clearTimeout(searchTimer);
    evt('search',{coupon_count:searchCount});
    searchCount=null;
  }
  function renderList(){
    const visible=offers.filter(o=>(!store||o.store===store)&&(!kind||o.kind===kind)&&
      norm([o.name,o.amount,o.rule,o.code].join(' ')).includes(norm(query)));
    const stores=Object.entries(storeNames).filter(([k])=>store===k||offers.some(o=>o.store===k));
    q('.cp-controls').hidden=false;
    filters('#cp-stores',stores,store,k=>{store=k;evt('filter',{coupon_store:k||'all'});renderList();});
    filters('#cp-kinds',Object.entries(kinds),kind,k=>{kind=k;evt('filter',{coupon_type:k||'all'});renderList();});
    q('#cp-summary').textContent=`혜택 ${visible.length}개`;
    list.replaceChildren(...visible.map(o=>ticket(o)));
    if(!visible.length){
      const msg=failed?'행사 정보를 불러오지 못했어요.':offers.length?'조건에 맞는 혜택이 없어요.':'현재 확인된 쿠폰이 없어요.';
      const box=make('div','cp-none');box.append(make('p','',msg));
      const btn=make('button','',failed||!offers.length?'다시 확인':'검색과 필터 초기화');
      btn.onclick=()=>{
        flushSearch();
        evt(failed||!offers.length?'reload':'reset',{coupon_state:failed?'failed':offers.length?'filter':'empty'});
        store=kind=query=q('#cp-search').value='';refresh();
      };
      box.append(btn);list.append(box);
    }
    return visible.length;
  }
  const impressions=new Set();
  function showDetail(){
    const guide=q('.guide-block .guide-body')?.textContent.toUpperCase()||'';
    const entries=offers.filter(o=>o.store===detail.dataset.promoStore&&(!o.code||!guide.includes(o.code.toUpperCase())));
    detail.replaceChildren();detail.hidden=!entries.length;
    if(!entries.length)return;
    detail.append(make('h2','',entries[0].name+' 쿠폰 '+entries.length+'개'),make('p','','판매처 행사예요. 이 상품에는 적용되지 않거나 딜 가격에 이미 반영됐을 수 있어요.'));
    detail.append(...entries.slice(0,expanded?entries.length:2).map(o=>ticket(o,true)));
    if(entries.length>2){
      const b=make('button','cp-expand',expanded?'접기':`쿠폰 ${entries.length-2}개 더 보기`);
      b.onclick=()=>{expanded=!expanded;evt('expand',{coupon_state:expanded?'open':'closed'});showDetail();};
      detail.append(b);
    }
    const a=make('a','cp-src','쇼핑몰 쿠폰 모음 ›');a.href='/coupons/?store='+entries[0].store;a.dataset.couponLink='detail';detail.append(a);
    if(!impressions.size){
      const observer=new IntersectionObserver(es=>{
        if(!detail.hidden&&es.some(e=>e.isIntersecting)&&!impressions.size){
          impressions.add('view');evt('detail_view',{coupon_store:entries[0].store,coupon_count:entries.length});observer.disconnect();
        }
      });observer.observe(detail);
    }
  }
  function badges(){
    for(const card of all('[data-promo-card]:not([data-promo-card=""])')){
      const shop=card.dataset.promoCard,found=offers.find(o=>o.store===shop);
      const old=q('.cp-badge',card);
      if(!found){old?.remove();continue;}
      if(old)continue;
      const a=make('a','cp-badge',found.name+' 쿠폰 ›');
      a.href='/coupons/?store='+shop;a.dataset.couponLink='card';card.append(a);
    }
  }
  function draw(){
    offers=offers.filter(live);
    if(list)renderList();if(detail)showDetail();badges();
    clearTimeout(expiryTimer);
    if(offers.length)expiryTimer=setTimeout(()=>{draw();refresh();},Math.max(50,Math.min(...offers.map(o=>Date.parse(o.expires)))-time()+20));
  }
  let lastState='';
  async function refresh(){
    if(loading)return;loading=true;
    try{offers=await source();failed=false;}
    catch{failed=true;offers=[];}
    finally{loading=false;lastRead=Date.now();draw();}
    const state=failed?'failed':offers.length?'ready':'empty';
    if(list&&lastState!==state){lastState=state;evt('feed',{coupon_state:state,coupon_count:offers.length});}
  }
  document.addEventListener('click',e=>{
    const a=e.target.closest('a[href]');if(!a)return;
    if(a.origin!==location.origin||(a.hash&&a.pathname===location.pathname))return;
    if(a.dataset.couponLink||a.pathname==='/coupons/')evt('open',{coupon_origin:a.dataset.couponLink||'guide'});
    const guide=routes[a.pathname.slice(1)];
    if(guide)evt('guide_click',{coupon_guide:guide});
  });
  if(app&&/SsantimeApp\/(?:1\.(?:[7-9]|[1-9]\d+)|[2-9]\d*\.)/.test(navigator.userAgent))q('.coupon-hub-link')?.remove();
  if(page&&routes[page]){evt('guide_view',{coupon_guide:routes[page]});return;}
  if(list){
    evt('hub_view',{coupon_origin:app&&entry.get('from')==='tab'?'tab':entry.get('from')==='extension'?'extension':'link'});
    q('#cp-search').oninput=e=>{
      query=e.target.value;
      if(!query.trim())flushSearch();
      const count=renderList();clearTimeout(searchTimer);
      if(query.trim()){searchCount=count;searchTimer=setTimeout(flushSearch,600);}
    };
    document.addEventListener('visibilitychange',()=>{if(document.hidden)flushSearch();});
  }
  if(!list&&!detail&&!q('.deal-grid')&&!q('[data-promo-card]'))return;
  refresh();
  const grid=q('#deal-grid');
  if(grid)new MutationObserver(badges).observe(grid,{childList:true});
  function check(){if(document.hidden)return;if(Date.now()-lastRead>=59000)refresh();else if(offers.some(o=>!live(o)))draw();}
  document.addEventListener('visibilitychange',check);
  window.addEventListener('pageshow',check);
  setInterval(check,60000);
})();
