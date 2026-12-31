// 공통 경로만 계측한다. 기존 구매·쿠폰·공유·저장·알림·그리드 리스너는 그대로 둔다.
(function () {
  'use strict';
  if (window.ssEventsReady || typeof window.gtag !== 'function') return;
  window.ssEventsReady = true;

  function send(name, placement, state, params) {
    try {
      var event = params || {};
      event.placement = placement;
      event.state = state;
      window.gtag('event', name, event);
    } catch (_) {} // 통계 오류가 이동이나 클릭을 방해하지 않는다.
  }
  var detail = document.querySelector('main.deal[data-ga-id]');
  var status = document.querySelector('.ended-banner') ? 'ended' : 'listed';
  var productPath = /^\/deals\/([a-zA-Z0-9_-]{1,64})\.html$/;
  var documents = {
    '/': 'home', '/index.html': 'home', '/agents.md': 'agents_guide',
    '/mcp/': 'mcp', '/mcp/index.html': 'mcp', '/mcp/ssantime-mcp.zip': 'mcp_download',
    '/agents/deals.json': 'agents_json', '/agents/deals.txt': 'agents_text',
    '/guide.html': 'guide', '/landing.html': 'landing', '/editorial-policy.html': 'editorial',
    '/privacy.html': 'privacy', '/account-delete.html': 'account_delete',
    '/app-coupons.html': 'coupon_guide', '/aliexpress-coupons.html': 'coupon_guide',
    '/coupon-troubleshooting.html': 'coupon_guide', '/chrome-extension.html': 'coupon_guide'
  };
  function destination(path) {
    if (documents[path]) return documents[path];
    var match = /^\/(k|category|blog|ai|agents|research|coupons)(?:\/|$)/.exec(path);
    return match ? match[1] : 'other';
  }
  function place(a) {
    if (a.closest('.price-guides')) return 'price_guides';
    if (a.closest('.guide-previous')) return 'previous_price';
    if (a.closest('.guide-offers')) return 'price_guide';
    if (a.closest('#price-records')) return 'price_records';
    if (a.closest('.hub-c-name')) return 'hub_history';
    if (a.closest('.blog-live')) return 'blog_live';
    if (a.closest('.cmp-table')) return 'blog_compare';
    if (a.closest('.blog-article,.post-body')) return 'blog_article';
    if (a.closest('#related-grid')) return 'related';
    if (a.closest('#deal-grid')) return 'deal_grid';
    if (a.closest('.agents')) return 'agents';
    if (a.closest('#items')) return 'ai_list';
    if (a.matches('.ai-link')) return 'home_ai';
    if (a.matches('.back-link')) return 'back';
    if (a.matches('.post-card-link')) return 'blog_card';
    if (a.matches('.blog-site-cta-link')) return 'blog_cta';
    if (a.matches('.lp-cta--final')) return 'landing_footer';
    if (a.matches('.lp-cta,.lp-nav-deals')) return 'landing';
    if (a.matches('.nf-cta')) return 'not_found';
    if (a.matches('.cat-card,.cat-nav-link,[data-cat-chip]')) return 'category_nav';
    if (a.closest('footer,.foot-nav,.site-foot')) return 'footer';
    if (a.closest('header,.crumbs')) return 'header';
    if (a.matches('.more-deals')) return 'detail_more';
    if (a.matches('.chip')) return 'hub_chip';
    return 'body';
  }
  function product(a, id, list) {
    var li = a.closest('li,tr');
    var item = {item_id:id, item_list_id:list};
    if (li) item.index = Array.prototype.indexOf.call(li.parentNode.children, li);
    return {item_list_id:list, items:[item]};
  }
  function link(ev) {
    var a = ev.target.closest && ev.target.closest('a[href]');
    if (!a || (ev.type === 'auxclick' && ev.button !== 1)) return;
    var middle = ev.type === 'auxclick';
    // 같은 창 이동, 단축키로 새 탭 열기, 휠 클릭은 각각 한 번만 기록한다.
    if (ev.defaultPrevented && !a.matches('.back-link')) return;
    var where = place(a);
    if (a.matches('.buy-btn,.naver-link,.coupon-link')) {
      if (middle && detail) {
        var type = a.matches('.buy-btn') ? 'buy_click' : a.matches('.naver-link') ? 'naver_click' : 'coupon_click';
        var payload = {deal_id:detail.getAttribute('data-ga-id')};
        // 집계에 필요한 제휴 단축 경로만 보존한다. 검색 문자열이나 토큰은 넣지 않는다.
        var url = a.origin + a.pathname;
        if (/^https:\/\/(?:link\.coupang\.com\/a\/|bitl\.bz\/api@)[\w-]+$/.test(url)) {
          payload.link_url = url;
        }
        send(type, 'middle_click', status, payload);
      }
      return;
    }
    if (a.matches('[onclick],.app-nudge-cta,#open-agent,#no-results-keyword')) return;
    if (a.hostname === 'play.google.com') {
      send('app_store_click', a.id === 'alert' ? 'ai_empty' : where, 'android');
      return;
    }
    if (a.hostname === 'chatgpt.com' && a.closest('#preview')) {
      send('ai_help_click','preview','chatgpt');
      return;
    }
    if (a.protocol === 'mailto:') {
      send('contact_click',destination(location.pathname),'email');
      return;
    }
    if (a.origin !== location.origin) {
      if (a.protocol === 'https:' && a.closest('.blog-article,.post-source-list')) {
        send('source_click','blog_article','external');
      }
      return;
    }
    var path = a.pathname;
    var match = productPath.exec(path);
    if (path === location.pathname && a.hash) {
      send('section_click', a.hash === '#deal-guide' ? 'deal_guide' : where,
        a.id === 'summary' ? 'ai_results' : 'anchor');
      return;
    }
    if (match) {
      if (where === 'ai_list') {
        // 일반 클릭은 최신 목록 대조 후 shopping.js가 전송한다.
        if (middle || !a.matches('.product')) {
          var mode = middle ? 'middle' : 'static';
          send('ai_deal_click',where,mode,{deal_id:match[1]});
          send('select_item',where,mode,product(a,match[1],where));
        }
        return;
      }
      if (!middle && a.matches('.card-link') && (where === 'deal_grid' || where === 'related')) return;
      send('select_item',where,middle?'middle':'link',product(a,match[1],where));
      return;
    }
    var target = destination(path);
    // 쿠폰 스크립트가 있는 페이지에서는 기존 이벤트만 유지한다.
    if ((target === 'coupons' || target === 'coupon_guide') && !middle &&
        document.querySelector('script[src^="/coupons/coupon.js"]')) return;
    send('site_nav',where,target);
  }
  document.addEventListener('click', link);
  document.addEventListener('auxclick', link);
  document.addEventListener('click', function (ev) {
    var b = ev.target.closest && ev.target.closest('button');
    if (!b) return;
    if (b.id === 'search-clear' || b.id === 'no-results-reset' || b.id === 'to-top') {
      send('list_control',b.id,'click');
    }
  });
  document.addEventListener('toggle', function (ev) {
    var el = ev.target;
    if (el.open && /^(price-records|packs|preview)$/.test(el.id)) send('section_open',el.id,'open');
    else if (el.open && el.matches('.hub-more-rows')) send('section_open','hub_history','open');
    else if (el.open && el.matches('body.agents details')) send('section_open','agents','open');
  }, true);

  // 보이는 상세와 구매 버튼 노출은 page_view, view_item, buy_click과 별개다.
  var visible = false;
  var seen = Object.create(null);
  var watch = '.guide-offers a,#price-records li a,.hub-c-name a,.blog-live a,.blog-article a[href*="/deals/"],body.agents li a,#related-grid .card-link,#items a.product';
  var observer;
  function observe() {
    if (document.hidden) return;
    if (detail && !visible) {
      visible = true;
      send('deal_visible','detail',status);
    }
    if (!window.IntersectionObserver) return;
    if (!observer) observer = new IntersectionObserver(function (entries) {
      if (document.hidden) return;
      var groups = {};
      entries.forEach(function (entry) {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.5) return;
        var a = entry.target;
        if (!a.isConnected) return;
        observer.unobserve(a);
        if (a.matches('.buy-btn')) {
          if (!seen.buy) send('buy_button_view','detail',status);
          seen.buy = true;
          return;
        }
        var m = productPath.exec(a.pathname);
        if (!m || a.origin !== location.origin) return;
        var list = place(a), key = list + ':' + m[1];
        if (seen[key]) return;
        seen[key] = true;
        (groups[list] || (groups[list] = [])).push(product(a,m[1],list).items[0]);
      });
      Object.keys(groups).forEach(function (list) {
        send('view_item_list',list,'visible',{item_list_id:list,items:groups[list]});
      });
    }, {threshold:0.5});
    var btn = detail && detail.querySelector('.buy-btn');
    if (btn && !seen.buy) observer.observe(btn);
    Array.prototype.forEach.call(document.querySelectorAll(watch), function (a) { observer.observe(a); });
  }
  observe();
  document.addEventListener('visibilitychange', function () {
    if (observer) observer.disconnect();
    observe();
  });
  var related = document.getElementById('related-grid') || document.getElementById('items');
  if (related && window.MutationObserver) {
    new MutationObserver(observe).observe(related,{childList:true});
  }
})();
