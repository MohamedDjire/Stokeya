import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { trackPlatformEvent } from '../api/platform';

/** Records page views for the platform admin dashboard. */
export default function AnalyticsBeacon() {
  const location = useLocation();
  const last = useRef('');

  useEffect(() => {
    const path = `${location.pathname}${location.search || ''}`;
    if (path === last.current) return;
    if (location.pathname.startsWith('/ops')) return;
    last.current = path;

    const isShop = path.startsWith('/shop/') || path.startsWith('/s/');
    trackPlatformEvent(isShop ? 'shop_view' : 'page_view', path);
  }, [location.pathname, location.search]);

  return null;
}
