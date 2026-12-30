export interface RestrictableEntity {
  status?: string | null;
  restriction_status?: string | null;
  restriction_reason?: string | null;
  restriction_start_at?: string | null;
  restriction_end_at?: string | null;
}

export interface EffectiveRestriction {
  isRestricted: boolean;
  isScheduled: boolean;
  isExpired: boolean;
  statusLabel: string;
  reason: string | null;
  startAt: string | null;
  endAt: string | null;
}

const RESTRICTED_STATUSES = new Set(['locked', 'restricted', 'frozen', 'suspended']);

export function getEffectiveRestriction(entity: RestrictableEntity | null | undefined): EffectiveRestriction {
  if (!entity) {
    return {
      isRestricted: false,
      isScheduled: false,
      isExpired: false,
      statusLabel: 'Active',
      reason: null,
      startAt: null,
      endAt: null,
    };
  }

  const rawStatus = (entity.restriction_status || entity.status || 'Active').trim();
  const normalized = rawStatus.toLowerCase();
  const startAt = entity.restriction_start_at || null;
  const endAt = entity.restriction_end_at || null;
  const reason = entity.restriction_reason || null;

  const now = Date.now();
  const startMs = startAt ? new Date(startAt).getTime() : null;
  const endMs = endAt ? new Date(endAt).getTime() : null;

  if (!RESTRICTED_STATUSES.has(normalized)) {
    return {
      isRestricted: false,
      isScheduled: false,
      isExpired: false,
      statusLabel: rawStatus || 'Active',
      reason: null,
      startAt: null,
      endAt: null,
    };
  }

  // Automatic unlock: end date has passed
  if (endMs && !Number.isNaN(endMs) && now >= endMs) {
    return {
      isRestricted: false,
      isScheduled: false,
      isExpired: true,
      statusLabel: 'Active',
      reason: null,
      startAt,
      endAt,
    };
  }

  // Future scheduled restriction
  if (startMs && !Number.isNaN(startMs) && now < startMs) {
    return {
      isRestricted: false,
      isScheduled: true,
      isExpired: false,
      statusLabel: `Scheduled (${rawStatus.toUpperCase()})`,
      reason,
      startAt,
      endAt,
    };
  }

  return {
    isRestricted: true,
    isScheduled: false,
    isExpired: false,
    statusLabel: rawStatus.toUpperCase(),
    reason,
    startAt,
    endAt,
  };
}

export function formatRestrictionDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
