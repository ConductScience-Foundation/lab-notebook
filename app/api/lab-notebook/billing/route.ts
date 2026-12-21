import { NextResponse } from 'next/server';

export async function GET() {
  return NextResponse.json({
    tier: 'researcher_plus',
    isPro: true,
    isResearcherPlus: true,
    isStaff: true,
    selfHosted: true,
    aiDailyUsed: 0,
    aiDailyLimit: null,
  });
}
