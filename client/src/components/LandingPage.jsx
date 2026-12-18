import { useEffect, useState } from 'react';

const FEATURES = [
  {
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5v-9Z" />
        <path d="M8 9h8M8 12h5M8 15h3" />
      </svg>
    ),
    title: 'Keep Tasks Organized',
    text: 'Create boards for every project, break work into columns, and keep every task easy to find with clear priorities and due dates.',
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M8 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z" />
        <path d="M3 20v-1a4 4 0 0 1 4-4h2a4 4 0 0 1 4 4v1M13 20v-1a4 4 0 0 1 4-4h.5A3.5 3.5 0 0 1 21 18.5V20" />
      </svg>
    ),
    title: 'Track Team Progress',
    text: 'Invite members to a board, assign owners to tasks, and see work move from To Do to Done with a shared, real-time view.',
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="m12 3 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5L2.6 9.8l6.5-.9L12 3Z" />
      </svg>
    ),
    title: 'Prioritize Your Work',
    text: 'Use priorities, labels, search, and "My tasks" filters to focus on what matters most and never lose track of deadlines.',
  },
];

const PREVIEW_COLUMNS = [
  {
    title: 'To Do',
    color: '#8f97a8',
    tasks: [
      { title: 'Plan sprint goals', priority: 'High', priorityClass: 'high', assignee: 'AL', tags: ['Planning'], due: 'May 12' },
      { title: 'Write release notes', priority: 'Low', priorityClass: 'low', assignee: 'MR', tags: ['Docs'], due: 'May 14' },
    ],
  },
  {
    title: 'In Progress',
    color: '#5f8f7a',
    tasks: [
      { title: 'Design landing page', priority: 'Urgent', priorityClass: 'urgent', assignee: 'SK', tags: ['Design'], due: 'Today' },
      { title: 'Review board filters', priority: 'Medium', priorityClass: 'medium', assignee: 'AL', tags: ['Product'], due: 'May 11' },
    ],
  },
  {
    title: 'Done',
    color: '#7aa889',
    tasks: [
      { title: 'Set up team board', priority: 'Medium', priorityClass: 'medium', assignee: 'JT', tags: ['Setup'], due: 'Done' },
    ],
  },
];

const SHOWCASE_TASKS = [
  { title: 'Prepare client demo', meta: 'High · Due tomorrow', assignee: 'AR', tone: 'high' },
  { title: 'Update onboarding flow', meta: 'Medium · In Progress', assignee: 'LN', tone: 'medium' },
  { title: 'Fix mobile spacing', meta: 'Urgent · Assigned to you', assignee: 'ME', tone: 'urgent' },
];

const BENEFITS = [
  { label: 'Built for focus', text: 'A calm interface that keeps the board, not the noise, at the center.' },
  { label: 'Ready for teams', text: 'Owner/member roles, assignments, and comments are already part of TaskBoard.' },
  { label: 'Works where you do', text: 'Responsive layouts make it easy to check progress on desktop, tablet, or phone.' },
];

function BrandMark({ large = false }) {
  return (
    <span className={`brand-mark${large ? ' large' : ''}`} aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  );
}

function PreviewCard({ task }) {
  return (
    <div className="lp-preview-task">
      <div className="lp-preview-task-top">
        <span className={`lp-priority lp-priority-${task.priorityClass}`}>{task.priority}</span>
        <span className="lp-preview-assignee">{task.assignee}</span>
      </div>
      <p className="lp-preview-task-title">{task.title}</p>
      <div className="lp-preview-task-foot">
        <span className="lp-preview-tag">{task.tags[0]}</span>
        <span className="lp-preview-due">{task.due}</span>
      </div>
    </div>
  );
}

