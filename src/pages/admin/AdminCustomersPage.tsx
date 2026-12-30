import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Search, Filter, Eye, Edit, Users, ChevronLeft, ChevronRight, Trash2, UserPlus, X, Check, AlertCircle } from 'lucide-react';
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
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSuccess, setCreateSuccess] = useState<string | null>(null);
  const [newCustomer, setNewCustomer] = useState({
    first_name: '',
    last_name: '',
    email: '',
    password: '',
    phone: '',
    account_type: 'Checking',
    status: 'Active',
  });

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    setCreateSuccess(null);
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
        email: newCustomer.email.trim(),
        phone: newCustomer.phone.trim(),
        account_type: newCustomer.account_type,
        status: newCustomer.status,
        verification_status: 'Verified',
        customer_id: `EC-${Date.now().toString().slice(-6)}`,
        member_since: new Date().toISOString().split('T')[0],
      }]);
      if (dbErr) throw dbErr;

      setCreateSuccess(`Created customer login & profile for ${newCustomer.first_name} ${newCustomer.last_name}.`);
      setNewCustomer({ first_name: '', last_name: '', email: '', password: '', phone: '', account_type: 'Checking', status: 'Active' });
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
      const { error } = await supabase.from('customers').delete().eq('id', customer.id);
      if (error) {
        alert(error.message || 'Protected system account. This account cannot be deleted.');
      } else {
        fetchCustomers();
      }
    }
  };

  const filtered = customers.filter((c) => {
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
          <p className="text-secondary-500 dark:text-secondary-400">Manage and monitor all simulated bank customers.</p>
        </div>
        <Button variant="accent" onClick={() => { setCreateError(null); setCreateSuccess(null); setShowCreateModal(true); }}>
          <UserPlus className="w-4 h-4 mr-2" /> Add Customer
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
              <div className="flex justify-end gap-2 pt-3">
                <Button type="button" variant="secondary" onClick={() => setShowCreateModal(false)}>Close</Button>
                <Button type="submit" variant="accent" disabled={creating}>{creating ? 'Creating...' : 'Create Customer'}</Button>
              </div>
            </form>
          </Card>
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
                      <img src={c.avatar || 'https://images.pexels.com/photos/220453/pexels-photo-220453.jpeg?auto=compress&cs=tinysrgb&w=100'} alt="" className="w-10 h-10 rounded-lg object-cover" />
                      <div>
                        <p className="font-semibold text-primary-900 dark:text-white text-sm">{c.first_name} {c.last_name}</p>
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
                <img src={c.avatar || 'https://images.pexels.com/photos/220453/pexels-photo-220453.jpeg?auto=compress&cs=tinysrgb&w=100'} alt="" className="w-12 h-12 rounded-lg object-cover" />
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
              <div className="flex gap-2">
                <Button size="sm" variant="primary" onClick={() => setEditingCustomerId(c.id)} className="flex-1"><Eye className="w-4 h-4" /> View</Button>
                <Button size="sm" variant="secondary" onClick={() => setEditingCustomerId(c.id)} className="flex-1"><Edit className="w-4 h-4" /> Edit</Button>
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
