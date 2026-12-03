import React, { useState, useEffect } from 'react';
import {
  CheckCircle,
  Clock,
  XCircle,
  AlertCircle,
  Loader,
  Search,
  Filter,
  Mail,
  Calendar,
  Building2,
  MessageSquare,
  RefreshCw,
  Trash2
} from 'lucide-react';
import api from '../../../services/api';
import { showToast } from '../../../utils/toasts';

interface SenderIdRequest {
  merchantId: string;
  churchName: string;
  email: string;
  senderId: string;
  status: 'pending' | 'approved' | 'rejected' | 'revoked';
  registeredAt: string;
  approvedAt: string | null;
  rejectionReason: string | null;
}

const AdminSenderIds = () => {
  const [senderIds, setSenderIds] = useState<SenderIdRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected' | 'revoked'>('all');
  const [searchTerm, setSearchTerm] = useState('');
  // ✅ NEW: State for revoke modal
  const [showRevokeModal, setShowRevokeModal] = useState(false);
  const [revokeData, setRevokeData] = useState<{ merchantId: string; senderId: string } | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [revoking, setRevoking] = useState<string | null>(null);

  const [syncing, setSyncing] = useState(false);
  const [unblocking, setUnblocking] = useState<string | null>(null);

  const [stats, setStats] = useState({ pending: 0, approved: 0, rejected: 0 });

  useEffect(() => {
    fetchSenderIds();
  }, [statusFilter]);

  const fetchSenderIds = async () => {
    try {
      setLoading(true);
      const response = await api.get('/admin/sender-ids', {
        params: statusFilter !== 'all' ? { status: statusFilter } : {}
      });

      // Map merchants to SenderIdRequest interface
      const senderIdRequests = response.data.data.map((merchant: any) => ({
        merchantId: merchant._id,
        churchName: merchant.name,
        email: merchant.email,
        senderId: merchant.smsConfig?.senderId || 'none',
        status: merchant.smsConfig?.senderIdStatus || 'none',
        registeredAt: merchant.smsConfig?.senderIdRegisteredAt || merchant.createdAt,
        approvedAt: merchant.smsConfig?.senderIdApprovedAt || null,
        rejectionReason: merchant.smsConfig?.senderIdRejectionReason || null
      }));

      setSenderIds(senderIdRequests);

      // Calculate stats
      const stats = { pending: 0, approved: 0, rejected: 0 };
      senderIdRequests.forEach((item: any) => {
        if (item.status === 'pending') stats.pending++;
        else if (item.status === 'approved') stats.approved++;
        else if (item.status === 'rejected') stats.rejected++;
      });
      setStats(stats);
    } catch (error: any) {
      showToast.error('Failed to load sender IDs');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleSync = async () => {
    try {
      setSyncing(true);
      const response = await api.post('/admin/sender-ids/sync');
      showToast.success(response.data.message);
      const missing: string[] = response.data.data?.missing || [];
      if (missing.length > 0) {
        showToast.error(`Not found at FlockText: ${missing.join(', ')}`);
      }
      await fetchSenderIds();
    } catch (error: any) {
      showToast.error(error.response?.data?.message || 'Failed to refresh from FlockText');
    } finally {
      setSyncing(false);
    }
  };

  const handleUnblock = async (merchantId: string) => {
    try {
      setUnblocking(merchantId);
      const response = await api.post(`/admin/sender-ids/${merchantId}/unblock`);
      showToast.success(response.data.message);
      await fetchSenderIds();
    } catch (error: any) {
      showToast.error(error.response?.data?.message || 'Failed to unblock sender ID');
    } finally {
      setUnblocking(null);
    }
  };

  // ✅ NEW: Handle opening revoke modal
  const handleOpenRevokeModal = (merchantId: string, senderId: string) => {
    setRevokeData({ merchantId, senderId });
    setRevokeReason('');
    setShowRevokeModal(true);
  };

  // ✅ NEW: Handle revoking approved sender ID
  const handleRevokeSenderId = async () => {
    if (!revokeData || !revokeReason.trim()) {
      showToast.error('Please provide a reason');
      return;
    }

    try {
      setRevoking(revokeData.merchantId);
      const response = await api.post(`/admin/sender-ids/${revokeData.merchantId}/revoke`, {
        reason: revokeReason.trim()
      });

      showToast.success(response.data.message);
      setShowRevokeModal(false);
      await fetchSenderIds();
    } catch (error: any) {
      showToast.error(error.response?.data?.message || 'Failed to block sender ID');
    } finally {
      setRevoking(null);
    }
  };

  const filteredSenderIds = senderIds.filter(item =>
    searchTerm === '' ||
    item.churchName.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.senderId.toLowerCase().includes(searchTerm.toLowerCase()) ||
    item.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'approved':
        return <CheckCircle className="w-5 h-5 text-green-600 dark:text-green-400" />;
      case 'pending':
        return <Clock className="w-5 h-5 text-yellow-600 dark:text-yellow-400 animate-spin" />;
      case 'revoked':
      case 'rejected':
        return <XCircle className="w-5 h-5 text-red-600 dark:text-red-400" />;
      default:
        return null;
    }
  };

  const getStatusBadgeColor = (status: string) => {
    switch (status) {
      case 'approved':
        return 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-200 border border-green-300 dark:border-green-700';
      case 'pending':
        return 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-200 border border-yellow-300 dark:border-yellow-700';
      case 'revoked':
      case 'rejected':
        return 'bg-red-100 dark:bg-red-900/30 text-red-800 dark:text-red-200 border border-red-300 dark:border-red-700';
      default:
        return 'bg-gray-100 dark:bg-gray-900 text-gray-800 dark:text-gray-200';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader className="w-8 h-8 animate-spin text-primary-600" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">
            SMS Sender IDs
          </h1>
          <p className="text-gray-600 dark:text-gray-400 mt-2">
            Approval is handled by FlockText. Statuses refresh every 15 minutes.
          </p>
        </div>
        <button
          onClick={handleSync}
          disabled={syncing}
          className="px-4 py-2 bg-primary-600 hover:bg-primary-700 disabled:bg-gray-300 text-white rounded-lg font-medium flex items-center justify-center gap-2 transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
          <span>Refresh from FlockText</span>
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Pending</p>
              <p className="text-3xl font-bold text-yellow-600 dark:text-yellow-400 mt-1">
                {stats.pending}
              </p>
            </div>
            <Clock className="w-10 h-10 text-yellow-600 dark:text-yellow-400 opacity-20" />
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Approved</p>
              <p className="text-3xl font-bold text-green-600 dark:text-green-400 mt-1">
                {stats.approved}
              </p>
            </div>
            <CheckCircle className="w-10 h-10 text-green-600 dark:text-green-400 opacity-20" />
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-400">Rejected</p>
              <p className="text-3xl font-bold text-red-600 dark:text-red-400 mt-1">
                {stats.rejected}
              </p>
            </div>
            <XCircle className="w-10 h-10 text-red-600 dark:text-red-400 opacity-20" />
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 p-4">
        <div className="flex flex-col md:flex-row gap-4">
          {/* Search */}
          <div className="flex-1">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                placeholder="Search by church name, sender ID, or email..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-primary-500"
              />
            </div>
          </div>

          {/* Status Filter */}
          <div className="flex items-center space-x-2">
            <Filter className="w-5 h-5 text-gray-400" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-primary-500"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending ({stats.pending})</option>
              <option value="approved">Approved ({stats.approved})</option>
              <option value="rejected">Rejected ({stats.rejected})</option>
              <option value="revoked">Blocked</option>
            </select>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {filteredSenderIds.length === 0 ? (
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 p-12 text-center">
          <MessageSquare className="w-12 h-12 text-gray-400 mx-auto mb-3" />
          <p className="text-gray-600 dark:text-gray-400">
            {searchTerm ? 'No sender IDs match your search' : 'No sender IDs to display'}
          </p>
        </div>
      ) : (
        /* Sender IDs Table */
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700">
                <tr>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700 dark:text-gray-300">
                    Church Name
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700 dark:text-gray-300">
                    Sender ID
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700 dark:text-gray-300">
                    Status
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700 dark:text-gray-300">
                    Requested
                  </th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-700 dark:text-gray-300">
                    Email
                  </th>
                  <th className="px-6 py-3 text-right text-sm font-semibold text-gray-700 dark:text-gray-300">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                {filteredSenderIds.map((item) => (
                  <tr key={item.merchantId} className="hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center space-x-2">
                        <Building2 className="w-4 h-4 text-gray-400" />
                        <span className="font-medium text-sm text-gray-900 dark:text-gray-100">
                          {item.churchName}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <code className="px-3 py-1 bg-gray-100 dark:bg-gray-900 text-gray-900 dark:text-gray-100 rounded font-mono text-sm font-medium">
                        {item.senderId}
                      </code>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex items-center space-x-2">
                        {getStatusIcon(item.status)}
                        <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusBadgeColor(item.status)}`}>
                          {item.status === 'revoked' ? 'Blocked' : item.status.charAt(0).toUpperCase() + item.status.slice(1)}
                        </span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400">
                      <div className="flex items-center space-x-1">
                        <Calendar className="w-4 h-4" />
                        <span>{new Date(item.registeredAt).toLocaleDateString()}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600 dark:text-gray-400">
                      <div className="flex items-center space-x-1">
                        <Mail className="w-4 h-4" />
                        <span className="truncate">{item.email}</span>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-right">
                      {item.status === 'approved' && (
                        <button
                          onClick={() => handleOpenRevokeModal(item.merchantId, item.senderId)}
                          disabled={revoking === item.merchantId}
                          title="Block this church from using the sender ID"
                          className="px-3 py-2 bg-red-600 hover:bg-red-700 disabled:bg-gray-300 text-white text-sm rounded-lg font-medium inline-flex items-center gap-1.5 transition-colors"
                        >
                          {revoking === item.merchantId ? (
                            <Loader className="w-4 h-4 animate-spin" />
                          ) : (
                            <Trash2 className="w-4 h-4" />
                          )}
                          <span className="hidden sm:inline">Block</span>
                        </button>
                      )}
                      {item.status === 'revoked' && (
                        <button
                          onClick={() => handleUnblock(item.merchantId)}
                          disabled={unblocking === item.merchantId}
                          className="px-3 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 text-sm rounded-lg font-medium hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors disabled:opacity-50"
                        >
                          Unblock
                        </button>
                      )}
                      {item.status === 'rejected' && (
                        <div className="text-right">
                          <p className="text-sm text-red-600 dark:text-red-400 font-medium mb-1">Rejected</p>
                          {item.rejectionReason && (
                            <p className="text-xs text-gray-600 dark:text-gray-400 max-w-xs">
                              {item.rejectionReason}
                            </p>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ✅ NEW: Revoke Modal */}
      {showRevokeModal && (
        <div className="fixed inset-0 bg-black/50 dark:bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg max-w-md w-full p-6 space-y-4">
            {/* Header */}
            <div className="flex items-center space-x-3">
              <Trash2 className="w-6 h-6 text-red-600 dark:text-red-400" />
              <h2 className="text-xl font-bold text-gray-900 dark:text-gray-100">
                Block Sender ID
              </h2>
            </div>

            {/* Message */}
            <div className="space-y-3">
              <p className="text-gray-700 dark:text-gray-300">
                Are you sure you want to block the sender ID <strong className="font-mono">"{revokeData?.senderId}"</strong>? The church will send with the platform sender ID instead. FlockText is not changed.
              </p>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                  Reason <span className="text-red-600">*</span>
                </label>
                <textarea
                  value={revokeReason}
                  onChange={(e) => setRevokeReason(e.target.value)}
                  placeholder="Explain why this sender ID is being blocked..."
                  rows={3}
                  className="w-full px-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-red-500 focus:border-transparent resize-none"
                />
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                  {revokeReason.length}/500 characters
                </p>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center space-x-3 pt-4 border-t border-gray-200 dark:border-gray-700">
              <button
                onClick={() => setShowRevokeModal(false)}
                disabled={revoking !== null}
                className="flex-1 px-4 py-2 border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 font-medium transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleRevokeSenderId}
                disabled={!revokeReason.trim() || revoking !== null}
                className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 disabled:bg-gray-300 dark:disabled:bg-gray-600 text-white rounded-lg font-medium transition-colors disabled:cursor-not-allowed flex items-center justify-center space-x-2"
              >
                {revoking !== null ? (
                  <>
                    <Loader className="w-4 h-4 animate-spin" />
                    <span>Blocking...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>Confirm Block</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminSenderIds;
