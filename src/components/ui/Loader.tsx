import React from 'react';
import { Loader as LucideLoader } from 'lucide-react';
import PageLoader from './PageLoader';

type LoaderVariant =
  | 'full-page'
  | 'spinner'
  | 'inline'
  | 'skeleton-dashboard'
  | 'skeleton-list'
  | 'skeleton-table'
  | 'skeleton-cards';

type LoaderSize = 'sm' | 'md' | 'lg';

interface LoaderProps {
  variant?: LoaderVariant;
  size?: LoaderSize;
  message?: string;
  icon?: React.ReactNode;
  className?: string;
  count?: number;
}

const Loader: React.FC<LoaderProps> = ({
  variant = 'skeleton-list',
  size = 'md',
  message,
  icon,
  className = ''
}) => {
  const sizeMap = {
    sm: 'w-6 h-6',
    md: 'w-8 h-8',
    lg: 'w-12 h-12'
  };

  const spinnerSize = sizeMap[size];

  // Whole-page and first-load states all use the shared page loader
  if (variant === 'full-page' || variant.startsWith('skeleton-')) {
    return <PageLoader fullScreen={variant === 'full-page'} message={message} />;
  }

  // Spinner loader (simple spinning icon)
  if (variant === 'spinner') {
    return (
      <div className={`flex flex-col items-center justify-center py-12 ${className}`}>
        <div className={`${spinnerSize} mb-4`}>
          {icon || (
            <LucideLoader className={`${spinnerSize} text-primary-600 dark:text-primary-400 animate-spin`} />
          )}
        </div>
        {message && (
          <p className="text-gray-600 dark:text-gray-400 font-medium">{message}</p>
        )}
      </div>
    );
  }

  // Inline loader (buttons, small sections)
  if (variant === 'inline') {
    return (
      <div className={`flex items-center gap-2 ${className}`}>
        {icon || (
          <LucideLoader className={`${spinnerSize} text-primary-600 dark:text-primary-400 animate-spin`} />
        )}
        {message && (
          <span className="text-gray-600 dark:text-gray-400 text-sm">{message}</span>
        )}
      </div>
    );
  }

  return null;
};

export default Loader;
