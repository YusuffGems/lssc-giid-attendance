import React from 'react';

export const AppFooter: React.FC = () => (
  <footer className="no-print mt-8 pt-4 pb-6 border-t border-slate-200 text-center text-xs text-slate-600">
    <span>Designed &amp; Developed by </span>
    <a
      href="https://www.yusuffux.com"
      target="_blank"
      rel="noopener noreferrer"
      className="font-bold text-teal-700 hover:text-teal-800 underline underline-offset-2"
    >
      Mohammed Yusuff
    </a>
    <span className="text-slate-400"> &middot; </span>
    <a
      href="https://www.yusuffux.com"
      target="_blank"
      rel="noopener noreferrer"
      className="text-slate-500 hover:text-slate-800"
    >
      www.yusuffux.com
    </a>
  </footer>
);
