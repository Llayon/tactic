import React from 'react';

interface TooltipProps {
  children: React.ReactNode;
  content: string;
  className?: string;
}

const Tooltip: React.FC<TooltipProps> = ({ children, content, className = '' }) => {
  if (!content) {
    return <>{children}</>;
  }

  return (
    <span className={`group relative ${className}`}>
      {children}
      <span
        role="tooltip"
        className="invisible group-hover:visible group-focus:visible opacity-0 group-hover:opacity-100 group-focus:opacity-100 transition-opacity absolute bottom-full mb-2 left-1/2 -translate-x-1/2 w-max max-w-xs bg-slate-700 text-slate-100 text-xs rounded-md p-2 border border-cyan-500/50 shadow-lg z-50 pointer-events-none"
      >
        {content}
      </span>
    </span>
  );
};

export default Tooltip;
