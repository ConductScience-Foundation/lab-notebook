'use client';

import { useState } from 'react';
import Link from 'next/link';
import { NOTEBOOK_LIMITS } from '@/lib/labNotebook/planLimits';
import styles from './labNotebook.module.css';

export type PlanTierCode = 'free' | 'pro' | 'researcher_plus';

export interface BillingEntitlementsState {
  signedIn: boolean;
  plan: PlanTierCode;
  isPro?: boolean;
  isResearcherPlus?: boolean;
  reason: 'staff' | 'subscription' | 'invited_collaborator' | 'free';
  status: string;
  billingInterval: 'monthly' | 'annual' | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  canManageBilling: boolean;
  stripeConfigured: boolean;
  aiDailyUsed: number;
  aiDailyLimit: number | null;
  cloudDocCount: number;
  cloudDocLimit: number | null;
  monthlyUsage?: {
    standard_ai: number;
    custom_writer: number;
    deep_copyedit: number;
    citation_verify: number;
    claim_audit: number;
    statistician_runs: number;
  };
  monthlyLimits?: {
    standard_ai: number | null;
    custom_writer: number | null;
    deep_copyedit: number | null;
    citation_verify: number | null;
    claim_audit: number | null;
    statistician_runs: number | null;
  };
  resetDate?: string;
  prices: {
    monthly: { amountCents: number; label: string; perMonthLabel: string };
    annual: { amountCents: number; label: string; perMonthLabel: string };
    pro?: {
      monthly: { amountCents: number; label: string; perMonthLabel: string };
      annual: { amountCents: number; label: string; perMonthLabel: string };
    };
    researcher_plus?: {
      monthly: { amountCents: number; label: string; perMonthLabel: string };
      annual: { amountCents: number; label: string; perMonthLabel: string };
    };
  };
}

interface UpgradeProModalProps {
  billing: BillingEntitlementsState;
  triggeredFeature: string;
  requiredTier?: 'pro' | 'researcher_plus';
  returnPath: string;
  onClose: () => void;
}

