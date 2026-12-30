import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Building2, Search, Edit, Trash2, CheckCircle2, XCircle, Clock, PauseCircle,
  History, X, AlertCircle, Check, Sliders, Save,
} from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { supabaseAdmin as supabase } from '../../lib/supabase';
import {
  DEFAULT_EXTERNAL_BANK_FORM_CONFIG,
  EXTERNAL_BANK_FORM_CONFIG_KEY,
  mergeExternalBankFormConfig,
  type ExternalBankFormConfig,
} from '../../utils/externalBankFormConfig';

interface ExternalAccountRecord {
  id: string;
  customer_id: string;
  reference_number: string;
  bank_name: string;
  account_holder_name: string;
  account_number: string;
  routing_number: string;
  account_type: string;
  description?: string | null;
  description_2?: string | null;
  status: 'Pending Review' | 'Approved' | 'Declined' | 'Suspended';
  admin_notes?: string | null;
  created_at: string;
  updated_at: string;
  customers?: { first_name: string; last_name: string; email: string } | null;
}

interface HistoryRecord {
  id: string;
  action: string;
  status?: string | null;
  note?: string | null;
  performed_by?: string | null;
  created_at: string;
}

const statusVariant: Record<string, 'success' | 'warning' | 'error' | 'neutral'> = {
  Approved: 'success',
  'Pending Review': 'warning',
  Declined: 'error',
  Suspended: 'error',
};

