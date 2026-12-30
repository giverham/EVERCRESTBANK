import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Building2, Plus, CheckCircle2, AlertCircle, Clock, X, Trash2 } from 'lucide-react';
import { Card, SectionHeading } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../context/AuthContext';
import { useSupabaseData } from '../../hooks/useSupabaseData';
import { supabaseCustomer as supabase } from '../../lib/supabase';
import {
  DEFAULT_EXTERNAL_BANK_FORM_CONFIG,
  EXTERNAL_BANK_FORM_CONFIG_KEY,
  mergeExternalBankFormConfig,
  type ExternalBankFormConfig,
} from '../../utils/externalBankFormConfig';

interface ExternalBankAccount {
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
}

const POPULAR_BANKS = [
  'Bank of America',
  'Chase Bank',
  'Citibank',
  'Wells Fargo',
  'Capital One',
  'TD Bank',
  'PNC Bank',
  'U.S. Bank',
  'Truist Bank',
  'HSBC Bank',
];

const statusVariant: Record<string, 'success' | 'warning' | 'error' | 'neutral'> = {
  Approved: 'success',
  'Pending Review': 'warning',
  Declined: 'error',
  Suspended: 'error',
};

function maskAccountNumber(num: string) {
  if (!num) return '••••';
  return num.length <= 4 ? num : `•••• ${num.slice(-4)}`;
}

const EMPTY_FORM = {
  bank_name: '',
  account_holder_name: '',
  account_number: '',
  routing_number: '',
  account_type: '',
  description: '',
  description_2: '',
};

