import React from 'react';

interface PageLoaderProps {
  /** Cover the whole screen: route guards and public pages without a layout */
  fullScreen?: boolean;
  message?: string;
}

/** The one loader shown while a page's content first loads */
const PageLoader: React.FC<PageLoaderProps> = ({ fullScreen = false, message }) => (
  <div
    role="status"
    aria-live="polite"
    className={`flex w-full flex-col items-center justify-center gap-4 ${
      fullScreen ? 'min-h-screen bg-gray-50 dark:bg-gray-900' : 'min-h-[60vh]'
    }`}
  >
    <div className="relative h-12 w-12">
      <div className="absolute inset-0 rounded-full border-4 border-primary-100 dark:border-primary-900/50" />
      <div className="absolute inset-0 animate-spin rounded-full border-4 border-transparent border-t-primary-600" />
    </div>
    {message ? (
      <p className="text-sm font-medium text-gray-600 dark:text-gray-400">{message}</p>
    ) : (
      <span className="sr-only">Loading</span>
    )}
  </div>
);

export default PageLoader;