export function AdminExternalBanksPage() {
  const [records, setRecords] = useState<ExternalAccountRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [editing, setEditing] = useState<ExternalAccountRecord | null>(null);
  const [historyFor, setHistoryFor] = useState<ExternalAccountRecord | null>(null);
  const [historyRows, setHistoryRows] = useState<HistoryRecord[]>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [showConfig, setShowConfig] = useState(false);
  const [formConfig, setFormConfig] = useState<ExternalBankFormConfig>(DEFAULT_EXTERNAL_BANK_FORM_CONFIG);
  const [optionsText, setOptionsText] = useState(DEFAULT_EXTERNAL_BANK_FORM_CONFIG.accountTypeOptions.join(', '));
  const [savingConfig, setSavingConfig] = useState(false);

  const loadFormConfig = async () => {
    const { data } = await supabase
      .from('settings')
      .select('value')
      .eq('key', EXTERNAL_BANK_FORM_CONFIG_KEY)
      .maybeSingle();
    const merged = mergeExternalBankFormConfig(data?.value);
    setFormConfig(merged);
    setOptionsText(merged.accountTypeOptions.join(', '));
  };

  const handleSaveFormConfig = async () => {
    setSavingConfig(true);
    setMessage(null);
    const parsedOptions = optionsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const nextConfig: ExternalBankFormConfig = {
      ...formConfig,
      accountTypeOptions: parsedOptions.length > 0 ? parsedOptions : DEFAULT_EXTERNAL_BANK_FORM_CONFIG.accountTypeOptions,
    };
    const { error } = await supabase
      .from('settings')
      .upsert([{ key: EXTERNAL_BANK_FORM_CONFIG_KEY, value: nextConfig }], { onConflict: 'key' });
    setSavingConfig(false);
    if (error) {
      setMessage({ text: 'Error saving form configuration: ' + error.message, type: 'error' });
      return;
    }
    setFormConfig(nextConfig);
    setOptionsText(nextConfig.accountTypeOptions.join(', '));
    setMessage({ text: 'External bank form configuration saved and synced to customer portal.', type: 'success' });
  };

  const fetchRecords = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('external_bank_accounts')
      .select('*, customers(first_name, last_name, email)')
      .order('created_at', { ascending: false });

    if (error) {
      setMessage({ text: 'Error loading external bank requests: ' + error.message, type: 'error' });
    } else if (data) {
      setRecords(data as ExternalAccountRecord[]);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchRecords();
    loadFormConfig();
  }, []);

  const recordHistory = async (ext: ExternalAccountRecord, action: string, status: string, note: string) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      await supabase.from('external_account_history').insert([{
        external_account_id: ext.id,
        customer_id: ext.customer_id,
        action,
        status,
        note,
        performed_by: user?.email || 'admin',
      }]);
    } catch {
      // Non-blocking audit write
    }
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    setSaving(true);
    setMessage(null);
    try {
      const payload = {
        bank_name: editing.bank_name.trim(),
        account_holder_name: editing.account_holder_name.trim(),
        account_number: editing.account_number.trim(),
        routing_number: editing.routing_number.trim(),
        account_type: editing.account_type,
        description: (editing.description || '').trim() || null,
        description_2: (editing.description_2 || '').trim() || null,
        status: editing.status,
        admin_notes: (editing.admin_notes || '').trim() || null,
        updated_at: new Date().toISOString(),
      };

      const { error } = await supabase
        .from('external_bank_accounts')
        .update(payload)
        .eq('id', editing.id);

      if (error) throw error;

      await recordHistory(editing, 'updated', editing.status, `Edited external bank details (${payload.bank_name}, status: ${payload.status}).`);
      setMessage({ text: `Saved changes to ${editing.reference_number}.`, type: 'success' });
      setEditing(null);
      await fetchRecords();
    } catch (err: any) {
      setMessage({ text: 'Error saving external account: ' + err.message, type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStatus = async (ext: ExternalAccountRecord, newStatus: ExternalAccountRecord['status']) => {
    setMessage(null);
    const { error } = await supabase
      .from('external_bank_accounts')
      .update({ status: newStatus, updated_at: new Date().toISOString() })
      .eq('id', ext.id);

    if (error) {
      setMessage({ text: 'Error updating status: ' + error.message, type: 'error' });
      return;
    }

    await recordHistory(ext, 'status_change', newStatus, `Status changed to ${newStatus}.`);
    setMessage({ text: `${ext.reference_number} marked as ${newStatus}.`, type: 'success' });
    fetchRecords();
  };

  const handleDelete = async (ext: ExternalAccountRecord) => {
    if (!window.confirm(`Remove external bank request ${ext.reference_number} (${ext.bank_name})?`)) return;
    setMessage(null);
    const { error } = await supabase.from('external_bank_accounts').delete().eq('id', ext.id);
    if (error) {
      setMessage({ text: 'Error removing record: ' + error.message, type: 'error' });
      return;
    }
    setMessage({ text: `Removed ${ext.reference_number}.`, type: 'success' });
    fetchRecords();
  };

  const openHistory = async (ext: ExternalAccountRecord) => {
    setHistoryFor(ext);
    const { data } = await supabase
      .from('external_account_history')
      .select('*')
      .eq('external_account_id', ext.id)
      .order('created_at', { ascending: false });
    setHistoryRows((data || []) as HistoryRecord[]);
  };

  const filtered = records.filter((r) => {
    const custName = `${r.customers?.first_name || ''} ${r.customers?.last_name || ''} ${r.customers?.email || ''}`;
    const q = search.toLowerCase();
    const matchSearch =
      r.bank_name.toLowerCase().includes(q) ||
      r.account_holder_name.toLowerCase().includes(q) ||
      r.reference_number.toLowerCase().includes(q) ||
      custName.toLowerCase().includes(q);
    const matchStatus = statusFilter === 'All' || r.status === statusFilter;
    return matchSearch && matchStatus;
  });

  return (
    <div className="space-y-6">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <Building2 className="w-7 h-7 text-accent-500" />
            <h1 className="text-3xl font-serif font-bold text-primary-900 dark:text-white">External Bank Management</h1>
          </div>
          <p className="text-secondary-500 dark:text-secondary-400">
            Review, edit, approve, decline, suspend, or remove simulated external bank account submissions.
          </p>
        </div>
        <Button variant="secondary" onClick={() => setShowConfig(!showConfig)}>
          <Sliders className="w-4 h-4 mr-2" /> {showConfig ? 'Hide Form Settings' : 'Form Settings'}
        </Button>
      </motion.div>

      {showConfig && (
        <Card className="p-6 border border-accent-500/30 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-serif font-bold text-primary-900 dark:text-white">External Bank Form Configuration</h2>
              <p className="text-xs text-secondary-500">Edit visible labels, descriptions, field visibility, required flags, and account-type options.</p>
            </div>
            <Button variant="accent" size="sm" onClick={handleSaveFormConfig} disabled={savingConfig}>
              <Save className="w-4 h-4 mr-1.5" /> {savingConfig ? 'Saving...' : 'Save Form Settings'}
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-semibold block mb-1">Form Title</label>
              <input className="input-premium" value={formConfig.formTitle} onChange={(e) => setFormConfig({ ...formConfig, formTitle: e.target.value })} />
            </div>
            <div>
              <label className="text-xs font-semibold block mb-1">Submit Button Text</label>
              <input className="input-premium" value={formConfig.submitLabel} onChange={(e) => setFormConfig({ ...formConfig, submitLabel: e.target.value })} />
            </div>
            <div className="md:col-span-2">
              <label className="text-xs font-semibold block mb-1">Form Description / Instructions (Optional)</label>
              <textarea rows={2} className="input-premium" value={formConfig.formDescription} onChange={(e) => setFormConfig({ ...formConfig, formDescription: e.target.value })} />
            </div>
            <div className="md:col-span-2">
              <label className="text-xs font-semibold block mb-1">Account Type Options (comma-separated)</label>
              <input className="input-premium" value={optionsText} onChange={(e) => setOptionsText(e.target.value)} />
            </div>
          </div>

          <div className="space-y-2">
            {(Object.keys(formConfig.fields) as Array<keyof ExternalBankFormConfig['fields']>).map((key) => {
              const cfg = formConfig.fields[key];
              return (
                <div key={key} className="flex flex-col sm:flex-row sm:items-center gap-3 p-3 rounded-xl bg-secondary-50 dark:bg-secondary-800/50">
                  <code className="text-xs text-accent-600 dark:text-accent-400 sm:w-44">{key}</code>
                  <input
                    className="input-premium flex-1 py-1.5"
                    value={cfg.label}
                    onChange={(e) => setFormConfig({
                      ...formConfig,
                      fields: { ...formConfig.fields, [key]: { ...cfg, label: e.target.value } },
                    })}
                  />
                  <label className="flex items-center gap-1.5 text-xs font-medium whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={cfg.visible}
                      onChange={(e) => setFormConfig({
                        ...formConfig,
                        fields: { ...formConfig.fields, [key]: { ...cfg, visible: e.target.checked } },
                      })}
                    />
                    Visible
                  </label>
                  <label className="flex items-center gap-1.5 text-xs font-medium whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={cfg.required}
                      onChange={(e) => setFormConfig({
                        ...formConfig,
                        fields: { ...formConfig.fields, [key]: { ...cfg, required: e.target.checked } },
                      })}
                    />
                    Required
                  </label>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {message && (
        <div className={`p-3 rounded-xl border text-sm font-medium flex items-center gap-2 ${
          message.type === 'success'
            ? 'bg-success-500/10 text-success-700 dark:text-success-400 border-success-500/20'
            : 'bg-error-500/10 text-error-700 dark:text-error-400 border-error-500/20'
        }`}>
          {message.type === 'success' ? <Check className="w-4 h-4 flex-shrink-0" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
          {message.text}
        </div>
      )}

      {/* Search & Filter */}
      <Card className="p-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-secondary-400" />
            <input
              type="text"
              placeholder="Search by customer, bank, holder, or reference..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="input-premium pl-11"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="input-premium sm:w-48"
          >
            <option value="All">All Statuses</option>
            <option value="Pending Review">Pending Review</option>
            <option value="Approved">Approved</option>
            <option value="Declined">Declined</option>
            <option value="Suspended">Suspended</option>
          </select>
        </div>
      </Card>

      {/* Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="w-full max-w-2xl p-6 relative max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="absolute right-4 top-4 p-1.5 rounded-lg text-secondary-400 hover:bg-secondary-100 dark:hover:bg-secondary-800"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-xl font-serif font-bold text-primary-900 dark:text-white mb-1">
              Edit External Bank Account
            </h2>
            <p className="text-xs font-mono text-secondary-500 mb-4">Ref: {editing.reference_number}</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold block mb-1">External Bank Name</label>
                <input className="input-premium" value={editing.bank_name} onChange={(e) => setEditing({ ...editing, bank_name: e.target.value })} />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Account Holder's Name</label>
                <input className="input-premium" value={editing.account_holder_name} onChange={(e) => setEditing({ ...editing, account_holder_name: e.target.value })} />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Account Number (Simulated)</label>
                <input className="input-premium font-mono" value={editing.account_number} onChange={(e) => setEditing({ ...editing, account_number: e.target.value })} />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Routing Number (Simulated)</label>
                <input className="input-premium font-mono" value={editing.routing_number} onChange={(e) => setEditing({ ...editing, routing_number: e.target.value })} />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Account Type</label>
                <select className="input-premium" value={editing.account_type} onChange={(e) => setEditing({ ...editing, account_type: e.target.value as 'Checking' | 'Savings' })}>
                  {formConfig.accountTypeOptions.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Linked Account Status</label>
                <select className="input-premium" value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value as ExternalAccountRecord['status'] })}>
                  <option value="Pending Review">Pending Review</option>
                  <option value="Approved">Approved</option>
                  <option value="Declined">Declined</option>
                  <option value="Suspended">Suspended</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">{formConfig.fields.description.label}</label>
                <input className="input-premium" value={editing.description || ''} onChange={(e) => setEditing({ ...editing, description: e.target.value })} />
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">{formConfig.fields.description_2.label}</label>
                <input className="input-premium" value={editing.description_2 || ''} onChange={(e) => setEditing({ ...editing, description_2: e.target.value })} />
              </div>
              <div className="md:col-span-2">
                <label className="text-xs font-semibold block mb-1">Administrative Notes (Visible to Customer)</label>
                <textarea rows={3} className="input-premium" value={editing.admin_notes || ''} onChange={(e) => setEditing({ ...editing, admin_notes: e.target.value })} />
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
              <Button variant="accent" onClick={handleSaveEdit} disabled={saving}>{saving ? 'Saving...' : 'Save Changes'}</Button>
            </div>
          </Card>
        </div>
      )}

      {/* History Modal */}
      {historyFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <Card className="w-full max-w-lg p-6 relative max-h-[80vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setHistoryFor(null)}
              className="absolute right-4 top-4 p-1.5 rounded-lg text-secondary-400 hover:bg-secondary-100 dark:hover:bg-secondary-800"
            >
              <X className="w-5 h-5" />
            </button>
            <h2 className="text-lg font-serif font-bold text-primary-900 dark:text-white mb-1">
              Modification History
            </h2>
            <p className="text-xs font-mono text-secondary-500 mb-4">{historyFor.reference_number} — {historyFor.bank_name}</p>
            {historyRows.length === 0 ? (
              <p className="text-sm text-secondary-500">No history entries recorded yet.</p>
            ) : (
              <div className="space-y-3">
                {historyRows.map((h) => (
                  <div key={h.id} className="p-3 rounded-xl bg-secondary-50 dark:bg-secondary-800/50 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold uppercase text-primary-900 dark:text-white">{h.action.replace('_', ' ')}</span>
                      {h.status && <Badge variant={statusVariant[h.status] || 'neutral'}>{h.status}</Badge>}
                    </div>
                    {h.note && <p className="text-secondary-600 dark:text-secondary-300">{h.note}</p>}
                    <p className="text-secondary-400">{new Date(h.created_at).toLocaleString()} {h.performed_by ? `• ${h.performed_by}` : ''}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* Records List */}
      {loading ? (
        <Card className="p-8 text-center text-secondary-500">Loading external bank submissions...</Card>
      ) : filtered.length === 0 ? (
        <Card className="p-8 text-center text-secondary-500">No external bank account requests found.</Card>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filtered.map((ext) => (
            <Card key={ext.id} className="p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-1">
                    <h3 className="font-serif text-lg font-bold text-primary-900 dark:text-white">{ext.bank_name}</h3>
                    <Badge variant={statusVariant[ext.status] || 'neutral'}>{ext.status}</Badge>
                    <span className="text-xs font-mono text-secondary-400">{ext.reference_number}</span>
                  </div>
                  <p className="text-sm text-secondary-600 dark:text-secondary-300">
                    Customer: <span className="font-semibold text-primary-900 dark:text-white">{ext.customers?.first_name} {ext.customers?.last_name}</span> ({ext.customers?.email || '—'})
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => handleQuickStatus(ext, 'Approved')} title="Approve">
                    <CheckCircle2 className="w-3.5 h-3.5 mr-1 text-success-600" /> Approve
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => handleQuickStatus(ext, 'Declined')} title="Decline">
                    <XCircle className="w-3.5 h-3.5 mr-1 text-error-600" /> Decline
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => handleQuickStatus(ext, 'Pending Review')} title="Set Pending">
                    <Clock className="w-3.5 h-3.5 mr-1 text-warning-600" /> Pending
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => handleQuickStatus(ext, 'Suspended')} title="Suspend">
                    <PauseCircle className="w-3.5 h-3.5 mr-1 text-secondary-500" /> Suspend
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm pt-3 border-t border-secondary-100 dark:border-secondary-800">
                <div><p className="text-xs text-secondary-400">Account Holder</p><p className="font-medium text-primary-900 dark:text-white">{ext.account_holder_name}</p></div>
                <div><p className="text-xs text-secondary-400">Account Number</p><p className="font-mono text-primary-900 dark:text-white">{ext.account_number}</p></div>
                <div><p className="text-xs text-secondary-400">Routing Number</p><p className="font-mono text-primary-900 dark:text-white">{ext.routing_number}</p></div>
                <div><p className="text-xs text-secondary-400">Account Type</p><p className="font-medium text-primary-900 dark:text-white">{ext.account_type}</p></div>
              </div>

              {(ext.description || ext.description_2 || ext.admin_notes) && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  {ext.description && (
                    <div className="p-2.5 rounded-lg bg-secondary-50 dark:bg-secondary-800/50">
                      <span className="font-semibold text-secondary-500 block mb-0.5">{formConfig.fields.description.label}</span>
                      {ext.description}
                    </div>
                  )}
                  {ext.description_2 && (
                    <div className="p-2.5 rounded-lg bg-secondary-50 dark:bg-secondary-800/50">
                      <span className="font-semibold text-secondary-500 block mb-0.5">{formConfig.fields.description_2.label}</span>
                      {ext.description_2}
                    </div>
                  )}
                  {ext.admin_notes && (
                    <div className="p-2.5 rounded-lg bg-accent-500/10 border border-accent-500/20">
                      <span className="font-semibold text-accent-700 dark:text-accent-300 block mb-0.5">Admin Notes</span>
                      {ext.admin_notes}
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-secondary-100 dark:border-secondary-800">
                <span className="text-xs text-secondary-400">Submitted {new Date(ext.created_at).toLocaleString()}</span>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => openHistory(ext)}>
                    <History className="w-3.5 h-3.5 mr-1" /> History
                  </Button>
                  <Button size="sm" variant="primary" onClick={() => setEditing(ext)}>
                    <Edit className="w-3.5 h-3.5 mr-1" /> Edit
                  </Button>
                  <Button size="sm" variant="danger" onClick={() => handleDelete(ext)}>
                    <Trash2 className="w-3.5 h-3.5 mr-1" /> Remove
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
