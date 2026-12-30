import { useEffect, useMemo, useRef, useState } from "react";
import "./admin-concepts.css";

type Concept = "commerce" | "premium";
type Screen = "dashboard" | "users" | "detail" | "orders" | "finance";
type User = { id: number; name: string; email: string; role: string; status: string; joined: string; artisan?: string };

const users: User[] = Array.from({ length: 63 }, (_, index) => {
  const id = 1001 + index;
  const artisan = index % 4 === 0 ? ["Adeyemi Leather Lab", "Nia Textiles", "Kora Studio"][index % 3] : undefined;
  return {
    id,
    name: artisan || ["Amaka Okoye", "Tunde Bello", "Mariam Yusuf", "Chinedu Eze"][index % 4],
    email: `demo.user${index + 1}@moe.test`,
    role: artisan ? "Artisan" : index % 5 === 0 ? "Admin" : "Customer",
    status: index % 7 === 0 ? "Suspended" : "Active",
    joined: `2026-${String((index % 9) + 1).padStart(2, "0")}-${String((index % 25) + 1).padStart(2, "0")}`,
    artisan,
  };
});

const navGroups = [
  { label: "Overview", items: [{ id: "dashboard", label: "Dashboard" }] },
  { label: "People", items: [{ id: "users", label: "Users" }, { id: "artisans", label: "Artisans" }] },
  { label: "Commerce", items: [{ id: "orders", label: "Orders" }, { id: "products", label: "Products" }, { id: "detail", label: "Artisan detail" }] },
  { label: "Finance", items: [{ id: "finance", label: "Finance case" }] },
];

function Metric({ label, value, tone = "default" }: { label: string; value: string; tone?: string }) {
  return <div className={`concept-metric concept-metric-${tone}`}><span>{label}</span><strong>{value}</strong></div>;
}

export default function AdminConcepts() {
  const [concept, setConcept] = useState<Concept>("commerce");
  const [screen, setScreen] = useState<Screen>("dashboard");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState("All roles");
  const [status, setStatus] = useState("All statuses");
  const [period, setPeriod] = useState("Any date");
  const [sort, setSort] = useState("Newest");
  const [pageSize, setPageSize] = useState(10);
  const [page, setPage] = useState(1);
  const [demoState, setDemoState] = useState<"ready" | "empty" | "unavailable">("ready");
  const [expanded, setExpanded] = useState<string[]>(["Overview", "People", "Commerce", "Finance"]);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const filtered = useMemo(() => users.filter((user) => {
    const text = `${user.name} ${user.email} ${user.id} ${user.artisan || ""}`.toLowerCase();
    const withinPeriod = period === "Any date" || (period === "Last 30 days" ? user.id >= 1050 : user.id >= 1025);
    return withinPeriod && (!query || text.includes(query.toLowerCase())) && (role === "All roles" || user.role === role) && (status === "All statuses" || user.status === status);
  }).sort((a, b) => sort === "Name" ? a.name.localeCompare(b.name) : b.id - a.id), [query, role, status, sort, period]);
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pages);
  const shown = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const reset = (fn: (value: string) => void, value: string) => { fn(value); setPage(1); };
  const isPremium = concept === "premium";
  const toggleGroup = (label: string) => setExpanded((old) => old.includes(label) ? old.filter((x) => x !== label) : [...old, label]);
  const closeMobileNav = () => {
    setMobileOpen(false);
    window.setTimeout(() => menuButtonRef.current?.focus(), 0);
  };
  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMobileNav();
    };
    document.addEventListener("keydown", onKeyDown);
    window.setTimeout(() => closeButtonRef.current?.focus(), 0);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen]);
  const navigate = (id: string) => { if (["dashboard", "users", "detail", "orders", "finance"].includes(id)) setScreen(id as Screen); closeMobileNav(); };

  return <main className={`concept-shell concept-${concept}`} data-testid="prototype-admin">
    <aside className={`concept-sidebar ${mobileOpen ? "is-open" : ""}`} role={mobileOpen ? "dialog" : undefined} aria-modal={mobileOpen ? "true" : undefined} aria-label="Prototype navigation">
      <div className="concept-brand"><span className="concept-mark">M</span><div><strong>MOE Africa</strong><small>Admin studio</small></div><button ref={closeButtonRef} className="concept-close" onClick={closeMobileNav} aria-label="Close navigation">×</button></div>
      <div className="concept-fixture">Synthetic design fixture · no live data</div>
      <nav aria-label="Prototype navigation">{navGroups.map((group) => <section key={group.label}>
        <button className="concept-group" onClick={() => toggleGroup(group.label)} aria-expanded={expanded.includes(group.label)}>{group.label}<span>{expanded.includes(group.label) ? "−" : "+"}</span></button>
        {expanded.includes(group.label) && group.items.map((item) => <button key={item.id} data-testid={`prototype-nav-${item.id}`} className={`concept-nav-item ${screen === item.id ? "active" : ""}`} onClick={() => navigate(item.id)}>{item.label}{item.id === "finance" && <em>Read only</em>}</button>)}
      </section>)}</nav>
      <div className="concept-sidebar-foot">Concept {isPremium ? "B" : "A"}<span>Prototype only</span></div>
    </aside>
    {mobileOpen && <button className="concept-scrim" onClick={closeMobileNav} aria-label="Close navigation overlay" />}
    <div className="concept-main">
      <header className="concept-topbar"><button ref={menuButtonRef} className="concept-menu" data-testid="prototype-mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open navigation">☰</button><div><span className="concept-eyebrow">Admin workspace / Prototype</span><h1>{screen === "dashboard" ? "Good morning, Amaka" : screen === "users" ? "Users" : screen === "detail" ? "Artisan detail" : screen === "orders" ? "Orders" : "Finance overview"}</h1></div><div className="concept-switch" data-testid="prototype-concept-switch"><span>Concept</span><button data-testid="prototype-concept-a" className={!isPremium ? "selected" : ""} onClick={() => setConcept("commerce")}>A · Commerce</button><button data-testid="prototype-concept-b" className={isPremium ? "selected" : ""} onClick={() => setConcept("premium")}>B · Premium</button></div></header>
      {screen === "dashboard" && <Dashboard onNavigate={() => navigate("users")} premium={isPremium} demoState={demoState} setDemoState={setDemoState} />}
      {screen === "users" && <UsersDirectory query={query} setQuery={setQuery} role={role} setRole={setRole} status={status} setStatus={setStatus} period={period} setPeriod={setPeriod} sort={sort} setSort={setSort} pageSize={pageSize} setPageSize={setPageSize} page={currentPage} pages={pages} shown={shown} filteredLength={filtered.length} setPage={setPage} reset={reset} />}
      {screen === "detail" && <ArtisanDetail />}
      {screen === "orders" && <OrdersConcept />}
      {screen === "finance" && <FinanceCase />}
    </div>
  </main>;
}

