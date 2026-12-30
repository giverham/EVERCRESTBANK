import { useState, useEffect } from "react";
import { Card } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { ShieldAlert, RefreshCw, Key, ToggleLeft, ToggleRight, Check } from "lucide-react";
import { supabaseAdmin as supabase } from "../../../lib/supabase";

export function SettingsTab({ customerId }: { customerId: string }) {
  const [customer, setCustomer] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("Active");
  const [twoFactor, setTwoFactor] = useState(false);
  const [message, setMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  const fetchCustomerSecurity = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('customers')
      .select('*')
      .eq('id', customerId)
      .single();
      
    if (!error && data) {
      setCustomer(data);
      setEmail(data.email || "");
      setStatus(data.status || "Active");
      setTwoFactor(!!data.two_factor_enabled);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchCustomerSecurity();
  }, [customerId]);

  const handleSaveSecurity = async () => {
    setSaving(true);
    setMessage(null);
    try {
      // 1. Update customer record in public.customers
      const { error: dbError } = await supabase
        .from("customers")
        .update({
          email,
          status,
          two_factor_enabled: twoFactor
        })
        .eq("id", customerId);

      if (dbError) throw dbError;

      const emailChanged = email !== customer.email;
      setMessage({
        text: emailChanged
          ? "Security settings saved. Note: changing the Supabase Auth login email requires the Supabase Dashboard or a server-side admin endpoint."
          : "Security settings updated and synchronized successfully.",
        type: 'success'
      });
      fetchCustomerSecurity();
    } catch (err: any) {
      setMessage({ text: "Error saving security: " + err.message, type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleSendPasswordReset = async () => {
    if (!email) {
      setMessage({ text: "Enter a valid customer email address first.", type: 'error' });
      return;
    }
    setSendingReset(true);
    setMessage(null);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/login`,
      });
      if (error) throw error;
      setMessage({ text: `Password reset email sent to ${email} via Supabase Auth.`, type: 'success' });
    } catch (err: any) {
      setMessage({ text: "Error sending password reset: " + err.message, type: 'error' });
    } finally {
      setSendingReset(false);
    }
  };

  if (loading) return <div className="p-8 text-center text-secondary-500">Loading security parameters...</div>;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {message && (
        <div className={`p-4 rounded-xl border text-sm font-semibold flex items-center gap-2 ${
          message.type === 'success' 
            ? 'bg-success-500/10 text-success-600 border-success-500/20' 
            : 'bg-error-500/10 text-error-600 border-error-500/20'
        }`}>
          <Check className="w-5 h-5 flex-shrink-0" />
          {message.text}
        </div>
      )}

      <Card className="p-6">
        <h2 className="text-lg font-bold text-primary-900 dark:text-white mb-6 font-serif flex items-center gap-2">
          <Key className="w-5 h-5 text-accent-500" />
          Customer Security Management
        </h2>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-semibold text-secondary-700 dark:text-secondary-300 mb-2">
              Customer Login Email
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input-premium"
              placeholder="user@example.com"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-secondary-700 dark:text-secondary-300 mb-2">
              Supabase Password Reset
            </label>
            <Button
              type="button"
              variant="secondary"
              onClick={handleSendPasswordReset}
              disabled={sendingReset}
              className="w-full justify-center"
            >
              <RefreshCw className={`w-4 h-4 mr-2 ${sendingReset ? 'animate-spin' : ''}`} />
              {sendingReset ? "Sending Reset Link..." : "Send Password Reset Email"}
            </Button>
            <p className="text-xs text-secondary-500 mt-1.5">
              Uses Supabase Auth securely (direct password overrides require the Supabase Dashboard or server-side service role).
            </p>
          </div>

          <div>
            <label className="block text-sm font-semibold text-secondary-700 dark:text-secondary-300 mb-2">
              Account Status (Lock / Unlock / Suspend)
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="input-premium"
            >
              <option value="Active">Active / Unlocked</option>
              <option value="Suspended">Suspended / Frozen</option>
              <option value="Locked">Locked / Under Review</option>
            </select>
          </div>

          <div className="flex items-center justify-between p-4 bg-secondary-50 dark:bg-secondary-900/50 border border-secondary-200 dark:border-secondary-800 rounded-xl">
            <div>
              <p className="text-sm font-semibold text-primary-900 dark:text-white">Two-Factor Authentication (2FA)</p>
              <p className="text-xs text-secondary-500">Require dynamic multi-factor token validation</p>
            </div>
            <button 
              type="button"
              onClick={() => setTwoFactor(!twoFactor)}
              className="text-primary-700 dark:text-primary-300"
            >
              {twoFactor ? (
                <ToggleRight className="w-9 h-9 text-accent-500" />
              ) : (
                <ToggleLeft className="w-9 h-9 text-secondary-400" />
              )}
            </button>
          </div>
        </div>

        <div className="mt-8 flex justify-end">
          <Button variant="accent" onClick={handleSaveSecurity} disabled={saving}>
            {saving ? "Saving Security Changes..." : "Save Security Settings"}
          </Button>
        </div>
      </Card>
    </div>
  );
}
