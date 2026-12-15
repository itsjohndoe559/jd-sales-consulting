'use client';

import { useMemo, useState } from 'react';
import { money, dateTime, BUSINESS_TIMEZONE } from '@/lib/format';
import { STATUS_LABELS, contactLinks, contactString, prettyContact, type ContactType, type OrderStatus } from '@/lib/orders';
import type { CustomerStats, CustomerSummary } from '@/lib/customerStats';
import type { TrendOrder } from '@/lib/customerTrends';
import type { CustomerTier } from '@/lib/tiers';
import CustomerTrends from './CustomerTrends';
import TierChip from './TierChip';
import { ContactBadge } from './order/OrderUI';
import { Stars } from './order/ReviewCard';

type Sort = 'spent' | 'orders' | 'recent' | 'newest';
type Tab = 'customers' | 'trends';
const TIER_ORDER: CustomerTier[] = ['vip', 'regular', 'new', 'not_verified'];

const SORTS: { key: Sort; label: string }[] = [
  { key: 'spent', label: 'Top Spenders' },
  { key: 'orders', label: 'Most Orders' },
  { key: 'recent', label: 'Last Ordered' },
  { key: 'newest', label: 'Newest' },
];

const CONTACT_NAMES: Record<ContactType, string> = { phone: 'Phone', ig: 'Instagram', snap: 'Snapchat' };

const STATUS_CHIP: Record<OrderStatus, string> = {
  new: 'bg-[#F2A93B]/15 text-[#F2A93B]',
  accepted: 'bg-sky-500/15 text-sky-400',
  on_the_way: 'bg-jdgreen/20 text-jdgreen',
  delivered: 'bg-white/10 text-white',
  cancelled: 'bg-jdred/15 text-jdred',
};

function titleCase(name: string) {
  return name.trim().replace(/\s+/g, ' ').replace(/(^|[\s'-])(\p{L})/gu, (_, p, c) => p + c.toUpperCase());
}

/** "Nov 9, 2026" (Pacific). */
function niceDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: BUSINESS_TIMEZONE });
}

function daysAgo(iso: string | null) {
  if (!iso) return '—';
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  return d <= 0 ? 'Today' : d === 1 ? 'Yesterday' : `${d}d Ago`;
}

