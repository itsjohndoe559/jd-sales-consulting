'use client';

import { useMemo, useState } from 'react';
import { money, dateTime, relativeDay, BUSINESS_TIMEZONE } from '@/lib/format';
import { contactLinks, contactString, prettyContact, type ContactType } from '@/lib/orders';
import type { CustomerStats, CustomerSummary } from '@/lib/customerStats';
import type { TrendOrder } from '@/lib/customerTrends';
import type { CustomerTier } from '@/lib/tiers';
import CustomerTrends from './CustomerTrends';
import TierChip, { TIER_TITLE } from './TierChip';
import { StatusPill } from './OrdersClient';
import { ContactBadge } from './order/OrderUI';
import { Stars } from './order/ReviewCard';
import { Avatar, EmptyState, Icon, MeterBar, PageHeader, Panel, PanelHeader, Segmented, Tabs, type IconName } from './admin/ui';

type Sort = 'spent' | 'orders' | 'recent' | 'newest';
type Tab = 'customers' | 'trends';
const TIER_ORDER: CustomerTier[] = ['vip', 'regular', 'new', 'not_verified'];
const TIER_DOT: Record<CustomerTier, string> = { vip: '#F5C542', regular: '#1FAE74', new: '#38BDF8', not_verified: '#C8202F' };

const SORTS: { key: Sort; label: string }[] = [
  { key: 'spent', label: 'Top Spenders' },
  { key: 'orders', label: 'Most Orders' },
  { key: 'recent', label: 'Last Ordered' },
  { key: 'newest', label: 'Newest' },
];

const CONTACT_NAMES: Record<ContactType, string> = { phone: 'Phone', ig: 'Instagram', snap: 'Snapchat' };

function titleCase(name: string) {
  return name.trim().replace(/\s+/g, ' ').replace(/(^|[\s'-])(\p{L})/gu, (_, p, c) => p + c.toUpperCase());
}

/** "Nov 9, 2026" (Pacific). */
function niceDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: BUSINESS_TIMEZONE });
}

const daysAgo = relativeDay; // Pacific calendar days

