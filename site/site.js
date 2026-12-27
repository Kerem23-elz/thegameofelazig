(function () {
  var $ = function (s, r) { return (r || document).querySelector(s) }
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)) }

  // header
  var hd = $('.hd')
  var onScroll = function () { hd.classList.toggle('solid', window.scrollY > 30) }
  onScroll(); addEventListener('scroll', onScroll, { passive: true })
  var burger = $('.burger')
  if (burger) burger.addEventListener('click', function () {
    var o = hd.classList.toggle('open'); burger.setAttribute('aria-expanded', o)
  })
  $$('.nav a').forEach(function (a) { a.addEventListener('click', function () { hd.classList.remove('open') }) })

  // reveal
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) } }) }, { threshold: 0.12 })
    $$('.rv').forEach(function (n) { io.observe(n) })
  } else $$('.rv').forEach(function (n) { n.classList.add('in') })

  // hero film: muted loop background + full film with sound in a dialog
  var bg = $('#bgfilm'), dlg = $('#film'), fv = dlg && $('video', dlg)
  var open = $$('[data-film]')
  open.forEach(function (b) {
    b.addEventListener('click', function () {
      if (!dlg) return
      if (bg) bg.pause()
      dlg.showModal(); fv.currentTime = 0; fv.muted = false
      var p = fv.play(); if (p && p.catch) p.catch(function () { fv.muted = true; fv.play() })
    })
  })
  if (dlg) {
    var close = function () { fv.pause(); if (dlg.open) dlg.close(); if (bg) bg.play().catch(function () {}) }
    $('.round', dlg).addEventListener('click', close)
    dlg.addEventListener('click', function (e) { if (e.target === dlg) close() })
    dlg.addEventListener('close', function () { fv.pause(); if (bg) bg.play().catch(function () {}) })
  }
  var pp = $('#bgpp')
  if (pp && bg) pp.addEventListener('click', function () {
    var use = $('use', pp)
    if (bg.paused) { bg.play(); use.setAttribute('href', '/site/icons.svg#pause') } else { bg.pause(); use.setAttribute('href', '/site/icons.svg#play') }
  })

  // download tabs
  var tabs = $$('.tabs button')
  if (tabs.length) {
    var pick = function (id) {
      tabs.forEach(function (t) { t.classList.toggle('on', t.dataset.t === id) })
      $$('.pane').forEach(function (p) { p.classList.toggle('on', p.id === 'p-' + id) })
      history.replaceState(null, '', '#' + id)
    }
    tabs.forEach(function (t) { t.addEventListener('click', function () { pick(t.dataset.t) }) })
    var h = location.hash.slice(1)
    var ua = navigator.userAgent
    pick(['android', 'ios', 'pc'].indexOf(h) > -1 ? h : /iPhone|iPad|iPod/.test(ua) ? 'ios' : /Android/.test(ua) ? 'android' : 'pc')
  }
  var deferred, ib = $('#installBtn')
  addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; if (ib) ib.hidden = false })
  if (ib) ib.addEventListener('click', function () { if (!deferred) return; deferred.prompt(); deferred.userChoice.then(function () { deferred = null; ib.hidden = true }) })

  // gallery
  var figs = $$('.gal figure')
  if (figs.length) {
    $$('.filters button').forEach(function (b) {
      b.addEventListener('click', function () {
        $$('.filters button').forEach(function (x) { x.classList.toggle('on', x === b) })
        figs.forEach(function (f) { f.classList.toggle('hide', b.dataset.f !== 'all' && f.dataset.c.indexOf(b.dataset.f) < 0) })
      })
    })
    var lb = $('.lb'), li = $('img', lb), lc = $('.cap', lb), idx = 0
    var vis = function () { return figs.filter(function (f) { return !f.classList.contains('hide') }) }
    var show = function (i) {
      var v = vis(); idx = (i + v.length) % v.length
      var f = v[idx]; li.src = f.querySelector('img').dataset.full || f.querySelector('img').src
      lc.innerHTML = '<b>' + f.querySelector('b').textContent + '</b>' + f.querySelector('span').textContent
      lb.classList.add('on')
    }
    figs.forEach(function (f) { f.addEventListener('click', function () { show(vis().indexOf(f)) }) })
    $('.x', lb).addEventListener('click', function () { lb.classList.remove('on') })
    $('.p', lb).addEventListener('click', function () { show(idx - 1) })
    $('.n', lb).addEventListener('click', function () { show(idx + 1) })
    lb.addEventListener('click', function (e) { if (e.target === lb) lb.classList.remove('on') })
    addEventListener('keydown', function (e) {
      if (!lb.classList.contains('on')) return
      if (e.key === 'Escape') lb.classList.remove('on')
      if (e.key === 'ArrowLeft') show(idx - 1)
      if (e.key === 'ArrowRight') show(idx + 1)
    })
  }

  // toc scroll spy
  var toc = $$('.toc a')
  if (toc.length && 'IntersectionObserver' in window) {
    var secs = toc.map(function (a) { return $(a.getAttribute('href')) })
    var spy = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) toc.forEach(function (a) { a.classList.toggle('on', a.getAttribute('href') === '#' + e.target.id) }) })
    }, { rootMargin: '-35% 0px -60% 0px' })
    secs.forEach(function (s) { if (s) spy.observe(s) })
  }
})()