export default function CustomersClient({ stats, trends }: { stats: CustomerStats; trends: TrendOrder[] }) {
  const [tab, setTab] = useState<Tab>('customers');
  const [tier, setTier] = useState<CustomerTier | null>(null);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<Sort>('spent');
  const [openId, setOpenId] = useState<string | null>(null);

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

  return (
    <div className="max-w-5xl">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Customer Admin</h1>
          <p className="text-sm text-slate mt-0.5">Accounts From The /order Page</p>
        </div>
        <div className="flex gap-1 bg-paper rounded-full p-1 text-sm">
          {(['customers', 'trends'] as Tab[]).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-4 py-1.5 rounded-full font-semibold ${tab === t ? 'bg-jdred text-white' : 'text-slate hover:text-white'}`}
            >
              {t === 'customers' ? 'Customers' : 'Trends'}
            </button>
          ))}
        </div>
      </div>

      {tab === 'trends' ? (
        <CustomerTrends orders={trends} />
      ) : (
      <>

      {/* Headline stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
        <Stat label="Customers" value={String(stats.totalCustomers)} sub={stats.newThisWeek ? `+${stats.newThisWeek} This Week` : undefined} />
        <Stat
          label="Repeat Customers"
          value={String(stats.repeatCustomers)}
          sub={`${Math.round(stats.repeatRate * 100)}% Come Back`}
          accent="green"
        />
        <Stat label="Avg Order" value={money(stats.avgOrderValue)} sub={`${stats.avgOrdersPerCustomer.toFixed(1)} Orders / Customer`} />
        <Stat label="Customer Sales" value={money(stats.totalSpent)} sub="Not Counting Cancelled" accent="green" />
      </div>

      {/* Breakdowns */}
      <div className="grid md:grid-cols-3 gap-3 mb-6">
        <div className="card p-4">
          <div className="text-[11px] tracking-widest text-slate uppercase mb-3">How They Reach Us</div>
          <div className="flex flex-col gap-2.5">
            {(['phone', 'snap', 'ig'] as ContactType[]).map((t) => {
              const n = stats.contactMix[t];
              const pct = Math.round((n / mixTotal) * 100);
              return (
                <div key={t} className="flex items-center gap-2.5 text-sm">
                  <ContactBadge type={t} size={20} />
                  <span className="w-20">{CONTACT_NAMES[t]}</span>
                  <div className="flex-1 h-2 rounded-full bg-paper overflow-hidden">
                    <div className="h-full bg-jdgreen rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="tabular w-[4.5rem] text-right text-slate whitespace-nowrap">
                    {n} · {pct}%
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        <RankCard title="Top Items" rows={stats.topItems.map((i) => ({ label: i.tag, value: `${i.qty} Sold` }))} />
        <RankCard title="Top Cities" rows={stats.topCities.map((c) => ({ label: c.city, value: `${c.orders} Order${c.orders === 1 ? '' : 's'}` }))} />
      </div>

      {/* Reviews */}
      <div className="card p-4 mb-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="text-[11px] tracking-widest text-slate uppercase">Reviews</div>
          {stats.reviewCount > 0 && stats.avgRating !== null && (
            <div className="flex items-center gap-2">
              <span className="text-2xl font-bold tabular">{stats.avgRating.toFixed(1)}</span>
              <Stars rating={Math.round(stats.avgRating)} size={18} />
              <span className="text-xs text-slate">
                {stats.reviewCount} Review{stats.reviewCount === 1 ? '' : 's'}
                {stats.lowReviews > 0 && <span className="text-jdred"> · {stats.lowReviews} Low</span>}
              </span>
            </div>
          )}
        </div>
        {stats.recentReviews.length === 0 ? (
          <div className="text-sm text-slate">No Reviews Yet. Customers Can Rate An Order Once It&apos;s Delivered.</div>
        ) : (
          <div className="flex flex-col divide-y divide-line">
            {stats.recentReviews.map((r, i) => (
              <div key={i} className="py-2.5 first:pt-0 last:pb-0 flex flex-wrap items-start gap-x-3 gap-y-1">
                <Stars rating={r.rating} size={14} />
                <span className="text-sm font-semibold">{titleCase(r.customerName) || 'Customer'}</span>
                <span className="text-xs text-slate">
                  {r.orderNumber ? `#${r.orderNumber} · ` : ''}
                  {dateTime(r.createdAt)}
                </span>
                {r.feedback && <p className="w-full text-sm text-slate italic">&ldquo;{r.feedback}&rdquo;</p>}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Tiers */}
      <div className="flex flex-wrap gap-2 mb-3">
        {TIER_ORDER.map((t) => (
          <button
            key={t}
            onClick={() => setTier(tier === t ? null : t)}
            className={`rounded-full transition-opacity ${tier && tier !== t ? 'opacity-40 hover:opacity-80' : ''} ${tier === t ? 'ring-2 ring-white/60' : ''}`}
            aria-pressed={tier === t}
          >
            <span className="inline-flex items-center">
              <TierChip tier={t} />
              <span className="ml-1.5 mr-1 text-sm font-bold tabular">{tierCounts[t]}</span>
            </span>
          </button>
        ))}
        {tier && (
          <button onClick={() => setTier(null)} className="text-xs text-slate hover:text-white px-2">
            Show All
          </button>
        )}
      </div>

      {/* Customer list */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search Name, Phone Or @Username"
          className="flex-1 min-w-[200px] bg-paper border border-line rounded-full px-4 py-2 text-sm focus:outline-none focus:border-slate"
        />
        <div className="flex gap-1 bg-paper rounded-full p-1 text-xs overflow-x-auto">
          {SORTS.map((s) => (
            <button
              key={s.key}
              onClick={() => setSort(s.key)}
              className={`px-3 py-1.5 rounded-full whitespace-nowrap ${sort === s.key ? 'bg-jdred text-white' : 'text-slate hover:text-white'}`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {list.length === 0 ? (
        <div className="card p-10 text-center text-slate">
          {stats.totalCustomers === 0 ? 'No Customers Yet. Accounts Are Made When Someone Places An Order.' : 'No Customers Match'}
        </div>
      ) : (
        <div className="card overflow-hidden divide-y divide-line">
          {/* header row (desktop) */}
          <div className="hidden md:grid grid-cols-[1fr_6rem_6rem_6rem_7rem] gap-3 px-4 py-2 text-[10px] tracking-widest text-slate uppercase bg-black/10">
            <span>Customer</span>
            <span className="text-right">Orders</span>
            <span className="text-right">Spent</span>
            <span className="text-right">Avg</span>
            <span className="text-right">Last Order</span>
          </div>
          {list.map((c, idx) => (
            <CustomerRow
              key={c.id}
              c={c}
              rank={sort === 'spent' && !query ? idx + 1 : null}
              open={openId === c.id}
              onToggle={() => setOpenId(openId === c.id ? null : c.id)}
            />
          ))}
        </div>
      )}
      <p className="text-[11px] text-slate mt-3">
        Orders + spent count everything except cancelled orders. Past phone-number orders were linked when accounts launched. Tiers: VIP = top 5
        spenders + top 5 by orders, REGULAR = 3+ orders, NEW = no delivered order yet, NOT VERIFIED = cancelled as Not Verified with no
        delivery.
      </p>
      </>
      )}
    </div>
  );
}

function Stat({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: 'green' }) {
  return (
    <div className={`card p-4 border-t-2 ${accent ? 'border-t-jdgreen' : 'border-t-transparent'}`}>
      <div className="text-[11px] tracking-widest text-slate uppercase">{label}</div>
      <div className="text-2xl font-bold tabular mt-1">{value}</div>
      {sub && <div className="text-xs text-jdgreen mt-1">{sub}</div>}
    </div>
  );
}

function RankCard({ title, rows }: { title: string; rows: { label: string; value: string }[] }) {
  return (
    <div className="card p-4">
      <div className="text-[11px] tracking-widest text-slate uppercase mb-3">{title}</div>
      {rows.length === 0 ? (
        <div className="text-sm text-slate">Nothing Yet</div>
      ) : (
        <ol className="flex flex-col gap-2 text-sm">
          {rows.map((r, i) => (
            <li key={r.label} className="flex items-center gap-2">
              <span className="w-5 h-5 rounded-full bg-paper text-[11px] font-bold flex items-center justify-center shrink-0">{i + 1}</span>
              <span className="flex-1 truncate">{r.label}</span>
              <span className="text-slate tabular shrink-0">{r.value}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function Avatar({ c }: { c: CustomerSummary }) {
  if (c.avatarUrl) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={c.avatarUrl} alt="" className="w-9 h-9 rounded-full object-cover shrink-0 bg-paper" />;
  }
  return (
    <span className="w-9 h-9 rounded-full bg-jdgreen text-black font-extrabold flex items-center justify-center shrink-0 text-sm">
      {c.name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
}

function CustomerRow({ c, rank, open, onToggle }: { c: CustomerSummary; rank: number | null; open: boolean; onToggle: () => void }) {
  const links = contactLinks(contactString(c.contactType, c.contact));
  return (
    <div>
      <button onClick={onToggle} className="w-full text-left px-4 py-3 hover:bg-white/5 transition-colors" aria-expanded={open}>
        <div className="grid grid-cols-[1fr_auto] md:grid-cols-[1fr_6rem_6rem_6rem_7rem] gap-3 items-center">
          <div className="flex items-center gap-3 min-w-0">
            {rank !== null && rank <= 3 && (
              <span className="text-[10px] font-extrabold text-[#F2A93B] w-4 shrink-0">#{rank}</span>
            )}
            <Avatar c={c} />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-semibold truncate">{titleCase(c.name) || 'No Name'}</span>
                {c.tier && <TierChip tier={c.tier} />}
              </div>
              <div className="flex items-center gap-1.5 text-xs text-slate min-w-0">
                <ContactBadge type={c.contactType} size={14} />
                <span className="truncate">{prettyContact(c.contactType, c.contact)}</span>
              </div>
            </div>
          </div>
          {/* mobile summary */}
          <div className="md:hidden text-right">
            <div className="font-semibold tabular">{money(c.spent)}</div>
            <div className="text-xs text-slate">
              {c.orders} Order{c.orders === 1 ? '' : 's'} · {daysAgo(c.lastOrderAt)}
            </div>
          </div>
          <span className="hidden md:block text-right tabular">{c.orders}</span>
          <span className="hidden md:block text-right tabular font-semibold">{money(c.spent)}</span>
          <span className="hidden md:block text-right tabular text-slate">{money(c.avgOrder)}</span>
          <span className="hidden md:block text-right text-slate text-sm">{daysAgo(c.lastOrderAt)}</span>
        </div>
      </button>

      {open && (
        <div className="px-4 pb-4 pt-1 bg-black/10">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-sm mb-3">
            <Info label="Customer Since" value={niceDate(c.joinedAt)} />
            <Info label="First Order" value={c.firstOrderAt ? niceDate(c.firstOrderAt) : '—'} />
            <Info label="Favorite Item" value={c.topItem ?? '—'} />
            <Info label="Usually Pays" value={c.favPayment ?? '—'} />
            <Info label="Cities" value={c.cities.join(', ') || '—'} />
            <Info label="Avg Order" value={money(c.avgOrder)} />
            <Info label="Cancelled" value={String(c.cancelled)} />
            <Info
              label="Rating"
              value={c.avgRating !== null ? `${c.avgRating.toFixed(1)} ★ (${c.reviewCount} Review${c.reviewCount === 1 ? '' : 's'})` : 'No Reviews'}
            />
          </div>
          {links.length > 0 && (
            <div className="flex gap-2 mb-3">
              {links.map((l) => (
                <a
                  key={l.label}
                  href={l.href}
                  target={l.href.startsWith('http') ? '_blank' : undefined}
                  rel="noreferrer"
                  className="bg-jdgreen/15 text-jdgreen border border-jdgreen/40 rounded-full px-3 py-1.5 text-xs font-bold hover:bg-jdgreen hover:text-white transition-colors"
                >
                  {l.label}
                </a>
              ))}
            </div>
          )}
          <div className="text-[10px] tracking-widest text-slate uppercase mb-1.5">Recent Orders</div>
          <div className="flex flex-col gap-1.5">
            {c.recent.map((o) => (
              <a
                key={o.token}
                href={`/order/${o.token}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-3 rounded-lg bg-paper px-3 py-2 text-sm hover:bg-white/5"
              >
                <span className="font-semibold tabular shrink-0">#{o.orderNumber}</span>
                <span className={`text-[10px] font-bold tracking-wider px-2 py-0.5 rounded-full shrink-0 ${STATUS_CHIP[o.status]}`}>
                  {STATUS_LABELS[o.status].toUpperCase()}
                </span>
                <span className="text-slate truncate flex-1 min-w-0">{o.items}</span>
                <span className="text-xs text-slate shrink-0 hidden sm:inline">{dateTime(o.createdAt)}</span>
                {o.rating !== null && (
                  <span className="shrink-0 hidden sm:inline-flex">
                    <Stars rating={o.rating} size={12} />
                  </span>
                )}
                <span className="tabular shrink-0">{money(o.total)}</span>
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
    <div className="bg-paper rounded-lg px-3 py-2 min-w-0">
      <div className="text-[10px] tracking-widest text-slate uppercase">{label}</div>
      <div className="truncate">{value}</div>
    </div>
  );
}