export function ExternalAccountsPage() {
  const { user } = useAuth();
  const { data: externalAccounts, loading } = useSupabaseData<ExternalBankAccount>('external_bank_accounts');
  const [localAdded, setLocalAdded] = useState<ExternalBankAccount[]>([]);
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [unlinkingId, setUnlinkingId] = useState<string | null>(null);
  const [formConfig, setFormConfig] = useState<ExternalBankFormConfig>(DEFAULT_EXTERNAL_BANK_FORM_CONFIG);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  useEffect(() => {
    const loadFormConfig = async () => {
      const { data } = await supabase
        .from('settings')
        .select('value')
        .eq('key', EXTERNAL_BANK_FORM_CONFIG_KEY)
        .maybeSingle();
      if (data?.value) {
        setFormConfig(mergeExternalBankFormConfig(data.value));
      }
    };
    loadFormConfig();
  }, []);

  const handleOpenForm = () => {
    setForm(EMPTY_FORM);
    setMessage(null);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.id) return;
    setMessage(null);

    const handleUnlinkAccount = async (ext: ExternalBankAccount) => {
    if (!window.confirm(`Are you sure you want to unlink ${ext.bank_name} (${maskAccountNumber(ext.account_number)})? This will remove it from your active linked accounts.`)) {
      return;
    }
    setMessage(null);
    setUnlinkingId(ext.id);
    try {
      const { error } = await supabase
        .from('external_bank_accounts')
        .delete()
        .eq('id', ext.id);
      if (error) throw error;
      setRemovedIds((prev) => [...prev, ext.id]);
      setLocalAdded((prev) => prev.filter((item) => item.id !== ext.id));
      setMessage({ text: `${ext.bank_name} (${ext.reference_number}) has been unlinked.`, type: 'success' });
    } catch (err: any) {
      setMessage({ text: err?.message || 'Unable to unlink account.', type: 'error' });
    } finally {
      setUnlinkingId(null);
    }
  };

  const { fields } = formConfig;
  const visibleAccounts = [
    ...localAdded.filter((l) => !externalAccounts.some((e) => e.id === l.id)),
    ...externalAccounts,
  ].filter((a) => !removedIds.includes(a.id));
    if (
      (fields.bank_name.visible && fields.bank_name.required && !form.bank_name.trim()) ||
      (fields.account_holder_name.visible && fields.account_holder_name.required && !form.account_holder_name.trim()) ||
      (fields.account_number.visible && fields.account_number.required && !form.account_number.trim()) ||
      (fields.routing_number.visible && fields.routing_number.required && !form.routing_number.trim()) ||
      (fields.account_type.visible && fields.account_type.required && !form.account_type.trim()) ||
      (fields.description.visible && fields.description.required && !form.description.trim()) ||
      (fields.description_2.visible && fields.description_2.required && !form.description_2.trim())
    ) {
      setMessage({ text: 'Please fill in all required fields.', type: 'error' });
      return;
    }

    setSubmitting(true);
    try {
      const refNum = `EXT-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
      const { data: inserted, error } = await supabase
        .from('external_bank_accounts')
        .insert([{
          customer_id: user.id,
          reference_number: refNum,
          bank_name: form.bank_name.trim(),
          account_holder_name: form.account_holder_name.trim(),
          account_number: form.account_number.trim(),
          routing_number: form.routing_number.trim(),
          account_type: form.account_type.trim() || 'Checking',
          description: form.description.trim() || null,
          description_2: form.description_2.trim() || null,
          status: 'Pending Review',
        }])
        .select()
        .single();

      if (error) throw error;

      if (inserted?.id) {
        setLocalAdded((prev) => [inserted as ExternalBankAccount, ...prev.filter((r) => r.id !== inserted.id)]);
        await supabase.from('external_account_history').insert([{
          external_account_id: inserted.id,
          customer_id: user.id,
          action: 'submitted',
          status: 'Pending Review',
          note: `Submitted external ${form.account_type || 'account'} link request (${form.bank_name.trim()}).`,
          performed_by: user.email,
        }]);
      }

      setMessage({
        text: `Link request submitted (${refNum}). Initial status: Pending Review.`,
        type: 'success',
      });
      setForm(EMPTY_FORM);
      setShowForm(false);
    } catch (err: any) {
      setMessage({ text: err?.message || 'Unable to submit link request.', type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlinkAccount = async (ext: ExternalBankAccount) => {
    if (!window.confirm(`Are you sure you want to unlink ${ext.bank_name} (${maskAccountNumber(ext.account_number)})? This will remove it from your active linked accounts.`)) {
      return;
    }
    setMessage(null);
    setUnlinkingId(ext.id);
    try {
      const { error } = await supabase
        .from('external_bank_accounts')
        .delete()
        .eq('id', ext.id);
      if (error) throw error;
      setRemovedIds((prev) => [...prev, ext.id]);
      setLocalAdded((prev) => prev.filter((item) => item.id !== ext.id));
      setMessage({ text: `${ext.bank_name} (${ext.reference_number}) has been unlinked.`, type: 'success' });
    } catch (err: any) {
      setMessage({ text: err?.message || 'Unable to unlink account.', type: 'error' });
    } finally {
      setUnlinkingId(null);
    }
  };

  const { fields } = formConfig;
  const visibleAccounts = [
    ...localAdded.filter((l) => !externalAccounts.some((e) => e.id === l.id)),
    ...externalAccounts,
  ].filter((a) => !removedIds.includes(a.id));

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <SectionHeading
          center={false}
          eyebrow="External Accounts"
          title="Linked External Banks"
          subtitle=""
        />
        <Button variant="accent" onClick={handleOpenForm}>
          <Plus className="w-4 h-4 mr-2" /> Link External Bank Account for Transactions
        </Button>
      </div>

      {message && (
        <div className={`p-4 rounded-xl border text-sm font-medium flex items-center gap-2 ${
          message.type === 'success'
            ? 'bg-success-500/10 text-success-700 dark:text-success-400 border-success-500/20'
            : 'bg-error-500/10 text-error-700 dark:text-error-400 border-error-500/20'
        }`}>
          {message.type === 'success' ? <CheckCircle2 className="w-5 h-5 flex-shrink-0" /> : <AlertCircle className="w-5 h-5 flex-shrink-0" />}
          <span>{message.text}</span>
        </div>
      )}

      {showForm && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
          <Card className="p-6 border border-accent-500/30">
            <div className="flex items-start justify-between mb-5">
              <div>
                <h2 className="font-serif text-xl font-bold text-primary-900 dark:text-white">
                  {formConfig.formTitle}
                </h2>
                {formConfig.formDescription && (
                  <p className="text-sm text-secondary-500 dark:text-secondary-400 mt-1">
                    {formConfig.formDescription}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1.5 rounded-lg text-secondary-400 hover:bg-secondary-100 dark:hover:bg-secondary-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {fields.bank_name.visible && (
                <div>
                  <label className="block text-sm font-medium text-secondary-700 dark:text-secondary-300 mb-1">
                    {fields.bank_name.label}{fields.bank_name.required ? ' *' : ''}
                  </label>
                  <input
                    list="popular-banks"
                    type="text"
                    required={fields.bank_name.required}
                    value={form.bank_name}
                    onChange={(e) => setForm({ ...form, bank_name: e.target.value })}
                    className="input-premium"
                  />
                  <datalist id="popular-banks">
                    {POPULAR_BANKS.map((bank) => (
                      <option key={bank} value={bank} />
                    ))}
                  </datalist>
                </div>
              )}

              {fields.account_holder_name.visible && (
                <div>
                  <label className="block text-sm font-medium text-secondary-700 dark:text-secondary-300 mb-1">
                    {fields.account_holder_name.label}{fields.account_holder_name.required ? ' *' : ''}
                  </label>
                  <input
                    type="text"
                    required={fields.account_holder_name.required}
                    value={form.account_holder_name}
                    onChange={(e) => setForm({ ...form, account_holder_name: e.target.value })}
                    className="input-premium"
                  />
                </div>
              )}

              {fields.account_number.visible && (
                <div>
                  <label className="block text-sm font-medium text-secondary-700 dark:text-secondary-300 mb-1">
                    {fields.account_number.label}{fields.account_number.required ? ' *' : ''}
                  </label>
                  <input
                    type="text"
                    required={fields.account_number.required}
                    value={form.account_number}
                    onChange={(e) => setForm({ ...form, account_number: e.target.value })}
                    className="input-premium font-mono"
                  />
                </div>
              )}

              {fields.routing_number.visible && (
                <div>
                  <label className="block text-sm font-medium text-secondary-700 dark:text-secondary-300 mb-1">
                    {fields.routing_number.label}{fields.routing_number.required ? ' *' : ''}
                  </label>
                  <input
                    type="text"
                    required={fields.routing_number.required}
                    value={form.routing_number}
                    onChange={(e) => setForm({ ...form, routing_number: e.target.value })}
                    className="input-premium font-mono"
                  />
                </div>
              )}

              {fields.account_type.visible && (
                <div>
                  <label className="block text-sm font-medium text-secondary-700 dark:text-secondary-300 mb-1">
                    {fields.account_type.label}{fields.account_type.required ? ' *' : ''}
                  </label>
                  <select
                    required={fields.account_type.required}
                    value={form.account_type}
                    onChange={(e) => setForm({ ...form, account_type: e.target.value })}
                    className="input-premium"
                  >
                    <option value=""></option>
                    {formConfig.accountTypeOptions.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </div>
              )}

              {fields.description.visible && (
                <div>
                  <label className="block text-sm font-medium text-secondary-700 dark:text-secondary-300 mb-1">
                    {fields.description.label}{fields.description.required ? ' *' : ''}
                  </label>
                  <input
                    type="text"
                    required={fields.description.required}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    className="input-premium"
                  />
                </div>
              )}

              {fields.description_2.visible && (
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-secondary-700 dark:text-secondary-300 mb-1">
                    {fields.description_2.label}{fields.description_2.required ? ' *' : ''}
                  </label>
                  <input
                    type="text"
                    required={fields.description_2.required}
                    value={form.description_2}
                    onChange={(e) => setForm({ ...form, description_2: e.target.value })}
                    className="input-premium"
                  />
                </div>
              )}

              <div className="md:col-span-2 flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" onClick={() => setShowForm(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="accent" disabled={submitting}>
                  {submitting ? 'Submitting...' : formConfig.submitLabel}
                </Button>
              </div>
            </form>
          </Card>
        </motion.div>
      )}

      {loading ? (
        <Card className="p-8 text-center text-secondary-500">Loading external bank accounts...</Card>
      ) : visibleAccounts.length === 0 ? (
        <Card className="p-10 text-center space-y-3">
          <Building2 className="w-10 h-10 text-secondary-400 mx-auto" />
          <p className="font-semibold text-primary-900 dark:text-white">No external bank accounts linked</p>
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {visibleAccounts.map((ext) => (
            <Card key={ext.id} className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary-50 dark:bg-primary-900/30 flex items-center justify-center text-accent-500">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-serif font-bold text-lg text-primary-900 dark:text-white">{ext.bank_name}</h3>
                    <p className="text-xs font-mono text-secondary-500">Ref: {ext.reference_number}</p>
                  </div>
                </div>
                <Badge variant={statusVariant[ext.status] || 'neutral'}>{ext.status}</Badge>
              </div>

              <div className="grid grid-cols-2 gap-3 text-sm border-t border-secondary-100 dark:border-secondary-800 pt-4">
                <div>
                  <p className="text-xs text-secondary-400">{fields.account_holder_name.label}</p>
                  <p className="font-medium text-primary-900 dark:text-white">{ext.account_holder_name}</p>
                </div>
                <div>
                  <p className="text-xs text-secondary-400">{fields.account_type.label}</p>
                  <p className="font-medium text-primary-900 dark:text-white">{ext.account_type}</p>
                </div>
                <div>
                  <p className="text-xs text-secondary-400">{fields.account_number.label}</p>
                  <p className="font-mono text-primary-900 dark:text-white">{maskAccountNumber(ext.account_number)}</p>
                </div>
                <div>
                  <p className="text-xs text-secondary-400">{fields.routing_number.label}</p>
                  <p className="font-mono text-primary-900 dark:text-white">{ext.routing_number}</p>
                </div>
              </div>

              {ext.description && (
                <div className="text-sm text-secondary-600 dark:text-secondary-300 bg-secondary-50 dark:bg-secondary-800/50 rounded-lg p-3">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-secondary-400 block mb-0.5">{fields.description.label}</span>
                  {ext.description}
                </div>
              )}

              {ext.description_2 && (
                <div className="text-sm text-secondary-600 dark:text-secondary-300 bg-secondary-50 dark:bg-secondary-800/50 rounded-lg p-3">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-secondary-400 block mb-0.5">{fields.description_2.label}</span>
                  {ext.description_2}
                </div>
              )}

              {ext.admin_notes && (
                <div className="p-3 rounded-lg bg-accent-500/10 border border-accent-500/20 text-xs">
                  <p className="font-semibold text-accent-700 dark:text-accent-300 mb-0.5">Administrator Note</p>
                  <p className="text-secondary-700 dark:text-secondary-200">{ext.admin_notes}</p>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-secondary-400 pt-2 border-t border-secondary-100 dark:border-secondary-800">
                <div className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  Submitted {new Date(ext.created_at).toLocaleString()}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  disabled={unlinkingId === ext.id}
                  onClick={() => handleUnlinkAccount(ext)}
                >
                  <Trash2 className="w-3.5 h-3.5 mr-1" />
                  {unlinkingId === ext.id ? 'Unlinking...' : 'Unlink Account'}
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
