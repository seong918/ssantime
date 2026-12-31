// 주소나 질문 내용은 분석 이벤트에 넣지 않는다.
(function () {
  'use strict';
  function metric(action, placement, state) {
    try {
      if (typeof window.gtag === 'function') {
        window.gtag('event', action, {placement: placement, state: state});
      }
    } catch (_) {}
  }
  document.querySelectorAll('details[data-method]').forEach(function (el) {
    // 초기 open 상태는 사용자가 선택한 것으로 세지 않는다.
    var opened = el.open;
    el.addEventListener('toggle', function () {
      if (!opened && el.open) metric('mcp_method_open', el.dataset.method, 'open');
      opened = el.open;
    });
  });
  document.querySelectorAll('button[data-copy]').forEach(function (button) {
    var source = document.getElementById(button.dataset.copy);
    var status = button.parentElement.nextElementSibling;
    button.hidden = false;
    button.addEventListener('click', async function () {
      if (button.disabled) return;
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
      status.textContent = '';
      try {
        await navigator.clipboard.writeText(source.textContent);
        status.removeAttribute('data-error');
        status.textContent = '복사했어요.';
        metric('mcp_copy', button.dataset.copy, 'success');
      } catch (_) {
        status.setAttribute('data-error', '');
        status.textContent = '자동 복사가 안 돼요. 위 내용을 직접 선택해서 복사해 주세요.';
        metric('mcp_copy_fallback', button.dataset.copy, 'manual_prompt');
      } finally {
        button.disabled = false;
        button.removeAttribute('aria-busy');
      }
    });
  });
})();
