/*
 * ResumeForge analyzer: runs entirely in the browser, no API and no server.
 * Classic NLP heuristics: keyword extraction, stemming, rule-based scoring and rewriting.
 */
(function () {
  'use strict';

  var STOP = new Set(('a an the and or but if then else of to in on at by for with from as is are was were be been being it its this that these those ' +
    'i you he she we they them his her our your their my me us not no nor so than too very can could should would will shall may might must do does did done ' +
    'have has had having about above after again against all also am any because before below between both down during each few further here how into just ' +
    'more most other out over own same some such there through under until up what when where which while who whom why now etc per via using use used within ' +
    'across including include includes ability able strong excellent good great plus preferred required requirements responsibilities responsibility ' +
    'experience experienced years year work working works team teams role looking join candidate candidates job position company opportunity new well high ' +
    'skills skill knowledge understanding proven demonstrated related relevant ideal like make ensure support need needs want get across ' +
    'etc will able based least minimum bachelor degree equivalent').split(' '));

  var SKILLS = ['JavaScript|js|ecmascript', 'TypeScript|ts', 'Python', 'Java', 'C++', 'C#|csharp', 'Golang', 'Rust', 'PHP', 'Ruby', 'Swift', 'Kotlin',
    'SQL', 'NoSQL', 'React|reactjs|react.js', 'Angular', 'Vue|vuejs|vue.js', 'Node.js|nodejs|node', 'Express.js|expressjs', 'Django', 'Flask',
    'Spring Boot|springboot', 'Next.js|nextjs', 'HTML', 'CSS|css3', 'Tailwind', 'REST|restful', 'GraphQL', 'AWS|amazon web services', 'Azure',
    'GCP|google cloud', 'Docker', 'Kubernetes|k8s', 'Terraform', 'CI/CD|cicd|continuous integration', 'Jenkins', 'GitHub Actions', 'Git', 'Linux',
    'PostgreSQL|postgres', 'MySQL', 'MongoDB', 'Redis', 'Kafka', 'Spark', 'Hadoop', 'Airflow', 'Snowflake', 'Tableau', 'Power BI',
    'Microsoft Excel|ms excel|excel spreadsheets', 'Looker', 'dbt', 'Machine Learning|ml', 'Deep Learning', 'NLP|natural language processing',
    'Computer Vision', 'TensorFlow', 'PyTorch', 'scikit-learn|sklearn', 'Pandas', 'NumPy', 'LLM|llms|large language models', 'Generative AI|genai',
    'Data Analysis', 'Data Science', 'Statistics', 'A/B Testing|ab testing', 'ETL', 'Microservices', 'System Design', 'Agile', 'Scrum', 'Kanban',
    'Jira', 'Confluence', 'Figma', 'Sketch', 'UX|user experience', 'UI|user interface', 'User Research', 'Product Management', 'Roadmapping|roadmap',
    'Stakeholder Management|stakeholders', 'Project Management', 'PMP', 'Leadership', 'Mentoring|mentorship', 'Communication|communicating',
    'Collaboration|collaborating', 'Problem Solving', 'Public Speaking', 'Negotiation', 'Strategic Planning', 'Budgeting', 'Forecasting',
    'Financial Modeling', 'Accounting', 'Auditing', 'Compliance', 'Risk Management', 'Salesforce', 'HubSpot', 'CRM', 'SEO', 'SEM',
    'Google Analytics', 'Content Marketing', 'Copywriting', 'Social Media', 'Email Marketing', 'Customer Success', 'Customer Service', 'Sales',
    'Lead Generation', 'Recruiting', 'Onboarding', 'Cybersecurity|information security|infosec', 'Penetration Testing', 'SOC 2|soc2',
    'Testing|qa|quality assurance', 'Unit Testing', 'Selenium', 'Cypress', 'Jest', 'Automation', 'Monitoring', 'Prometheus', 'Grafana',
    'Networking', 'DevOps', 'SRE|site reliability', 'Microsoft Office|ms office', 'SAP', 'Supply Chain', 'Logistics', 'HIPAA'];

  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&'); }

  var SK = SKILLS.map(function (s) {
    var parts = s.split('|');
    var name = parts[0];
    var aliases = [name.toLowerCase()].concat(parts.slice(1).map(function (a) { return a.toLowerCase(); }));
    var re = new RegExp('(^|[^a-z0-9+#])(?:' + aliases.map(escRe).join('|') + ')(?![a-z0-9+#])', 'g');
    return { name: name, re: re };
  });

  var STRONG = new Set(('led built designed developed implemented launched created managed improved increased reduced delivered automated optimized ' +
    'architected drove negotiated established streamlined analyzed spearheaded owned shipped migrated scaled deployed integrated coordinated mentored ' +
    'trained resolved generated achieved secured redesigned refactored engineered orchestrated initiated introduced produced won grew boosted cut saved ' +
    'supervised directed executed planned researched presented authored published maintained configured monitored tested diagnosed collaborated ' +
    'partnered advised championed consolidated eliminated accelerated transformed founded formulated forecast evaluated audited').split(' '));

  var IRREGULAR = { running: 'ran', building: 'built', leading: 'led', writing: 'wrote', making: 'made', driving: 'drove', teaching: 'taught',
    selling: 'sold', winning: 'won', growing: 'grew', setting: 'set', putting: 'put', cutting: 'cut', holding: 'held', giving: 'gave' };

  // ---------- helpers ----------
  function norm(t) { return String(t || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').trim(); }
  function words(t) { return t.match(/\S+/g) || []; }
  function tokenize(t) { return t.toLowerCase().match(/[a-z0-9+#]+(?:[.'\-][a-z0-9+#]+)*/g) || []; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function lowerFirst(s) { return /^[A-Z][A-Z]/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1); }
  function stripEnd(s) { return s.replace(/[\s.;,]+$/, ''); }
  function clamp(n, a, b) { return Math.max(a, Math.min(b, n)); }
  function listJoin(a) {
    if (a.length <= 1) return a.join('');
    return a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];
  }

  function stem(w) {
    if (w.length < 5) return w;
    w = w.replace(/ies$/, 'y').replace(/sses$/, 'ss');
    if (/(ing|ed)$/.test(w) && w.length > 5) w = w.replace(/(ing|ed)$/, '');
    else if (/s$/.test(w) && !/ss$/.test(w)) w = w.slice(0, -1);
    return w;
  }

  function isTerm(t) {
    return t.length >= 3 && !STOP.has(t) && !/^\d+$/.test(t) && !/^[+#.\-]/.test(t);
  }

  function toPast(g) {
    var low = g.toLowerCase();
    if (IRREGULAR[low]) return IRREGULAR[low];
    var base = low.slice(0, -3);
    if (/([b-df-hj-np-tv-xz])\1$/.test(base) && !/(ll|ss|zz|ff)$/.test(base)) base = base.slice(0, -1);
    return base + 'ed';
  }

  function startsStrong(b) {
    var first = (b.match(/^[A-Za-z]+/) || [''])[0].toLowerCase();
    return STRONG.has(first);
  }

  // ---------- resume bullets ----------
  function getBullets(resume) {
    var lines = resume.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    var bulletRe = /^[-\u2022*\u25AA\u25E6\u00B7\u2013\u2014]\s*\S/;
    var b = lines.filter(function (l) { return bulletRe.test(l); })
      .map(function (l) { return l.replace(/^[-\u2022*\u25AA\u25E6\u00B7\u2013\u2014]\s*/, ''); });
    if (b.length < 3) {
      b = lines.filter(function (l) {
        var n = words(l).length;
        return n >= 7 && n <= 45 && /[a-z]/.test(l);
      });
    }
    return b.filter(function (l) { return words(l).length >= 3; }).slice(0, 40);
  }

  var WEAK_RE = /^(responsible for|duties (?:included|include)|worked (?:on|with)|helped|assisted|tasked with|in charge of|involved in|participated in)\b/i;

  function scoreBullet(b) {
    var score = 100, reasons = [];
    var n = words(b).length;
    if (WEAK_RE.test(b)) { score -= 30; reasons.push('Starts with a weak phrase. Open with a strong action verb.'); }
    else if (/^(i|we|my)\s/i.test(b)) { score -= 15; reasons.push('Drop the first person. Start directly with the action verb.'); }
    else if (!startsStrong(b)) { score -= 15; reasons.push('Does not open with a strong action verb (Led, Built, Reduced...).'); }
    if (!/\d/.test(b)) { score -= 25; reasons.push('No measurable result. Add a number, percentage or timeframe.'); }
    if (n < 6) { score -= 20; reasons.push('Very short. Say what you did and what it achieved.'); }
    if (n > 35) { score -= 15; reasons.push('Too long (' + n + ' words). Split it into two focused bullets.'); }
    return { score: Math.max(score, 0), reasons: reasons };
  }

  function rewriteBullet(b) {
    var t = stripEnd(b).replace(/^(?:I|We|My)\s+/i, '');
    var m;
    if ((m = t.match(/^(?:responsible for|tasked with|in charge of|involved in|participated in)\s+(\w+ing)\b\s*(.*)$/i))) {
      t = toPast(m[1]) + (m[2] ? ' ' + m[2] : '');
    } else if ((m = t.match(/^(?:responsible for|in charge of|duties (?:included|include))\s+(.*)$/i))) {
      t = 'Managed ' + m[1];
    } else if ((m = t.match(/^worked on\s+(.*)$/i))) {
      t = 'Contributed to ' + m[1];
    } else if ((m = t.match(/^worked with\s+(.*)$/i))) {
      t = 'Collaborated with ' + m[1];
    } else if ((m = t.match(/^helped(?: to)?\s+(.*)$/i))) {
      t = 'Supported efforts to ' + m[1];
    } else if ((m = t.match(/^assisted(?: with| in)?\s+(.*)$/i))) {
      t = 'Supported ' + m[1];
    }
    t = cap(stripEnd(t));
    if (!/\d/.test(t)) t += ', resulting in [X%] improvement in [key metric]';
    return t + '.';
  }

  // ---------- job title / name ----------
  var TITLE_RE = /(engineer|developer|manager|designer|analyst|scientist|specialist|lead|director|consultant|architect|marketer|coordinator|administrator|officer|assistant|intern|accountant|writer|recruiter|representative)/i;

  function detectTitle(job) {
    var lines = job.split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    for (var i = 0; i < Math.min(lines.length, 3); i++) {
      if (lines[i].length <= 70 && TITLE_RE.test(lines[i])) return lines[i].replace(/^(job title|position|role)\s*[:\-]\s*/i, '');
    }
    var m = job.match(/\b((?:Senior|Junior|Lead|Staff|Principal)?\s?(?:[A-Z][a-z]+\s){0,2}(?:Engineer|Developer|Manager|Designer|Analyst|Scientist|Specialist|Consultant|Architect|Coordinator))\b/);
    return m ? m[1].trim() : '';
  }

  function detectName(resume) {
    var first = (resume.split('\n').map(function (l) { return l.trim(); }).filter(Boolean)[0]) || '';
    if (/^[A-Za-z][A-Za-z.'\- ]{2,40}$/.test(first) && words(first).length <= 4) return first;
    return '';
  }

  // ---------- analysis ----------
  function pickTerms(map, min, n) {
    return Object.keys(map).filter(function (k) { return map[k] >= min; })
      .sort(function (a, b) { return map[b] - map[a]; }).slice(0, n);
  }

  function analyze(resumeText, jobText) {
    var resume = norm(resumeText), job = norm(jobText);
    var rLower = resume.toLowerCase(), jLower = job.toLowerCase();
    var rStems = ' ' + tokenize(resume).map(stem).join(' ') + ' ';

    // 1. keywords: known skills + frequent terms from the job description
    var kws = [], skillStems = {};
    SK.forEach(function (s) {
      var c = (jLower.match(s.re) || []).length;
      if (!c) return;
      kws.push({ term: s.name, kind: 'skill', weight: 2 + Math.min(c, 3), matched: (rLower.match(s.re) || []).length > 0 });
      tokenize(s.name).forEach(function (t) { skillStems[stem(t)] = 1; });
    });
    kws.sort(function (a, b) { return b.weight - a.weight; });
    kws = kws.slice(0, 25);

    var jt = tokenize(job), uni = {}, bi = {}, surface = {}, surfaceBi = {};
    for (var i = 0; i < jt.length; i++) {
      var t = jt[i];
      if (!isTerm(t)) continue;
      var st = stem(t);
      if (skillStems[st]) continue;
      uni[st] = (uni[st] || 0) + 1;
      if (!surface[st]) surface[st] = t;
      if (i + 1 < jt.length && isTerm(jt[i + 1]) && !skillStems[stem(jt[i + 1])]) {
        var key = st + ' ' + stem(jt[i + 1]);
        bi[key] = (bi[key] || 0) + 1;
        surfaceBi[key] = t + ' ' + jt[i + 1];
      }
    }
    var biKeys = pickTerms(bi, 2, 5);
    var inBi = {};
    biKeys.forEach(function (k) { k.split(' ').forEach(function (p) { inBi[p] = 1; }); });
    var uniMap = {};
    Object.keys(uni).forEach(function (k) { if (!inBi[k]) uniMap[k] = uni[k]; });
    var uniKeys = pickTerms(uniMap, 2, 10);
    if (kws.length + uniKeys.length + biKeys.length < 8) uniKeys = pickTerms(uniMap, 1, 10);

    biKeys.forEach(function (k) {
      kws.push({ term: surfaceBi[k], kind: 'term', weight: Math.min(bi[k], 3), matched: rStems.indexOf(' ' + k + ' ') >= 0 });
    });
    uniKeys.forEach(function (k) {
      kws.push({ term: surface[k], kind: 'term', weight: Math.min(uni[k], 3), matched: rStems.indexOf(' ' + k + ' ') >= 0 });
    });

    var totalW = 0, hitW = 0;
    kws.forEach(function (k) { totalW += k.weight; if (k.matched) hitW += k.weight; });
    var coverage = totalW ? hitW / totalW : 0.5;

    // 2. structure
    var email = /[\w.+\-]+@[\w\-]+\.[\w.]+/.test(resume);
    var phone = /\+?\d[\d\s().\-]{7,}\d/.test(resume);
    var link = /linkedin\.com|github\.com/i.test(resume);
    var secs = ['experience', 'education', 'skills', 'projects', 'summary', 'certifications', 'objective']
      .filter(function (s) { return new RegExp('^\\s*' + s, 'im').test(resume); });
    var wc = words(resume).length;
    var structure = (email ? 4 : 0) + (phone ? 3 : 0) + (link ? 1 : 0) +
      (secs.length >= 3 ? 5 : secs.length === 2 ? 3 : secs.length ? 1 : 0) +
      (wc >= 250 && wc <= 1000 ? 2 : wc >= 150 ? 1 : 0);

    // 3. bullets
    var bullets = getBullets(resume).map(function (b) {
      var s = scoreBullet(b);
      return { text: b, score: s.score, reasons: s.reasons, hasNum: /\d/.test(b), strong: startsStrong(b) };
    });
    var withNum = bullets.filter(function (b) { return b.hasNum; }).length;
    var strongN = bullets.filter(function (b) { return b.strong; }).length;
    var impact = bullets.length ? Math.round(withNum / bullets.length * 15) : 0;
    var verbs = bullets.length ? Math.round(strongN / bullets.length * 10) : 0;

    var coveragePts = Math.round(coverage * 60);
    var score = clamp(coveragePts + structure + impact + verbs, 0, 100);

    var rewrites = bullets.filter(function (b) { return b.reasons.length; })
      .sort(function (a, b) { return a.score - b.score; }).slice(0, 8)
      .map(function (b) { return { original: b.text, improved: rewriteBullet(b.text), reasons: b.reasons }; });

    var matched = kws.filter(function (k) { return k.matched; });
    var missing = kws.filter(function (k) { return !k.matched; });
    var best = bullets.slice().sort(function (a, b) {
      return (b.score + (b.hasNum ? 5 : 0)) - (a.score + (a.hasNum ? 5 : 0));
    })[0];

    // 4. narrative
    var pct = Math.round(coverage * 100);
    var verdict = score >= 80 ? 'Strong match.' : score >= 60 ? 'Decent match with clear room to improve.' : 'Weak match. Tailor the resume before applying.';
    var rationale = verdict + ' Your resume covers ' + matched.length + ' of ' + kws.length + ' key requirements (' + pct + '% weighted).' +
      (bullets.length ? ' ' + withNum + ' of ' + bullets.length + ' bullets include numbers.' : '');

    var strengths = [], gaps = [];
    if (matched.length) strengths.push('Matches ' + matched.length + ' key requirements, e.g. ' + matched.slice(0, 4).map(function (k) { return k.term; }).join(', ') + '.');
    if (bullets.length && withNum / bullets.length >= 0.5) strengths.push('Most bullets are quantified (' + withNum + ' of ' + bullets.length + ').');
    if (bullets.length && strongN / bullets.length >= 0.6) strengths.push('Bullets mostly open with strong action verbs.');
    if (email && phone) strengths.push('Contact details are present.');
    if (secs.length >= 3) strengths.push('Clear sections found: ' + secs.join(', ') + '.');
    if (wc >= 250 && wc <= 1000) strengths.push('Resume length is in a healthy range (' + wc + ' words).');
    if (!strengths.length) strengths.push('No clear strengths detected yet. Start with the rewrites tab.');

    if (missing.length) gaps.push('Missing ' + missing.length + ' keywords, most important: ' + missing.slice(0, 5).map(function (k) { return k.term; }).join(', ') + '.');
    if (bullets.length && withNum / bullets.length < 0.5) gaps.push('Only ' + withNum + ' of ' + bullets.length + ' bullets contain numbers. Quantify your impact.');
    if (bullets.length && strongN / bullets.length < 0.6) gaps.push('Many bullets lack a strong opening verb.');
    if (!bullets.length) gaps.push('No bullet points detected. Use one line per achievement, starting with "-".');
    if (!email) gaps.push('No email address found.');
    if (!phone) gaps.push('No phone number found.');
    if (secs.length < 3) gaps.push('Add standard sections such as Experience, Education and Skills.');
    if (wc < 150) gaps.push('Resume is very short (' + wc + ' words).');
    if (wc > 1000) gaps.push('Resume is long (' + wc + ' words). Aim for one or two pages.');
    if (!gaps.length) gaps.push('No major gaps detected.');

    var breakdown = [
      ['Keyword coverage', coveragePts, 60],
      ['Resume structure', structure, 15],
      ['Quantified impact', impact, 15],
      ['Action verbs', verbs, 10]
    ];

    var title = detectTitle(job);
    var name = detectName(resume);
    var A = {
      id: Date.now(), ts: Date.now(), score: score, title: title || 'Untitled role',
      resume: resume, job: job, keywords: kws, bullets: bullets, rewrites: rewrites,
      rationale: rationale, strengths: strengths, gaps: gaps, breakdown: breakdown, name: name
    };
    A.letter = buildLetter(A, title, name, matched, missing, best);
    A.questions = buildQuestions(A, matched, missing, bullets);
    return A;
  }

  function buildLetter(A, title, name, matched, missing, best) {
    var skills = matched.filter(function (k) { return k.kind === 'skill'; }).slice(0, 3);
    if (!skills.length) skills = matched.slice(0, 3);
    var skillTxt = skills.length ? listJoin(skills.map(function (k) { return k.term; })) : 'the areas you describe';
    var out = ['Dear Hiring Manager,', ''];
    out.push('I am excited to apply for the ' + (title || '[Job Title]') + ' role at [Company]. With hands-on experience in ' + skillTxt +
      ', I believe I can contribute to your team from day one.');
    out.push('');
    if (best) {
      var bt = stripEnd(best.text);
      out.push(best.strong
        ? 'For example, I ' + lowerFirst(bt) + '.'
        : 'A highlight of my background: ' + bt + '.');
      out.push('');
    }
    if (missing.length) {
      var gapSkills = missing.filter(function (k) { return k.kind === 'skill'; }).slice(0, 2);
      if (gapSkills.length) {
        out.push('I am also eager to deepen my experience in ' + listJoin(gapSkills.map(function (k) { return k.term; })) + ' as part of this role.');
        out.push('');
      }
    }
    out.push('I would welcome the chance to discuss how my background fits your needs. Thank you for your time and consideration.');
    out.push('');
    out.push('Sincerely,');
    out.push(name || '[Your Name]');
    return out.join('\n');
  }

  function buildQuestions(A, matched, missing, bullets) {
    var skillNames = matched.filter(function (k) { return k.kind === 'skill'; }).slice(0, 3).map(function (k) { return k.term; });
    var topTxt = skillNames.length ? listJoin(skillNames) : 'your most relevant experience';
    var base = [
      { cat: 'base', q: 'Tell me about yourself and why you are interested in this role.', tip: 'Give a 60 to 90 second pitch: present, past, future. Tie it to ' + topTxt + '.' },
      { cat: 'base', q: 'Describe your proudest professional achievement. What was the result?', tip: 'Use STAR (Situation, Task, Action, Result) and finish with a real number.' },
      { cat: 'base', q: 'Tell me about a time you disagreed with a teammate. How did you handle it?', tip: 'Show empathy and a constructive outcome. Avoid blaming anyone.' },
      { cat: 'base', q: 'Describe a mistake or missed deadline. What did you learn?', tip: 'Own it, explain the fix, and show what you changed afterwards.' }
    ];
    var sk = skillNames.map(function (s) {
      return { cat: 'skill', q: 'Tell me about a project where you used ' + s + '. What was your role and the outcome?', tip: 'Pick one concrete example from your resume: the problem, your actions, the measurable result.' };
    });
    var gp = missing.filter(function (k) { return k.kind === 'skill'; }).slice(0, 3).map(function (k) {
      return { cat: 'gap', q: 'This role involves ' + k.term + ', which I do not see on your resume. How would you get up to speed?', tip: 'Be honest about the gap, mention adjacent experience and a concrete learning plan.' };
    });
    var weak = bullets.filter(function (b) { return !b.hasNum; })[0];
    var wk = weak ? [{ cat: 'impact', q: 'Your resume says "' + trunc(weak.text, 90) + '". What was the measurable impact?', tip: 'Prepare real numbers before the interview: time saved, revenue, users, error rate.' }] : [];

    var pools = [sk, gp, wk, base], out = [], idx = [0, 0, 0, 0];
    while (out.length < 10) {
      var added = false;
      for (var p = 0; p < pools.length && out.length < 10; p++) {
        if (idx[p] < pools[p].length) { out.push(pools[p][idx[p]++]); added = true; }
      }
      if (!added) break;
    }
    return out;
  }

  function trunc(s, n) { return s.length > n ? s.slice(0, n - 1).trim() + '\u2026' : s; }

  // ---------- mock interview scoring ----------
  var STAR = [
    ['situation', /\b(when|during|at my|situation|project|team|company|last year|previously|while)\b/],
    ['task', /\b(goal|task|objective|challenge|needed to|responsible|asked to|problem)\b/],
    ['action', /\b(i (built|led|created|designed|implemented|decided|developed|organized|proposed|analyzed|wrote|set up|started|worked|talked|reached|took)|my approach|i then|so i)\b/],
    ['result', /\b(result|outcome|increased|reduced|improved|saved|achieved|delivered|learned|grew|cut|launched)\b/]
  ];

  function evaluateAnswer(answer, question, A) {
    var a = norm(answer), low = a.toLowerCase(), wc = words(a).length;
    var good = [], better = [], s = 2.5;

    if (wc < 30) better.push('Too short (' + wc + ' words). Aim for 80 to 200 words.');
    else if (wc < 60) { s += 1; better.push('Add more detail. 80 to 200 words works best.'); }
    else if (wc <= 250) { s += 2.5; good.push('Good length (' + wc + ' words).'); }
    else { s += 1; better.push('Too long (' + wc + ' words). Tighten it to under 250.'); }

    var hits = 0, miss = [];
    STAR.forEach(function (x) { if (x[1].test(low)) hits++; else miss.push(x[0]); });
    s += 0.6 * hits;
    if (hits === 4) good.push('Clear STAR structure.');
    else better.push('Cover the missing STAR part(s): ' + miss.join(', ') + '.');

    if (/\d/.test(a)) { s += 1; good.push('Includes concrete numbers.'); }
    else better.push('Add a measurable result (%, $, time saved, users).');

    var iC = (low.match(/\bi\b/g) || []).length, wC = (low.match(/\bwe\b/g) || []).length;
    if (iC >= 2) { s += 0.5; good.push('Clear personal ownership.'); }
    else better.push('Say what you personally did ("I led...", "I built...").');
    if (wC > iC * 2 && wC > 2) better.push('Too much "we". Make your own contribution explicit.');

    var aStems = ' ' + tokenize(a).map(stem).join(' ') + ' ';
    var probe = {};
    tokenize(question).filter(isTerm).forEach(function (t) { probe[stem(t)] = 1; });
    (A.keywords || []).slice(0, 12).forEach(function (k) { tokenize(k.term).forEach(function (t) { probe[stem(t)] = 1; }); });
    var found = Object.keys(probe).filter(function (p) { return aStems.indexOf(' ' + p + ' ') >= 0; }).length;
    s += Math.min(1, found / 3);
    if (found >= 3) good.push('Connects well to the question and the role.');
    else {
      var hint = (A.keywords || []).slice(0, 3).map(function (k) { return k.term; }).join(', ');
      better.push('Tie your answer more closely to the role' + (hint ? ' (e.g. ' + hint + ')' : '') + '.');
    }

    if ((low.match(/\b(um|uh|you know|basically|kind of|sort of|i guess)\b/g) || []).length > 2) {
      s -= 0.5; better.push('Cut filler words (um, basically, kind of).');
    }

    var score = clamp(Math.round(s), 1, 10);

    // sample outline built from the most relevant resume bullet
    var qStems = tokenize(question).filter(isTerm).map(stem);
    var bestB = null, bestO = -1;
    (A.bullets || []).forEach(function (b) {
      var bs = ' ' + tokenize(b.text).map(stem).join(' ') + ' ';
      var o = qStems.filter(function (q) { return bs.indexOf(' ' + q + ' ') >= 0; }).length;
      if (o > bestO) { bestO = o; bestB = b; }
    });
    var bt = bestB ? stripEnd(bestB.text) : '';
    var outline = 'Situation: Set the scene in one sentence (team, project, timeframe).\n' +
      'Task: State your goal or responsibility.\n' +
      'Action: ' + (bt ? (bestB.strong ? 'I ' + lowerFirst(bt) + '.' : bt + '.') : 'Explain the 2 or 3 steps YOU took.') + '\n' +
      'Result: Give the measurable outcome, e.g. [X%] or [time saved], and what you learned.';

    return { score: score, good: good, better: better, outline: outline, words: wc };
  }

  // ---------- markdown export ----------
  function toMarkdown(A) {
    var L = [];
    L.push('# ResumeForge report: ' + A.title, '');
    L.push('**ATS match score: ' + A.score + '/100**', '', A.rationale, '');
    L.push('## Score breakdown');
    A.breakdown.forEach(function (b) { L.push('- ' + b[0] + ': ' + b[1] + '/' + b[2]); });
    L.push('', '## Strengths');
    A.strengths.forEach(function (s) { L.push('- ' + s); });
    L.push('', '## Gaps');
    A.gaps.forEach(function (s) { L.push('- ' + s); });
    L.push('', '## Keywords');
    L.push('Matched: ' + (A.keywords.filter(function (k) { return k.matched; }).map(function (k) { return k.term; }).join(', ') || 'none'));
    L.push('', 'Missing: ' + (A.keywords.filter(function (k) { return !k.matched; }).map(function (k) { return k.term; }).join(', ') || 'none'));
    L.push('', '## Suggested bullet rewrites');
    if (!A.rewrites.length) L.push('No weak bullets found.');
    A.rewrites.forEach(function (r, i) {
      L.push('', (i + 1) + '. Original: ' + r.original, '   Improved: ' + r.improved, '   Why: ' + r.reasons.join(' '));
    });
    L.push('', '## Cover letter draft', '', A.letter, '', '## Interview questions');
    A.questions.forEach(function (q, i) { L.push('', (i + 1) + '. ' + q.q, '   Tip: ' + q.tip); });
    L.push('', '_Placeholders in [brackets] must be filled with your real data. Never claim experience you do not have._');
    return L.join('\n');
  }

  window.RF = { analyze: analyze, evaluateAnswer: evaluateAnswer, toMarkdown: toMarkdown };
})();
