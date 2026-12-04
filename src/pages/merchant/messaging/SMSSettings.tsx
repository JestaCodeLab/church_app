import React, { useState, useEffect } from 'react';
import { Send, CheckCircle, Clock, XCircle, Check, Loader2, RefreshCw, MessageSquare } from 'lucide-react';
import api, { merchantAPI } from '../../../services/api';
import { showToast } from '../../../utils/toasts';
import ConfirmModal from '../../../components/modals/ConfirmModal';
import { checkFeatureAccess } from '../../../utils/featureAccess';
import FeatureGate from '../../../components/access/FeatureGate';
import Loader from '../../../components/ui/Loader';

interface SenderIdStatus {
  hasCustomSenderId: boolean;
  customSenderId: string | null;
  status: 'none' | 'pending' | 'approved' | 'rejected' | 'revoked';
  effectiveSenderId: string;
  platformSenderId: string;
  registeredAt: string | null;
  approvedAt: string | null;
  rejectionReason: string | null;
}

const STATUS_PILLS = {
  none: { label: 'Platform default', classes: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200', Icon: MessageSquare },
  pending: { label: 'Under review', classes: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300', Icon: Clock },
  approved: { label: 'Active', classes: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300', Icon: CheckCircle },
  rejected: { label: 'Rejected', classes: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300', Icon: XCircle },
  revoked: { label: 'Blocked', classes: 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300', Icon: XCircle }
};

const CARD = 'rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-5 sm:p-6';

const SMSSettings = () => {
  const [senderId, setSenderId] = useState('');
  const [status, setStatus] = useState<SenderIdStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [hasAccess, setHasAccess] = useState<boolean | null>(null);

  // Fetch current status
  useEffect(() => {
    fetchSenderIdStatus();
    checkAccess();
  }, []);

  const fetchSenderIdStatus = async () => {
    try {
      setLoading(true);
      const response = await merchantAPI.getSenderIDStatus();
      setStatus(response.data.data);
    } catch (error: any) {
      showToast.error('Failed to load sender ID status');
    } finally {
      setLoading(false);
    }
  };

  const checkAccess = async () => {
    const hasAccess = await checkFeatureAccess('smsSenderId', {
        showErrorToast: false,
      });
    setHasAccess(hasAccess);
  }

  const handleRegisterSenderId = async () => {
    if (!senderId || senderId.trim() === '') {
      showToast.error('Please enter a sender ID');
      return;
    }

    try {
      setSubmitting(true);
      const response = await api.post('/merchants/sender-id/register', {
        senderId: senderId.trim().toUpperCase()
      });

      showToast.success(response.data.message);
      setSenderId('');
      await fetchSenderIdStatus();
    } catch (error: any) {
      showToast.error(error.response?.data?.message || 'Failed to register sender ID');
    } finally {
      setSubmitting(false);
    }
  };

  // Handle cancel request with confirmation modal
  const handleCancelRequest = async () => {
    setShowCancelModal(true);
  };

  // Confirm cancel function
  const confirmCancelRequest = async () => {
    try {
      setSubmitting(true);
      await api.delete('/merchants/sender-id/cancel');
      showToast.success('Sender ID request cancelled');
      setShowCancelModal(false);
      await fetchSenderIdStatus();
    } catch (error: any) {
      showToast.error(error.response?.data?.message || 'Failed to cancel request');
      setShowCancelModal(false);
      await fetchSenderIdStatus();
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <Loader variant="skeleton-list" count={3} />;
  }

  const state = status?.status || 'none';
  const pill = STATUS_PILLS[state];
  const canRequest = state === 'none' || state === 'rejected' || state === 'revoked';
  // The preview follows what is being typed, then falls back to what is in use
  const previewName = (canRequest && senderId) || status?.effectiveSenderId || 'SENDER';

  const rules = [
    { label: '3 to 11 characters', met: senderId.length >= 3 },
    { label: 'Letters and numbers only, no spaces', met: /^[A-Z0-9]+$/.test(senderId) },
    { label: 'Recognisably your church name', met: false, advisory: true }
  ];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (senderId.length >= 3) handleRegisterSenderId();
  };

  return (
    <FeatureGate feature="smsSenderId" showUpgrade={!hasAccess}>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 dark:text-gray-100">SMS Sender ID</h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2">
            The name members see when your church sends them a text
          </p>
        </div>

        <div className="grid lg:grid-cols-3 gap-6 items-start">
          <div className="lg:col-span-2 space-y-6">
            {/* Current sender */}
            <section className={CARD}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm text-gray-500 dark:text-gray-400">Messages are sent as</p>
                  <p className="mt-1 text-3xl font-bold font-mono tracking-wide break-all text-gray-900 dark:text-white">
                    {status?.effectiveSenderId || '—'}
                  </p>
                </div>
                <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${pill.classes}`}>
                  <pill.Icon className="w-3.5 h-3.5" />
                  {pill.label}
                </span>
              </div>

              {state === 'none' && (
                <p className="mt-3 text-sm text-gray-600 dark:text-gray-400">
                  This is the platform's shared name. Request your own below.
                </p>
              )}
              {state === 'approved' && (
                <p className="mt-3 text-sm text-gray-600 dark:text-gray-400">
                  Your sender ID is live
                  {status?.approvedAt ? ` since ${new Date(status.approvedAt).toLocaleDateString()}` : ''}.
                  To change it, contact support.
                </p>
              )}
              {(state === 'rejected' || state === 'revoked') && (
                <div className="mt-4 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 p-4 text-sm text-red-800 dark:text-red-200">
                  <p>
                    <span className="font-mono font-bold">{status?.customSenderId}</span>{' '}
                    {state === 'revoked' ? 'has been blocked.' : 'was not approved.'} Request a different name below.
                  </p>
                  {status?.rejectionReason && <p className="mt-1">Reason: {status.rejectionReason}</p>}
                </div>
              )}
            </section>

            {/* Review progress */}
            {state === 'pending' && (
              <section className={CARD}>
                <h2 className="font-semibold text-gray-900 dark:text-white">
                  Reviewing <span className="font-mono">{status?.customSenderId}</span>
                </h2>
                <ol className="mt-4 space-y-4">
                  {[
                    {
                      title: 'Submitted',
                      detail: status?.registeredAt ? new Date(status.registeredAt).toLocaleString() : '',
                      done: true
                    },
                    { title: 'Under review', detail: 'Usually 24 to 48 hours', current: true },
                    { title: 'Approved', detail: "We'll notify you, and your messages switch over" }
                  ].map((step, index) => (
                    <li key={step.title} className="flex gap-3">
                      <span
                        className={`w-7 h-7 flex-shrink-0 rounded-full flex items-center justify-center text-xs font-bold ${
                          step.done
                            ? 'bg-green-500 text-white'
                            : step.current
                              ? 'bg-amber-400 text-amber-950'
                              : 'bg-gray-100 dark:bg-gray-700 text-gray-500'
                        }`}
                      >
                        {step.done ? <Check className="w-4 h-4" /> : index + 1}
                      </span>
                      <div>
                        <p className="text-sm font-semibold text-gray-900 dark:text-white">{step.title}</p>
                        <p className="text-xs text-gray-500 dark:text-gray-400">{step.detail}</p>
                      </div>
                    </li>
                  ))}
                </ol>
                <div className="mt-5 flex flex-col sm:flex-row gap-3">
                  <button
                    onClick={fetchSenderIdStatus}
                    disabled={submitting}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary-600 hover:bg-primary-700 text-white px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Check status
                  </button>
                  <button
                    onClick={handleCancelRequest}
                    disabled={submitting}
                    className="rounded-lg border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 px-4 py-2.5 text-sm font-semibold disabled:opacity-50"
                  >
                    {submitting ? 'Cancelling...' : 'Cancel request'}
                  </button>
                </div>
              </section>
            )}

            {/* Request form */}
            {canRequest && (
              <form onSubmit={handleSubmit} className={CARD}>
                <label htmlFor="sender-id" className="block font-semibold text-gray-900 dark:text-white">
                  Request your sender ID
                </label>
                <div className="relative mt-3">
                  <input
                    id="sender-id"
                    type="text"
                    value={senderId}
                    onChange={(e) => setSenderId(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11))}
                    placeholder="e.g. ZIONHILL"
                    maxLength={11}
                    autoComplete="off"
                    className="w-full pl-4 pr-16 py-3 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white font-mono text-lg tracking-wider focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-gray-400 tabular-nums">
                    {senderId.length}/11
                  </span>
                </div>
                <ul className="mt-3 space-y-1.5">
                  {rules.map((rule) => (
                    <li key={rule.label} className="flex items-center gap-2 text-sm">
                      <CheckCircle
                        className={`w-4 h-4 flex-shrink-0 ${rule.met ? 'text-green-500' : 'text-gray-300 dark:text-gray-600'}`}
                      />
                      <span className="text-gray-600 dark:text-gray-400">
                        {rule.label}
                        {rule.advisory ? ' (checked at review)' : ''}
                      </span>
                    </li>
                  ))}
                </ul>
                <button
                  type="submit"
                  disabled={submitting || senderId.length < 3}
                  className="mt-5 w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-primary-600 hover:bg-primary-700 text-white px-6 py-3 text-sm font-semibold disabled:bg-gray-300 dark:disabled:bg-gray-700 disabled:cursor-not-allowed"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  {submitting ? 'Submitting...' : 'Submit for review'}
                </button>
              </form>
            )}
          </div>

          {/* Preview */}
          <aside className={CARD}>
            <h2 className="font-semibold text-gray-900 dark:text-white">How members see it</h2>
            <div className="mt-4 rounded-2xl bg-gray-100 dark:bg-gray-900 p-4">
              <div className="flex items-center gap-2 pb-3 border-b border-gray-200 dark:border-gray-700">
                <span className="w-8 h-8 rounded-full bg-primary-600 text-white flex items-center justify-center text-sm font-bold">
                  {previewName.charAt(0)}
                </span>
                <span className="font-mono font-semibold text-sm text-gray-900 dark:text-white break-all">{previewName}</span>
              </div>
              <p className="mt-3 inline-block rounded-2xl rounded-tl-sm bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-800 dark:text-gray-200 shadow-sm">
                Hi Ama, service starts at 9am this Sunday. See you there!
              </p>
            </div>
            <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
              A name members recognise makes them more likely to trust and read your messages.
            </p>
          </aside>
        </div>

        <ConfirmModal
          isOpen={showCancelModal}
          onClose={() => setShowCancelModal(false)}
          onConfirm={confirmCancelRequest}
          title="Cancel Sender ID Request"
          message={`Are you sure you want to cancel your sender ID request for "${status?.customSenderId}"? You can submit a new request later.`}
          confirmText="Yes, Cancel Request"
          cancelText="No, Keep Request"
          type="warning"
          isLoading={submitting}
        />
      </div>
    </FeatureGate>
  );
};

export default SMSSettings;
