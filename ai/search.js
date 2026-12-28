// 검색 화면과 브라우저 AI 도구가 공유하는 읽기 전용 검색. 외부 판매처에는 요청하지 않는다.
(function () {
  'use strict';
  const expired = '목록 갱신이 늦어지고 있어요. 잠시 후 다시 확인해 주세요.';
  const categories = ['전자', '식품', '생활', '패션', '기타'];
  const fields = {
    query: {type: 'string', maxLength: 100, description: '상품명·판매처 키워드, 공백으로 구분'},
    category: {type: 'string', enum: categories},
    max_krw: {type: 'integer', minimum: 1, description: '배송비를 포함한 예산. 배송비 미확인 제외'},
    free_shipping: {type: 'boolean'},
    exclude_conditions: {type: 'boolean', description: '쿠폰·카드 등 할인 조건이 감지된 상품 제외'},
    size: {type: 'string', description: '식품 낱개 규격. 예를 들어 500ml 또는 120g'},
    min_count: {type: 'integer', minimum: 1, description: '식품 묶음 최소 수량'},
    sort: {type: 'string', enum: ['recent', 'price', 'each'], description: 'each는 같은 size를 지정할 때만 사용'},
    limit: {type: 'integer', minimum: 1, maximum: 10}
  };
  function valid(catalog, now) {
    const start = Date.parse(catalog.generated_at), end = Date.parse(catalog.refresh_by);
    if (catalog.version !== 1 || !Array.isArray(catalog.deals) ||
        !(start <= now + 300000 && now < end && end - start <= 9000000)) throw Error(expired);
  }
  async function load() {
    const response = await fetch('/agents/deals.json', {cache: 'no-store', credentials: 'omit'});
    if (!response.ok) throw Error('상품 목록을 불러오지 못했어요.');
    const data = await response.json();
    valid(data, Date.now());
    return data;
  }
  function normalize(s) {
    return s.normalize('NFKC').toLowerCase()
      .replace(/\bkf[\s‐‑-]+(80|94|99)(?!\d)/g, 'kf$1')
      .replace(/(kf(?:80|94|99)),/g, '$1 ')
      .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
      .replace(/(\d)\s+(?=ml|kg|gb|tb|mah|g|l|개|팩|병|캔|매|인치)/g, '$1');
  }
  function clean(s) {
    // 'KF94 100매'의 두 숫자를 이어 붙이지 않는다.
    return normalize(s).replace(/\s+/g, (gap, i, text) => /\d/.test(text[i - 1]) && /\d/.test(text[i + gap.length]) ? ' ' : '');
  }
  function filter(catalog, options, now = Date.now()) {
    valid(catalog, now);
    for (const [key, val] of Object.entries(options)) {
      const f = Object.hasOwn(fields, key) && fields[key];
      if (!f || (f.type === 'integer' ? !Number.isSafeInteger(val) : typeof val !== f.type) ||
          val < f.minimum || val > f.maximum || val.length > f.maxLength ||
          (f.enum && !f.enum.includes(val))) throw Error('검색 조건을 확인해 주세요.');
    }
    const size = clean(options.size || '');
    if (options.sort === 'each' && !size) throw Error('낱개 가격을 비교할 규격을 선택해 주세요.');
    const words = normalize(options.query || '').trim().split(/\s+/);
    const typeSearch = words.some(w => /^(?:노트북|게이밍모니터|모니터|laptop|notebook|monitor)$/.test(w))
      && !/받침|거치|필름|케이스|조명|파우치|스탠드|쿨러|모니터암|가방|충전기|어댑터|스크린바|스피커|쿨링패드|백팩|슬리브|키스킨|케이블|배터리|메모리|도킹|모니터 암|(?:^| )램(?: |$)|포터블|액정 보호/.test(words.join(' '));
    const matches = catalog.deals.filter(d => {
      if (typeSearch && d.accessory) return false;
      if (!(Date.parse(d.listed_until) > now) || Date.parse(d.collected_at) > now + 300000) return false;
      if (options.category && d.category !== options.category) return false;
      if (options.max_krw && (!Number.isInteger(d.shipping_fee_krw) || d.price_krw > options.max_krw)) return false;
      if (options.free_shipping && d.shipping_fee_krw !== 0) return false;
      if (options.exclude_conditions && d.conditions.length) return false;
      if (size && d.pack?.size !== size) return false;
      if (options.min_count && !(d.pack?.count >= options.min_count)) return false;
      const text = [d.title, d.mall, d.category, d.pack?.size || '', ...(d.search_terms || [])].map(clean).join(' ');
      return words.every(word => {
        // 숫자 일부가 다른 규격에 매칭되는 것을 막는다. 예를 들어 100매와 1100매, KF94와 KF940.
        if (!word) return true;
        // 27M2N5800과 27M2N5800A 등 접미사가 다른 모델을 섞지 않는다.
        if (d.model && /[a-z]/.test(word) && (word.match(/\d/g) || []).length >= 3 &&
            (d.model.toLowerCase().includes(word) || word.includes(d.model.toLowerCase()))) {
          return word === d.model.toLowerCase();
        }
        for (let i = text.indexOf(word); i >= 0; i = text.indexOf(word, i + 1)) {
          if (/^\d/.test(word) && /[\d.]/.test(text[i - 1])) continue;
          if (/\d$/.test(word) && /\d/.test(text[i + word.length])) continue;
          return true;
        }
        return false;
      });
    });
    if (options.sort === 'price') matches.sort((a, b) => a.price_krw - b.price_krw);
    if (options.sort === 'each') matches.sort((a, b) => a.price_krw / a.pack.count - b.price_krw / b.pack.count);
    return matches;
  }

  // 지원 브라우저에서만 사용자에게 열려 있는 페이지의 두 조회 기능을 제공한다.
  // 도구를 호출할 때마다 최신 파일을 다시 읽는다. DOM, 검색 입력, 로그인 상태는 읽지 않는다.
  function tools(read = load) {
    const register = (name, description, properties, required, select) => ({
      name, description,
      annotations: {readOnlyHint: true, untrustedContentHint: true},
      inputSchema: {type: 'object', properties, required, additionalProperties: false},
      async execute(args = {}) {
        // 고정된 도구 이름과 성공 여부만 남긴다. 인수·상품·대화 내용은 전송하지 않는다.
        let data, matches;
        try {
          data = await read();
          matches = select(data, args);
        } finally {
          try {
            if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
              window.gtag('event', 'ai_tool_use', {placement: name,
                state: !matches ? 'error' : matches.length ? 'found' : 'empty'});
            }
          } catch {}
        }
        return JSON.stringify({
          generated_at: data.generated_at, refresh_by: data.refresh_by,
          notice: data.notice, instructions: data.instructions, total: matches.length,
          deals: matches.slice(0, args.limit || 3)
        });
      }
    });
    return [
      register('search_deals', '싼타임 제휴 상품 찾기. 수집가와 조건을 비교하고 사용자에게 상세 url을 제시합니다. 주문·결제 기능은 없습니다.',
        fields, [], filter),
      register('get_deal', '현재 싼타임 제휴 상품을 id로 재확인합니다. 결과가 비면 추천하지 마세요.',
        {id: {type: 'string', pattern: '^[a-zA-Z0-9_-]{1,64}$'}}, ['id'],
        (data, args) => filter(data, {}).filter(d => d.id === args.id))
    ];
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {filter, tools};
    return;
  }
  window.ssantimeShopping = {load, filter};
  const context = document.modelContext || navigator.modelContext;
  if (context && typeof context.registerTool === 'function') {
    for (const tool of tools()) context.registerTool(tool);
  }
})();
