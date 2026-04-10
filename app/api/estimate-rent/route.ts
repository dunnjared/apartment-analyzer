import { NextRequest, NextResponse } from 'next/server';
import * as cheerio from 'cheerio';
import { RentalComparable, RentEstimate } from '@/lib/types';
import { estimateRentFallback, detectCity } from '@/lib/analyzer';

function parseNorwegianNumber(text: string): number | undefined {
  if (!text) return undefined;
  const cleaned = text.replace(/[^\d,.\-]/g, '').replace(/\s/g, '');
  if (!cleaned) return undefined;
  const normalized = cleaned.replace(/\./g, '').replace(',', '.');
  const num = parseFloat(normalized);
  return isNaN(num) ? undefined : num;
}

async function searchFinnRentals(
  location: string,
  size: number,
  rooms: number,
): Promise<RentalComparable[]> {
  const comparables: RentalComparable[] = [];

  try {
    // Search Finn.no lettings (utleie)
    // Build search URL with location query
    const locationQuery = encodeURIComponent(location);
    const sizeMin = Math.max(10, size - 20);
    const sizeMax = size + 20;

    const searchUrl = `https://www.finn.no/realestate/lettings/search.html?q=${locationQuery}&area_from=${sizeMin}&area_to=${sizeMax}&sort=RELEVANCE`;

    const response = await fetch(searchUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'nb-NO,nb;q=0.9',
      },
    });

    if (!response.ok) return comparables;

    const html = await response.text();
    const $ = cheerio.load(html);

    // Finn.no search results use article elements or specific containers
    $('article, [data-testid*="ad-card"], .sf-search-ad').each((i, el) => {
      if (i >= 10) return false; // Limit to 10

      const $el = $(el);
      const title = $el.find('h2, h3, [class*="heading"]').first().text().trim();
      const link = $el.find('a[href*="/realestate/lettings/"]').first().attr('href');

      // Try to find price
      const priceText = $el.text().match(/([\d\s.]+)\s*kr(?:\/mnd|\/måned)?/i);
      const price = priceText ? parseNorwegianNumber(priceText[1]) : undefined;

      // Try to find size
      const sizeText = $el.text().match(/(\d+)\s*m²/);
      const adSize = sizeText ? parseInt(sizeText[1]) : undefined;

      if (title && price && price > 1000 && price < 100000) {
        const fullUrl = link
          ? (link.startsWith('http') ? link : `https://www.finn.no${link}`)
          : '';

        comparables.push({
          title: title.substring(0, 100),
          address: title,
          price,
          size: adSize,
          url: fullUrl,
          source: 'finn',
          pricePerSqm: adSize ? Math.round(price / adSize) : undefined,
        });
      }
    });

    // Also try to find prices in the standard list format
    if (comparables.length === 0) {
      // Try a different selector pattern for newer Finn layout
      $('a[href*="/realestate/lettings/ad.html"]').each((i, el) => {
        if (i >= 10) return false;
        const $el = $(el);
        const container = $el.closest('article, div, section');
        const title = container.find('h2, h3').first().text().trim() || $el.text().trim();
        const fullText = container.text();

        const priceMatch = fullText.match(/([\d\s.]+)\s*kr/i);
        const sizeMatch = fullText.match(/(\d+)\s*m²/);
        const price = priceMatch ? parseNorwegianNumber(priceMatch[1]) : undefined;
        const adSize = sizeMatch ? parseInt(sizeMatch[1]) : undefined;

        const href = $el.attr('href') || '';
        const fullUrl = href.startsWith('http') ? href : `https://www.finn.no${href}`;

        if (price && price > 1000 && price < 100000 && title) {
          comparables.push({
            title: title.substring(0, 100),
            address: title,
            price,
            size: adSize,
            url: fullUrl,
            source: 'finn',
            pricePerSqm: adSize ? Math.round(price / adSize) : undefined,
          });
        }
      });
    }
  } catch (error) {
    console.error('Error searching Finn rentals:', error);
  }

  return comparables;
}

