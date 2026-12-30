import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Search, Filter, Eye, Edit, Users, ChevronLeft, ChevronRight, Trash2, UserPlus, X, Check, AlertCircle, Copy, Archive, ArchiveRestore, Loader2 } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { formatCurrency } from '../../utils/formatters';
import { createEphemeralSupabaseClient } from '../../lib/supabase';

import { useAuth } from '../../context/AuthContext';
import { CustomerManagementConsole } from '../../components/admin/CustomerManagementConsole';

const fadeUp = {
  initial: { opacity: 0, y: 20 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.4 },
};



const statusVariant = { Active: 'success', Suspended: 'error', Pending: 'warning' } as const;
const MAX_DEMO_PROFILES = 7;

function getCustomerAvatar(c: any): string {
  if (c.avatar) return c.avatar;
  const initials = `${c.first_name?.[0] || 'U'}${c.last_name?.[0] || ''}`.toUpperCase();
  return `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="100" height="100"><rect width="100%" height="100%" fill="%230f172a"/><text x="50" y="58" font-family="sans-serif" font-size="32" font-weight="bold" fill="%23f8fafc" text-anchor="middle">${initials}</text></svg>`;
}

export function AdminCustomersPage() {
  const { supabaseClient: supabase } = useAuth();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(null);
  
  // To avoid reloading the entire page list constantly if not needed, we can just use supabase query directly,
  // but for a dashboard with 2 users, useSupabaseData is fine. However we need to override the user filter.
  // We'll write a custom fetch for admin to see ALL customers.
  const [customers, setCustomers] = useState<any[]>([]);
  const [accountTotals, setAccountTotals] = useState<Record<string, { balance: number; count: number }>>({});
  const [, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSuccess, setCreateSuccess] = useState<string | null>(null);
  const [newCustomer, setNewCustomer] = useState({
    first_name: '',
    last_name: '',
    username: '',
    email: '',
    password: '',
    phone: '',
    account_type: 'Checking',
    status: 'Active',
    cloneTemplate: true,
  });

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreateSuccess(null);
    if (customers.length >= MAX_DEMO_PROFILES) {
      setCreateError(`Maximum of ${MAX_DEMO_PROFILES} demo customer profiles reached.`);
      return;
    }
    if (!newCustomer.first_name || !newCustomer.last_name || !newCustomer.email || newCustomer.password.length < 6) {
      setCreateError('Please fill in name, email, and a password of at least 6 characters.');
      return;
    }

    setCreating(true);
    try {
      const ephemeral = createEphemeralSupabaseClient();
      const { data: authData, error: authErr } = await ephemeral.auth.signUp({
        email: newCustomer.email.trim(),
        password: newCustomer.password,
      });
      if (authErr) throw authErr;
      if (!authData.user?.id) throw new Error('Supabase Auth did not return a user ID.');

      const { error: dbErr } = await supabase.from('customers').insert([{
        id: authData.user.id,
        first_name: newCustomer.first_name.trim(),
        last_name: newCustomer.last_name.trim(),
        username: newCustomer.username ? newCustomer.username.trim().toLowerCase() : null,
        email: newCustomer.email.trim(),
        phone: newCustomer.phone.trim(),
        account_type: newCustomer.account_type,
        status: newCustomer.status,
        verification_status: 'Verified',
        customer_id: `EC-${Date.now().toString().slice(-6)}`,
        member_since: new Date().toISOString().split('T')[0],
      }]);
      if (dbErr) throw dbErr;

      if (newCustomer.cloneTemplate) {
        const suffix = Date.now().toString().slice(-4);
        const templateAccounts = [
          {
            id: `acc-${Date.now()}-1`,
            customer_id: authData.user.id,
            name: 'Evercrest Premium Checking (Simulated)',
            type: 'Checking',
            number: `4827 0000 0000 ${suffix}`,
            routing: '021 000 089',
            bank_name: 'Evercrest Bank',
            currency: 'USD',
            current_balance: 0,
            available_balance: 0,
            pending_balance: 0,
            status: 'Active',
          },
          {
            id: `acc-${Date.now()}-2`,
            customer_id: authData.user.id,
            name: 'High-Yield Savings (Simulated)',
            type: 'Savings',
            number: `7193 0000 0000 ${suffix}`,
            routing: '021 000 089',
            bank_name: 'Evercrest Bank',
            currency: 'USD',
            current_balance: 0,
            available_balance: 0,
            pending_balance: 0,
            status: 'Active',
          },
          {
            id: `acc-${Date.now()}-3`,
            customer_id: authData.user.id,
            name: 'Growth Portfolio (Simulated)',
            type: 'Investment',
            number: `9034 0000 0000 ${suffix}`,
            routing: '021 000 089',
            bank_name: 'Evercrest Bank',
            currency: 'USD',
            current_balance: 0,
            available_balance: 0,
            pending_balance: 0,
            status: 'Active',
          },
        ];
        await supabase.from('accounts').insert(templateAccounts);
      }

      setCreateSuccess(`Created customer login & profile for ${newCustomer.first_name} ${newCustomer.last_name}.`);
      setNewCustomer({ first_name: '', last_name: '', username: '', email: '', password: '', phone: '', account_type: 'Checking', status: 'Active', cloneTemplate: true });
      await fetchCustomers();
    } catch (err: any) {
      setCreateError(err?.message || 'Failed to create customer account.');
    } finally {
      setCreating(false);
    }
  };

  const fetchCustomers = async () => {
    const [{ data: customerRows }, { data: accountRows }] = await Promise.all([
      supabase.from('customers').select('*'),
      supabase.from('accounts').select('customer_id, current_balance'),
    ]);
    if (customerRows) setCustomers(customerRows);
    const totals: Record<string, { balance: number; count: number }> = {};
    (accountRows || []).forEach((acc: any) => {
      if (!acc.customer_id) return;
      if (!totals[acc.customer_id]) {
        totals[acc.customer_id] = { balance: 0, count: 0 };
      }
      totals[acc.customer_id].balance += Number(acc.current_balance) || 0;
      totals[acc.customer_id].count += 1;
    });
    setAccountTotals(totals);
    setLoading(false);
  };

  useEffect(() => {
    fetchCustomers();
  }, []);

  const handleDelete = async (customer: any) => {
    if (customer.id === '22222222-2222-2222-2222-222222222222' || customer.id === '11111111-1111-1111-1111-111111111111') {
      alert('Protected system account. This account cannot be deleted.');
      return;
    }
    
    if (window.confirm(`Are you sure you want to delete ${customer.first_name}?`)) {
      await supabase.from('notifications').delete().or(`customer_id.eq.${customer.id},user_id.eq.${customer.id}`);
      await supabase.from('transactions').delete().eq('customer_id', customer.id);
      await supabase.from('cards').delete().eq('customer_id', customer.id);
      await supabase.from('accounts').delete().eq('customer_id', customer.id);
      const { error } = await supabase.from('customers').delete().eq('id', customer.id);
      if (error) {
        alert(error.message || 'Protected system account. This account cannot be deleted.');
      } else {
        fetchCustomers();
      }
    }
  };

  const activeCustomersCount = customers.filter((c) => !c.is_archived).length;

  const handleToggleArchive = async (customer: any) => {
    const nextArchived = !customer.is_archived;
    if (!nextArchived || window.confirm(`Archive ${customer.first_name} ${customer.last_name}? This hides them from the active list without deleting any records.`)) {
      const { error } = await supabase.from('customers').update({ is_archived: nextArchived }).eq('id', customer.id);
      if (error) {
        alert('Error updating archive status: ' + error.message);
      } else {
        fetchCustomers();
      }
    }
  };

  const generateTempPassword = (): string => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
    const bytes = new Uint32Array(14);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => chars[b % chars.length]).join('');
  };

  const handleOneClickDuplicate = async (source: any) => {
    if (duplicatingId) return;
    setPageError(null);

    if (activeCustomersCount >= MAX_DEMO_PROFILES) {
      setPageError(`Maximum of ${MAX_DEMO_PROFILES} active demo customer profiles reached. Archive an unused profile first.`);
      return;
    }

    setDuplicatingId(source.id);
    try {
      const ts = Date.now();
      const shortTag = ts.toString(36).slice(-5);
      const randTag = Math.floor(100 + Math.random() * 900);
      const uniqueEmail = `demo.${shortTag}${randTag}@evercrestbank.com`;
      const uniqueUsername = `demo_${shortTag}${randTag}`;
      const tempPassword = generateTempPassword();

      // 1. Create independent Supabase Auth identity FIRST (abort cleanly if Auth fails)
      const ephemeral = createEphemeralSupabaseClient();
      const { data: authData, error: authErr } = await ephemeral.auth.signUp({
        email: uniqueEmail,
        password: tempPassword,
      });
      if (authErr || !authData.user?.id) {
        throw new Error(authErr?.message || 'Supabase Auth could not create a new login identity. No database records were created.');
      }

      const newUserId = authData.user.id;
      const newFirstName = `${source.first_name} (Copy)`;
      const newLastName = source.last_name || '';
      const newFullName = `${newFirstName} ${newLastName}`.trim();

      // 2. Insert independent customer profile row
      const { error: custErr } = await supabase.from('customers').insert([{
        id: newUserId,
        first_name: newFirstName,
        last_name: newLastName,
        username: uniqueUsername,
        email: uniqueEmail,
        phone: source.phone || '',
        date_of_birth: source.date_of_birth || null,
        address: source.address || '',
        occupation: source.occupation || '',
        nationality: source.nationality || '',
        employer: source.employer || '',
        id_number: source.id_number || '',
        account_type: source.account_type || 'Checking',
        status: 'Active',
        verification_status: source.verification_status || 'Verified',
        customer_id: `EC-${String(ts).slice(-6)}`,
        member_since: source.member_since || new Date().toISOString().split('T')[0],
        avatar: source.avatar || null,
        signature_url: source.signature_url || null,
        stamp_url: source.stamp_url || null,
        is_archived: false,
      }]);
      if (custErr) throw custErr;

      // 3. Clone all accounts with independent IDs and account numbers (schema-safe spread)
      const accountIdMap: Record<string, string> = {};
      const { data: srcAccounts } = await supabase.from('accounts').select('*').eq('customer_id', source.id);
      if (srcAccounts && srcAccounts.length > 0) {
        const clonedAccounts = srcAccounts.map((acc: any, idx: number) => {
          const { id: oldId, created_at: _c, ...rest } = acc;
          const newAccId = `acc-${ts}-${idx + 1}`;
          accountIdMap[oldId] = newAccId;
          const rand4 = String(Math.floor(1000 + Math.random() * 9000));
          const prefix = (acc.number || '4827').slice(0, 4);
          return {
            ...rest,
            id: newAccId,
            customer_id: newUserId,
            number: `${prefix} **** **** ${rand4}`,
            status: 'Active',
            restriction_status: null,
            restriction_reason: null,
            restriction_start_at: null,
            restriction_end_at: null,
          };
        });
        const { error: accErr } = await supabase.from('accounts').insert(clonedAccounts);
        if (accErr) throw accErr;
      }

      // 4. Clone cards with independent IDs & masked numbers (schema-safe spread)
      const { data: srcCards } = await supabase.from('cards').select('*').eq('customer_id', source.id);
      if (srcCards && srcCards.length > 0) {
        const clonedCards = srcCards.map((card: any, idx: number) => {
          const { id: _oldId, created_at: _c, ...rest } = card;
          const rand4 = String(Math.floor(1000 + Math.random() * 9000));
          const prefix = (card.number || '5421').slice(0, 4);
          return {
            ...rest,
            id: `card-${ts}-${idx + 1}`,
            customer_id: newUserId,
            holder: newFullName,
            number: `${prefix} **** **** ${rand4}`,
            cvv: String(Math.floor(100 + Math.random() * 900)),
            status: 'active',
            restriction_reason: null,
            restriction_start_at: null,
            restriction_end_at: null,
          };
        });
        const { error: cardErr } = await supabase.from('cards').insert(clonedCards);
        if (cardErr) throw cardErr;
      }

      // 5. Clone transactions mapped to the new customer's independent account IDs (chunked)
      const { data: srcTxs } = await supabase.from('transactions').select('*').eq('customer_id', source.id);
      if (srcTxs && srcTxs.length > 0) {
        const clonedTxs = srcTxs.map((tx: any, idx: number) => {
          const { id: _oldId, created_at: _c, ...rest } = tx;
          return {
            ...rest,
            id: `tx-${ts}-${idx + 1}`,
            customer_id: newUserId,
            account_id: tx.account_id ? (accountIdMap[tx.account_id] || null) : null,
          };
        });
        const CHUNK_SIZE = 200;
        for (let i = 0; i < clonedTxs.length; i += CHUNK_SIZE) {
          const { error: txErr } = await supabase.from('transactions').insert(clonedTxs.slice(i, i + CHUNK_SIZE));
          if (txErr) throw txErr;
        }
      }

      // 6. Clone notifications (if any)
      const { data: srcNotifs } = await supabase
        .from('notifications')
        .select('*')
        .or(`customer_id.eq.${source.id},user_id.eq.${source.id}`);
      if (srcNotifs && srcNotifs.length > 0) {
        const clonedNotifs = srcNotifs.map((n: any, idx: number) => {
          const { id: _oldId, created_at: _c, ...rest } = n;
          return {
            ...rest,
            id: `notif-${ts}-${idx + 1}`,
            user_id: newUserId,
            customer_id: newUserId,
          };
        });
        await supabase.from('notifications').insert(clonedNotifs);
      }

      await fetchCustomers();
      // Immediately open the newly duplicated customer's Admin Profile Console
      setEditingCustomerId(newUserId);
    } catch (err: any) {
      setPageError(err?.message || 'Failed to duplicate customer profile.');
    } finally {
      setDuplicatingId(null);
    }
  };

  const filtered = customers.filter((c) => {
    if (!showArchived && c.is_archived) return false;
    const fullName = `${c.first_name} ${c.last_name}`;
    const matchSearch = fullName.toLowerCase().includes(search.toLowerCase()) || c.email.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'All' || c.status === statusFilter;
    return matchSearch && matchStatus;
  });

  if (editingCustomerId) {
    return <CustomerManagementConsole customerId={editingCustomerId} onClose={() => { setEditingCustomerId(null); fetchCustomers(); }} />;
  }

  return (
    <div className="space-y-6">
      <motion.div {...fadeUp} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <Users className="w-7 h-7 text-accent-500" />
            <h1 className="text-3xl font-serif font-bold text-primary-900 dark:text-white">Customer Management</h1>
          </div>
          <p className="text-secondary-500 dark:text-secondary-400">
            Manage and monitor all simulated bank customers ({activeCustomersCount} / {MAX_DEMO_PROFILES} active demo profiles).
          </p>
        </div>
        <Button
          variant="accent"
          disabled={activeCustomersCount >= MAX_DEMO_PROFILES}
          onClick={() => { setCreateError(null); setCreateSuccess(null); setShowCreateModal(true); }}
        >
          <UserPlus className="w-4 h-4 mr-2" /> Add Customer ({activeCustomersCount}/{MAX_DEMO_PROFILES})
        </Button>
      </motion.div>

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="w-full max-w-lg p-6 relative">
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="absolute right-4 top-4 p-1.5 rounded-lg text-secondary-400 hover:bg-secondary-100 dark:hover:bg-secondary-800"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-xl font-serif font-bold text-primary-900 dark:text-white mb-1">Create Customer Login</h2>
            <p className="text-xs text-secondary-500 mb-4">Creates a simulated Supabase Auth customer account without signing you out.</p>

            {createError && (
              <div className="mb-4 p-3 rounded-xl bg-error-500/10 border border-error-500/20 text-error-600 text-sm flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" /> {createError}
              </div>
            )}
            {createSuccess && (
              <div className="mb-4 p-3 rounded-xl bg-success-500/10 border border-success-500/20 text-success-600 text-sm flex items-center gap-2">
                <Check className="w-4 h-4 flex-shrink-0" /> {createSuccess}
              </div>
            )}

            <form onSubmit={handleCreateCustomer} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold block mb-1">First Name</label>
                  <input className="input-premium" required value={newCustomer.first_name} onChange={(e) => setNewCustomer({ ...newCustomer, first_name: e.target.value })} />
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Last Name</label>
                  <input className="input-premium" required value={newCustomer.last_name} onChange={(e) => setNewCustomer({ ...newCustomer, last_name: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Username (Optional)</label>
                <input className="input-premium" value={newCustomer.username} onChange={(e) => setNewCustomer({ ...newCustomer, username: e.target.value })} />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Login Email</label>
                <input type="email" className="input-premium" required value={newCustomer.email} onChange={(e) => setNewCustomer({ ...newCustomer, email: e.target.value })} />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Temporary Password</label>
                <input type="password" className="input-premium" required minLength={6} value={newCustomer.password} onChange={(e) => setNewCustomer({ ...newCustomer, password: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold block mb-1">Phone</label>
                  <input className="input-premium" value={newCustomer.phone} onChange={(e) => setNewCustomer({ ...newCustomer, phone: e.target.value })} />
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Account Type</label>
                  <select className="input-premium" value={newCustomer.account_type} onChange={(e) => setNewCustomer({ ...newCustomer, account_type: e.target.value })}>
                    <option value="Checking">Checking</option>
                    <option value="Savings">Savings</option>
                    <option value="Investment">Investment</option>
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-secondary-600 dark:text-secondary-300 pt-1">
                <input
                  type="checkbox"
                  checked={newCustomer.cloneTemplate}
                  onChange={(e) => setNewCustomer({ ...newCustomer, cloneTemplate: e.target.checked })}
                  className="rounded border-secondary-300 text-primary-600 focus:ring-primary-500"
                />
                Create starter simulated accounts (Checking, Savings, Investment at $0.00)
              </label>
              <div className="flex justify-end gap-2 pt-3">
                <Button type="button" variant="secondary" onClick={() => setShowCreateModal(false)}>Close</Button>
                <Button type="submit" variant="accent" disabled={creating}>{creating ? 'Creating...' : 'Create Customer'}</Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {pageError && (
        <div className="p-4 rounded-xl bg-error-500/10 border border-error-500/20 text-error-600 dark:text-error-400 text-sm flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{pageError}</span>
          </div>
          <button type="button" onClick={() => setPageError(null)} className="p-1 hover:opacity-75"><X className="w-4 h-4" /></button>
        </div>
      )}

      {/* Filters */}
      <motion.div {...fadeUp} transition={{ duration: 0.4, delay: 0.05 }}>
        <Card className="p-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-secondary-400" />
              <input
                type="text" placeholder="Search by name or email..." value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="input-premium pl-11"
              />
            </div>
            <div className="relative">
              <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-secondary-400 pointer-events-none" />
              <select
                value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
                className="input-premium pl-11 pr-8 appearance-none cursor-pointer"
              >
                <option value="All">All Statuses</option>
                <option value="Active">Active</option>
                <option value="Pending">Pending</option>
                <option value="Suspended">Suspended</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-sm text-secondary-600 dark:text-secondary-300 px-2 whitespace-nowrap cursor-pointer">
              <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
              Show Archived
            </label>
          </div>
        </Card>
      </motion.div>

      {/* Desktop Table */}
      <motion.div {...fadeUp} transition={{ duration: 0.4, delay: 0.1 }} className="hidden lg:block">
        <Card className="overflow-hidden">
          <table className="w-full">
            <thead className="bg-primary-50 dark:bg-primary-900/30 border-b border-secondary-200 dark:border-secondary-700">
              <tr>
                {['Customer', 'Account Type', 'Balance', 'Status', 'Joined', 'Actions'].map((h) => (
                  <th key={h} className="text-left px-6 py-4 text-xs font-bold uppercase tracking-wider text-secondary-500 dark:text-secondary-400">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-secondary-100 dark:divide-secondary-800">
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-secondary-50 dark:hover:bg-secondary-800/30 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <img src={getCustomerAvatar(c)} alt={`${c.first_name} ${c.last_name}`} className="w-10 h-10 rounded-lg object-cover" />
                      <div>
                        <p className="font-semibold text-primary-900 dark:text-white text-sm flex items-center gap-2">
                          {c.first_name} {c.last_name}
                          {c.is_archived && <span className="text-[10px] px-1.5 py-0.5 rounded bg-secondary-200 dark:bg-secondary-700 text-secondary-700 dark:text-secondary-200 uppercase">Archived</span>}
                        </p>
                        <p className="text-xs text-secondary-400">{c.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-sm text-secondary-600 dark:text-secondary-300">{c.account_type || 'Checking'}</td>
                  <td className="px-6 py-4 text-sm font-bold text-primary-900 dark:text-white">
                    {accountTotals[c.id] ? formatCurrency(accountTotals[c.id].balance) : formatCurrency(0)}
                  </td>
                  <td className="px-6 py-4"><Badge variant={statusVariant[c.status as keyof typeof statusVariant] || 'success'}>{c.status || 'Active'}</Badge></td>
                  <td className="px-6 py-4 text-sm text-secondary-500">
                    {new Date(c.member_since || c.created_at).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <button onClick={() => setEditingCustomerId(c.id)} className="p-2 rounded-lg text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-900/30" title="View"><Eye className="w-4 h-4" /></button>
                      <button onClick={() => setEditingCustomerId(c.id)} className="p-2 rounded-lg text-accent-600 hover:bg-accent-50 dark:hover:bg-accent-900/30" title="Edit"><Edit className="w-4 h-4" /></button>
                      <button onClick={() => handleOneClickDuplicate(c)} disabled={!!duplicatingId} className="p-2 rounded-lg text-secondary-600 hover:bg-secondary-100 dark:hover:bg-secondary-800 disabled:opacity-50" title="Duplicate Customer (Instant)">
                        {duplicatingId === c.id ? <Loader2 className="w-4 h-4 animate-spin text-accent-500" /> : <Copy className="w-4 h-4" />}
                      </button>
                      <button onClick={() => handleToggleArchive(c)} className="p-2 rounded-lg text-warning-600 hover:bg-warning-50 dark:hover:bg-warning-500/10" title={c.is_archived ? 'Unarchive Customer' : 'Archive Customer'}>
                        {c.is_archived ? <ArchiveRestore className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                      </button>
                      <button onClick={() => handleDelete(c)} className="p-2 rounded-lg text-error-500 hover:bg-error-50 dark:hover:bg-error-500/10" title="Delete"><Trash2 className="w-4 h-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </motion.div>

      {/* Mobile Cards */}
      <div className="lg:hidden space-y-4">
        {filtered.map((c, i) => (
          <motion.div key={c.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: i * 0.05 }}>
            <Card className="p-4">
              <div className="flex items-start gap-3 mb-3">
                <img src={getCustomerAvatar(c)} alt={`${c.first_name} ${c.last_name}`} className="w-12 h-12 rounded-lg object-cover" />
                <div className="flex-1">
                  <p className="font-semibold text-primary-900 dark:text-white">{c.first_name} {c.last_name}</p>
                  <p className="text-xs text-secondary-400">{c.email}</p>
                </div>
                <Badge variant={statusVariant[c.status as keyof typeof statusVariant] || 'success'}>{c.status || 'Active'}</Badge>
              </div>
              <div className="grid grid-cols-3 gap-2 text-sm mb-3">
                <div><p className="text-xs text-secondary-400">Account Type</p><p className="font-medium text-secondary-700 dark:text-secondary-300">{c.account_type || 'Checking'}</p></div>
                <div><p className="text-xs text-secondary-400">Balance</p><p className="font-bold text-primary-900 dark:text-white">{accountTotals[c.id] ? formatCurrency(accountTotals[c.id].balance) : formatCurrency(0)}</p></div>
                <div><p className="text-xs text-secondary-400">Joined</p><p className="font-medium text-secondary-700 dark:text-secondary-300">{new Date(c.member_since || c.created_at).toLocaleDateString()}</p></div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="primary" onClick={() => setEditingCustomerId(c.id)} className="flex-1"><Eye className="w-4 h-4" /> View</Button>
                <Button size="sm" variant="secondary" disabled={!!duplicatingId} onClick={() => handleOneClickDuplicate(c)} className="flex-1">
                  {duplicatingId === c.id ? <><Loader2 className="w-4 h-4 animate-spin" /> Copying...</> : <><Copy className="w-4 h-4" /> Duplicate</>}
                </Button>
                <Button size="sm" variant="outline" onClick={() => handleToggleArchive(c)} className="flex-1">
                  {c.is_archived ? <><ArchiveRestore className="w-4 h-4" /> Restore</> : <><Archive className="w-4 h-4" /> Archive</>}
                </Button>
                <Button size="sm" variant="danger" onClick={() => handleDelete(c)} className="flex-1"><Trash2 className="w-4 h-4" /> Delete</Button>
              </div>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* Pagination */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-secondary-500">Showing {filtered.length} of {customers.length} customers</p>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" disabled><ChevronLeft className="w-4 h-4" /> Prev</Button>
          <Button size="sm" variant="secondary" disabled>Next <ChevronRight className="w-4 h-4" /></Button>
        </div>
      </div>
    </div>
  );
}
