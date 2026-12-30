import { useState, useEffect } from "react";
import { supabaseAdmin as supabase } from "../../../lib/supabase";
import { Card } from "../../ui/Card";
import { Button } from "../../ui/Button";
import { formatCurrency } from "../../../utils/formatters";
import {
  getEffectiveRestriction,
  formatRestrictionDate,
  toDatetimeLocalValue,
} from "../../../utils/restrictions";
import { CreditCard, Plus, Check, AlertCircle, Lock, Unlock, ShieldAlert, Clock } from "lucide-react";

export function CardsTab({ customerId }: { customerId: string }) {
  const [cards, setCards] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editingCard, setEditingCard] = useState<any>(null);
  const [restrictingCard, setRestrictingCard] = useState<any>(null);
  const [message, setMessage] = useState<{ text: string; type: "success" | "error" } | null>(null);

  const fetchCards = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("cards")
      .select("*")
      .eq("customer_id", customerId);
    if (error) {
      setMessage({ text: "Failed to load cards: " + error.message, type: "error" });
    } else if (data) {
      setCards(data);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchCards();
  }, [customerId]);

  const handleSave = async () => {
    if (!editingCard) return;
    setSaving(true);
    setMessage(null);

    const payload = {
      name: editingCard.name || `${editingCard.type || "Credit"} Card`,
      holder: editingCard.holder || "",
      number: editingCard.number || "",
      expiry: editingCard.expiry || "",
      cvv: editingCard.cvv || "",
      type: editingCard.type || "Credit",
      variant: (editingCard.variant || "black").toLowerCase(),
      card_limit: Number(editingCard.card_limit ?? editingCard.limit ?? 0),
      spent: Number(editingCard.spent ?? 0),
      status: (editingCard.status || "active").toLowerCase(),
    };

    try {
      if (editingCard.id) {
        const { error } = await supabase
          .from("cards")
          .update(payload)
          .eq("id", editingCard.id);
        if (error) throw error;
        setMessage({ text: "Card updated and synchronized with customer portal.", type: "success" });
      } else {
        const { error } = await supabase
          .from("cards")
          .insert([{ ...payload, id: `card-${Date.now()}`, customer_id: customerId }]);
        if (error) throw error;
        setMessage({ text: "New simulated card added and synchronized.", type: "success" });
      }
      setEditingCard(null);
      await fetchCards();
    } catch (err: any) {
      setMessage({ text: "Error saving card: " + err.message, type: "error" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm("Are you sure you want to remove this simulated card?")) return;
    setMessage(null);
    const { error } = await supabase.from("cards").delete().eq("id", id);
    if (error) {
      setMessage({ text: "Error deleting card: " + error.message, type: "error" });
    } else {
      setMessage({ text: "Card removed.", type: "success" });
      fetchCards();
    }
  };

  const logCardAudit = async (cardId: string, action: string, status: string, reason: string | null, startAt: string | null, endAt: string | null) => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      await supabase.from("restriction_audit_logs").insert([{
        entity_type: "card",
        entity_id: cardId,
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

  const handleSaveCardRestriction = async () => {
    if (!restrictingCard) return;
    setMessage(null);
    const rStatus = (restrictingCard.status || "active").toLowerCase();
    const isActive = rStatus === "active";
    const startAt = !isActive && restrictingCard.restriction_start_input
      ? new Date(restrictingCard.restriction_start_input).toISOString()
      : !isActive
        ? new Date().toISOString()
        : null;
    const endAt = !isActive && restrictingCard.restriction_end_input
      ? new Date(restrictingCard.restriction_end_input).toISOString()
      : null;
    const reason = isActive ? null : (restrictingCard.restriction_reason || "").trim() || null;

    const { error } = await supabase
      .from("cards")
      .update({
        status: rStatus,
        restriction_reason: reason,
        restriction_start_at: startAt,
        restriction_end_at: endAt,
      })
      .eq("id", restrictingCard.id);

    if (error) {
      setMessage({ text: "Error updating card restriction: " + error.message, type: "error" });
      return;
    }

    const action = isActive
      ? "unlock"
      : startAt && new Date(startAt).getTime() > Date.now()
        ? "schedule"
        : rStatus;
    await logCardAudit(restrictingCard.id, action, rStatus, reason, startAt, endAt);
    setMessage({ text: `Card restriction updated (${rStatus}).`, type: "success" });
    setRestrictingCard(null);
    fetchCards();
  };

  const handleQuickUnlockCard = async (card: any) => {
    const { error } = await supabase
      .from("cards")
      .update({
        status: "active",
        restriction_reason: null,
        restriction_start_at: null,
        restriction_end_at: null,
      })
      .eq("id", card.id);
    if (error) {
      setMessage({ text: "Error unlocking card: " + error.message, type: "error" });
      return;
    }
    await logCardAudit(card.id, "unlock", "active", null, null, null);
    setMessage({ text: `${card.name || card.type} unlocked.`, type: "success" });
    fetchCards();
  };

  if (loading) return <div>Loading cards...</div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-primary-900 dark:text-white">
            Cards (Simulated)
          </h2>
          <p className="text-xs text-secondary-500">
            Changes sync directly to the customer's Cards portal.
          </p>
        </div>
        <Button
          variant="primary"
          size="sm"
          onClick={() =>
            setEditingCard({
              name: "Evercrest Classic Card",
              holder: "",
              type: "Credit",
              variant: "black",
              card_limit: 0,
              spent: 0,
              status: "active",
            })
          }
        >
          <Plus className="w-4 h-4 mr-2" /> Add Card
        </Button>
      </div>

      {message && (
        <div
          className={`p-3 rounded-xl border text-sm font-medium flex items-center gap-2 ${
            message.type === "success"
              ? "bg-success-500/10 text-success-700 dark:text-success-400 border-success-500/20"
              : "bg-error-500/10 text-error-700 dark:text-error-400 border-error-500/20"
          }`}
        >
          {message.type === "success" ? (
            <Check className="w-4 h-4 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
          )}
          {message.text}
        </div>
      )}

      {restrictingCard && (
        <Card className="p-6 border border-warning-500/30">
          <h3 className="text-lg font-bold mb-1 text-primary-900 dark:text-white flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-warning-500" />
            Manage Card Restriction — {restrictingCard.name || restrictingCard.type}
          </h3>
          <p className="text-xs text-secondary-500 mb-4">
            Lock, restrict, or freeze immediately, schedule a future start date/time, or set an automatic unlock date/time.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium block mb-1">Card Status</label>
              <select
                value={(restrictingCard.status || "locked").toLowerCase()}
                onChange={(e) => setRestrictingCard({ ...restrictingCard, status: e.target.value })}
                className="input-premium"
              >
                <option value="active">Active (Unlocked)</option>
                <option value="locked">Locked</option>
                <option value="restricted">Restricted</option>
                <option value="frozen">Frozen</option>
              </select>
            </div>
            <div>
              <label className="text-sm font-medium block mb-1">Start Date & Time (blank = immediate)</label>
              <input
                type="datetime-local"
                value={restrictingCard.restriction_start_input || ""}
                onChange={(e) => setRestrictingCard({ ...restrictingCard, restriction_start_input: e.target.value })}
                className="input-premium"
              />
            </div>
            <div>
              <label className="text-sm font-medium block mb-1">Auto-Unlock Date & Time (optional)</label>
              <input
                type="datetime-local"
                value={restrictingCard.restriction_end_input || ""}
                onChange={(e) => setRestrictingCard({ ...restrictingCard, restriction_end_input: e.target.value })}
                className="input-premium"
              />
            </div>
            <div className="md:col-span-2">
              <label className="text-sm font-medium block mb-1">Administrative Reason / Customer Notice</label>
              <textarea
                rows={2}
                value={restrictingCard.restriction_reason || ""}
                onChange={(e) => setRestrictingCard({ ...restrictingCard, restriction_reason: e.target.value })}
                className="input-premium"
                placeholder="Explain the simulated card restriction to display in the customer portal..."
              />
            </div>
          </div>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRestrictingCard(null)}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveCardRestriction}>Save Card Restriction</Button>
          </div>
        </Card>
      )}

      {editingCard ? (
        <Card className="p-6">
          <h3 className="text-lg font-bold mb-4 text-primary-900 dark:text-white">
            {editingCard.id ? "Edit Card" : "New Card"}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-sm font-medium block mb-1">Card Name</label>
              <input
                type="text"
                value={editingCard.name || ""}
                onChange={(e) => setEditingCard({ ...editingCard, name: e.target.value })}
                className="input-premium"
                placeholder="e.g. Evercrest Black Card"
              />
            </div>
            <div>
              <label className="text-sm font-medium block mb-1">Card Holder Name</label>
              <input
                type="text"
                value={editingCard.holder || ""}
                onChange={(e) => setEditingCard({ ...editingCard, holder: e.target.value })}
                className="input-premium"
                placeholder="Full name on card"
              />
            </div>
            <div>
              <label className="text-sm font-medium block mb-1">Card Number (Simulated)</label>
              <input
                type="text"
                value={editingCard.number || ""}
                onChange={(e) => setEditingCard({ ...editingCard, number: e.target.value })}
                className="input-premium font-mono"
              />
            </div>
            <div>
              <label className="text-sm font-medium block mb-1">Expiry Date</label>
              <input
                type="text"
                placeholder="MM/YY"
                value={editingCard.expiry || ""}
                onChange={(e) => setEditingCard({ ...editingCard, expiry: e.target.value })}
                className="input-premium"
              />
            </div>
            <div>
              <label className="text-sm font-medium block mb-1">CVV (Simulated)</label>
              <input
                type="text"
                value={editingCard.cvv || ""}
                onChange={(e) => setEditingCard({ ...editingCard, cvv: e.target.value })}
                className="input-premium font-mono"
              />
            </div>
            <div>
              <label className="text-sm font-medium block mb-1">Card Type</label>
              <select
                value={editingCard.type || "Credit"}
                onChange={(e) => setEditingCard({ ...editingCard, type: e.target.value })}
                className="input-premium"
              >
                <option value="Credit">Credit</option>
                <option value="Debit">Debit</option>
              </select>
            </div>
            <div>
              <label className="text-sm font-medium block mb-1">Card Style / Theme</label>
              <select
                value={(editingCard.variant || "black").toLowerCase()}
                onChange={(e) => setEditingCard({ ...editingCard, variant: e.target.value })}
                className="input-premium"
              >
                <option value="black">Black</option>
                <option value="gold">Gold</option>
                <option value="classic">Classic</option>
              </select>
            </div>
            <div>
              <label className="text-sm font-medium block mb-1">Status</label>
              <select
                value={(editingCard.status || "active").toLowerCase()}
                onChange={(e) => setEditingCard({ ...editingCard, status: e.target.value })}
                className="input-premium"
              >
                <option value="active">Active</option>
                <option value="frozen">Frozen</option>
                <option value="locked">Locked</option>
                <option value="restricted">Restricted</option>
              </select>
            </div>
            <div>
              <label className="text-sm font-medium block mb-1">Credit Limit (USD)</label>
              <input
                type="number"
                step="0.01"
                value={editingCard.card_limit ?? editingCard.limit ?? 0}
                onChange={(e) =>
                  setEditingCard({
                    ...editingCard,
                    card_limit: parseFloat(e.target.value) || 0,
                  })
                }
                className="input-premium"
              />
            </div>
            <div>
              <label className="text-sm font-medium block mb-1">Spent Amount (USD)</label>
              <input
                type="number"
                step="0.01"
                value={editingCard.spent ?? 0}
                onChange={(e) =>
                  setEditingCard({
                    ...editingCard,
                    spent: parseFloat(e.target.value) || 0,
                  })
                }
                className="input-premium"
              />
            </div>
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditingCard(null)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSave} disabled={saving}>
              {saving ? "Saving..." : "Save Card"}
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {cards.map((card) => {
            const limitVal = Number(card.card_limit ?? card.limit ?? 0);
            const spentVal = Number(card.spent ?? 0);
            const eff = getEffectiveRestriction(card);
            return (
              <Card key={card.id} className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-5 h-5 text-accent-500" />
                    <span className="font-bold text-primary-900 dark:text-white">
                      {card.name || `${card.type} Card`}
                    </span>
                  </div>
                  <span
                    className={`text-xs px-2 py-1 rounded-full font-semibold flex items-center gap-1 ${
                      eff.isRestricted
                        ? "bg-error-100 text-error-700"
                        : eff.isScheduled
                          ? "bg-warning-100 text-warning-700"
                          : "bg-success-100 text-success-700"
                    }`}
                  >
                    {eff.isScheduled && <Clock className="w-3 h-3" />}
                    {eff.isRestricted || eff.isScheduled ? eff.statusLabel : "Active"}
                  </span>
                </div>
                <p className="text-sm text-secondary-600 dark:text-secondary-300 mb-1">
                  Holder: <span className="font-medium">{card.holder || "Unassigned"}</span>
                </p>
                <p className="text-sm text-secondary-500 mb-1 font-mono">
                  Number: •••• •••• •••• {card.number?.slice(-4) || "0000"}
                </p>
                <p className="text-sm text-secondary-500 mb-1">
                  Type: {card.type} • Theme: {(card.variant || "black").toUpperCase()} • Exp: {card.expiry || "—"}
                </p>
                <p className="text-sm text-secondary-500 mb-2">
                  Limit: {formatCurrency(limitVal)} • Spent: {formatCurrency(spentVal)}
                </p>
                {(eff.isRestricted || eff.isScheduled) && (
                  <div className="mt-2 p-2.5 rounded-lg bg-error-500/5 border border-error-500/20 text-xs space-y-0.5">
                    {eff.reason && <p className="font-medium text-error-700 dark:text-error-300">{eff.reason}</p>}
                    {eff.startAt && <p className="text-secondary-500">Start: {formatRestrictionDate(eff.startAt)}</p>}
                    {eff.endAt && <p className="text-secondary-500">Auto-Unlock: {formatRestrictionDate(eff.endAt)}</p>}
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-end gap-2 mt-4 pt-4 border-t border-secondary-200 dark:border-secondary-800">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setRestrictingCard({
                        ...card,
                        status: card.status && card.status.toLowerCase() !== "active" ? card.status.toLowerCase() : "locked",
                        restriction_reason: card.restriction_reason || "",
                        restriction_start_input: toDatetimeLocalValue(card.restriction_start_at),
                        restriction_end_input: toDatetimeLocalValue(card.restriction_end_at),
                      })
                    }
                  >
                    <Lock className="w-3.5 h-3.5 mr-1" /> Restrict
                  </Button>
                  {(eff.isRestricted || eff.isScheduled) && (
                    <Button variant="secondary" size="sm" onClick={() => handleQuickUnlockCard(card)}>
                      <Unlock className="w-3.5 h-3.5 mr-1" /> Unlock
                    </Button>
                  )}
                  <Button variant="secondary" size="sm" onClick={() => setEditingCard(card)}>
                    Edit
                  </Button>
                  <Button variant="danger" size="sm" onClick={() => handleDelete(card.id)}>
                    Delete
                  </Button>
                </div>
              </Card>
            );
          })}
          {cards.length === 0 && (
            <Card className="p-6 text-center text-secondary-500 md:col-span-2">
              No simulated cards found for this customer.
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
