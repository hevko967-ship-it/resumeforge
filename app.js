(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var KEY = 'resumeforge.history.v1';
  var current = null;
  var tab = 'overview';
  var mock = { i: 0, results: [], last: null };

  var EXAMPLE_JOB = 'Senior Frontend Engineer\n\n' +
    'We are looking for a Senior Frontend Engineer to build fast, accessible web applications with React and TypeScript.\n\n' +
    'Responsibilities\n' +
    '- Design and build user interfaces with React, TypeScript and modern CSS\n' +
    '- Collaborate with designers and product managers using Agile and Scrum\n' +
    '- Write unit tests with Jest and Cypress and maintain CI/CD pipelines\n' +
    '- Consume REST and GraphQL APIs and improve web performance\n' +
    '- Mentor junior engineers and lead code reviews\n\n' +
    'Requirements\n' +
    '- 5+ years of experience with JavaScript, TypeScript and React\n' +
    '- Experience with AWS, Docker and Git\n' +
    '- Strong communication and problem solving skills\n' +
    '- Experience with accessibility and performance optimization is a plus';

  var EXAMPLE_RESUME = 'Alex Morgan\n' +
    'alex.morgan@example.com | +1 555 123 4567 | linkedin.com/in/alexmorgan\n\n' +
    'Summary\n' +
    'Frontend developer with 6 years of experience building web applications.\n\n' +
    'Experience\n' +
    'Frontend Developer, Acme Corp (2020 - Present)\n' +
    '- Responsible for building the customer dashboard using React and JavaScript\n' +
    '- Worked on improving page speed for the main website\n' +
    '- Helped the design team with new UI components\n' +
    '- Led migration of 40 legacy pages to React, cutting load time by 35%\n' +
    '- Wrote unit tests with Jest for the checkout flow\n\n' +
    'Web Developer, Brightly (2017 - 2020)\n' +
    '- Built responsive landing pages with HTML and CSS for 15 clients\n' +
    '- Assisted with deployments using Git and Jenkins\n' +
    '- Participated in Agile sprint planning\n\n' +
    'Education\n' +
    'B.Sc. Computer Science, State University\n\n' +
    'Skills\n' +
    'JavaScript, React, HTML, CSS, Git, Jest, Jenkins';

  // ---------- tiny DOM helper ----------
  function h(tag, attrs, kids) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'class') e.className = attrs[k];
      else if (k === 'text') e.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) {
      if (c == null) return;
      e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return e;
  }

  function toast(msg) {
    var t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast.h);
    toast.h = setTimeout(function () { t.classList.remove('show'); }, 1700);
  }

  function copy(text, ok) {
    var done = function () { toast(ok || 'Copied'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text); done(); });
    } else { fallbackCopy(text); done(); }
  }
  function fallbackCopy(text) {
    var ta = h('textarea', { style: 'position:fixed;opacity:0' });
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch (e) { /* ignore */ }
    ta.remove();
  }

  function wc(s) { return (s.match(/\S+/g) || []).length; }
  function updateCounts() {
    $('resumeCount').textContent = wc($('resume').value) + ' words';
    $('jobCount').textContent = wc($('job').value) + ' words';
  }
  function scoreColor(n) { return n >= 75 ? 'var(--good)' : n >= 50 ? 'var(--warn)' : 'var(--bad)'; }

  // ---------- history ----------
  function loadHist() { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } }
  function saveHist(list) { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch (e) { /* storage full */ } }
  function pushHist(A) {
    var list = loadHist();
    list.unshift(A);
    saveHist(list.slice(0, 8));
  }
  function renderHist() {
    var box = $('historyList');
    box.innerHTML = '';
    var list = loadHist();
    if (!list.length) { box.appendChild(h('p', { class: 'none', text: 'No saved analyses yet.' })); return; }
    list.forEach(function (A, i) {
      box.appendChild(h('div', { class: 'h-item' }, [
        h('div', { class: 'h-title', text: A.title }),
        h('div', { class: 'h-meta' }, [
          h('span', { text: new Date(A.ts).toLocaleString() }),
          h('span', { class: 'h-score', text: A.score + '/100' })
        ]),
        h('div', { class: 'h-actions' }, [
          h('button', { class: 'btn ghost sm', type: 'button', text: 'Open', onclick: function () {
            $('resume').value = A.resume; $('job').value = A.job; updateCounts();
            show(A); closeDrawer();
          } }),
          h('button', { class: 'btn ghost sm danger', type: 'button', text: 'Delete', onclick: function () {
            var l = loadHist(); l.splice(i, 1); saveHist(l); renderHist();
          } })
        ])
      ]));
    });
  }
  function openDrawer() { renderHist(); $('drawer').classList.add('open'); $('drawer').setAttribute('aria-hidden', 'false'); $('backdrop').hidden = false; }
  function closeDrawer() { $('drawer').classList.remove('open'); $('drawer').setAttribute('aria-hidden', 'true'); $('backdrop').hidden = true; }

  // ---------- tabs ----------
  var TABS = [
    ['overview', 'Overview'], ['keywords', 'Keywords'], ['rewrites', 'Rewrites'],
    ['letter', 'Cover letter'], ['questions', 'Interview'], ['mock', 'Mock interview']
  ];

  function renderTabs() {
    var nav = $('tabs');
    nav.innerHTML = '';
    TABS.forEach(function (t) {
      nav.appendChild(h('button', {
        class: 'tab', type: 'button', role: 'tab', 'aria-selected': String(t[0] === tab), text: t[1],
        onclick: function () { tab = t[0]; renderTabs(); renderPanel(); }
      }));
    });
  }

  function card(title, kids) {
    return h('div', { class: 'card' }, [title ? h('h3', { text: title }) : null].concat(kids));
  }
  function ul(items, cls) {
    return h('ul', { class: 'bullets-list ' + (cls || '') }, items.map(function (t) { return h('li', { text: t }); }));
  }

  function renderPanel() {
    var p = $('panel');
    p.innerHTML = '';
    if (!current) return;
    ({ overview: pOverview, keywords: pKeywords, rewrites: pRewrites, letter: pLetter, questions: pQuestions, mock: pMock })[tab](p);
  }

  function gauge(score) {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 120 120');
    var t = document.createElementNS(NS, 'circle');
    var b = document.createElementNS(NS, 'circle');
    [t, b].forEach(function (c) { c.setAttribute('cx', '60'); c.setAttribute('cy', '60'); c.setAttribute('r', '52'); });
    t.setAttribute('class', 'track'); b.setAttribute('class', 'bar');
    b.style.stroke = scoreColor(score);
    svg.appendChild(t); svg.appendChild(b);
    requestAnimationFrame(function () { requestAnimationFrame(function () { b.style.strokeDashoffset = String(327 * (1 - score / 100)); }); });
    return h('div', { class: 'gauge' }, [svg, h('div', { class: 'num' }, [String(score), h('small', { text: 'ATS match' })])]);
  }

  function pOverview(p) {
    var A = current;
    p.appendChild(h('div', { class: 'card score-card' }, [gauge(A.score), h('p', { text: A.rationale })]));
    p.appendChild(card('Score breakdown', [h('div', { class: 'mock-summary' }, A.breakdown.map(function (b) {
      return h('div', { class: 'line' }, [h('span', { text: b[0] }), h('strong', { text: b[1] + ' / ' + b[2] })]);
    }))]));
    p.appendChild(h('div', { class: 'cols' }, [
      card('Strengths', [ul(A.strengths, 'good-list')]),
      card('Gaps to fix', [ul(A.gaps, 'bad-list')])
    ]));
  }

  function chips(list, cls) {
    if (!list.length) return h('p', { class: 'none', text: 'None' });
    return h('div', { class: 'chips' }, list.map(function (k) { return h('span', { class: 'chip ' + cls, text: k.term }); }));
  }
  function pKeywords(p) {
    var m = current.keywords.filter(function (k) { return k.matched; });
    var x = current.keywords.filter(function (k) { return !k.matched; });
    p.appendChild(card('Missing keywords (' + x.length + ')', [
      h('p', { class: 'muted', text: 'Work these in naturally, only where they are true for you.' }), chips(x, 'bad')]));
    p.appendChild(card('Matched keywords (' + m.length + ')', [chips(m, 'good')]));
  }

  function pRewrites(p) {
    var R = current.rewrites;
    if (!R.length) { p.appendChild(card('', [h('p', { class: 'none', text: 'No weak bullets found. Nice work. Make sure each bullet is on its own line starting with a dash.' })])); return; }
    p.appendChild(h('p', { class: 'muted', text: 'Replace each [placeholder] with a real number. Never invent results.' }));
    R.forEach(function (r) {
      p.appendChild(h('div', { class: 'card rewrite' }, [
        h('div', { class: 'orig' }, [h('div', { class: 'lbl', text: 'Original' }), h('div', { text: r.original })]),
        h('div', { class: 'imp' }, [h('div', { class: 'lbl', text: 'Improved' }), h('div', { text: r.improved })]),
        h('div', { class: 'why', text: 'Why: ' + r.reasons.join(' ') }),
        h('div', { class: 'rewrite-actions' }, [h('button', { class: 'btn ghost sm', type: 'button', text: 'Copy', onclick: function () { copy(r.improved); } })])
      ]));
    });
  }

  function pLetter(p) {
    var ta = h('textarea', { class: 'letter', 'aria-label': 'Cover letter' });
    ta.value = current.letter;
    ta.addEventListener('input', function () { current.letter = ta.value; });
    p.appendChild(card('Cover letter draft', [
      h('p', { class: 'muted', text: 'Edit it and replace the [placeholders] before sending.' }), ta,
      h('div', { class: 'row-actions' }, [h('button', { class: 'btn ghost sm', type: 'button', text: 'Copy letter', onclick: function () { copy(ta.value); } })])
    ]));
  }

  function pQuestions(p) {
    current.questions.forEach(function (q, i) {
      p.appendChild(h('div', { class: 'card q-item' }, [
        h('div', { class: 'q' }, [h('span', { class: 'q-num', text: String(i + 1) }), q.q]),
        h('div', { class: 'tip', text: 'Tip: ' + q.tip })
      ]));
    });
  }

  function pMock(p) {
    var Q = current.questions, total = Q.length;
    if (mock.i >= total) {
      var sum = mock.results.reduce(function (a, r) { return a + r.score; }, 0);
      var avg = mock.results.length ? (sum / mock.results.length).toFixed(1) : '0';
      p.appendChild(card('Mock interview complete', [
        h('div', { class: 'mock-score' }, [h('div', { class: 'mock-badge' }, [avg, h('small', { text: 'average' })]),
          h('p', { text: avg >= 7 ? 'Strong performance. Keep practicing your weakest answers.' : 'Good start. Review the feedback below and try again.' })]),
        h('div', { class: 'mock-summary' }, mock.results.map(function (r, i) {
          return h('div', { class: 'line' }, [h('span', { text: (i + 1) + '. ' + r.q.slice(0, 60) + (r.q.length > 60 ? '...' : '') }), h('strong', { text: r.score + '/10' })]);
        })),
        h('div', { class: 'row-actions' }, [h('button', { class: 'btn primary', type: 'button', text: 'Restart', onclick: function () { mock = { i: 0, results: [], last: null }; renderPanel(); } })])
      ]));
      return;
    }
    var q = Q[mock.i];
    var ta = h('textarea', { rows: '7', placeholder: 'Type your answer as if speaking to the interviewer...', 'aria-label': 'Your answer' });
    var out = h('div', { class: 'mock-result', hidden: '' });
    out.hidden = true;
    var btn = h('button', { class: 'btn primary', type: 'button', text: 'Score my answer' });
    var next = h('button', { class: 'btn ghost', type: 'button', text: mock.i + 1 === total ? 'Finish' : 'Next question', onclick: function () { mock.i++; renderPanel(); } });
    next.hidden = true;

    btn.addEventListener('click', function () {
      if (wc(ta.value) < 5) { toast('Write a bit more first'); return; }
      var r = RF.evaluateAnswer(ta.value, q.q, current);
      mock.results.push({ q: q.q, score: r.score });
      out.innerHTML = '';
      out.appendChild(h('div', { class: 'mock-score' }, [
        h('div', { class: 'mock-badge', style: 'border-color:' + scoreColor(r.score * 10) }, [String(r.score), h('small', { text: 'out of 10' })]),
        h('p', { text: r.score >= 8 ? 'Excellent answer.' : r.score >= 5 ? 'Solid, with room to improve.' : 'Needs more structure and detail.' })]));
      if (r.good.length) out.appendChild(h('div', {}, [h('h3', { text: 'What worked' }), ul(r.good, 'good-list')]));
      if (r.better.length) out.appendChild(h('div', {}, [h('h3', { text: 'How to improve' }), ul(r.better, 'bad-list')]));
      out.appendChild(h('div', {}, [h('h3', { text: 'Answer outline' }), h('div', { class: 'sample', text: r.outline })]));
      out.hidden = false; next.hidden = false; btn.disabled = true; ta.readOnly = true;
    });

    p.appendChild(card('', [
      h('div', { class: 'mock-progress' }, [h('span', { text: 'Question ' + (mock.i + 1) + ' of ' + total }), h('span', { text: 'Answers are scored on your device' })]),
      h('div', { class: 'mock-q', text: q.q }), ta,
      h('div', { class: 'row-actions' }, [btn, next]), out
    ]));
  }

  // ---------- main flow ----------
  function show(A) {
    current = A; tab = 'overview'; mock = { i: 0, results: [], last: null };
    $('empty').hidden = true; $('results').hidden = false;
    $('resultsTitle').textContent = 'Analysis: ' + A.title;
    renderTabs(); renderPanel();
    $('results').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function err(msg) { var e = $('error'); e.textContent = msg; e.hidden = !msg; }

  $('form').addEventListener('submit', function (ev) {
    ev.preventDefault();
    err('');
    var r = $('resume').value, j = $('job').value;
    if (wc(r) < 30) return err('Your resume looks too short. Paste at least 30 words.');
    if (wc(j) < 15) return err('The job description looks too short. Paste at least 15 words.');
    $('analyzeBtn').disabled = true; $('loading').hidden = false; $('results').hidden = true; $('empty').hidden = true;
    setTimeout(function () {
      try {
        var A = RF.analyze(r, j);
        pushHist(A);
        $('loading').hidden = true;
        show(A);
      } catch (e) {
        $('loading').hidden = true; $('empty').hidden = !!current; $('results').hidden = !current;
        err('Something went wrong while analyzing. Please check your text and try again.');
      }
      $('analyzeBtn').disabled = false;
    }, 450);
  });

  $('exampleBtn').onclick = function () { $('resume').value = EXAMPLE_RESUME; $('job').value = EXAMPLE_JOB; updateCounts(); err(''); toast('Example loaded. Tap Analyze.'); };
  $('clearBtn').onclick = function () {
    $('resume').value = ''; $('job').value = ''; updateCounts(); err('');
    current = null; $('results').hidden = true; $('empty').hidden = false;
  };
  $('resume').addEventListener('input', updateCounts);
  $('job').addEventListener('input', updateCounts);

  $('copyMdBtn').onclick = function () { if (current) copy(RF.toMarkdown(current), 'Markdown copied'); };
  $('dlMdBtn').onclick = function () {
    if (!current) return;
    var blob = new Blob([RF.toMarkdown(current)], { type: 'text/markdown' });
    var a = h('a', { href: URL.createObjectURL(blob), download: 'resumeforge-report.md' });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  };

  $('historyBtn').onclick = openDrawer;
  $('closeDrawer').onclick = closeDrawer;
  $('backdrop').onclick = closeDrawer;
  $('clearHistory').onclick = function () { saveHist([]); renderHist(); };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDrawer(); });

  updateCounts();
})();
