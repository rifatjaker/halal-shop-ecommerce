import { useEffect } from 'react';
import { getPosAuth } from './posAuth';

export default function usePosDocumentTitle() {
  const auth = getPosAuth();
  const title = `${auth?.branchName || 'YUME GLOBAL LLC'}${auth?.branchCode ? ` (${auth.branchCode})` : ''}`;

  useEffect(() => {
    const previousTitle = document.title;
    document.title = title;
    return () => {
      document.title = previousTitle;
    };
  }, [title]);
}
