import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import api from '../../../services/api';
import { useBranch } from '../../../context/BranchContext';
import { checkFeatureAccess } from '../../../utils/featureAccess';
import { 
  Package, 
  CheckCircle, 
  XCircle,
  Clock,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  Loader2
} from 'lucide-react';
import { showToast } from '../../../utils/toasts';
import FeatureGate from '../../../components/access/FeatureGate';
import PageLoader from '../../../components/ui/PageLoader';

const LOW_BALANCE = 50;

interface Credits {
  balance: number;
  planCredits: number;
  purchasedCredits: number;
  totalAdded: number;
  totalUsed: number;
  lastPurchase?: {
    amount: number;
    date: string;
  };
}

interface CreditPackage {
  id: string;
  _id: string;
  name: string;
  slug: string;
  credits: number;
  price: number;
  currency: string;
  pricePerSMS: number;
  badge: string | null;
  isPrimary: boolean;
  features: string[];
}

interface HistoryPagination {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

interface Purchase {
  _id: string;
  package: {
    name: string;
    credits: number;
    price: {
      amount: number;
      currency: string;
    };
  };
  payment: {
    status: string;
    method: string;
    paidAt?: string;
  };
  status: string;
  creditsAdded: boolean;
  createdAt: string;
  purchasedBy: {
    firstName: string;
    lastName: string;
  };
}

const MessagingCredits: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { selectedBranch } = useBranch();
  const [credits, setCredits] = useState<Credits | null>(null);
  const [packages, setPackages] = useState<CreditPackage[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [historyPagination, setHistoryPagination] = useState<HistoryPagination | null>(null);
  const [historyPage, setHistoryPage] = useState(1);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [purchasing, setPurchasing] = useState(false);
  const [selectedPackage, setSelectedPackage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'buy' | 'history'>('buy');
  const [hasSMSAccess, setHasSMSAccess] = useState<boolean | null>(null);
  useEffect(() => {
    checkSMSAccess();
    fetchData();

    // Verify payment after returning from FlockText's hosted checkout redirect
    const reference = searchParams.get('reference');
    if (reference) {
      verifyPayment(reference);
    }
  }, [searchParams, selectedBranch]); // re-fetch when branch changes

  const checkSMSAccess = async () => {
    const hasAccess = await checkFeatureAccess('smsCredits', {
      showErrorToast: false
    });
    setHasSMSAccess(hasAccess);
  };

  const fetchData = async () => {
    try {
      setLoading(true);
      const [creditsRes, packagesRes] = await Promise.all([
        api.get('/sms/credits'),
        api.get('/sms/credit-packages')
      ]);

      setCredits(creditsRes.data.data.credits);
      setPackages(packagesRes.data.data.packages);
      await fetchHistory(1);
    } catch (error: any) {
      showToast.error('Failed to load SMS credits');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const fetchHistory = async (page: number) => {
    try {
      setHistoryLoading(true);
      const res = await api.get(`/sms/purchase-history?limit=10&page=${page}`);
      setPurchases(res.data.data.purchases);
      setHistoryPagination(res.data.data.pagination);
      setHistoryPage(page);
    } catch (error: any) {
      showToast.error('Failed to load purchase history');
    } finally {
      setHistoryLoading(false);
    }
  };

  const verifyPayment = async (reference: string) => {
    try {
      const response = await api.get(`/sms/verify-purchase/${reference}`);
      
      if (response.data.success) {
        showToast.success(response.data.message);
        fetchData();
        navigate('/messaging/credits', { replace: true });
      }
    } catch (error: any) {
      const errorMsg = error.response?.data?.message || 'Payment verification failed';
      showToast.error(errorMsg);
    }
  };

  const handlePurchase = async (pkg: CreditPackage) => {
    setPurchasing(true);
    setSelectedPackage(pkg.slug);
    await handlePaystackPurchase(pkg);
  };

  const resetPurchase = () => {
    setPurchasing(false);
    setSelectedPackage(null);
  };

  // Open FlockText's Paystack checkout as a popup. The checkout link ends in the
  // access code Paystack needs; anything else falls back to a normal redirect.
  const openCheckout = async (authorizationUrl: string, reference: string) => {
    const redirect = () => { window.location.href = authorizationUrl; };

    try {
      const { hostname, pathname } = new URL(authorizationUrl);
      const accessCode = pathname.split('/').filter(Boolean)[0];
      if (hostname !== 'checkout.paystack.com' || !accessCode) return redirect();

      const { default: PaystackPop } = await import('@paystack/inline-js');
      new PaystackPop().resumeTransaction(accessCode, {
        onSuccess: async () => {
          await verifyPayment(reference);
          resetPurchase();
        },
        onCancel: resetPurchase,
        onError: redirect
      });
    } catch (error) {
      console.error('Could not open the payment popup', error);
      redirect();
    }
  };

  const handlePaystackPurchase = async (pkg: CreditPackage) => {
    try {
      // Initialize purchase on backend — payment is routed through
      // FlockText's own hosted checkout, not our own Paystack account.
      const response = await api.post('/sms/purchase-credits', {
        packageId: pkg?.id || pkg?._id,
        paymentMethod: 'paystack'
      });

      if (!response.data.success) {
        showToast.error('Failed to initiate payment');
        setPurchasing(false);
        setSelectedPackage(null);
        return;
      }

      const { mode, authorizationUrl, reference } = response.data.data;

      if (mode === 'stub') {
        // Local/dev — FlockText applied credits immediately, no checkout needed
        showToast.success(response.data.message);
        await fetchData();
        setPurchasing(false);
        setSelectedPackage(null);
        return;
      }

      if (!authorizationUrl) {
        showToast.error('Failed to get payment checkout link');
        setPurchasing(false);
        setSelectedPackage(null);
        return;
      }

      await openCheckout(authorizationUrl, reference);
    } catch (error: any) {
      const errorMsg = error.response?.data?.message || 'Failed to initiate purchase';
      showToast.error(errorMsg);
      setPurchasing(false);
      setSelectedPackage(null);
    }
  };

  const getStatusBadge = (status: string) => {
    const badges: Record<string, { icon: any; bg: string; text: string; label: string }> = {
      completed: { 
        icon: CheckCircle,
        bg: 'bg-green-100 dark:bg-green-900/20', 
        text: 'text-green-800 dark:text-green-400',
        label: 'Completed'
      },
      pending: { 
        icon: Clock,
        bg: 'bg-yellow-100 dark:bg-yellow-900/20', 
        text: 'text-yellow-800 dark:text-yellow-400',
        label: 'Pending'
      },
      failed: { 
        icon: XCircle,
        bg: 'bg-red-100 dark:bg-red-900/20', 
        text: 'text-red-800 dark:text-red-400',
        label: 'Failed'
      }
    };

    const badge = badges[status] || badges.pending;
    const Icon = badge.icon;

    return (
      <span className={`inline-flex items-center px-2.5 py-1 text-xs font-medium rounded-full ${badge.bg} ${badge.text}`}>
        <Icon className="w-3 h-3 mr-1" />
        {badge.label}
      </span>
    );
  };

  if (loading) {
    return <PageLoader />;
  }

  const branchName = (selectedBranch as any)?.name;
  const balance = credits?.balance ?? 0;
  const isLow = balance < LOW_BALANCE;
  const usedPercent = credits && credits.totalAdded > 0
    ? Math.min(100, Math.round((credits.totalUsed / credits.totalAdded) * 100))
    : 0;
  // Savings are shown against the most expensive per-SMS rate on offer
  const highestRate = Math.max(0, ...packages.map((pkg) => pkg.pricePerSMS));

  const formatDate = (value: string) =>
    new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const formatTime = (value: string) =>
    new Date(value).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  const buyerName = (purchase: Purchase) =>
    `${purchase.purchasedBy?.firstName || ''} ${purchase.purchasedBy?.lastName || ''}`.trim() || '—';

  return (
    <FeatureGate feature="smsCredits" showUpgrade={!hasSMSAccess}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">SMS Credits</h1>
            <p className="text-gray-600 dark:text-gray-400 mt-1">
              Buy and track SMS credits{branchName ? ` for ${branchName}` : ' for this branch'}
            </p>
          </div>
          <button
            onClick={() => fetchData()}
            className="p-2.5 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:text-primary-600 transition-colors"
            title="Refresh"
            aria-label="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>

        {/* Balance */}
        {credits && (
          <section className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-hidden">
            <div className="grid lg:grid-cols-5">
              <div className="lg:col-span-2 bg-primary-600 text-white p-5 sm:p-6">
                <p className="text-sm text-primary-100">Available balance</p>
                <p className="mt-1 text-4xl sm:text-5xl font-bold tabular-nums">{balance.toLocaleString()}</p>
                <p className="text-sm text-primary-100 mt-1">SMS credits</p>
                {isLow && (
                  <p className="mt-4 inline-flex items-center gap-2 rounded-lg bg-amber-400 text-amber-950 px-3 py-1.5 text-xs font-semibold">
                    <AlertTriangle className="w-4 h-4" />
                    {balance === 0 ? 'No credits left' : 'Running low'}
                  </p>
                )}
              </div>

              <div className="lg:col-span-3 p-5 sm:p-6 flex flex-col justify-center gap-5">
                <div>
                  <div className="flex justify-between text-sm mb-2">
                    <span className="text-gray-600 dark:text-gray-400">
                      {credits.totalUsed.toLocaleString()} used of {credits.totalAdded.toLocaleString()} added
                    </span>
                    <span className="font-semibold text-gray-900 dark:text-white tabular-nums">{usedPercent}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-gray-100 dark:bg-gray-700 overflow-hidden">
                    <div className="h-full rounded-full bg-primary-500" style={{ width: `${usedPercent}%` }} />
                  </div>
                </div>
                <dl className="grid grid-cols-2 gap-4">
                  <div>
                    <dt className="text-xs text-gray-500 dark:text-gray-400">From your plan</dt>
                    <dd className="text-xl font-bold text-gray-900 dark:text-white tabular-nums">{credits.planCredits.toLocaleString()}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-gray-500 dark:text-gray-400">Purchased</dt>
                    <dd className="text-xl font-bold text-gray-900 dark:text-white tabular-nums">{credits.purchasedCredits.toLocaleString()}</dd>
                  </div>
                </dl>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  1 credit sends one SMS of up to 160 characters to one person. Longer messages use more.
                </p>
              </div>
            </div>
          </section>
        )}

        {/* Tabs */}
        <div className="inline-flex w-full sm:w-auto rounded-xl bg-gray-200/70 dark:bg-gray-800 p-1">
          {([['buy', 'Buy SMS Credits'], ['history', 'Purchase History']] as const).map(([tab, label]) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === tab
                  ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {activeTab === 'buy' ? (
          <section className="space-y-4">
            {packages.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 p-10 text-center">
                <Package className="w-10 h-10 text-gray-400 mx-auto mb-3" />
                <h3 className="font-semibold text-gray-900 dark:text-white">No packages available</h3>
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">Try refreshing, or contact support.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {packages.map((pkg) => {
                  const isProcessing = purchasing && selectedPackage === pkg.slug;
                  const saving = highestRate > 0 ? Math.round((1 - pkg.pricePerSMS / highestRate) * 100) : 0;
                  return (
                    <div
                      key={pkg._id}
                      className={`relative flex flex-col rounded-2xl bg-white dark:bg-gray-800 p-5 border transition-shadow hover:shadow-md ${
                        pkg.isPrimary
                          ? 'border-primary-500 ring-1 ring-primary-500'
                          : 'border-gray-200 dark:border-gray-700'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-gray-600 dark:text-gray-300 truncate">{pkg.name}</p>
                        {pkg.badge && (
                          <span className="whitespace-nowrap rounded-full bg-primary-50 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300 px-2 py-0.5 text-xs font-semibold">
                            {pkg.badge}
                          </span>
                        )}
                      </div>
                      <p className="mt-3 text-3xl font-bold text-gray-900 dark:text-white tabular-nums">
                        {pkg.credits.toLocaleString()}
                      </p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">SMS credits</p>
                      <div className="mt-4 flex items-baseline justify-between">
                        <p className="text-lg font-bold text-gray-900 dark:text-white">
                          {pkg.currency} {pkg.price.toLocaleString()}
                        </p>
                        {saving > 0 && (
                          <span className="text-xs font-semibold text-green-600 dark:text-green-400">Save {saving}%</span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 dark:text-gray-400">
                        {pkg.currency} {pkg.pricePerSMS.toFixed(3)} per credit
                      </p>
                      <button
                        onClick={() => handlePurchase(pkg)}
                        disabled={purchasing}
                        className={`mt-5 w-full py-2.5 rounded-lg text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 ${
                          pkg.isPrimary
                            ? 'bg-primary-600 hover:bg-primary-700 text-white'
                            : 'border border-primary-600 text-primary-600 dark:text-primary-300 hover:bg-primary-50 dark:hover:bg-primary-900/30'
                        }`}
                      >
                        {isProcessing && <Loader2 className="w-4 h-4 animate-spin" />}
                        {isProcessing ? 'Processing...' : 'Buy'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
            <p className="flex items-center justify-center gap-2 text-xs text-gray-500 dark:text-gray-400 text-center">
              <ShieldCheck className="w-4 h-4 flex-shrink-0 text-green-500" />
              Secure checkout by Paystack with card or mobile money. Credits never expire.
            </p>
          </section>
        ) : (
          <section>
            {purchases.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 p-10 text-center">
                <Clock className="w-10 h-10 text-gray-400 mx-auto mb-3" />
                <h3 className="font-semibold text-gray-900 dark:text-white">No purchases yet</h3>
                <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">Your SMS credit purchases will appear here.</p>
                <button
                  onClick={() => setActiveTab('buy')}
                  className="mt-4 px-5 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-sm font-semibold"
                >
                  Buy SMS Credits
                </button>
              </div>
            ) : (
              <div className="rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 overflow-hidden">
                <ul className="sm:hidden divide-y divide-gray-200 dark:divide-gray-700">
                  {purchases.map((purchase) => (
                    <li key={purchase._id} className="p-4 space-y-2">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-gray-900 dark:text-white">
                            {purchase.package.credits.toLocaleString()} SMS credits
                          </p>
                          <p className="text-xs text-gray-500 dark:text-gray-400">
                            {formatDate(purchase.createdAt)} · {buyerName(purchase)}
                          </p>
                        </div>
                        <p className="text-sm font-semibold text-gray-900 dark:text-white flex-shrink-0">
                          {purchase.package.price.currency} {purchase.package.price.amount}
                        </p>
                      </div>
                      {getStatusBadge(purchase.status)}
                    </li>
                  ))}
                </ul>

                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 dark:bg-gray-900/40 text-left text-gray-500 dark:text-gray-400">
                      <tr>
                        {['Date', 'Package', 'SMS Credits', 'Amount', 'Status', 'Purchased by'].map((heading) => (
                          <th key={heading} className="px-5 py-3 font-medium">{heading}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 dark:divide-gray-700 text-gray-900 dark:text-white">
                      {purchases.map((purchase) => (
                        <tr key={purchase._id} className="hover:bg-gray-50 dark:hover:bg-gray-700/40">
                          <td className="px-5 py-3 whitespace-nowrap">
                            {formatDate(purchase.createdAt)}
                            <span className="block text-xs text-gray-500">{formatTime(purchase.createdAt)}</span>
                          </td>
                          <td className="px-5 py-3">{purchase.package.name}</td>
                          <td className="px-5 py-3 font-semibold tabular-nums">{purchase.package.credits.toLocaleString()}</td>
                          <td className="px-5 py-3 whitespace-nowrap tabular-nums">
                            {purchase.package.price.currency} {purchase.package.price.amount}
                          </td>
                          <td className="px-5 py-3">{getStatusBadge(purchase.status)}</td>
                          <td className="px-5 py-3">{buyerName(purchase)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {historyPagination && historyPagination.totalPages > 1 && (
                  <div className="flex items-center justify-between px-4 sm:px-5 py-3 border-t border-gray-200 dark:border-gray-700">
                    <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-400">
                      Page {historyPagination.page} of {historyPagination.totalPages} · {historyPagination.totalItems} total
                    </p>
                    <div className="flex gap-2">
                      {([['Previous', -1, historyPagination.hasPrevPage], ['Next', 1, historyPagination.hasNextPage]] as const).map(
                        ([label, step, enabled]) => (
                          <button
                            key={label}
                            onClick={() => fetchHistory(historyPage + step)}
                            disabled={!enabled || historyLoading}
                            className="px-3 py-1.5 text-xs sm:text-sm font-medium rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-gray-50 dark:hover:bg-gray-700"
                          >
                            {label}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </FeatureGate>
  );
};

export default MessagingCredits;
