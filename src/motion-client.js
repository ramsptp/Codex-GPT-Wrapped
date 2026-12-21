/* Scroll motion is progressive: pages and values are visible if the browser
   has no observer or the visitor prefers reduced motion. */
let revealObserver = null;
let effectObserver = null;

function reducedMotion() {
  return typeof window !== 'undefined' && (!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || screenshotMode());
}

// #shot=<section id>: the README screenshots. Everything shows at once, no motion.
function screenshotMode() {
  return typeof location !== 'undefined' && /(?:^#|&)shot=/.test(location.hash);
}

function countParts(text) {
  const match = /^(\d[\d,]*)(\.\d+)?(.*)$/.exec(text.replace(/^\$/, ''));
  if (!match) return null;
  const target = Number((match[1] + (match[2] ?? '')).replaceAll(',', ''));
  if (!Number.isFinite(target)) return null;
  return { target, decimals: match[2] ? match[2].length - 1 : 0, commas: match[1].includes(','), suffix: match[3] };
}

function rollNumber(node) {
  const final = node.dataset.countTo;
  const parts = countParts(final);
  if (!parts || reducedMotion() || !parts.target) return;
  const format = value => {
    const displayed = parts.decimals ? value.toFixed(parts.decimals) :
      parts.commas ? Math.round(value).toLocaleString('en-US') : String(Math.round(value));
    return (final.startsWith('$') ? '$' : '') + displayed + parts.suffix;
  };
  let start = null;
  node.textContent = format(0);
  function step(now) {
    if (node.isConnected === false) return;
    start ??= now;
    const progress = Math.min(1, (now - start) / 1250);
    if (reducedMotion() || progress >= 1) {
      node.textContent = final;
      return;
    }
    const ease = 1 - (1 - progress) ** 3;
    node.textContent = format(parts.target * ease);
    window.requestAnimationFrame(step);
  }
  window.requestAnimationFrame(step);
}

function refreshMotion() {
  if (typeof window === 'undefined' || typeof window.IntersectionObserver !== 'function' || reducedMotion()) return;
  revealObserver?.disconnect();
  effectObserver?.disconnect();
  revealObserver = new window.IntersectionObserver(entries => {
    for (const entry of entries) {
      entry.target.classList.toggle('in', entry.isIntersecting);
    }
  }, { rootMargin: '-6% 0px -10% 0px' });
  effectObserver = new window.IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      const target = entry.target;
      if (target.id === 'chai' || target.id === 'footprint') {
        target.classList.toggle('grown', entry.intersectionRatio >= .22);
        continue;
      }
      if (!entry.isIntersecting) continue;
      if (target.dataset.countTo != null) {
        if (!target.classList.contains('counted')) {
          target.classList.add('counted');
          rollNumber(target);
        }
      } else target.classList.add('grown');
      observer.unobserve(target);
    }
  }, { threshold: .22 });

  for (const inner of document.querySelectorAll('.chapter .inner')) {
    if (inner.closest('[hidden]')) continue;
    const items = [];
    for (const child of inner.children) {
      if (child.classList.contains('story-side') || child.classList.contains('story-charts')) {
        items.push(...child.children);
      } else items.push(child);
    }
    for (const [index, item] of items.entries()) {
      if (item.closest('[hidden]')) continue;
      if (!item.classList.contains('reveal')) item.classList.add('reveal', 'delay-' + Math.min(index, 5));
      revealObserver.observe(item);
    }
  }
  for (const item of document.querySelectorAll('[data-count-to], .chart, .rank-list, #footprint, #chai, #limits')) {
    if (item.closest('[hidden]') || item.classList.contains('counted') || (item.classList.contains('grown') && !['chai', 'footprint'].includes(item.id))) continue;
    effectObserver.observe(item);
  }
  document.documentElement.classList.add('motion-enabled');
}
