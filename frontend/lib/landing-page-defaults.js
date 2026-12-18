export const DEFAULT_LANDING_PAGE = {
  brandName: 'Visioner One',
  productName: 'Construction CRM',
  typography: {
    fontFamily: 'cormorant',
    baseSize: 'base',
    accent: 'serif-italic',
    lineHeight: 'normal',
  },
  theme: {
    accent: '#E9AD62',
    highlight: '#B5CC98',
    dark: '#142922',
    darkAlt: '#1B382F',
    paper: '#F5F3EE',
    surface: '#EEECE5',
    ink: '#17231F',
    muted: '#69766F',
    darkText: '#F8F6EF',
    darkMuted: '#D0D8CF',
  },
  nav: {
    platform: 'Platform',
    workflow: 'How it works',
    integrations: 'Integrations',
    pricing: 'Pricing',
    signIn: 'Sign in',
  },
  sections: {
    hero: true,
    trusted: true,
    demo: true,
    workflow: true,
    platform: true,
    moduleClips: true,
    integrations: true,
    testimonials: true,
    pricing: true,
    cta: true,
    footer: true,
  },
  sectionOrder: ['hero', 'trusted', 'demo', 'workflow', 'platform', 'moduleClips', 'integrations', 'testimonials', 'pricing', 'cta', 'footer'],
  customSections: [],
  sectionStyles: {},
  ambient: {
    enabled: true,
    secIndex: true,
    labels: {
      demo: 'Product clip',
      workflow: 'How it works',
      platform: 'Platform modules',
      moduleClips: 'Inside the modules',
      integrations: 'Integrations',
      testimonials: 'What teams say',
      pricing: 'Pricing',
      cta: 'A clearer way to build',
    },
  },
  hero: {
    eyebrow: 'CONSTRUCTION PROJECTS, CONNECTED',
    title: 'From first plan to final payment,',
    highlight: 'stay one step ahead.',
    description: 'Bring planning, drawings, procurement, quality checks and bill approvals into one calm, clear workspace — built around the way your sites really run.',
    primaryLabel: 'Explore the platform',
    secondaryLabel: 'Watch the clip',
  },
  trusted: {
    label: 'Trusted by builders, PMCs & vendor partners',
    items: ['Arvind Infra', 'Kalyani Constructions', 'Meridian Estates', 'Shakti Buildcon', 'Crest Homes', 'Vasanta Residency', 'Trident Realty', 'Anugraha Infra'],
  },
  demo: {
    eyebrow: 'Product clip',
    title: 'See Visioner One in action:',
    highlight: 'every bill traced.',
    captionTitle: 'Watch an abstract travel from quantity entry to payment.',
    caption: 'Work order, BOQ check, L1 approval, top sheet, release — in one continuous, fully traceable run. No signatures chased, no spreadsheets lost.',
    video: '/visioner-one-demo.mp4',
    poster: '/visioner-one-demo-poster.jpg',
    pill: 'Approval run · 9s',
    stats: [
      { title: '07 workflows', text: 'planning → bidding → drawings → BOQ → quality → bills → payment' },
      { title: '100% traceable', text: 'every bill, every approval, every debit note — one record' },
    ],
  },
  workflow: {
    eyebrow: 'NO MORE LOST IN BETWEEN',
    title: 'Clarity at every handoff.',
    description: 'Move work forward with a connected sequence — from the first plan to the final bill — while keeping the people, documents and decisions together.',
    steps: [
      { number: '01', title: 'Plan', text: 'Set project, tower and flat-level milestones.' },
      { number: '02', title: 'Prepare', text: 'Align drawings, budgets, BOQs and purchase.' },
      { number: '03', title: 'Deliver', text: 'Track execution, quality checks and inspections.' },
      { number: '04', title: 'Approve', text: 'Trace bills, decisions, invoices and payments.' },
    ],
  },
  platform: {
    eyebrow: 'ONE WORKSPACE. EVERY PHASE.',
    title: 'A better-built process, from plan to handover.',
    description: 'Keep the details that move a project forward in the same place — so every team can see what is next, what changed and what needs attention.',
    note: 'Designed for the details that keep a project moving.',
    modules: [
      { icon: 'calendar', title: 'Planning & scheduling', description: 'Map milestones, owners and dependencies. See what is on track before the site feels the delay.', accent: 'amber' },
      { icon: 'tender', title: 'Bidding & tenders', description: 'Compare bids, tender scope and vendor proposals while keeping each decision tied to the project.', accent: 'blue' },
      { icon: 'drawing', title: 'Drawings & revisions', description: 'Keep the latest drawing close to the work, with revision context your team can follow.', accent: 'blue' },
      { icon: 'budget', title: 'Budget & BOQ control', description: 'Connect budget heads, BOQs and work orders to understand commitments as they build.', accent: 'green' },
      { icon: 'cart', title: 'Purchase & vendors', description: 'Track purchase requests, orders and vendor commitments without losing the project context.', accent: 'purple' },
      { icon: 'shield', title: 'Quality & inspections', description: 'Record flat-wise checks, observations and close-outs as part of the delivery workflow.', accent: 'rose' },
      { icon: 'bill', title: 'Bill tracing & approvals', description: 'Follow RA bills through review, approval, invoice and payment with a clear activity trail.', accent: 'orange' },
    ],
    metrics: [
      { value: '01', label: 'shared project record' },
      { value: '07', label: 'connected workflows' },
      { value: '360°', label: 'visibility from site to office' },
    ],
    card: {
      enabled: true,
      kicker: 'Shared record · Tower 02',
      title: 'One record, already moving.',
      items: [
        { label: 'Planning & scheduling', meta: '68% · W12', pct: 68, tone: 'cyan' },
        { label: 'Bidding & tenders', meta: 'L1 · 3 bids scored', pct: 100, tone: 'amber' },
        { label: 'Drawings & revisions', meta: 'REV 04 · IFC', pct: 100, tone: 'green' },
        { label: 'Bill tracing & approvals', meta: 'WO-2211 · awaiting L2', pct: 78, tone: 'amber' },
      ],
      foot: 'Top sheet released ₹21,41,260 · GST-ready · one trail for site & accounts',
    },
  },
  moduleClips: {
    eyebrow: 'INSIDE THE MODULES',
    title: 'Watch the modules work.',
    description: 'Three short walkthroughs straight from the workspace — the screens your site office and tower team already live in.',
    items: [
      {
        kicker: 'PLANNING & SCHEDULING',
        title: 'Plan the tower before it rises.',
        description: 'W0–W24 milestone master with owners and dependencies — progress climbs live and the critical slip shows at week 12, weeks before the site feels it.',
        pill: 'Milestone master · 8s',
        video: '/visioner-one-planning.mp4',
        poster: '/visioner-one-planning-poster.jpg',
        metric: '68% overall progress · slab 4 milestone tracked',
      },
      {
        kicker: 'BIDDING & TENDERS',
        title: 'Compare bids. Keep the trail.',
        description: 'Three bids scored side by side against the BOQ — L1 auto-recommended at ₹79.60 L against budget, and WO-2211 raised in one click.',
        pill: 'Tender 12-KWT-TOWER2 · 8s',
        video: '/visioner-one-bidding.mp4',
        poster: '/visioner-one-bidding-poster.jpg',
        metric: 'L1 Crest Homes · −₹4.60 L vs budget · 98% scope match',
      },
      {
        kicker: 'DRAWINGS & REVISIONS',
        title: 'Every flat on the latest sheet.',
        description: 'Sheet A-104 revision-controlled end to end — REV 04 issued for construction, stamped and current, so site and office never read a stale print again.',
        pill: 'Sheet A-104 · REV 04 · 8s',
        video: '/visioner-one-drawings.mp4',
        poster: '/visioner-one-drawings-poster.jpg',
        metric: 'REV 04 · Issued for construction · APPROVED by project lead',
      },
    ],
    card: {
      enabled: true,
      kicker: 'Clip index · 3 walkthroughs',
      title: 'Eight seconds each.\nA full story every time.',
      items: [
        { title: 'Milestone master · W0–W24', text: 'Critical slip at week 12, flagged before the site feels it.', pill: '8s' },
        { title: 'Tender 12-KWT-TOWER2', text: 'Three bids scored vs BOQ — L1 Crest Homes at ₹79.60 L.', pill: '8s' },
        { title: 'Sheet A-104 · REV 04', text: 'Issued for construction — latest print, everywhere at once.', pill: '8s' },
      ],
      foot: 'Muted · autoplay in view · no signup wall',
    },
  },
  integrations: {
    eyebrow: 'Connects with',
    title: 'Plugs into the tools',
    highlight: 'your site office runs',
    description: 'BOQs in from Excel or CSV, approvals routed to WhatsApp, email and SMS, GST-ready top sheets out, and Tally export for your accounts team — without leaving the project record.',
    apps: ['Excel BOQ import', 'CSV upload', 'Email notifications', 'SMS alerts', 'WhatsApp updates', 'Tally export', 'GST top sheets', 'Role-based access'],
    relayKicker: 'Live trace · WO-2211',
    relayTitle: 'Vendor Abstract → Net Payment',
    relayNodes: [
      { title: 'Work Order', sub: 'WO-2211 · Tower 02 · BOQ verified', status: 'Done' },
      { title: 'Vendor Abstract', sub: 'item 04 · plaster 1,240 m² · GST 18%', status: 'Done' },
      { title: 'Approval Chain', sub: 'L1 approved → L2 routing · 14:04', status: 'Done' },
      { title: 'Top Sheet & Pay', sub: 'Net payable ₹21,41,260 released', status: 'Done' },
    ],
  },
  testimonials: {
    eyebrow: 'What teams say',
    title: 'Trusted on site,',
    highlight: 'loved in accounts.',
    description: 'From residential towers to PMC portfolios, teams use Visioner One to move faster without losing control.',
    items: [
      { quote: 'Every bill used to vanish between site and accounts. Now the trail is visible to every stakeholder — no chasing, no guesswork.', name: 'Ramesh Iyer', role: 'Project Director · Arvind Infra', initials: 'RI' },
      { quote: 'BOQ vs actual reconciliation dropped from weeks to days. The Top Sheet alone paid for the licence.', name: 'Nandini Rao', role: 'Cost Controller · Meridian Estates', initials: 'NR' },
      { quote: 'Approvals that sat unsigned for a week now close in hours. The site moves faster when the office is not the bottleneck.', name: 'Vikram Shetty', role: 'PMC Head · Vasanta PMC', initials: 'VS' },
      { quote: 'Flat inspections and snags used to live in WhatsApp groups. Now every observation is tracked to closure.', name: 'Ajay Patil', role: 'Site Engineer · Shakti Buildcon', initials: 'AP' },
      { quote: 'As a vendor, I can see exactly which abstract is pending at whose desk. Payment follow-ups dropped by half.', name: 'Suresh Nair', role: 'Vendor Partner · Crest Homes', initials: 'SN' },
      { quote: 'Retention, advances, debit notes — the math is always right, always traceable, always in Indian numbering.', name: 'Meera Kulkarni', role: 'Finance Manager · Kalyani Constructions', initials: 'MK' },
      { quote: 'Module switches mean we roll out one tower at a time. Zero disruption, instant adoption on site.', name: 'Raghav Menon', role: 'Managing Director · Anugraha Infra', initials: 'RM' },
      { quote: 'Planning to payment in one system. The audit trail closed our last statutory audit in two days.', name: 'Deepak Chawla', role: 'CFO · Trident Realty', initials: 'DC' },
    ],
    card: {
      enabled: true,
      kicker: 'Proof at a glance · verified',
      score: '4.8',
      scoreLabel: '/ 5 across 1,200+ site & office teams',
      stats: [
        { label: 'Approvals close in hours, not weeks', pct: 92, tone: 'green' },
        { label: 'Bills traced without chasing', pct: 89, tone: 'cyan' },
        { label: 'Would roll out to the next tower', pct: 96, tone: 'amber' },
      ],
      foot: '10 voices below · real towers · real RA bills',
    },
  },
  pricing: {
    eyebrow: 'Pricing',
    title: 'Honest pricing that',
    highlight: 'scales with you',
    description: 'Per user, per month. GST extra. Cancel any time — your project data exports with you.',
    monthlyLabel: 'Monthly',
    yearlyLabel: 'Yearly',
    saveBadge: '20% saved',
    mostPopular: 'Most popular',
    plans: [
      {
        name: 'Starter', cta: 'Start free trial', featured: false, desc: 'For a single project getting its paperwork in order.',
        monthlyAmount: '₹1,499', monthlyPer: 'per user / month', yearlyAmount: '₹14,390', yearlyPer: 'per user / year',
        features: ['1 active project · 3 towers', 'BOQ via Excel / CSV import', 'Budget & work order tracking', 'Email support'],
      },
      {
        name: 'Professional', cta: 'Open workspace', featured: true, desc: 'For builders running multiple towers and full bill approvals.',
        monthlyAmount: '₹2,999', monthlyPer: 'per user / month', yearlyAmount: '₹28,790', yearlyPer: 'per user / year',
        features: ['Everything in Starter', 'Approval chain with time limits', 'Debit notes & Top Sheet', 'WhatsApp + SMS notifications', 'Priority chat support'],
      },
      {
        name: 'Enterprise', cta: 'Talk to us', featured: false, desc: 'For PMCs and groups standardising many projects.',
        monthlyAmount: 'Custom', monthlyPer: 'tailored to your portfolio', yearlyAmount: 'Custom', yearlyPer: 'tailored to your portfolio',
        features: ['Everything in Professional', 'Dedicated account manager', 'On-premise deployment option', 'SLA + 24×7 support', 'SSO & custom integrations'],
      },
    ],
  },
  cta: {
    eyebrow: 'A CLEARER WAY TO BUILD',
    title: 'Put the whole project on the same page.',
    description: 'Keep your teams, contractors and project records moving together — with a clearer view from site planning to bill settlement.',
    buttonLabel: 'Open your workspace',
    linkLabel: 'Explore the workflows',
  },
  footer: {
    tagline: 'Project clarity, from planning to payment.',
    topLink: 'Back to top',
    copyright: '© 2026 Visioner One. Built for better project delivery.',
    columns: [
      { heading: 'Product', links: [
        { label: 'Platform', href: '#platform' },
        { label: 'How it works', href: '#workflow' },
        { label: 'Integrations', href: '#integrations' },
        { label: 'Pricing', href: '#pricing' },
        { label: 'Watch the clip', href: '#demo' },
      ] },
      { heading: 'Modules', links: [
        { label: 'Planning & scheduling', href: '#platform' },
        { label: 'Bidding & tenders', href: '#platform' },
        { label: 'Drawings & revisions', href: '#platform' },
        { label: 'Budget & BOQ control', href: '#platform' },
        { label: 'Bill tracing & approvals', href: '#platform' },
      ] },
      { heading: 'Company', links: [
        { label: 'Sign in', href: '/login' },
        { label: 'About', href: '#' },
        { label: 'Security', href: '#' },
        { label: 'Privacy', href: '#' },
        { label: 'Terms', href: '#' },
      ] },
    ],
  },
  seo: {
    title: '',
    description: '',
    keywords: 'construction CRM, construction project management software India, RA bill approval software, BOQ management, builder CRM, site inspection software',
    ogImage: '/visioner-one-demo-poster.jpg',
    canonical: '',
  },
};

export function mergeLandingPage(incoming) {
  const merge = (base, value) => {
    if (Array.isArray(base)) return Array.isArray(value) ? value : base;
    if (base && typeof base === 'object') {
      const result = { ...base };
      if (value && typeof value === 'object' && !Array.isArray(value)) {
        Object.keys(value).forEach((key) => {
          result[key] = key in base ? merge(base[key], value[key]) : value[key];
        });
      }
      return result;
    }
    return value ?? base;
  };
  return merge(DEFAULT_LANDING_PAGE, incoming);
}
