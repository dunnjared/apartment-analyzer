import { NextRequest, NextResponse } from 'next/server';
import * as cheerio from 'cheerio';
import { FinnScrapedData } from '@/lib/types';

function parseNorwegianNumber(text: string): number | undefined {
  if (!text) return undefined;
  // Remove everything except digits, comma, dot
  const cleaned = text.replace(/[^\d,.\-]/g, '').replace(/\s/g, '');
  if (!cleaned) return undefined;
  // Norwegian format: 1.000.000 or 1 000 000 — dots are thousands separators
  // If there's a comma, it's the decimal separator
  const normalized = cleaned.replace(/\./g, '').replace(',', '.');
  const num = parseFloat(normalized);
  return isNaN(num) ? undefined : num;
}

function extractTextFromTestId($: cheerio.CheerioAPI, testId: string): string {
  return $(`[data-testid="${testId}"]`).first().text().trim();
}

function extractDdFromTestId($: cheerio.CheerioAPI, testId: string): string {
  return $(`[data-testid="${testId}"] dd`).first().text().trim();
}

export async function POST(request: NextRequest) {
  try {
    const { url } = await request.json();

    if (!url || !url.includes('finn.no')) {
      return NextResponse.json({ error: 'Ugyldig Finn.no URL' }, { status: 400 });
    }

    // Extract finnkode from URL
    const finnkodeMatch = url.match(/finnkode=(\d+)/);
    const finnkode = finnkodeMatch ? finnkodeMatch[1] : undefined;

    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'nb-NO,nb;q=0.9,no;q=0.8,nn;q=0.7,en;q=0.6',
      },
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: `Kunne ikke hente Finn.no annonse (HTTP ${response.status})` },
        { status: 500 },
      );
    }

    const html = await response.text();
    const $ = cheerio.load(html);

    const data: FinnScrapedData = { finnkode, url };

    // === TITLE & ADDRESS ===
    const titleSection = $('[data-testid="object-title"]');
    data.title = titleSection.find('h1').first().text().trim() || undefined;
    data.localArea = $('[data-testid="local-area-name"]').first().text().trim() || undefined;
    data.address = $('[data-testid="object-address"]').first().text().trim() || undefined;

    // === PRICING ===
    // Prisantydning
    const priceSection = $('[data-testid="pricing-incicative-price"]');
    const priceText = priceSection.find('.font-bold, span[class*="font-bold"]').text();
    data.price = parseNorwegianNumber(priceText);

    // Totalpris
    const totalPriceText = extractDdFromTestId($, 'pricing-total-price');
    data.totalPrice = parseNorwegianNumber(totalPriceText);

    // Omkostninger
    const costsText = extractDdFromTestId($, 'pricing-registration-charge');
    data.costs = parseNorwegianNumber(costsText);

    // Kommunale avgifter (per year)
    const munFeesText = extractDdFromTestId($, 'pricing-municipal-fees');
    data.municipalFees = parseNorwegianNumber(munFeesText);

    // Eiendomsskatt (per year)
    const estateTaxText = extractDdFromTestId($, 'pricing-estate-tax');
    data.estateTax = parseNorwegianNumber(estateTaxText);

    // Formuesverdi
    const taxValueText = extractDdFromTestId($, 'pricing-tax-value');
    data.taxValue = parseNorwegianNumber(taxValueText);

    // === KEY INFO ===
    data.propertyType = extractDdFromTestId($, 'info-property-type') || undefined;
    data.ownershipType = extractDdFromTestId($, 'info-ownership-type') || undefined;

    // Bedrooms
    const bedroomsText = extractDdFromTestId($, 'info-bedrooms');
    data.bedrooms = bedroomsText ? parseInt(bedroomsText) || undefined : undefined;

    // Rooms
    const roomsText = extractDdFromTestId($, 'info-rooms');
    data.rooms = roomsText ? parseInt(roomsText) || undefined : undefined;

    // Size (Bruksareal)
    const sizeText = extractDdFromTestId($, 'info-usable-area');
    const sizeMatch = sizeText.match(/(\d+)/);
    data.size = sizeMatch ? parseInt(sizeMatch[1]) : undefined;

    // Internal area (BRA-i)
    const sizeIText = extractDdFromTestId($, 'info-usable-i-area');
    const sizeIMatch = sizeIText.match(/(\d+)/);
    data.sizeInternal = sizeIMatch ? parseInt(sizeIMatch[1]) : undefined;

    // External area (BRA-e)
    const sizeEText = extractDdFromTestId($, 'info-usable-e-area');
    const sizeEMatch = sizeEText.match(/(\d+)/);
    data.sizeExternal = sizeEMatch ? parseInt(sizeEMatch[1]) : undefined;

    // Floor
    const floorText = extractDdFromTestId($, 'info-floor');
    data.floor = floorText ? parseInt(floorText) || undefined : undefined;

    // Year built
    const yearText = extractDdFromTestId($, 'info-construction-year');
    const yearMatch = yearText.match(/(\d{4})/);
    data.yearBuilt = yearMatch ? parseInt(yearMatch[1]) : undefined;

    // Plot area
    const plotText = extractDdFromTestId($, 'info-plot-area');
    const plotMatch = plotText.match(/(\d+)/);
    data.plotArea = plotMatch ? parseInt(plotMatch[1]) : undefined;

    // Energy rating (from SVG aria-label)
    const energyLabel = $('[data-testid="energy-label"] svg[aria-label]').attr('aria-label');
    if (energyLabel) {
      const ratingMatch = energyLabel.match(/([A-G])\s*$/i);
      data.energyRating = ratingMatch ? ratingMatch[1].toUpperCase() : undefined;
    }

    // === FELLESKOSTNADER (monthly fees) ===
    // These can appear in different places for borettslag listings
    // Look for it in the key-info section or pricing section
    $('[data-testid="key-info"] dl div').each((_, el) => {
      const dt = $(el).find('dt').text().toLowerCase();
      const dd = $(el).find('dd').text();
      if (dt.includes('felleskost') || dt.includes('fellesutgift')) {
        data.monthlyFees = parseNorwegianNumber(dd);
      }
      if (dt.includes('fellesgjeld')) {
        data.sharedDebt = parseNorwegianNumber(dd);
      }
    });

    // Also check pricing section for felleskost
    $('[data-testid="pricing-details"] dl div').each((_, el) => {
      const dt = $(el).find('dt').text().toLowerCase();
      const dd = $(el).find('dd').text();
      if (dt.includes('felleskost') || dt.includes('fellesutgift')) {
        data.monthlyFees = parseNorwegianNumber(dd);
      }
      if (dt.includes('fellesgjeld')) {
        data.sharedDebt = parseNorwegianNumber(dd);
      }
    });

    // === DESCRIPTION ===
    const aboutSection = $('[data-testid="om boligen"]');
    if (aboutSection.length) {
      data.description = aboutSection.find('.description-area').first().text().trim().substring(0, 2000) || undefined;
    }

    // === FACILITIES ===
    const facilities: string[] = [];
    $('[data-testid="object-facilities"] .grid div').each((_, el) => {
      const text = $(el).text().trim();
      if (text) facilities.push(text);
    });
    if (facilities.length > 0) data.facilities = facilities;

    // === IMAGES ===
    const images: string[] = [];
    // Get main gallery images
    $('[data-testid="image-gallery"] img, [data-testid="gallery-main"] img, .fallback img').each((_, el) => {
      const src = $(el).attr('src');
      if (src && src.includes('finncdn.no') && !images.includes(src)) {
        // Get a reasonable size version
        const mediumSrc = src.replace(/dynamic\/\w+\//, 'dynamic/640w/');
        images.push(mediumSrc);
      }
    });
    // Also try srcSet
    $('img[srcSet*="finncdn.no"]').each((_, el) => {
      const srcSet = $(el).attr('srcSet') || $(el).attr('srcset') || '';
      const match640 = srcSet.match(/(https:\/\/images\.finncdn\.no\/dynamic\/640w\/[^\s]+)/);
      if (match640 && !images.includes(match640[1])) {
        images.push(match640[1]);
      }
    });
    if (images.length > 0) data.imageUrls = images.slice(0, 5); // Limit to 5

    // Validate we got something useful
    const hasUsefulData = data.price || data.size || data.title || data.address;
    if (!hasUsefulData) {
      return NextResponse.json(
        {
          error: 'Kunne ikke hente data fra annonsen. Sjekk at URL-en er korrekt.',
          partialData: data,
        },
        { status: 400 },
      );
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error('Scraping error:', error);
    return NextResponse.json(
      { error: 'Feil ved scraping. Prøv igjen eller fyll inn manuelt.' },
      { status: 500 },
    );
  }
}