function UsersDirectory({ query, setQuery, role, setRole, status, setStatus, period, setPeriod, sort, setSort, pageSize, setPageSize, page, pages, shown, filteredLength, setPage, reset }: any) {
  return <section className="concept-content"><div className="concept-page-heading"><div><span className="concept-eyebrow">People / directory</span><h2>Users management</h2><p>Search the complete synthetic directory and keep role access visible at a glance.</p></div><button className="concept-primary">Invite user</button></div><div className="concept-toolbar"><input data-testid="prototype-user-search" value={query} onChange={(e) => reset(setQuery, e.target.value)} placeholder="Search name, email or ID" aria-label="Search users" /><select data-testid="prototype-role-filter" value={role} onChange={(e) => reset(setRole, e.target.value)}><option>All roles</option><option>Customer</option><option>Artisan</option><option>Admin</option></select><select data-testid="prototype-status-filter" value={status} onChange={(e) => reset(setStatus, e.target.value)}><option>All statuses</option><option>Active</option><option>Suspended</option></select><select data-testid="prototype-date-filter" value={period} onChange={(e) => reset(setPeriod, e.target.value)}><option>Any date</option><option>Last 30 days</option><option>Last 90 days</option></select><select value={sort} onChange={(e) => reset(setSort, e.target.value)} aria-label="Sort users"><option>Newest</option><option>Name</option></select></div><div className="concept-table-meta"><span data-testid="prototype-users-total">Displaying {filteredLength ? (page - 1) * pageSize + 1 : 0}–{Math.min(page * pageSize, filteredLength)} of {filteredLength} records</span><label>Rows <select data-testid="prototype-page-size" value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }}><option value="10">10</option><option value="20">20</option><option value="50">50</option><option value="100">100</option></select></label></div><div className="concept-table-wrap"><table data-testid="prototype-users-table"><thead><tr><th>User</th><th>Role</th><th>Status</th><th>Joined</th><th>Action</th></tr></thead><tbody>{shown.map((user: User) => <tr key={user.id}><td><strong>{user.name}</strong>{user.artisan && <small>{user.artisan} · Artisan ID #{user.id}</small>}<small>{user.email} · User #{user.id}</small></td><td><span className="concept-badge">{user.role}</span></td><td><span className={`concept-status ${user.status.toLowerCase()}`}>{user.status}</span></td><td>{user.joined}</td><td><button className="concept-link">View details</button></td></tr>)}</tbody></table>{!shown.length && <div className="concept-empty">No users found. Try a broader search.</div>}</div><Pagination page={page} pages={pages} setPage={setPage} /></section>;
}

function ArtisanDetail() {
  return <section className="concept-content"><div className="concept-page-heading"><div><span className="concept-eyebrow">People / artisans / synthetic record</span><h2>Adeyemi Leather Lab</h2><p>Artisan ID #204 · User ID #1001 · Active</p></div><span className="concept-status active">Verified profile</span></div><div className="concept-detail-grid"><div className="concept-panel"><span className="concept-eyebrow">Identity and status</span><h3>Craft-led leather studio</h3><dl className="concept-definition"><dt>Business name</dt><dd>Adeyemi Leather Lab</dd><dt>Location</dt><dd>Lagos, Nigeria</dd><dt>Products</dt><dd>18 published · 2 awaiting review</dd><dt>Joined</dt><dd>12 March 2026</dd></dl></div><div className="concept-panel"><span className="concept-eyebrow">Contextual actions</span><h3>Permitted next steps</h3><button className="concept-primary">Review documents</button><button className="concept-secondary">Open products</button><p className="concept-muted">Financial mutations are not shown in this synthetic detail concept.</p></div></div><div className="concept-panel"><div className="concept-panel-head"><div><span className="concept-eyebrow">Related records</span><h3>Products and revisions</h3></div><span className="concept-count">20 records</span></div><div className="concept-record"><strong>Card Holder Mini</strong><span>Approved · Awaiting approval</span><small>Revision submitted 16 Dec 2026</small></div><div className="concept-record"><strong>Travel Wallet</strong><span>Approved</span><small>Last updated 08 Dec 2026</small></div></div><div className="concept-panel"><span className="concept-eyebrow">Audit history</span><h3>Recent activity</h3><div className="concept-timeline"><p><strong>Product revision submitted</strong><small>16 Dec 2026 · Synthetic event</small></p><p><strong>Document review completed</strong><small>10 Dec 2026 · Synthetic event</small></p></div></div></section>;
}

function OrdersConcept() {
  const seedOrders = [
    { ref: "TEST-88BD3E24", product: "Card Holder Mini", customer: "Demo customer", artisan: "Adeyemi Leather Lab", amount: "₦7,000", payment: "Simulated", fulfilment: "In production" },
    { ref: "MOE-2026-1048", product: "Travel Wallet", customer: "Kemi Balogun", artisan: "Nia Textiles", amount: "₦18,500", payment: "Paid", fulfilment: "Readiness review" },
    { ref: "MOE-2026-1047", product: "Ankara Buba", customer: "Tunde Bello", artisan: "Kora Studio", amount: "₦42,000", payment: "Paid", fulfilment: "Delivered" },
    { ref: "MOE-2026-1046", product: "Leather Tote", customer: "Mariam Yusuf", artisan: "Adeyemi Leather Lab", amount: "₦31,000", payment: "Paid", fulfilment: "Awaiting dispatch" },
  ];
  const orders = Array.from({ length: 24 }, (_, index) => seedOrders[index % seedOrders.length]);
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const shown = orders.slice((page - 1) * pageSize, page * pageSize);
  const pages = Math.ceil(orders.length / pageSize);
  return <section className="concept-content concept-orders"><div className="concept-page-heading"><div><span className="concept-eyebrow">Commerce / operations</span><h2>Orders</h2><p>Scan payment and fulfilment state together, then open the full record when context is needed.</p></div><span className="concept-count">{orders.length} synthetic records</span></div><div className="concept-toolbar"><input placeholder="Search order, customer, artisan or product" aria-label="Search orders" /><select aria-label="Payment status"><option>All payment statuses</option><option>Paid</option><option>Simulated</option></select><select aria-label="Fulfilment status"><option>All fulfilment statuses</option><option>Readiness review</option><option>In production</option><option>Delivered</option></select><button className="concept-secondary">Clear filters</button></div><div className="concept-table-meta"><span>Displaying {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, orders.length)} of {orders.length} records</span><label>Rows <select aria-label="Order page size"><option>10</option><option>20</option><option>50</option></select></label></div><div className="concept-table-wrap concept-order-table"><table><thead><tr><th>Order</th><th>Product</th><th>Customer / artisan</th><th>Amount</th><th>Payment</th><th>Fulfilment</th><th>Action</th></tr></thead><tbody>{shown.map((order, index) => <tr key={`${order.ref}-${index}`}><td><strong>{order.ref}</strong>{order.ref.startsWith("TEST") && <span className="concept-simulated">SIMULATED</span>}</td><td>{order.product}</td><td><strong>{order.customer}</strong><small>{order.artisan}</small></td><td>{order.amount}</td><td><span className={`concept-status ${order.payment === "Simulated" ? "simulated" : "paid"}`}>{order.payment}</span></td><td><span className="concept-status active">{order.fulfilment}</span></td><td><button className="concept-link">View details</button></td></tr>)}</tbody></table></div><div className="concept-order-mobile">{shown.map((order, index) => <article className="concept-panel" key={`${order.ref}-mobile-${index}`}><div className="concept-record-head"><div><strong>{order.ref}</strong>{order.ref.startsWith("TEST") && <span className="concept-simulated">SIMULATED</span>}</div><button className="concept-link">View details</button></div><h3>{order.product}</h3><p className="concept-muted">{order.customer} · {order.artisan}</p><div className="concept-order-meta"><span><small>Amount</small>{order.amount}</span><span><small>Payment</small>{order.payment}</span><span><small>Fulfilment</small>{order.fulfilment}</span></div></article>)}</div><Pagination page={page} pages={pages} setPage={setPage} /></section>;
}

function FinanceCase() {
  return <section className="concept-content concept-finance"><div className="concept-page-heading"><div><span className="concept-eyebrow">Finance / read-only oversight</span><h2>Finance overview</h2><p>Review case ownership and stage progress. Actions remain capability-aware and non-operational in this prototype.</p></div><span className="concept-count">Synthetic workspace</span></div><div className="concept-finance-summary"><Metric label="Awaiting approval" value="3" tone="alert" /><Metric label="Transfers to record" value="2" /><Metric label="Awaiting verification" value="1" /><Metric label="Completed this month" value="18" /></div><div className="concept-toolbar"><select aria-label="Finance queue"><option>All queues</option><option>Funding approval</option><option>Transfer recording</option><option>Verification</option></select><select aria-label="Assignment"><option>All assignments</option><option>Unclaimed</option><option>My assigned cases</option></select><button className="concept-secondary">Clear filters</button></div><div className="concept-finance-layout"><div className="concept-panel"><div className="concept-panel-head"><div><span className="concept-eyebrow">Case queue</span><h3>Awaiting funding approval</h3></div><span className="concept-count">3 cases</span></div>{["TEST-88BD3E24 · Card Holder Mini", "MOE-2026-1048 · Travel Wallet", "MOE-2026-1044 · Leather Tote"].map((item, i) => <button className="concept-case-row" key={item}><span><strong>{item}</strong><small>{i === 0 ? "Adeyemi Leather Lab · Artisan #204" : "Unclaimed · Readiness approved"}</small></span><b>{i === 0 ? "₦3,000" : "View case"}</b></button>)}</div><div className="concept-panel"><span className="concept-eyebrow">Selected case</span><h3>TEST-88BD3E24</h3><dl className="concept-definition"><dt>Product</dt><dd>Card Holder Mini</dd><dt>Artisan</dt><dd>Adeyemi Leather Lab · Artisan ID #204</dd><dt>Stage</dt><dd>Funding approval · Claimed by demo staff #95</dd><dt>Evidence</dt><dd>Readiness assessment v2</dd></dl><div className="concept-steps"><span className="done">Readiness approved</span><span className="current">Funding approval</span><span>Transfer recording</span><span>Independent verification</span></div><p className="concept-muted">Read-only oversight. Approval, transfer and verification controls appear only to their assigned capabilities.</p><button className="concept-secondary" disabled>View case details</button></div></div><div className="concept-panel"><div className="concept-panel-head"><div><span className="concept-eyebrow">Audit history</span><h3>Case activity</h3></div><span className="concept-count">3 events</span></div><div className="concept-timeline"><p><strong>Case claimed</strong><small>16 Dec 2026 · Synthetic event · staff #95</small></p><p><strong>Readiness approved</strong><small>15 Dec 2026 · Synthetic event · admin #9</small></p></div></div></section>;
}

function Dashboard({ onNavigate, premium, demoState, setDemoState }: { onNavigate: () => void; premium: boolean; demoState: "ready" | "empty" | "unavailable"; setDemoState: (state: "ready" | "empty" | "unavailable") => void }) {
  return <section className="concept-content"><div className="concept-hero"><div><span className="concept-eyebrow">Tuesday, 16 December 2026</span><h2>Marketplace at a glance</h2><p>Prioritise the work that keeps the marketplace moving.</p></div><button className="concept-primary" onClick={onNavigate}>View users</button></div><div className="concept-state-strip" aria-label="Synthetic state examples"><span>State examples</span><button className={demoState === "ready" ? "active" : ""} onClick={() => setDemoState("ready")}>Ready</button><button className={demoState === "empty" ? "active" : ""} onClick={() => setDemoState("empty")}>Empty</button><button className={demoState === "unavailable" ? "active" : ""} onClick={() => setDemoState("unavailable")}>Unavailable</button></div>{demoState === "empty" ? <div className="concept-empty concept-panel">No operational items are available in this synthetic state.</div> : demoState === "unavailable" ? <div className="concept-unavailable concept-panel">Activity metrics are temporarily unavailable. No demonstration values are substituted.</div> : <><div className="concept-metrics"><Metric label="Gross merchandise value" value="₦2.48m" tone="accent" /><Metric label="Orders this month" value="184" /><Metric label="Active artisans" value="207" /><Metric label="Awaiting attention" value="12" tone="alert" /></div><div className="concept-grid"><div className="concept-panel attention"><div className="concept-panel-head"><div><span className="concept-eyebrow">Attention required</span><h3>Keep the queue moving</h3></div><span className="concept-count">12 open</span></div>{["8 product revisions awaiting review", "3 artisans need document review", "1 delivery dispute needs a response"].map((item) => <button className="concept-queue" key={item}><span className="queue-dot" />{item}<span>→</span></button>)}</div><div className="concept-panel"><div className="concept-panel-head"><div><span className="concept-eyebrow">Marketplace activity</span><h3>Recent signals</h3></div></div><div className="concept-bars">{[42, 68, 51, 84, 62, 92, 75].map((height, i) => <span key={i} style={{ height: `${height}%` }} />)}</div><div className="concept-chart-labels"><span>Mon</span><span>Sun</span></div><p className="concept-muted">Orders are trending upward this week.</p></div></div><div className="concept-panel activity"><div className="concept-panel-head"><div><span className="concept-eyebrow">Recent activity</span><h3>What changed today</h3></div><button className="concept-link">View all activity</button></div>{["Adeyemi Leather Lab submitted a product revision", "A customer completed delivery confirmation", "New artisan profile is ready for review"].map((item, i) => <div className="concept-activity" key={item}><span>{String(i + 1).padStart(2, "0")}</span><p>{item}<small>Today · Synthetic event</small></p></div>)}</div></>}<p className="concept-footnote">{premium ? "Concept B: craft-led context and calm decision making." : "Concept A: compact operational control for high-volume work."}</p></section>;
}

function Pagination({ page, pages, setPage }: { page: number; pages: number; setPage: (p: number) => void }) {
  const numbers = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => n === 1 || n === pages || Math.abs(n - page) <= 1);
  return <div className="concept-pagination"><button data-testid="prototype-page-first" disabled={page === 1} onClick={() => setPage(1)}>First</button><button data-testid="prototype-page-prev" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button>{numbers.map((n, i) => <span key={n}>{i > 0 && n - numbers[i - 1] > 1 && <span className="ellipsis">…</span>}<button data-testid={`prototype-page-number-${n}`} className={n === page ? "current" : ""} onClick={() => setPage(n)}>{n}</button></span>)}<button data-testid="prototype-page-next" disabled={page === pages} onClick={() => setPage(page + 1)}>Next</button><button data-testid="prototype-page-last" disabled={page === pages} onClick={() => setPage(pages)}>Last</button></div>;
}