export default function LandingPage({ onGetStarted, onLogin, onExplore }) {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth > 860) setMenuOpen(false);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const goTo = (id) => {
    setMenuOpen(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const navAction = (action) => {
    setMenuOpen(false);
    action();
  };

  return (
    <div className="landing">
      <header className={`lp-nav${scrolled ? ' is-scrolled' : ''}`}>
        <div className="lp-container lp-nav-inner">
          <button className="lp-brand" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
            <BrandMark />
            <span className="lp-brand-name">TaskBoard</span>
          </button>

          <button
            className={`lp-menu-toggle${menuOpen ? ' is-open' : ''}`}
            aria-label="Toggle menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <span />
            <span />
          </button>

          <nav className={`lp-nav-links${menuOpen ? ' is-open' : ''}`} aria-label="Primary">
            <button className="lp-nav-link" onClick={() => goTo('features')}>Features</button>
            <button className="lp-nav-link" onClick={() => goTo('showcase')}>Product</button>
            <button className="lp-nav-link" onClick={() => goTo('benefits')}>Why TaskBoard</button>
            <div className="lp-nav-actions">
              <button className="btn btn-ghost lp-btn-ghost" onClick={() => navAction(onLogin)}>Log in</button>
              <button className="btn btn-primary lp-btn-primary" onClick={() => navAction(onGetStarted)}>Get Started</button>
            </div>
          </nav>
        </div>
      </header>

      <main>
        <section className="lp-hero" id="home">
          <div className="lp-hero-glow lp-hero-glow-a" aria-hidden="true" />
          <div className="lp-hero-glow lp-hero-glow-b" aria-hidden="true" />
          <div className="lp-container lp-hero-grid">
            <div className="lp-hero-copy">
              <p className="lp-eyebrow">
                <span className="lp-eyebrow-dot" aria-hidden="true" />
                The calmer way to manage work
              </p>
              <h1 className="lp-hero-title">
                Organize your work.
                <span className="lp-hero-title-accent"> Achieve more.</span>
              </h1>
              <p className="lp-hero-lead">
                TaskBoard brings your projects, tasks, and team together in one clean Kanban workspace.
                Plan clearly, move work forward, and hit every deadline with confidence.
              </p>
              <div className="lp-hero-actions">
                <button className="btn btn-primary lp-btn-primary lp-btn-lg" onClick={onGetStarted}>
                  Get Started
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="lp-btn-arrow"><path d="M5 12h14m-6-5 5 5-5 5" /></svg>
                </button>
                <button className="btn btn-ghost lp-btn-ghost lp-btn-lg" onClick={() => goTo('features')}>Explore Features</button>
              </div>
              <div className="lp-hero-trust">
                <div className="lp-trust-avatars" aria-hidden="true">
                  <span>AL</span><span>MR</span><span>SK</span><span>JT</span>
                </div>
                <p>Built for teams who value clarity, focus, and momentum.</p>
              </div>
            </div>

            <div className="lp-hero-visual" aria-label="TaskBoard product preview">
              <div className="lp-float-card lp-float-card-progress">
                <div className="lp-float-label">Weekly progress</div>
                <div className="lp-float-value">84%</div>
                <div className="lp-float-bar"><span style={{ width: '84%' }} /></div>
                <div className="lp-float-note">12 tasks completed</div>
              </div>

              <div className="lp-preview-window">
                <div className="lp-preview-chrome">
                  <div className="lp-window-dots" aria-hidden="true"><span /><span /><span /></div>
                  <div className="lp-window-title">Product Launch Board</div>
                  <div className="lp-window-pill">Team workspace</div>
                </div>
                <div className="lp-preview-board">
                  <div className="lp-preview-board-head">
                    <div>
                      <div className="lp-preview-board-name">Marketing Sprint</div>
                      <div className="lp-preview-board-sub">4 members · 7 active tasks</div>
                    </div>
                    <div className="lp-preview-avatars" aria-hidden="true">
                      <span>AL</span><span>SK</span><span>MR</span>
                    </div>
                  </div>
                  <div className="lp-preview-columns">
                    {PREVIEW_COLUMNS.map((col) => (
                      <div className="lp-preview-col" key={col.title}>
                        <div className="lp-preview-col-head">
                          <span className="lp-preview-col-dot" style={{ background: col.color }} />
                          <span className="lp-preview-col-title">{col.title}</span>
                          <span className="lp-preview-col-count">{col.tasks.length}</span>
                        </div>
                        <div className="lp-preview-col-body">
                          {col.tasks.map((task) => (
                            <PreviewCard key={task.title} task={task} />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="lp-float-card lp-float-card-assign">
                <div className="lp-float-assign-icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24"><path d="M20 7 9.5 17.5 4 12" /></svg>
                </div>
                <div>
                  <div className="lp-float-assign-title">Task assigned</div>
                  <div className="lp-float-note">"Design landing page" → Sarah</div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-section lp-features" id="features">
          <div className="lp-container">
            <div className="lp-section-head lp-section-head-center">
              <p className="lp-eyebrow"><span className="lp-eyebrow-dot" aria-hidden="true" />Features</p>
              <h2 className="lp-section-title">Everything you need to <span className="lp-title-serif">work smarter.</span></h2>
              <p className="lp-section-lead">Powerful enough for your whole team, simple enough to feel effortless from day one.</p>
            </div>
            <div className="lp-features-grid">
              {FEATURES.map((feature) => (
                <article className="lp-feature-card" key={feature.title}>
                  <div className="lp-feature-icon">{feature.icon}</div>
                  <h3>{feature.title}</h3>
                  <p>{feature.text}</p>
                  <span className="lp-feature-link" aria-hidden="true">
                    Learn more
                    <svg viewBox="0 0 24 24"><path d="M5 12h14m-6-5 5 5-5 5" /></svg>
                  </span>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="lp-section lp-showcase" id="showcase">
          <div className="lp-container lp-showcase-grid">
            <div className="lp-showcase-copy">
              <p className="lp-eyebrow"><span className="lp-eyebrow-dot" aria-hidden="true" />Product showcase</p>
              <h2 className="lp-section-title">Your whole workflow, <span className="lp-title-serif">at a glance.</span></h2>
              <p className="lp-section-lead">
                TaskBoard turns scattered to-dos into a clear visual plan. Drag tasks across columns,
                assign teammates, add comments, and keep every project moving.
              </p>
              <ul className="lp-check-list">
                <li><span className="lp-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12 4 4 10-9" /></svg></span><span>Drag and drop tasks between columns</span></li>
                <li><span className="lp-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12 4 4 10-9" /></svg></span><span>Assign work and track priorities at a glance</span></li>
                <li><span className="lp-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12 4 4 10-9" /></svg></span><span>Filter by priority, label, assignee, or keyword</span></li>
                <li><span className="lp-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12 4 4 10-9" /></svg></span><span>Keep context with comments and due dates</span></li>
              </ul>
              <button className="btn btn-primary lp-btn-primary" onClick={onGetStarted}>Start organizing</button>
            </div>

            <div className="lp-showcase-visual">
              <div className="lp-showcase-window">
                <div className="lp-preview-chrome">
                  <div className="lp-window-dots" aria-hidden="true"><span /><span /><span /></div>
                  <div className="lp-window-title">taskboard.app / my-board</div>
                  <div className="lp-window-pill lp-window-pill-live"><span className="lp-live-dot" aria-hidden="true" />Live board</div>
                </div>
                <div className="lp-showcase-app">
                  <aside className="lp-showcase-sidebar">
                    <div className="lp-sidebar-brand">
                      <BrandMark />
                      <span>TaskBoard</span>
                    </div>
                    <div className="lp-sidebar-group">
                      <div className="lp-sidebar-label">Workspace</div>
                      <div className="lp-sidebar-item is-active"><span className="lp-sidebar-dot" />My Board</div>
                      <div className="lp-sidebar-item"><span className="lp-sidebar-dot muted" />Marketing</div>
                      <div className="lp-sidebar-item"><span className="lp-sidebar-dot muted" />Design Team</div>
                    </div>
                    <div className="lp-sidebar-group lp-sidebar-group-bottom">
                      <div className="lp-sidebar-label">Team</div>
                      <div className="lp-sidebar-members">
                        <span>AL</span><span>SK</span><span>MR</span><span className="lp-sidebar-more">+2</span>
                      </div>
                    </div>
                  </aside>
                  <div className="lp-showcase-main">
                    <div className="lp-showcase-main-head">
                      <div>
                        <div className="lp-showcase-main-title">My Board</div>
                        <div className="lp-showcase-main-sub">Keep the team aligned and moving.</div>
                      </div>
                      <div className="lp-showcase-main-actions">
                        <span className="lp-showcase-search">Search tasks...</span>
                        <span className="lp-showcase-add">+ Add task</span>
                      </div>
                    </div>
                    <div className="lp-showcase-columns">
                      {['To Do', 'In Progress', 'Done'].map((name, idx) => (
                        <div className="lp-showcase-col" key={name}>
                          <div className="lp-showcase-col-head">
                            <span>{name}</span>
                            <span className="lp-showcase-col-count">{idx === 1 ? 2 : idx === 0 ? 2 : 1}</span>
                          </div>
                          {(idx === 0 ? SHOWCASE_TASKS.slice(0, 2) : idx === 1 ? SHOWCASE_TASKS.slice(1, 3) : [SHOWCASE_TASKS[0]]).map((task, tIdx) => (
                            <div className="lp-showcase-task" key={`${name}-${tIdx}`}>
                              <div className="lp-showcase-task-top">
                                <span className={`lp-priority lp-priority-${task.tone}`}>{task.tone}</span>
                                <span className="lp-preview-assignee">{task.assignee}</span>
                              </div>
                              <div className="lp-showcase-task-title">{idx === 2 ? 'Launch checklist' : task.title}</div>
                              <div className="lp-showcase-task-meta">{idx === 2 ? 'Completed this week' : task.meta}</div>
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
              <div className="lp-showcase-float" aria-hidden="true">
                <div className="lp-showcase-float-title">This week</div>
                <div className="lp-showcase-float-row"><span>Tasks done</span><strong>18</strong></div>
                <div className="lp-showcase-float-row"><span>On track</span><strong className="good">6</strong></div>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-section lp-benefits" id="benefits">
          <div className="lp-container">
            <div className="lp-benefits-grid">
              <div className="lp-benefits-copy">
                <p className="lp-eyebrow"><span className="lp-eyebrow-dot" aria-hidden="true" />Why TaskBoard</p>
                <h2 className="lp-section-title">Made for real work, <span className="lp-title-serif">not busywork.</span></h2>
                <p className="lp-section-lead">
                  TaskBoard gives you the structure of a powerful project tool with the calm of a workspace
                  you actually want to use every day.
                </p>
                <div className="lp-benefit-list">
                  {BENEFITS.map((item) => (
                    <div className="lp-benefit-item" key={item.label}>
                      <div className="lp-benefit-icon" aria-hidden="true">
                        <svg viewBox="0 0 24 24"><path d="m5 12 4 4 10-9" /></svg>
                      </div>
                      <div>
                        <h3>{item.label}</h3>
                        <p>{item.text}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lp-benefits-panel">
                <div className="lp-quote-card">
                  <div className="lp-quote-mark" aria-hidden="true">“</div>
                  <p className="lp-quote-text">
                    The best work happens when everyone knows what to do next. TaskBoard keeps your plan visible,
                    your priorities clear, and your team moving in the same direction.
                  </p>
                  <div className="lp-quote-footer">
                    <div className="lp-quote-author">
                      <span className="lp-quote-avatar">TB</span>
                      <div>
                        <div className="lp-quote-name">The TaskBoard way</div>
                        <div className="lp-quote-role">Clarity. Ownership. Progress.</div>
                      </div>
                    </div>
                    <div className="lp-quote-stars" aria-label="Five star experience">
                      <span>★</span><span>★</span><span>★</span><span>★</span><span>★</span>
                    </div>
                  </div>
                </div>
                <div className="lp-stats-row">
                  <div className="lp-stat"><div className="lp-stat-value">3</div><div className="lp-stat-label">Default columns to start fast</div></div>
                  <div className="lp-stat"><div className="lp-stat-value">1</div><div className="lp-stat-label">Shared board for your whole team</div></div>
                  <div className="lp-stat"><div className="lp-stat-value">0</div><div className="lp-stat-label">Clutter between you and done</div></div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-section lp-pricing" id="pricing">
          <div className="lp-container">
            <div className="lp-pricing-card">
              <div>
                <p className="lp-eyebrow"><span className="lp-eyebrow-dot" aria-hidden="true" />Pricing</p>
                <h2 className="lp-section-title">Simple, transparent, <span className="lp-title-serif">and ready to use.</span></h2>
                <p className="lp-section-lead">TaskBoard is available in this project with no paid plans or checkout flow. Create an account and start organizing your work right away.</p>
              </div>
              <div className="lp-pricing-side">
                <div className="lp-price-tag">
                  <span className="lp-price-amount">Free</span>
                  <span className="lp-price-note">for your workspace</span>
                </div>
                <ul className="lp-price-list">
                  <li><span className="lp-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12 4 4 10-9" /></svg></span><span>Unlimited personal boards</span></li>
                  <li><span className="lp-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12 4 4 10-9" /></svg></span><span>Team members, assignments & comments</span></li>
                  <li><span className="lp-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12 4 4 10-9" /></svg></span><span>Search, filters, labels & due dates</span></li>
                </ul>
                <button className="btn btn-primary lp-btn-primary lp-btn-lg" onClick={onGetStarted}>Create free account</button>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-cta">
          <div className="lp-container lp-cta-inner">
            <div>
              <h2>Bring clarity to your next project.</h2>
              <p>Set up your first board in minutes and give your team a better way to work.</p>
            </div>
            <button className="btn btn-primary lp-btn-primary lp-btn-lg" onClick={onGetStarted}>Get Started</button>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-container lp-footer-grid">
          <div className="lp-footer-brand">
            <div className="lp-brand lp-brand-static">
              <BrandMark />
              <span className="lp-brand-name">TaskBoard</span>
            </div>
            <p>A modern Kanban workspace for focused teams and organized work.</p>
          </div>
          <div className="lp-footer-col">
            <h4>Product</h4>
            <button onClick={() => goTo('features')}>Features</button>
            <button onClick={() => goTo('showcase')}>Product</button>
            <button onClick={() => goTo('pricing')}>Pricing</button>
          </div>
          <div className="lp-footer-col">
            <h4>Resources</h4>
            <button onClick={() => goTo('benefits')}>Why TaskBoard</button>
            <button onClick={onLogin}>Log in</button>
            <button onClick={onGetStarted}>Create account</button>
          </div>
          <div className="lp-footer-col">
            <h4>Get started</h4>
            <p className="lp-footer-note">Sign in to manage your boards, tasks, and team from one place.</p>
            <button className="lp-footer-cta" onClick={onGetStarted}>Open TaskBoard →</button>
          </div>
        </div>
        <div className="lp-container lp-footer-bottom">
          <span>© {new Date().getFullYear()} TaskBoard. All rights reserved.</span>
          <span className="lp-footer-muted">Built for clear, focused work.</span>
        </div>
      </footer>
    </div>
  );
}
