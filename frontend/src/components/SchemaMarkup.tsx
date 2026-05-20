/**
 * JSON-LD Schema Markup component — SEO only, no UI rendered.
 * Inject structured data understood by Google, Bing, etc.
 */

import { Helmet } from 'react-helmet-async';

const BASE_URL = 'https://parking.slogsolutions.com';

// ── Organisation + Website (site-wide) ────────────────────────────────────────

export function OrganizationSchema() {
  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${BASE_URL}/#organization`,
        name: 'ParkYourVehicles',
        url: BASE_URL,
        logo: {
          '@type': 'ImageObject',
          url: `${BASE_URL}/Park_your_Vehicle_log.png`,
          width: 200,
          height: 200,
        },
        description:
          'ParkYourVehicles is an online platform to discover, book and manage parking spaces across India.',
        contactPoint: {
          '@type': 'ContactPoint',
          contactType: 'customer service',
          availableLanguage: ['English', 'Hindi'],
        },
        sameAs: [],
      },
      {
        '@type': 'WebSite',
        '@id': `${BASE_URL}/#website`,
        url: BASE_URL,
        name: 'ParkYourVehicles',
        description: 'Find and book parking spaces near you instantly.',
        publisher: { '@id': `${BASE_URL}/#organization` },
        potentialAction: {
          '@type': 'SearchAction',
          target: {
            '@type': 'EntryPoint',
            urlTemplate: `${BASE_URL}/filter-parking?q={search_term_string}`,
          },
          'query-input': 'required name=search_term_string',
        },
        inLanguage: 'en-IN',
      },
    ],
  };

  return (
    <Helmet>
      <script type="application/ld+json">{JSON.stringify(schema)}</script>
    </Helmet>
  );
}

// ── Parking Facility (detail page) ────────────────────────────────────────────

interface ParkingFacilitySchemaProps {
  name: string;
  description?: string;
  address?: {
    street?: string;
    city?: string;
    state?: string;
    zipCode?: string;
    country?: string;
  };
  latitude?: number;
  longitude?: number;
  pricePerHour?: number;
  image?: string;
  url?: string;
  openingHours?: string;
  totalSpots?: number;
}

export function ParkingFacilitySchema({
  name,
  description,
  address,
  latitude,
  longitude,
  pricePerHour,
  image,
  url,
  openingHours = 'Mo-Su 00:00-24:00',
  totalSpots,
}: ParkingFacilitySchemaProps) {
  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'ParkingFacility',
    name,
    description: description || `${name} – Book parking online at ParkYourVehicles.`,
    url: url || BASE_URL,
    image: image || `${BASE_URL}/Park_your_Vehicle_log.png`,
    openingHours,
    ...(totalSpots ? { numberOfRooms: totalSpots } : {}),
  };

  if (address) {
    schema['address'] = {
      '@type': 'PostalAddress',
      streetAddress: address.street || '',
      addressLocality: address.city || '',
      addressRegion: address.state || '',
      postalCode: address.zipCode || '',
      addressCountry: address.country || 'IN',
    };
  }

  if (latitude && longitude) {
    schema['geo'] = {
      '@type': 'GeoCoordinates',
      latitude,
      longitude,
    };
  }

  if (pricePerHour) {
    schema['priceRange'] = `₹${pricePerHour}/hr`;
    schema['offers'] = {
      '@type': 'Offer',
      price: pricePerHour,
      priceCurrency: 'INR',
      unitCode: 'HUR',
      availability: 'https://schema.org/InStock',
    };
  }

  return (
    <Helmet>
      <script type="application/ld+json">{JSON.stringify(schema)}</script>
    </Helmet>
  );
}

// ── BreadcrumbList ─────────────────────────────────────────────────────────────

interface BreadcrumbItem {
  name: string;
  url: string;
}

export function BreadcrumbSchema({ items }: { items: BreadcrumbItem[] }) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      item: item.url.startsWith('http') ? item.url : `${BASE_URL}${item.url}`,
    })),
  };

  return (
    <Helmet>
      <script type="application/ld+json">{JSON.stringify(schema)}</script>
    </Helmet>
  );
}

// ── Article Schema (blog posts) ───────────────────────────────────────────────

interface ArticleSchemaProps {
  title: string;
  description: string;
  url: string;
  image?: string;
  datePublished: string;
  dateModified?: string;
  authorName?: string;
}

export function ArticleSchema({
  title,
  description,
  url,
  image,
  datePublished,
  dateModified,
  authorName = 'ParkYourVehicles Editorial Team',
}: ArticleSchemaProps) {
  const fullUrl = url.startsWith('http') ? url : `${BASE_URL}${url}`;
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: title,
    description,
    url: fullUrl,
    image: image || `${BASE_URL}/Park_your_Vehicle_log.png`,
    datePublished,
    dateModified: dateModified || datePublished,
    author: {
      '@type': 'Person',
      name: authorName,
    },
    publisher: {
      '@type': 'Organization',
      name: 'ParkYourVehicles',
      logo: {
        '@type': 'ImageObject',
        url: `${BASE_URL}/Park_your_Vehicle_log.png`,
      },
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': fullUrl,
    },
  };

  return (
    <Helmet>
      <script type="application/ld+json">{JSON.stringify(schema)}</script>
    </Helmet>
  );
}

// ── FAQ Schema ─────────────────────────────────────────────────────────────────

interface FAQItem {
  question: string;
  answer: string;
}

export function FAQSchema({ items }: { items: FAQItem[] }) {
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: item.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.answer,
      },
    })),
  };

  return (
    <Helmet>
      <script type="application/ld+json">{JSON.stringify(schema)}</script>
    </Helmet>
  );
}