export function UpgradeProModal({
  billing,
  triggeredFeature,
  requiredTier = 'pro',
  returnPath,
  onClose,
}: UpgradeProModalProps) {
  const [interval, setInterval] = useState<'annual' | 'monthly'>('annual');
  const [busyTier, setBusyTier] = useState<'pro' | 'researcher_plus' | 'portal' | null>(null);
  const [error, setError] = useState('');

  const proPrices = billing.prices.pro ?? {
    monthly: billing.prices.monthly,
    annual: billing.prices.annual,
  };
  const plusPrices = billing.prices.researcher_plus ?? {
    monthly: { amountCents: 2900, label: '$29 / month', perMonthLabel: '$29/mo' },
    annual: { amountCents: 24000, label: '$240 / year ($20/mo, save 31%)', perMonthLabel: '$20/mo' },
  };

  const isPro = billing.isPro ?? (billing.plan === 'pro' || billing.plan === 'researcher_plus');
  const isPlus = billing.isResearcherPlus ?? billing.plan === 'researcher_plus';

  const startCheckout = async (tier: 'pro' | 'researcher_plus') => {
    setBusyTier(tier);
    setError('');
    try {
      const res = await fetch('/api/lab-notebook/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tier, interval, returnPath }),
      });
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) {
        setError(json.error || 'Could not start Stripe checkout.');
        setBusyTier(null);
        return;
      }
      window.location.assign(json.url);
    } catch {
      setError('Network error while contacting Stripe checkout.');
      setBusyTier(null);
    }
  };

  const openPortal = async () => {
    setBusyTier('portal');
    setError('');
    try {
      const res = await fetch('/api/lab-notebook/billing/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ returnPath }),
      });
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) {
        setError(json.error || 'Could not open Stripe billing portal.');
        setBusyTier(null);
        return;
      }
      window.location.assign(json.url);
    } catch {
      setError('Network error while opening Stripe billing portal.');
      setBusyTier(null);
    }
  };

  return (
    <div
      className={styles.modalBackdrop}
      role='dialog'
      aria-modal='true'
      aria-labelledby='ln-pro-title'
    >
      <div className={styles.modal} style={{ maxWidth: '860px' }}>
        <div className={styles.modalHead}>
          <h2 id='ln-pro-title' className={styles.sectionTitle}>
            ConductScience Lab Notebook Plans
          </h2>
          <button
            type='button'
            className={styles.closeBtn}
            onClick={onClose}
            aria-label='Close upgrade dialog'
          >
            ×
          </button>
        </div>

        <div className={styles.modalBody}>
          {triggeredFeature && (
            <div className={styles.statusStrip} style={{ marginBottom: '1rem' }}>
              <span>
                {/[.!?]$/.test(triggeredFeature.trim()) ? (
                  <>
                    <strong>{triggeredFeature.trim()}</strong> Direct submission to JAMSA and ConductScience Journal always stays $0.
                  </>
                ) : (
                  <>
                    <strong>{triggeredFeature}</strong> is included with{' '}
                    {requiredTier === 'researcher_plus' ? 'Researcher Plus' : 'Lab Notebook Pro'}. Direct submission to JAMSA and ConductScience Journal always stays $0.
                  </>
                )}
              </span>
            </div>
          )}

          {isPlus ? (
            <div className={styles.figureEditorPanel}>
              <p className={styles.mutedLine}>
                Your account has <strong>Researcher Plus</strong> active (
                {billing.reason === 'staff'
                  ? 'ConductScience Staff full access'
                  : billing.reason === 'invited_collaborator'
                    ? 'Complimentary via co-author invite'
                    : `${billing.billingInterval || 'subscription'} · ${billing.status}`}
                ). All Submission Navigator, Custom Journal Writer, and Deep Citation Verification tools are unlocked.
              </p>
              {billing.currentPeriodEnd && (
                <p className={styles.mutedLine}>
                  Current period ends: {new Date(billing.currentPeriodEnd).toLocaleDateString()}
                </p>
              )}
              {billing.canManageBilling && (
                <div>
                  <button
                    type='button'
                    className={styles.btnIndigo}
                    disabled={busyTier !== null}
                    onClick={() => void openPortal()}
                  >
                    {busyTier === 'portal' ? 'Opening Stripe...' : 'Manage billing in Stripe'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className={styles.figureEditorPanel}>
              <div className={styles.figureTabBar} role='tablist' aria-label='Billing cadence'>
                <button
                  type='button'
                  role='tab'
                  aria-selected={interval === 'annual'}
                  className={interval === 'annual' ? styles.figureTabActive : styles.figureTab}
                  onClick={() => setInterval('annual')}
                >
                  Annual (save up to 33%)
                </button>
                <button
                  type='button'
                  role='tab'
                  aria-selected={interval === 'monthly'}
                  className={interval === 'monthly' ? styles.figureTabActive : styles.figureTab}
                  onClick={() => setInterval('monthly')}
                >
                  Monthly
                </button>
              </div>

              <div className={styles.tierGrid3}>
                <article className={styles.tierCard}>
                  <h3 className={styles.subTitle}>Free ($0 forever)</h3>
                  <ul className={styles.proList}>
                    <li>Full 6-section manuscript editor &amp; PRISMA/STROBE checklists</li>
                    <li>{NOTEBOOK_LIMITS.free.aiPerDay} standard AI writing actions / day ({NOTEBOOK_LIMITS.free.ai} / month)</li>
                    <li>{NOTEBOOK_LIMITS.free.statistics} Statistician draft audits / month &amp; {NOTEBOOK_LIMITS.free.papers} cloud manuscripts</li>
                    <li>Forest, Raincloud, PRISMA 2020, Bar &amp; Line vector SVG figures</li>
                    <li>1 Table 1 + Markdown export + $0 JAMSA/CSJ &amp; Preprint submit</li>
                  </ul>
                  <div className={styles.tierAction}>
                    <button type='button' className={styles.btnOutline} onClick={onClose}>
                      {isPro ? 'Close' : 'Current plan'}
                    </button>
                  </div>
                </article>

                <article
                  className={
                    requiredTier === 'pro' ? styles.tierCardHighlight : styles.tierCard
                  }
                >
                  <h3 className={styles.subTitle}>
                    Pro ({interval === 'annual' ? proPrices.annual.perMonthLabel : proPrices.monthly.perMonthLabel})
                  </h3>
                  <p className={styles.mutedLine}>
                    {interval === 'annual' ? proPrices.annual.label : proPrices.monthly.label}
                  </p>
                  <ul className={styles.proList}>
                    <li>{NOTEBOOK_LIMITS.pro.ai} standard AI actions &amp; {NOTEBOOK_LIMITS.pro.copyedits} Deep Copyedits / month</li>
                    <li>Unlimited cloud manuscripts, version_rev sync &amp; share links</li>
                    <li>ConductViz Pro (KM + At-Risk, ROC, DCA, UpSet, Sankey, 3D Simplex, 600-DPI)</li>
                    <li>Full + Double-Blind .docx, LaTeX (.tex + .bib) &amp; .zip bundles</li>
                    <li>{NOTEBOOK_LIMITS.pro.citations} Citation Registry &amp; Retraction Watch checks / month</li>
                  </ul>
                  <div className={styles.tierAction}>
                    {isPro ? (
                      <button
                        type='button'
                        className={styles.btnOutline}
                        disabled={!billing.canManageBilling || busyTier !== null}
                        onClick={() => void openPortal()}
                      >
                        Current plan
                      </button>
                    ) : billing.signedIn ? (
                      <button
                        type='button'
                        className={requiredTier === 'pro' ? styles.btnIndigo : styles.btnOutline}
                        disabled={busyTier !== null}
                        onClick={() => void startCheckout('pro')}
                      >
                        {busyTier === 'pro'
                          ? 'Redirecting...'
                          : `Upgrade to Pro (${interval === 'annual' ? '$96/yr' : '$12/mo'})`}
                      </button>
                    ) : (
                      <Link
                        href={`/auth/login?next=${encodeURIComponent(returnPath)}`}
                        className={styles.btnOutline}
                      >
                        Sign in for Pro
                      </Link>
                    )}
                  </div>
                </article>

                <article
                  className={
                    requiredTier === 'researcher_plus' ? styles.tierCardHighlight : styles.tierCard
                  }
                >
                  <h3 className={styles.subTitle}>
                    Researcher Plus ({interval === 'annual' ? plusPrices.annual.perMonthLabel : plusPrices.monthly.perMonthLabel})
                  </h3>
                  <p className={styles.mutedLine}>
                    {interval === 'annual' ? plusPrices.annual.label : plusPrices.monthly.label}
                  </p>
                  <ul className={styles.proList}>
                    <li>36,649-Journal x 9-Piece-Type Writer Store ({NOTEBOOK_LIMITS.researcher_plus.writer} Writer Units / mo)</li>
                    <li>{NOTEBOOK_LIMITS.researcher_plus.copyedits} Deep Copyedits, ESL Register Equalizer &amp; 1-click Journal Pivot</li>
                    <li>{NOTEBOOK_LIMITS.researcher_plus.statistics} Statistician cohort runs / mo + reproducible scipy .py export</li>
                    <li>Per-journal formatting rules and author voice matching</li>
                    <li>{NOTEBOOK_LIMITS.researcher_plus.claims} Deep AI Claim-to-Source Faithfulness audits / month</li>
                  </ul>
                  <div className={styles.tierAction}>
                    {billing.signedIn ? (
                      <button
                        type='button'
                        className={styles.btnIndigo}
                        disabled={busyTier !== null}
                        onClick={() => void startCheckout('researcher_plus')}
                      >
                        {busyTier === 'researcher_plus'
                          ? 'Redirecting...'
                          : `Upgrade to Researcher Plus (${interval === 'annual' ? '$240/yr' : '$29/mo'})`}
                      </button>
                    ) : (
                      <Link
                        href={`/auth/login?next=${encodeURIComponent(returnPath)}`}
                        className={styles.btnIndigo}
                      >
                        Sign in for Researcher Plus
                      </Link>
                    )}
                  </div>
                </article>
              </div>

              <p className={styles.mutedLine}>
                AMSA, MD+, and institutional promo codes can be applied directly on Stripe Checkout. Cancel anytime.
              </p>

              {error && (
                <p className={styles.gateWarn} role='alert'>
                  {error}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