export default function CustomersClient({ stats, trends }: { stats: CustomerStats; trends: TrendOrder[] }) {
  const [tab, setTab] = useState<Tab>('customers');
  const [tier, setTier] = useState<CustomerTier | null>(null);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('spent');
  const [openId, setOpenId] = useState<string | null>(null);
  const [showReviews, setShowReviews] = useState(false);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^@/, '');
    let rows = tier ? stats.customers.filter((c) => c.tier === tier) : stats.customers;
    if (q) {
      const digits = q.replace(/\D/g, '');
      rows = rows.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.contact.toLowerCase().includes(q) ||
          (digits.length >= 3 && c.contactType === 'phone' && c.contact.includes(digits))
      );
    }
    const t = (iso: string | null) => (iso ? new Date(iso).getTime() : 0);
    return [...rows].sort((a, b) =>
      sort === 'spent'
        ? b.spent - a.spent || b.orders - a.orders
        : sort === 'orders'
        ? b.orders - a.orders || b.spent - a.spent
        : sort === 'recent'
        ? t(b.lastOrderAt) - t(a.lastOrderAt)
        : t(b.joinedAt) - t(a.joinedAt)
    );
  }, [stats.customers, query, sort, tier]);

  const tierCounts = useMemo(() => {
    const n: Record<CustomerTier, number> = { vip: 0, regular: 0, new: 0, not_verified: 0 };
    for (const c of stats.customers) if (c.tier) n[c.tier] += 1;
    return n;
  }, [stats.customers]);

  const mixTotal = stats.contactMix.phone + stats.contactMix.ig + stats.contactMix.snap || 1;
  const maxItem = Math.max(1, ...stats.topItems.map((i) => i.qty));
  const maxCity = Math.max(1, ...stats.topCities.map((c) => c.orders));

  return (
    <div className="max-w-6xl">
      <PageHeader title="Customers" sub={<span>{stats.totalCustomers} Accounts From The Order Page</span>} />

      <div className="mb-6">
        <Tabs<Tab>
          options={[
            { key: 'customers', label: 'Customers', count: stats.totalCustomers },
            { key: 'trends', label: 'Trends' },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      {tab === 'trends' ? (
        <CustomerTrends orders={trends} />
      ) : (
        <div className="flex flex-col gap-5">
          {/* Metrics bar */}
          <Panel pad={false}>
            <div className="grid grid-cols-2 lg:grid-cols-4">
              <Metric
                i={0}
                icon="users"
                label="Customers"
                value={String(stats.totalCustomers)}
                foot={stats.newThisWeek ? <span className="text-[#3ddc97]">+{stats.newThisWeek} This Week</span> : 'No New This Week'}
              />
              <Metric i={1} icon="repeat" label="Repeat Customers" value={String(stats.repeatCustomers)} foot={`${Math.round(stats.repeatRate * 100)}% Come Back`} bar={stats.repeatRate} />
              <Metric i={2} icon="receipt" label="Avg Order" value={money(stats.avgOrderValue)} foot={`${stats.avgOrdersPerCustomer.toFixed(1)} Orders Per Customer`} />
              <Metric i={3} icon="dollar" label="Customer Sales" value={money(stats.totalSpent)} foot="Not Counting Cancelled" />
            </div>
          </Panel>

          {/* Breakdowns */}
          <div className="grid md:grid-cols-3 gap-5">
            <Panel>
              <PanelHeader title="How They Reach Us" icon="message" />
              <div className="flex flex-col gap-3.5">
                {(['phone', 'snap', 'ig'] as ContactType[]).map((t) => {
                  const n = stats.contactMix[t];
                  const share = n / mixTotal;
                  return (
                    <div key={t} className="flex items-center gap-3 text-sm">
                      <ContactBadge type={t} size={26} />
                      <div className="flex-1 min-w-0">
                        <div className="flex justify-between mb-1.5">
                          <span className="font-medium">{CONTACT_NAMES[t]}</span>
                          <span className="tabular text-white/50 text-xs">
                            {n} · {Math.round(share * 100)}%
                          </span>
                        </div>
                        <MeterBar pct={share} color="bg-[#1FAE74]" />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Panel>
            <RankPanel title="Top Items" icon="flame" rows={stats.topItems.map((i) => ({ label: i.tag, value: `${i.qty} Sold`, pct: i.qty / maxItem }))} color="bg-jdred" />
            <RankPanel title="Top Cities" icon="pin" rows={stats.topCities.map((c) => ({ label: c.city, value: `${c.orders} Order${c.orders === 1 ? '' : 's'}`, pct: c.orders / maxCity }))} color="bg-[#338ced]" />
          </div>

          {/* Reviews */}
          <Panel>
            <PanelHeader
              title="Reviews"
              icon="star"
              sub={stats.reviewCount ? `${stats.reviewCount} Review${stats.reviewCount === 1 ? '' : 's'}${stats.lowReviews ? ` · ${stats.lowReviews} Low` : ''}` : undefined}
              right={
                stats.reviewCount > 0 && stats.avgRating !== null ? (
                  <div className="flex items-center gap-2.5">
                    <span className="text-3xl font-semibold tabular tracking-tight">{stats.avgRating.toFixed(1)}</span>
                    <Stars rating={Math.round(stats.avgRating)} size={18} />
                  </div>
                ) : undefined
              }
            />
            {stats.recentReviews.length === 0 ? (
              <div className="text-sm text-white/45">No Reviews Yet. Customers Can Rate An Order Once It&apos;s Delivered.</div>
            ) : !showReviews ? (
              <ShowMore onClick={() => setShowReviews(true)} label="View Reviews" />
            ) : (
              <>
              <div className="grid md:grid-cols-2 gap-3">
                {stats.recentReviews.map((r, i) => (
                  <div key={i} className={`rounded-xl border px-4 py-3 ${r.rating <= 2 ? 'border-jdred/30 bg-jdred/[0.05]' : 'border-white/[0.06] bg-white/[0.02]'}`}>
                    <div className="flex items-center gap-2.5">
                      <Avatar name={titleCase(r.customerName) || 'C'} size={28} tone={r.rating <= 2 ? 'red' : 'gray'} />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold truncate">{titleCase(r.customerName) || 'Customer'}</div>
                        <div className="text-[11px] text-white/40">
                          {r.orderNumber ? `#${r.orderNumber} · ` : ''}
                          {dateTime(r.createdAt)}
                        </div>
                      </div>
                      <Stars rating={r.rating} size={13} />
                    </div>
                    {r.feedback && <p className="text-sm text-white/65 mt-2 leading-snug">&ldquo;{r.feedback}&rdquo;</p>}
                  </div>
                ))}
              </div>
              <ShowMore onClick={() => setShowReviews(false)} label="Hide Reviews" up />
              </>
            )}
          </Panel>

          {/* Directory */}
          <Panel pad={false} className="overflow-hidden">
            <div className="p-4 md:p-5 flex flex-col gap-3 border-b border-white/[0.06]">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => setTier(null)}
                  className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    tier === null ? 'bg-white text-ink border-white' : 'border-white/10 text-white/60 hover:border-white/25'
                  }`}
                >
                  All <span className="tabular opacity-60">{stats.totalCustomers}</span>
                </button>
                {TIER_ORDER.map((t) => (
                  <button
                    key={t}
                    onClick={() => setTier(tier === t ? null : t)}
                    aria-pressed={tier === t}
                    className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      tier === t ? 'bg-white text-ink border-white' : 'border-white/10 text-white/70 hover:border-white/25'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full" style={{ background: TIER_DOT[t] }} />
                    {TIER_TITLE[t]}
                    <span className="tabular opacity-60">{tierCounts[t]}</span>
                  </button>
                ))}
              </div>
              <div className="flex flex-col md:flex-row gap-2">
                <label className="flex-1 relative">
                  <Icon name="search" size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/35" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search Name, Phone Or @Username"
                    className="w-full bg-black/25 border border-white/[0.08] rounded-xl pl-10 pr-4 py-2.5 text-sm placeholder:text-white/30 focus:outline-none focus:border-white/25"
                  />
                </label>
                <Segmented options={SORTS} value={sort} onChange={setSort} size="sm" />
              </div>
            </div>

            {list.length === 0 ? (
              <EmptyState
                icon="users"
                title={stats.totalCustomers === 0 ? 'No Customers Yet' : 'No Customers Match'}
                sub={stats.totalCustomers === 0 ? 'Accounts are made when someone places an order.' : 'Try a different search or tier.'}
              />
            ) : (
              <>
                <div className="hidden md:grid grid-cols-[1fr_5rem_7rem_6rem_7rem_1.25rem] gap-4 px-5 py-2.5 text-[11px] font-medium text-white/40 border-b border-white/[0.06]">
                  <span>Customer</span>
                  <span className="text-right">Orders</span>
                  <span className="text-right">Spent</span>
                  <span className="text-right">Avg</span>
                  <span className="text-right">Last Order</span>
                  <span />
                </div>
                {list.map((c, idx) => (
                  <CustomerRow
                    key={c.id}
                    c={c}
                    rank={sort === 'spent' && !query && !tier ? idx + 1 : null}
                    open={openId === c.id}
                    onToggle={() => setOpenId(openId === c.id ? null : c.id)}
                  />
                ))}
              </>
            )}
          </Panel>
          <p className="text-[11px] text-white/35 px-1 leading-relaxed">
            Orders + spent count everything except cancelled orders. Past phone-number orders were linked when accounts launched. Tiers: VIP = top 5
            spenders + top 5 by orders, REGULAR = 3+ orders, NEW = no delivered order yet, NOT VERIFIED = cancelled as Not Verified with no delivery.
          </p>
        </div>
      )}
    </div>
  );
}

function Metric({ i, icon, label, value, foot, bar }: { i: number; icon: IconName; label: string; value: string; foot: React.ReactNode; bar?: number }) {
  const borders = [i % 2 === 1 ? 'border-l' : '', i >= 2 ? 'border-t lg:border-t-0' : '', i > 0 ? 'lg:border-l' : ''].join(' ');
  return (
    <div className={`p-5 border-white/[0.06] ${borders}`}>
      <div className="flex items-center gap-1.5 text-xs text-white/45">
        <Icon name={icon} size={13} />
        {label}
      </div>
      <div className="text-[26px] font-semibold tabular tracking-tight mt-1.5 leading-none">{value}</div>
      {bar !== undefined && (
        <div className="mt-3 max-w-[160px]">
          <MeterBar pct={bar} color="bg-[#1FAE74]" />
        </div>
      )}
      <div className="text-xs text-white/45 mt-2">{foot}</div>
    </div>
  );
}

function ShowMore({ onClick, label, up }: { onClick: () => void; label: string; up?: boolean }) {
  return (
    <button
      onClick={onClick}
      className="mt-3 w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.02] py-2 text-xs font-semibold text-white/70 hover:bg-white/[0.05] hover:text-white transition-colors"
    >
      {label}
      <Icon name="chevronDown" size={14} className={up ? 'rotate-180' : ''} />
    </button>
  );
}

function RankPanel({ title, icon, rows, color }: { title: string; icon: IconName; rows: { label: string; value: string; pct: number }[]; color: string }) {
  const [all, setAll] = useState(false);
  const shown = all ? rows.slice(0, 10) : rows.slice(0, 3);
  return (
    <Panel>
      <PanelHeader title={title} icon={icon} />
      {rows.length === 0 ? (
        <div className="text-sm text-white/40">Nothing Yet</div>
      ) : (
        <ol className="flex flex-col gap-3">
          {shown.map((r, i) => (
            <li key={r.label} className="flex items-center gap-3 text-sm">
              <span className={`w-5 text-center text-xs font-bold tabular ${i === 0 ? 'text-[#F5C542]' : 'text-white/35'}`}>{i + 1}</span>
              <div className="flex-1 min-w-0">
                <div className="flex justify-between gap-2 mb-1.5">
                  <span className="truncate font-medium">{r.label}</span>
                  <span className="text-white/50 tabular text-xs shrink-0">{r.value}</span>
                </div>
                <MeterBar pct={r.pct} color={color} />
              </div>
            </li>
          ))}
        </ol>
      )}
      {rows.length > 3 && <ShowMore onClick={() => setAll((v) => !v)} label={all ? 'Show Top 3' : `See Top ${Math.min(10, rows.length)}`} up={all} />}
    </Panel>
  );
}

function CustomerRow({ c, rank, open, onToggle }: { c: CustomerSummary; rank: number | null; open: boolean; onToggle: () => void }) {
  const links = contactLinks(contactString(c.contactType, c.contact));
  const tone = c.tier === 'vip' ? 'gold' : c.tier === 'not_verified' ? 'red' : c.tier === 'regular' ? 'green' : 'gray';
  return (
    <div className="border-b border-white/[0.05] last:border-b-0">
      <button onClick={onToggle} className={`w-full text-left px-4 md:px-5 py-3 transition-colors ${open ? 'bg-white/[0.03]' : 'hover:bg-white/[0.02]'}`} aria-expanded={open}>
        <div className="grid grid-cols-[1fr_auto] md:grid-cols-[1fr_5rem_7rem_6rem_7rem_1.25rem] gap-4 items-center">
          <div className="flex items-center gap-3 min-w-0">
            <span className="relative">
              <Avatar name={titleCase(c.name) || '?'} src={c.avatarUrl} size={38} tone={tone} />
              {rank !== null && rank <= 3 && (
                <span className="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-[#F5C542] text-black text-[9px] font-extrabold flex items-center justify-center ring-2 ring-[#121417]">
                  {rank}
                </span>
              )}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-semibold truncate">{titleCase(c.name) || 'No Name'}</span>
                {c.tier && <TierChip tier={c.tier} />}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-white/45 min-w-0 mt-0.5">
                <ContactBadge type={c.contactType} size={13} />
                <span className="truncate">{prettyContact(c.contactType, c.contact)}</span>
              </div>
            </div>
          </div>
          {/* mobile summary */}
          <div className="md:hidden text-right">
            <div className="font-semibold tabular">{money(c.spent)}</div>
            <div className="text-[11px] text-white/45">
              {c.orders} Order{c.orders === 1 ? '' : 's'} · {daysAgo(c.lastOrderAt)}
            </div>
          </div>
          <span className="hidden md:block text-right tabular text-white/80">{c.orders}</span>
          <span className="hidden md:block text-right tabular font-semibold">{money(c.spent)}</span>
          <span className="hidden md:block text-right tabular text-white/50">{money(c.avgOrder)}</span>
          <span className="hidden md:block text-right text-white/50 text-sm">{daysAgo(c.lastOrderAt)}</span>
          <Icon name="chevronDown" size={16} className={`hidden md:block text-white/30 transition-transform ${open ? 'rotate-180' : ''}`} />
        </div>
      </button>

      {open && (
        <div className="px-4 md:px-5 pb-5 pt-1 bg-white/[0.03]">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-px rounded-xl overflow-hidden border border-white/[0.06] bg-white/[0.06] mb-4">
            <Info label="Customer Since" value={niceDate(c.joinedAt)} />
            <Info label="First Order" value={c.firstOrderAt ? niceDate(c.firstOrderAt) : '—'} />
            <Info label="Favorite Item" value={c.topItem ?? '—'} />
            <Info label="Usually Pays" value={c.favPayment ?? '—'} />
            <Info label="Cities" value={c.cities.join(', ') || '—'} />
            <Info label="Avg Order" value={money(c.avgOrder)} />
            <Info label="Cancelled" value={String(c.cancelled)} />
            <Info label="Rating" value={c.avgRating !== null ? `${c.avgRating.toFixed(1)} ★ (${c.reviewCount})` : 'No Reviews'} />
          </div>
          {links.length > 0 && (
            <div className="flex gap-2 mb-4">
              {links.map((l) => (
                <a
                  key={l.label}
                  href={l.href}
                  target={l.href.startsWith('http') ? '_blank' : undefined}
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.05] border border-white/[0.07] px-3 py-2 text-xs font-semibold hover:bg-white/[0.09] transition-colors"
                >
                  <Icon name={l.label === 'Call' ? 'phone' : 'message'} size={14} className="text-[#4ade80]" />
                  {l.label}
                </a>
              ))}
            </div>
          )}
          <div className="text-xs font-medium text-white/45 mb-2">Recent Orders</div>
          <div className="flex flex-col gap-1.5">
            {c.recent.map((o) => (
              <a
                key={o.token}
                href={`/order/${o.token}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-3 rounded-xl bg-black/20 border border-white/[0.05] px-3.5 py-2.5 text-sm hover:bg-white/[0.04] transition-colors"
              >
                <span className="font-semibold tabular shrink-0">#{o.orderNumber}</span>
                <span className="shrink-0">
                  <StatusPill status={o.status} />
                </span>
                <span className="text-white/55 truncate flex-1 min-w-0">{o.items}</span>
                <span className="text-xs text-white/40 shrink-0 hidden sm:inline">{dateTime(o.createdAt)}</span>
                {o.rating !== null && (
                  <span className="shrink-0 hidden sm:inline-flex">
                    <Stars rating={o.rating} size={12} />
                  </span>
                )}
                <span className="tabular font-semibold shrink-0">{money(o.total)}</span>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-[#16181c] px-3.5 py-2.5 min-w-0">
      <div className="text-[11px] text-white/40">{label}</div>
      <div className="text-sm font-medium truncate mt-0.5">{value}</div>
    </div>
  );
}
