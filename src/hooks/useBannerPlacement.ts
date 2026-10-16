import { createContext, useContext, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { NavigationRouteContext } from '@react-navigation/native';
import { blockBanners, getBannerState, requestBanner, subscribeBannerState, type BannerPlacement } from '../lib/bannerPlacement';

const MissingRoute = createContext<undefined>(undefined);

/** Only requests inventory. The shared tab-bar host owns the native ad view. */
export function useBannerPlacement(placement: BannerPlacement | null) {
  const route = useContext(NavigationRouteContext ?? MissingRoute);
  const token = useRef(Symbol('banner-placement')).current;
  useLayoutEffect(() => {
    if (!route?.key || !placement) return;
    return requestBanner(token, route.key, placement);
  }, [route?.key, placement, token]);
}

export function useBannerBlocker(active: boolean, routeScoped = false) {
  const token = useRef(Symbol('banner-blocker')).current;
  const route = useContext(NavigationRouteContext ?? MissingRoute);
  const key = routeScoped ? route?.key ?? null : null;
  useLayoutEffect(() => active ? blockBanners(token, key) : undefined, [active, token, key]);
}

export function useBannerState() { return useSyncExternalStore(subscribeBannerState, getBannerState, getBannerState); }
