import { createFixtureProvider, createLayeredProvider, createLiveProvider, type WorldProvider } from '@infoscam/core';

/**
 * Facts about domains and CNPJs. The fictional demo world (fixtures/world, `.example` domains and
 * synthetic CNPJs) answers first, so the demo stays deterministic; anything it does not know is
 * looked up live (RDAP for the domain's age, BrasilAPI for the Receita data).
 * INFOSCAM_LIVE_LOOKUPS=0 turns the live lookups off (fixtures only, no outbound calls).
 */
export const worldProvider: WorldProvider =
  process.env.INFOSCAM_LIVE_LOOKUPS === '0'
    ? createFixtureProvider()
    : createLayeredProvider(createFixtureProvider(), createLiveProvider());