async function searchHybel(
  location: string,
  size: number,
): Promise<RentalComparable[]> {
  const comparables: RentalComparable[] = [];

  try {
    const locationQuery = encodeURIComponent(location);
    const searchUrl = `https://hybel.no/bolig-til-leie/?q=${locationQuery}`;

    const response = await fetch(searchUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml',
        'Accept-Language': 'nb-NO,nb;q=0.9',
      },
    });

    if (!response.ok) return comparables;

    const html = await response.text();
    const $ = cheerio.load(html);

    // Hybel.no listings
    $('[class*="listing"], [class*="property"], article').each((i, el) => {
      if (i >= 5) return false;
      const $el = $(el);
      const title = $el.find('h2, h3, [class*="title"]').first().text().trim();
      const priceText = $el.text().match(/([\d\s.]+)\s*kr/i);
      const price = priceText ? parseNorwegianNumber(priceText[1]) : undefined;
      const sizeText = $el.text().match(/(\d+)\s*m²/);
      const adSize = sizeText ? parseInt(sizeText[1]) : undefined;
      const link = $el.find('a').first().attr('href');

      if (title && price && price > 1000 && price < 100000) {
        comparables.push({
          title: title.substring(0, 100),
          address: title,
          price,
          size: adSize,
          url: link ? (link.startsWith('http') ? link : `https://hybel.no${link}`) : '',
          source: 'hybel',
          pricePerSqm: adSize ? Math.round(price / adSize) : undefined,
        });
      }
    });
  } catch (error) {
    console.error('Error searching Hybel:', error);
  }

  return comparables;
}

export async function POST(request: NextRequest) {
  try {
    const { address, localArea, size, rooms, bedrooms } = await request.json();

    if (!address && !localArea) {
      return NextResponse.json({ error: 'Adresse eller område er påkrevd' }, { status: 400 });
    }

    const sizeM2 = size || 50;
    const numRooms = rooms || bedrooms || 2;
    const city = detectCity(address, localArea);

    // Build search location string
    const searchLocation = localArea || address?.split(',')[0] || city;

    // Search in parallel
    const [finnResults, hybelResults] = await Promise.all([
      searchFinnRentals(searchLocation, sizeM2, numRooms),
      searchHybel(searchLocation, sizeM2),
    ]);

    const allComparables = [...finnResults, ...hybelResults];

    // Calculate estimate
    let estimate: RentEstimate;

    if (allComparables.length >= 3) {
      // Use actual data
      const prices = allComparables.map(c => c.price).sort((a, b) => a - b);
      const low = prices[0];
      const high = prices[prices.length - 1];
      const mid = Math.round(prices.reduce((s, p) => s + p, 0) / prices.length);

      const pricesPerSqm = allComparables
        .filter(c => c.pricePerSqm)
        .map(c => c.pricePerSqm!);
      const avgPricePerSqm = pricesPerSqm.length > 0
        ? Math.round(pricesPerSqm.reduce((s, p) => s + p, 0) / pricesPerSqm.length)
        : Math.round(mid / sizeM2);

      estimate = {
        low,
        mid,
        high,
        comparables: allComparables,
        estimatedPricePerSqm: avgPricePerSqm,
        confidence: allComparables.length >= 5 ? 'high' : 'medium',
        note: `Basert på ${allComparables.length} sammenlignbare utleieannonser i området.`,
      };
    } else {
      // Fallback to statistical estimate
      const fallback = estimateRentFallback(sizeM2, numRooms, city);

      estimate = {
        ...fallback,
        comparables: allComparables,
        estimatedPricePerSqm: Math.round(fallback.mid / sizeM2),
        confidence: allComparables.length > 0 ? 'low' : 'low',
        note: allComparables.length > 0
          ? `Begrenset data (${allComparables.length} annonser funnet). Estimat supplert med markedsstatistikk for ${city}.`
          : `Ingen utleieannonser funnet i området. Estimat basert på gjennomsnittlig leiepris for ${city}.`,
      };
    }

    return NextResponse.json(estimate);
  } catch (error) {
    console.error('Rent estimation error:', error);
    return NextResponse.json(
      { error: 'Feil ved estimering av leie. Prøv igjen.' },
      { status: 500 },
    );
  }
}
