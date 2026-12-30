import { useState, useEffect } from "react";
import { Card } from "../../ui/Card";
import { Button } from "../../ui/Button";
import {
  RefreshCw,
  Key,
  ToggleLeft,
  ToggleRight,
  Check,
  AlertCircle,
  Eye,
  EyeOff,
  Copy,
  Sparkles,
  User,
  Mail,
  X,
} from "lucide-react";
import { supabaseAdmin as supabase } from "../../../lib/supabase";

function generateStrongPassword(length = 14): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%";
  const bytes = new Uint32Array(length);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
}

export function SettingsTab({ customerId, onUpdate }: { customerId: string; onUpdate?: () => void }) {
  const [customer, setCustomer] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);

  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [status, setStatus] = useState("Active");
  const [twoFactor, setTwoFactor] = useState(false);

  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);
  const [assignedCreds, setAssignedCreds] = useState<{
    username: string;
    email: string;
    password: string;
  } | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const fetchCustomerSecurity = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("customers")
      .select("*")
      .eq("id", customerId)
      .single();

    if (!error && data) {
      setCustomer(data);
      setUsername(data.username || "");
      setEmail(data.email || "");
      setStatus(data.status || "Active");
      setTwoFactor(!!data.two_factor_enabled);
    }
    setLoading(false);
  };

  useEffect(() => {
    setAssignedCreds(null);
    setNewPassword("");
    setShowPassword(false);
    setMessage(null);
    fetchCustomerSecurity();
  }, [customerId]);

  const handleCopy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // Clipboard API fallback ignored
    }
  };

  const handleGeneratePassword = () => {
    const generated = generateStrongPassword(14);
    setNewPassword(generated);
    setShowPassword(true);
    setMessage(null);
  };

  const handleSaveSecurity = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const existingEmail = (customer?.email || "").trim().toLowerCase();
      const rawEmailInput = email.trim().toLowerCase();
      // Allow leaving email blank when updating username/password/status independently (keeps existing email untouched)
      const effectiveEmail = rawEmailInput.length > 0 ? rawEmailInput : existingEmail;
      const emailChanged = rawEmailInput.length > 0 && rawEmailInput !== existingEmail;

      if (emailChanged) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(rawEmailInput)) {
          throw new Error(`Invalid email format "${email.trim()}". Enter a valid email address or leave blank to keep ${existingEmail}.`);
        }
      }

      const rawUsername = username.trim().toLowerCase();
      const existingUsername = (customer?.username || "").trim().toLowerCase();
      const usernameChanged = rawUsername !== existingUsername;
      if (usernameChanged && rawUsername.length > 0 && rawUsername.length < 3) {
        throw new Error("Username must be at least 3 characters (or leave blank to clear).");
      }

      const passwordProvided = newPassword.length > 0;
      if (passwordProvided && newPassword.length < 6) {
        throw new Error("New password must be at least 6 characters.");
      }

      // Single atomic server-side transaction — prevents any partial overwrite of public.customers vs auth.users
      const { error: rpcErr } = await supabase.rpc("admin_update_customer_credentials", {
        p_customer_id: customerId,
        p_new_email: emailChanged ? rawEmailInput : null,
        p_new_password: passwordProvided ? newPassword : null,
        p_new_username: rawUsername || null,
        p_update_username: usernameChanged,
        p_new_status: status,
        p_two_factor: twoFactor,
      });

      if (rpcErr) throw rpcErr;

      if (passwordProvided) {
        setAssignedCreds({
          username: rawUsername || "(none)",
          email: effectiveEmail,
          password: newPassword,
        });
        setNewPassword("");
        setShowPassword(false);
        setMessage({
          text: "Customer credentials and new password saved atomically in Supabase Auth.",
          type: "success",
        });
      } else {
        const updatedParts: string[] = [];
        if (usernameChanged) updatedParts.push("username");
        if (emailChanged) updatedParts.push("login email");
        updatedParts.push("security settings");
        setMessage({
          text: `Updated ${updatedParts.join(", ")} and synchronized cleanly.`,
          type: "success",
        });
      }

      await fetchCustomerSecurity();
      onUpdate?.();
    } catch (err: any) {
      setMessage({ text: "Error saving credentials: " + (err?.message || "Unknown error"), type: "error" });
    } finally {
      setSaving(false);
    }
  };

  const handleSendPasswordReset = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setMessage({ text: "Enter a valid customer email address first.", type: "error" });
      return;
    }
    setSendingReset(true);
    setMessage(null);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: `${window.location.origin}/login`,
      });
      if (error) throw error;
      setMessage({ text: `Password reset email sent to ${cleanEmail} via Supabase Auth.`, type: "success" });
    } catch (err: any) {
      setMessage({ text: "Error sending password reset: " + err.message, type: "error" });
    } finally {
      setSendingReset(false);
    }
  };

  if (loading) return <div className="p-8 text-center text-secondary-500">Loading security parameters...</div>;

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {message && (
        <div
          className={`p-4 rounded-xl border text-sm font-semibold flex items-center gap-2 ${
            message.type === "success"
              ? "bg-success-500/10 text-success-600 dark:text-success-400 border-success-500/20"
              : "bg-error-500/10 text-error-600 dark:text-error-400 border-error-500/20"
          }`}
        >
          {message.type === "success" ? (
            <Check className="w-5 h-5 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 flex-shrink-0" />
          )}
          <span>{message.text}</span>
        </div>
      )}

      {assignedCreds && (
        <Card className="p-5 border border-accent-500/40 bg-accent-50/40 dark:bg-accent-500/10">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <h3 className="text-sm font-bold text-primary-900 dark:text-white">
                Newly Assigned Customer Credentials (Shown Once)
              </h3>
              <p className="text-xs text-secondary-500 dark:text-secondary-400">
                Copy and store securely outside the repository. Previously stored passwords are never readable or recoverable.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAssignedCreds(null)}
              className="p-1 rounded-lg text-secondary-400 hover:bg-secondary-200/60 dark:hover:bg-secondary-800"
              aria-label="Dismiss newly assigned credentials"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="p-3 rounded-xl bg-white dark:bg-secondary-900 border border-secondary-200 dark:border-secondary-800 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-secondary-400">Username</p>
                <p className="font-mono font-semibold text-primary-900 dark:text-white truncate">{assignedCreds.username}</p>
              </div>
              <button
                type="button"
                onClick={() => handleCopy("username", assignedCreds.username)}
                className="p-1.5 rounded-lg text-secondary-500 hover:bg-secondary-100 dark:hover:bg-secondary-800"
                title="Copy username"
              >
                {copiedField === "username" ? <Check className="w-4 h-4 text-success-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
            <div className="p-3 rounded-xl bg-white dark:bg-secondary-900 border border-secondary-200 dark:border-secondary-800 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-secondary-400">Login Email</p>
                <p className="font-mono font-semibold text-primary-900 dark:text-white truncate">{assignedCreds.email}</p>
              </div>
              <button
                type="button"
                onClick={() => handleCopy("email", assignedCreds.email)}
                className="p-1.5 rounded-lg text-secondary-500 hover:bg-secondary-100 dark:hover:bg-secondary-800"
                title="Copy email"
              >
                {copiedField === "email" ? <Check className="w-4 h-4 text-success-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
            <div className="p-3 rounded-xl bg-white dark:bg-secondary-900 border border-secondary-200 dark:border-secondary-800 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-secondary-400">New Password</p>
                <p className="font-mono font-semibold text-primary-900 dark:text-white truncate">{assignedCreds.password}</p>
              </div>
              <button
                type="button"
                onClick={() => handleCopy("password", assignedCreds.password)}
                className="p-1.5 rounded-lg text-accent-600 hover:bg-accent-50 dark:hover:bg-accent-500/10"
                title="Copy password"
              >
                {copiedField === "password" ? <Check className="w-4 h-4 text-success-600" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </Card>
      )}

      <Card className="p-6">
        <h2 className="text-lg font-bold text-primary-900 dark:text-white mb-6 font-serif flex items-center gap-2">
          <Key className="w-5 h-5 text-accent-500" />
          Customer Security Management
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-semibold text-secondary-700 dark:text-secondary-300 mb-2 flex items-center gap-1.5">
              <User className="w-4 h-4 text-secondary-400" />
              Customer Username (Optional)
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="input-premium font-mono"
              placeholder="Leave blank or set username"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-secondary-700 dark:text-secondary-300 mb-2 flex items-center gap-1.5">
              <Mail className="w-4 h-4 text-secondary-400" />
              Customer Login Email (Optional)
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="input-premium"
              placeholder={customer?.email ? `Current: ${customer.email}` : "user@example.com"}
            />
            <p className="text-xs text-secondary-500 mt-1">
              Leave unchanged or blank to keep <span className="font-mono">{customer?.email}</span>.
            </p>
          </div>

          <div className="md:col-span-2">
            <div className="flex items-center justify-between mb-2">
              <label className="block text-sm font-semibold text-secondary-700 dark:text-secondary-300">
                Set / Reset Customer Password
              </label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleGeneratePassword}
              >
                <Sparkles className="w-3.5 h-3.5 mr-1.5" /> Generate Temporary Password
              </Button>
            </div>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="input-premium pr-20 font-mono"
                placeholder="Enter a new password or generate a temporary password"
                autoComplete="new-password"
              />
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {newPassword && (
                  <button
                    type="button"
                    onClick={() => handleCopy("draft-password", newPassword)}
                    className="p-1.5 rounded-lg text-secondary-400 hover:text-primary-900 dark:hover:text-white"
                    title="Copy password"
                  >
                    {copiedField === "draft-password" ? <Check className="w-4 h-4 text-success-600" /> : <Copy className="w-4 h-4" />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="p-1.5 rounded-lg text-secondary-400 hover:text-primary-900 dark:hover:text-white"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-secondary-500">
                Hashed securely server-side via Supabase Auth. Leave blank to keep existing password unchanged.
              </p>
              <button
                type="button"
                onClick={handleSendPasswordReset}
                disabled={sendingReset}
                className="text-xs font-semibold text-accent-600 dark:text-accent-400 hover:underline inline-flex items-center gap-1 whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${sendingReset ? "animate-spin" : ""}`} />
                {sendingReset ? "Sending reset email..." : "Send password reset email"}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-secondary-700 dark:text-secondary-300 mb-2">
              Account Access Status (Activate / Lock / Suspend)
            </label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              className="input-premium"
            >
              <option value="Active">Active / Unlocked</option>
              <option value="Locked">Locked (Login Blocked)</option>
              <option value="Suspended">Suspended (Login Blocked)</option>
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
            {saving ? "Saving & Synchronizing..." : "Save Credentials & Security Settings"}
          </Button>
        </div>
      </Card>
    </div>
  );
}
