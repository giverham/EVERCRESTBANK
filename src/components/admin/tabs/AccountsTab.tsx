import { useState, useEffect } from "react";
import { supabaseAdmin as supabase } from "../../../lib/supabase";
import { Card } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { Wallet, Plus, Lock, Unlock, Clock, ShieldAlert } from "lucide-react";
import {
  getEffectiveRestriction,
  formatRestrictionDate,
  toDatetimeLocalValue,
} from "../../../utils/restrictions";
export function AccountsTab({ customerId }: { customerId: string }) {
  const [accounts, setAccounts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingAccount, setEditingAccount] = useState<any>(null);
  const [restrictingAccount, setRestrictingAccount] = useState<any>(null);
  const [restrictionMsg, setRestrictionMsg] = useState<string | null>(null);
  const fetchAccounts = async () => {
    const { data } = await supabase
      .from("accounts")
      .select("*")
      .eq("customer_id", customerId);
    if (data) setAccounts(data);
    setLoading(false);
  };
  useEffect(() => {
    fetchAccounts();
  }, [customerId]);
  const handleSave = async () => {
    if (!editingAccount) return;
    if (editingAccount.id) {
      /* Update existing */ const { error } = await supabase
        .from("accounts")
        .update(editingAccount)
        .eq("id", editingAccount.id);
      if (!error) {
        setEditingAccount(null);
        fetchAccounts();
      } else {
        alert("Error: " + error.message);
      }
    } else {
      /* Insert new */ const { error } = await supabase
        .from("accounts")
        .insert([{ ...editingAccount, id: `acc-${Date.now()}`, customer_id: customerId }]);
      if (!error) {
        setEditingAccount(null);
        fetchAccounts();
      } else {
        alert("Error: " + error.message);
      }
    }
  };
  const handleDelete = async (id: string) => {
    if (window.confirm("Are you sure you want to delete this account?")) {
      await supabase.from("accounts").delete().eq("id", id);
      fetchAccounts();
    }
  };
  const logAudit = async (accountId: string, action: string, status: string, reason: string | null, startAt: string | null, endAt: string | null) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      await supabase.from("restriction_audit_logs").insert([{
        entity_type: "account",
        entity_id: accountId,
        customer_id: customerId,
        action,
        status,
        reason,
        start_at: startAt,
        end_at: endAt,
        performed_by: user?.email || "admin",
      }]);
    } catch {
      // Non-blocking audit log fallback
    }
  };
  const handleSaveRestriction = async () => {
    if (!restrictingAccount) return;
    setRestrictionMsg(null);
    const rStatus = restrictingAccount.restriction_status || "Active";
    const isActive = rStatus === "Active";
    const startAt = !isActive && restrictingAccount.restriction_start_input
      ? new Date(restrictingAccount.restriction_start_input).toISOString()
      : !isActive
        ? new Date().toISOString()
        : null;
    const endAt = !isActive && restrictingAccount.restriction_end_input
      ? new Date(restrictingAccount.restriction_end_input).toISOString()
      : null;
    const reason = isActive ? null : (restrictingAccount.restriction_reason || "").trim() || null;

    const { error } = await supabase
      .from("accounts")
      .update({
        status: isActive ? "Active" : rStatus,
        restriction_status: rStatus,
        restriction_reason: reason,
        restriction_start_at: startAt,
        restriction_end_at: endAt,
      })
      .eq("id", restrictingAccount.id);

    if (error) {
      alert("Error updating restriction: " + error.message);
      return;
    }

    const action = isActive
      ? "unlock"
      : startAt && new Date(startAt).getTime() > Date.now()
        ? "schedule"
        : rStatus.toLowerCase();
    await logAudit(restrictingAccount.id, action, rStatus, reason, startAt, endAt);
    setRestrictionMsg(`Account restriction updated (${rStatus}).`);
    setRestrictingAccount(null);
    fetchAccounts();
  };
  const handleQuickUnlock = async (acc: any) => {
    const { error } = await supabase
      .from("accounts")
      .update({
        status: "Active",
        restriction_status: "Active",
        restriction_reason: null,
        restriction_start_at: null,
        restriction_end_at: null,
      })
      .eq("id", acc.id);
    if (error) {
      alert("Error unlocking account: " + error.message);
      return;
    }
    await logAudit(acc.id, "unlock", "Active", null, null, null);
    setRestrictionMsg(`${acc.name || acc.type} unlocked.`);
    fetchAccounts();
  };
  if (loading) return <div>Loading accounts...</div>;
  return (
    <div className="space-y-6">
      {" "}
      <div className="flex items-center justify-between">
        {" "}
        <h2 className="text-xl font-bold text-primary-900 dark:text-white">
          Bank Accounts
        </h2>{" "}
        <Button
          variant="primary"
          size="sm"
          onClick={() =>
            setEditingAccount({
              type: "Checking",
              currency: "USD",
              current_balance: 0,
              available_balance: 0,
            })
          }
        >
          {" "}
          <Plus className="w-4 h-4 mr-2" /> Add Account{" "}
        </Button>{" "}
      </div>{" "}
      {restrictionMsg && (
        <div className="p-3 rounded-xl bg-success-500/10 border border-success-500/20 text-success-700 dark:text-success-400 text-sm font-medium">
          {restrictionMsg}
        </div>
      )}
      {restrictingAccount && (
        <Card className="p-6 border border-warning-500/30">
          <h3 className="text-lg font-bold mb-1 text-primary-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-warning-500" />
            Manage Restriction — {restrictingAccount.name || restrictingAccount.type}
          </h3>
          <p className="text-xs text-secondary-500 mb-4">
            Lock immediately, schedule a future start date/time, or set an automatic unlock date/time.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium block mb-1">Restriction Status</label>
              <select
                value={restrictingAccount.restriction_status || "Locked"}
                onChange={(e) => setRestrictingAccount({ ...restrictingAccount, restriction_status: e.target.value })}
                className="input-premium"
              >
                <option value="Active">Active (Unlocked)</option>
                <option value="Locked">Locked</option>
                <option value="Restricted">Restricted</option>
              </select>
            </div>
            <div>
              <label className="text-sm font-medium block mb-1">Start Date & Time (blank = immediate)</label>
              <input
                type="datetime-local"
                value={restrictingAccount.restriction_start_input || ""}
                onChange={(e) => setRestrictingAccount({ ...restrictingAccount, restriction_start_input: e.target.value })}
                className="input-premium"
              />
            </div>
            <div>
              <label className="text-sm font-medium block mb-1">Auto-Unlock Date & Time (optional)</label>
              <input
                type="datetime-local"
                value={restrictingAccount.restriction_end_input || ""}
                onChange={(e) => setRestrictingAccount({ ...restrictingAccount, restriction_end_input: e.target.value })}
                className="input-premium"
              />
            </div>
            <div className="md:col-span-2">
              <label className="text-sm font-medium block mb-1">Administrative Reason / Customer Notice</label>
              <textarea
                rows={2}
                value={restrictingAccount.restriction_reason || ""}
                onChange={(e) => setRestrictingAccount({ ...restrictingAccount, restriction_reason: e.target.value })}
                className="input-premium"
                placeholder="Explain the simulated restriction to display in the customer portal..."
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRestrictingAccount(null)}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveRestriction}>Save Restriction</Button>
          </div>
        </Card>
      )}
      {editingAccount ? (
        <Card className="p-6">
          {" "}
          <h3 className="text-lg font-bold mb-4">
            {editingAccount.id ? "Edit Account" : "New Account"}
          </h3>{" "}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {" "}
            <div>
              <label className="text-sm block mb-1">Account Name</label>
              <input
                type="text"
                value={editingAccount.name || ""}
                onChange={(e) =>
                  setEditingAccount({ ...editingAccount, name: e.target.value })
                }
                className="input-premium"
              />
            </div>{" "}
            <div>
              <label className="text-sm block mb-1">Account Type</label>
              <select
                value={editingAccount.type || "Checking"}
                onChange={(e) =>
                  setEditingAccount({ ...editingAccount, type: e.target.value })
                }
                className="input-premium"
              >
                <option>Checking</option>
                <option>Savings</option>
                <option>Investment</option>
              </select>
            </div>{" "}
            <div>
              <label className="text-sm block mb-1">Account Number</label>
              <input
                type="text"
                value={editingAccount.number || ""}
                onChange={(e) =>
                  setEditingAccount({
                    ...editingAccount,
                    number: e.target.value,
                  })
                }
                className="input-premium"
              />
            </div>{" "}
            <div>
              <label className="text-sm block mb-1">Routing Number</label>
              <input
                type="text"
                value={editingAccount.routing || ""}
                onChange={(e) =>
                  setEditingAccount({
                    ...editingAccount,
                    routing: e.target.value,
                  })
                }
                className="input-premium"
              />
            </div>{" "}
            <div>
              <label className="text-sm block mb-1">ACH Routing Number</label>
              <input
                type="text"
                value={editingAccount.ach_routing || ""}
                onChange={(e) =>
                  setEditingAccount({
                    ...editingAccount,
                    ach_routing: e.target.value,
                  })
                }
                className="input-premium"
              />
            </div>{" "}
            <div>
              <label className="text-sm block mb-1">Wire Routing Number</label>
              <input
                type="text"
                value={editingAccount.wire_routing || ""}
                onChange={(e) =>
                  setEditingAccount({
                    ...editingAccount,
                    wire_routing: e.target.value,
                  })
                }
                className="input-premium"
              />
            </div>{" "}
            <div>
              <label className="text-sm block mb-1">Bank Name</label>
              <input
                type="text"
                value={editingAccount.bank_name || ""}
                onChange={(e) =>
                  setEditingAccount({
                    ...editingAccount,
                    bank_name: e.target.value,
                  })
                }
                className="input-premium"
              />
            </div>{" "}
            <div>
              <label className="text-sm block mb-1">Bank Address</label>
              <input
                type="text"
                value={editingAccount.bank_address || ""}
                onChange={(e) =>
                  setEditingAccount({
                    ...editingAccount,
                    bank_address: e.target.value,
                  })
                }
                className="input-premium"
              />
            </div>{" "}

            <div>
              <label className="text-sm block mb-1">Beneficiary</label>
              <input
                type="text"
                value={editingAccount.beneficiary || ""}
                onChange={(e) =>
                  setEditingAccount({
                    ...editingAccount,
                    beneficiary: e.target.value,
                  })
                }
                className="input-premium"
              />
            </div>{" "}
            <div>
              <label className="text-sm block mb-1">Account Balance ($)</label>
              <input
                type="number"
                step="0.01"
                value={editingAccount.current_balance ?? 0}
                onChange={(e) => {
                  const val = parseFloat(e.target.value) || 0;
                  setEditingAccount({
                    ...editingAccount,
                    current_balance: val,
                    available_balance: val,
                  });
                }}
                className="input-premium"
              />
            </div>
            <div>
              <label className="text-sm block mb-1">Account Status</label>
              <select
                value={editingAccount.status || "Active"}
                onChange={(e) =>
                  setEditingAccount({ ...editingAccount, status: e.target.value })
                }
                className="input-premium"
              >
                <option>Active</option>
                <option>Locked</option>
                <option>Frozen</option>
                <option>Restricted</option>
                <option>Dormant</option>
                <option>Under Review</option>
              </select>
            </div>
            <div className="flex items-center gap-2 md:pt-6">
              <input
                type="checkbox"
                id="is_fixed_savings"
                checked={!!editingAccount.is_fixed_savings}
                onChange={(e) =>
                  setEditingAccount({ ...editingAccount, is_fixed_savings: e.target.checked })
                }
                className="rounded border-secondary-300 text-primary-600 focus:ring-primary-500 w-4 h-4"
              />
              <label htmlFor="is_fixed_savings" className="text-sm font-medium text-primary-900 dark:text-white">Fixed Savings Account (Locks Transfers)</label>
            </div>
            <div className="flex items-center gap-2 md:pt-6">
              <input
                type="checkbox"
                id="is_investment"
                checked={!!editingAccount.is_investment}
                onChange={(e) =>
                  setEditingAccount({ ...editingAccount, is_investment: e.target.checked })
                }
                className="rounded border-secondary-300 text-primary-600 focus:ring-primary-500 w-4 h-4"
              />
              <label htmlFor="is_investment" className="text-sm font-medium text-primary-900 dark:text-white">Investment Account (Locks Transfers)</label>
            </div>
            <div>
              <label className="text-sm block mb-1">Maturity Date</label>
              <input
                type="date"
                value={editingAccount.maturity_date ? editingAccount.maturity_date.split('T')[0] : ""}
                onChange={(e) =>
                  setEditingAccount({ ...editingAccount, maturity_date: e.target.value ? new Date(e.target.value).toISOString() : null })
                }
                className="input-premium"
              />
            </div>
            <div className="md:col-span-2">
              <label className="text-sm block mb-1">Internal Notes</label>
              <textarea
                value={editingAccount.internal_notes || ""}
                onChange={(e) =>
                  setEditingAccount({ ...editingAccount, internal_notes: e.target.value })
                }
                className="input-premium h-20 w-full resize-none"
                placeholder="Write any administrative restriction details or notes here..."
              />
            </div>
          </div>{" "}
          <div className="mt-4 flex justify-end gap-2">
            {" "}
            <Button variant="secondary" onClick={() => setEditingAccount(null)}>
              Cancel
            </Button>{" "}
            <Button variant="primary" onClick={handleSave}>
              Save Account
            </Button>{" "}
          </div>{" "}
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {" "}
          {accounts.map((acc) => (
            <Card key={acc.id} className="p-4 flex flex-col justify-between">
              {" "}
              <div>
                {" "}
                <div className="flex items-center justify-between mb-2">
                  {" "}
                  <div className="flex items-center gap-2">
                    {" "}
                    <Wallet className="w-5 h-5 text-accent-500" />{" "}
                    <span className="font-bold text-primary-900 dark:text-white">
                      {acc.name || acc.type}
                    </span>{" "}
                  </div>{" "}
                  <span className="text-lg font-bold text-primary-900 dark:text-white">
                    ${acc.current_balance?.toLocaleString()}
                  </span>{" "}
                </div>{" "}
                <p className="text-sm text-secondary-500 mb-1">
                  Account: {acc.number}
                </p>{" "}
                <div className="flex flex-wrap gap-1 mt-1 mb-2">
                  <span className="text-xs px-2 py-0.5 rounded-full bg-secondary-100 dark:bg-secondary-800 text-secondary-700 dark:text-secondary-300">{acc.type}</span>
                  {(() => {
                    const eff = getEffectiveRestriction(acc);
                    if (eff.isRestricted) {
                      return <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-500/10 text-red-700 dark:text-red-400 font-semibold">{eff.statusLabel}</span>;
                    }
                    if (eff.isScheduled) {
                      return <span className="text-xs px-2 py-0.5 rounded-full bg-yellow-100 dark:bg-yellow-500/10 text-yellow-700 dark:text-yellow-400 font-semibold flex items-center gap-1"><Clock className="w-3 h-3" /> {eff.statusLabel}</span>;
                    }
                    if (acc.status && acc.status !== 'Active' && !eff.isExpired) {
                      return <span className="text-xs px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-500/10 text-red-700 dark:text-red-400">Status: {acc.status}</span>;
                    }
                    return null;
                  })()}
                  {acc.is_fixed_savings && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-yellow-100 dark:bg-yellow-500/10 text-yellow-700 dark:text-yellow-400">Fixed Savings</span>
                  )}
                  {acc.is_investment && (
                    <span className="text-xs px-2 py-0.5 rounded-full bg-blue-100 dark:bg-blue-500/10 text-blue-700 dark:text-blue-400">Investment</span>
                  )}
                </div>
                {(() => {
                  const eff = getEffectiveRestriction(acc);
                  if (!eff.isRestricted && !eff.isScheduled) return null;
                  return (
                    <div className="mt-2 p-2.5 rounded-lg bg-error-500/5 border border-error-500/20 text-xs space-y-0.5">
                      {eff.reason && <p className="font-medium text-error-700 dark:text-error-300">{eff.reason}</p>}
                      {eff.startAt && <p className="text-secondary-500">Start: {formatRestrictionDate(eff.startAt)}</p>}
                      {eff.endAt && <p className="text-secondary-500">Auto-Unlock: {formatRestrictionDate(eff.endAt)}</p>}
                    </div>
                  );
                })()}
                <p className="text-sm text-secondary-500 mt-2">
                  Routing: {acc.routing}
                </p>{" "}
              </div>{" "}
              <div className="flex flex-wrap items-center justify-end gap-2 mt-4 pt-4 border-t border-secondary-200 dark:border-secondary-800">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setRestrictingAccount({
                      ...acc,
                      restriction_status: acc.restriction_status || (acc.status && acc.status !== 'Active' ? acc.status : 'Locked'),
                      restriction_reason: acc.restriction_reason || '',
                      restriction_start_input: toDatetimeLocalValue(acc.restriction_start_at),
                      restriction_end_input: toDatetimeLocalValue(acc.restriction_end_at),
                    })
                  }
                >
                  <Lock className="w-3.5 h-3.5 mr-1" /> Restrict
                </Button>
                {(() => {
                  const eff = getEffectiveRestriction(acc);
                  if (!eff.isRestricted && !eff.isScheduled) return null;
                  return (
                    <Button variant="secondary" size="sm" onClick={() => handleQuickUnlock(acc)}>
                      <Unlock className="w-3.5 h-3.5 mr-1" /> Unlock
                    </Button>
                  );
                })()}
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setEditingAccount(acc)}
                >
                  Edit
                </Button>{" "}
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => handleDelete(acc.id)}
                >
                  Delete
                </Button>{" "}
              </div>{" "}
            </Card>
          ))}{" "}
          {accounts.length === 0 && (
            <p className="text-secondary-500">No accounts found.</p>
          )}{" "}
        </div>
      )}{" "}
    </div>
  );
}
