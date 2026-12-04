import React, { useState, useEffect, useRef } from 'react';
import api, { messagingAPI } from '../../../services/api';
import toast from 'react-hot-toast';
import { checkFeatureAccess } from '../../../utils/featureAccess';
import FeatureGate from '../../../components/access/FeatureGate';
import ConfirmModal from '../../../components/modals/ConfirmModal';
import { Plus, Trash2, Pencil, Search, X, Loader2, MessageSquare } from 'lucide-react';
import PageLoader from '../../../components/ui/PageLoader';

interface Template {
  _id: string;
  name: string;
  category: string;
  message: string;
  variables: string[];
  isActive: boolean;
  usageCount: number;
  createdBy: {
    firstName: string;
    lastName: string;
  };
  createdAt: string;
}

interface TemplateVariable {
  name: string;
  description: string;
  example: string;
}

const CATEGORIES: Record<string, { label: string; badge: string }> = {
  general: { label: 'General', badge: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200' },
  welcome: { label: 'Welcome', badge: 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300' },
  event_reminder: { label: 'Event Reminder', badge: 'bg-primary-100 text-primary-800 dark:bg-primary-900/30 dark:text-primary-300' },
  event_confirmation: { label: 'Event Confirmation', badge: 'bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300' },
  birthday: { label: 'Birthday', badge: 'bg-pink-100 text-pink-800 dark:bg-pink-900/30 dark:text-pink-300' },
  anniversary: { label: 'Anniversary', badge: 'bg-orange-100 text-orange-800 dark:bg-orange-900/30 dark:text-orange-300' },
  first_timer_followup: { label: 'First Timer Follow-up', badge: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900/30 dark:text-indigo-300' },
  announcement: { label: 'Announcement', badge: 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900/30 dark:text-yellow-300' },
  invitation: { label: 'Invitation', badge: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-900/30 dark:text-cyan-300' },
  thank_you: { label: 'Thank You', badge: 'bg-teal-100 text-teal-800 dark:bg-teal-900/30 dark:text-teal-300' },
  tithe: { label: 'Tithe', badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300' },
  other: { label: 'Other', badge: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-200' }
};

const categoryOf = (key: string) => CATEGORIES[key] || CATEGORIES.other;

// Same rule the API uses to charge credits
const creditsFor = (text: string) => (text.length <= 160 ? 1 : Math.ceil(text.length / 153));

/** Show {{variables}} as highlighted tokens */
const highlight = (text: string) =>
  text.split(/({{[^}]+}})/g).map((part, index) =>
    part.startsWith('{{') ? (
      <span key={index} className="rounded bg-primary-100 dark:bg-primary-900/40 text-primary-700 dark:text-primary-300 px-1 font-medium">
        {part.slice(2, -2)}
      </span>
    ) : (
      part
    )
  );

const FIELD = 'w-full px-3 py-2.5 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary-500 focus:border-transparent';

const SMSTemplates: React.FC = () => {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [variables, setVariables] = useState<TemplateVariable[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<Template | null>(null);
  const [hasSMSAccess, setHasSMSAccess] = useState<boolean | null>(null);

  // Form state
  const [name, setName] = useState('');
  const [category, setCategory] = useState('general');
  const [message, setMessage] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Delete confirmation state
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [templateToDelete, setTemplateToDelete] = useState<{ id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const messageRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    checkSMSAccess();
    fetchTemplates();
    fetchVariables();
  }, []);

  const checkSMSAccess = async () => {
    const hasAccess = await checkFeatureAccess('smsAutomation', {
      showErrorToast: false
    });
    setHasSMSAccess(hasAccess);
  };

  const fetchTemplates = async () => {
    try {
      setLoading(true);
      const response = await messagingAPI.templates.getAll();
      setTemplates(response.data.data.templates);
    } catch (error: any) {
      toast.error('Failed to load templates');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const fetchVariables = async () => {
    try {
      const response = await messagingAPI.templates.getVariables();
      setVariables(response.data.data.variables);
    } catch (error: any) {
      console.error('Failed to load variables', error);
    }
  };

  const openCreateModal = () => {
    setEditingTemplate(null);
    setName('');
    setCategory('general');
    setMessage('');
    setIsActive(true);
    setShowModal(true);
  };

  const openEditModal = (template: Template) => {
    setEditingTemplate(template);
    setName(template.name);
    setCategory(template.category);
    setMessage(template.message);
    setIsActive(template.isActive);
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingTemplate(null);
  };

  const insertVariable = (variableName: string) => {
    const variable = `{{${variableName}}}`;
    const field = messageRef.current;
    const start = field?.selectionStart ?? message.length;
    const end = field?.selectionEnd ?? message.length;
    const next = message.slice(0, start) + variable + message.slice(end);
    if (next.length > 1000) return;
    setMessage(next);
    // Put the cursor after the inserted variable
    requestAnimationFrame(() => {
      field?.focus();
      field?.setSelectionRange(start + variable.length, start + variable.length);
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim() || !message.trim()) {
      toast.error('Name and message are required');
      return;
    }

    setSubmitting(true);

    try {
      if (editingTemplate) {
        // Update
        await api.put(`/sms/templates/${editingTemplate._id}`, {
          name,
          category,
          message,
          isActive
        });
        toast.success('Template updated successfully');
      } else {
        // Create
        await api.post('/sms/templates', {
          name,
          category,
          message
        });
        toast.success('Template created successfully');
      }

      fetchTemplates();
      closeModal();
    } catch (error: any) {
      const errorMsg = error.response?.data?.message || 'Failed to save template';
      toast.error(errorMsg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteClick = (templateId: string, templateName: string) => {
    setTemplateToDelete({ id: templateId, name: templateName });
    setShowDeleteModal(true);
  };

  const handleDeleteConfirm = async () => {
    if (!templateToDelete) return;

    try {
      setDeleting(true);
      await api.delete(`/sms/templates/${templateToDelete.id}`);
      toast.success('Template deleted successfully');
      setShowDeleteModal(false);
      setTemplateToDelete(null);
      fetchTemplates();
    } catch (error: any) {
      toast.error('Failed to delete template');
    } finally {
      setDeleting(false);
    }
  };

  const handleDeleteCancel = () => {
    setShowDeleteModal(false);
    setTemplateToDelete(null);
  };

  const handleToggleActive = async (template: Template) => {
    try {
      await api.put(`/sms/templates/${template._id}`, {
        isActive: !template.isActive
      });
      toast.success(`Template ${!template.isActive ? 'activated' : 'deactivated'}`);
      fetchTemplates();
    } catch (error: any) {
      toast.error('Failed to update template');
    }
  };

  const query = search.trim().toLowerCase();
  const visible = templates.filter(
    (template) =>
      (categoryFilter === 'all' || template.category === categoryFilter) &&
      (!query || `${template.name} ${template.message}`.toLowerCase().includes(query))
  );
  const usedCategories = Array.from(new Set(templates.map((template) => template.category)));

  // Preview with the example values the API supplies for each variable
  const preview = message.replace(
    /{{([^}]+)}}/g,
    (token, key) => variables.find((variable) => variable.name === key)?.example || token
  );

  return (
    <FeatureGate feature="smsTemplates" showUpgrade={!hasSMSAccess}>
      <div className="space-y-6 pb-16 sm:pb-0">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">SMS Templates</h1>
            <p className="text-gray-600 dark:text-gray-400 mt-1">Write once, reuse for any message</p>
          </div>
          <button
            onClick={openCreateModal}
            className="hidden sm:inline-flex items-center gap-2 flex-shrink-0 rounded-lg bg-primary-600 hover:bg-primary-700 text-white px-4 py-2.5 text-sm font-semibold"
          >
            <Plus className="w-4 h-4" />
            New template
          </button>
        </div>

        {!loading && templates.length > 0 && (
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search templates"
                aria-label="Search templates"
                className={`${FIELD} pl-9`}
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by category"
              className={`${FIELD} sm:w-56`}
            >
              <option value="all">All categories ({templates.length})</option>
              {usedCategories.map((key) => (
                <option key={key} value={key}>
                  {categoryOf(key).label} ({templates.filter((t) => t.category === key).length})
                </option>
              ))}
            </select>
          </div>
        )}

        {loading ? (<PageLoader />) : templates.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 p-10 text-center">
            <MessageSquare className="w-10 h-10 text-gray-400 mx-auto mb-3" />
            <h3 className="font-semibold text-gray-900 dark:text-white">No templates yet</h3>
            <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">Save the messages you send often.</p>
            <button
              onClick={openCreateModal}
              className="mt-4 rounded-lg bg-primary-600 hover:bg-primary-700 text-white px-5 py-2 text-sm font-semibold"
            >
              Create template
            </button>
          </div>
        ) : visible.length === 0 ? (
          <p className="text-center text-sm text-gray-500 dark:text-gray-400 py-10">No templates match your search.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {visible.map((template) => (
              <article
                key={template._id}
                className="flex flex-col rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 p-4 sm:p-5 transition-shadow hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-gray-900 dark:text-white truncate">{template.name}</h3>
                    <span className={`mt-1.5 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${categoryOf(template.category).badge}`}>
                      {categoryOf(template.category).label}
                    </span>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={template.isActive}
                    aria-label={`${template.name} active`}
                    title={template.isActive ? 'Active' : 'Inactive'}
                    onClick={() => handleToggleActive(template)}
                    className={`relative flex-shrink-0 w-10 h-6 rounded-full transition-colors ${template.isActive ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-600'}`}
                  >
                    <span className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform ${template.isActive ? 'translate-x-4' : ''}`} />
                  </button>
                </div>

                <div className={`mt-4 flex-1 rounded-2xl rounded-tl-sm bg-gray-100 dark:bg-gray-900 px-3.5 py-3 ${template.isActive ? '' : 'opacity-60'}`}>
                  <p className="text-sm leading-relaxed text-gray-800 dark:text-gray-200 whitespace-pre-wrap break-words line-clamp-5">
                    {highlight(template.message)}
                  </p>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
                    Used {template.usageCount} {template.usageCount === 1 ? 'time' : 'times'}
                    {template.createdBy?.firstName ? ` · ${template.createdBy.firstName}` : ''}
                  </p>
                  <div className="flex gap-1 flex-shrink-0">
                    <button
                      onClick={() => openEditModal(template)}
                      className="p-2 rounded-lg text-gray-500 hover:text-primary-600 hover:bg-primary-50 dark:hover:bg-primary-900/30"
                      aria-label={`Edit ${template.name}`}
                      title="Edit"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteClick(template._id, template.name)}
                      className="p-2 rounded-lg text-gray-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30"
                      aria-label={`Delete ${template.name}`}
                      title="Delete"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {/* Editor: bottom sheet on mobile, dialog on larger screens */}
        {showModal && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/50">
            <form
              onSubmit={handleSubmit}
              className="flex flex-col w-full sm:max-w-3xl max-h-[92vh] rounded-t-2xl sm:rounded-2xl bg-white dark:bg-gray-800 shadow-xl"
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-gray-200 dark:border-gray-700">
                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                  {editingTemplate ? 'Edit template' : 'New template'}
                </h2>
                <button type="button" onClick={closeModal} className="p-1 text-gray-400 hover:text-gray-600" aria-label="Close">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="overflow-y-auto p-5 grid md:grid-cols-5 gap-5">
                <div className="md:col-span-3 space-y-4">
                  <div className="grid sm:grid-cols-2 gap-4">
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Name
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Sunday reminder"
                        className={`${FIELD} mt-1.5`}
                        required
                      />
                    </label>
                    <label className="block text-sm font-medium text-gray-700 dark:text-gray-300">
                      Category
                      <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${FIELD} mt-1.5`} required>
                        {Object.entries(CATEGORIES).map(([key, { label }]) => (
                          <option key={key} value={key}>{label}</option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div>
                    <label htmlFor="template-message" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                      Message
                    </label>
                    <textarea
                      id="template-message"
                      ref={messageRef}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Dear {{firstName}}, we look forward to seeing you on Sunday. - {{churchName}}"
                      rows={6}
                      maxLength={1000}
                      className={FIELD}
                      required
                    />
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400 tabular-nums">{message.length}/1000 characters</p>
                  </div>

                  {variables.length > 0 && (
                    <div>
                      <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Insert at cursor</p>
                      <div className="flex flex-wrap gap-1.5">
                        {variables.map((variable) => (
                          <button
                            key={variable.name}
                            type="button"
                            onClick={() => insertVariable(variable.name)}
                            title={variable.description}
                            className="rounded-full border border-gray-300 dark:border-gray-600 px-2.5 py-1 text-xs font-mono text-gray-700 dark:text-gray-300 hover:border-primary-500 hover:text-primary-600"
                          >
                            {variable.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {editingTemplate && (
                    <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                      <input
                        type="checkbox"
                        checked={isActive}
                        onChange={(e) => setIsActive(e.target.checked)}
                        className="h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                      />
                      Template is active
                    </label>
                  )}
                </div>

                <aside className="md:col-span-2">
                  <p className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">Preview</p>
                  <div className="rounded-2xl bg-gray-100 dark:bg-gray-900 p-4 min-h-[8rem]">
                    <p className="inline-block max-w-full rounded-2xl rounded-tl-sm bg-white dark:bg-gray-800 px-3 py-2 text-sm text-gray-800 dark:text-gray-200 whitespace-pre-wrap break-words shadow-sm">
                      {preview || 'Your message will appear here'}
                    </p>
                  </div>
                  <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
                    About {creditsFor(preview)} SMS {creditsFor(preview) === 1 ? 'credit' : 'credits'} per recipient, using sample values.
                  </p>
                </aside>
              </div>

              <div className="flex justify-end gap-3 px-5 py-4 border-t border-gray-200 dark:border-gray-700">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 px-4 py-2.5 text-sm font-semibold hover:bg-gray-50 dark:hover:bg-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-primary-600 hover:bg-primary-700 text-white px-5 py-2.5 text-sm font-semibold disabled:opacity-50"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  {editingTemplate ? 'Save changes' : 'Create template'}
                </button>
              </div>
            </form>
          </div>
        )}

        <ConfirmModal
          isOpen={showDeleteModal}
          onClose={handleDeleteCancel}
          onConfirm={handleDeleteConfirm}
          title="Delete Template"
          message={`Are you sure you want to delete "${templateToDelete?.name}"? This action cannot be undone.`}
          confirmText="Delete"
          cancelText="Cancel"
          type="danger"
          isLoading={deleting}
        />

        <button
          onClick={openCreateModal}
          className="sm:hidden fixed right-4 z-30 w-14 h-14 rounded-full bg-primary-600 hover:bg-primary-700 text-white shadow-lg flex items-center justify-center"
          style={{ bottom: 'calc(5rem + env(safe-area-inset-bottom))' }}
          aria-label="New template"
        >
          <Plus className="w-6 h-6" />
        </button>
      </div>
    </FeatureGate>
  );
};

export default SMSTemplates;
