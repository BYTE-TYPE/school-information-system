(() => {
  const header = document.querySelector('header');
  const nav = document.querySelector('header nav');
  const home = document.getElementById('home');
  if (!header || !nav || !home) return;

  // The uploaded document left several later modules outside the main element.
  // Bring every screen into the same canvas so navigation never opens below a blank page.
  const main = document.querySelector('main');
  if (main) {
    document.querySelectorAll('body > section.page').forEach((section) => main.appendChild(section));
    const footer = document.querySelector('footer');
    if (footer) document.body.appendChild(footer);
  }

  const logo = header.querySelector('.logo');
  if (logo) {
    logo.innerHTML = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M7 13c10-3 18 0 25 6 7-6 15-9 25-6v37c-10-3-18 0-25 6-7-6-15-9-25-6V13Z"/><path d="M32 19v37M12 20c7-1 12 1 16 4M12 28c7-1 12 1 16 4M12 36c7-1 12 1 16 4M52 20c-7-1-12 1-16 4M52 28c-7-1-12 1-16 4M52 36c-7-1-12 1-16 4"/></svg>';
    logo.setAttribute('aria-label', 'DSAMS');
  }

  const brandText = header.querySelector('.brand strong');
  if (brandText) brandText.innerHTML = 'DSAMS <span>by Generali</span>';

  const edition = document.createElement('div');
  edition.className = 'dsams-edition';
  edition.innerHTML = '<strong>Kenya National Edition</strong><span>Digital Schools Administration &amp; Management System</span>';
  header.appendChild(edition);

  const tools = document.createElement('div');
  tools.className = 'dsams-header-tools';
  tools.innerHTML = '<span class="dsams-flag" role="img" aria-label="Kenya">🇰🇪</span><button class="dsams-notice-button" type="button" aria-label="Open Ministry updates">♧<span class="dsams-notice-count">1</span></button><div class="dsams-user"><span class="dsams-user-avatar" aria-hidden="true">●</span><span class="dsams-user-copy"><strong>School account</strong><small>Signed in</small></span></div>';
  header.appendChild(tools);
  const noticeButton = tools.querySelector('.dsams-notice-button');
  noticeButton.textContent = '♢';
  noticeButton.innerHTML = '◉<span class="dsams-notice-count">1</span>';
  noticeButton.addEventListener('click', () => window.showPage('ministry'));

  const menuToggle = document.createElement('button');
  menuToggle.className = 'dsams-menu-toggle';
  menuToggle.type = 'button';
  menuToggle.setAttribute('aria-label', 'Open navigation menu');
  menuToggle.setAttribute('aria-expanded', 'false');
  menuToggle.textContent = '☰';
  header.insertBefore(menuToggle, header.firstChild);
  const closeMenu = () => {
    document.body.classList.remove('dsams-nav-open');
    menuToggle.setAttribute('aria-expanded', 'false');
  };
  menuToggle.addEventListener('click', () => {
    const open = document.body.classList.toggle('dsams-nav-open');
    menuToggle.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeMenu(); });

  const icons = {
    home: '⌂', request: '▣', parent: '♟', admissionDocs: '▤', school: '♜', academics: '◆',
    accounts: '▰', stores: '▦', admin: '⚙', parentFeedback: '✉', schoolFeedback: '✉', analytics: '▥',
    nationalHub: '★', nationalScale: '↗', connected: '⌁', central: '◈', approval: '✓', hq40: '▥',
    schoolGate: '♢', network: '⌘', learning: '▤', ministry: '▣', student: '♟', studentCommunity: '♟',
    parentView: '◉', directions: '⌖', teacher: '♟', fees43: '▰', aiGovernance: '✦', schoolDashboard: '▥',
    exams: '✎', timetable: '◷', library: '▤', boarding: '⌂', welfare: '♡', hr: '♟', calendar: '▣',
    transport: '↔', alumni: '◆', directory: '⌕', attendance: '✓', health: '✚', financeReports: '▥',
    inventory: '▦', communications: '✉', inspection: '⌕', privacy: '♢', recovery: '↻', complaints: '✉',
    nationalReports: '▥'
  };
  nav.querySelectorAll('button[data-page]').forEach((button) => {
    button.dataset.icon = icons[button.dataset.page] || '•';
    if (button.dataset.page === 'home') button.textContent = 'Dashboard';
    button.addEventListener('click', closeMenu);
  });
  const trust = document.createElement('div');
  trust.className = 'dsams-nav-trust';
  trust.innerHTML = '<div class="crown">♛</div><span>Powered by</span><b>Generali</b><span>Innovation for Education</span>';
  nav.appendChild(trust);

  const hero = home.querySelector('.hero');
  hero.classList.add('dsams-welcome');
  hero.innerHTML = '<div class="dsams-welcome-copy"><h1>Welcome to <span>DSAMS by Generali</span></h1><p>Smart • Secure • Reliable • For a Better Education Future</p></div><div class="dsams-welcome-seal" aria-hidden="true">🎓</div>';

  const top = document.createElement('div');
  top.className = 'dsams-home-top';
  const primary = document.createElement('div');
  primary.className = 'dsams-home-primary';
  home.insertBefore(top, home.firstChild);
  top.appendChild(primary);
  primary.appendChild(hero);

  const stats = document.createElement('section');
  stats.className = 'dsams-stat-grid';
  stats.setAttribute('aria-label', 'Platform summary');
  stats.innerHTML = [
    ['♟', '47', 'Kenyan counties covered'],
    ['♜', '—', 'Approved schools · awaiting verified data'],
    ['▰', 'KSh 20', 'Proposed individual fee per term'],
    ['✓', 'Online', 'Browser demonstration service']
  ].map(([icon, value, label]) => `<article class="dsams-stat-card"><span class="dsams-stat-icon" aria-hidden="true">${icon}</span><strong>${value}</strong><span>${label}</span></article>`).join('');
  primary.appendChild(stats);

  const quick = document.createElement('section');
  quick.className = 'dsams-quick';
  quick.innerHTML = '<h2>ϟ &nbsp;Quick Actions</h2><div class="dsams-quick-grid">' + [
    ['▰', 'Make Payment', 'accounts'], ['◆', 'Apply for Admission', 'admissionDocs'], ['▤', 'View Results', 'nationalHub'],
    ['▥', 'School Dashboard', 'schoolDashboard'], ['✉', 'Contact Support', 'communications']
  ].map(([icon, label, page]) => `<button type="button" data-quick-page="${page}"><span aria-hidden="true">${icon}</span>${label}</button>`).join('') + '</div>';
  primary.appendChild(quick);
  quick.querySelectorAll('button[data-quick-page]').forEach((button) => button.addEventListener('click', () => window.showPage(button.dataset.quickPage)));

  const assistant = document.createElement('aside');
  assistant.className = 'dsams-ai-rail';
  assistant.setAttribute('aria-label', 'DSAMS AI assistant');
  assistant.innerHTML = '<div class="dsams-ai-heading"><span class="dsams-ai-bot" aria-hidden="true">♜</span><div><h2>DSAMS Visual AI Assistant</h2><small>● Online</small></div></div><div class="dsams-ai-message">Hello! I’m your DSAMS AI Assistant. How can I help you today?</div><div class="dsams-ai-art" aria-hidden="true">✦</div><div class="dsams-ai-actions"><button type="button" data-ai-page="accounts">▰ &nbsp; Check payment information</button><button type="button" data-ai-page="admissionDocs">◆ &nbsp; Apply for admission</button><button type="button" data-ai-page="nationalHub">▤ &nbsp; View results services</button><button type="button" class="dsams-ai-open">✦ &nbsp; Chat with Beta</button></div><p class="dsams-ai-foot">Your conversation is saved securely to your account.</p>';
  top.appendChild(assistant);
  assistant.querySelectorAll('button[data-ai-page]').forEach((button) => button.addEventListener('click', () => window.showPage(button.dataset.aiPage)));
  assistant.querySelector('.dsams-ai-open').addEventListener('click', () => {
    window.parent.postMessage({ type: 'dsams-open-beta' }, window.location.origin);
  });
})();
